import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {browserFont,browserFontAssets} from '../scripts/preview-worker-fonts.mjs';
import {createPreviewOutlines} from '../src/preview-outlines.mjs';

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
