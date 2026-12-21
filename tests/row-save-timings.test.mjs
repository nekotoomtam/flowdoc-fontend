import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rowSaveTimings} from '../src/row-save-timings.mjs';

test('save timing preserves a long frame wait across fast saves and rejects stale callbacks',()=>{
  const entries=new Map();
  let now=1;
  const tracker=rowSaveTimings({now:()=>now,clearMeasures:key=>entries.delete(key),
    measure(key,options){entries.set(key,options);}});
  const first=tracker.start(0,63);
  first.state();
  assert.equal(entries.get('flowdoc:row-save-state-ready').end,1);
  now=1594;
  first.frame();
  const worst=entries.get('flowdoc:row-save-slowest');
  assert.deepEqual(worst.detail,{revision:63,stateMs:1,frameMs:1593});
  const next=tracker.start(1600,64);
  now=1605;
  next.state();
  assert.equal(entries.has('flowdoc:row-save-frame-ready'),false);
  tracker.cancel();
  next.frame();
  assert.equal(entries.has('flowdoc:row-save-frame-ready'),false);
  const last=tracker.start(1700,65);
  now=1703;
  last.state();
  now=1705;
  last.frame();
  first.frame();
  assert.equal(entries.size,3);
  assert.equal(entries.get('flowdoc:row-save-slowest'),worst);
  assert.deepEqual(entries.get('flowdoc:row-save-frame-ready').detail,{revision:65,stateMs:3,frameMs:2});
});

test('missing User Timing methods do not interrupt saving',()=>{
  const timing=rowSaveTimings({now:()=>5}).start(3,2);
  timing.frame();
  timing.state();
  timing.frame();
});
