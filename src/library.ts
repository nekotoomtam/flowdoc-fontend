import {pendingPublication,publishWithReceipt,type PublicationRequest} from './company-publication';
import {confirmPublication} from './confirm-publication';
import './library.css';
import {openDraftReview} from './draft-review';
import {reviewSubmissionStatus,type ReviewSubmission} from './editor-review-submissions';
import {baselineCompare,paperView,type Paper} from './baseline-compare';
import {showPublishedApi} from './published-api';
import {setupPdfImportDialog,type PdfImportMode} from './import-pdf-dialog';
import covers from './library-covers.json';
import {installUiTheme} from './ui-theme';
import {libraryCardCovers,type CoverEdition} from './library-card-covers';

installUiTheme();

type TemplateSummary = {
  templateId: string;
  docKey: string;
  name: string;
  description: string | null;
  revision: number | null;
  updatedAt: string;
  readOnly?: boolean;
  canRead?: boolean;
  canPublish?: boolean;
  libraryVersions?:{versions:number[];pinned:number|null;canCompare:boolean};
  publishedVersions?:number[];
  issuerVersion?:number|null;
  issuerBaseline?:{pinned:number|null;versions:number[]};
  relatedDrafts?:{id:string;source:number}[];
};

const search = document.querySelector<HTMLInputElement>('#search')!;
const catalogStatus=document.querySelector<HTMLSelectElement>('#catalog-status')!;
const catalogSort=document.querySelector<HTMLSelectElement>('#catalog-sort')!;
const refresh = document.querySelector<HTMLButtonElement>('#refresh')!;
const cards = document.querySelector<HTMLElement>('#cards')!;
const count = document.querySelector('#count')!;
const status = document.querySelector('#status')!;
const detail = document.querySelector<HTMLDialogElement>('#detail')!;
const setImportWorkspace=setupPdfImportDialog();
const date = new Intl.DateTimeFormat('th-TH', {dateStyle: 'medium'});
const paperIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
  <path d="M6 3h8l4 4v14H6z M14 3v5h4 M9 12h6m-6 4h6"/>
</svg>`;

const phase1 = new URLSearchParams(location.search).get('phase1') === '1';
const compactLibrary=matchMedia('(max-width:800px), (hover:none) and (pointer:coarse)');
const workspaceCardCovers=phase1&&document.querySelector('meta[name="flowdoc-account"]')?libraryCardCovers(cards):undefined;
let company = phase1 && new URLSearchParams(location.search).get('company');
let catalogRequest=0;
let companyOwner=false;
let companyCanCreate=false;
let workspaceContext:{company:string;canReadGuide:boolean}|undefined;

function workspaceSearchKey(){
  const account=document.querySelector<HTMLMetaElement>('meta[name="flowdoc-account"]')?.content;
  return account?'flowdoc:library-search:'+JSON.stringify([account,company||null]):undefined;
}
function restoreLibrarySearch(){
  const key=workspaceSearchKey();
  try{search.value=key?sessionStorage.getItem(key)??'':'';}catch{search.value='';}
}
function saveLibrarySearch(){
  const key=workspaceSearchKey();
  if(!key)return;
  try{
    if(search.value)sessionStorage.setItem(key,search.value);
    else sessionStorage.removeItem(key);
  }catch{/* Search still works when storage is unavailable. */}
}

function setCompanyOwner(value:boolean,canCreate=value){
  companyCanCreate=canCreate;
  companyOwner=value;
  if(!value)setImportWorkspace(company||null,false);
  document.querySelector<HTMLButtonElement>('#create-draft')!.hidden=Boolean(company)&&!canCreate;
}
if (phase1) {
  document.querySelector<HTMLAnchorElement>('.brand')!.href='/library.html?phase1=1';
  document.querySelector('.badge')!.textContent = document.querySelector('meta[name="flowdoc-maersk-import-trial"]')
    ? 'ทดลอง Import · Model 20' : 'Oracle Lab';
  document.querySelector('.hero p')!.textContent = 'เลือกโครงเอกสารเพื่อดูกระดาษและรุ่นที่เผยแพร่';
  const create = document.querySelector<HTMLButtonElement>('#create-draft')!;
  create.disabled=false;
  if(company){create.hidden=true;setImportWorkspace(company,false);}
  create.onclick=()=>{
    if(compactLibrary.matches||company&&!companyCanCreate)return;
    const params=new URLSearchParams({new:'1'});
    if(company)params.set('company',company);
    location.assign('/phase1-editor.html?'+params);
  };
}

let items: TemplateSummary[] = [];
let available = false;
let loading = false;

function text<K extends keyof HTMLElementTagNameMap>(tag: K, value: string, className = '') {
  const element = document.createElement(tag);
  element.textContent = value;
  element.className = className;
  return element;
}

function updatedAt(item: TemplateSummary) {
  const parsed = new Date(item.updatedAt);
  return Number.isNaN(parsed.getTime()) ? '' : date.format(parsed);
}

function accessLabel(item: TemplateSummary) {
  if (company && item.canRead===false) {
    return Array.isArray(item.publishedVersions)?'ดูได้เฉพาะรุ่นที่เผยแพร่':'เห็นเฉพาะรายการ';
  }
  if (item.readOnly) return 'อ่านอย่างเดียว';
  return item.revision === null ? 'ยังไม่มีนิยามโครง' : 'ฉบับร่าง';
}

type Versions=NonNullable<TemplateSummary['libraryVersions']>;
const paperCache=new Map<string,Promise<Paper>>();
let paperQueue: Promise<void> = Promise.resolve();
function firstPage(url:string,state:Versions,version:number){
  const key=[url,state.pinned,state.versions[0],version].join('/');
  let pending=paperCache.get(key);
  if(!pending){
    // The renderer handles one preview at a time. Covers and detail papers share it.
    pending=paperQueue.then(()=>fetch(url+'/compare-baseline',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({version,latest:state.versions[0],pinned:state.pinned,pageIndex:0,edits:{}})})
      .then(async response=>{if(!response.ok)throw Error();return (await response.json()).papers[1] as Paper;}))
      .catch(error=>{paperCache.delete(key);throw error;});
    paperQueue=pending.then(()=>{},()=>{});
    paperCache.set(key,pending);
  }
  return pending;
}
function button(label:string,onClick:()=>void){
  const action=text('button',label);action.type='button';action.onclick=onClick;return action;
}
function versionStatus(active:number,latest:number){
  return 'ระบบรับงานใช้รุ่น '+active+' · เผยแพร่ล่าสุด '+latest;
}
function versionChoice(version:number,active:number|null|undefined,latest:number,select:()=>void){
  const choice=button('รุ่น '+version,select);
  const flags=[version===active?'ระบบรับงานใช้อยู่':'',version===latest?'เผยแพร่ล่าสุด':''].filter(Boolean);
  if(flags.length)choice.append(text('small',flags.join(' · '),version===active?'active-version':''));
  return choice;
}
function paperHeader(title:string,...commands:HTMLButtonElement[]){
  const header=text('div','','paper-heading'),tools=text('div','','paper-commands');
  tools.append(...commands);header.append(text('h3',title),tools);return header;
}
function publishedHeader(version:number,openApi:()=>void,commands:HTMLButtonElement[]){
  const title='รุ่น '+version;
  const api=button('เชื่อมต่อ API รุ่น '+version,openApi);
  api.classList.add('primary');
  const zoom=button('ขยายกระดาษ',()=>{
    const stage=zoom.closest<HTMLElement>('.template-stage');
    if(!stage)return;
    const expanded=stage.classList.toggle('paper-expanded');
    zoom.textContent=expanded?'เห็นเต็มหน้า':'ขยายกระดาษ';
    zoom.setAttribute('aria-pressed',String(expanded));
    const frame=stage.querySelector<HTMLIFrameElement>('.library-paper-frame');
    if(frame){const url=new URL(frame.src);url.searchParams.set('fit',expanded?'width':'page');frame.src=url.href;}
  });
  zoom.setAttribute('aria-pressed','false');
  const choose=button('เลือกรุ่น '+version,()=>{
    header.replaceWith(paperHeader('เลือก'+title+' แล้ว',zoom,api,...commands));
    api.focus();
  });
  choose.classList.add('primary');
  const header=paperHeader('กระดาษ'+title,zoom,choose);
  return header;
}
function comparisonLayout(title:string,back:()=>void,content:HTMLElement,apply?:HTMLButtonElement){
  const shell=text('section','','comparison-screen');
  const heading=paperHeader(title,button('กลับรายละเอียดแม่แบบ',back));
  shell.append(heading,content);
  if(apply){
    const footer=text('div','','version-actions');apply.classList.add('primary');
    footer.append(apply);shell.append(footer);
  }
  heading.querySelector('button')?.setAttribute('autofocus','');
  return shell;
}
let baselineRequest:AbortController|undefined;
async function showBaseline(item:TemplateSummary,pane:'draft'|'versions'){
  baselineRequest?.abort();
  const controller=new AbortController();
  baselineRequest=controller;
  const panel=document.querySelector<HTMLElement>('#baseline-controls')!;
  panel.replaceChildren();
  if(!phase1||item.readOnly)return;
  const url='/api/editor-phase1/drafts/'+encodeURIComponent(item.templateId);
  try{
    const reply=await fetch(url+'/baseline',{signal:controller.signal});
    if(reply.status===404){panel.textContent='ไม่พบข้อมูลรุ่นของโครงนี้';return;}
    if(!reply.ok)throw Error();
    const state=await reply.json() as {pinned:number|null;versions:number[];revision:number;fingerprint:string;canCompare:boolean};
    if(controller.signal.aborted)return;
    const latest=state.versions[0]??0;
    const status=text('p',latest?versionStatus(state.pinned??latest,latest):'ยังไม่มีรุ่นที่เผยแพร่');
    status.id='baseline-status';status.setAttribute('role','status');
    const picker=text('select','');picker.id='baseline-version';
    for(const version of state.versions)picker.add(new Option('รุ่น '+version, String(version)));
    picker.value=String(latest);
    const label=text('label','รุ่นสำหรับระบบรับงาน　');label.append(picker);
    const apply=text('button','ยืนยันใช้รุ่นที่เลือก');apply.id='baseline-apply';
    const publish=text('button',latest?'เผยแพร่ร่างปัจจุบันเป็นรุ่น '+(latest+1):'เผยแพร่เป็นรุ่น 1');publish.id='baseline-publish';
    async function change(path:string,method:string,body:object){
      apply.disabled=publish.disabled=true;
      try{
        const result=await fetch(url+path,{method,signal:controller.signal,headers:{'Content-Type':'application/json'},
          body:JSON.stringify({pinned:state.pinned,latest,...body})});
        if(controller.signal.aborted)return;
        if(!result.ok){
          status.textContent=result.status===409?'รุ่นหรือร่างเปลี่ยนแล้ว กรุณาเปิดรายละเอียดใหม่':'บันทึกไม่สำเร็จ กรุณาเปิดรายละเอียดใหม่';
          return;
        }
        await load();
        if(path==='/publish-baseline'){
          const fresh=items.find(row=>row.templateId===item.templateId);
          if(fresh&&(fresh.publishedVersions??fresh.libraryVersions?.versions)?.includes(latest+1)){
            openDetails(fresh,true,latest+1,'versions');
            publicationNotice(fresh.templateId,'เผยแพร่รุ่น '+(latest+1)+' แล้ว');
            return;
          }
        }
        await showBaseline(items.find(row=>row.templateId===item.templateId)??item,pane);
      }catch{if(!controller.signal.aborted)status.textContent='เชื่อมต่อไม่ได้ กรุณาเปิดรายละเอียดใหม่';}
    }
    const compare=text('button','ทาบบนกระดาษด้วยข้อมูลเดิม');compare.id='baseline-compare';
    const comparison=text('div','');let comparisonRun:AbortController|undefined;
    const needsPaper=()=>state.canCompare&&Number(picker.value)!==(state.pinned??latest);
    function resetComparison(){
      comparisonRun?.abort();comparison.replaceChildren();detail.classList.remove('with-compare');
      apply.disabled=!latest||Number(picker.value)===state.pinned||needsPaper();
      compare.hidden=!needsPaper();compare.disabled=false;
    }
    const board=text('div','','template-board'),rail=text('aside','','template-rail'),stage=text('div','','template-stage');
    const draftChoices=new Map<TemplateSummary,HTMLButtonElement>();
    const choices=new Map<number,HTMLButtonElement>();
    function selectDraft(copy:TemplateSummary){
      picker.selectedIndex=-1;resetComparison();
      for(const [draft,choice] of draftChoices)choice.setAttribute('aria-pressed',String(draft===copy));
      for(const choice of choices.values())choice.setAttribute('aria-pressed','false');
      const edit=editDraftButton(copy);edit.classList.add('primary');
      const commands=[edit];if(latest)commands.push(button(copy!==item&&state.pinned?'ทาบร่างก่อนเผยแพร่':'ทาบกับรุ่นที่ใช้อยู่',()=>compareSavedDraft(item,copy,state.pinned??latest)));if(copy===item){
        const review=button('ตรวจร่างก่อนเผยแพร่',()=>{
          const surface=definitionPaper(item),frame=surface.querySelector('iframe')!;
          const note=text('p','กำลังเปิดกระดาษฉบับร่าง…');note.setAttribute('role','status');
          const content=text('div','');content.append(note,surface);
          publish.disabled=true;
          const screen=comparisonLayout('ตรวจร่างก่อนเผยแพร่เป็นรุ่น 1',()=>showBaseline(item,pane),content,publish);
          const ready=(event:MessageEvent)=>{
            if(event.origin!==location.origin||event.source!==frame.contentWindow||event.data?.type!=='flowdoc-paper-ready')return;
            window.removeEventListener('message',ready);
            const same=event.data.revision===state.revision&&event.data.fingerprint===state.fingerprint;
            note.textContent=same?'ฉบับร่างที่บันทึกครั้งที่ '+state.revision:'ร่างเปลี่ยนแล้ว กรุณากลับไปเปิดใหม่';
            publish.disabled=!same;
          };
          window.addEventListener('message',ready,{signal:controller.signal});
          panel.replaceChildren(status,screen);screen.querySelector('button')?.focus();
        });
        commands.push(latest?publish:review);
      }

      const header=paperHeader(copy===item?'ฉบับร่างปัจจุบัน':copy.name,...commands);
      stage.replaceChildren(header,definitionPaper(copy));
      addDraftPreview(copy,header.querySelector<HTMLElement>('.paper-commands')!);
    }
    function draftChoice(copy:TemplateSummary,title:string){
      const choice=button(title,()=>selectDraft(copy));draftChoices.set(copy,choice);rail.append(choice);
    }
    function selectVersion(){
      stage.classList.remove('paper-expanded');
      resetComparison();
      const version=Number(picker.value);
      for(const choice of draftChoices.values())choice.setAttribute('aria-pressed','false');
      for(const [v,choice] of choices)choice.setAttribute('aria-pressed',String(v===version));
      const page=text('div',state.canCompare?'กำลังเปิดกระดาษ…':'ยังไม่มีข้อมูลตัวอย่างสำหรับรุ่นนี้');
      compare.textContent='ทาบก่อนใช้รุ่น '+version;compare.classList.add('primary');
      apply.textContent='ยืนยันใช้รุ่น '+version;
      stage.replaceChildren(publishedHeader(version,()=>showPublishedApi(stage,item,version,state.pinned,selectVersion),[clone,compare]),page);
      compare.disabled=state.canCompare;
      if(!state.canCompare&&version)page.replaceChildren(definitionPaper(item,version));
      if(state.canCompare&&version)void firstPage(url,state,version).then(p=>{
        if(controller.signal.aborted||!page.isConnected)return;
        compare.disabled=false;
        const sheet=paperView(p,2,()=>{},{heading:'รุ่น '+version,points:[],pick:()=>{}});
        sheet.querySelector('h3')!.textContent='หน้า '+(p.pageIndex+1)+' / '+p.pageCount;
        page.replaceChildren(sheet);
      }).catch(()=>{if(!controller.signal.aborted&&page.isConnected)page.textContent='โหลดกระดาษไม่สำเร็จ';});
    }
    if(pane==='versions'){
      rail.append(text('h3','รุ่นที่เผยแพร่แล้ว'));
      for(const version of state.versions){
        const choice=versionChoice(version,state.pinned??latest,latest,()=>{picker.value=String(version);selectVersion();});
        choices.set(version,choice);rail.append(choice);
      }
    }else{
      rail.append(text('h3','ฉบับร่าง'));draftChoice(item,'ฉบับร่างปัจจุบัน');
      for(const linked of item.relatedDrafts??[]){
        const copy=items.find(row=>row.templateId===linked.id);
        if(copy){
          rail.append(editDraftButton(copy,'แก้ร่างต่อ · ร่างจากรุ่น '+linked.source));
          draftChoice(copy,'ดูร่างจากรุ่น '+linked.source);
        }
      }
    }
    board.append(rail,stage);
    picker.onchange=selectVersion;
    apply.disabled=!latest||Number(picker.value)===state.pinned;
    apply.onclick=()=>void change('/baseline','PUT',{version:Number(picker.value)});
    publish.onclick=async()=>{
      if(await confirmPublication(item.name,latest+1,state.pinned)&&publish.isConnected&&!controller.signal.aborted)
        await change('/publish-baseline','POST',{revision:state.revision,fingerprint:state.fingerprint});
    };
    const clone=text('button','คัดลอกรุ่นที่เลือกเป็นร่าง');clone.id='clone-review';clone.disabled=!latest;
    clone.onclick=()=>{
      comparisonRun?.abort();detail.classList.add('with-compare');
      const view=text('div','');panel.replaceChildren(view);
      void openDraftReview(view,url,item.name,state,Number(picker.value),controller.signal,()=>showBaseline(item,pane));
    };
    label.hidden=true;
    compare.onclick=()=>{
      comparisonRun?.abort();comparisonRun=new AbortController();apply.disabled=true;
      const version=Number(picker.value);
      const screen=comparisonLayout('ทาบรุ่น '+(state.pinned??latest)+' กับรุ่น '+version,()=>{
        comparisonRun?.abort();panel.replaceChildren(status,label,board);selectVersion();
      },comparison,apply);
      panel.replaceChildren(status,screen);screen.querySelector('button')?.focus();
      baselineCompare(comparison,url,state,version,AbortSignal.any([controller.signal,comparisonRun.signal]),ready=>{apply.disabled=!ready;});
    };
    panel.replaceChildren(status,label,board);
    if(pane==='draft')selectDraft(item);
    else if(latest)selectVersion();
    else stage.replaceChildren(text('p','ยังไม่มีรุ่นที่เผยแพร่','document-pane-empty'));

  }catch{if(!controller.signal.aborted)panel.textContent='โหลดรุ่นที่ใช้งานไม่ได้';}
}
function definitionPaper(item:TemplateSummary,version?:number){
  const frame=document.createElement('iframe');
  frame.title=version?'กระดาษรุ่น '+version:'กระดาษฉบับร่าง';
  frame.className='library-paper-frame';
  const params=new URLSearchParams({id:item.templateId,view:'paper'});
  if(version){params.set('version',String(version));params.set('fit','page');}
  if(company)params.set('company',company);
  const surface=text('div','','library-paper-surface');
  const notice=text('div','','paper-loading');
  const sheet=text('div','','paper-placeholder');
  sheet.setAttribute('aria-hidden','true');
  sheet.append(text('i','','placeholder-heading'),text('i','','placeholder-rule'),text('i','','placeholder-line'),text('i','','placeholder-line'),text('i','','placeholder-line'));
  const message=text('span','กำลังเปิด'+frame.title,'paper-loading-message');
  message.setAttribute('role','status');
  const retry=button('ลองเปิดอีกครั้ง',()=>{
    delete surface.dataset.failed;
    frame.inert=true;
    message.textContent='กำลังเปิด'+frame.title;
    frame.src='/phase1-editor.html?'+params;
  });
  retry.className='paper-retry';
  notice.append(sheet,message,retry);
  frame.inert=true;
  frame.addEventListener('load',()=>{
    if(!frame.contentDocument?.querySelector('#editor'))paperLoadFailed(surface);
  });
  surface.append(frame,notice);
  frame.src='/phase1-editor.html?'+params;
  return surface;
}
function paperLoadFailed(surface:HTMLElement){
  surface.dataset.failed='true';
  surface.dispatchEvent(new Event('paper-settled'));
  surface.querySelector<HTMLElement>('.paper-loading-message')!.textContent='เปิดกระดาษไม่ได้';
}
window.addEventListener('message',(event:MessageEvent)=>{
  if(event.origin!==location.origin||!['flowdoc-paper-ready','flowdoc-paper-failed'].includes(event.data?.type))return;
  for(const frame of document.querySelectorAll<HTMLIFrameElement>('.library-paper-surface > iframe')){
    if(frame.contentWindow!==event.source)continue;
    const notice=frame.nextElementSibling as HTMLElement;
    if(event.data.type==='flowdoc-paper-failed'){paperLoadFailed(frame.parentElement!);return;}
    frame.inert=false;
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)notice.hidden=true;
    else{
      // Keep the cover over the first composited iframe frame.
      notice.style.pointerEvents='none';
      const transition=notice.animate([{opacity:1},{opacity:0}],{duration:110,easing:'ease-out'});
      transition.finished.then(()=>notice.hidden=true,()=>notice.hidden=true);
    }
    frame.parentElement!.dispatchEvent(new Event('paper-settled'));
    return;
  }
});
function issuerLabel(item:TemplateSummary){
  if(item.issuerVersion===undefined)return undefined;
  const active=item.issuerVersion===null?'ตรวจรุ่นที่ระบบรับงานใช้ไม่ได้':'ระบบรับงานใช้รุ่น '+item.issuerVersion;
  return active+' · เผยแพร่ล่าสุด '+(item.publishedVersions?.[0]??'—');
}
let releaseIssuerPapers:(()=>void)|undefined;
function clearIssuerPapers(){
  releaseIssuerPapers?.();releaseIssuerPapers=undefined;
}
function compareIssuer(stage:HTMLElement,item:TemplateSummary,version:number,back:()=>void){
  const state=item.issuerBaseline!;
  const body={version,pinned:state.pinned,latest:state.versions[0]};
  const api='/api/editor-phase1/drafts/'+encodeURIComponent(item.templateId);
  const note=text('p','กำลังจัดกระดาษทั้งสองรุ่นด้วยข้อมูล SRS ชุดเดียวกัน…');
  const view=text('div','','compare-papers');
  const content=text('div','');
  const apply=button('ยืนยันใช้รุ่น '+version,async()=>{
    apply.disabled=true;
    try{
      const reply=await fetch(api+'/baseline',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      if(!reply.ok)throw Error();
      await load();
      const fresh=items.find(row=>row.templateId===item.templateId);
      if(fresh&&note.isConnected)openDetails(fresh);
    }catch{note.textContent='ยืนยันผลไม่ได้ กรุณาเปิดคลังใหม่เพื่อตรวจรุ่นที่ใช้อยู่';}

  });
  apply.disabled=true;content.append(note,view);
  const screen=comparisonLayout('ทาบรุ่น '+item.issuerVersion+' กับรุ่น '+version,back,content,apply);
  stage.replaceChildren(screen);screen.querySelector('button')?.focus();
  void (async()=>{
    try{
      const reply=await fetch(api+'/compare-baseline',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      if(!reply.ok)throw Error();
      const result=await reply.json() as {papers:{version:number;pdf:string}[]};
      if(!view.isConnected)return;
      const {renderComparison}=await import('./issuer-compare');
      if(!view.isConnected)return;
      await renderComparison(view,result.papers,dispose=>{releaseIssuerPapers=dispose;});
      if(!view.isConnected)return;
      note.textContent='ตัวอย่างเอกสารจาก API · ข้อมูลชุดเดียวกัน';apply.disabled=false;
    }catch{if(view.isConnected)note.textContent='เปิดกระดาษไม่ได้ กรุณากลับไปลองอีกครั้ง';}
  })();
}
type CompanyBaseline={
  review?:{required:boolean;last:{revision:number;by:string}|null};
  latest:number;
  pinned:number|null;
  revision:number;
  fingerprint:string;
  consumer:{label:string};
};

function updateDocumentVersionSummary(item:TemplateSummary,release?:CompanyBaseline){
  const summary=detail.querySelector('.document-version-summary');
  if(!summary)return;
  const canRead=item.canRead!==false;
  const versions=item.publishedVersions??item.libraryVersions?.versions;
  const revision=release?.revision??item.revision;
  const latest=release?.latest??versions?.[0];
  const canSeeApi=companyOwner||item.canPublish===true||Boolean(item.libraryVersions);
  const mode=release?release.pinned===null?'ตามรุ่นล่าสุด':'ตรึงรุ่นไว้':
    item.libraryVersions?item.libraryVersions.pinned===null?'ตามรุ่นล่าสุด':'ตรึงรุ่นไว้':'';
  const runningVersion=release?release.pinned??release.latest:item.issuerVersion??item.libraryVersions?.pinned??item.libraryVersions?.versions[0];
  const releaseLabel=latest?'รุ่น '+latest:latest===0||versions?'ยังไม่มีรุ่นเผยแพร่':'ไม่มีข้อมูลรุ่นที่เปิดได้';
  const apiLabel=runningVersion?'รุ่น '+runningVersion:release?'ยังไม่มีรุ่นให้ใช้':canSeeApi?'ยังไม่ได้อ่านสถานะ':'ไม่มีข้อมูลที่บัญชีนี้เปิดได้';
  const values=[
    {label:'ร่างปัจจุบัน',value:canRead?(revision===null?'ยังไม่มีร่าง':'ร่าง '+revision):'ไม่มีสิทธิ์เปิดร่าง',note:''},
    {label:'เผยแพร่ล่าสุด',value:releaseLabel,note:''},
    {label:'รุ่นที่ API ใช้',value:apiLabel,note:runningVersion?mode:''}
  ];
  summary.replaceChildren(...values.map(({label,value,note})=>{
    const part=text('div','');
    part.append(text('dt',label),text('dd',value));
    if(note)part.querySelector('dd')!.append(text('small',note));
    return part;
  }));
}

function updateDocumentWorkspaceLinks(item:TemplateSummary){
  const links=detail.querySelector<HTMLElement>('.document-workspace-links');
  if(!links||!company)return;
  const destination=(manage:string,label:string)=>{
    const params=new URLSearchParams({phase1:'1',company:String(company),manage,documentId:item.templateId});
    const link=text('a',label,'document-context-link');
    link.href='/library.html?'+params;
    return link;
  };
  const allowed=workspaceContext?.company===company?workspaceContext.canReadGuide:
    !workspaceContext&&document.documentElement.dataset.workspaceGuide==='true';
  links.replaceChildren();
  if(companyOwner)links.append(destination('access','ตรวจสิทธิ์ของโครงนี้'));
  if(allowed)links.append(destination('integration','การเชื่อมต่อ API'));
}

function showDocumentUtility(item:TemplateSummary,pane:DetailPane){
  const actions=detail.querySelector('#detail-actions')!;
  actions.replaceChildren();
  if(!phase1)return;
  const summary=text('dl','','document-version-summary');
  summary.setAttribute('aria-label','สถานะร่าง รุ่นเผยแพร่ และ API');
  actions.append(summary);
  updateDocumentVersionSummary(item);
  if(!company)return;
  const contextual=text('div','','document-context-actions');
  const links=text('nav','','document-workspace-links');
  links.setAttribute('aria-label','จัดการโครงนี้');
  contextual.append(links);actions.append(contextual);
  updateDocumentWorkspaceLinks(item);
  if(pane==='versions'||!item.readOnly||item.canRead!==true)return;
  const route='/api/companies/'+encodeURIComponent(company)+'/drafts/'+encodeURIComponent(item.templateId)+'/access';
  return fetch(route,{signal:AbortSignal.timeout(8000)}).then(async response=>{
    if(!response.ok||!detail.open||!contextual.isConnected)return false;
    const rights=await response.json();
    if(!detail.open||!contextual.isConnected)return false;
    if(rights?.canReview===true){
      const review=button('เปิดเพื่อตรวจร่าง',()=>openEditor(item));
      review.classList.add('primary');contextual.prepend(review);
    }
    return rights?.canRead===true&&rights.readOnly===true&&rights.canReview===false;
  }).catch(()=>false);
}

window.addEventListener('flowdoc:workspace-context',event=>{
  const context=(event as CustomEvent<{company:string;canReadGuide:boolean}>).detail;
  if(!context||context.company!==company)return;
  workspaceContext=context;
  const item=items.find(row=>row.templateId===location.hash.slice(1));
  if(detail.open&&item)updateDocumentWorkspaceLinks(item);
});

function publicationNotice(id:string,message:string){
  if(!detail.open||location.hash.slice(1)!==id)return;
  let notice=detail.querySelector<HTMLElement>('.company-publication-result');
  if(!notice){
    notice=text('p','','company-publication-result');
    notice.setAttribute('role','status');
    detail.querySelector('#baseline-controls')!.before(notice);
  }
  notice.textContent=message;
}

function showCompanyRelease(item:TemplateSummary,version:number|undefined,stage:HTMLElement,frame:HTMLIFrameElement){
  baselineRequest?.abort();
  const controller=new AbortController(),signal=controller.signal;
  baselineRequest=controller;
  const url='/api/companies/'+encodeURIComponent(String(company))+'/drafts/'+encodeURIComponent(item.templateId);
  const tools=stage.querySelector<HTMLElement>('.paper-commands')!;
  const canUseCommand=!version||companyOwner;
  const info=text('p','กำลังอ่านรุ่นสำหรับ API…');
  info.id='company-release-status';info.setAttribute('role','status');const releasePanel=text('div','','company-release-panel');
  if(canUseCommand){stage.querySelector('.paper-heading')!.after(releasePanel);releasePanel.append(info);}
  let state:CompanyBaseline|undefined;
  let paper:{revision:number;fingerprint:string}|undefined;
  let busy=false,confirming=false;
  let publishDialog:AbortController|undefined;
  const publicationUrl=url+'/publish-baseline';
  const command=button(version?'ตรึง API ไว้ที่รุ่น '+version:'เผยแพร่ร่าง',()=>void choose());
  command.id=version?'baseline-apply':'baseline-publish';
  if(canUseCommand)tools.append(command);
  command.disabled=true;

  const reviewLine=text('p','','meta');
  if(!version)info.before(reviewLine);
  const policy=document.createElement('select');
  if(!version&&companyOwner){
    const label=text('label','กติกาการเผยแพร่ ');
    policy.append(new Option('เผยแพร่ได้เลย','open'),new Option('ต้องตรวจร่างล่าสุดก่อนเผยแพร่','review'));
    policy.disabled=true;label.hidden=true;label.append(policy);reviewLine.before(label);
    policy.onchange=async()=>{
      const required=policy.value==='review';
      busy=true;update();
      try{
        const response=await fetch(url+'/review-policy',{method:'PUT',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({required})});
        if(!response.ok)throw Error();
        if(state)state.review=await response.json();
      }catch{
        if(!signal.aborted){state=undefined;info.textContent='บันทึกกติกาไม่ได้ กรุณาเปิดรายละเอียดใหม่เพื่อตรวจสอบ';}
      }finally{busy=false;update();}
    };
  }
  function update(){
    if(!state)return;
    const current=state.pinned?'ปักรุ่น '+state.pinned:state.latest?'ตามรุ่นล่าสุด (รุ่น '+state.latest+')':'ยังไม่มีรุ่นเผยแพร่';
    info.textContent=state.consumer.label+' · '+current;
    const sameDraft=paper?.revision===state.revision&&paper.fingerprint===state.fingerprint;
    const review=state.review;
    const reviewed=review?.last?.revision===state.revision;
    if(!version){
      if(policy.parentElement)policy.parentElement.hidden=!review;
      policy.disabled=busy||confirming||!review;
      policy.value=review?.required?'review':'open';
      if(review){
        reviewLine.textContent=reviewed?'ร่าง '+state.revision+' ตรวจแล้วโดย '+review.last!.by:
          'ร่าง '+state.revision+(review.required?' รอตรวจ':' ยังไม่มีผู้ตรวจ · เผยแพร่ได้เลย')+
          (review.last?' · '+review.last.by+' ตรวจร่าง '+review.last.revision+' แล้ว':'');
      }
      command.textContent='เผยแพร่เป็นรุ่น '+(state.latest+1);
      if(!paper)info.append(' · กำลังเปิดกระดาษร่าง');
      else if(!sameDraft)info.append(' · ร่างเปลี่ยนแล้ว กรุณาเปิดรายละเอียดอีกครั้ง');
    }
    const pending=version?undefined:pendingPublication(publicationUrl);
    if(pending){
      command.textContent='ส่งคำขอเดิมสำหรับรุ่น '+(pending.latest+1)+' อีกครั้ง';
      info.textContent='ยังยืนยันผลคำขอเดิมไม่ได้ · หากรุ่นนี้เผยแพร่แล้ว ระบบจะแสดงผลเดิม';
    }
    command.disabled=busy||confirming||(!pending&&(version?state.pinned===version:!sameDraft||(!!review?.required&&!reviewed)));
  }
  async function refresh(){
    try{
      const response=await fetch(url+(companyOwner?'/baseline':'/publication-state'),{signal});
      if(!response.ok)throw Error();
      state=await response.json() as CompanyBaseline;
      if(!signal.aborted){
        updateDocumentVersionSummary(item,state);
        update();
      }
    }catch{
      if(!signal.aborted){
        info.textContent='อ่านสถานะรุ่นไม่ได้ กรุณาเปิดรายละเอียดอีกครั้ง';command.disabled=true;
        const value=detail.querySelector('.document-version-summary>div:last-child dd');
        if(value?.textContent==='ยังไม่ได้อ่านสถานะ')value.textContent='อ่านสถานะไม่ได้';
      }
    }
  }
  if(!canUseCommand){void refresh();return;}
  if(!version){
    let checking=false;
    const checkReview=async()=>{
      if(checking||busy||!state?.review||signal.aborted||!stage.isConnected||!detail.open||document.hidden)return;
      const seen=state.review;
      checking=true;
      try{
        const response=await fetch(url+'/review-policy',{signal});
        if(!response.ok)return;
        const review=await response.json();
        if(!busy&&state?.review===seen&&!signal.aborted){
          if(publishDialog&&seen.required!==review.required){
            publishDialog.abort();
            publicationNotice(item.templateId,review.required&&review.last?.revision!==state.revision?
              'กติกาเปลี่ยนแล้ว · ต้องตรวจร่าง '+state.revision+' ก่อนเผยแพร่':
              'กติกาการเผยแพร่เปลี่ยนแล้ว · ตรวจสถานะปัจจุบันก่อนยืนยันอีกครั้ง');
          }
          state.review=review;update();
        }
      }catch{/* The publication endpoint always rechecks the current revision. */}
      finally{checking=false;}
    };
    const interval=window.setInterval(checkReview,5000);
    window.addEventListener('focus',checkReview,{signal});
    signal.addEventListener('abort',()=>clearInterval(interval),{once:true});
  }
  async function choose(){
    if(!state||command.disabled)return;
    detail.querySelector('.company-publication-result')?.remove();
    const seen=state;
    confirming=true;command.disabled=true;
    if(version){
      const confirmation=text('div','','paper-commands');
      const cancel=button('ยกเลิก',()=>{confirming=false;confirmation.remove();update();command.focus();});
      const ok=button('ยืนยันใช้รุ่น '+version,()=>{confirmation.remove();void send(seen);});
      ok.id='company-confirm-baseline';ok.classList.add('primary');
      confirmation.append(text('span',seen.consumer.label+' · '+(seen.pinned?'จากรุ่น '+seen.pinned:'จากการตามรุ่นล่าสุด')+' เป็นรุ่น '+version),cancel,ok);
      info.after(confirmation);cancel.focus();return;
    }
    publishDialog=new AbortController();
    const dialogSignal=AbortSignal.any([signal,publishDialog.signal]);
    const pending=pendingPublication(publicationUrl);
    const nextVersion=(pending?.latest??seen.latest)+1;
    const effect=pending?'ส่งคำขอเดิมอีกครั้ง หากครั้งก่อนสำเร็จแล้วจะได้รุ่นเดิม หากยังไม่สำเร็จจะเผยแพร่ร่างที่เคยยืนยัน':
      seen.pinned?undefined:seen.consumer.label+' จะใช้รุ่น '+nextVersion+' เมื่อคำขอไม่ระบุรุ่น';
    const confirmed=await confirmPublication(item.name,nextVersion,seen.pinned,effect,dialogSignal);
    publishDialog=undefined;
    if(!confirmed){
      confirming=false;update();return;
    }
    await send(seen,pending);
  }
  async function send(seen:CompanyBaseline,pending?:PublicationRequest){
    if(busy||signal.aborted||!command.isConnected)return;
    confirming=false;busy=true;command.disabled=true;
    try{
      const response=version?await fetch(url+'/baseline',{
        method:'PUT',signal,headers:{'Content-Type':'application/json'},
        body:JSON.stringify({version,latest:seen.latest,pinned:seen.pinned})
      }):await publishWithReceipt(publicationUrl,pending??{
        revision:seen.revision,fingerprint:seen.fingerprint,latest:seen.latest,requestId:crypto.randomUUID()
      });
      if(!response.ok){
        if(!version&&response.status===403){
          command.disabled=true;
          publicationNotice(item.templateId,pending?'สิทธิ์เผยแพร่ถูกถอนแล้ว · ตรวจผลคำขอเดิมไม่ได้ กรุณาให้เจ้าของตรวจรายการรุ่น':'สิทธิ์เผยแพร่โครงนี้ถูกถอนแล้ว · คำขอนี้ไม่ได้สร้างรุ่นใหม่');
          await load(true);return;
        }
        if(!version&&response.status===409){
          const error=(await response.json().catch(()=>null))?.error;
          if(error==='review_required'){
            publicationNotice(item.templateId,'ต้องตรวจร่าง '+seen.revision+' ก่อนเผยแพร่ · คำขอนี้ไม่ได้สร้างรุ่นใหม่');
          }else{
            const result=await fetch(url+(companyOwner?'/baseline':'/publication-state'));
            const latest:CompanyBaseline|undefined=result.ok?await result.json():undefined;
            publicationNotice(item.templateId,latest&&latest.latest>seen.latest?
              'มีการเผยแพร่รุ่น '+latest.latest+' แล้ว · คำขอนี้ไม่ได้สร้างรุ่นซ้ำ':
              'ร่างเปลี่ยนแล้ว · ตรวจร่างล่าสุดที่แสดงก่อนยืนยันเผยแพร่อีกครั้ง');
          }
          await load(true);
          if(!signal.aborted)await refresh();
          return;
        }
        info.textContent=response.status===409?'ร่างหรือรุ่นเปลี่ยนไป กรุณาเปิดรายละเอียดใหม่ก่อนยืนยันอีกครั้ง':
          response.status===403?'บัญชีนี้ไม่มีสิทธิ์ทำรายการแล้ว':'บันทึกไม่สำเร็จ กรุณาเปิดรายละเอียดเพื่อตรวจสถานะ';
        return;
      }
      if(version){await refresh();}
      else{
        const result=await response.json() as {version:number};
        info.textContent='เผยแพร่รุ่น '+result.version+' แล้ว';
        const continueToVersion=!signal.aborted&&detail.dataset.detailPane==='draft';
        await load(true);
        const fresh=items.find(row=>row.templateId===item.templateId);
        if(continueToVersion&&detail.open&&location.hash.slice(1)===item.templateId&&detail.dataset.detailPane==='draft'&&fresh?.publishedVersions?.includes(result.version))
          openDetails(fresh,true,result.version,'versions');
        publicationNotice(item.templateId,'เผยแพร่รุ่น '+result.version+' แล้ว · '+seen.consumer.label+
          (seen.pinned?' ยังใช้รุ่น '+seen.pinned:' ใช้รุ่นล่าสุด'));
      }
    }catch{
      if(!signal.aborted){
        busy=false;
        if(!version&&pendingPublication(publicationUrl))update();
        else info.textContent='ยืนยันผลไม่ได้ กรุณาเปิดรายละเอียดเพื่อตรวจสถานะ';
      }
    }finally{busy=false;}
  }
  window.addEventListener('message',event=>{
    if(event.origin!==location.origin||event.source!==frame.contentWindow||event.data?.type!=='flowdoc-paper-ready')return;
    paper={revision:event.data.revision,fingerprint:event.data.fingerprint};
    update();
  },{signal});
  void refresh();
}
function canOpenDraftPreview(item:TemplateSummary){
  return phase1&&item.canRead!==false&&!!item.revision&&
    (!!company||!!document.querySelector('meta[name="flowdoc-personal-preview"][content="1"]'));
}
function addDraftPreview(item:TemplateSummary,actions:HTMLElement,readerPreview?:Promise<boolean>){
  if(!canOpenDraftPreview(item))return;
  const add=()=>{
    if(!actions.isConnected)return;
    const preview=button('ลองข้อมูล / Preview',()=>openEditor(item,'preview'));
    actions.append(preview);
  };
  if(!item.readOnly)add();
  else void readerPreview?.then(allowed=>{if(allowed)add();});
}

function showTemplate(item:TemplateSummary,selectedVersion?:number,readerPreview?:Promise<boolean>,pane?:DetailPane){
  const panel=document.querySelector<HTMLElement>('#baseline-controls')!;
  const board=text('div','','template-board'),rail=text('aside','','template-rail'),pages=text('div','','paper-stage-stack');
  let stage=text('section','','template-stage');
  pages.append(stage);
  let shown:HTMLElement|undefined;
  let requested:number|undefined;
  const versions=item.publishedVersions??item.libraryVersions?.versions??[];
  const canOpenDraft=item.canRead!==false;
  const summary=text('p',issuerLabel(item)??(versions.length?'เผยแพร่ล่าสุด · รุ่น '+versions[0]+'　·　ไม่มีข้อมูลรุ่นที่ระบบรับงานใช้':
    item.publishedVersions?'ยังไม่มีรุ่นที่เผยแพร่':'ไม่มีข้อมูลรุ่นสำหรับมุมมองนี้'));
  summary.id='baseline-status';

  const picks=new Map<number,HTMLButtonElement>();
  function select(version?:number){
    const key=version??0;
    if(company && requested===key && stage.isConnected && !stage.querySelector('[data-failed]'))return;
    requested=key;
    const previous=shown;
    if(company && previous){
      if(stage!==previous)stage.remove();
      stage=text('section','','template-stage');
      stage.classList.add('incoming-paper');stage.inert=true;pages.append(stage);
      previous.inert=true;
      for(const [id,choice] of picks)choice.toggleAttribute('data-loading',id===key);
    }
    if(company)detail.dataset.selectedVersion=String(version??0);
    stage.classList.remove('paper-expanded');
    clearIssuerPapers();
    if(!company||!previous)for(const [key,choice] of picks)choice.setAttribute('aria-pressed',String(key===(version??0)));
    const commands:HTMLButtonElement[]=[];
    const restore=()=>{panel.replaceChildren(...(company?[board]:[summary,board]));select(version);};
    if(!version&&phase1&&!item.readOnly)commands.push(editDraftButton(item));
    if(!version&&item.issuerVersion)commands.push(button('ทาบกับรุ่นที่ใช้อยู่',()=>compareSavedDraft(item,item,item.issuerVersion!)));
    if(version&&item.issuerBaseline&&version!==item.issuerVersion){
      commands.push(button('ทาบก่อนใช้รุ่น '+version,()=>{const area=text('div','');panel.replaceChildren(summary,area);compareIssuer(area,item,version,restore);}));
    }
    if(version&&item.revision!==null&&item.canRead!==false)commands.push(button('ทาบกับฉบับร่าง',()=>{
      const papers=text('div','','compare-papers');
      for(const tag of [version,undefined]){
        const side=text('section','');
        side.append(text('h3',tag?'รุ่น '+tag:'ฉบับร่างปัจจุบัน'),definitionPaper(item,tag));
        papers.append(side);
      }
      const screen=comparisonLayout('ทาบรุ่น '+version+' กับฉบับร่าง',restore,papers);panel.replaceChildren(summary,screen);screen.querySelector('button')?.focus();
    }));
    commands[0]?.classList.add('primary');
    const header=version&&phase1&&!company&&!item.readOnly?publishedHeader(version,()=>showPublishedApi(stage,item,version,item.issuerVersion,restore),commands):paperHeader(version?'รุ่น '+version+' · อ่านอย่างเดียว':item.readOnly?'ฉบับร่างปัจจุบัน · อ่านอย่างเดียว':'ฉบับร่างปัจจุบัน',...commands);
    stage.replaceChildren(header);
    if(!version)addDraftPreview(item,header.querySelector<HTMLElement>('.paper-commands')!,readerPreview);
    if(phase1&&(version||item.revision!==null)){
      const surface=definitionPaper(item,version);stage.append(surface);
      if(company){
        const next=stage;
        surface.addEventListener('paper-settled',()=>{
          if(next!==stage || !next.isConnected)return;
          if(previous && previous!==next){
            if(matchMedia('(prefers-reduced-motion: reduce)').matches)previous.remove();
            else{
              previous.classList.add('leaving-paper');
              const fade=previous.animate([{opacity:1},{opacity:0}],{duration:130,easing:'ease-out'});
              fade.finished.then(()=>previous.remove(),()=>previous.remove());
            }
          }
          next.classList.remove('incoming-paper');next.inert=false;shown=next;
          for(const [id,choice] of picks){choice.removeAttribute('data-loading');choice.setAttribute('aria-pressed',String(id===key));}
        });
      }
      if(company&&(companyOwner||item.canPublish))showCompanyRelease(item,version,stage,surface.querySelector('iframe')!);
    }
    else stage.append(text('p',phase1?'ยังไม่มีโครงบนกระดาษ':'มุมมองนี้แสดงข้อมูลคลังเท่านั้น'));
  }
  function addChoice(label:string,version?:number){
    const choice=version?versionChoice(version,item.issuerVersion,versions[0],()=>select(version)):button(label,()=>select());picks.set(version??0,choice);rail.append(choice);
  }

  if(pane!=='draft'){
    if(!company||item.publishedVersions)rail.append(text('h3','รุ่นที่เผยแพร่แล้ว'));
    for(const version of versions)addChoice('รุ่น '+version,version);
    if(!versions.length&&(!company||item.publishedVersions))rail.append(text('small',item.publishedVersions?'ยังไม่มีรุ่นเผยแพร่':'ไม่มีข้อมูล'));
  }
  if(!pane&&canOpenDraft){rail.append(text('h3',item.readOnly?'โครงเอกสาร':'ฉบับร่าง'));addChoice(item.readOnly?'ต้นฉบับ':'ฉบับร่างปัจจุบัน');}
  if((pane==='versions'||!canOpenDraft)&&!versions.length){
    const empty=text('section','','document-pane-empty');
    empty.append(text('h3','ยังไม่มีรุ่นที่เผยแพร่'),text('p','เมื่อมีรุ่นที่บัญชีนี้เปิดได้ จะแสดงที่นี่'));
    panel.replaceChildren(empty);
    return;
  }
  if(pane==='draft'){board.classList.add('draft-board');board.append(pages);}
  else board.append(rail,pages);
  panel.replaceChildren(...(company?[board]:[summary,board]));
  if(pane==='draft')select();
  else if(canOpenDraft||versions.length){
    const defaultVersion=pane==='versions'||!company||!canOpenDraft?versions[0]:undefined;
    select(selectedVersion&&versions.includes(selectedVersion)?selectedVersion:defaultVersion);
  }
}
function activeVersion(item:TemplateSummary){
  return item.issuerVersion??item.libraryVersions?.pinned??item.libraryVersions?.versions[0];
}
function compareSavedDraft(parent:TemplateSummary,copy:TemplateSummary,version:number){
  baselineRequest?.abort();clearIssuerPapers();
  const panels=text('div','','compare-papers');
  for(const [label,paper] of [
    ['ระบบรับงานใช้ · รุ่น '+version,definitionPaper(parent,version)],
    [copy.name+' · ร่างที่บันทึกครั้งที่ '+copy.revision,definitionPaper(copy)]
  ] as const){
    const side=text('section','');side.append(text('h3',label),paper);panels.append(side);
  }
  const url=new URL(location.href);url.searchParams.delete('compareDraft');
  const back=()=>{history.replaceState(null,'',url);openDetails(parent);};
  const link=parent.relatedDrafts?.find(row=>row.id===copy.templateId);
  const latest=parent.libraryVersions?.versions[0];
  const endpoint='/api/editor-phase1/drafts/';
  const notice=text('p','','meta');notice.setAttribute('role','status');
  const content=text('div','');content.append(notice,panels);
  let confirm:HTMLButtonElement|undefined;
  if(link&&latest&&parent.libraryVersions?.pinned===version){
    notice.textContent='ร่างจากรุ่น '+link.source+' · บันทึกครั้งที่ '+copy.revision+' · หลังเผยแพร่ API ยังใช้รุ่น '+version;
    confirm=button('เผยแพร่เป็นรุ่น '+(latest+1),async()=>{
      if(!await confirmPublication(parent.name,latest+1,version)||!confirm!.isConnected)return;
      confirm!.disabled=true;
      try{
        const draftResponse=await fetch(endpoint+copy.templateId);
        if(!draftResponse.ok)throw Error();
        const {value}=await draftResponse.json();
        if(value.revision!==copy.revision){notice.textContent='ร่างเปลี่ยนแล้ว กลับคลังเพื่อเปิดทาบอีกครั้ง';return;}
        const response=await fetch(endpoint+parent.templateId+'/publish-review',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({id:copy.templateId,source:link.source,revision:value.revision,fingerprint:value.fingerprint,
            latest,pinned:version,comparedVersion:version})});
        if(!response.ok){notice.textContent=response.status===409?'ร่างหรือรุ่นเปลี่ยนแล้ว หรือร่างนี้เผยแพร่แล้ว กรุณากลับคลังเพื่อตรวจรุ่น':'เผยแพร่ไม่สำเร็จ กรุณากลับคลังเพื่อตรวจสถานะ';return;}
        const published=(await response.json()).value.version;
        await load();returnToLibrary();
        const current=items.find(row=>row.templateId===parent.templateId)?.libraryVersions;
        if(current?.versions.includes(published))status.textContent='เผยแพร่รุ่น '+published+' แล้ว · ระบบรับงาน API ใช้รุ่น '+current.pinned;
      }catch{notice.textContent='ตรวจผลเผยแพร่ไม่ได้ กรุณากลับคลังแล้วรีเฟรช';}
    });
  }
  const screen=comparisonLayout(confirm?'ตรวจร่างก่อนเผยแพร่':'ทาบโครงฉบับร่างกับรุ่นที่ใช้อยู่',back,content,confirm);
  const edit=editDraftButton(copy,'กลับไปแก้ร่าง');screen.querySelector('.paper-commands')!.append(edit);
  document.querySelector('#baseline-controls')!.replaceChildren(screen);
  screen.querySelector('button')?.focus();
}
function canOpenDetails(item:TemplateSummary){
  return !company||item.canRead!==false||Array.isArray(item.publishedVersions);
}

const detailPaneLabels={overview:'ภาพรวม',draft:'ร่างและการตรวจ',versions:'รุ่นเผยแพร่'} as const;
type DetailPane=keyof typeof detailPaneLabels;
const detailTabs=document.querySelector<HTMLElement>('#detail-tabs')!;

function availablePanes(item:TemplateSummary):DetailPane[]{
  const panes:DetailPane[]=['overview'];
  if(!phase1)return panes;
  if(item.canRead!==false)panes.push('draft');
  if(Array.isArray(item.publishedVersions)||item.libraryVersions)panes.push('versions');
  return panes;
}

function showOverview(item:TemplateSummary,panes:DetailPane[],readerPreview?:Promise<boolean>){
  const panel=document.querySelector<HTMLElement>('#baseline-controls')!;
  const overview=text('div','','document-overview');
  const stage=text('section','','template-stage');
  const canReadDraft=item.canRead!==false&&item.revision!==null;
  const version=canReadDraft?undefined:(item.publishedVersions??item.libraryVersions?.versions)?.[0];
  stage.append(paperHeader(version?'กระดาษรุ่นเผยแพร่ '+version:'กระดาษฉบับร่าง'));
  if(phase1&&(canReadDraft||version))stage.append(definitionPaper(item,version));
  else stage.append(text('p',phase1?'ยังไม่มีกระดาษที่บัญชีนี้เปิดได้':'มุมมองนี้แสดงข้อมูลคลังเท่านั้น','document-pane-empty'));
  const actions=text('section','','document-overview-actions');
  if(phase1&&canReadDraft&&!item.readOnly){
    const edit=editDraftButton(item);edit.classList.add('primary');actions.append(edit);
  }
  if(panes.includes('draft'))actions.append(button('เปิดร่างและการตรวจ',()=>openDetails(item,true,undefined,'draft')));
  if(panes.includes('versions'))actions.append(button('ดูรุ่นเผยแพร่',()=>openDetails(item,true,undefined,'versions')));
  overview.append(stage);
  if(actions.childElementCount){actions.prepend(text('h3','ทำงานต่อ'));overview.append(actions);}
  panel.replaceChildren(overview);
  if(canReadDraft)addDraftPreview(item,actions,readerPreview);
  if(!company||(!companyOwner&&!item.canPublish))return;
  const controller=new AbortController();baselineRequest=controller;
  const route='/api/companies/'+encodeURIComponent(company)+'/drafts/'+encodeURIComponent(item.templateId)+(companyOwner?'/baseline':'/publication-state');
  void fetch(route,{signal:controller.signal}).then(async response=>{
    if(!response.ok)throw Error();
    const release=await response.json() as CompanyBaseline;
    if(!controller.signal.aborted&&overview.isConnected)updateDocumentVersionSummary(item,release);
  }).catch(()=>{
    if(!controller.signal.aborted&&overview.isConnected){
      const value=detail.querySelector('.document-version-summary>div:last-child dd');
      if(value?.textContent==='ยังไม่ได้อ่านสถานะ')value.textContent='อ่านสถานะไม่ได้';
    }
  });
}

function showCustomerReviewSubmissions(companyId:string,item:TemplateSummary){
  const section=text('section','','template-stage');
  section.id='customer-review-submissions';
  const heading=text('h3','ร่างที่ลูกค้าส่ง');
  heading.id='customer-review-submissions-heading';
  section.setAttribute('aria-labelledby',heading.id);
  const status=text('p','กำลังอ่านร่างที่ส่ง…');
  status.setAttribute('role','status');
  const list=text('ol','');
  const retry=button('ลองโหลดรายการอีกครั้ง',()=>void loadSubmissions());
  retry.hidden=true;
  section.append(heading,status,list,retry);
  detail.querySelector('#baseline-controls')!.prepend(section);

  async function loadSubmissions(){
    retry.hidden=true;
    status.textContent='กำลังอ่านร่างที่ส่ง…';
    try{
      const url='/api/companies/'+encodeURIComponent(companyId)+'/drafts/'+encodeURIComponent(item.templateId)+'/review-submissions';
      const response=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(15000)});
      if(!section.isConnected)return;
      if(response.status===403||response.status===404){section.remove();return;}
      if(!response.ok)throw Error('Review submissions unavailable');
      const result=await response.json() as {items:ReviewSubmission[]};
      if(!section.isConnected)return;
      const rows=result.items.slice().sort((a,b)=>b.submittedAt.localeCompare(a.submittedAt));
      status.textContent=rows.length?'':'ยังไม่มีร่างที่ส่งให้ตรวจ';
      list.replaceChildren(...rows.map((row,index)=>{
        const details=['ฉบับร่าง '+row.draftRevision,'จากรุ่น '+row.sourceVersion,reviewSubmissionStatus(row.status)];
        if(index===0)details.unshift('ล่าสุด');
        const line=text('li','');
        const title=text('strong',details.join(' · '));
        const date=new Date(row.submittedAt);
        const submittedAt=Number.isNaN(date.getTime())?'':new Intl.DateTimeFormat('th-TH',{dateStyle:'medium',timeStyle:'short'}).format(date);
        const sender=row.submittedKeyId
          ? ['ระบบ '+row.submittedBy+' ('+row.submittedKeyId.slice(0,8)+')',row.parentOrigin,'งาน '+row.externalJobId]
          : [row.submittedBy];
        const metadata=text('span',[...sender,submittedAt].filter(Boolean).join(' · '));
        if(row.submittedKeyId)metadata.title='รหัสระบบ '+row.submittedKeyId;
        const query=new URLSearchParams({company:companyId,id:row.draftId,submission:row.submissionId,template:item.templateId,view:'preview'});
        const open=text('a','เปิดเพื่อตรวจร่าง');
        open.href='/phase1-editor.html?'+query;
        line.append(title,document.createTextNode(' '),metadata,document.createTextNode(' '),open);
        return line;
      }));
    }catch{
      if(!section.isConnected)return;
      status.textContent='โหลดร่างที่ส่งไม่สำเร็จ';
      retry.hidden=false;
    }
  }

  void loadSubmissions();
}

let listScroll=0;
function openDetails(item:TemplateSummary,updating=false,initialVersion?:number,targetPane?:DetailPane){
  if(!canOpenDetails(item))return;
  const url=new URL(location.href);
  const sameDocument=url.hash.slice(1)===item.templateId;
  const panes=availablePanes(item);
  const requested=targetPane??(initialVersion?'versions':sameDocument?url.searchParams.get('detailTab'):null);
  const pane=panes.find(value=>value===requested)??'overview';
  const selected=pane==='versions'?(initialVersion??(sameDocument?Number(detail.dataset.selectedVersion):undefined)):undefined;
  clearIssuerPapers();
  url.hash=item.templateId;
  if(pane==='overview')url.searchParams.delete('detailTab');else url.searchParams.set('detailTab',pane);
  if(targetPane||!sameDocument)url.searchParams.delete('compareDraft');
  if(url.href!==location.href){
    if(targetPane||initialVersion||!sameDocument)history.pushState(null,'',url);
    else history.replaceState(null,'',url);
  }
  detail.dataset.detailLocation=url.href;
  detail.dataset.detailPane=pane;
  if(pane!=='versions')delete detail.dataset.selectedVersion;
  document.querySelector('#detail-name')!.textContent = item.name;
  document.querySelector('#detail-key')!.textContent = item.docKey;
  const revisionLabel=!company&&item.revision!==null&&item.canRead!==false?'Revision '+item.revision:'';
  document.querySelector('#detail-info')!.textContent =
    [accessLabel(item), revisionLabel, item.canRead===false?'':updatedAt(item)].filter(Boolean).join(' · ');
  baselineRequest?.abort();
  detail.classList.add('template-detail');
  detail.classList.remove('with-compare');
  if(!detail.open){listScroll=window.scrollY;detail.show();}
  detailTabs.replaceChildren(...panes.map(value=>{
    const tab=button(detailPaneLabels[value],()=>openDetails(item,true,undefined,value));
    tab.dataset.detailTab=value;
    tab.setAttribute('aria-controls','baseline-controls');
    tab.setAttribute('aria-pressed',String(value===pane));
    return tab;
  }));
  detailTabs.hidden=panes.length===1;
  document.querySelector('#baseline-controls')!.setAttribute('aria-label',detailPaneLabels[pane]);
  const readerPreview=showDocumentUtility(item,pane);
  if(!updating){
    detail.querySelector('.company-publication-result')?.remove();
    document.querySelector<HTMLButtonElement>('#return-library')!.focus({preventScroll:true});
    window.scrollTo(0,0);
  }
  const requestedCopy=url.searchParams.get('compareDraft');
  const copy=items.find(row=>row.templateId===requestedCopy);
  const active=activeVersion(item);
  if(copy&&active&&(item===copy||item.relatedDrafts?.some(link=>link.id===copy.templateId))){
    compareSavedDraft(item,copy,active);return;
  }
  if(pane==='overview')showOverview(item,panes,readerPreview);
  else if(!company&&item.libraryVersions&&!item.readOnly)void showBaseline(item,pane);
  else showTemplate(item,selected,readerPreview,pane);
  if(company&&pane==='draft')showCustomerReviewSubmissions(company,item);
  if(targetPane)detailTabs.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({preventScroll:true});
}

function closeMenus(except?: HTMLDetailsElement) {
  for (const menu of cards.querySelectorAll<HTMLDetailsElement>('details[open]')) {
    if (menu !== except) menu.open = false;
  }
}

function editDraftButton(item:TemplateSummary,label='แก้ร่าง'){
  const control=button(label,()=>{if(!compactLibrary.matches)openEditor(item);});
  control.dataset.desktopBuild='';
  return control;
}

function openEditor(item: TemplateSummary,view?:'preview') {
  try{sessionStorage.setItem('flowdoc:open:'+item.templateId, String(performance.timeOrigin + performance.now()));}catch{/* Editor navigation does not need timing storage. */}
  const params=new URLSearchParams({id:item.templateId,from:location.hash.slice(1)||item.templateId});
  if(company)params.set('company',company);
  const pane=detail.open?detail.dataset.detailPane:undefined;
  if(pane==='draft'||pane==='versions')params.set('fromTab',pane);
  if(view||compactLibrary.matches)params.set('view','preview');
  location.assign('/phase1-editor.html?'+params);
}

function coverEdition(item:TemplateSummary):CoverEdition|undefined{
  const published=company?item.publishedVersions?.[0]:undefined;
  if(published && Number.isSafeInteger(published) && published>0)return {kind:'published',number:published};
  if((!company||item.canRead===true)&&item.revision!==null&&item.revision>0)return {kind:'draft',number:item.revision};
}

function card(item: TemplateSummary) {
  const element = document.createElement('article');
  element.className = 'card';
  element.dataset.docKey=item.docKey;
  element.dataset.templateId=item.templateId;

  const surface=text('div','','card-main');
  const open = document.createElement('button');
  open.type = 'button';
  open.className = 'card-open';
  open.disabled=!canOpenDetails(item);
  open.setAttribute('aria-label',(open.disabled?'เห็นเฉพาะรายการ ':'เปิดรายละเอียด ')+item.name);
  open.onclick=()=>openDetails(item);

  const thumbnail = document.createElement('span');
  thumbnail.className = 'thumbnail';
  const paper = document.createElement('span');
  paper.className = 'paper';
  paper.innerHTML = paperIcon; // Constant icon. Database fields are rendered as text.
  const edition=workspaceCardCovers&&coverEdition(item);
  if(edition){
    const fallback=paper.cloneNode(true) as HTMLElement;
    fallback.classList.add('card-cover-fallback');
    fallback.setAttribute('aria-hidden','true');
    thumbnail.append(fallback);
  }
  paper.append(text('span', 'ยังไม่มีภาพตัวอย่าง'));
  const cover=!edition&&phase1&&(!company||item.canRead)&&covers.find(c=>c.templateId===item.templateId&&c.revision===item.revision);
  thumbnail.append(paper);
  if(cover){
    const image=new Image();
    image.alt='หน้าแรกของ '+item.name;
    image.loading='lazy';image.decoding='async';image.className='cover-image';
    image.addEventListener('load',()=>{
      void image.decode().then(()=>{
        if(!image.isConnected)return;
        paper.hidden=true;
        image.dataset.ready='';
      },()=>image.remove());
    },{once:true});
    image.addEventListener('error',()=>image.remove(),{once:true});
    image.src='/library-covers/'+cover.artifact;
    thumbnail.append(image);
  }

  const caption = document.createElement('span');
  caption.className = 'caption';
  caption.append(text('span', item.name, 'card-title'));
  const latest=(item.publishedVersions??item.libraryVersions?.versions)?.[0];
  caption.append(text('span',issuerLabel(item)??(latest?'เผยแพร่ล่าสุด · รุ่น '+latest:accessLabel(item)),'meta'));
  const versions=item.libraryVersions;
  if(versions?.versions.length){
    const latest=versions.versions[0],active=versions.pinned??latest;
    caption.replaceChildren(text('span',item.name,'card-title'),text('span',versionStatus(active,latest),'meta'));
    if(!edition&&versions.canCompare){
      void firstPage('/api/editor-phase1/drafts/'+encodeURIComponent(item.templateId),versions,active).then(p=>{
        const sheet=paperView(p,3,()=>{}).querySelector('svg')!;
        // Each thumbnail and detail sheet has its own glyph definitions.
        sheet.setAttribute('aria-hidden','true');thumbnail.replaceChildren(sheet);
      }).catch(()=>{});
    }
  }
  caption.prepend(text('span',latest?'เผยแพร่แล้ว':accessLabel(item),'card-kind'));
  if(edition){
    const label=edition.kind==='published'?'รุ่นเผยแพร่ '+edition.number:'ฉบับร่าง · บันทึกครั้งที่ '+edition.number;
    caption.append(text('span',label,'card-cover-edition'));
    caption.append(text('span','เปิดภาพตัวอย่างไม่ได้','card-cover-status'));
    element.classList.add('with-card-cover');
    element.dataset.coverKind=edition.kind;
    workspaceCardCovers!.add(element,surface,item.templateId,company||null,edition);
  }
  if(!open.disabled)caption.append(text('span','ดูรายละเอียด →','card-link'));
  open.append(thumbnail, caption);
  surface.append(open);

  const menu = document.createElement('details');
  menu.className = 'menu';
  const toggle = text('summary', '⋯');
  toggle.setAttribute('aria-label', 'ตัวเลือก ' + item.name);
  toggle.onclick = () => closeMenus(menu);
  const actions = document.createElement('div');
  actions.className = 'menu-actions';
  const view = text('button',latest?'ดูรุ่นที่เผยแพร่':'รายละเอียดโครง');
  view.type = 'button';
  view.disabled=open.disabled;
  if(view.disabled)view.title='ไม่มีสิทธิ์เปิดอ่านโครงนี้';
  view.onclick = () => {menu.open=false;openDetails(item,false,latest);};
  actions.append(view);
  if(phase1&&!item.readOnly&&item.canRead!==false)actions.append(editDraftButton(item));
  menu.append(toggle, actions);
  menu.onkeydown = event => {
    if (event.key === 'Escape' && menu.open) {
      menu.open = false;
      toggle.focus();
    }
  };
  element.append(surface);
  if(!open.disabled&&!item.readOnly&&canOpenDraftPreview(item)){
    const previewActions=text('div','','card-preview-actions');
    previewActions.append(button('เปิด Preview',()=>openEditor(item,'preview')));
    element.append(previewActions);
  }
  if(!open.disabled)element.append(menu);
  return element;
}

function render() {
  const query = search.value.trim().toLowerCase();
  const published=(item:TemplateSummary)=>Boolean(item.publishedVersions?.length||item.libraryVersions?.versions.length);
  const shown=items.filter(item=>{
    if(catalogStatus.value==='published'&&!published(item))return false;
    if(catalogStatus.value==='draft'&&(item.revision===null||item.canRead===false))return false;
    return [item.name,item.docKey].some(value=>value.toLowerCase().includes(query));
  });
  count.textContent = available ? shown.length + ' รายการ' : '';
  const ordered=shown.sort((a,b)=>{
    const primary=catalogSort.value==='published'?Number(published(b))-Number(published(a)):
      catalogSort.value==='recent'?(Date.parse(b.updatedAt)||0)-(Date.parse(a.updatedAt)||0):0;
    return primary||a.name.localeCompare(b.name,'th');
  });
  workspaceCardCovers?.reset();
  cards.replaceChildren(...ordered.map(card));
  if(available&&!shown.length){
    cards.append(text('p',query||catalogStatus.value?'ไม่พบโครงเอกสารที่ตรงกับเงื่อนไข':'ยังไม่มีโครงเอกสารในคลัง','empty'));
  }
}

function isSummary(value: unknown): value is TemplateSummary {
  if (!value || typeof value !== 'object') return false;
  const row = value as Partial<TemplateSummary>;
  return typeof row.templateId === 'string' && typeof row.name === 'string' &&
    typeof row.docKey === 'string' && typeof row.updatedAt === 'string' &&
    (row.readOnly === undefined || typeof row.readOnly === 'boolean') &&
    (row.description === null || typeof row.description === 'string') &&
    (row.revision === null || (typeof row.revision === 'number' && Number.isSafeInteger(row.revision)));
}

function switchWorkspace(){
  const next=phase1 && new URLSearchParams(location.search).get('company');
  if(next===company)return;
  if(detail.open)returnToLibrary();
  company=next;workspaceContext=undefined;loading=false;items=[];available=false;restoreLibrarySearch();
  catalogStatus.value='';catalogSort.value='published';
  cards.removeAttribute('data-catalog-loading');
  cards.removeAttribute('aria-busy');
  refresh.removeAttribute('data-updating');
  catalogLoadingNote.textContent='';
  status.textContent='';
  setCompanyOwner(false);
  render();
  void load();
}
window.addEventListener('flowdoc:workspace-change',switchWorkspace);
function refreshCompanyDetail(previous?:TemplateSummary){
  if(!company||!detail.open)return;
  const current=items.find(item=>item.templateId===location.hash.slice(1));
  if(!current||!canOpenDetails(current)){
    returnToLibrary();
    status.textContent='สิทธิ์เข้าถึงโครงนี้เปลี่ยนไป';
    return;
  }
  if(JSON.stringify(current)===JSON.stringify(previous))return;
  const revokedVersion=Number(detail.dataset.selectedVersion)>0
    && !current.publishedVersions?.includes(Number(detail.dataset.selectedVersion));
  const pending=!!document.querySelector('dialog.publication-confirm[open]');
  if(previous?.canPublish&&!current.canPublish&&!companyOwner)
    publicationNotice(current.templateId,'สิทธิ์เผยแพร่โครงนี้ถูกถอนแล้ว · คุณยังเปิดรายละเอียดที่มีสิทธิ์ได้');
  else if(pending && previous && previous.publishedVersions?.[0]!==current.publishedVersions?.[0])
    publicationNotice(current.templateId,'มีการเผยแพร่รุ่น '+current.publishedVersions?.[0]+' แล้ว · โปรดตรวจรุ่นปัจจุบัน');
  else if(pending && previous?.revision!==current.revision)
    publicationNotice(current.templateId,'ร่างเปลี่ยนแล้ว · ตรวจร่างล่าสุดที่แสดงก่อนยืนยันเผยแพร่อีกครั้ง');
  openDetails(current,true);
  if(revokedVersion){
    const message=text('p',current.canRead?'สิทธิ์ดูรุ่นนี้เปลี่ยนไป กำลังแสดงฉบับร่างที่ยังเปิดได้':'สิทธิ์ดูรุ่นนี้เปลี่ยนไป');
    message.setAttribute('role','status');
    document.querySelector('#baseline-controls')!.prepend(message);
  }
}

const catalogLoadingNote=document.querySelector<HTMLElement>('#catalog-loading-note')!;
async function load(quiet=false) {
  if (loading) return;
  const request=++catalogRequest;
  loading = true;
  let progressTimer:number|undefined;
  if(!quiet){
    refresh.disabled = true;
    if(!available)cards.setAttribute('aria-busy','true');
    progressTimer=window.setTimeout(()=>{
      if(request!==catalogRequest)return;
      if(available){
        refresh.dataset.updating='';
        catalogLoadingNote.textContent='กำลังอัปเดตรายการ';
      }else{
        cards.setAttribute('data-catalog-loading','');
        catalogLoadingNote.textContent='กำลังโหลดโครงเอกสาร';
      }
    },180);
  }
  let redraw=false;
  try {
    const response = await fetch(company ? '/api/companies/'+encodeURIComponent(company)+'/catalog' : phase1 ? '/api/editor-phase1/catalog' : '/api/library', {signal: AbortSignal.timeout(12000)});
    if(request!==catalogRequest)return;
    if(company&&response.status===401){location.replace('/');return;}
    if(company&&response.status===403){
      setCompanyOwner(false);items=[];available=false;redraw=true;
      refreshCompanyDetail();
      status.textContent='คุณยังไม่มีสิทธิ์ดูโครงในพื้นที่นี้';
      window.dispatchEvent(new CustomEvent('flowdoc:workspace-unavailable',{detail:company}));
      return;
    }
    const body: {items?: unknown; error?: string; isOwner?: boolean; canCreate?:boolean; canImport?:boolean; pdfImportMode?:PdfImportMode} = await response.json();
    if(request!==catalogRequest)return;
    if (body.error === 'phase1_disabled') {
      status.textContent = 'ยังไม่ได้เปิดคลังทดสอบเฟส 1';
      return;
    }
    if (body.error === 'source_disabled') {
      status.textContent = 'ยังไม่ได้เปิดแหล่งข้อมูล Oracle สำหรับหน้าคลังนี้';
      return;
    }
    if (!response.ok || !Array.isArray(body.items) || !body.items.every(isSummary)) throw Error('Catalog unavailable');
    const ownerChanged=companyOwner!==(body.isOwner===true);
    if(company)setCompanyOwner(body.isOwner===true,body.canCreate===true||body.isOwner===true);
    setImportWorkspace(company||null,body.canImport===true,body.pdfImportMode);
    const previous=detail.open&&!ownerChanged?items.find(item=>item.templateId===location.hash.slice(1)):undefined;
    redraw=redraw||!available||JSON.stringify(items)!==JSON.stringify(body.items);
    items = body.items;
    available = true;
    status.textContent = '';
    refreshCompanyDetail(previous);
  } catch {
    if(request!==catalogRequest)return;
    if(!quiet||!available)status.textContent = 'อ่านรายการจากฐานข้อมูลไม่ได้ ลองกดรีเฟรชอีกครั้ง';
  } finally {
    window.clearTimeout(progressTimer);
    if(request!==catalogRequest)return;
    loading = false;
    refresh.disabled = false;
    refresh.removeAttribute('data-updating');
    catalogLoadingNote.textContent='';
    cards.removeAttribute('aria-busy');
    cards.removeAttribute('data-catalog-loading');
    if(redraw)render();
  }
}

function recheckCompany(){
  if(company&&document.visibilityState==='visible')void load(true);
}
window.addEventListener('focus',recheckCompany);
document.addEventListener('visibilitychange',recheckCompany);
window.setInterval(()=>{if(company)recheckCompany();},5000);

document.addEventListener('click', event => {
  if (event.target instanceof Element && !event.target.closest('.menu')) closeMenus();
});
restoreLibrarySearch();
search.addEventListener('input',()=>{saveLibrarySearch();render();});
catalogStatus.addEventListener('change',render);
catalogSort.addEventListener('change',render);
refresh.addEventListener('click', event=>void load(!event.isTrusted));
function routeLibrary(){
  const item=items.find(row=>row.templateId===location.hash.slice(1));
  if(item&&canOpenDetails(item)){
    if(!detail.open||detail.dataset.detailLocation!==location.href)openDetails(item);
  }else if(detail.open)returnToLibrary();
}
function returnToLibrary(){
  const id=location.hash.slice(1);
  const url=new URL(location.href);url.hash='';url.searchParams.delete('compareDraft');url.searchParams.delete('detailTab');history.replaceState(null,'',url);
  if(detail.open)detail.close();
  const item=items.find(row=>row.templateId===id);
  if(item)cards.querySelector<HTMLButtonElement>('[data-doc-key="'+CSS.escape(item.docKey)+'"] .card-open')?.focus({preventScroll:true});
  window.scrollTo({top:listScroll,behavior:'instant'});
}
window.addEventListener('hashchange',routeLibrary);
window.addEventListener('popstate',routeLibrary);
document.querySelector<HTMLButtonElement>('#return-library')!.onclick=returnToLibrary;
detail.addEventListener('keydown',event=>{if(event.key==='Escape'&&detail.classList.contains('template-detail'))returnToLibrary();});
detail.addEventListener('close',()=>{if(!detail.open){clearIssuerPapers();baselineRequest?.abort();document.querySelector('#baseline-controls')!.replaceChildren();document.querySelector('#detail-actions')!.replaceChildren();}});
void load().then(()=>{
  routeLibrary();
  document.documentElement.dataset.libraryRouteReady='true';
  window.dispatchEvent(new Event('flowdoc:library-route-ready'));
});
