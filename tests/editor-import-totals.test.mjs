import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';

const result=await build({entryPoints:['src/editor-import-totals.ts'],bundle:true,platform:'node',format:'esm',write:false});
const {importedCountGroups,updateImportedCounts}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));

const imported=[{sectionId:'s',tableId:'t',filledGrid:true,recordRows:['a','b','c','d','e']}];
function fixture(){
  const nodes={t:{columns:Array(5),rowIds:['h',...imported[0].recordRows]}};
  for(const [id,values] of Object.entries({h:['Test Case','Pass','Fail'],a:[3,2,1],b:[7,7,0],c:[10,9,1],d:[4,2,2],e:[4,2,2]})){
    nodes[id]={cellIds:[]};
    const total=id==='c'||id==='e';
    for(const [columnIndex,value] of [total?'รวม':'same',null,...values].entries()){
      if(value===null)continue;
      const key=id+columnIndex;
      nodes[id].cellIds.push('cell'+key);
      nodes['cell'+key]={props:{columnIndex,colSpan:total&&!columnIndex?2:1},childIds:[key]};
      nodes[key]={id:key,type:'text-block',children:[{type:'text',text:String(value)}]};
    }
  }
  return {sections:[{id:'s',source:{fragment:{nodes}}}]};
}
const nodes=d=>d.sections[0].source.fragment.nodes;
test('detail edits update only the matching group and preserve the undo snapshot',()=>{
  const saved=fixture(),groups=importedCountGroups(saved,imported);
  assert.equal(groups.length,2);
  const next=structuredClone(saved);
  nodes(next).b4.children[0].text='5';
  const {definition,invalid}=updateImportedCounts(next,groups);
  assert.equal(invalid,false);
  assert.equal(nodes(definition).c4.children[0].text,'6');
  assert.equal(nodes(next).c4.children[0].text,'1');
  assert.equal(nodes(definition).e4.children[0].text,'2');
  assert.equal(importedCountGroups(definition,imported).length,2);
});
test('ambiguous, unrelated and structurally changed grids stay untouched',()=>{
  const saved=fixture();
  assert.deepEqual(importedCountGroups(saved,[]),[]);
  nodes(saved).c2.children[0].text='99';
  const groups=importedCountGroups(saved,imported);
  assert.equal(groups.length,1);
  const next=structuredClone(saved);
  nodes(next).t.rowIds.reverse();
  nodes(next).d2.children[0].text='87';
  assert.equal(updateImportedCounts(next,groups).definition,next);
});
test('missing, negative, fractional and unsafe counts are never silently added as zero',()=>{
  const saved=fixture(),groups=importedCountGroups(saved,imported);
  for(const value of ['', '-1','1.2','x',String(Number.MAX_SAFE_INTEGER)]){
    const next=structuredClone(saved);
    nodes(next).b2.children[0].text=value;
    const result=updateImportedCounts(next,groups);
    assert.equal(result.invalid,true);
    assert.equal(nodes(result.definition).c2.children[0].text,'—');
  }
});
