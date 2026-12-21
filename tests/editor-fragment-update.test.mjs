import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const bundle=await build({stdin:{contents:"export * from './src/editor-fragment-update.ts';export * from './src/editor-structure.ts';",
  resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'node'});
const {nodeAt,replaceWindowNode,applyStructureChange,structureOrder}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const text=(id,value)=>({id,type:'text-block',children:[{type:'text',text:value}]});
const value=(f,id)=>nodeAt(f,id).children[0].text;
const doc=f=>({book:{},styles:{},globalSchema:{fields:{}},sections:[{id:'s',source:{kind:'authored',fragment:f}}]});

test('a 35k-node fragment is never enumerated while typing, looking up or reordering targets',()=>{
  const nodes=Object.fromEntries(Array.from({length:35007},(_,i)=>['p'+i,text('p'+i,'base')]));
  let scans=0;
  const base={nodes:new Proxy(nodes,{ownKeys(t){scans++;return Reflect.ownKeys(t);}}),rootIds:['p0','p35006']};
  const previous=replaceWindowNode(base,text('p35006','เดิม'));
  let next=previous;
  for(let i=0;i<160;i++)next=replaceWindowNode(next,text('p35006','แก้'+i));
  assert.equal(value(next,'p35006'),'แก้159');
  assert.equal(value(previous,'p35006'),'เดิม');
  assert.equal(nodeAt(base,'p35006'),nodes.p35006);
  assert.equal(nodeAt(next,'p0'),nodes.p0);
  const hint={id:'p35006',type:'text-block',parent:{id:'s',type:'section'}};
  assert.equal(structureOrder(doc(next),{sectionId:'s',nodeId:'p35006'},hint).index,1);
  assert.equal(scans,0);
  assert.equal(Object.keys(next.nodes).length,35007);
  assert.equal(next.nodes.p35006.children[0].text,'แก้159');
  assert.equal(scans,1);
});
test('old snapshots, sibling edits, save JSON and worker structured clone retain full contents and key order',()=>{
  const base={nodes:{a:text('a','ต้นฉบับ'),b:text('b','อื่น')},rootIds:['a','b'],extra:42};
  const a=replaceWindowNode(base,text('a','ฉบับหนึ่ง'));
  const b=replaceWindowNode(a,text('b','ฉบับสอง'));
  const c=replaceWindowNode(a,text('a','สาขา'));
  const expected={...base,nodes:{a:text('a','ฉบับหนึ่ง'),b:text('b','ฉบับสอง')}};
  assert.deepEqual(structuredClone(b),expected);
  assert.equal(JSON.stringify(b),JSON.stringify(expected));
  assert.deepEqual(Object.keys(a),Object.keys(base));
  assert.equal(value(c,'a'),'สาขา');
  assert.equal(value(a,'a'),'ฉบับหนึ่ง');
  assert.equal(value(a,'b'),'อื่น');
  assert.equal(value(base,'a'),'ต้นฉบับ');
  assert.throws(()=>replaceWindowNode(a,text('missing','?')));
  const result=applyStructureChange(doc(c),{kind:'reorder',at:{sectionId:'s',nodeId:'a'},delta:1});
  const changed=result.definition.sections[0].source.fragment;
  assert.deepEqual(changed.rootIds,['b','a']);
  assert.equal(value(changed,'a'),'สาขา');
  assert.deepEqual(c.rootIds,['a','b']);
});
test('compaction preserves undo snapshots and only folds after many distinct IDs',()=>{
  let scans=0;
  const nodes=Object.fromEntries(Array.from({length:260},(_,i)=>['k'+i,text('k'+i,'old')]));
  const original={rootIds:Object.keys(nodes),nodes:new Proxy(nodes,{ownKeys(t){scans++;return Reflect.ownKeys(t);}})};
  const snapshots=[original];
  for(let i=0;i<260;i++){
    snapshots.push(replaceWindowNode(snapshots.at(-1),text('k'+i,'new')));
    if(i===127)assert.equal(scans,0);
  }
  assert.equal(scans,1);
  for(const index of [0,1,127,128,129,255,256,260]){
    const f=snapshots[index];
    for(let i=0;i<260;i++)assert.equal(value(f,'k'+i),i<index?'new':'old');
    assert.equal(Object.keys(f.nodes).length,260);
  }
});
