import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const bundle=await build({entryPoints:['src/editor-drag-edge.ts'],bundle:true,platform:'node',format:'esm',write:false});
const {scrollDragEdge,visibleGap,droppedTop}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const view={top:100,bottom:800};
test('edge scroll reports the actual clamped shift for the same frame',()=>{
  let value=5;
  const viewport={get scrollTop(){return value},set scrollTop(y){value=Math.min(20,Math.max(0,y))}};
  const step=y=>scrollDragEdge(viewport,view,y,-200,1200,14);
  assert.equal(step(101),-5);
  assert.equal(step(101),0);
  assert.equal(step(500),0);
  assert.equal(step(809),14);
  assert.equal(step(798),6);
  assert.equal(step(900),0);
  assert.equal(scrollDragEdge(viewport,view,112,100,1200,14),0);
});
test('show the adjacent visible gap without crossing headers or a viewport-sized block',()=>{
  const top=i=>[70,115,790,810][i];
  assert.equal(visibleGap(0,0,3,top,view),1);
  assert.equal(visibleGap(3,1,3,top,view),2);
  assert.equal(visibleGap(3,3,3,top,view),undefined);
  assert.equal(visibleGap(1,0,1,i=>[1,930][i],view),undefined);
});
test('a virtual row returns to the indicated boundary and stays on the paper',()=>{
  assert.equal(droppedTop(640,67,true,view),573);
  assert.equal(droppedTop(240,70,false,view),240);
  assert.equal(droppedTop(780,90,false,view),710);
  assert.equal(droppedTop(110,90,true,view),100);
  assert.equal(droppedTop(600,1500,true,view),-900);
});
