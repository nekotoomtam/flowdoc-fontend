import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';

const bundle=await build({entryPoints:['src/preview-preload.ts'],bundle:true,platform:'node',format:'esm',write:false});
const {PreviewSession,PreviewPreload,watchPreviewIntent,prefetchPreviewWhenIdle}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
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

test('approach and focus share a single confirmed worker, even with repeated pointer moves',t=>{
  const {slot,worker,timers}=setup(t);
  slot.clear();
  const toolbar=new EventTarget(),button=new EventTarget();
  button.getBoundingClientRect=()=>({left:100,right:200,top:20,bottom:60,width:100,height:40});
  let target=null,signals=0,created=0;
  toolbar.closest=()=>target;
  const move=(clientX,pointerType='mouse',buttons=0)=>toolbar.dispatchEvent(
    Object.assign(new Event('pointermove'),{clientX,clientY:40,pointerType,buttons}));
  watchPreviewIntent(toolbar,button,()=>{
    signals++;
    slot.onIntent(()=>{created++;return worker;},saved);
  });
  move(80);move(95,'touch');move(95,'pen');move(95,'mouse',1);
  target={};move(205); // adjacent Save button
  assert.equal(signals,0);
  target=null;move(210);move(205);
  target=button;move(180);
  assert.equal(signals,1);
  button.dispatchEvent(new Event('focus'));
  assert.equal(signals,2);
  assert.equal(created,1);
  assert.deepEqual([...timers.values()],[400]);
  assert.equal(slot.take(saved),worker);
  toolbar.dispatchEvent(new Event('pointerleave'));
  move(150);
  assert.equal(created,2);
  slot.clear();
});

test('a focus without a pointer starts preparation and a pending save still needs confirmation',t=>{
  const {slot,worker}=setup(t);
  slot.clear();
  const button=new EventTarget();
  watchPreviewIntent(new EventTarget(),button,()=>slot.onIntent(()=>worker,saved));
  button.dispatchEvent(new Event('focus'));
  assert.equal(slot.take(saved),worker);
  slot.onIntent(()=>worker);
  assert.equal(slot.take(saved),undefined);
  slot.onIntent(()=>worker);
  slot.confirm(saved);
  assert.equal(slot.take(saved),worker);
});

test('idle hints only download static files after paint and release the links',t=>{
  const links=[];
  let frame,idle;
  globalThis.window={requestAnimationFrame(fn){frame=fn;},requestIdleCallback(fn){idle=fn;}};
  globalThis.document={hidden:false,createElement(tag){
    assert.equal(tag,'link');
    return {relList:{supports:rel=>rel==='prefetch'},remove(){links.splice(links.indexOf(this),1);}};
  },head:{append(link){links.push(link);}}};
  t.after(()=>{delete globalThis.window;delete globalThis.document;});
  const files=['/assets/worker-123.js','/worker-engine/core.mjs?v=123'];
  prefetchPreviewWhenIdle(files,()=>true);
  assert.equal(idle,undefined);
  frame();
  assert.equal(links.length,0);
  idle();
  assert.deepEqual(links.map(l=>[l.rel,l.href,l.fetchPriority]),files.map(f=>['prefetch',f,'low']));
  links[0].onload();links[0].onerror();
  assert.equal(links.length,0);
  prefetchPreviewWhenIdle(files,()=>false);
  frame();idle();
  assert.equal(links.length,0);
  prefetchPreviewWhenIdle(files,()=>true);
  frame();document.hidden=true;idle();
  assert.equal(links.length,0);
});

test('skip speculative downloads for data saver, slow networks or missing idle support',t=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  t.after(()=>{
    delete globalThis.window;delete globalThis.document;
    if(original)Object.defineProperty(globalThis,'navigator',original);
    else delete globalThis.navigator;
  });
  globalThis.window={requestAnimationFrame(){assert.fail('unexpected download');},requestIdleCallback(){}};
  globalThis.document={hidden:false};
  for(const connection of [{saveData:true},{effectiveType:'2g'},{effectiveType:'slow-2g'}]){
    Object.defineProperty(globalThis,'navigator',{configurable:true,value:{connection}});
    prefetchPreviewWhenIdle([],()=>true);
  }
  delete window.requestIdleCallback;
  prefetchPreviewWhenIdle([],()=>true);
});

test('idle downloads require a mounted Preview in this tab and account',t=>{
  const storage=new Map();
  let frames=0;
  globalThis.window={
    sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
    requestIdleCallback(){},requestAnimationFrame(){frames++;}
  };
  globalThis.document={hidden:false};
  t.after(()=>{delete globalThis.window;delete globalThis.document;});
  const schedule=session=>session.prefetchWhenIdle(['/worker.js'],()=>true);
  const first=new PreviewSession('a');
  schedule(first);
  assert.equal(frames,0);
  first.opened();
  first.opened();
  schedule(first);
  schedule(new PreviewSession('a'));
  assert.equal(frames,2);
  schedule(new PreviewSession('b'));
  const anonymous=new PreviewSession();
  anonymous.opened();
  schedule(anonymous);
  assert.deepEqual([...storage.values()],['1']);
  storage.clear();
  schedule(new PreviewSession('a'));
  assert.equal(frames,2);
});

test('unavailable session storage never blocks opening or enables idle downloads',t=>{
  globalThis.window={};
  t.after(()=>{delete globalThis.window;});
  for(const storage of [{getItem(){throw Error('blocked');}},{getItem(){return null;},setItem(){throw Error('quota');}}]){
    window.sessionStorage=storage;
    const session=new PreviewSession('a');
    session.opened();
    window.requestIdleCallback=()=>assert.fail('unexpected idle request');
    session.prefetchWhenIdle(['/worker.js'],()=>true);
  }
});
