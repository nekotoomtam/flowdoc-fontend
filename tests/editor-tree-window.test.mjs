import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';

const built=await build({entryPoints:['src/editor-tree-window.ts'],bundle:true,format:'esm',platform:'node',write:false});
const {branchIndex}=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].contents).toString('base64'));

test('seeding a large tree finds the selected ancestor without scanning sibling rows',()=>{
  const table={};
  const row={parent:table,rowIndex:2499};
  const cell={parent:row},text={parent:cell};
  const rows=new Proxy({0:{parent:table},2499:row,length:5000},{
    get(target,key){
      assert.ok(['0','2499'].includes(key),'unexpected lookup '+key);
      return target[key];
    }
  });
  assert.equal(branchIndex(rows,text),2499);
  assert.equal(branchIndex(rows,row),2499);
  assert.equal(branchIndex(rows,table),-1);
});

test('reordered rows, metadata and identically named nodes resolve by live identity',()=>{
  const table={};
  const a={parent:table,rowIndex:0,label:'x'},b={parent:table,rowIndex:1,label:'x'};
  const group={parent:table};
  const rows=[b,a,group];
  assert.equal(branchIndex(rows,{parent:a}),1);
  assert.equal(branchIndex(rows,b),0);
  assert.equal(branchIndex(rows,group),2);
  assert.equal(branchIndex(rows,{parent:{...a}}),-1);
  assert.equal(branchIndex(rows,{parent:{...b,parent:{}}}),-1);
  assert.equal(branchIndex(rows,undefined),-1);
});

test('top-level branches can be seeded from nested selection',()=>{
  const roots=[{},{}];
  assert.equal(branchIndex(roots,{parent:{parent:roots[1]}}),1);
  assert.equal(branchIndex(roots,{}),-1);
});
