import {loadImportPages} from './import-result-pages';
import type {PDFDocumentProxy} from 'pdfjs-dist';
import {readImportFields} from './import-pdf-fields';
import {showImportFieldReview} from './import-pdf-field-review';
import {mountPdfPreview} from './import-pdf-preview';
import {importReviewMessage} from './import-pdf-review-status';

const MOCK_BASE_CREDITS = 100;
const MOCK_INCLUDED_PAGES = 3;
const MOCK_EXTRA_PAGE_CREDITS = 20;
const INVALID_IMPORT_STATUS = 'ได้รับข้อมูลสถานะนำเข้าไม่ครบ';

export type PdfImportMode = 'layout-review';
type PageRange = {start: number; end: number};

function mergeRanges(ranges: PageRange[]): PageRange[] {
  const merged: PageRange[] = [];
  for (const range of ranges.sort((left, right) => left.start - right.start)) {
    const previous = merged.at(-1);
    if (previous && range.start <= previous.end + 1) {
      previous.end = Math.max(previous.end, range.end);
    } else {
      merged.push({...range});
    }
  }
  return merged;
}

function parseRanges(selection: string, totalPages: number): PageRange[] | null {
  if (!selection.trim()) return [];
  const ranges: PageRange[] = [];
  for (const part of selection.split(',')) {
    const match = /^(\d+)(?:\s*[-–]\s*(\d+))?$/.exec(part.trim());
    if (!match) return null;
    const start = Number(match[1]);
    const end = Number(match[2] ?? match[1]);
    if (start < 1 || end < start || end > totalPages) return null;
    ranges.push({start, end});
  }

  return mergeRanges(ranges);
}

function removePage(ranges: PageRange[], page: number): PageRange[] {
  return ranges.flatMap(range => {
    if (page < range.start || page > range.end) return [range];
    return [
      {start: range.start, end: page - 1},
      {start: page + 1, end: range.end},
    ].filter(range => range.start <= range.end);
  });
}

async function openPdf(file: File, signal: AbortSignal): Promise<PDFDocumentProxy> {
  const [pdf, worker, data] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?worker&url'),
    file.arrayBuffer(),
  ]);
  signal.throwIfAborted();
  pdf.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdf.getDocument({data});
  const destroy = () => task.destroy().catch(() => {});
  const abort = () => { void destroy(); };
  signal.addEventListener('abort', abort, {once: true});
  try {
    return await task.promise;
  } catch (error) {
    signal.removeEventListener('abort', abort);
    if (!signal.aborted) await destroy();
    throw error;
  }
}

export function setupPdfImportDialog() {
  const labLiveImport = !!document.querySelector('meta[name="flowdoc-live-import"]');
  let liveImport=labLiveImport;
  let layoutReview = false;
  const startButtonLabel = () => layoutReview ? 'ตรวจโครงจาก PDF' : 'สร้างโครงด้วย AI';
  let company=new URLSearchParams(location.search).get('company');
  let companyBase=company?'/api/companies/'+encodeURIComponent(company):undefined;
  let draftBase=companyBase?companyBase+'/drafts':'/api/editor-phase1/drafts';
  const editorLink=(id:string)=>'/phase1-editor.html?'+new URLSearchParams(company?{id,company}:{id});
  let uploadFile: File | undefined;
  const connectedTrial = !!document.querySelector('meta[name="flowdoc-maersk-import-trial"]');
  const open = document.querySelector<HTMLButtonElement>('#import-pdf')!;
  const dialog = document.querySelector<HTMLDialogElement>('#import-pdf-dialog')!;
  const dropZone = dialog.querySelector<HTMLDivElement>('#import-pdf-drop')!;
  const choose = dialog.querySelector<HTMLButtonElement>('#import-pdf-choose')!;
  const fileInput = dialog.querySelector<HTMLInputElement>('#import-pdf-file')!;
  const status = dialog.querySelector<HTMLElement>('#import-pdf-status')!;
  const quote = dialog.querySelector<HTMLElement>('#import-pdf-quote')!;
  const fileName = dialog.querySelector('#import-pdf-name')!;
  const keepImages = dialog.querySelector<HTMLInputElement>('#import-pdf-images')!;
  const keepBackground = dialog.querySelector<HTMLInputElement>('#import-pdf-background')!;
  const pages = dialog.querySelector<HTMLInputElement>('#import-pdf-pages')!;
  const pageError = dialog.querySelector<HTMLElement>('#import-pdf-page-error')!;
  const pageCount = dialog.querySelector('#import-pdf-page-count')!;
  const credits = dialog.querySelector('#import-pdf-credits')!;
  const preview = dialog.querySelector<HTMLElement>('#import-pdf-preview')!;
  const selection = dialog.querySelector<HTMLElement>('#import-pdf-selection')!;
  const review = dialog.querySelector<HTMLElement>('#import-pdf-fields')!;
  const total = dialog.querySelector<HTMLElement>('#import-pdf-total')!;
  const trialNote = dialog.querySelector<HTMLElement>('.import-pdf-trial-note')!;
  const clear = dialog.querySelector<HTMLButtonElement>('#import-pdf-clear')!;
  const confirm = dialog.querySelector<HTMLButtonElement>('#import-pdf-confirm')!;
  const closeButton = dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  let source: PDFDocumentProxy | undefined;
  let sourceHash = '';
  let request: {pages: string; id: string} | undefined;
  let creating = false;
  let fileSession: AbortController | undefined;
  let view: ReturnType<typeof mountPdfPreview> | undefined;

  const progress=dialog.querySelector<HTMLElement>('#import-progress')!;
  const views=dialog.querySelector<HTMLElement>('#import-views')!;
  const output=dialog.querySelector<HTMLElement>('#import-output')!;
  const downloadData=dialog.querySelector<HTMLButtonElement>('#import-data-download')!;
  downloadData.onclick=async()=>{
    if(!readyId)return;
    try{
      const response=await fetch(draftBase+'/'+encodeURIComponent(readyId)+(companyBase?'/temporary-data':''),{cache:'no-store'});
      if(!response.ok)throw Error('เปิดชุดข้อมูลไม่ได้');
      const body=await response.json();const value=companyBase?body:body.value;
      if(!value.importSample)throw Error('ชุดข้อมูลชั่วคราวหมดอายุแล้ว');
      const {exportData}=await import('./preview-workbook');
      const blob=await exportData(readyId,value.importSample,value.importImages);
      const url=URL.createObjectURL(blob),a=document.createElement('a');
      a.href=url;a.download='FlowDoc-'+readyId+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
    }catch(e){status.textContent=e instanceof Error?e.message:'ดาวน์โหลด Excel ไม่สำเร็จ';}
  };
  let readyId='';
  let readyPages:number[]=[];
  let resultPages:ReturnType<typeof loadImportPages>|undefined;
  let comparisonRun=0;
  function phase(i:number){
    progress.querySelectorAll('li').forEach((li,n)=>{
      const done=i<0||n<i;
      li.classList.toggle('step-done',done);
      if(n===i)li.setAttribute('aria-current','step');
      else li.removeAttribute('aria-current');
      li.setAttribute('aria-label',li.textContent+' · '+(done?'เสร็จแล้ว':n===i?'กำลังทำ':'รอดำเนินการ'));
    });
  }
  views.addEventListener('click',async e=>{
    const btn=(e.target as HTMLElement).closest<HTMLButtonElement>('button[data-mode]');
    if(!btn||!readyId||!fileSession||!source)return;
    const run=++comparisonRun, mode=btn.dataset.mode, signal=fileSession.signal;
    try{
      let papers:SVGSVGElement[]=[];
      if(mode!=='source'){
        status.textContent='กำลังเปิดกระดาษจาก Core…';
        resultPages??=loadImportPages(readyId,signal,draftBase,Boolean(companyBase));
        papers=await resultPages;
        if(mode==='overlay'){
          if(papers.length!==readyPages.length)throw Error('จำนวนหน้าโครงต่างจากหน้าที่เลือก ดูแยกได้ที่ “โครงที่ได้”');
          for(const [i,svg] of papers.entries()){
            const size=(await source.getPage(readyPages[i]!)).getViewport({scale:1});
            const box=svg.viewBox.baseVal;
            if(Math.abs(size.width-box.width)>1||Math.abs(size.height-box.height)>1)throw Error('ขนาดกระดาษต่างกัน ดูแยกได้ที่ “โครงที่ได้”');
          }
        }
      }
      if(run!==comparisonRun||signal.aborted)return;
      view?.overlay(new Map());
      output.replaceChildren();
      if(mode==='result')output.append(...papers);
      if(mode==='overlay')view?.overlay(new Map(papers.map((svg,i)=>[readyPages[i]!,svg])));
      preview.hidden=mode==='result';output.hidden=mode!=='result';
      views.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));
      status.textContent='';
    }catch(err){if(run===comparisonRun&&!signal.aborted){resultPages=undefined;status.textContent=err instanceof Error?err.message:'เปิดภาพโครงไม่ได้';}}
  });

  function reset() {
    dialog.classList.remove('import-running');preview.removeAttribute('aria-busy');
    downloadData.hidden=true;comparisonRun++;readyId='';readyPages=[];resultPages=undefined;
    progress.hidden=true;views.hidden=true;output.hidden=true;preview.hidden=false;output.replaceChildren();
    views.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode==='source')));
    delete status.dataset.error;
    fileName.textContent='เลือกเอกสารต้นฉบับ';choose.textContent='เลือกไฟล์ PDF';choose.disabled=false;
    if(liveImport)confirm.textContent=startButtonLabel();
    view?.dispose();
    view = undefined;
    fileSession?.abort();
    fileSession = undefined;
    source = undefined;
    uploadFile = undefined;
    sourceHash = '';
    request = undefined;
    dialog.classList.remove('is-reviewing');
    selection.hidden = false;
    review.hidden = true;
    review.querySelector('#import-pdf-field-list')!.replaceChildren();
    status.textContent = '';
    quote.hidden = true;
    total.hidden = true;
    confirm.hidden = false;
    confirm.disabled = true;
    pages.readOnly = false;
    dropZone.classList.remove('is-dragging');
  }

  const pageNav=dialog.querySelector<HTMLElement>('#import-page-nav div')!;
  pageNav.addEventListener('click',e=>{
    const target=(e.target as HTMLElement).closest('button');
    if(target)view?.goTo(Number(target.value));
  });
  function updateQuote() {
    if (!source) return;
    const totalPages = source.numPages;
    const ranges = parseRanges(pages.value, totalPages);
    const count = ranges?.reduce((sum, {start, end}) => sum + end - start + 1, 0) ?? 0;
    pages.setAttribute('aria-invalid', String(ranges === null));
    pageError.hidden = ranges !== null;
    pageError.textContent = ranges === null ? 'ระบุเลขหน้าตั้งแต่ 1 ถึง ' + totalPages : '';
    for(const button of pageNav.querySelectorAll('button')){
      const n=Number(button.value);
      button.classList.toggle('included',!!ranges?.some(range=>range.start<=n&&n<=range.end));
    }
    clear.disabled = pages.readOnly || pages.value === '';
    view?.update(ranges ?? [], ranges === null || pages.readOnly, pages.readOnly);
    confirm.disabled = count === 0 || pages.readOnly;
    if(liveImport && count>30){
      pageError.hidden=false;
      pageError.textContent=layoutReview ? 'เลือกได้สูงสุด 30 หน้าต่อครั้ง' : 'ชุดทดลองเลือกได้สูงสุด 30 หน้าต่อครั้ง';
      confirm.disabled=true;
    }
    if (count === 0) {
      pageCount.textContent = ranges ? 'เลือกอย่างน้อย 1 หน้า' : '';
      credits.textContent = '';
      return;
    }

    const price = MOCK_BASE_CREDITS + MOCK_EXTRA_PAGE_CREDITS * Math.max(0, count - MOCK_INCLUDED_PAGES);
    pageCount.textContent = 'อ่าน ' + count + ' จาก ' + totalPages + ' หน้า';
    credits.textContent = layoutReview ? '' : price.toLocaleString('th-TH') + ' เครดิต';
  }

  async function selectFile(files: FileList | null | undefined) {
    if (!files?.length) return;
    const [file] = files;
    reset();

    if (files.length !== 1) {
      status.textContent = 'กรุณาเลือก PDF ครั้งละหนึ่งไฟล์';
      return;
    }
    if (!/[.]pdf$/i.test(file.name) || file.size === 0) {
      status.textContent = 'กรุณาเลือกไฟล์ PDF ที่มีข้อมูล';
      return;
    }

    keepImages.checked = keepBackground.checked = false;
    status.textContent = 'กำลังนับหน้า PDF…';
    const controller = new AbortController();
    fileSession = controller;
    try {
      if (connectedTrial) {
        const bytes = await file.arrayBuffer();
        const digest = await crypto.subtle.digest('SHA-256', bytes);
        if (controller.signal.aborted) return;
        sourceHash = Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('');
      }
      const pdf = await openPdf(file, controller.signal);
      if (controller.signal.aborted) return;
      const count = pdf.numPages;
      if (count < 1) throw new Error('PDF has no pages');

      source = pdf;
      uploadFile = file;
      fileName.textContent = file.name+' · '+count+' หน้า';choose.textContent='เปลี่ยนไฟล์';
      pages.value = count === 1 ? '1' : '1-' + count;
      quote.hidden = false;
      total.hidden = false;
      status.textContent = '';
      pageNav.replaceChildren();
      for(let n=1;n<=count;n++){
        const button=document.createElement('button');
        button.type='button';button.value=String(n);button.textContent=String(n);
        button.setAttribute('aria-label','ไปที่หน้า '+n);pageNav.append(button);
      }
      view = mountPdfPreview(preview, pdf, togglePage);
      updateQuote();
    } catch (error) {
      if (controller.signal.aborted) return;
      controller.abort();
      fileSession = undefined;
      status.textContent = error instanceof Error && error.name === 'PasswordException'
        ? 'ไฟล์ PDF มีรหัสผ่าน กรุณาเลือกไฟล์ที่เปิดได้โดยไม่ใช้รหัส'
        : 'เปิด PDF ไม่ได้ กรุณาเลือกไฟล์อื่น';
    }
  }

  open.addEventListener('click', () => {
    reset();
    dialog.showModal();
  });
  if (connectedTrial) {
    confirm.textContent = 'สร้างร่าง Model 20';
    dropZone.querySelector('p')!.textContent = 'ลากไฟล์ Maersk ตัวอย่างมาวางที่นี่';
  }
  if (liveImport) {
    confirm.textContent = startButtonLabel();
    trialNote.textContent = 'เครดิตเป็นราคาทดลอง · การสร้างโครงใช้ API จริงและมีค่าใช้จ่าย';
  }
  dialog.addEventListener('cancel', event => {if (creating) event.preventDefault();});
  dialog.addEventListener('close', () => {
    if (!dialog.open) reset();
  });
  choose.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    void selectFile(fileInput.files);
    fileInput.value = '';
  });
  pages.addEventListener('input', updateQuote);
  clear.addEventListener('click', () => {
    pages.value = '';
    updateQuote();
  });
  function togglePage(page: number, included: boolean) {
    if (!source || pages.readOnly) return;
    const ranges = parseRanges(pages.value, source.numPages);
    if (!ranges) return;
    const selected = included
      ? mergeRanges([...ranges, {start: page, end: page}])
      : removePage(ranges, page);
    pages.value = selected.map(({start, end}) => start === end ? String(start) : start + '-' + end).join(', ');
    updateQuote();
  }
  async function createConnectedDraft(ranges: PageRange[]) {
    const selected: number[] = [];
    for (const {start, end} of ranges) {
      for (let page = start; page <= end; page++) selected.push(page);
    }
    const pageKey = selected.join(',');
    const assets = layoutReview ? [keepImages.checked?'images':'',keepBackground.checked?'background':''].filter(Boolean).join(',') : '';
    const requestKey = pageKey + '|' + assets;
    if (request?.pages !== requestKey) request = {pages: requestKey, id: crypto.randomUUID()};
    let needsReview = false;
    creating = true;progress.hidden=false;selection.hidden=true;phase(0);delete status.dataset.error;
    choose.disabled = true;
    closeButton.disabled = true;
    status.textContent = layoutReview ? 'กำลังเตรียมตรวจโครงจาก PDF…' : 'กำลังสร้างร่างผ่าน FlowDocMake…';
    try {
      if (liveImport && uploadFile) {
        dialog.classList.add('import-running');
        preview.setAttribute('aria-busy','true');
        confirm.textContent=layoutReview ? 'กำลังตรวจโครง…' : 'กำลังสร้างโครง…';
        const endpoint = (companyBase??'/api')+'/pdf-import/'+request.id;
        const activity = dialog.querySelector<HTMLElement>('#import-activity')!;
        const action = activity.querySelector<HTMLElement>('#import-action')!;
        const clock = activity.querySelector<HTMLElement>('#import-clock')!;
        const silence = activity.querySelector<HTMLElement>('#import-silence')!;
        const controls = activity.querySelector<HTMLElement>('#import-stall-actions')!;
        const stop = activity.querySelector<HTMLButtonElement>('#import-stop')!;
        const wait = activity.querySelector<HTMLButtonElement>('#import-wait')!;
        const labels: Record<string,string> = {
          upload:'กำลังส่ง PDF', extract:'กำลังแยกและอ่านหน้าที่เลือก', metrics:'อ่านหน้าที่เลือกแล้ว · กำลังวัดข้อความ',
          geometry:'กำลังเทียบตำแหน่งและกรอบของแต่ละหน้า', compare:'กำลังรอผลการเทียบรูปแบบจาก AI',
          request:'เทียบรูปแบบแล้ว · กำลังเตรียมข้อมูลสำหรับ AI', waiting:'กำลังรอคำตอบแรกจาก AI',
          receiving:'กำลังรับข้อมูลโครงจาก AI', padding:'ข้อมูลล่าสุดมีเพียงช่องว่างหรือเครื่องหมายคั่น · ยังไม่มีเนื้อหาโครงเพิ่ม', assemble:'ได้รับคำตอบแล้ว · กำลังประกอบโครง',
          'local-compose':'กำลังประกอบร่างจากข้อมูล PDF',
          schema:'กำลังตรวจโครงกับตัวแปร', layout:'กำลังตรวจการจัดหน้ากระดาษ', saving:'กำลังบันทึกร่าง'
        };
        const started = Date.now();
        let detail = 'upload', signalAt = started, stageAt = started, pollError = false;
        let snoozeUntil = 0, stopMessage = '', stopping = false;
        function duration(ms:number){
          const seconds=Math.floor(Math.max(0,ms)/1000);
          return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
        }
        function renderActivity(){
          const now=Date.now(), quiet=now-signalAt;
          const label=labels[detail] || 'กำลังรอสถานะจากระบบ';
          if(action.textContent!==label)action.textContent=label;
          clock.textContent='ขั้นนี้ '+duration(now-stageAt)+' นาที · '+((detail==='receiving'||detail==='padding')?'เนื้อหาโครงอัปเดตล่าสุด':'สถานะงานล่าสุด')+' '+duration(quiet)+' นาทีที่แล้ว';
          silence.textContent=stopMessage || (pollError?'ติดต่อระบบเพื่อตรวจสถานะไม่ได้ · กำลังเชื่อมต่ออีกครั้ง':quiet>=60000?'ยังไม่มีความคืบหน้าใหม่จากงานนี้':'');
          controls.hidden=quiet<60000 || now<snoozeUntil || detail==='upload' || detail==='saving' || stopping;
        }
        wait.onclick=()=>{snoozeUntil=Date.now()+60000;renderActivity();};
        stop.onclick=async()=>{
          stopping=true;stopMessage='กำลังขอหยุดงาน…';renderActivity();
          try{
            const res=await fetch(endpoint,{method:'DELETE',signal:AbortSignal.timeout(10000)});
            if(!res.ok)throw Error();
            stopMessage='ส่งคำขอหยุดแล้ว · รอระบบยืนยัน';
          }catch{stopping=false;stopMessage='ยังยืนยันการหยุดไม่ได้ · กำลังตรวจสถานะ';}
          renderActivity();
        };
        activity.hidden=false;renderActivity();
        const ticker=window.setInterval(renderActivity,1000);
        try{
        let response = await fetch(endpoint, {method:'POST',headers:{'Content-Type':'application/pdf','X-Selected-Pages':pageKey,...(assets?{'X-Keep-Pdf-Assets':assets}:{})},body:uploadFile});
        for (;;) {
          const result = await response.json().catch(() => {throw Error(INVALID_IMPORT_STATUS);});
          if (!result || typeof result !== 'object' || Array.isArray(result)) throw Error(INVALID_IMPORT_STATUS);
          if(result.stage==='stopped'){request=undefined;throw Error('หยุดงานนำเข้าแล้ว');}
          if (companyBase && result.stage === 'review') {
            const message = response.ok && importReviewMessage(result.code, result.pageNumbers, selected);
            if (!message) throw Error(INVALID_IMPORT_STATUS);
            request = undefined;
            needsReview = true;
            progress.hidden = true;
            selection.hidden = false;
            total.hidden = true;
            confirm.hidden = true;
            choose.textContent = 'เลือก PDF ไฟล์อื่น';
            status.textContent = message;
            return;
          }
          if(result.stage==='failed'||result.stage==='busy'||response.status===409) request=undefined;
          if (!response.ok || result.stage === 'failed' || result.stage === 'busy') {
            throw Error(result.reason || 'ไม่สามารถดำเนินการต่อได้');
          }
          if (result.stage === 'ready') {
            readyId=result.templateId;downloadData.hidden=false;readyPages=selected;phase(-1);views.hidden=false;
            status.textContent='สร้างโครงเรียบร้อยแล้ว เลือกมุมมองเพื่อเทียบกับต้นฉบับ';
            confirm.textContent='เปิดใน Editor';confirm.disabled=false;
            return;
          }
          if(!['prepare','generate','validate'].includes(result.stage))throw Error('ได้รับสถานะงานที่ไม่รู้จัก');
          phase(result.stage==='prepare'?0:result.stage==='validate'?2:1);
          detail=result.detail || ({prepare:'extract',generate:layoutReview?'local-compose':'waiting',validate:'assemble'}[result.stage as 'prepare'|'generate'|'validate']);
          signalAt=result.updatedAt || signalAt;
          stageAt=result.stageStartedAt || stageAt;
          status.textContent='';
          renderActivity();
          for(;;){
            await new Promise(resolve=>setTimeout(resolve,1800));
            try{
              response=await fetch(endpoint,{cache:'no-store',signal:AbortSignal.timeout(10000)});
              if(response.status>=500)throw Error();
              pollError=false;break;
            }catch{pollError=true;renderActivity();}
          }
        }
        }finally{clearInterval(ticker);activity.hidden=true;wait.onclick=null;stop.onclick=null;}
      }
      const response = await fetch('/api/editor-phase1/import/maersk', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({requestId: request.id, sha256: sourceHash, pages: selected}),
        signal: AbortSignal.timeout(120000),
      });
      const result = await response.json();
      if (!response.ok || !result.ok || !result.value?.templateId)
        throw Error(result.issues?.[0]?.code ?? 'IMPORT_FAILED');
      location.assign('/phase1-editor.html?id=' + encodeURIComponent(result.value.templateId));
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      progress.hidden=true;selection.hidden=false;status.dataset.error="true";
      pages.readOnly = false;
      updateQuote();
      status.textContent = liveImport ? (layoutReview ? 'ยังตรวจโครงไม่ได้ · ' : 'ยังเปิดร่างไม่ได้ · ') + code : code === 'MAERSK_PDF_NOT_MATCHED'
        ? 'ชุดทดลองนี้ใช้ไฟล์ Maersk ตัวอย่างเดิม กรุณาเลือกไฟล์นั้น'
        : 'ยังเปิดร่างไม่ได้ ลองกดสร้างร่างอีกครั้ง' + (/^[A-Z_]+$/.test(code) ? ' · ' + code : '');
    } finally {
      dialog.classList.remove('import-running');
      preview.removeAttribute('aria-busy');
      if(liveImport&&!readyId)confirm.textContent=startButtonLabel();
      creating = false;
      closeButton.disabled = false;
      choose.disabled = false;
      if (needsReview) choose.focus();
    }
  }
  confirm.addEventListener('click', async () => {
    if(readyId){location.assign(editorLink(readyId));return;}
    if (!source || !fileSession || !view) return;
    const ranges = parseRanges(pages.value, source.numPages);
    if (!ranges?.length) return;
    const {signal} = fileSession;
    delete status.dataset.error;
    pages.readOnly = true;
    updateQuote();
    if (liveImport || connectedTrial) {
      await createConnectedDraft(ranges);
      return;
    }
    status.textContent = 'กำลังอ่านตัวแปรจากหน้าที่เลือก…';
    try {
      const result = await readImportFields(source, ranges, signal);
      if (signal.aborted) return;
      status.textContent = '';
      selection.hidden = true;
      dialog.classList.add('is-reviewing');
      const selectedCount = ranges.reduce((sum, range) => sum + range.end - range.start + 1, 0);
      showImportFieldReview(review, result.fields, selectedCount, result.unreadablePages, occurrence => view?.showEvidence(occurrence));
    } catch {
      if (signal.aborted) return;
      progress.hidden=true;selection.hidden=false;status.dataset.error="true";
      pages.readOnly = false;
      selection.hidden = false;
      review.hidden = true;
      dialog.classList.remove('is-reviewing');
      updateQuote();
      status.textContent = 'อ่านตัวแปรไม่สำเร็จ กรุณาลองอีกครั้ง';
    }
  });

  dialog.addEventListener('dragover', event => {
    event.preventDefault();
    if (!event.dataTransfer?.types.includes('Files')) return;
    const overDropZone = event.composedPath().includes(dropZone);
    event.dataTransfer.dropEffect = overDropZone ? 'copy' : 'none';
    dropZone.classList.toggle('is-dragging', overDropZone);
  });
  dropZone.addEventListener('dragleave', event => {
    const nextTarget = event.relatedTarget;
    if (!(nextTarget instanceof Node) || !dropZone.contains(nextTarget)) {
      dropZone.classList.remove('is-dragging');
    }
  });
  dialog.addEventListener('drop', event => {
    event.preventDefault();
    dropZone.classList.remove('is-dragging');
    if (!creating && event.composedPath().includes(dropZone)) {
      void selectFile(event.dataTransfer?.files);
    }
  });
  return (selected:string|null,canImport:boolean,mode?:PdfImportMode)=>{
    if(company!==selected&&dialog.open){dialog.close();reset();}
    company=selected;companyBase=selected?'/api/companies/'+encodeURIComponent(selected):undefined;
    draftBase=companyBase?companyBase+'/drafts':'/api/editor-phase1/drafts';
    liveImport=selected?canImport:labLiveImport;
    layoutReview=Boolean(selected&&canImport&&mode==='layout-review');
    dialog.querySelector<HTMLElement>('#import-pdf-assets')!.hidden=!layoutReview;
    open.hidden=Boolean(selected&&!canImport);
    if(liveImport){
      confirm.textContent=startButtonLabel();
      trialNote.textContent=layoutReview ? 'ระบบตรวจโครงในเครื่องและแจ้งหน้าที่ต้องตรวจทาน' : 'การสร้างโครงเรียก API และมีค่าใช้จ่าย';
    }
  };

}
