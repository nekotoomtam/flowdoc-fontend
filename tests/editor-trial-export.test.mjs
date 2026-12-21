import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';

const bundle=await build({entryPoints:['src/editor-trial-export.ts'],bundle:true,format:'esm',platform:'node',write:false});
const {installTrialExport}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));

async function failedDownload(t,code,body,onUnauthorized){
  const status={hidden:true};
  const pdf={dataset:{exportFormat:'pdf'}},word={dataset:{exportFormat:'docx'}};
  const menu={open:true,querySelectorAll:()=>[pdf,word],querySelector:()=>({focus(){}})};
  const response=new Response(body,{status:code});
  t.mock.method(globalThis,'fetch',async()=>response);
  globalThis.window={clearTimeout};
  t.after(()=>{delete globalThis.window;});
  installTrialExport(menu,status,()=>({url:'/export',revision:1,fingerprint:'one',docKey:'draft',snapshot:async()=>({}),onUnauthorized}));
  word.onclick();
  assert.ok(pdf.disabled&&word.disabled);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(menu.open,false);
  assert.equal(pdf.disabled,false);
  assert.equal(word.disabled,false);
  return {status,response};
}

test('401 opens the active preview sign-in without trying to parse an empty response',async t=>{
  const resume=t.mock.fn(()=>true);
  const {status,response}=await failedDownload(t,401,null,resume);
  assert.equal(resume.mock.callCount(),1);
  assert.equal(resume.mock.calls[0].arguments[0],response);
  assert.equal(status.hidden,true);
});
for(const [code,body,message] of [
  [401,'',/เซสชันหมดอายุ/],
  [403,'<html>Forbidden<\/html>',/ไม่มีสิทธิ์/],
  [410,null,/ลิงก์หมดอายุ/],
  [502,'<html>Bad Gateway<\/html>',/ออกไฟล์ไม่สำเร็จ/],
  [500,'null',/ออกไฟล์ไม่สำเร็จ/],
  [409,'{"error":"STALE_CURRENT"}',/โครงมีฉบับใหม่/],
  [503,'{"error":"export_busy"}',/กำลังออกไฟล์อีกชุด/],
]){
  test('download shows a readable message for '+code,async t=>{
    const resume=t.mock.fn(()=>false);
    const {status}=await failedDownload(t,code,body,resume);
    assert.equal(resume.mock.callCount(),code===401?1:0);
    assert.equal(status.hidden,false);
    assert.match(status.textContent,message);
  });
}
