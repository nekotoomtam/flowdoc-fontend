import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';

const bundled = await build({entryPoints:['src/editor-structure.ts'],bundle:true,format:'esm',platform:'node',write:false});
const { applyStructureChange, lengthInPoints, tableColumnInsertProblem } = await import(
  'data:text/javascript;base64,' + Buffer.from(bundled.outputFiles[0].text).toString('base64')
);

const section = { sectionId: 's' };
const pt = value => ({ value, unit: 'pt' });
const empty = () => ({ type: 'object', fields: {} });

function blank() {
  return {
    book: { defaultPageLayoutId: 'p' },
    styles: { body: { font: { kind: 'library', weight: 400 }, fontSize: pt(9), lineHeightPt: 12 } },
    globalSchema: empty(),
    sections: [{ id: section.sectionId, inputSchema: empty(), source: { kind: 'blank' } }],
  };
}

function fixture(explicit = true) {
  const heading = applyStructureChange(blank(), { kind: 'node', at: section, type: 'text-block' });
  const created = applyStructureChange(heading.definition, { kind: 'node', at: section, type: 'table' });
  const tableRef = created.selection;
  const { definition } = applyStructureChange(created.definition, { kind: 'table-column', at: tableRef });
  const source = definition.sections[0].source;
  const graph = source.fragment;
  const table = graph.nodes[tableRef.nodeId];
  const row = graph.nodes[table.rowIds[0]];
  const [left, donor, right] = row.cellIds.map(id => graph.nodes[id]);
  definition.sections[0].inputSchema.fields.ref = { type: 'string', default: 'DN-17' };
  graph.nodes[donor.childIds[0]].children = [
    { id: 'label', type: 'text', text: 'เลขที่ ' },
    { id: 'binding', type: 'field-ref', scope: 'section', key: 'ref' },
  ];
  // Exercise width arithmetic across units and preserve the unrelated values verbatim.
  table.columns = [{ width: pt(90) }, { width: { value: 60, unit: 'mm' } }, { width: pt(112) }];
  if (!explicit) {
    for (const id of row.cellIds) delete graph.nodes[id].props.columnIndex;
  }
  return { definition, source, graph, tableRef, table, row, left, donor, right, at: { ...section, nodeId: donor.id } };
}

function insert(definition, at, side) {
  return applyStructureChange(definition, { kind: 'table-insert-column', at, side });
}

function assertRejected(definition, at) {
  const snapshot = structuredClone(definition);
  const problem = tableColumnInsertProblem(definition, at);
  assert.equal(typeof problem, 'string');
  assert.ok(problem.trim());
  assert.throws(() => insert(definition, at, 'before'));
  assert.deepEqual(definition, snapshot);
}

for (const explicit of [true, false]) {
  for (const side of ['before', 'after']) {
    test(`insert ${side} preserves ${explicit ? 'explicit' : 'implicit'} placement and existing ownership`, () => {
      const { definition, graph, table, row, left, donor, right, at } = fixture(explicit);
      const snapshot = structuredClone(definition);
      assert.equal(tableColumnInsertProblem(definition, at), undefined);

      const result = insert(definition, at, side);
      const nextGraph = result.definition.sections[0].source.fragment;
      const nextTable = nextGraph.nodes[table.id];
      const nextRow = nextGraph.nodes[row.id];
      const index = side === 'before' ? 1 : 2;
      const newId = nextRow.cellIds[index];
      const expectedIds = [...row.cellIds];
      expectedIds.splice(index, 0, newId);
      assert.ok(!Object.hasOwn(graph.nodes, newId));
      assert.deepEqual(nextRow.cellIds, expectedIds);
      assert.deepEqual(nextGraph.rootIds, graph.rootIds);
      assert.deepEqual(nextTable.rowIds, table.rowIds);
      assert.deepEqual(nextTable.props, table.props);
      assert.deepEqual(nextRow.props, row.props);
      assert.deepEqual(result.definition.sections[0].inputSchema, definition.sections[0].inputSchema);
      assert.deepEqual(Object.keys(nextGraph.nodes).sort(), [...Object.keys(graph.nodes), newId].sort());

      for (const [columnIndex, id] of nextRow.cellIds.entries()) {
        const cell = nextGraph.nodes[id];
        assert.equal(cell.type, 'table-cell');
        if (explicit) assert.equal(cell.props.columnIndex, columnIndex);
        else assert.ok(!Object.hasOwn(cell.props, 'columnIndex'));
        if (id === newId) {
          assert.deepEqual(cell.childIds, []);
        } else {
          const original = graph.nodes[id];
          assert.deepEqual(cell.childIds, original.childIds);
          for (const child of cell.childIds) assert.deepEqual(nextGraph.nodes[child], graph.nodes[child]);
        }
      }

      const column = (columns, ids, id) => columns[ids.indexOf(id)].width;
      for (const id of [left.id, right.id]) {
        assert.deepEqual(column(nextTable.columns, nextRow.cellIds, id), column(table.columns, row.cellIds, id));
      }
      const originalWidth = lengthInPoints(column(table.columns, row.cellIds, donor.id));
      const donorWidth = lengthInPoints(column(nextTable.columns, nextRow.cellIds, donor.id));
      const newWidth = lengthInPoints(nextTable.columns[index].width);
      assert.ok(donorWidth > 8 && donorWidth < originalWidth);
      assert.ok(newWidth > 8 && newWidth < originalWidth);
      assert.ok(Math.abs(donorWidth + newWidth - originalWidth) < 1e-7);
      assert.deepEqual(definition, snapshot);
    });
  }
}

test('rejects a donor with only enough width for the two sets of padding', () => {
  const { definition, graph, table, donor, at } = fixture();
  // The original empty cell is legal at 16 pt. Two cells at 8 pt each have no content width.
  for (const child of donor.childIds) delete graph.nodes[child];
  donor.childIds = [];
  table.columns[1].width = pt(16);
  assertRejected(definition, at);
});

test('rejects a split that would narrow the donor below its fixed-width content', () => {
  const { definition, at, tableRef } = fixture();
  const line = applyStructureChange(definition, { kind: 'node', at, type: 'line' });
  const graph = line.definition.sections[0].source.fragment;
  graph.nodes[tableRef.nodeId].columns[1].width = pt(110);
  graph.nodes[line.selection.nodeId].props.width = pt(100);
  assertRejected(line.definition, at);
});

test('rejects a merged donor in an otherwise single-row table', () => {
  const { definition, at } = fixture();
  const merged = applyStructureChange(definition, { kind: 'merge', at });
  assertRejected(merged.definition, merged.selection);
});

test('rejects a repeated row', () => {
  const { definition, row, at } = fixture();
  const repeated = applyStructureChange(definition, {
    kind: 'repeat-row', at: { ...section, nodeId: row.id }, scope: 'section', key: 'items',
    fields: [{ key: 'name', type: 'string' }], header: false,
  });
  assertRejected(repeated.definition, at);
});

test('rejects content from a cell repeat', () => {
  const { definition, source, donor, at } = fixture();
  definition.sections[0].inputSchema.fields.items = { type: 'array', items: empty() };
  source.cellRepeats = [{
    id: 'repeat', cellId: donor.id, childTemplateIds: [...donor.childIds],
    source: { scope: 'section', key: 'items' },
  }];
  assertRejected(definition, at);
});

test('rejects a table header row', () => {
  const { definition, table, at } = fixture();
  table.props.headerRowCount = 1;
  assertRejected(definition, at);
});

test('rejects a table in a page header band', () => {
  const definition = blank();
  const header = { ...section, band: 'header' };
  definition.sections[0].header = { inputSchema: empty(), baseTextStyleId: 'body', fragment: { rootIds: [], nodes: {} } };
  const created = applyStructureChange(definition, { kind: 'node', at: header, type: 'table' });
  const graph = created.definition.sections[0].header.fragment;
  const table = graph.nodes[created.selection.nodeId];
  const row = graph.nodes[table.rowIds[0]];
  assertRejected(created.definition, { ...header, nodeId: row.cellIds[0] });
});

test('rejects a table with multiple static rows', () => {
  const { definition, tableRef, at } = fixture();
  const expanded = applyStructureChange(definition, { kind: 'node', at: tableRef, type: 'table-row' });
  assertRejected(expanded.definition, at);
});
