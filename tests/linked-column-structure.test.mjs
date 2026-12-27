import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';

const bundle = await build({entryPoints:['src/editor-structure.ts'],bundle:true,format:'esm',platform:'node',write:false});
const {applyStructureChange, lengthInPoints, linkedColumnIssue, linkedGridFor} = await import(
  'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64')
);

const pt = value => ({value, unit:'pt'});
const mm = value => ({value, unit:'mm'});
const schema = (fields = {}) => ({type:'object', fields});
const sectionId = 'delivery-order';
const body = {sectionId, formatId:'body-format', nodeId:'body-table'};
const ending = {sectionId, formatId:'ending-format', nodeId:'ending-table'};
const ordinary = {sectionId, band:'footer', nodeId:'footer-table'};
const initialWidths = [108.5, 78, 120, 197.5];
const adjustedWidths = [115, 71.5, 120, 197.5];
const rowId = tableId => tableId + '-row';

function tableFragment(id, widths, props = {}) {
  const cellIds = widths.map((_, index) => id + '-cell-' + index);
  return {
    rootIds:[id],
    nodes:{
      [id]:{id, type:'table', props:{headerRowCount:0, repeatHeaderRows:false, ...props},
        columns:widths.map(width => ({width})), rowIds:[rowId(id)]},
      [rowId(id)]:{id:rowId(id), type:'table-row', props:{allowBreak:false}, cellIds},
      ...Object.fromEntries(cellIds.map((cellId, columnIndex) => [
        cellId, {id:cellId, type:'table-cell', props:{columnIndex}, childIds:[]},
      ])),
    },
  };
}

function fixture() {
  return {
    book:{defaultPageLayoutId:'default'},
    pageLayouts:{
      default:{page:{size:'A4', orientation:'landscape', margin:{left:pt(0), right:pt(0)}}},
      letter:{page:{size:'Letter', orientation:'portrait', margin:{left:mm(25.4), right:pt(36)}}},
    },
    globalSchema:schema(),
    styles:{},
    sections:[{
      id:sectionId, sectionKey:'shipment', role:'body', pageLayoutId:'letter', footerMode:'all',
      inputSchema:schema({
        cargoEntries:{type:'area', areaId:'body-owner', required:true},
        summaryEntries:{type:'area', areaId:'ending-owner', required:true},
      }),
      source:{kind:'authored', fragment:{
        rootIds:['body-area', 'ending-area'],
        nodes:{
          'body-area':{id:'body-area', type:'area', props:{areaId:'body-owner'}},
          'ending-area':{id:'ending-area', type:'area', props:{areaId:'ending-owner', verticalAlign:'bottom'}},
        },
      }},
      footer:{inputSchema:schema(), repeats:[], fragment:tableFragment(ordinary.nodeId, initialWidths.map(pt))},
    }],
    areaFormats:{
      [body.formatId]:{key:'shipmentRows', label:'รายการส่งของ', ownerAreaId:'body-owner',
        inputSchema:schema(), repeats:[], fragment:tableFragment(body.nodeId, initialWidths.map(pt), {extendVerticalBordersToBodyEnd:true})},
      [ending.formatId]:{key:'declaredTotal', label:'ยอดสรุป', ownerAreaId:'ending-owner',
        inputSchema:schema(), repeats:[], fragment:tableFragment(ending.nodeId, initialWidths.map((value, index) => index === 1 ? mm(value * 25.4 / 72) : pt(value)))},
    },
  };
}

function table(definition, at) {
  const fragment = at.band
    ? definition.sections.find(section => section.id === at.sectionId)[at.band].fragment
    : definition.areaFormats[at.formatId].fragment;
  return fragment.nodes[at.nodeId];
}

function widths(definition, at) {
  return table(definition, at).columns.map(column => lengthInPoints(column.width));
}

function change(definition, at, values) {
  return applyStructureChange(definition, {kind:'linked-column-widths', at, widths:values}).definition;
}

test('finds the flagged body and final bottom Area from either table and applies the page layout override', () => {
  const definition = fixture();
  for (const at of [body, ending]) {
    const pair = linkedGridFor(definition, at);
    assert.deepEqual(pair.body.at, body);
    assert.deepEqual(pair.ending.at, ending);
    assert.equal(pair.body.table.id, body.nodeId);
    assert.equal(pair.ending.table.id, ending.nodeId);
    assert.ok(Math.abs(pair.available - 504) < 1e-8);
  }
  assert.equal(linkedGridFor(definition, ordinary), undefined);
  assert.equal(linkedGridFor(definition, {...body, sectionId:'other-section'}), undefined);
  assert.equal(linkedColumnIssue(definition), undefined);
});

test('repairs a legacy width difference in one structure change and leaves the original draft and ordinary table untouched', () => {
  const definition = fixture();
  table(definition, body).columns[0].width = pt(adjustedWidths[0]);
  table(definition, body).columns[1].width = pt(adjustedWidths[1]);
  const snapshot = structuredClone(definition);

  const issue = linkedColumnIssue(definition);
  assert.equal(issue.at.sectionId, sectionId);
  assert.ok(issue.message.trim());
  assert.ok(linkedGridFor(definition, ending));

  const updated = change(definition, ending, adjustedWidths);
  assert.deepEqual(widths(updated, body), adjustedWidths);
  assert.deepEqual(widths(updated, ending), adjustedWidths);
  assert.equal(linkedColumnIssue(updated), undefined);
  assert.deepEqual(updated.sections, snapshot.sections);
  assert.deepEqual(definition, snapshot);
  for (const at of [body, ending]) {
    const {columns: before, ...previousTable} = table(snapshot, at);
    const {columns: after, ...currentTable} = table(updated, at);
    assert.equal(after.length, before.length);
    assert.deepEqual(currentTable, previousTable);
  }
});

test('rejects different column counts and keeps the candidate definition unchanged', () => {
  const definition = fixture();
  const lastColumnRemoved = initialWidths.slice(0, -1).map(pt);
  definition.areaFormats[ending.formatId].fragment = tableFragment(ending.nodeId, lastColumnRemoved);
  const snapshot = structuredClone(definition);

  const issue = linkedColumnIssue(definition);
  assert.equal(issue.at.sectionId, sectionId);
  assert.ok(issue.message.trim());
  assert.throws(() => change(definition, body, adjustedWidths));
  assert.deepEqual(definition, snapshot);
});

test('accepts full page width and rejects overflow, invalid numbers and widths with no room after padding', () => {
  const definition = fixture();
  const firstEndingCell = definition.areaFormats[ending.formatId].fragment.nodes[ending.nodeId + '-cell-0'];
  firstEndingCell.props.padding = {left:pt(14), right:pt(4)};
  const snapshot = structuredClone(definition);
  const updated = change(definition, body, adjustedWidths);
  assert.equal(widths(updated, body).reduce((sum, value) => sum + value, 0), 504);
  assert.equal(linkedColumnIssue(updated), undefined);

  for (const values of [
    [115, 71.5, 120, 197.50001],
    [18, 71.5, 120, 197.5],
    [NaN, 71.5, 120, 197.5],
    [115, 71.5, 120],
  ]) {
    assert.throws(() => change(definition, body, values));
    assert.deepEqual(definition, snapshot);
  }

  for (const at of [body, ending]) table(definition, at).columns.at(-1).width = pt(198);
  assert.ok(linkedColumnIssue(definition)?.message.trim());
});

test('ending rule choice is local to the table before the bottom area and reversible',()=>{
  const fragment=tableFragment('grid',[100,120]);
  fragment.nodes.end={id:'end',type:'area',props:{areaId:'closing',verticalAlign:'bottom'}};
  fragment.rootIds.push('end');
  const def={sections:[{id:sectionId,source:{kind:'authored',fragment}}],globalSchema:schema()};
  const change={kind:'table-rule-end',at:{sectionId,nodeId:'grid'},extend:true};
  const edited=applyStructureChange(def,change).definition;
  assert.equal(edited.sections[0].source.fragment.nodes.grid.props.extendVerticalBordersToEnding,true);
  assert.equal(fragment.nodes.grid.props.extendVerticalBordersToEnding,undefined);
  assert.deepEqual(applyStructureChange(edited,{...change,extend:false}).definition,def);
  fragment.nodes.end.props.verticalAlign='top';
  assert.throws(()=>applyStructureChange(def,change));
});

test('footer dividers require a compatible grid and keep independent stroke widths',()=>{
  const fragment=tableFragment('grid',[100,120]);
  const def={sections:[{id:sectionId,source:{kind:'authored',fragment},footer:{fragment:tableFragment('foot',[220])}}],globalSchema:schema()};
  const at={sectionId,nodeId:'grid'};
  const end={kind:'table-rule-end',at,extend:'footer'};
  const edges={kind:'table-edges',at,styles:{left:'dashed'},widths:{left:1.125,insideVertical:1.5}};
  const ruled=applyStructureChange(def,end).definition;
  const updated=applyStructureChange(ruled,edges).definition;
  const props=updated.sections[0].source.fragment.nodes.grid.props;
  assert.equal(props.extendVerticalBordersToBodyEnd,true);
  assert.deepEqual(props.borders.left,{style:'dashed',width:pt(1.125)});
  assert.deepEqual(props.borders.insideVertical.width,pt(1.5));
  const reset=applyStructureChange(updated,{...edges,widths:{left:null}}).definition;
  assert.deepEqual(reset.sections[0].source.fragment.nodes.grid.props.borders.left,{style:'dashed'});
  for(const value of [0,12.125,1.33,NaN])assert.throws(()=>applyStructureChange(ruled,{...edges,widths:{top:value}}));
  assert.throws(()=>applyStructureChange(ruled,{...edges,styles:{insideVertical:'none'}}));
  delete def.sections[0].footer;
  assert.throws(()=>applyStructureChange(def,end));
});
