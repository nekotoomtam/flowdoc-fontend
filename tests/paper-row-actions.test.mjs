import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';

const bundled = await build({entryPoints:['src/editor-structure.ts'],bundle:true,format:'esm',platform:'node',write:false});
const {applyStructureChange, canDuplicatePlainRow, plainBodyTable, tableDividerLimits, reorderTargets} = await import(
  'data:text/javascript;base64,' + Buffer.from(bundled.outputFiles[0].text).toString('base64')
);

function fixture() {
  const section = {sectionId:'s'};
  const created = applyStructureChange({
    book:{defaultPageLayoutId:'p'}, globalSchema:{fields:{}},
    styles:{body:{fontSize:{unit:'pt',value:9},lineHeightPt:12}},
    sections:[{id:'s',inputSchema:{fields:{}},source:{kind:'blank'}}]
  }, {kind:'node',at:section,type:'table'});
  const at = created.selection;
  let def = created.definition;
  for(let i=0;i<2;i++)def = applyStructureChange(def,{kind:'table-column',at}).definition;
  for(let i=0;i<2;i++)def = applyStructureChange(def,{kind:'node',type:'table-row',at}).definition;
  const source = def.sections[0].source;
  const nodes = source.fragment.nodes, table = nodes[at.nodeId];
  table.props.headerRowCount = 1;
  const row = nodes[table.rowIds[1]], cell = nodes[row.cellIds[0]], paragraph = nodes[cell.childIds[0]];
  cell.props.fillColor = '#f0f6f5';
  paragraph.children = [
    {id:'first',type:'text',text:'บัตรขอบคุณ',styleOverride:{bold:true}},
    {id:'break',type:'line-break'}, {id:'last',type:'text',text:'ชุดเล็ก'}
  ];
  return {def,at,source,nodes,table,row,cell,paragraph,copy:{kind:'duplicate-row',at:{...section,nodeId:row.id}}};
}

test('copy a body row immediately below the selected row, with separate identities and styles',()=>{
  const {def,at,nodes,table,copy,row,cell,paragraph} = fixture();
  const before = structuredClone(def);
  assert.equal(canDuplicatePlainRow(def,copy.at),true);
  const {definition,selection} = applyStructureChange(def,copy);
  assert.deepEqual(def,before);
  const changed = definition.sections[0].source.fragment.nodes;
  assert.deepEqual(changed[at.nodeId].rowIds,[...table.rowIds.slice(0,2),selection.nodeId,table.rowIds[2]]);
  assert.equal(changed[at.nodeId].props.headerRowCount,1);
  const clone = changed[selection.nodeId];
  assert.equal(clone.cellIds.length,4);
  const ids = [clone.id];
  for(const [i,id] of clone.cellIds.entries()){
    const c=changed[id],original=nodes[row.cellIds[i]];
    assert.deepEqual(c.props,original.props);
    const p=changed[c.childIds[0]], orig=nodes[original.childIds[0]];
    assert.deepEqual(p.props,orig.props);
    const content = entry => entry.children.map(({id,...rest})=>rest);
    assert.deepEqual(content(p),content(orig));
    ids.push(id,p.id,...p.children.map(part=>part.id));
  }
  const old = new Set(Object.values(nodes).flatMap(n=>[n.id,...(n.children??[]).map(part=>part.id)]));
  assert.equal(new Set(ids).size,ids.length);
  assert.ok(ids.every(id=>id&&!old.has(id)));
  const first = changed[clone.cellIds[0]];
  first.props.fillColor='#ffffff';
  changed[first.childIds[0]].children[0].styleOverride.bold=false;
  assert.deepEqual(changed[cell.id],cell);
  assert.deepEqual(changed[paragraph.id],paragraph);
});

test('copy accepts an empty cell, but refuses templates, headers, anchors, fields and merges atomically',()=>{
  const empty=fixture();
  empty.cell.childIds=[];
  assert.ok(canDuplicatePlainRow(empty.def,empty.copy.at));
  for(const protect of [
    f=>{f.copy.at.nodeId=f.table.rowIds[0]},
    f=>{f.source.repeats=[{tableId:f.table.id,rowTemplateId:f.row.id}]},
    f=>{f.source.rowGroups=[{tableId:f.table.id}]},
    f=>{f.source.cellRepeats=[{cellId:f.cell.id}]},
    f=>{f.paragraph.props.anchorId='linked'},
    f=>{f.paragraph.children.push({type:'field-ref',key:'name'})},
    f=>{f.paragraph.type='image'},
    f=>{f.cell.props.colSpan=2},
    f=>{f.cell.props.rowSpan=2},
    f=>{f.copy.at.formatId='format'},
    f=>{f.copy.at.band='header'}
  ]){
    const f=fixture();
    protect(f);
    const before=structuredClone(f.def);
    assert.equal(canDuplicatePlainRow(f.def,f.copy.at),false);
    assert.throws(()=>applyStructureChange(f.def,f.copy),/ทำสำเนา/);
    assert.deepEqual(f.def,before);
  }
});

test('move the selected copy past a sibling without moving it above a header',()=>{
  const {def,at,copy,table}=fixture();
  const {definition,selection}=applyStructureChange(def,copy);
  const move={kind:'reorder',at:selection,delta:-1};
  const moved=applyStructureChange(definition,move);
  assert.equal(moved.selection.nodeId,selection.nodeId);
  assert.deepEqual(plainBodyTable(moved.definition,at).table.rowIds,
    [table.rowIds[0],selection.nodeId,...table.rowIds.slice(1)]);
  assert.throws(()=>applyStructureChange(moved.definition,move));
  const back=applyStructureChange(moved.definition,{...move,delta:1});
  assert.deepEqual(back.definition,definition);
});

test('adjust a shared divider within content limits, keeping the other columns and rows intact',()=>{
  const {def,at,table,cell}=fixture();
  const {fragment}=plainBodyTable(def,at);
  const limits=tableDividerLimits(table,fragment,0,{definition:def,at});
  assert.ok(limits);
  const change={kind:'table-divider',at,cell:{...at,nodeId:cell.id},left:0,fraction:0.55,frameOwner:true};
  const result=applyStructureChange(def,change);
  const edited=plainBodyTable(result.definition,at).table;
  assert.deepEqual(result.selection,change.cell);
  assert.equal(edited.columns[0].width.value+edited.columns[1].width.value,180);
  assert.ok(edited.columns[0].width.value>90);
  assert.deepEqual(edited.columns.slice(2),table.columns.slice(2));
  assert.deepEqual(edited.rowIds,table.rowIds);
  assert.throws(()=>applyStructureChange(def,{...change,fraction:limits.min/2}));
  cell.props.colSpan=2;
  assert.equal(plainBodyTable(def,at),undefined);
});

const rowBundle=await build({entryPoints:['src/editor-table-rows.ts'],bundle:true,format:'esm',platform:'node',write:false});
const {rowDestination}=await import('data:text/javascript;base64,'+Buffer.from(rowBundle.outputFiles[0].text).toString('base64'));

test('row drop respects unequal row heights, the header and both adjacent gaps',()=>{
  const mids=[10,32,90,150,180];
  assert.deepEqual(rowDestination(mids,1,1,162),{index:3,gap:4});
  assert.deepEqual(rowDestination(mids,4,1,20),{index:1,gap:1});
  assert.deepEqual(rowDestination(mids,2,0,0),{index:0,gap:0});
  assert.deepEqual(rowDestination(mids,1,1,195),{index:4,gap:5});
  assert.equal(rowDestination(mids,0,1,172),undefined);
  assert.equal(rowDestination(mids,2,1,70),undefined);
  assert.equal(rowDestination(mids,2,1,99),undefined);
});

test('a direct long row move retains cell identities and contents and reverses in one move',()=>{
  const {def,at,copy}=fixture();
  const full=applyStructureChange(def,copy).definition;
  const before=structuredClone(full),ids=plainBodyTable(full,at).table.rowIds;
  const [header,a,b,c]=ids;
  const change={kind:'reorder',at:copy.at,delta:1,targetId:c};
  assert.deepEqual([...reorderTargets(full,copy.at)],[[b,1],[c,1]]);
  const result=applyStructureChange(full,change);
  assert.deepEqual(full,before);
  assert.deepEqual(result.selection,copy.at);
  const expected=structuredClone(before);
  plainBodyTable(expected,at).table.rowIds=[header,b,c,a];
  assert.deepEqual(result.definition,expected);
  assert.deepEqual(applyStructureChange(result.definition,{...change,delta:-1,targetId:b}).definition,full);
  assert.throws(()=>applyStructureChange(full,{...change,delta:-1,targetId:header}));
  assert.throws(()=>applyStructureChange(full,{...change,targetId:'outside'}));
});

test('header, anchored, merged and repeated rows cannot start a direct move',()=>{
  for(const block of [
    f=>{f.copy.at.nodeId=f.table.rowIds[0]},
    f=>{f.row.props={anchorId:'link'}},
    f=>{f.cell.props.rowSpan=2},
    f=>{f.cell.props.colSpan=2},
    f=>{f.source.repeats=[{tableId:f.table.id,rowTemplateId:f.row.id}]},
    f=>{f.source.rowGroups=[{tableId:f.table.id}]},
    f=>{f.source.cellRepeats=[{cellId:f.cell.id,childTemplateIds:[]}]}
  ]){
    const f=fixture();
    block(f);
    const before=structuredClone(f.def);
    assert.throws(()=>applyStructureChange(f.def,{kind:'reorder',at:f.copy.at,delta:1,targetId:f.table.rowIds[2]}));
    assert.deepEqual(f.def,before);
  }
});
