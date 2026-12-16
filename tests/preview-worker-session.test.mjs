import test from 'node:test';
import assert from 'node:assert/strict';
import {createPreviewSession,samePreviewInput} from '../src/preview-worker-session.mjs';
import {trialFocusPage} from '../scripts/trial-preview-projection.mjs';

const trial=()=>({data:{name:'กิ่ง'},sections:[{data:{detail:'สินค้า'},sectionKey:'a',instanceKey:'one'}],
  images:[],blanks:[],dateBlanks:[],numberBlanks:[]});
const tick=()=>new Promise(setImmediate);
function fixture(changes={}){
  const log=[],counts={draws:0,keys:0,proofs:0,freed:0};
  const ops={
    loadAssets:async()=>({core:{createBrowserLayoutCache:()=>({})},runtime:{dispose(){counts.freed++;}}}),
    async compute({trial}){
      counts.draws++;
      if(trial.data.name==='invalid')throw Error('invalid');
      const locations=new Map([['name',[{occurrence:'id',pageIndex:1,start:0,end:5}]]]);
      return {engineMs:10,cache:{trial,draw:{pages:[0,1,2].map(i=>({text:trial.data.name+i}))},
        keys:new Map(),bindings:{locations}}};
    },
    async pageKey(cache,i){counts.keys++;return cache.draw.pages[i].text;},
    trialFocusPage,projectTrialPage:(cache,i)=>cache.draw.pages[i],
    async projectedLayoutHash(cache){counts.proofs++;return cache.draw.pages.map(p=>p.text).join('|');},
    header:({cache,pageIndex,pageKeys,revision,engineMs})=>({previewId:'worker-'+revision,
      pageIndex,pageKeys,engineMs,text:cache.draw.pages[pageIndex].text,layoutHash:cache.layoutHash}),
    post:m=>log.push(m),...changes,
  };
  const session=createPreviewSession({draft:{revision:1,fingerprint:'A'},fonts:[]},ops);
  return {...session,log,counts,ops,run:(revision,t=trial())=>session.receive({kind:'layout',revision,trial:t})};
}

test('only focus and page navigation may share a completed layout',()=>{
  const input=trial();
  assert(samePreviewInput(input,{...trial(),focus:{offset:5},pageIndex:11}));
  for(const mutate of [
    t=>t.sections[0].data.detail='สินค้าใหม่',t=>t.sections[0].instanceKey='other',
    t=>t.sections[0].header={},t=>t.sections[0].footer={},t=>t.sections.push({}),
    t=>t.data.name='กิ้ง',t=>t.data.name=1,t=>t.images.push({}),
    t=>t.blanks.push(['data','name']),t=>t.numberBlanks.push([]),t=>t.dateBlanks.push([]),
    t=>t.newControl=true,
  ]){
    const edited=trial();mutate(edited);
    assert.equal(samePreviewInput(input,edited),false);
  }
  for(const value of [new Date(),new Map(),new Uint8Array(2),new Array(2),Array(50001).fill(1)]){
    const t={...trial(),data:{value}};
    assert.equal(samePreviewInput(t,structuredClone(t)),false);
  }
});

test('fresh ids, keys, caret and separate multi-page proof on a reused draw',async()=>{
  const {run,receive,log,counts}=fixture();
  await run(1);
  await receive({kind:'proof',run:'worker-1',id:10});
  await run(2,{...trial(),pageIndex:2});
  assert.equal(log.at(-1).preview.text,'กิ่ง2');
  assert.equal(log.at(-1).preview.engineMs,0);
  assert.equal(log.at(-1).preview.layoutHash,undefined);
  await receive({kind:'page',run:'worker-1',index:1,id:11});
  assert.equal(log.at(-1).page.text,'กิ่ง1');
  await run(3,{...trial(),focus:{key:'name',occurrence:'id',offset:4}});
  assert.equal(log.at(-1).preview.previewId,'worker-3');
  assert.equal(log.at(-1).preview.pageIndex,1);
  assert.deepEqual(log.at(-1).preview.pageKeys,['กิ่ง0','กิ่ง1','กิ่ง2']);
  await receive({kind:'proof',run:'worker-3',id:12});
  assert.equal(log.at(-1).layoutHash,log[1].layoutHash);
  await receive({kind:'page',run:'worker-1',index:0,id:13});
  assert.match(log.at(-1).error,/no longer/);
  assert.deepEqual(counts,{draws:1,keys:3,proofs:1,freed:0});
});

test('actual changes and undo go through composition. Failure cannot replace the last completed run',async()=>{
  const {run,log,counts}=fixture();
  await run(1);
  await run(2,{...trial(),data:{name:'กิ้ง'}});
  assert.equal(log.at(-1).preview.text,'กิ้ง0');
  await run(3);
  assert.equal(log.at(-1).preview.text,'กิ่ง0');
  await run(4,{...trial(),data:{name:'invalid'}});
  assert.equal(log.at(-1).error,'invalid');
  await run(5);
  assert.equal(log.at(-1).preview.engineMs,0);
  assert.equal(counts.draws,4);
});

test('closing a draft during layout suppresses partial pages and waiting jobs and releases fonts after work',async()=>{
  const wait=Promise.withResolvers(),started=Promise.withResolvers();
  const old=fixture({async compute({send,signal}){
    started.resolve();await wait.promise;
    send({kind:'editing-pages'});signal.throwIfAborted();
  }});
  const active=old.run(1);await started.promise;
  await old.run(2);
  old.close();old.close();
  await tick();assert.equal(old.counts.freed,0);
  const fresh=fixture();
  await fresh.run(1);
  assert.equal(fresh.counts.draws,1);
  await fresh.receive({kind:'page',run:'worker-2',id:5,index:0});
  assert.match(fresh.log.at(-1).error,/no longer/);
  wait.resolve();await active;await tick();
  assert.deepEqual(old.log,[]);
  assert.equal(old.counts.freed,1);
});

test('late fonts and delayed proof cannot publish into another session',async()=>{
  const fonts=Promise.withResolvers(),proof=Promise.withResolvers();
  const waiting=fixture({loadAssets:()=>fonts.promise});
  const pending=waiting.run(1);waiting.close();fonts.reject(Error('font'));
  await pending;assert.deepEqual(waiting.log,[]);
  const slow=fixture({projectedLayoutHash:()=>proof.promise});
  await slow.run(1);
  const result=slow.receive({kind:'proof',run:'worker-1',id:7});
  slow.close();proof.resolve('old');await result;
  assert.equal(slow.log.length,1);
  const failed=fixture({loadAssets:async()=>{throw Error('font unavailable');}});
  await failed.run(1);assert.equal(failed.log[0].error,'font unavailable');
});
