import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';
const bundle=await build({entryPoints:['src/editor-paper-window.ts'],bundle:true,platform:'node',format:'esm',write:false});
const {RowHeights}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));

test('offscreen tables have no rows and the visible range is bounded at both ends',()=>{
  const h=new RowHeights(500,50);
  assert.deepEqual(h.range(-600,-100,4),[0,0]);
  assert.deepEqual(h.range(25100,25500,4),[0,0]);
  assert.deepEqual(h.range(-80,449,4),[0,13]);
  assert.deepEqual(h.range(12000,12799,4),[236,260]);
  assert.deepEqual(h.range(24800,25100,4),[492,500]);
});

test('repeated measurement only shifts later rows, preserving the exact authored boundary',()=>{
  const h=new RowHeights(500,55.625);
  assert.equal(h.measure(0,111.25),true);
  assert.equal(h.measure(0,111.25),false);
  assert.equal(h.measure(4,0),false);
  h.measure(201,36.5);
  assert.equal(h.top(201),202*55.625);
  assert.equal(h.top(202),202*55.625+36.5);
  for(let i=0;i<=500;i++){
    assert.equal(h.at(h.top(i)),i);
    if(i)assert.equal(h.at(h.top(i)-0.01),i-1);
  }
  h.measure(201,55.625);
  assert.equal(h.top(500),501*55.625);
});

test('a zoom immediately scales offscreen gaps and preserves measured extra lines',()=>{
  const h=new RowHeights(500,26);
  h.measure(2,44);
  h.rescale(51,2);
  assert.equal(h.top(250),250*51+36);
  assert.equal(h.at(h.top(250)),250);
  h.measure(2,88);
  h.rescale(26,.5);
  assert.equal(h.top(250),250*26+18.5);
});
