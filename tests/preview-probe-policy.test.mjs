import test from 'node:test';
import assert from 'node:assert/strict';
import {probeTimeoutMs,tableProbeMode} from '../src/preview-probe-policy.mjs';

function fixture(rows,columns=3){
  const nodes={title:{type:'text-block'},table:{type:'table',rowIds:Array(rows),columns:Array(columns)}};
  const fragment={rootIds:['title','table'],nodes};
  const source={kind:'authored',fragment};
  const definition={sections:[{source}]};
  const trial={sections:[{}]};
  return {source,fragment,trial,mode:()=>tableProbeMode(definition,trial)};
}
test('reading a medium table needs no full Worker probe until edit intent',()=>{
  assert.equal(fixture(99).mode(),'eager');
  assert.equal(fixture(100).mode(),'focus');
  assert.equal(fixture(500).mode(),'focus');
  assert.equal(fixture(1200).mode(),'focus');
  assert.equal(fixture(1201).mode(),'service');
  assert.equal(fixture(500,8).mode(),'service');
  assert.equal(probeTimeoutMs,4500);
});
test('oversized trials stay with Service on open, focus and follow-up without walking rows',()=>{
  const {fragment,mode,trial}=fixture(5000);
  Object.defineProperty(fragment.nodes.table.rowIds,0,{get(){throw Error('visited a row');}});
  assert.equal(mode(),'service');
  trial.focus={pageIndex:0,offset:1};
  assert.equal(mode(),'service');
  fragment.nodes.table.rowIds.length=500;
  assert.equal(mode(),'focus');
});
test('unrelated document shapes retain the usual verification path',()=>{
  for(const mutate of [f=>f.source.repeats=[{}],f=>f.trial.sections.push({}),
      f=>f.fragment.rootIds.push('table'),f=>f.fragment.nodes.title.type='columns',
      f=>f.source.kind='imported',f=>f.fragment.rootIds=['title']]){
    const f=fixture(5000);
    mutate(f);
    assert.equal(f.mode(),'eager');
  }
});
