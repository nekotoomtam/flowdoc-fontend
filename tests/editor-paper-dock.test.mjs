import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';

const built=await build({entryPoints:['src/editor-paper-dock.ts'],bundle:true,format:'esm',platform:'node',write:false});
const {dockShift}=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'));
const wide={left:8,right:1500},leftPanel={left:252,right:1500},both={left:252,right:1220};
test('extra space never moves the selection and visible targets stay put',()=>{
  assert.equal(dockShift(wide,leftPanel,{left:300,right:400}),0);
  assert.equal(dockShift(both,leftPanel,{left:800,right:1040}),0);
  assert.equal(dockShift(both,leftPanel),0);
});
test('only move far enough to uncover the selected item',()=>{
  assert.equal(dockShift(leftPanel,wide,{left:218,right:318}),34);
  assert.equal(dockShift(both,leftPanel,{left:1100,right:1350}),-130);
  assert.equal(dockShift(both,leftPanel,{left:250,right:1490}),0);
  assert.equal(dockShift(both,leftPanel,{left:0,right:112}),0);
});
