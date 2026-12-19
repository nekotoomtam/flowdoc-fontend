import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';

const bundle=await build({entryPoints:['src/preview-preload.ts'],bundle:true,platform:'node',format:'esm',write:false});
const {PreviewPreload}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const saved={templateId:'a',revision:7,fingerprint:'rows-v1:f'};

function setup(t){
  const timers=new Map();
  globalThis.window={setTimeout(fn,ms){timers.set(fn,ms);return fn;},clearTimeout(fn){timers.delete(fn);}};
  t.after(()=>{delete globalThis.window;});
  const worker={messages:[],stops:0,postMessage(m){this.messages.push(m);},terminate(){this.stops++;}};
  const slot=new PreviewPreload();
  slot.start(()=>worker);
  return {worker,timers,slot};
}

test('only static preparation runs before acknowledgement and adoption is single use',t=>{
  const {slot,worker,timers}=setup(t);
  assert.deepEqual(worker.messages,[{kind:'prepare-visible'}]);
  const obsolete=[...timers.keys()][0];
  slot.confirm(saved);
  const expiry=[...timers.keys()][0];
  assert.equal(slot.take({...saved}),worker);
  assert.equal(slot.take(saved),undefined);
  obsolete();expiry();slot.clear();
  assert.equal(worker.onerror,null);
  assert.equal(worker.stops,0);
  assert.equal(timers.size,0);
  assert.equal(worker.messages.length,1);
});

test('an unconfirmed or different draft cannot claim the worker',t=>{
  const {slot,worker}=setup(t);
  assert.equal(slot.take(saved),undefined);
  for(const change of [{revision:8},{fingerprint:'rows-v1:g'},{templateId:'other'}]){
    slot.start(()=>worker);
    const copy={...saved};
    slot.confirm(copy);
    Object.assign(copy,change);
    assert.equal(slot.take(copy),undefined);
  }
  assert.equal(worker.stops,4);
});

test('both a stalled save and a save without Preview release the worker',t=>{
  const {slot,worker,timers}=setup(t);
  const expire=ms=>{
    assert.deepEqual([...timers.values()],[ms]);
    [...timers.keys()][0]();
    assert.equal(timers.size,0);
    assert.equal(slot.take(saved),undefined);
  };
  expire(2000);
  slot.start(()=>worker);
  slot.confirm(saved);
  expire(400);
  assert.equal(worker.stops,2);
});

test('failed or replaced preloads never affect another save',t=>{
  const {slot,worker,timers}=setup(t);
  const late=worker.onerror;
  const next={...worker};
  slot.start(()=>next);
  late({preventDefault(){}});
  assert.equal(worker.stops,1);
  assert.equal(next.stops,0);
  next.onerror({preventDefault(){}});
  assert.equal(next.stops,1);
  slot.start(()=>{throw Error('disabled');});
  slot.start(()=>undefined);
  slot.start(()=>({...worker,postMessage(){throw Error('closed');},terminate(){worker.stops++;}}));
  assert.equal(worker.stops,2);
  assert.equal(timers.size,0);
  slot.confirm(saved);
  assert.equal(slot.take(saved),undefined);
});
