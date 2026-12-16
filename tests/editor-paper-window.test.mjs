import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';
const bundle=await build({entryPoints:['src/editor-paper-window.ts'],bundle:true,platform:'node',format:'esm',write:false});
const {RowHeights,includePages,tabNeighbour,rowAnchor}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));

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

test('Tab follows the authored row next to an offscreen focus in either direction',()=>{
  for(const count of [500,5000]){
    const mid=count/2;
    assert.equal(tabNeighbour({key:'Tab'},mid,count),mid);
    assert.equal(tabNeighbour({key:'Tab',shiftKey:true},mid,count),mid-2);
    assert.equal(tabNeighbour({key:'Tab',shiftKey:true},2,count),0);
    assert.equal(tabNeighbour({key:'Tab',shiftKey:true},1,count),undefined);
    assert.equal(tabNeighbour({key:'Tab'},count,count),undefined);
  }
});

test('do not mount a neighbour during composition or for unrelated shortcuts',()=>{
  for(const change of [{key:'Enter'},{ctrlKey:true},{metaKey:true},{altKey:true},{defaultPrevented:true},{isComposing:true}]){
    assert.equal(tabNeighbour({key:'Tab',...change},248,500),undefined);
  }
});

test('a jump to a row at the bottom keeps it visible when rows above it grow',()=>{
  const h=new RowHeights(5000,60);
  const y=h.top(4985),height=780;
  const target=rowAnchor(h,y,height,4997);
  assert.equal(target,4997);
  const before=h.top(target);
  h.measure(4990,420);
  h.measure(4993,420);
  const adjusted=y+(h.top(target)-before);
  assert.equal(h.top(target+1)-adjusted,height);
  assert.equal(rowAnchor(h,y,height),4985);
  assert.equal(rowAnchor(h,y,height,4997),4985);
  assert.equal(rowAnchor(h,y,height,12),4985);
});

test('moving a row rotates measured and estimated heights without disturbing other gaps',()=>{
  const h=new RowHeights(5000,20),expected=Array(5000).fill(20);
  for(const i of [0,3,51,80,230,3071,4998,4999]){
    expected[i]=i%7+50.25;h.measure(i,expected[i]);
  }
  h.rescale(35,1.75);
  for(const [from,to] of [[51,83],[83,0],[0,4999],[4998,2],[2,1],[1,1]]){
    expected.splice(to,0,...expected.splice(from,1));
    h.move(from,to);
    let sum=0;
    for(let i=0;i<expected.length;i++){
      assert.equal(h.top(i),sum);
      sum+=expected[i]*1.75;
    }
    assert.equal(h.top(expected.length),sum);
    assert.equal(h.at(h.top(to)+.1),to);
  }
});
