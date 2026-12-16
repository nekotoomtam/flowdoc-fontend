import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';
const bundle=await build({entryPoints:['src/editor-paper-window.ts'],bundle:true,platform:'node',format:'esm',write:false});
const {RowHeights,includePages}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));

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

test('rapid upward scroll anchors the mounted page even as the previous shell grows',()=>{
  const view={top:100,bottom:914},active=new Set();
  let growth=0,reads=0;
  const pages=Array.from({length:5000},(_,i)=>({
    mounted:()=>i===3456,
    host:{getBoundingClientRect(){
      reads++;
      const top=(i-3456)*1100+270+(i>=3456?growth:0);
      return {top,bottom:top+1090+(i===3455?growth:0)};
    }}
  }));
  const anchor=includePages(pages,view,active);
  assert.equal(anchor.host,pages[3456].host);
  assert.deepEqual([...active],[pages[3455].host,pages[3456].host]);
  growth=606.40625;
  assert.equal(anchor.host.getBoundingClientRect().top-anchor.top,growth);
  assert.ok(reads<22);
});

test('a distant jump activates all intersecting shells and ignores pinned edits outside the viewport',()=>{
  const pages=Array.from({length:8},(_,i)=>({
    mounted:()=>i===0,host:{getBoundingClientRect:()=>({top:i*400,bottom:i*400+390})}
  }));
  const active=new Set([pages[0].host]);
  const anchor=includePages(pages,{top:1270,bottom:2040},active);
  assert.equal(anchor.host,pages[3].host);
  assert.deepEqual([...active].map(x=>pages.findIndex(p=>p.host===x)),[0,2,3,4,5]);
  assert.equal(includePages(pages,{top:4000,bottom:4900},active),undefined);
});
