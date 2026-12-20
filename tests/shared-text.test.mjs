import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {DraftText,literalFont} from '../src/shared-text-client.mjs';
import {sharedOpening} from '../src/shared-opening.mjs';
import {sharedRuntime} from '../src/shared-text-runtime.mjs';
import {sharedDigest} from '../src/shared-text-digest.mjs';
import {browserFontAssets,browserFont} from '../scripts/preview-worker-fonts.mjs';

const font={faceId:'regular',releaseId:'a',weight:400,style:'normal',sha256:browserFontAssets['400'].sha256};
const style={font,fontSize:{value:12,unit:'pt'}};
const block={type:'text-block',props:{textStyleId:'body'},children:[{type:'text',text:'รายการ'}]};
const draft={templateId:'paper',revision:1,fingerprint:'rev1'};
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const delta={ref:{nodeId:'title',part:'inline:0'},before:'รายการ',text:'รายการ สอง'};
const clip=text=>({index:0,rows:64,definition:{width:100,sections:[{source:{fragment:{nodes:{
  title:{...block,children:[{type:'text',text}]}
}}}}]}});

test('real Rust cache uses font size, text and UTF16, never a field label',async()=>{
  const bytes=await readFile(new URL('../src/shared-text.wasm',import.meta.url));
  assert.equal(hash(bytes),sharedDigest);
  const {instance}=await WebAssembly.instantiate(bytes);
  const face=await readFile(new URL('../public/font-400.ttf',import.meta.url));
  assert.equal(hash(face),font.sha256);
  const rt=sharedRuntime({scriptSpans:text=>[{text,start:0}]},instance.exports,[{id:'body',bytes:face}]);
  const first=await rt.shape('รายการ','body',12);
  assert.deepEqual(await rt.shape('รายการ','body',12),first);
  assert.notDeepEqual(await rt.shape('รายการ','body',16),first);
  assert.equal(rt.stats().hits,1);
  assert.equal(rt.stats().computed,2);
  for(let i=0;i<2;i++)assert.equal((await rt.breaks('ไทย 😊')).at(-1),'ไทย 😊'.length);
  assert.equal(rt.stats().segmented,1);
  await assert.rejects(()=>rt.shape('รายการ','other',12));
  rt.dispose();
  assert.equal(rt.stats().retained,0);
  assert.ok(literalFont(block,{body:style},font));
  assert.equal(literalFont(block,{body:style},{...font,sha256:'wrong'}),undefined);
  assert.equal(literalFont({...block,children:[{type:'field-ref',key:'รายการ'}]},{body:style},font),undefined);
});

test('a first save keeps the Editor worker, ignores stale replies and releases it on close or revision discontinuity',()=>{
  let creates=0,stops=0,port;
  const session=new DraftText(()=>{creates++;return port={postMessage(){},terminate(){stops++;}};});
  const got=[];
  session.measure(draft,{font,style},'รายการ',v=>got.push(v));
  session.saved(draft,new Map([['k',delta]]));
  const next={...draft,revision:2,fingerprint:'rev2'};
  const lease=session.bind(next,font);
  port.onmessage({data:{ticket:1,kind:'width',revision:1,widthPt:5}});
  assert.deepEqual(got,[]);
  lease.terminate();
  assert.equal(creates,1);
  assert.equal(stops,0);
  session.bind({...next,fingerprint:'conflict'},font);
  assert.equal(stops,1);
  session.bind({...next,templateId:'other'},font);
  assert.equal(stops,2);
  session.close();
  assert.equal(stops,3);
});

test('a verified delta replaces one literal, repeated openings reuse pages only for the exact sample',async()=>{
  const out=[];
  const queue=sharedOpening({hash,send:page=>out.push(page),
    load:async()=>({fonts:[browserFont(font)],runtime:{stats:()=>({}),dispose(){}}}),
    layout:async({clip,trial,publish})=>{
      const text=clip.definition.sections[0].source.fragment.nodes.title.children[0].text;
      for(const index of [0,1])publish({index,kind:'visible-range',text,value:trial.data.title});
      return 2;
    }});
  const message={...draft,kind:'shared-opening',fonts:[font],trial:{data:{title:'value'}}};
  await queue({...message,clip:clip(delta.before)});
  const changed={...message,revision:2,fingerprint:'rev2',expected:hash(JSON.stringify(clip(delta.text)))};
  await queue({...changed,base:draft,delta});
  assert.equal(out.at(-1).text,delta.text);
  await queue({...changed,base:changed});
  assert.equal(out.at(-1).sharedStats.layouts,2);
  await queue({...changed,base:changed,trial:{data:{title:'updated'}}});
  assert.equal(out.at(-1).sharedStats.layouts,3);
  assert.equal(out.at(-1).value,'updated');
  const wider=clip(delta.text);
  wider.definition.width++;
  await queue({...changed,base:changed,expected:hash(JSON.stringify(wider))});
  assert.equal(out.at(-1).kind,'unavailable');
  assert.equal(out.length,9);
  for(const override of [{delta:{...delta,before:'other'}},{base:{...draft,fingerprint:'different'}},
    {revision:0},{fonts:[{...font,faceId:'changed'}]}]){
    await queue({...message,clip:clip(delta.before)});
    await queue({...changed,base:draft,delta,...override});
    assert.equal(out.at(-1).kind,'unavailable');
  }
});

test('scalar width matches exact Preview glyph reduction and populates its cache',async()=>{
  const {scriptSpans}=await import('../public/worker-engine/core.mjs');
  const {instance}=await WebAssembly.instantiate(await readFile(new URL('../src/shared-text.wasm',import.meta.url)));
  const face=await readFile(new URL('../public/font-400.ttf',import.meta.url));
  const rt=sharedRuntime({scriptSpans},instance.exports,[{id:'body',bytes:face}]);
  for(const size of [9,11.37,16,37.9]){
    for(const text of ['ใบเสนอราคา','jfy','  ','กิ๊ง ๆ 123','ราคา 2,345.67 THB รวม VAT แล้ว','ABกขCDคง'.repeat(50)]){
      const width=rt.width(text,'body',size);
      const before=rt.stats();
      const shape=await rt.shape(text,'body',size);
      const advance=shape.glyphs.reduce((total,glyph)=>total+glyph.advancePt,0);
      assert.equal(width,Math.max(advance,shape.inkRightPt)-Math.min(0,shape.inkLeftPt));
      assert.equal(rt.stats().computed,before.computed);
      assert.equal(rt.stats().hits-before.hits,scriptSpans(text).length);
    }
  }
  const saved=rt.width('รายการ','body',12);
  for(const text of ['','A'.repeat(8193),'\ud800','Thai ไทย 🌋']){
    assert.throws(()=>rt.width(text,'body',12));
    assert.equal(rt.width('รายการ','body',12),saved);
  }
  assert.throws(()=>rt.width('รายการ','other',12));
  assert.throws(()=>rt.width('รายการ','body',NaN));
  rt.dispose();
  assert.equal(rt.stats().retained,0);
});

test('Editor width requests never unpack glyphs and fail closed on unsupported text',async()=>{
  const messages=[];
  const runtime={fontId:()=>font.faceId,stats:()=>({}),dispose(){},
    width(text,id,size){assert.deepEqual([id,size],[font.faceId,12]);if(!text)throw Error('empty');return 42;}};
  const queue=sharedOpening({send:m=>messages.push(m),load:async()=>({fonts:[browserFont(font)],runtime})});
  const req={...draft,kind:'measure',ticket:1,style,fonts:[font]};
  await queue({...req,text:'รายการ'});
  assert.equal(messages[0].kind,'width');
  assert.equal(messages[0].widthPt,42);
  await queue({...req,ticket:2,text:''});
  assert.deepEqual(messages[1],{ticket:2,kind:'unavailable'});
});
