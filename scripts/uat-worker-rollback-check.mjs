import assert from 'node:assert/strict';
import {chromium, expect} from '@playwright/test';

// Run against a saved multi-page company test draft with a text variable on page 10.
// Only Preview input changes. The authoritative Service response is the reference.
const base=process.env.FLOWDOC_PHASE1_URL;
const company=process.env.FLOWDOC_COMPANY;
const templateId=process.env.FLOWDOC_PAPER_DRAFT_ID;
const login=process.env.FLOWDOC_LOGIN, password=process.env.FLOWDOC_PASSWORD;
assert.ok(base&&company&&templateId&&login&&password,
  'Set FLOWDOC_PHASE1_URL, FLOWDOC_COMPANY, FLOWDOC_PAPER_DRAFT_ID, FLOWDOC_LOGIN and FLOWDOC_PASSWORD');
const index=Number(process.env.FLOWDOC_EDIT_PAGE??10)-1;
assert.ok(Number.isSafeInteger(index)&&index>=0);
const short='ยืนยันก่อนข้ามหน้า ENDA', more=' รายละเอียดการส่งสินค้าทดสอบตำแหน่งข้อความ '.repeat(38)+' ENDB';
const browser=await chromium.launch({channel:'msedge'});
try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}});
  const auth=await page.request.post(new URL('/login',base).href,
    {headers:{origin:new URL(base).origin},data:{login,password}});
  assert.ok(auth.ok(),'Test account could not sign in');
  await page.addInitScript(()=>{
    const record=window.rollbackCheck={workerEvents:[],service:[],frames:[],watch:false};
    const Native=window.Worker;
    window.Worker=class extends Native{
      postMessage(message,...args){
        if(record.watch&&message.kind==='layout'&&JSON.stringify(message.trial).includes(' ENDB'))
          record.longRevision=message.revision;
        super.postMessage(message,...args);
      }
      constructor(...args){
        super(...args);
        this.addEventListener('message',({data})=>{
          if(['proof','editing-pages','layout'].includes(data.kind))
            record.workerEvents.push({kind:data.kind,revision:data.revision,at:performance.now()});
        });
      }
    };
    const fetchOriginal=window.fetch;
    window.fetch=async(...args)=>{
      const start=performance.now(),response=await fetchOriginal(...args);
      if(response.ok&&response.url.endsWith('/preview'))void response.clone().json().then(header=>{
        record.service.push({start,run:header.previewId,hash:header.layoutHash});
      });
      return response;
    };
    document.addEventListener('input',event=>{
      if(record.watch&&event.target.id==='trial-paper-value'&&event.target.value.endsWith('ENDA'))
        record.deletedAt=performance.now();
    },true);
    function frame(){
      if(record.watch){
        const input=document.querySelector('#trial-paper-value'),markers=document.querySelector('#trial-paper-markers');
        const caret=markers?.querySelector('.paper-caret')?.getBoundingClientRect();
        const tail=Array.from(document.querySelectorAll('#preview-paper svg g[aria-label]'))
          .filter(g=>g.getAttribute('aria-label').endsWith('ENDB')).map(g=>Number(g.closest('[data-page-index]').dataset.pageIndex));
        const state={tail,page:Number(markers?.dataset.pageIndex??-1),visible:!!caret&&caret.top>=0&&caret.bottom<=innerHeight,
          focus:input===document.activeElement,start:input.selectionStart,end:input.selectionEnd,
          run:document.querySelector('#preview-paper').dataset.run};
        const key=JSON.stringify(state);
        if(key!==record.last){record.frames.push({...state,at:performance.now()});record.last=key;}
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
  const editor=new URL('/phase1-editor.html',base);
  editor.search=new URLSearchParams({company,id:templateId}).toString();
  await page.goto(editor.href);
  await page.locator('#preview-tab').click();
  // Node-side polling keeps the page's actual Content Security Policy in force.
  const until=async(check,arg,message)=>expect.poll(()=>page.evaluate(check,arg),
    {timeout:90000,intervals:[32,50],message}).toBe(true);
  await until(()=>rollbackCheck.workerEvents.some(e=>e.kind==='proof'),null,'Worker did not verify the Service baseline');
  const sheet=page.locator('.preview-page-sheet[data-page-index="'+index+'"]');
  await sheet.scrollIntoViewIfNeeded();
  await sheet.getByRole('button').first().click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(short);
  await until(()=>rollbackCheck.service.length>=2&&rollbackCheck.service.at(-1).run===document.querySelector('#preview-paper').dataset.run
    &&Array.from(document.querySelectorAll('#preview-paper svg g[aria-label]')).some(g=>g.getAttribute('aria-label').endsWith('ENDA')),
    null,'Short baseline was not rendered by the Service');
  await page.evaluate(()=>{rollbackCheck.baselineHash=rollbackCheck.service.at(-1).hash;rollbackCheck.watch=true;rollbackCheck.longAt=performance.now();});
  await page.keyboard.insertText(more);
  await until(i=>rollbackCheck.frames.some(f=>f.tail.includes(i+1)&&f.page===i+1&&f.visible),index,
    'Text and caret did not cross to the following page');
  await page.evaluate(n=>{const input=document.querySelector('#trial-paper-value');input.setSelectionRange(n,input.value.length);},short.length);
  await page.keyboard.press('Backspace');
  await until(()=>rollbackCheck.service.some(s=>s.start>=rollbackCheck.deletedAt&&s.run===document.querySelector('#preview-paper').dataset.run),
    null,'Latest Service result was not applied');
  await until(()=>rollbackCheck.workerEvents.some(e=>e.kind==='layout'&&e.revision===rollbackCheck.longRevision),
    null,'Original Worker run did not finish');
  const trace=await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(rollbackCheck)))));
  const done=trace.workerEvents.find(e=>e.kind==='layout'&&e.revision===trace.longRevision);
  assert.ok(done&&done.at>trace.deletedAt,'Long revision finished before the deletion');
  const applied=trace.frames.filter(f=>f.at>=trace.deletedAt);
  const returned=applied.findIndex(f=>!f.tail.length&&f.visible&&f.page===index);
  assert.ok(returned>=0&&applied[returned].at<done.at,'Deleted suffix remained visible until the obsolete layout finished');
  assert.ok(applied.slice(returned).every(f=>!f.tail.length&&f.visible&&f.page===index&&f.focus&&f.start===short.length&&f.end===short.length),
    'Obsolete text returned or the caret moved after rollback');
  assert.equal(trace.service.at(-1).hash,trace.baselineHash);
  console.log('Rollback passed, including the final Service layout');
}finally{await browser.close();}
