import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {browserFont,browserFontAssets} from '../scripts/preview-worker-fonts.mjs';
import {createPreviewOutlines,openingOutlines} from '../src/preview-outlines.mjs';

test('pages request only their selected faces, preserving font numbering and sharing concurrent reads',async()=>{
  const calls=[];
  const fonts=[{id:'light',key:'300'},{id:'regular',key:'400'},{id:'other',key:'400'}];
  const {paths,ensure}=createPreviewOutlines(fonts,async key=>{
    calls.push(key);
    return [1000,{3:'outline '+key}];
  });
  await ensure([]);
  assert.deepEqual(calls,[]);
  await Promise.all([ensure(['regular']),ensure(['other','regular'])]);
  assert.deepEqual(calls,['400']);
  assert.deepEqual(Object.keys(paths),['light','regular','other']);
  assert.equal(paths.light,undefined);
  assert.equal(paths.regular,paths.other);
  await ensure(['light','regular']);
  assert.deepEqual(calls,['400','300']);
  assert.equal(paths.light[1][3],'outline 300');
  await assert.rejects(ensure(['unknown']),/Unknown preview font/);
  assert.equal(calls.length,2);
});

test('a failed outline request cannot substitute a different face or poison a retry',async()=>{
  let attempts=0;
  const {ensure,paths}=createPreviewOutlines([{id:'a',key:'400'}],async()=>{
    if(!attempts++)throw Error('unavailable');
    return [1000,{3:'ok'}];
  });
  await assert.rejects(ensure(['a']),/unavailable/);
  assert.equal(paths.a,undefined);
  await ensure(['a']);
  assert.equal(paths.a[1][3],'ok');
});

test('every bundled face has its own pinned paths and no outline is part of speculative loading',async()=>{
  const asset=name=>readFileSync(new URL('../public/worker-engine/'+name,import.meta.url));
  const {artifacts}=JSON.parse(asset('manifest.json'));
  globalThis.__FLOWDOC_WORKER_FILES__=artifacts;
  try{
    const {previewEngineFiles,previewOutlineFile}=await import('../src/preview-worker-assets.mjs');
    assert.equal(previewEngineFiles.length,3);
    assert.ok(previewEngineFiles.every(url=>!url.includes('outlines')));
    assert.throws(()=>previewOutlineFile('not-a-face'),/Unknown preview outline/);
    assert.equal(artifacts['outlines.json'],undefined);
    for(const [key,face] of Object.entries(browserFontAssets)){
      const file='outlines-'+key+'.json',bytes=asset(file);
      const sha256=createHash('sha256').update(bytes).digest('hex');
      assert.deepEqual(previewOutlineFile(key),{url:'/worker-engine/'+file+'?v='+sha256,sha256});
      const [units,paths]=JSON.parse(bytes);
      assert.ok(units>0&&Object.keys(paths).length>100);
      const binding=key==='300'||key==='400'
        ?{releaseId:'r',faceId:key,weight:Number(key),style:'normal'}
        :{id:key};
      assert.equal(browserFont({...binding,sha256:face.sha256}).key,key);
    }
    assert.equal(browserFont({id:'font-regular',sha256:browserFontAssets['400'].sha256}).key,'400');
    assert.equal(browserFont({releaseId:'r',faceId:'b',weight:700,style:'normal',sha256:browserFontAssets['font-bold'].sha256}).key,'font-bold');
  }finally{delete globalThis.__FLOWDOC_WORKER_FILES__;}
});

function opening(load,text={type:'text',text:'ใบเสนอราคา'}){
  const outlines=createPreviewOutlines([{id:'body',key:'400'},{id:'light',key:'300'}],load);
  const nodes={row:{cellIds:['cell']},cell:{childIds:['block']},
    block:{type:'text-block',props:{},children:[text]}};
  return openingOutlines({shape:async text=>text},outlines,{rowIds:['row']},nodes);
}

test('opening measures more text during a pending read and waits for verification at the cut',async()=>{
  const gate=Promise.withResolvers(),calls=[];
  const {runtime,ensure}=opening(async key=>{calls.push(key);return gate.promise;});
  assert.deepEqual(calls,[]);
  assert.equal(await runtime.shape('ใบเสนอราคา','body',12),'ใบเสนอราคา');
  assert.deepEqual(calls,['400']);
  assert.equal(await runtime.shape('มองล่วงหน้า','light',12),'มองล่วงหน้า');
  let sent=false;
  const page=ensure(new Set(['body'])).then(()=>sent=true);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(calls,['400']);
  assert.equal(sent,false);
  gate.resolve([1000,{}]);
  await page;
  assert.equal(sent,true);
  await runtime.shape('หน้าใหม่','light',12);
  assert.deepEqual(calls,['400']);
  await ensure(new Set(['body','light']));
  assert.deepEqual(calls,['400','300']);
});

test('an early failure reaches the cut once, without silently retrying',async()=>{
  let calls=0;
  const {runtime,ensure}=opening(async()=>{calls++;throw Error('bad digest');});
  await runtime.shape('ใบเสนอราคา','body',12);
  await new Promise(resolve=>setImmediate(resolve));
  await assert.rejects(ensure(new Set(['body'])),/bad digest/);
  assert.equal(calls,1);
});

test('a blank or styled leading cell waits for the actual commands',async()=>{
  for(const text of [{type:'text',text:'  '},{type:'line-break'},{type:'text',text:'X',textStyleId:'special'}]){
    const calls=[];
    const {runtime,ensure}=opening(async key=>{calls.push(key);return [1000,{}];},text);
    await runtime.shape('other','light',12);
    assert.deepEqual(calls,[]);
    await ensure(new Set(['body']));
    assert.deepEqual(calls,['400']);
  }
});
