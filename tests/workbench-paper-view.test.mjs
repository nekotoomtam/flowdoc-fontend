import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';

const bundle=await build({entryPoints:['src/workbench-paper-view.ts'],bundle:true,platform:'node',format:'esm',write:false});
const {paperAnchor,restorePaperAnchor}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));

test('switching to an empty preview keeps the anchor without requesting a layout',()=>{
  const view={get clientWidth(){assert.fail('empty preview forced layout');}};
  assert.equal(paperAnchor(view,[]),undefined);
  assert.equal(restorePaperAnchor(view,[],{atTop:true,atLeft:true}),false);
});

test('a hidden or resized document waits for visible sheets and restores offsets in points',()=>{
  const box=(left,top,width)=>({left,top,width,bottom:top+1000});
  const sheet={dataset:{widthPt:'500',documentSection:'body'},getBoundingClientRect:()=>box(-30,-80,1000)};
  const view={clientWidth:860,scrollLeft:40,scrollTop:100,getBoundingClientRect:()=>box(10,20,860)};
  const anchor=paperAnchor(view,[sheet]);
  assert.equal(anchor.leftPt,-20);
  assert.equal(anchor.topPt,-50);
  const restored={...view,clientWidth:0,scrollLeft:0,scrollTop:0,scrollTo(value){this.position=value;}};
  assert.equal(restorePaperAnchor(restored,[sheet],anchor),false);
  restored.clientWidth=900;
  const resized={...sheet,getBoundingClientRect:()=>box(10,20,750)};
  assert.equal(restorePaperAnchor(restored,[resized],anchor),true);
  assert.deepEqual(restored.position,{left:30,top:75,behavior:'instant'});
  assert.equal(restorePaperAnchor(restored,[resized],{...anchor,atTop:true,atLeft:true}),true);
  assert.deepEqual(restored.position,{left:0,top:0,behavior:'instant'});
});
