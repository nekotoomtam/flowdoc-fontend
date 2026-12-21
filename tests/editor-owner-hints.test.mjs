import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';

const bundle=await build({entryPoints:['src/editor-structure.ts'],bundle:true,platform:'node',format:'esm',write:false});
const {applyStructureChange,cellTextChildIds,canMoveBetweenCells,reorderTargets,structureOrder,tableColumnInsertProblem}=
  await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));

const at=node=>({sectionId:'s',nodeId:node.id});
function fixture(){
  const section={id:'s',type:'section'};
  const created=applyStructureChange({
    book:{defaultPageLayoutId:'p'},styles:{body:{fontSize:{value:9,unit:'pt'},lineHeightPt:12}},
    globalSchema:{fields:{}},sections:[{id:'s',source:{kind:'blank'},inputSchema:{fields:{}}}]
  },{kind:'node',at:{sectionId:'s'},type:'table'});
  let def=created.definition;
  for(let i=0;i<2;i++)def=applyStructureChange(def,{kind:'node',at:created.selection,type:'table-row'}).definition;
  const source=def.sections[0].source,f=source.fragment,n=f.nodes,table=n[created.selection.nodeId];
  const link=(id,parent)=>({id,type:n[id].type,parent});
  const root=link(table.id,section);
  const paths=table.rowIds.map((id,rowIndex)=>{
    const row={...link(id,root),rowIndex};
    const [a,b]=n[id].cellIds.map(id=>link(id,row));
    const text=link(n[a.id].childIds[0],a);
    return {row,a,b,text};
  });
  return {def,source,f,n,table,root,paths};
}
test('valid links use the current lists with no fragment scan or linear row search',()=>{
  const {def,f,n,table,paths,root}=fixture();
  table.props.headerRowCount=1;
  const before=structuredClone(def);
  const reference=paths.map(({a,b,text})=>[
    cellTextChildIds(def,at(a)),tableColumnInsertProblem(def,at(a)),structureOrder(def,at(text)),
    reorderTargets(def,at(text)),canMoveBetweenCells(def,at(text),at(b))
  ]);
  const rows=table.rowIds;
  table.rowIds=new Proxy(rows,{get(t,k,r){
    if(k==='indexOf'||k==='includes')throw Error('unexpected full row search');
    return Reflect.get(t,k,r);
  }});
  f.nodes=new Proxy(n,{ownKeys(){throw Error('unexpected fragment enumeration');}});
  assert.equal(structureOrder(def,at(root),root).ids,f.rootIds);
  for(const [i,{a,b,text}] of paths.entries()){
    const [children,problem,order,targets,allowed]=reference[i];
    assert.equal(cellTextChildIds(def,at(a),a),children);
    assert.equal(tableColumnInsertProblem(def,at(a),a),problem);
    const actual=structureOrder(def,at(text),text);
    assert.equal(actual.ids,order.ids);
    assert.deepEqual(actual,order);
    assert.deepEqual(reorderTargets(def,at(text),text),targets);
    assert.equal(canMoveBetweenCells(def,at(text),at(b),text,b),allowed);
    assert.equal(canMoveBetweenCells(def,at(text),at(paths[(i+1)%3].b),text,paths[(i+1)%3].b),false);
  }
  f.nodes=n;table.rowIds=rows;
  assert.deepEqual(def,before);
});
test('selection and placement recheck live header, span, repeat and anchor rules',()=>{
  const {def,source,n,table,paths}=fixture();
  const {row,a,b,text}=paths[1];
  const read=()=>cellTextChildIds(def,at(a),a);
  assert.equal(read(),n[a.id].childIds);
  assert.equal(cellTextChildIds(def,{...at(a),band:'header'},a),undefined);
  assert.equal(cellTextChildIds(def,{...at(a),formatId:'other'},a),undefined);
  table.props.headerRowCount=2;assert.equal(read(),undefined);table.props.headerRowCount=0;
  for(const key of ['colSpan','rowSpan']){
    n[a.id].props[key]=2;assert.equal(read(),undefined);n[a.id].props[key]=1;
  }
  source.repeats=[{rowTemplateId:row.id}];assert.equal(read(),undefined);source.repeats=[];
  source.rowGroups=[{rowTemplateIds:[row.id]}];assert.equal(read(),undefined);source.rowGroups=[];
  source.cellRepeats=[{cellId:a.id}];assert.equal(read(),undefined);source.cellRepeats=[];
  n[text.id].props.anchorId='locked';
  assert.equal(canMoveBetweenCells(def,at(text),at(b),text,b),false);
  assert.deepEqual(structureOrder(def,at(row),row),structureOrder(def,at(row)));
  assert.deepEqual(reorderTargets(def,at(row),row),reorderTargets(def,at(row)));
});
test('stale hints after row reorder or reparenting fall back to the current graph',()=>{
  const {def,paths,table}=fixture();
  const {row,a,text}=paths[1];
  const moved=applyStructureChange(def,{kind:'reorder',at:at(row),delta:-1,targetId:paths[0].row.id}).definition;
  const next=moved.sections[0].source.fragment.nodes;
  next[table.id].props.headerRowCount=1;
  assert.equal(cellTextChildIds(moved,at(a),a),undefined);
  assert.ok(cellTextChildIds(def,at(a),a));
  const other=paths[2].a;
  next[other.id].childIds.push(next[a.id].childIds.pop());
  assert.equal(structureOrder(moved,at(text),text).ids,next[other.id].childIds);
  assert.equal(canMoveBetweenCells(moved,at(text),at(paths[1].b),text,paths[1].b),false);
  assert.equal(canMoveBetweenCells(moved,at(text),at(paths[2].b),text,paths[2].b),true);
  assert.deepEqual(structureOrder(def,at(text),text),structureOrder(def,at(text)));
});
test('a synthetic column resolves the exact authoring list, even with sibling columns',()=>{
  const {def,f,n}=fixture();
  f.rootIds.push('cols');
  n.cols={type:'columns',id:'cols',columns:[{childIds:['a']},{childIds:['b','c']}]};
  for(const id of ['a','b','c'])n[id]={type:'text-block',id};
  const hint={id:'b',type:'text-block',parent:{id:'column:1',type:'column',parent:{id:'cols',type:'columns'}}};
  assert.equal(structureOrder(def,at(hint),hint).ids,n.cols.columns[1].childIds);
  assert.deepEqual(reorderTargets(def,at(hint),hint),reorderTargets(def,at(hint)));
});
