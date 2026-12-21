import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';

const built=await build({entryPoints:['src/editor-paper-dock.ts'],bundle:true,format:'esm',platform:'node',write:false});
const {dockLeft,dockShift,paperToolFrame}=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'));

function frameClock(){
  const pending=new Map();
  let id=0;
  return {
    requestAnimationFrame(cb){pending.set(id,cb);return id++;},
    cancelAnimationFrame(id){pending.delete(id);},
    size:()=>pending.size,
    tick(){const work=[...pending.values()];pending.clear();for(const cb of work)cb();}
  };
}
test('rapid selections and scroll share one placement with the latest anchor',()=>{
  const clock=frameClock(),seen=[];
  let anchor='first';
  const frame=paperToolFrame(()=>seen.push(anchor),clock);
  frame.request();anchor='last';
  for(let i=0;i<30;i++)frame.request();
  assert.equal(clock.size(),1);
  clock.tick();clock.tick();
  assert.deepEqual(seen,['last']);
});
test('docking cancels a pending position and keyboard focus can flush once',()=>{
  const clock=frameClock();
  let count=0;
  const frame=paperToolFrame(()=>count++,clock);
  frame.request();frame.cancel();clock.tick();
  assert.equal(count,0);
  frame.request();frame.flush();frame.flush();
  assert.equal(count,1);
  assert.equal(clock.size(),0);
  clock.tick();assert.equal(count,1);
});
test('an invalidation during placement is measured on the next frame',()=>{
  const clock=frameClock();
  let count=0;
  const frame=paperToolFrame(()=>{if(++count===1)frame.request();},clock);
  frame.request();clock.tick();assert.equal(count,1);
  clock.tick();assert.equal(count,2);
});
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

test('a temporary correction follows a covered caret and unwinds in either order',()=>{
  const rightPanel={left:8,right:1220};
  const caret={left:1330,right:1350};
  const shifted={left:1200,right:1220};
  assert.equal(dockLeft(rightPanel,wide,12,12,caret),-118);
  assert.equal(dockLeft(both,rightPanel,-118,12,shifted),-118);
  assert.equal(dockLeft(leftPanel,both,-118,12,shifted),12);
  assert.equal(dockLeft(wide,rightPanel,-118,12,shifted),12);
  assert.equal(dockLeft(leftPanel,wide,12,12,{left:180,right:200}),84);
  assert.equal(dockLeft(wide,leftPanel,84,12,{left:252,right:272}),12);
});
test('honor a manual pan and ignore an offscreen or missing target',()=>{
  assert.equal(dockLeft(wide,both,-189,-189,{left:500,right:520}),-189);
  assert.equal(dockLeft(leftPanel,wide,12,12,{left:-200,right:-5}),12);
  assert.equal(dockLeft(wide,both,-118,12),12);
});
