import {importedCountGroups,updateImportedCounts} from './editor-import-totals';
import {advancesPaperEdit,paperCaretLine,paperCaretStops,paperFieldBox,paperFieldShape,paperOffsetMap,recordPaperEdit} from './paper-selection.mjs';
import {installMeasuredPaper} from './editor-measured-paper';
import {paperContainer,paperScopes,paragraphTargetsOwner,previewBox,previewCaption} from './editor-paper-targets';
import {adjacentCell,windowedCellKeys} from './editor-cell-selection';
import {mountCellAdd} from './editor-cell-add';
import {propertyOrder,columnShares,type PropertyCommand} from './editor-property-actions';
import {columnDiagram,columnPreset} from './editor-column-choices';
import {captureDockOrigin,paperToolFrame,resetDockOrigin} from './editor-paper-dock';
import {copyableRowContent,canDuplicatePlainRow,plainBodyTable,cellTextChildIds,linkedColumnIssue,linkedGridFor,tableColumnInsertProblem} from './editor-structure';
import {notifyEditorParent,closeEditorEmbedSession,editorEmbedSession,fetchEditorEmbed} from './editor-embed-session';
import {reviewSubmissionStatus,type ReviewSubmission} from './editor-review-submissions';
import {installInkPicker} from './ink-picker';
import {checkFonts,faceLabel,fixRun,fixStyle,inlineFace,matchesFace,type FontOption,type FontReadiness} from './editor-font-preflight';
import {explainWeight,fontNotice} from './font-notice';
import {installTemplateStyles} from './template-styles';
import {TextSelection} from 'prosemirror-state';
import {displayParagraphPart,mountWordParagraph} from './editor-word-paragraph';
import {mountColumnEdges} from './editor-column-edges';
import {pickTableSize} from './editor-table-picker';
import {newTableWidth,paperTableMetrics,warmWindowFonts} from './editor-structure';
import {nodeAt,replaceWindowNode} from './editor-fragment-update';
import {rowSaveTimings} from './row-save-timings.mjs';
import {DraftText,literalFont} from './shared-text-client.mjs';
import previewWorkerUrl from './preview-layout-worker.mjs?worker&url';
import {previewEngineFiles} from './preview-worker-assets.mjs';
import {PreviewPreload,prepareOpeningWorker,watchPreviewIntent,PreviewSession} from './preview-preload';
import {PagedTable,checkSlice,nextRows,type RowSlice} from './editor-paged-table';
import {windowRowOrder,reorderWindowRow,editedWindowCell,registerWindowTable,resizeWindowPair,transferRootOrder,windowGrid,windowTextIndex} from './editor-window-divider';
import {tableEdgesOnPaper,widthMenu} from './editor-table-controls';
import {droppedTop} from './editor-drag-edge';
import {mountRowGrips} from './editor-table-rows';
import {attachPaperFind,type PaperTextHit} from './editor-paper-find';
import {PaperWindows,inUse,rowThreshold,windowRows} from './editor-paper-window';
import {branchIndex,TreeWindows} from './editor-tree-window';
import {mountBlockGrips} from './editor-block-grips';
import './editor-block-grips.css';
import './editor-table-rows.css';
import {mountFrameResize,paperFrameSelector} from './editor-frame-resize';
import {treeIcon} from './editor-tree-icon';
import {addBand,addVariable,packageSources,setPackageTotal,sumSources,applyPart,canEditSectionContent,changePage,newDefinition,partValue,settings} from './editor-creation';
import type {Part} from './editor-creation';
import {openVisualAuthoring} from './editor-visual-authoring';
import {continuesTailEdit,mountTrial,trialTailDirection} from './editor-trial';
import {issuePanel, type IssueContext} from './editor-api-issue';
import {installTrialExport} from './editor-trial-export';
import {installPreviewShare} from './editor-preview-share';
import {mountPreviewWorkspace} from './editor-preview-workspace';
import {paperAnchor,restorePaperAnchor} from './workbench-paper-view';
import {mountPaperTextToolbar} from './paper-text-toolbar';
import {mountCanvasDrawers} from './editor-canvas-drawers';
import {draftSaveRequest,draftChangedAfterRequest,draftSaveNeedsRetry} from './editor-draft-save';
import {trialValueChanges} from '../scripts/trial-value-delta.mjs';
import {authoredTrialField,previewInput} from '../scripts/trial-preview-bindings.mjs';
import {probeTimeoutMs,tableProbeMode} from './preview-probe-policy.mjs';
import {visibleDraft,openingDraft,sameOpeningRows,rangeDraft} from './preview-first-page.mjs';
import {browserFont} from '../scripts/preview-worker-fonts.mjs';
import type {RetainedTrial,Trial,TrialTailDirection,TrialTailEdit} from './editor-trial';

import {memberSpanOptions,FormatBindingRequired,reorderTargets, canMoveBetweenCells, applyStructureChange, areaRowsAvailable, bottomAreaAvailable, canAppendColumn, canAddPlainRows, defaultCellPadding, groupSources, lengthInPoints, paddingSides, refKey, structureOrder} from './editor-structure';
import {canReachFooter,hasTableEnding,frameAvailableWidth,frameContentWidth,frameInsets,invalidateTextWidths,layoutDividerLimits,legacyFrameInfo,paperSizes,tableDividerLimits,tableEdges,type TableEdge,type StrokeStyle} from './editor-structure';
import type {MoveBinding, Band, Change, Definition, DocNode, Format, Fragment, Host, Inline, Length, Ref, Schema, Section} from './editor-structure';

type ImportedTableSize = {sectionId:string;tableId:string;rowId:string;detailRowId?:string;columnCount?:number;recordRows?:string[];frames?:number[][];formLines?:number[][];filledGrid?:boolean;illustrated?:boolean;heightPt:number;recordGapPt?:number;endingId?:string;closingGapPt?:number;overlapPt?:number};
type ImportedBackground={png:string;box:[number,number,number,number]};
type Draft = {templateImageKeys?:Record<string,string>;importBackgrounds?:Record<string,ImportedBackground>;importedTables?:ImportedTableSize[];fontReadiness?:FontReadiness;sourceVersion?:number;originalTemplateId?:string;submissionId?:string;submissionStatus?:ReviewSubmission['status'];excelPreview?:boolean;importImages?:import('./editor-trial').ImportImages;importSample?:import('./editor-trial').ImportedSample;tableMeasurement?:boolean;reviewBlocked?:boolean;canReview?:boolean;readOnly?:boolean;canSharePreview?:boolean;importSourcePages?:number[];templateId:string;docKey?:string;name:string;revision:number;fingerprint:string;definition:Definition};
type Outline = {id:string;ref:Ref;label:string;type:string;sectionRef:{current:Section;canEditContent:()=>boolean};format?:Format;children:Outline[];parent?:Outline;rowIndex?:number;node?:DocNode;band?:Band;inline?:Inline;detail?:string};
type FieldMark={keys:string[];xPt:number;yPt:number;widthPt:number;heightPt:number};
type DrawPage = {
  formMarks?:FieldMark[];
  frameHits?:{key:string;occurrence:string;xPt:number;yPt:number;widthPt:number;heightPt:number;outline?:boolean}[];
  widthPt: number; heightPt: number; backgroundColor: string; sectionDefinitionId?:string;
  sampleImages?: {xPt:number; yPt:number; widthPt:number; heightPt:number; color?:string; resourceId?:string}[];
  glyphs?:Record<string,string>;
  fills?: {xPt: number; yPt: number; widthPt: number; heightPt: number; color: string}[];
  borders?: {x1Pt: number; y1Pt: number; x2Pt: number; y2Pt: number; widthPt: number; color: string; style?:string}[];
  lines: {text: string; xPt: number; yPt: number; widthPt:number; heightPt:number; fontSizePt: number; baselineOffsetPt: number; color: string; weight?: number; scale?:number; glyphUses?:[string,number,number][]; edit?:PreviewEdit}[];
};
type TrialTab = {occurrence:string;pageIndex:number};
type PreviewEdit = {previous?:TrialTab;next?:TrialTab;key:string;occurrence:string;start:number;end:number;blank?:boolean;contentWidth?:number;align?:string;clusters:[number,number,number][]};
type WorkerFont={id:string;sha256:string}|{releaseId:string;faceId:string;weight:number;style:string;sha256:string};
type Preview = {more?:boolean;knownPages?:number;workerFonts?:WorkerFont[];priorityPages?:[number,DrawPage][];confirmedPages?:number[];formulaResults?:{instanceKey:string;values:Record<string,number>}[];fieldPages?:Record<string,number>;trialPatchBase?:boolean;blankMarkersOmitted?:boolean;pageKeys?:(string|null)[];pageSizes?:[number,number,string][];pageIndex?:number;previewId?:string;revision: number; fingerprint: string; engineVersion: string; engineMs: number; renderMs: number; layoutHash: string; renderPath?:string; pageCount: number; pages: DrawPage[]; paged?:boolean; entryCount?:number; imagePlacements?:number};
type ServiceReply = {ok: boolean; value?: Draft; expiresAt?:string; issues?: {code: string; path?:string}[]};
const q = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id)! as T;
const title = q('title'), status = q('status'), editor = q('editor'), tree = q('tree'), paper = q('paper'), variables = q('variables');
const form = q<HTMLFormElement>('rename'), input = q<HTMLInputElement>('section-name'), save = q<HTMLButtonElement>('save');
const defineTab = q<HTMLButtonElement>('define-tab'), previewTab = q<HTMLButtonElement>('preview-tab');
const saveAndReturnPreview=q<HTMLButtonElement>('save-and-return-preview');
const saveDraft=q<HTMLButtonElement>('save-structure'), reviewButton=q<HTMLButtonElement>('review-company-draft');
const workbar=q('editor-toolbar'), editorBadge=q('editor-badge'), reviewNotice=q('company-review-status');
const submitReviewDraft=q<HTMLButtonElement>('submit-review-draft');
const reviewSubmissionNotice=q('review-submission-status');
const retryReviewStatus=q<HTMLButtonElement>('retry-review-submission-status');
const conflict = q('conflict'), previewPanel = q('preview'), previewStatus = q('preview-status'), previewPaper = q('preview-paper');
const previous = q<HTMLButtonElement>('previous-page'), next = q<HTMLButtonElement>('next-page'), refreshPreview = q<HTMLButtonElement>('refresh-preview');
const jump=q<HTMLInputElement>('jump-page');
const previewUtils=q('preview-utils'), previewPageNavigation=q('preview-page-navigation');
const embedded=editorEmbedSession;
const editorFetch=embedded?fetchEditorEmbed:fetch;
const embedAccessExpired='เซสชัน Editor สิ้นสุดลง กรุณาเปิดใหม่จากเว็บไซต์ที่คุณใช้งาน';
const sharedPreview=location.pathname==='/shared-preview';
const editorQuery=new URLSearchParams(embedded?'':location.search);
const company=editorQuery.get('company');
const submissionId=company?editorQuery.get('submission'):null;
const submittedTemplateId=submissionId?editorQuery.get('template'):null;
const editorView=editorQuery.get('view');
const paperOnly=!sharedPreview&&!submissionId&&editorView==='paper';
const readPreviewRequested=!sharedPreview&&Boolean(company)&&(editorView==='preview'||!!submissionId);
const paperAuthoring=!sharedPreview&&!paperOnly&&!readPreviewRequested;
const unifiedPaper=paperAuthoring||readPreviewRequested;
if(unifiedPaper)document.body.classList.add('unified-paper-view');
const paperVersion=paperOnly?new URLSearchParams(location.search).get('version'):null;
const paperCover=paperOnly&&new URLSearchParams(location.search).get('cover')==='1';
if(paperOnly)document.body.classList.add('library-paper');
if(paperCover)document.body.classList.add('library-paper-cover');
const sharedPreviewHeaders:Record<string,string>=sharedPreview?{
  'X-FlowDoc-Preview-Share':location.hash.slice(1),
  'X-FlowDoc-Preview-Session':crypto.randomUUID()
}:{};
const shareUnavailable='ลิงก์หมดอายุหรือถูกยกเลิกแล้ว กรุณาขอลิงก์ใหม่';
const benchmark=!embedded&&!sharedPreview&&!readPreviewRequested&&sessionStorage.getItem('flowdoc:benchmark-preview')==='1';
const canvasPreview=editorQuery.get('previewRenderer')==='canvas';
const resumablePreview=!sharedPreview&&editorQuery.get('previewEngine')==='resume';
const fullTrialTransport=!embedded&&(editorQuery.get('previewTransport')==='full'||
  sessionStorage.getItem('flowdoc:full-trial-transport')==='1');
let pendingPage:AbortController|undefined;
const editorApi=embedded?'/api/editor/embed/drafts':company?'/api/companies/'+encodeURIComponent(company)+'/drafts':'/api/editor-phase1/drafts';
const editorLibraryLink=q<HTMLAnchorElement>('editor-library-link');
const compactWorkbench=matchMedia('(max-width:800px)');
const compactPreviewMedia=matchMedia('(max-width:800px), (hover:none) and (pointer:coarse)');
const compactPreviewOnly=()=>compactPreviewMedia.matches&&!sharedPreview&&!paperOnly;
document.body.toggleAttribute('data-compact-preview',compactPreviewOnly());
const buildPanels=q('build-panels').querySelectorAll<HTMLButtonElement>('button[data-panel]');
const editorAddPanel=q('editor-add-panel');
const editorAddToggle=q<HTMLButtonElement>('build-add-panel');
if(paperAuthoring){
  document.body.classList.add('paper-authoring');
  const header=document.querySelector<HTMLElement>('.editor-title')!;
  const revisionRow=header.querySelector<HTMLElement>('.editor-revision-row')!;
  const notices=document.querySelector<HTMLElement>('.editor-notices')!;
  const placeNotices=()=>{
    if(!editor.hidden || !previewPanel.hidden) {
      if(notices.parentElement!==revisionRow) revisionRow.append(notices);
    }
    else if(notices.parentElement===revisionRow) header.after(notices);
  };
  const modeVisibility=new MutationObserver(placeNotices);
  for(const modePanel of [editor,previewPanel]) modeVisibility.observe(modePanel,{attributeFilter:['hidden']});
  placeNotices();
  q('paper-view-menu').prepend(q('tag-view'));
  q('guide-legend').hidden=true;
}
const editorAccount=embedded?undefined:document.querySelector<HTMLMetaElement>('meta[name="flowdoc-editor-account"]')?.content;
let templateId=embedded?.draftId??editorQuery.get('id');
const panelKey=(id:string)=>'flowdoc:editor-panels:'+JSON.stringify([editorApi,editorAccount,id]);
const buildRuler=editor.querySelector<HTMLElement>('.paper-toolbar')!;
const buildDrawers=paperAuthoring?mountCanvasDrawers(editor,q('build-panels'),buildRuler,{
  preferenceKey:templateId?panelKey(templateId):undefined,
  paper:q('editor-paper-panel'),
  focusPaper:focusVisiblePaperSelection,
  treeVisibilityChanged,
  capturePosition(){
    if(!compactWorkbench.matches&&!editor.hidden&&!showingPreview&&paperViewport.clientWidth&&paper.querySelector('.definition-sheet[data-width-pt]')){
      const control=selection&&paperNodes.get(selection);
      const target=control?.matches('.definition-table-handle')
        ?control.parentElement?.querySelector('table')??control
        :control&&paperFrame(control);
      return captureDockOrigin(paper,target,()=>{
        fitMode='manual';
        setPaperZoom(paperZoom);
      });
    }
    const anchor=paperAnchor(paperViewport,buildSheets());
    return ()=>{
      fitPaper();
      if(anchor)restorePaperAnchor(paperViewport,buildSheets(),anchor);
    };
  }
}):undefined;
function setBuildPanel(panel:'paper'|'tree'|'properties'){
  if(buildDrawers){
    if(panel==='paper')buildDrawers.closeAll();
    else buildDrawers.open(panel);
    return;
  }
  editor.dataset.panel=panel;
  for(const control of buildPanels)control.setAttribute('aria-pressed',String(control.dataset.panel===panel));
}
function showBuildPaper(){
  if(!paperAuthoring&&!compactWorkbench.matches)return;
  setBuildPanel('paper');
  if(!buildDrawers)fitPaper();
}
if(!buildDrawers)for(const control of buildPanels)control.onclick=()=>{
  const panel=control.dataset.panel as 'paper'|'tree'|'properties';
  setBuildPanel(panel);
  if(control.dataset.panel==='paper')fitPaper();
};
let workspaceName=company??'พื้นที่ส่วนตัว';
if(company){
  const catalog='/library.html?'+new URLSearchParams({phase1:'1',company});
  editorLibraryLink.href=catalog;
  q<HTMLAnchorElement>('editor-brand').href=catalog;
  const scope=document.querySelector<HTMLMetaElement>('meta[name="flowdoc-workspace-name"]')?.content;
  if(scope){
    try{workspaceName=decodeURIComponent(scope)||workspaceName;}
    catch{/* The route still identifies the workspace when a display name is unavailable. */}
  }
}
if(!embedded&&!sharedPreview&&!paperOnly){
  const existing=editorLibraryLink.parentElement?.querySelector('.editor-workspace-name');
  if(existing)workspaceName=existing.textContent||workspaceName;
  else{
    const label=document.createElement('span');label.textContent=workspaceName;label.className='editor-workspace-name';
    editorLibraryLink.before(label,document.createTextNode(' / '));
  }
}
const newMode=!sharedPreview&&!submissionId&&editorQuery.get('new')==='1';
const fromTemplate=editorQuery.get('from');
const requestedFromTab=editorQuery.get('fromTab');
const fromTab=requestedFromTab==='draft'||requestedFromTab==='versions'?requestedFromTab:null;
let editorDetailsLink:HTMLAnchorElement|undefined;
function setEditorDetailsLink(id:string|null){
  if(embedded||sharedPreview||paperOnly||!id||!/^[a-f0-9-]{36}$/i.test(id))return;
  if(!editorDetailsLink){
    editorDetailsLink=document.createElement('a');
    editorDetailsLink.textContent='รายละเอียดโครงเอกสาร';
    editorLibraryLink.after(document.createTextNode(' / '),editorDetailsLink);
  }
  const url=new URL(editorLibraryLink.href);
  if(submissionId)url.searchParams.set('detailTab','draft');
  else if(fromTab)url.searchParams.set('detailTab',fromTab);
  url.hash=id;
  editorDetailsLink.href=url.href;
}
setEditorDetailsLink(submittedTemplateId??fromTemplate??templateId);
let endpoint=submissionId?editorApi+'/'+encodeURIComponent(submittedTemplateId??'')+'/review-submissions/'+encodeURIComponent(submissionId):
  sharedPreview?'/shared-preview/api':editorApi+'/'+encodeURIComponent(templateId??'');
let pendingSave:ReturnType<typeof draftSaveRequest>|undefined;
const editorLogin=embedded?undefined:document.querySelector<HTMLMetaElement>('meta[name="flowdoc-editor-login"]')?.content;
const editorAccountHeaders:Record<string,string>=editorAccount?{'X-FlowDoc-Editor-Account':editorAccount}:{};
const personalPreview=!embedded&&!company&&!sharedPreview&&!paperOnly&&document.querySelector<HTMLMetaElement>('meta[name="flowdoc-personal-preview"]')?.content==='1';
const directPreview=!newMode&&(readPreviewRequested||personalPreview&&editorView==='preview');
function showOpeningWorkspace(){
  if(!directPreview&&!compactPreviewOnly()){
    document.body.dataset.editorOpening='';
    previewPanel.hidden=true;
    return;
  }
  delete document.body.dataset.editorOpening;
  if(directPreview){
    document.body.dataset.previewWorkspace='';
    paper.replaceChildren();
  }
  document.title='Preview · FlowDoc';
  title.textContent='กำลังเปิด Preview';
  previewPanel.hidden=false;
  q('trial-empty-sheet').hidden=false;
  previewStatus.textContent='กำลังเตรียมกระดาษ…';
}
showOpeningWorkspace();
const workspaceRenderer=Boolean(company||embedded)||personalPreview;
const personalPreviewUnavailable=Boolean(editorAccount)&&!company&&!personalPreview;
const rendererHeaders={...sharedPreviewHeaders,...(workspaceRenderer?editorAccountHeaders:{})};
let formatWorkspace:Ref|undefined;
let formatSizeObserver:ResizeObserver|undefined;
const creationMode=()=>Boolean(formatWorkspace)||newMode||Boolean(draft?.importSourcePages||draft?.docKey?.startsWith('editor-draft-'));
const kinds: Record<string,string> = {section:'Section',area:'Area',format:'Format',table:'ตาราง','table-row':'แถว','table-cell':'เซลล์','text-block':'ข้อความ','page-break':'ขึ้นหน้าใหม่',image:'ภาพ',line:'เส้น',frame:'กรอบ','table-of-contents':'สารบัญ',header:'หัวกระดาษ',footer:'ท้ายกระดาษ',columns:'ชุดคอลัมน์',column:'คอลัมน์','field-ref':'ตัวแปร',text:'ข้อความคงที่','system-page-field':'เลขหน้า','row-group':'กลุ่มแถว',repeat:'วนซ้ำ'};
const treeNodes = new Map<Outline, HTMLButtonElement>();
const showSpacingColumns=q<HTMLButtonElement>('show-spacing-columns');
showSpacingColumns.onclick=()=>{
  const show=showSpacingColumns.getAttribute('aria-pressed')!=='true';
  showSpacingColumns.setAttribute('aria-pressed',String(show));
  tree.toggleAttribute('data-show-spacing-columns',show);
};
const rootRows=new Map<Outline,HTMLLIElement>();
const paperNodes = new Map<Outline, HTMLElement>();
let savedDefinition:Definition|undefined;
function countGroups(){
  return importedCountGroups(savedDefinition,draft.importedTables);
}
function countRole(ref:Ref){
  if(!ref.nodeId||ref.band||ref.formatId)return;
  for(const group of countGroups())if(group.sectionId===ref.sectionId)for(const sum of group.sums){
    if(sum.target===ref.nodeId)return 'total';
    if(sum.inputs.includes(ref.nodeId))return 'input';
  }
}
let cellAdd:ReturnType<typeof mountCellAdd>|undefined;
let draft: Draft, selection: Outline | undefined;
const sectionSheets=new Map<Outline,HTMLElement>();
const activeFormats=new Map<string,string>();
let roots:Outline[] = [], outlines=new Map<string,Outline>();
// These outline instances reflect edits since their section was last fully rendered.
const editedOutlineSections=new Set<string>();
const expanded=new Map<string,boolean>();
const history:{definition:Definition;selection:Ref;focusPaper:boolean;insertedTable?:Ref}[]=[];
let dismissTablePicker:(()=>void)|undefined;
let undoneTable:{base:Definition;definition:Definition;table:Ref}|undefined;
let previewInputsPending=false;
let invalidInspector:'frame'|'cell'|undefined;
let isSaving = false, isLoading = false, hasConflict = false, showingPreview = false;
let openingRows: {rows:number;total:number;draft:Draft}|undefined;
let openingFailed=false;
let paged:PagedTable<Draft>|undefined;
const previewPreload=new PreviewPreload();
let sharedFont:WorkerFont|undefined;
const sharedText=personalPreview&&editorQuery.get('sharedText')==='1'?new DraftText(newOpeningWorker):undefined;
const saveTimings=rowSaveTimings();
window.addEventListener('pagehide',()=>{saveTimings.cancel();sharedText?.close();});
const previewSession=new PreviewSession(personalPreview?editorAccount:undefined);
document.addEventListener('visibilitychange',()=>{if(document.hidden)previewPreload.clear();});
window.addEventListener('pagehide',()=>previewPreload.clear());
let trialBase:{previewId:string;trial:Trial;structure:number}|undefined;
let preview: Preview | undefined, pendingPreview: AbortController | undefined, pageIndex = 0;

type SectionBackground={sha256:string;name:string;format:'png'|'jpeg'};
let sectionBackgrounds:Record<string,SectionBackground>={};
let sectionBackgroundEnabled=false,sectionPublicationEnabled=false;
const sectionBackgroundUrl=(key='')=>endpoint+'/section-backgrounds'+(key?'/'+encodeURIComponent(key):'');
function sectionBackgroundImage(id:string|undefined){
  const setting=id&&sectionBackgrounds[id];
  if(setting)return sectionBackgroundUrl(setting.sha256);
  const source=id?draft.importBackgrounds?.[id]:undefined;
  return source?'data:image/png;base64,'+source.png:undefined;
}
function setSheetBackground(sheet:HTMLElement,id:string|undefined){
  const background=sectionBackgroundImage(id);
  sheet.style.backgroundImage=background?'url("'+background+'")':'';
  const box=id&&!sectionBackgrounds[id]?draft.importBackgrounds?.[id]?.box:undefined;
  sheet.style.backgroundRepeat=box?'no-repeat':'';
  sheet.style.backgroundPosition=box?unit(box[0])+' '+unit(box[1]):'';
  sheet.style.backgroundSize=box?unit(box[2]-box[0])+' '+unit(box[3]-box[1]):background?'100% 100%':'';
}
function updateSheetBackgrounds(){
  for(const [outline,section] of sectionSheets){
    for(const sheet of section.querySelectorAll<HTMLElement>(':scope > .definition-sheet')){
      setSheetBackground(sheet,outline.sectionRef.current.id);
    }
  }
}
let backgroundRequest=0,publicationRequest=0;
async function readBackgroundAssets(){
  if(embedded||submissionId||sharedPreview||!templateId)return;
  const request=++backgroundRequest;
  const response=await fetch(sectionBackgroundUrl(),{signal:AbortSignal.timeout(8000)});
  const result=response.ok?await response.json():null;
  if(request===backgroundRequest){
    sectionBackgroundEnabled=response.ok&&result?.editable!==false;
    sectionBackgrounds=result?.value??{};
  }
}
async function readPublicationAccess(){
  if(embedded||submissionId||sharedPreview||!templateId)return;
  const request=++publicationRequest;
  const response=await fetch(endpoint+'/section-publication',{signal:AbortSignal.timeout(8000)});
  if(request===publicationRequest)sectionPublicationEnabled=response.ok;
}
async function readSectionBackgrounds(){
  await Promise.all([readBackgroundAssets(),readPublicationAccess().catch(()=>{})]);
}
async function publishSectionBackground(){
  if(isSaving||isDirty()){status.textContent='บันทึกโครงก่อนเผยแพร่';return;}
  isSaving=true;refreshButtons();
  try{
    const backgrounds=Object.fromEntries(Object.entries(sectionBackgrounds).filter(([id])=>draft.definition.sections.some(section=>section.id===id)).sort().map(([id,item])=>[id,item.sha256]));
    const response=await fetch(endpoint+'/section-publication',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:draft.revision,fingerprint:draft.fingerprint,backgrounds})});
    const result=await response.json();
    if(!response.ok)throw Error(result.error==='STALE_CURRENT'?'ร่างเปลี่ยนแล้ว กรุณาเปิดใหม่':result.error==='background_required'?'บันทึกภาพพื้นหลังก่อนเผยแพร่':'เผยแพร่ไม่สำเร็จ');
    status.textContent='เผยแพร่เวอร์ชัน '+result.value.version+' แล้ว';
  }catch(e){status.textContent=e instanceof Error?e.message:'เผยแพร่ไม่สำเร็จ';}
  finally{isSaving=false;refreshButtons();}
}
async function editSectionBackground(item:Outline){
  const dialog=document.createElement('dialog');
  dialog.className='section-background-dialog';
  const title=document.createElement('h2');title.textContent='พื้นหลัง · '+item.label;
  const label=document.createElement('label');label.textContent='เลือกภาพ PNG หรือ JPEG';
  const file=document.createElement('input');file.type='file';file.accept='image/png,image/jpeg';label.append(file);
  const detail=document.createElement('p');detail.textContent=sectionBackgrounds[item.sectionRef.current.id]?.name??'ยังไม่มีภาพ';
  detail.setAttribute('role','status');
  const saveButton=button('บันทึกภาพ',()=>void submit('PUT'));saveButton.disabled=true;
  const remove=button('ลบภาพพื้นหลัง',()=>void submit('DELETE'));remove.disabled=!sectionBackgrounds[item.sectionRef.current.id];
  const close=button('ปิด',()=>dialog.close());
  file.onchange=()=>{saveButton.disabled=!file.files?.length;};
  dialog.append(title,detail,label,saveButton,remove,close);
  document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
  async function submit(method:'PUT'|'DELETE'){
    saveButton.disabled=remove.disabled=true;
    const picture=file.files?.[0];
    try{
      if(method==='PUT'&&picture){const url=URL.createObjectURL(picture);try{const image=new Image();image.src=url;await image.decode();}finally{URL.revokeObjectURL(url);}}
      const response=await fetch(sectionBackgroundUrl(item.sectionRef.current.id),{method,headers:{
        'If-Match':sectionBackgrounds[item.sectionRef.current.id]?.sha256??'none',
        'X-Image-Name':encodeURIComponent(picture?.name??'')
      },body:method==='PUT'?picture:undefined});
      if(!response.ok)throw Error(response.status===409?'ภาพถูกแก้จากอีกหน้าต่าง กรุณาเปิดโครงใหม่':response.status===413?'ภาพใหญ่เกิน 8 MiB':'บันทึกภาพไม่สำเร็จ');
      sectionBackgrounds=(await response.json()).value;
      updateSheetBackgrounds();
      cancelPreview();
      status.textContent=method==='PUT'?'บันทึกพื้นหลังแล้ว':'ลบพื้นหลังแล้ว';
      dialog.close();
    }catch(e){detail.textContent=e instanceof Error?e.message:'บันทึกภาพไม่สำเร็จ';}
    finally{saveButton.disabled=!file.files?.length;remove.disabled=!sectionBackgrounds[item.sectionRef.current.id];}
  }
}

const element = <K extends keyof HTMLElementTagNameMap>(tag: K, label?: string) => {
  const item = document.createElement(tag);
  if (label !== undefined) item.textContent = label;
  return item;
};
const button = (label: string, run: () => void) => {
  const item = element('button', label);
  item.type = 'button';
  item.addEventListener('click', run);
  return item;
};
function afterPaint(name: string, started: number, detail?: unknown, firstFrame?:()=>void) {
  requestAnimationFrame(() => {
    requestAnimationFrame(() => performance.measure(name, {start:started, detail}));
    firstFrame?.();
  });
}
function inlineText(inline:Inline){
  if(inline.type==='field-ref')return '{{'+inline.key+'}}';
  if(inline.type==='system-page-field')return '{{'+(inline.field==='sectionTotal'?'รวมในส่วน':inline.field==='total'?'จำนวนหน้า':'เลขหน้า')+'}}';
  if(inline.type==='line-break')return 'ขึ้นบรรทัดใหม่';
  return inline.text||kinds[inline.type]||inline.type;
}
function outline(section: Section): Outline {
  // One pointer per rendered section. Rebind it once without touching the
  // immutable snapshots held by undo, save and preview.
  // Typing, reordering and resizing cannot add an Area or change repeat
  // rules. Other structural edits build a new outline with a new check.
  let editable:boolean|undefined;
  const sectionRef={current:section,canEditContent:()=>editable??=canEditSectionContent(section)};
  const root: Outline = {id:section.id, ref:{sectionId:section.id},label:section.label, type:'section',sectionRef,children:[]};
  function nodes(fragment: Fragment, ids: string[], parent: Outline, host: Host, format?: Format): Outline[] {
    return ids.map((id, position) => {
      const node = nodeAt(fragment,id);
      const areaField = node.type==='area' ? [section.inputSchema, draft.definition.globalSchema].flatMap(s=>Object.entries(s.fields))
        .find(([,f])=>f.type==='area'&&f.areaId===node.props?.areaId)?.[0] : undefined;
      const inline = node.children?.map(inlineText).join('');
      const gap=node.type==='text-block'&&!node.children?.length&&node.props?.heightMode==='fixed'&&node.props.height;
      const label = areaField ?? ((inline&&!inline.trim()?'เว้นวรรค':inline) || (gap?'เว้นระยะ '+displayLength(gap):['table-row','table-cell'].includes(node.type) ? kinds[node.type]+' '+(position+1) : kinds[node.type]??node.type));
      const result: Outline = {id,ref:{...parent.ref,nodeId:id,part:undefined},label,type:node.type,sectionRef,node,format,parent,band:parent.band,children:[]};
      if(node.type==='table-row'&&paperWindows)result.rowIndex=position;
      if (node.type==='area') {
        result.children = Object.entries(draft.definition.areaFormats??{}).filter(([,f])=>f.ownerAreaId===node.props?.areaId).map(([formatId,f])=>{
          const item: Outline = {id:formatId,ref:{sectionId:section.id,formatId},label:f.label??f.key,type:'format',sectionRef,parent:result,format:f,children:[]};
          item.children=nodes(f.fragment,f.fragment.rootIds,item,f,f);
          return item;
        });
      } else {
        const part=(id:string,label:string,type:string,detail?:string):Outline=>({
          id,ref:{...result.ref,part:id},type,label,sectionRef,parent:result,format,band:parent.band,children:[],detail
        });
        if(node.type==='columns'){
          result.children=(node.columns??[]).map((column,i)=>{
            const item=part('column:'+i,'คอลัมน์ '+(i+1),'column','สัดส่วน '+(column.weight??1));
            item.children=nodes(fragment,column.childIds??[],item,host,format);return item;
          });
        }else{
          result.children=nodes(fragment,node.rowIds??node.cellIds??node.childIds??[],result,host,format);
        }
        for(const [i,inline] of (node.children??[]).entries()){
          const item=part('inline:'+(inline.id??i),inlineText(inline),inline.type,inline.scope?'ขอบเขต '+inline.scope:undefined);
          item.inline=inline;result.children.push(item);
        }
        for(const [i,group] of (host.rowGroups??[]).entries())if(group.tableId===id){
          result.children.push(part('group:'+i,'กลุ่มแถว · '+group.source.key,'row-group',
            group.source.scope+':'+group.source.key+'[] › '+group.memberRepeat.source.key+'[] · แถวสมาชิก '+group.memberRepeat.rowTemplateId+' · แถวว่าง '+group.memberRepeat.emptyRowTemplateId));
        }
        for(const [i,repeat] of (host.repeats??[]).entries())if(repeat.tableId===id){
          result.children.push(part('repeat:'+i,'วนแถว · '+repeat.source?.key,'repeat','แถวต้นแบบ '+repeat.rowTemplateId));
        }
        for(const [i,repeat] of (host.cellRepeats??[]).entries())if(repeat.cellId===id){
          result.children.push(part('cell-repeat:'+i,'วนเนื้อหาเซลล์ · '+repeat.source?.key,'repeat',repeat.childTemplateIds.join(' · ')));
        }
      }
      return result;
    });
  }
  const fragment=section.source.fragment;
  const makeBand = (band:Band, type:string, label:string) => {
    const part:Outline={id:section.id+'-'+type,ref:{sectionId:section.id,band:type as 'header'|'footer'},label,type,sectionRef,parent:root,band,children:[]};
    part.children=nodes(band.fragment,band.fragment.rootIds,part,band);
    return part;
  };
  if(section.header)root.children.push(makeBand(section.header,'header','หัวกระดาษ'));
  if(fragment)root.children.push(...nodes(fragment,fragment.rootIds,root,section.source));
  if(section.footer)root.children.push(makeBand(section.footer,'footer','ท้ายกระดาษ'));
  return root;
}
function treeItem(item:Outline):Outline {
  return item.inline&&item.parent?.type==='text-block'&&item.inline.type!=='field-ref' ? item.parent : item;
}
function isSpacingColumn(item:Outline){
  return !!item.ref.band&&item.type==='column'&&item.parent?.type==='columns'&&item.children.length===0;
}
function hasSpacingColumns(item:Outline):boolean{
  return isSpacingColumn(item)||item.children.some(hasSpacingColumns);
}
function treeContentLabel(item:Outline,kind:'text'|'field-ref'):string|undefined{
  const inline=item.inline;
  if(inline?.type===kind){
    if(kind==='field-ref'&&inline.key){
      const schema=variableScopes(item).find(scope=>scope.scope===inline.scope)?.schema;
      return schema?.fields[inline.key]?.label?.trim()||inline.key;
    }
    const text=inline.text?.replace(/\s+/gu,' ').trim();
    if(text&&/[\p{L}\p{N}]/u.test(text))return text;
  }
  for(const child of item.children){
    const label=treeContentLabel(child,kind);
    if(label)return label;
  }
  return undefined;
}
function treeCaption(item:Outline){
  if(item.type==='area')return areaCaption(item);
  if(item.inline?.type==='field-ref')return item.inline.key??item.label;
  if(isSpacingColumn(item))return item.label+' · เว้นระยะ';
  if(item.type==='frame'&&!item.children.length)return 'กรอบว่าง';
  if(item.type!=='frame'&&item.type!=='column'&&item.type!=='columns')return item.label;
  const primary=item.type==='frame'?'field-ref':'text';
  const summary=treeContentLabel(item,primary)??treeContentLabel(item,primary==='text'?'field-ref':'text');
  return summary?summary+' · '+item.label:item.label;
}
function releaseTreeBranch(container:HTMLElement){
  // Follow mounted controls only. Walking Outline.children would visit all
  // offscreen rows of a table when its enclosing section leaves the viewport.
  for(const button of container.querySelectorAll<HTMLButtonElement>('button[data-ref]')){
    const item=outlines.get(button.dataset.ref!);
    if(item&&treeNodes.get(item)===button)treeNodes.delete(item);
  }
}
function drawBranch(items: Outline[], depth = 0, wanted=selection) {
  const list = element('ul');
  list.className='tree';
  const windowed=treeWindows&&items.length>=rowThreshold;
  function create(index:number){
    const item=items[index];
    const prior=depth===0&&!windowed?rootRows.get(item):undefined;
    if(prior)return prior;
    const li=element('li'), row=element('div');
    row.className='tree-row';
    const itemButton=button(item.label,()=>{
      if(item.type==='area'&&!draft.readOnly&&!paperOnly)openArea(item);
      else if(item.type==='field-ref'||(paperAuthoring&&compactWorkbench.matches))focusPaper(item);
      else select(item,true);
    });
    const spacer=item.node?.type==='text-block'&&(item.node.children?.length ? item.node.children.every(i=>i.type==='text'&&!i.text?.trim()) : item.node.props?.heightMode==='fixed'&&item.node.props.height);
    const kindLabel=spacer?'ระยะเว้น':kinds[item.type]??item.type;
    const treeLabel=treeCaption(item);
    if(isSpacingColumn(item))li.dataset.spacingColumn='';
    itemButton.replaceChildren(treeIcon(spacer?'spacer':item.type),element('span',treeLabel));
    if(draft.tableMeasurement&&item.type==='table'){
      const size=element('small');size.className='tree-table-height';size.dataset.tableHeightRef=refKey(item.ref);
      itemButton.append(size);
    }
    itemButton.title=treeLabel!==item.label&&!item.inline?treeLabel:item.label===kindLabel?kindLabel:item.label+' · '+kindLabel;
    itemButton.setAttribute('aria-description',kindLabel);
    itemButton.dataset.kind=item.type;
    itemButton.dataset.nodeId=item.id;
    itemButton.dataset.ref=refKey(item.ref);
    treeNodes.set(item,itemButton);

    const children=item.type==='text-block'?item.children.filter(child=>treeItem(child)===child):item.children;
    const toggle=button('▸',()=>{
      if (!branch) branch=li.appendChild(drawBranch(children,depth+1));
      branch.hidden=toggle.getAttribute('aria-expanded')==='true';
      toggle.setAttribute('aria-expanded',String(!branch.hidden));
      expanded.set(refKey(item.ref),!branch.hidden);
      toggle.textContent=branch.hidden?'▸':'▾';
      if(!branch.hidden)measuredPaper.refreshLabels();
      else if(treeWindows&&(branch.dataset.treeWindow||branch.querySelector('[data-tree-window]'))){
        releaseTreeBranch(branch);branch.remove();branch=undefined;treeWindows.prune();
      }
      if(selection)treeNodes.get(treeItem(selection))?.setAttribute('aria-current','true');
      treeWindows?.schedule();
    });
    toggle.className='toggle';
    toggle.setAttribute('aria-label','ขยายหรือยุบ '+treeLabel);
    const lazyTable=paperWindows&&item.type==='table'&&children.length>=rowThreshold;
    const open=children.length>0&&(expanded.get(refKey(item.ref))??(!lazyTable&&depth<2&&item.type!=='text-block'&&(item.type!=='area'||children.length<=4)));
    toggle.setAttribute('aria-expanded',String(open));
    toggle.hidden=!children.length;
    row.append(toggle,itemButton);
    if(item.type==='area')row.append(element('small',children.length+' รูปแบบ'));
    li.append(row);
    let branch: HTMLUListElement|undefined;
    if(open){
      branch=li.appendChild(drawBranch(children,depth+1,wanted));
      toggle.textContent='▾';
    }
    if(depth===0&&!windowed)rootRows.set(item,li);
    return li;
  }
  if(windowed)treeWindows.mount(list,items.length,branchIndex(items,wanted),create);
  else for(let i=0;i<items.length;i++)list.append(create(i));
  return list;
}
let sampleView=false;
let caret:{item:Outline;offset:number}|undefined;
function tagLabel(part:Outline){
  if(!sampleView)return part.label;
  const field=part.inline!;
  const value=variableScopes(part).find(s=>s.scope===field.scope)?.schema.fields[field.key!]?.default;
  return value===undefined||value===null?'ไม่มีค่าตัวอย่าง':String(value);
}
function insertAt(item:Outline,offset:number){
  const options=variableScopes(item).flatMap(s=>Object.entries(s.schema.fields)
    .filter(([,f])=>['number','string','date'].includes(f.type)).map(([key])=>[JSON.stringify([s.scope,key]),s.label+' › '+key] as [string,string]));
  if(!options.length){status.textContent='ประกาศตัวแปรในขอบเขตนี้ก่อน';return;}
  ask('แทรกตัวแปร',[{key:'field',label:'ตัวแปร',options}],v=>{
    const [scope,key]=JSON.parse(v.field);
    stage({kind:'insert-tag',at:item.ref,offset,scope,key});
  });
}
installInkPicker('tag');
installInkPicker('style');
let liveLine:ReturnType<typeof mountWordParagraph>|undefined;
let liveRef:Ref|undefined;
let liveHost:HTMLElement|undefined;
const formatPicker=q<HTMLSelectElement>('format-field-picker');
formatPicker.onchange=()=>{
  const option=formatPicker.selectedOptions[0];
  formatPicker.value='';
  if(option?.value===':new'&&liveLine&&liveRef&&!isSaving&&!hasConflict&&!draft.readOnly){
    const ref=liveRef,range=liveLine.view.state.selection;
    const item=outlines.get(refKey(ref));
    if(!item)return;
    const scopes=variableScopes(item).filter(s=>['global','section','local','header','footer'].includes(s.scope));
    ask('สร้างตัวแปรแล้วแทรกตรงเคอร์เซอร์',[{key:'key',label:'ชื่อตัวแปร'},{key:'scope',label:'ขอบเขต',options:scopes.map(s=>[s.scope,s.label])},
      {key:'type',label:'ชนิด',options:[['string','ข้อความ'],['number','ตัวเลข'],['date','วันที่']]}],v=>{
      const def=addVariable(draft.definition,ref,v.scope as Parameters<typeof addVariable>[2],{...v,required:'no'});
      stageDefinition(def,ref,'variable');
      const current=outlines.get(refKey(ref)),block=current&&paperNodes.get(current)?.closest<HTMLElement>('.definition-text');
      if(current&&block){
        activateParagraph(current,block);
        const line=liveLine!;
        line.view.dispatch(line.view.state.tr.setSelection(TextSelection.create(line.view.state.doc,range.from,range.to)));
        line.insertField(v.key,v.scope);
        queueMicrotask(()=>line.view.focus());
      }
    });
    return;
  }
  if(option?.dataset.scope&&liveLine&&creationMode()&&!isSaving&&!hasConflict&&!draft.readOnly){
    liveLine.insertField(option.value,option.dataset.scope);
  }
};
let editingTransaction=false;
let restoreTools:(()=>void)|undefined;
let liveParagraphCopies:Outline[]|undefined;
const liveTextControls=new Map<Outline,HTMLElement[]>();
const typedAriaLabels=new Map<HTMLElement,string>(),typedTitles=new Map<HTMLElement,string>();
let typedLabelTimer:number|undefined;
let editedCaption:Outline|undefined;
function flushTypedLabels(){
  clearTimeout(typedLabelTimer);
  if(editedCaption&&editedCaption===selection)showInspectorCaption(editedCaption);
  editedCaption=undefined;
  for(const [el,label] of typedAriaLabels)if(el.isConnected&&el.getAttribute('aria-label')!==label)el.setAttribute('aria-label',label);
  for(const [el,title] of typedTitles)if(el.isConnected&&el.title!==title)el.title=title;
  typedAriaLabels.clear();typedTitles.clear();
}
function clearParagraphCopies(){flushTypedLabels();liveParagraphCopies=undefined;liveTextControls.clear();}
function rebindParagraphControl(item:Outline,control:HTMLElement){
  const previous=paperNodes.get(item);
  if(previous===control)return;
  if(previous?.getAttribute('aria-current')==='true'){
    previous.removeAttribute('aria-current');
    control.setAttribute('aria-current','true');
  }
  paperNodes.set(item,control);
}
function closePaperParagraph(){
  clearParagraphCopies();
  const block=liveHost?.parentElement;
  if(block){
    for(const control of block.querySelectorAll<HTMLElement>('[data-paper-ref]')){
      if(liveHost?.contains(control))continue;
      const target=outlines.get(control.dataset.paperRef!);
      if(target)rebindParagraphControl(target,control);
    }
  }
  liveLine?.view.destroy();liveHost?.remove();
  liveLine=undefined;liveRef=undefined;liveHost=undefined;
  if(block)for(const child of block.children)(child as HTMLElement).hidden=false;
  restoreTools?.();restoreTools=undefined;
}
function mapLiveParagraph(item:Outline){
  if(!liveLine)return;
  const control=liveLine.view.dom;
  control.dataset.paperRef=refKey(item.ref);
  rebindParagraphControl(item,control);
  for(const part of item.children){
    if(part.type!=='field-ref')continue;
    const chip=liveLine.view.dom.querySelector<HTMLElement>('[data-field-id="'+CSS.escape(part.inline!.id!)+'"]');
    if(chip){
      chip.dataset.paperRef=refKey(part.ref);
      rebindParagraphControl(part,chip);
    }
  }
}
type FamilyStyle={font?:{releaseId?:string}};
function familyKey(styleId?:string){
  const styles=draft.definition.styles;
  const release=(styles[styleId??''] as FamilyStyle|undefined)?.font?.releaseId;
  return release?Object.keys(styles).find(key=>(styles[key] as FamilyStyle).font?.releaseId===release):undefined;
}
const fontNames=new Map<string,string>();
function paragraphFamilies(){
  const choices=new Map<string,string>();
  for(const [key,style] of Object.entries(draft.definition.styles)){
    const release=(style as FamilyStyle).font?.releaseId;
    if(release&&familyKey(key)===key)choices.set(key,fontNames.get(release)??key);
  }
  return choices;
}
// Read access can disappear while typing. Recover from local input events only;
// inferring additions from a reordered or edited document can expose saved text.
type LocalTextChunk={ref:Ref;text:string;next:number};
const localParagraphInput=new Map<string,LocalTextChunk[]>();
function trackParagraphInput(host:HTMLElement,ref:Ref,literal?:{chunks:LocalTextChunk[];signal:AbortSignal}){
  if(!company)return;
  const key=refKey(ref);
  function remember(value:string|null,join:boolean){
    if(!value)return;
    const chunks=literal?.chunks??localParagraphInput.get(key)??[];
    const cursor=literal?window.getSelection():null;
    let pos=liveLine?.view.state.selection.from??-1;
    if(cursor?.focusNode&&host.contains(cursor.focusNode)){
      if(cursor.focusNode===host.firstChild)pos=cursor.focusOffset;
      else{
        const range=document.createRange();range.selectNodeContents(host);range.setEnd(cursor.focusNode,cursor.focusOffset);
        pos=range.toString().length;
      }
    }
    join=join&&pos>=0;
    const previous=chunks[chunks.length-1];
    if(join&&previous?.next===pos){previous.text+=value;previous.next=pos+value.length;}
    else chunks.push({ref,text:value,next:join?pos+value.length:-1});
    if(!literal)localParagraphInput.set(key,chunks);
  }
  const options={capture:true,signal:literal?.signal};
  host.addEventListener('beforeinput',event=>{
    if(event.isTrusted&&!event.isComposing&&['insertText','insertReplacementText'].includes(event.inputType))remember(event.data,true);
  },options);
  host.addEventListener('paste',event=>{
    if(!event.isTrusted)return;
    const value=event.clipboardData?.getData('text/plain')??null;
    remember(literal&&value?value.replace(/\r?\n/g,' '):value,false);
  },options);
  host.addEventListener('compositionend',event=>{if(event.isTrusted)remember(event.data,false);},options);
}
function activateParagraph(item:Outline,block:HTMLElement){
  if(isSaving||hasConflict||draft.readOnly||sampleView)return;
  if(countRole(item.ref)==='total'){
    status.textContent='ยอดรวมคำนวณอัตโนมัติ · แก้ตัวเลขในแถวด้านบนของกลุ่มนี้';return;
  }
  if(liveHost&&block.contains(liveHost))return;
  closePaperParagraph();
  select(item,false);
  const host=element('div');host.className='word-input tree-paper-line';
  for(const child of block.children)if(!child.hasAttribute('data-block-grip'))(child as HTMLElement).hidden=true;
  block.append(host);liveHost=host;liveRef=item.ref;trackParagraphInput(host,item.ref);
  const bold=q<HTMLButtonElement>('tag-bold');
  const old=[bold.onclick,bold.onmousedown,tagSize.onchange,tagSize.onkeydown] as const;
  const color=q<HTMLInputElement>('tag-color'),underline=q<HTMLButtonElement>('tag-underline');
  const family=q<HTMLSelectElement>('tag-family');
  const families=paragraphFamilies();
  family.replaceChildren(new Option('ตามสไตล์ของกล่อง',''));
  const mixed=new Option('ผสม','~mixed');mixed.disabled=mixed.hidden=true;family.add(mixed);
  for(const [id,name] of families)family.add(new Option(name,id));
  q('tag-family-label').hidden=families.size<2;
  const faces=new Map<string,FontOption>();
  if(families.size)void listFonts().then(fonts=>{
    for(const font of fonts){
      faces.set(font.releaseId,font);
      fontNames.set(font.releaseId,font.familyName);
      const name='--release-'+CSS.escape(font.releaseId),family='"'+CSS.escape(font.familyName)+'"';
      if(document.documentElement.style.getPropertyValue(name)!==family){
        document.documentElement.style.setProperty(name,family);
        invalidateTextWidths();
      }
    }
    for(const opt of family.options){
      const release=(draft.definition.styles[opt.value] as FamilyStyle|undefined)?.font?.releaseId;
      if(release&&fontNames.has(release))opt.text=fontNames.get(release)!;
    }
    if(liveHost===host)liveLine?.sync();
  });
  q('tag-ink').hidden=underline.hidden=false;
  restoreTools=()=>{bold.hidden=false;bold.removeAttribute('data-face-missing');bold.title='ตัวหนา';family.onchange=null;q('tag-family-label').hidden=true;q('tag-palette').hidePopover();q('tag-ink').hidden=underline.hidden=true;color.onchange=underline.onclick=underline.onmousedown=null;[bold.onclick,bold.onmousedown,tagSize.onchange,tagSize.onkeydown]=old;};
  const style=draft.definition.styles[item.node!.props?.textStyleId??''] as {fontSize?:Length;font?:{weight:number};fontWeight?:string;color?:string;underline?:boolean}|undefined;
  const fields=variableScopes(item).flatMap(s=>Object.entries(s.schema.fields).filter(([,f])=>['number','string','date'].includes(f.type)).map(([key])=>({key,scope:s.scope})));
  if(creationMode()){
    formatPicker.replaceChildren(new Option('แทรกตัวแปร…',''));
    for(const scope of variableScopes(item)){
      const group=element('optgroup');group.label=scope.label;
      for(const [key,field] of Object.entries(scope.schema.fields)){
        if(!['number','string','date'].includes(field.type))continue;
        const option=new Option(field.label?field.label+' · '+key:key,key);
        option.dataset.scope=scope.scope;group.append(option);
      }
      if(group.childElementCount)formatPicker.append(group);
    }
    formatPicker.add(new Option('+ สร้างตัวแปรแล้วแทรก',':new'));
  }
  function syncFieldSelection(fieldId:string|undefined){
    if(liveHost!==host||!liveRef)return;
    const paragraph=outlines.get(refKey(liveRef));
    if(!paragraph)return;
    const target=(fieldId&&paragraph.children.find(part=>part.type==='field-ref'&&part.inline?.id===fieldId))||paragraph;
    if(target.type==='field-ref'&&q('styles-view').getAttribute('aria-pressed')==='true')q('item-view').click();
    if(target===selection)return;
    mapLiveParagraph(paragraph);
    select(target,false);
  }
  function stageParagraph(){
    const view=line.view;
    if(liveHost!==host||view.composing||view.state.doc.eq(stagedDoc))return;
    stagedDoc=view.state.doc;
    const parts=line.parts();
    if(!countRole(item.ref)&&stageTypedRuns(item.ref,parts))return;
    const result=applyStructureChange(draft.definition,{kind:'paragraph-parts',at:item.ref,parts});
    const selectionBeforeRender=view.state.selection;
    editingTransaction=true;
    try{stageDefinition(result.definition,item.ref,'paragraph-parts');}finally{editingTransaction=false;}
    if(view.hasFocus() && selectionBeforeRender instanceof TextSelection){
      const anchor=view.domAtPos(selectionBeforeRender.anchor),head=view.domAtPos(selectionBeforeRender.head);
      window.getSelection()?.setBaseAndExtent(anchor.node,anchor.offset,head.node,head.offset);
    }
  }
  const baseFace=(style as {font?:{weight:number;style:string}}|undefined)?.font??{weight:400,style:'normal'};
  const line=mountWordParagraph(host,bold,tagSize,item.node!.children!,fields,(style?.font?.weight??0)>=700||style?.fontWeight==='bold',style?.fontSize?lengthInPoints(style.fontSize):16,stageParagraph,{color,underline,family,supportsFace:(key,inline)=>{
    if(!key)return true;
    const release=(draft.definition.styles[key] as FamilyStyle|undefined)?.font?.releaseId;
    const available=release&&faces.get(release);
    if(!available)return false;
    return matchesFace(available.faces,inlineFace(baseFace,inline));
  },explainFace:(key,inline)=>{
    const release=(draft.definition.styles[key??''] as FamilyStyle|undefined)?.font?.releaseId;
    explainWeight(release?faces.get(release):undefined,inlineFace(baseFace,inline));
  },baseFamily:familyKey(item.node!.props?.textStyleId),baseColor:style?.color,baseUnderline:style?.underline},syncFieldSelection);
  line.view.dom.setAttribute('aria-placeholder','พิมพ์ข้อความ');
  if(block.closest('table[data-windowed]'))line.view.setProps({plugins:[windowedCellKeys]});
  if(paperAuthoring&&item.parent?.type==='table-cell')host.addEventListener('keydown',event=>{
    if(event.key!=='Tab'||event.defaultPrevented||event.ctrlKey||event.altKey||event.metaKey||
       event.isComposing||line.view.composing||!line.view.editable||liveLine!==line)return;
    const cell=outlines.get(refKey(item.ref))?.parent;
    if(!cell)return;
    const next=adjacentCell(cell,event.shiftKey);
    if(next&&focusPaperParagraph(singleParagraph(next)))event.preventDefault();
  });
  liveLine=line;
  let stagedDoc=line.view.state.doc;
  // Keep the native composition range attached until the editor has received the committed word.
  host.addEventListener('compositionend',()=>queueMicrotask(stageParagraph));
  host.addEventListener('mousedown',event=>{
    if(event.button!==0||event.shiftKey||event.altKey||event.ctrlKey||event.metaKey||
      !liveLine||!liveLine.view.editable||liveLine.view.composing)return;
    const fieldId=(event.target as Element).closest<HTMLElement>('[data-field-id]')?.dataset.fieldId;
    if(!fieldId||!liveLine.selectField(fieldId))return;
    event.preventDefault();event.stopPropagation();
    syncFieldSelection(fieldId);
  },true);
  mapLiveParagraph(item);updateTagTools(item);
}
function editableParagraph(item?:Outline){
  const parent=item?.inline?item.parent:item;
  if(parent?.type!=='text-block'||!parent.node?.children)return;
  const {children,props}=parent.node;
  if(props?.heightMode==='fixed'&&(!paperAuthoring||!children.some(p=>p.type==='text')))return;
  if(children.every(p=>['text','line-break','field-ref'].includes(p.type)&&!p.textStyleId))return parent;
}
function runStylesLocked(item:Outline){
  return !!item.ref.band||(item.inline?item.parent:item)?.node?.props?.heightMode==='fixed';
}
function paragraphPartPosition(paragraph:Outline,index:number,offset:number){
  let position=1;
  for(const child of paragraph.children.slice(0,index)){
    position+=child.inline?.type==='text'?(child.inline.text?.length??0):1;
  }
  return position+Math.min(offset,paragraph.children[index]?.inline?.text?.length??0);
}
// A mounted paragraph can contain bare ProseMirror text. Use the same
// nearest-caret tolerance for selection and for its pointer preview.
function liveParagraphTail(hit:Element,event:MouseEvent){
  if(event.shiftKey||!hit.matches('p,.ProseMirror')||!liveHost?.textContent)return false;
  const caret=printedCaretAt(event.clientX,event.clientY);
  if(!caret||!liveHost.contains(caret.startContainer))return false;
  const rect=caret.getBoundingClientRect();
  return rect.height>0&&Math.abs(rect.left-event.clientX)>=12;
}
function printedCaretAt(x:number,y:number){
  const doc=document as Document & {
    caretRangeFromPoint?:(x:number,y:number)=>Range|null;
    caretPositionFromPoint?:(x:number,y:number)=>{offsetNode:Node;offset:number}|null;
  };
  const direct=doc.caretRangeFromPoint?.(x,y);
  if(direct)return direct;
  const point=doc.caretPositionFromPoint?.(x,y);
  if(!point)return;
  const range=doc.createRange();
  range.setStart(point.offsetNode,point.offset);
  range.collapse(true);
  return range;
}
function caretInPrintedText(control:Element,range:Range|null|undefined){
  if(!range||!control.contains(range.startContainer))return;
  const prefix=document.createRange();
  prefix.selectNodeContents(control);
  prefix.setEnd(range.startContainer,range.startOffset);
  return prefix.toString().length;
}
async function openWordParagraph(item:Outline){
  if(!creationMode()||draft.readOnly||isSaving||hasConflict)return;
  const parent=editableParagraph(item);
  if(!parent||runStylesLocked(parent))return;
  const {editParagraph}=await import('./editor-word-paragraph');
  const fields=variableScopes(parent).flatMap(s=>Object.entries(s.schema.fields).filter(([,f])=>['string','number','date'].includes(f.type)).map(([key])=>({key,scope:s.scope})));
  const style=draft.definition.styles[parent.node!.props?.textStyleId??''] as {fontSize?:Length;fontWeight?:string;font?:{weight:number}}|undefined;
  editParagraph(parent.node!.children!,fields,(style?.font?.weight??0)>=700||style?.fontWeight==='bold',style?.fontSize?lengthInPoints(style.fontSize):16,children=>stage({kind:'paragraph-parts',at:parent.ref,parts:children}));
}
q('word-open').onclick=()=>{if(selection)void openWordParagraph(selection);};
const textTools=q('tag-tools');
function textToolsAnchor(){
  if(!selection)return;
  const control=paperNodes.get(selection);
  if(selection.inline?.type==='field-ref')return control;
  return liveLine?.view.dom??control?.closest<HTMLElement>('.definition-text')??control;
}
const floatingTextTools=paperAuthoring?mountPaperTextToolbar(textTools,paper.parentElement!,textToolsAnchor):undefined;
let textToolsTarget='';
function setTextToolsOpen(open:boolean){
  textTools.toggleAttribute('data-expanded',open);
  tagToolsToggle.setAttribute('aria-expanded',String(open));
  if(floatingTextTools)positionNodeTools();
  if(open)nodeToolFrame?.flush();
  floatingTextTools?.refresh();
}
const tagToolsToggle=button('เครื่องมือข้อความ',()=>{
  const menu=tagToolsToggle.closest('details');
  if(menu)menu.open=false;
  setTextToolsOpen(!textTools.hasAttribute('data-expanded'));
});
tagToolsToggle.hidden=true;
tagToolsToggle.setAttribute('aria-controls','tag-tools');
tagToolsToggle.setAttribute('aria-expanded','false');
if(paperAuthoring){
  q('paper-zoom-help').before(tagToolsToggle);
  q('tag-tools-close').hidden=false;
  q('tag-bold').title='ตัวหนา';
  q('tag-size').setAttribute('aria-label','ขนาดตัวอักษร (pt)');
}
function closeTextTools(){
  const returnFocus=textTools.contains(document.activeElement);
  setTextToolsOpen(false);
  if(returnFocus)textToolsAnchor()?.focus({preventScroll:true});
}
q('tag-tools-close').onclick=closeTextTools;
q('tag-change-binding').onclick=()=>{
  if(selection?.inline?.type==='field-ref'&&canUsePaperCommands())askBinding(selection);
};
q('tag-inspect-binding').onclick=()=>{
  q('item-view').click();
  setBuildPanel('properties');
  setTextToolsOpen(false);
  (selection?.inline?.type==='field-ref'?q('binding-name'):layerChoice).focus({preventScroll:true});
};
document.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||event.isComposing||event.defaultPrevented||!paperAuthoring||editor.hidden||
    !textTools.hasAttribute('data-expanded')||document.querySelector('dialog[open],:popover-open:not(#tag-palette),[data-paper-context]:not([hidden])'))return;
  if(!textTools.contains(event.target as Node)&&!textToolsAnchor()?.contains(event.target as Node))return;
  // ProseMirror consumes Escape. Handle it before the text keymap, but
  // leave composition, dialogs and unrelated controls alone.
  const palette=q('tag-palette');
  if(palette.matches(':popover-open')){
    const fromPalette=palette.contains(document.activeElement);
    palette.hidePopover();
    if(fromPalette)q('tag-ink').focus({preventScroll:true});
  }else closeTextTools();
  event.preventDefault();event.stopPropagation();
},true);
function updateTagTools(item:Outline){
  formatPicker.hidden=!creationMode();
  formatPicker.disabled=!liveLine||!liveRef||isSaving||hasConflict||!!draft.readOnly||sampleView||formatPicker.options.length<2;
  q('insert-at').hidden=!!liveLine;
  q('tag-tools').hidden=(!creationMode()&&!(paperAuthoring&&liveLine))||!!draft.readOnly;
  const editable=!isSaving&&!hasConflict&&!draft.readOnly;
  q<HTMLButtonElement>('word-open').disabled=!editable||!editableParagraph(item)||runStylesLocked(item);
  const field=item.inline;
  const styled=editable&&field?.type==='field-ref'&&!field.textStyleId&&!item.ref.band&&item.parent?.node?.props?.heightMode!=='fixed'&&item.parent?.node?.children?.every(c=>['text','field-ref','line-break'].includes(c.type));
  if(paperAuthoring){
    const fieldSelected=field?.type==='field-ref';
    const fieldTools=fieldSelected&&canUsePaperCommands();
    const kind=fieldSelected?'field':liveLine?'paragraph':'text';
    tagToolsToggle.hidden=!(fieldTools||(!textTools.hidden&&(editableParagraph(item)||liveLine||caret?.item===item)));
    textTools.hidden=tagToolsToggle.hidden;
    textTools.dataset.textContext=kind;
    textTools.toggleAttribute('data-plain-paragraph',!!liveLine&&runStylesLocked(item));
    q('tag-field-name').hidden=q('tag-change-binding').hidden=!fieldTools;
    const inspect=q('tag-inspect-binding');
    inspect.hidden=!fieldTools&&!liveLine;
    inspect.textContent=fieldSelected?'คุณสมบัติ':'ตั้งค่ากล่อง';
    inspect.title=fieldSelected?'ดูตัวแปรในคุณสมบัติ':'จัดกล่องข้อความในคุณสมบัติ';
    inspect.setAttribute('aria-label',inspect.title);
    if(fieldTools){
      const definition=variableScopes(item).find(scope=>scope.scope===field.scope)?.schema.fields[field.key!];
      q('tag-field-name').textContent=definition?.label||field.key||item.label;
      q('tag-field-name').title=field.key??'';
    }
    const showFieldStyle=creationMode()&&(!!styled||!!liveLine);
    if(!liveLine)q('tag-bold').hidden=fieldSelected&&!showFieldStyle;
    q('tag-size').closest('label')!.hidden=fieldSelected&&!showFieldStyle;
    const target=kind+':'+refKey(item.ref);
    if(tagToolsToggle.hidden||target!==textToolsTarget)setTextToolsOpen(!tagToolsToggle.hidden&&(fieldTools||!!liveLine));
    textToolsTarget=target;
    floatingTextTools?.refresh();
  }
  const base=draft.definition.styles[item.parent?.node?.props?.textStyleId??''] as {font?:{weight:number};fontWeight?:string;fontSize?:Length}|undefined;
  const bold=q<HTMLButtonElement>('tag-bold'),size=q<HTMLInputElement>('tag-size');
  bold.disabled=size.disabled=!styled;
  bold.setAttribute('aria-pressed',String(!!styled&&(field?.styleOverride?.bold??((base?.font?.weight??0)>=700||base?.fontWeight==='bold'))));
  if(liveLine&&liveRef&&refKey(item.parent?.type==='text-block'?item.parent.ref:item.ref)===refKey(liveRef)){
    bold.disabled=size.disabled=!editable;liveLine.sync();q<HTMLButtonElement>('insert-at').disabled=true;return;
  }
  size.value=styled?String(field?.styleOverride?.fontSizePt??(base?.fontSize?lengthInPoints(base.fontSize):'')):'';
  q<HTMLButtonElement>('insert-at').disabled=!editable||caret?.item!==item;
}
q('insert-at').onclick=()=>{if(caret)insertAt(caret.item,caret.offset);};
q('tag-bold').onclick=()=>{
  if(selection)stage({kind:'tag-style',at:selection.ref,style:{...selection.inline?.styleOverride,bold:q('tag-bold').getAttribute('aria-pressed')!=='true'}});
};
const tagSize=q<HTMLInputElement>('tag-size');
tagSize.onchange=()=>{
  if(!selection||!tagSize.reportValidity())return;
  const style={...selection.inline?.styleOverride};
  if(tagSize.value)style.fontSizePt=tagSize.valueAsNumber;else delete style.fontSizePt;
  stage({kind:'tag-style',at:selection.ref,style});
};
tagSize.onkeydown=event=>{if(event.key==='Enter')tagSize.blur();};
q('tag-view').onclick=()=>{
  closePaperParagraph();
  sampleView=!sampleView;paper.classList.toggle('show-tag-values',sampleView);q('tag-view').setAttribute('aria-pressed',String(sampleView));
  q('tag-view').textContent=sampleView?'กลับไปดูชื่อแท็ก':'ค่าตัวอย่าง';
  for(const control of paper.querySelectorAll<HTMLElement>('.definition-token[data-paper-ref]')){
    const item=outlines.get(control.dataset.paperRef!);if(item)control.textContent=tagLabel(item);
  }
};
function areaCaption(item:Outline){return 'Area '+item.label+' · '+item.children.length+' Format';}
function openArea(item:Outline){
  const format=item.children.find(f=>f.ref.formatId===activeFormats.get(refKey(item.ref)))??item.children[0];
  if(!format){askFormat(item);return;}
  const revealOnPaper=paperAuthoring&&compactWorkbench.matches;
  if(revealOnPaper)showBuildPaper();
  switchFormatWorkspace(format);
  if(revealOnPaper)focusVisiblePaperSelection();
}
function switchFormatWorkspace(target:Outline){
  closePaperParagraph();
  formatSizeObserver?.disconnect();
  formatWorkspace=target.type==='format'?target.ref:undefined;
  sectionSheets.clear();paperNodes.clear();treeNodes.clear();rootRows.clear();
  showDraft(draft,target.ref);
  paper.parentElement!.scrollTop=0;
  if(!formatWorkspace)paperNodes.get(target)?.scrollIntoView({block:'nearest'});
}
function visibleTreeRoots(){
  const focused=formatWorkspace&&outlines.get(refKey(formatWorkspace));
  return focused?[focused]:roots;
}
function treeActive(){
  return !paperWindows||buildDrawers?.treeOpen;
}
function drawTree(wanted=selection){
  const treeRoots=visibleTreeRoots();
  if(treeWindows&&treeRoots.length>=rowThreshold){
    treeNodes.clear();rootRows.clear();
  }
  showSpacingColumns.hidden=!treeRoots.some(hasSpacingColumns);
  tree.replaceChildren(drawBranch(treeRoots,0,wanted));
  treeWindows?.prune();
}
function scrollTreeTarget(target:HTMLElement){
  // In the docked layout the outer panel can own the scrollbar instead of #tree.
  function align(){
    scrollWithin(tree,target);
    if(paperWindows)scrollWithin(q('editor-tree-panel'),target);
  }
  align();
  // A previously expanded neighbour above the target can add several lines
  // as the new window replaces its estimated gap with the measured rows.
  if(treeWindows&&target.closest('[data-tree-window]')){
    treeWindows.paint();
    align();
  }
}
function treeVisibilityChanged(open:boolean){
  if(!paperWindows)return;
  if(!open){
    // Keep expansion preferences, but release both caches that own tree controls.
    treeNodes.clear();rootRows.clear();tree.replaceChildren();
    treeWindows?.prune();
    return;
  }
  if(!selection)return;
  // The draft may have changed while folded. Use the live selection without
  // selecting it again, so paper focus, caret and scroll stay independent.
  const item=treeItem(selection);
  reveal(item);
  drawTree();
  measuredPaper.refreshLabels();
  const target=treeNodes.get(item);
  if(target){
    target.setAttribute('aria-current','true');
    scrollTreeTarget(target);
  }
}
function canUsePaperCommands(){
  return !paperOnly&&!showingPreview&&!draft.readOnly&&!isSaving&&!hasConflict&&!accessLost;
}
function pickPaperItem(item:Outline,control:HTMLElement,point?:MouseEvent){
  if(literalEdit?.control===control)return;
  if(literalEdit){
    const target=refKey(item.ref);
    if(!finishPaperLiteral(true))return;
    item=outlines.get(target)??item;
    control=paperNodes.get(item)??control;
  }
  if(item.ref.band)paperNodes.set(item,control);
  if(!paperAuthoring){select(item,false);return;}
  if(compactWorkbench.matches&&editor.dataset.panel!=='paper')showBuildPaper();
  if(paged&&item.inline?.type==='text'&&!isLoading&&!isSaving&&!pendingSave&&!hasConflict){
    select(item,false);
    beginPaperLiteral(item,control,point);
    return;
  }
  if(item.inline?.type==='text'&&canUsePaperCommands()){
    openInlineEditor(item,control,point);return;
  }
  select(item,false);
  if(!canUsePaperCommands())return;
  if(item.type==='area')openPaperContext(item,paperNodes.get(item)??control);
  if(item.inline?.type==='field-ref'&&!textTools.hidden)setTextToolsOpen(true);
}
function connectPaperLiteral(item:Outline,control:HTMLElement){
  control.dataset.kind=item.type;
  control.dataset.authorInline='text';
  control.tabIndex=0;
  control.setAttribute('role','button');
  control.setAttribute('aria-label','แก้ข้อความ '+(item.inline?.text??item.label));
  control.addEventListener('click',event=>{
    event.stopPropagation();pickPaperItem(item,control,event);
  });
  control.addEventListener('keydown',event=>{
    if(literalEdit?.control===control||event.key!=='Enter'&&event.key!==' ')return;
    event.preventDefault();pickPaperItem(item,control);
  });
}
const points=(value?:Length)=>value?(value.unit==='mm'?value.value*72/25.4:value.value):0;
const unit=(n:number)=>'calc('+n+' * var(--sheet-pt))';
function tableGeometry(node:DocNode){
  const widths=(node.columns??[]).map(column=>points(column.width));
  return {widths,total:widths.reduce((sum,width)=>sum+width,0)};
}
function sizePaperTable(block:HTMLElement,table:HTMLTableElement,columns:HTMLTableColElement,node:DocNode,item:Outline){
  const {widths,total}=tableGeometry(node);
  widths.forEach((width,index)=>{
    const col=columns.children[index] as HTMLTableColElement;
    col.style.width=total?(width/total*100)+'%':'';
  });
  table.style.width=total?'min(100%, '+unit(total)+')':'';
  // The flex lane changes on every pointer move. CSS scales its child
  // without staging a definition or measuring the cells until release.
  if(item.parent&&bodyLane(item.parent)){
    const available=newTableWidth(draft.definition,item.ref);
    const percent=Math.min(100,100*total/available);
    table.style.width=percent+'%';
    block.style.setProperty('--nested-table-width',table.style.width);
    block.style.setProperty('--table-start',((100-percent)*(node.props?.tableOffsetRatio??0))+'%');
    return {widths,total};
  }
  // Keep the wrapper at body width for insertion points and pointer deltas.
  const offset=node.props?.tableOffsetRatio;
  if(offset)block.style.setProperty('--table-start','max(0px, calc((100% - '+unit(total)+') * '+offset+'))');
  else block.style.removeProperty('--table-start');
  return {widths,total};
}
function paperTableControls(block:HTMLElement,table:HTMLTableElement,item:Outline,{widths,total}:ReturnType<typeof tableGeometry>){
  const percent=100*total/newTableWidth(draft.definition,item.ref);
  const movable=tablePositionEnabled&&item.sectionRef.current.role!=='cover'&&!item.node?.props?.extendVerticalBordersToBodyEnd;
  return tableEdgesOnPaper(table,item.ref,widths,percent,movable,()=>
    canUsePaperCommands()&&!literalEdit?.composing&&!dropCells.size?draft.definition:undefined,change=>{
    if(block.isConnected&&canUsePaperCommands()&&finishPaperLiteral(true))tryStage(change);
  },item.node?.props?.headerRowCount??0);
}
const rowWindows=new WeakMap<HTMLTableElement,ReturnType<typeof windowRows<Outline>>>();
function currentRowOrder(row:Outline){
  if(row.type==='table-row'&&row.parent?.type==='table'&&row.rowIndex!==undefined)
    return windowRowOrder(draft.definition,row.parent.ref,row.id,row.rowIndex);
}
function releasePaperSubtree(item:Outline){
  const control=paperNodes.get(item);
  if(control){typedAriaLabels.delete(control);typedTitles.delete(control);}
  paperNodes.delete(item);liveTextControls.delete(item);
  item.children.forEach(releasePaperSubtree);
}
// Imported images belong to the temporary sample. Keep the editable image node intact.
function paintImportedImage(control:HTMLElement){
  const key=control.dataset.importImageKey!;
  const id=draft.importSample?.data?.[key]??draft.templateImageKeys?.[key];
  const bytes=typeof id==='string'?draft.importImages?.[id]:undefined;
  control.querySelector('img')?.remove();
  if(!bytes||!(/^(iVBORw0KGgo|\/9j\/)/.test(bytes)))return;
  const img=element('img');img.alt='';img.draggable=false;
  img.onerror=()=>img.remove();
  img.src='data:image/'+(bytes.startsWith('/')?'jpeg':'png')+';base64,'+bytes;
  control.append(img);
}
function refreshImportedImages(){
  updateSheetBackgrounds();
  q('paper').querySelectorAll<HTMLElement>('[data-import-image-key]').forEach(paintImportedImage);
}

function drawSectionPaper(root: Outline, preferred?: Format) {
  const sheet=element('div');sheet.className='definition-sheet';sheet.dataset.sectionId=root.id;
  const source=root.sectionRef.current.source;
  const bodyGrid=source.fragment?.nodes[source.fragment.rootIds[0]];
  const sheetTables=draft.importedTables?.filter(size=>{
    if(size.sectionId!==root.sectionRef.current.id||!source.fragment?.rootIds.includes(size.tableId))return false;
    if(size.recordRows){
      const table=source.fragment.nodes[size.tableId];
      return table?.type==='table'&&table.props?.headerRowCount===1&&table.columns?.length===size.columnCount&&
        table.rowIds?.length===size.recordRows.length+1&&size.recordRows.every((id,i)=>table.rowIds?.[i+1]===id);
    }
    if(size.detailRowId){
      const table=source.fragment.nodes[size.tableId];
      return table?.type==='table'&&table.rowIds?.length===3&&table.rowIds[1]===size.rowId&&
        table.rowIds[2]===size.detailRowId&&table.columns?.length===5&&table.props?.headerRowCount===1;
    }
    return source.repeats?.some(rule=>rule.tableId===size.tableId&&rule.rowTemplateId===size.rowId);
  });
  const imported=sheetTables?.[0];
  if(imported)sheet.dataset.importedTable=imported.tableId;
  // Explicitly ruled tables use the document's padding and text metrics.
  // The number of rows in a sample is unrelated to a row group template.
  const authoredGrid=(node?:DocNode)=>node?.type==='table'&&node.props?.borderStyle==='single'&&
    !!node.props.borderWidth&&!!node.props.headerRowCount&&node.props.repeatHeaderRows;
  const hasGrid=!imported&&source.fragment?.rootIds.some(id=>authoredGrid(source.fragment?.nodes[id]));
  // Open tables can contain a repeat group followed by a closing row.
  // Use the authored rules even when the old import row count no longer matches.
  const openGrid=bodyGrid?.type==='table'&&bodyGrid.props?.borderStyle==='none'&&
    bodyGrid.props.repeatHeaderRows&&bodyGrid.props.headerRowCount&&
    bodyGrid.props.borders?.headerBottom?.style==='single'&&!bodyGrid.props.extendVerticalBordersToBodyEnd;
  if(hasGrid||openGrid)sheet.dataset.authoredGrid='';
  if(imported?.formLines)sheet.dataset.importedForm='';
  // A saved image in a single closing format is visible even without import measurements.
  const containsImage=(item:Outline):boolean=>{
    const source=item.node?.props?.source;
    return item.type==='image'&&source?.scope==='global'||
      item.children.some(containsImage);
  };
  const ending=formatWorkspace?undefined:root.children.find((item,index)=>
    item.type==='area'&&item.children.length===1&&item.node?.props?.verticalAlign==='bottom'&&
    (imported?.endingId?item.id===imported.endingId&&root.children[index-1]?.id===imported.tableId:
      root.children[index-1]?.type==='table'&&(containsImage(item)||(openGrid&&root.children[index-1]?.node===bodyGrid))));
  const overlap=ending?imported?.overlapPt??0:0;
  const ruledEnding=ending&&imported&&hasTableEnding(root.sectionRef.current,imported.tableId)&&
    !source.fragment?.nodes[imported.tableId]?.props?.extendVerticalBordersToBodyEnd&&
    (source.fragment?.nodes[imported.tableId]?.props?.borders?.insideVertical?.style??
     source.fragment?.nodes[imported.tableId]?.props?.borderStyle??'single')!=='none';
  setSheetBackground(sheet,root.sectionRef.current.id);
  const switcher=element('div');switcher.className='definition-section-tools structure-tools';
  const layout=draft.definition.pageLayouts?.[root.sectionRef.current.pageLayoutId??draft.definition.book.defaultPageLayoutId]?.page;
  const [short,long]=paperSizes[layout?.size??'A4']??paperSizes.A4;
  const [width,height]=layout?.orientation==='landscape'?[long,short]:[short,long];
  const length=(value?:Length)=>value?unit(points(value)):'';
  const hex=(value?:string)=>value&&/^[0-9a-f]{6}$/i.test(value)?'#'+value:'';
  let registerControl=true;
  const choose=(item:Outline,label=item.label,className='definition-control')=>{
    const inPlace=paperAuthoring&&item.inline?.type==='text'&&(!draft.readOnly||!!paged);
    if(paged&&inPlace)label=item.inline?.text??label;
    const control=inPlace?element('span',label):button(label,()=>pickPaperItem(item,control));
    control.className=className;
    control.dataset.paperRef=refKey(item.ref);
    control.dataset.kind=item.type;
    if(inPlace)connectPaperLiteral(item,control);
    if(item.inline?.type==='text'||item.inline?.type==='field-ref')control.dataset.authorInline=item.inline.type;
    if(!paperAuthoring&&item.inline?.type==='text')control.addEventListener('dblclick',()=>{if(creationMode()&&editableParagraph(item))void openWordParagraph(item);else openInlineEditor(item);});
    if(registerControl)paperNodes.set(item,control);
    return control;
  };
  function contents(item: Outline): HTMLElement {
    const block=element('div');block.className='definition-block';block.dataset.kind=item.type;
    if(item.ref.nodeId&&!item.ref.part)block.dataset.buildNode=item.ref.nodeId;
    if(bodyLane(item)){
      block.dataset.addOwner=block.dataset.bodyColumn=refKey(item.ref);
      if(!item.children.length)block.dataset.empty='+ '+item.label;
    }
    const props=item.node?.props;
    if(item.type==='area'){
      block.classList.add('definition-area');
      const areaControl=choose(item,'Area '+item.label,'definition-area-control');
      if(item===ending){
        // A closing format can start inside the ruled table. Reserve that space only once.
        block.dataset.importEnding='';
        block.style.marginTop=unit(ruledEnding?0:imported?.closingGapPt??-overlap);
        areaControl.classList.add('area-picker');
        areaControl.title='เลือกส่วนท้าย '+item.label;
        if(!paperAuthoring&&!draft.readOnly&&!paperOnly)areaControl.addEventListener('click',()=>openArea(item));
        const format=item.children[0];
        const panel=element('div');panel.className='definition-format';
        panel.append(choose(format),...format.children.map(contents));
        block.append(areaControl,panel);
        return block;
      }
      if(!draft.readOnly&&!paperOnly){
        areaControl.classList.add('area-picker');areaControl.textContent=areaCaption(item)+(props?.verticalAlign==='bottom'?' · ชิดล่าง':'');
        areaControl.title='เลือก Format ใน Area '+item.label;
        if(!paperAuthoring)areaControl.addEventListener('click',()=>openArea(item));
        block.append(areaControl);return block;
      }
      areaControl.title='เลือกพื้นที่ '+item.label;
      const tools=element('div');tools.className='definition-area-tools';
      tools.append(areaControl);
      block.append(tools);
      const areaKey=refKey(item.ref);
      const active=item.children.find(child=>child.format===preferred)
        ??item.children.find(child=>child.ref.formatId===activeFormats.get(areaKey))??item.children[0];
      if(active?.ref.formatId)activeFormats.set(areaKey,active.ref.formatId);
      if(active&&item.children.length===1){
        const current=button('Format '+active.label,()=>select(active,false));
        current.className='definition-current-format';
        tools.append(current);
      }else if(active){
        const group=element('details');group.className='format-picker';
        const options=element('div');options.className='format-choices';
        for(const format of item.children){
          if(format===active)continue;
          options.append(choose(format,format.label,'definition-format-choice'));
        }
        group.append(element('summary','Format '+active.label),options);
        tools.append(group);
      }
      if(active)block.append(contents(active));
    }else if(item.type==='format'){
      block.classList.add('definition-format');
      block.dataset.addOwner=refKey(item.ref);
      if(!draft.readOnly&&!paperOnly){
        const label=choose(item,'Format '+item.label,'definition-current-format');
        const add=button('+ เพิ่มชิ้นงาน',()=>chooseNode(item,nodeOptions(item)));
        add.setAttribute('aria-label','เพิ่มชิ้นงานท้าย Format '+item.label);
        add.title='เพิ่มต่อท้าย Format '+item.label;
        block.append(label,...item.children.map(contents),add);
        block.classList.add('authoring-format');
      }else block.append(choose(item),...item.children.map(contents));
    }else if(item.type==='table'){
      const table=element('table'), body=element('tbody'), columns=element('colgroup');
      for(const _ of item.node!.columns??[])columns.append(element('col'));
      const geometry=sizePaperTable(block,table,columns,item.node!,item);
      const tableHandle=choose(item,'ตาราง','definition-control definition-table-handle');
      const tableNumber=(item.parent?.children.filter(child=>child.type==='table').indexOf(item)??0)+1;
      tableHandle.title='เลือกตาราง '+tableNumber;
      tableHandle.setAttribute('aria-label',tableHandle.title);
      block.classList.add('definition-table');
      const imported=sheetTables?.find(size=>size.tableId===item.id)??sheetTables?.[0];
      const nativeGrid=hasGrid&&!item.ref.band&&!item.format&&authoredGrid(item.node);
      // Compact field labels across the grid and its bands without changing
      // the padding, stroke widths or natural wrapping of editable text.
      if(nativeGrid||(openGrid&&((!item.format&&(item.ref.band||item.node===bodyGrid))||(ending&&item.parent?.parent===ending))))table.dataset.authoredGrid='';
      const measuredBody=imported && !item.ref.band && !item.format && item.id===imported.tableId;
      // A CSS table height is a minimum. Grow with content, never pad every repeated row.
      const ruledBody=measuredBody&&props?.extendVerticalBordersToBodyEnd;
      if(measuredBody&&ruledEnding){
        // Keep the closing area stationary in both modes. Only the grid grows.
        const span=unit(Math.max(0,imported.heightPt-overlap+(imported.closingGapPt??0)));
        block.style.minHeight=span;
        if(props?.extendVerticalBordersToEnding)table.style.height=span;
      }else if(measuredBody&&!ruledBody)table.style.height=unit(imported.heightPt);
      // A measurement label in normal flow displaces the fixed form's footer grid.
      const measuredBand=(item.ref.band==='footer'&&bodyGrid?.props?.extendVerticalBordersToBodyEnd)||
        (imported&&(item.ref.band==='header'||((imported.formLines||imported.filledGrid)&&item.ref.band==='footer')));
      if(draft.tableMeasurement && !(ending&&item.parent?.parent===ending) && !measuredBody && !measuredBand){
        const size=element('span');
        size.className='structure-table-height';size.dataset.tableHeightRef=refKey(item.ref);
        block.append(size);
      }
      block.append(tableHandle,table);table.append(columns,body);
      block.addEventListener('click',event=>{if(event.target===block||event.target===table) tableHandle.click();});
      const metadata=item.children.filter(child=>child.type!=='table-row');
      if(metadata.length){const controls=element('div');controls.className='definition-meta';
        controls.append(...metadata.map(item=>choose(item,item.label,'definition-marker')));block.append(controls);}
      const sides=['top','right','bottom','left'] as const;
      const stroke=(edge:TableEdge)=>props?.borders?.[edge]??(edge==='headerBottom'?props?.borders?.insideHorizontal:undefined);
      const edgeStyle=(edge:TableEdge)=>stroke(edge)?.style??props?.borderStyle??'single';
      const edgeWidth=(edge:TableEdge)=>stroke(edge)?.width??props?.borderWidth??{unit:'pt' as const,value:.5};
      const authoredBorders=Boolean(props?.borders||props?.borderStyle);
      // Core measures from the stroke centre. A collapsed top border would
      // add its width to the first spacer row and move the whole footer up.
      const footerGrid=item.ref.band==='footer'&&item.parent?.type==='footer'&&
        bodyGrid?.props?.extendVerticalBordersToBodyEnd&&item.band?.fragment.rootIds[0]===item.id;
      if(footerGrid){
        table.dataset.authoredGrid='';
        if(authoredBorders&&edgeStyle('top')==='single'){
          table.dataset.footerRule='';
          table.style.setProperty('--footer-rule-width',length(edgeWidth('top')));
          table.style.setProperty('--footer-rule-color',hex(stroke('top')?.color??props?.borderColor??'000000'));
        }
      }
      const hasBorder=(edge:TableEdge)=>!authoredBorders||(edgeStyle(edge)!=='none'&&edgeWidth(edge).value>0);
      const guideOutline=paperAuthoring&&!sides.some(hasBorder);
      if(guideOutline)table.dataset.guideOutline='';
      const rows=metadata.length?item.children.filter(child=>child.type==='table-row'):item.children;
      const editable=paperAuthoring&&!paperOnly&&!draft.readOnly&&plainBodyTable(draft.definition,item.ref);
      const headers=props?.headerRowCount??0;
      const movable=editable&&rows.length-headers>=2;
      // When both lanes contain grids, the inner gutter already has three
      // width handles. Dock the last grid's grips on its free outer edge.
      const lanes=item.parent&&bodyLane(item.parent)?item.parent.parent?.children:undefined;
      const outerRight=!!(paperAuthoring&&lanes&&lanes.at(-1)===item.parent&&
        lanes.at(-2)?.children.some(node=>node.type==='table'));
      block.toggleAttribute('data-grips-right',outerRight);
      const drawRow=(index:number)=>{
        const row=rows[index];
        const ordinal=(paged?.page.start??0)+index+1;
        const tr=element('tr');tr.dataset.authoredRow=String(ordinal);
        // A single repeated row also needs compact field labels and blank
        // spacer lines. Their editing padding must not expand the page.
        if(measuredBody&&(ruledBody||imported.detailRowId||imported.recordRows||imported.formLines)&&index>=headers)tr.dataset.importedRecord='';
        if(measuredBody&&index<headers){
          // Give surplus height to the body, keeping the header at its intrinsic height.
          tr.style.height='1px';
          tr.dataset.importedHeading='';
        }
        const rowButton=choose(row,row.label,'definition-marker definition-row');
        tr.dataset.rowRef=refKey(row.ref);
        rowButton.setAttribute('aria-label','เลือกแถว '+ordinal);
        if(movable&&index>=headers&&!row.node?.props?.anchorId){
          rowButton.dataset.rowGrip='';
          rowButton.title='ลากย้ายทั้งแถว หรือคลิกเพื่อเลือกแถว';
          rowButton.setAttribute('aria-description',rowButton.title);
        }
        const handleCell=outerRight&&rowButton.hasAttribute('data-row-grip')?row.children.length-1:0;
        // Merged rows can have no authored cells of their own.
        if(!row.children.length)block.append(rowButton);
        for(const [cellIndex,cell] of row.children.entries()){
          const td=element('td'),cellProps=cell.node?.props;
          td.dataset.authoredColumn=String((cellProps?.columnIndex??cellIndex)+1);
          td.dataset.buildCell=refKey(cell.ref);
          td.colSpan=cellProps?.colSpan??1;td.rowSpan=cellProps?.rowSpan??1;
          td.style.backgroundColor=hex(cellProps?.fillColor??(index<(props?.headerRowCount??0)?props?.headerFillColor:undefined));
          td.style.borderColor=hex(props?.borderColor);
          if(props?.borderWidth)td.style.borderWidth=length(props.borderWidth);
          const start=cellProps?.columnIndex??cellIndex, endRow=index+td.rowSpan;
          const edges:Record<typeof sides[number],TableEdge>={
            left:start===0?'left':'insideVertical',
            right:start+td.colSpan===geometry.widths.length?'right':'insideVertical',
            top:index===0?'top':index===props?.headerRowCount?'headerBottom':'insideHorizontal',
            bottom:endRow===item.node?.rowIds?.length?'bottom':endRow===props?.headerRowCount?'headerBottom':'insideHorizontal'
          };
          const guideEdges=[];
          for(const side of sides){
            const edge=edges[side];
            if(authoredBorders){
              const style=edgeStyle(edge);
              td.style.setProperty('border-'+side+'-style',({single:'solid',dashSmallGap:'dashed',thickThinWideGap:'double'} as Partial<Record<StrokeStyle,string>>)[style]??style);
              td.style.setProperty('border-'+side+'-width',length(edgeWidth(edge)));
              td.style.setProperty('border-'+side+'-color',edge==='insideVertical'&&item.node===bodyGrid&&props?.extendVerticalBordersToBodyEnd?'transparent':hex(stroke(edge)?.color??props?.borderColor??'000000'));
            }
            // Each shared edge is painted by one cell. Use the span's actual edge.
            const ownsGuide=edge===side?!guideOutline:side==='right'||side==='bottom';
            if(paperAuthoring&&ownsGuide&&!hasBorder(edge))guideEdges.push(side);
            const padding=cellProps?.padding?.[side];
            let inset=padding?points(padding):defaultCellPadding;
            // Imported padding runs from stroke center to content. Collapsed
            // HTML cells already include half the shared stroke on each side.
            if((nativeGrid||ruledBody||measuredBody&&imported.filledGrid)&&padding&&hasBorder(edge)&&(side==='top'||side==='bottom')){
              inset=Math.max(0,inset-points(edgeWidth(edge))/2);
            }
            if(measuredBody&&headers===1&&imported.recordGapPt){
              if(index===0&&side==='bottom')inset=Math.max(0,inset-imported.recordGapPt);
              if(index===1&&side==='top'&&row.id===imported.rowId)inset+=imported.recordGapPt;
            }
            if(measuredBody&&!ruledEnding&&!ruledBody&&overlap&&side==='bottom'&&endRow===item.node?.rowIds?.length)inset+=overlap;
            td.style.setProperty('padding-'+side,unit(inset));
          }
          if(guideEdges.length)td.dataset.guideEdges=guideEdges.join(' ');
          const cellControl=choose(cell,cell.label,'definition-cell-control');
          cellControl.title='เลือก'+cell.label;
          if(paperAuthoring)cellControl.dataset.guideLabel=cell.label;
          cellControl.addEventListener('click',()=>{
            if(!paperOnly&&q('styles-view').getAttribute('aria-pressed')==='true')q('item-view').click();
          });
          td.addEventListener('click',event=>{
            const hit=event.target as Element;
            if(hit.closest('td')===td&&!hit.closest('button'))cellControl.click();
          });
          if(cellIndex===handleCell)td.append(rowButton);
          td.append(cellControl,...cell.children.map(contents));tr.append(td);
        }
        return tr;
      };
      const windowed=paperWindows&&editable&&!focused&&!headers&&!props?.repeatHeaderRows&&!metadata.length&&
        rows.length>=rowThreshold?windowTextIndex(item.node!,rows):undefined;
      const style=rows[0]?.children[0]?.children[0]?.node?.props?.textStyleId;
      const line=(draft.definition.styles[style??''] as {lineHeightPt?:number}|undefined)?.lineHeightPt??18;
      const range=windowed?windowRows(paperWindows!,body,{
        rows,viewport:paperViewport,selected:()=>selection===item,
        estimate:pt=>Math.round(line*pt*64)/64+2*Math.floor(defaultCellPadding*pt*64)/64+1,
        create:index=>{
          const previous=registerControl;
          registerControl=true;
          try{return drawRow(index);}finally{registerControl=previous;}
        },
        release:releasePaperSubtree
      }):undefined;
      if(range){
        rowWindows.set(table,range);
        registerWindowTable(draft.definition,item.ref,item.node!,windowed);
        if(windowed?.columns){
          const warm=()=>{
            block.removeEventListener('pointermove',warm);
            block.removeEventListener('focusin',warm);
            const columns=windowGrid(draft.definition,item.ref)?.entry.columns;
            if(columns)warmWindowFonts(draft.definition,columns);
          };
          block.addEventListener('pointermove',warm);
          block.addEventListener('focusin',warm);
        }
        // The selected table attaches its keyboard divider controls to the first row.
        paperWindows!.onReveal(item,table,()=>range.ensure(0));
      }else{
        const space=(size:number)=>{
          if(!size)return;
          const tr=element('tr'),td=element('td');
          tr.setAttribute('aria-hidden','true');
          td.colSpan=item.node?.columns?.length??1;
          td.style.cssText='padding:0;border:0;line-height:0;height:'+unit(size*(line+2*defaultCellPadding));
          td.dataset.rowSpace=String(size);
          tr.append(td);body.append(tr);
        };
        if(paged)space(paged.page.start);
        for(let i=0;i<rows.length;i++)body.append(drawRow(i));
        if(paged)space(paged.page.total-paged.page.start-rows.length);
      }
      if(editable){
        block.append(paperTableControls(block,table,item,geometry));
        if(movable){
          mountRowGrips(table,{
            viewport:paperViewport,headers,geometry:range?.geometry,
            current:()=>canUsePaperCommands()&&!literalEdit?.composing&&!dropCells.size&&
              !paper.matches('[data-placing-cell],[data-moving-node]')&&!block.lastElementChild?.matches('[data-sizing],[data-dividing]')
              ?draft.definition:undefined,
            begin:()=>{clearPaperHover();closePaperContext();},
            move:(from,to,line)=>{
              const rows=item.node!.rowIds!;
              if(!canUsePaperCommands()||!finishPaperLiteral(true))return;
              const before=draft.definition;
              tryStage({kind:'reorder',at:{...item.ref,nodeId:rows[from]},delta:to>from?1:-1,targetId:rows[to]});
              if(!range||before===draft.definition||selection?.ref.nodeId!==rows[from])return;
              const moved=paperNodes.get(selection)?.closest('tr');
              if(!moved)return;
              paperWindows?.ensure(selection,true);
              alignPaperDrop(moved,line,to>from);
              paperWindows?.paint();
            },
          });
        }
      }
    }else if(item.type==='text-block'){
      block.classList.add('definition-text');
      const direct=(paperAuthoring||creationMode())&&!draft.readOnly&&editableParagraph(item);
      if(direct){
        block.addEventListener('mousedown',event=>{
          if(event.button!==0||isSaving||hasConflict||sampleView||liveLine?.view.composing)return;
          const editing=liveHost?.contains(event.target as Node);
          if(editing){
            // ProseMirror may contain bare text. Its <p> is not an ink hit
            // when the nearest caret is far away in a nonempty paragraph.
            if(!paperAuthoring||!item.parent||!paperContainer(block)||!canUsePaperCommands()||
               !liveParagraphTail(event.target as Element,event))return;
            event.preventDefault();event.stopPropagation();
            select(item.parent,false);
            return;
          }
          if(paperAuthoring&&(!canUsePaperCommands()||(event.target as Element).closest('button,[data-author-inline="field-ref"]')))return;
          const guard=new AbortController();
          document.addEventListener('click',e=>{e.stopImmediatePropagation();guard.abort();},{capture:true,once:true,signal:guard.signal});
          document.addEventListener('pointerdown',()=>guard.abort(),{capture:true,once:true,signal:guard.signal});
          const pressed=event.target as Element;
          // The paragraph fills the entire row. Keep the blank tail available
          // as a large target for its cell or lane, even with guides hidden.
          if(paperAuthoring&&item.parent&&paperContainer(block)&&paragraphTargetsOwner(pressed,item.children,event.shiftKey)){
            event.preventDefault();event.stopPropagation();
            select(item.parent,false);
            return;
          }
          const chip=pressed.closest<HTMLElement>('[data-field-id]')?.dataset.fieldId;
          const range=printedCaretAt(event.clientX,event.clientY);
          const displayed=block.querySelector('.paper-paragraph-display p');
          let clickedPos:number|undefined;
          if(displayed&&range){
            const index=Array.from(displayed.children).findIndex(span=>span.contains(range.startContainer));
            if(index>=0&&item.children[index]?.inline?.type==='text'){
              const offset=caretInPrintedText(displayed.children[index],range);
              if(offset!==undefined)clickedPos=paragraphPartPosition(item,index,offset);
            }
          }
          activateParagraph(item,block);
          if(!liveLine)return;
          event.preventDefault();event.stopPropagation();
          liveLine.view.focus();
          if(chip&&liveLine.selectField(chip))return;
          const at=liveLine.view.posAtCoords({left:event.clientX,top:event.clientY});
          if(at)liveLine.view.dispatch(liveLine.view.state.tr.setSelection(TextSelection.near(liveLine.view.state.doc.resolve(at.pos))));
          const hit=document.elementFromPoint(event.clientX,event.clientY);
          const target=hit&&liveLine.view.dom.contains(hit)?hit:liveLine.view.dom;
          target.dispatchEvent(new MouseEvent('mousedown',event));
          if(clickedPos!==undefined){
            const view=liveLine.view,position=clickedPos;
            const setCaret=()=>view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc,position)));
            setCaret();
            document.addEventListener('mouseup',up=>{
              if(liveLine?.view===view&&Math.hypot(up.clientX-event.clientX,up.clientY-event.clientY)<3)setCaret();
            },{once:true});
          }
        });
        block.addEventListener('click',event=>{if(liveHost&&block.contains(liveHost))event.stopPropagation();});
      }
      const spacer=props?.heightMode==='fixed'&&props.height&&!item.children.length;
      const blockControl=choose(item,spacer?item.label:'ข้อความ','definition-marker'+(spacer?' fixed-spacer':''));
      if(paperAuthoring && !draft.readOnly && props?.outline && legacyFrameInfo(draft.definition,item.ref)){
        block.classList.add('definition-outlined-frame');
        blockControl.classList.add('definition-frame-hit');
        blockControl.title='คลิกเพื่อเลือกกรอบ · ดับเบิลคลิกขอบกรอบเพื่อปรับขนาด';
        blockControl.setAttribute('aria-label',blockControl.title);
      }
      block.append(blockControl);
      block.addEventListener('click',event=>{
        if(event.target===block){event.stopPropagation();blockControl.click();}
      });
      const style=draft.definition.styles[props?.textStyleId??''] as {fontSize?:Length;lineHeightPt?:number;fontWeight?:string;font?:{weight?:number}}|undefined;
      const release=(style as FamilyStyle|undefined)?.font?.releaseId;
      if(release)block.style.fontFamily='var(--release-'+CSS.escape(release)+', inherit)';
      else if((imported?.formLines||imported?.illustrated)&&style?.fontWeight==='bold'&&!style.font)
        block.style.fontFamily='ImportedFormBold,FlowDocLab,sans-serif';
      for(const [key,s] of Object.entries(draft.definition.styles)){
        const id=(s as FamilyStyle).font?.releaseId;
        if(id)block.style.setProperty('--inline-family-'+CSS.escape(key),'var(--release-'+CSS.escape(id)+', inherit)');
      }
      if(style?.fontSize)block.style.fontSize=length(style.fontSize);
      if(style?.lineHeightPt)block.style.lineHeight=unit(style.lineHeightPt);
      if(style?.font?.weight)block.style.fontWeight=String(style.font.weight);
      else if(style?.fontWeight)block.style.fontWeight=style.fontWeight;
      if(props?.heightMode==='fixed'&&props.height){
        block.style.minHeight=length(props.height);
        if(item.children.length){
          block.style.alignContent=props.verticalAlign==='bottom'?'end':props.verticalAlign==='center'?'center':'start';
        }
      }
      const decoration=style as {color?:string;underline?:boolean}|undefined;
      if(decoration?.color)block.style.color='#'+decoration.color;
      if(decoration?.underline)block.style.setProperty('--paragraph-decoration','underline');
      const face=style as {fontStyle?:string;font?:{style?:string}}|undefined;
      if(face?.fontStyle==='italic'||face?.font?.style==='italic')block.style.fontStyle='italic';
      if(props?.outline)block.style.outline='1px solid currentColor';
      if(props?.textAlign)block.style.textAlign=props.textAlign;
      if(direct){
        const host=element('div');host.className='word-input tree-paper-line';
        const display=element('div');display.className='paper-paragraph-display';
        const paragraph=element('p');display.append(paragraph);host.append(display);block.append(host);
        for(const part of item.children){
          const span=displayParagraphPart(part.inline!);
          const control=span.querySelector<HTMLElement>('[data-field-id]')??span;
          control.dataset.paperRef=refKey(part.ref);
          if(paperAuthoring&&part.inline?.type==='text')connectPaperLiteral(part,control);
          if(paperAuthoring&&part.inline?.type==='field-ref'){
            control.dataset.kind=part.type;
            control.dataset.authorInline=part.inline.type;
            control.tabIndex=0;
            if(!control.matches('button'))control.setAttribute('role','button');
            control.addEventListener('click',event=>{
              event.stopPropagation();pickPaperItem(part,control);
            });
            if(!control.matches('button'))control.addEventListener('keydown',event=>{
              if(event.key!=='Enter'&&event.key!==' ')return;
              event.preventDefault();pickPaperItem(part,control);
            });
          }
          if(part.type==='field-ref'){
            control.classList.add('definition-token');
            control.textContent=tagLabel(part);
            if(imported?.detailRowId||imported?.recordRows||imported?.formLines)control.title=control.textContent;
          }
          if(registerControl)paperNodes.set(part,control);
          paragraph.append(span);
        }
        if(!paragraph.lastChild||paragraph.lastChild.nodeName==='BR')paragraph.append(element('br'));
      }else for(const [index,part] of item.children.entries()){
        const previous=item.children[index-1];
        if(previous&&creationMode()&&!draft.readOnly&&previous.type!=='line-break'&&part.type!=='line-break'){
          const slot=button('+',()=>insertAt(previous,previous.inline?.text?.length??0));
          slot.className=previous.type==='text'&&part.type==='text'?'tag-slot between-text':'tag-slot';slot.title='แทรกตัวแปรตรงนี้';slot.setAttribute('aria-label',slot.title);
          block.append(slot);
        }
        if(part.type==='line-break')block.append(choose(part,'↵','definition-inline'),element('br'));
        else {
          const tag=part.type==='field-ref';
          const sample=tag?tagLabel(part):undefined;
          const control=choose(part,sample??part.label,'definition-inline'+(tag?' definition-token':''));
          if(tag)control.title=part.label;
          if(!paperAuthoring&&part.type==='text')control.addEventListener('click',event=>{
            const doc=document as Document & {caretRangeFromPoint?:(x:number,y:number)=>Range|null};
            const range=doc.caretRangeFromPoint?.(event.clientX,event.clientY);
            const text=part.inline?.text??'';
            const hit=range&&control.contains(range.startContainer)&&range.startContainer.nodeType===Node.TEXT_NODE?range.startOffset:text.length;
            const ends=[0,...Array.from(new Intl.Segmenter('th',{granularity:'grapheme'}).segment(text),g=>g.index+g.segment.length)];
            caret={item:part,offset:ends.reduce((a,b)=>Math.abs(a-hit)<=Math.abs(b-hit)?a:b)};
            updateTagTools(part);
          });
          const style=part.inline?.styleOverride;
          if(style?.bold!==undefined)control.style.fontWeight=style.bold?'bold':'normal';
          if(style?.italic!==undefined)control.style.fontStyle=style.italic?'italic':'normal';
          if(style?.underline!==undefined)control.style.textDecoration=style.underline?'underline':'none';
          if(style?.fontSizePt)control.style.fontSize=unit(style.fontSizePt);
          if(style?.color)control.style.color='#'+style.color;
          block.append(control);
        }
      }
    }else if(item.type==='image'){
      const image=choose(item,props?.source?'ภาพ · {{'+props.source.key+'}}':'ภาพ','definition-image');
      if(props?.width)image.style.width=length(props.width);
      if(props?.height)image.style.height=length(props.height);
      image.title=image.textContent??'';image.setAttribute('aria-label',image.title);
      image.textContent='';
      const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
      icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');
      icon.innerHTML='<path d="M3 4h18v16H3z M4 18l6-7 3 3 3-4 4 6" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="16" cy="8" r="1.5" fill="currentColor"/>';
      image.append(icon);
      if(props?.source?.scope==='global'){
        image.dataset.importImageKey=props.source.key;
        paintImportedImage(image);
      }
      const align=(props as {align?:string}|undefined)?.align;
      if(align==='center')image.style.marginInline='auto';
      if(align==='right')image.style.marginLeft='auto';
      block.append(image);
    }else if(item.type==='line'){
      const rule=choose(item,'เส้น','definition-rule');
      if(props?.width)rule.style.width=length(props.width);
      rule.style.height=length(props?.thickness)||'1px';
      rule.style.backgroundColor=props?.lineStyle==='none'?'transparent':hex(props?.color)||'#000000';
      block.classList.add('definition-line');
      for(const [side,value] of [['before',props?.spaceBefore],['after',props?.spaceAfter]] as const){
        if(!value||value.value<=0)continue;
        block.style.setProperty(side==='before'?'padding-top':'padding-bottom',length(value));
        if(points(value)<12)continue;
        const note=(side==='before'?'เว้นก่อนเส้น ':'เว้นหลังเส้น ')+displayLength(value);
        const guide=button(note,()=>{select(item,false,side);editLineSpacing(item,side);});
        guide.className='spacing-guide spacing-'+side;
        guide.style.height=length(value);
        guide.setAttribute('aria-label',note);
        block.append(guide);
      }
      if(props?.align==='center')rule.style.marginInline='auto';
      if(props?.align==='right')rule.style.marginLeft='auto';
      block.append(rule);
    }else if(item.type==='frame'){
      block.classList.add('definition-frame');
      block.style.width=length(props?.width)||'100%';
      block.style.height=length(props?.height);
      block.style.minHeight=length(props?.minHeight);
      block.style.borderWidth=length(props?.border?.width)||unit(.5);
      block.style.borderColor=hex(props?.border?.color)||'#000000';
      for(const side of paddingSides)block.style.setProperty('padding-'+side,length(props?.padding?.[side]));
      const hit=choose(item,'','definition-frame-hit');
      hit.setAttribute('aria-label',props?.height?'เลือกกรอบขนาดคงที่':'เลือกกรอบข้อความ');
      if(paperAuthoring && editableBandFrame(item))hit.title='คลิกเพื่อเลือกกรอบ · ดับเบิลคลิกขอบกรอบเพื่อปรับขนาด';
      block.addEventListener('click',event=>{if(event.target===block)hit.click();});
      block.append(hit,...item.children.map(contents));
    }else if(item.type==='columns'){
      const columns=element('div');columns.className='definition-columns';
      columns.style.gap=length(props?.gap)||'0';
      for(const [i,column] of item.children.entries()){
        const view=contents(column);view.style.flex=String(item.node?.columns?.[i]?.weight??1);
        columns.append(view);
      }
      block.append(choose(item),columns);
      // Body dividers live in the gutter, independently of the current
      // selection. A nested grid keeps its own resize handles at its edges.
      if(paperAuthoring&&!draft.readOnly&&item.children.every(bodyLane)){
        columns.style.setProperty('--body-column-gap',columns.style.gap);
        const weights=item.node!.columns!.map(c=>c.weight??1);
        for(let i=0;i+1<weights.length;i++){
          const lane=columns.children[i] as HTMLElement,at=item.children[i].ref;
          const usable=()=>block.isConnected&&canUsePaperCommands()&&!liveLine?.view.composing&&
            !literalEdit?.composing&&!dropCells.size&&!paper.hasAttribute('data-placing-cell');
          mountColumnEdges(lane,weights,i,(left,fraction)=>{
            if(usable()&&finishPaperLiteral(true))tryStage({kind:'column-boundary',at,left,fraction,frameOwner:true});
          },undefined,{
            rightOnly:true,deferLimits:true,
            limits:left=>usable()?layoutDividerLimits(draft.definition,at,left):undefined,
            selectGroup:()=>{if(usable())select(item,false);},
          });
        }
      }
    }else{
      const control=choose(item);
      block.append(control,...item.children.map(contents));
      if(item.type==='column')block.addEventListener('click',event=>{
        if(event.target!==block)return;
        event.stopPropagation();
        control.click();
      });
    }
    return block;
  }
  sheet.dataset.widthPt=String(width);sheet.dataset.heightPt=String(height);
  sheet.dataset.sectionLabel=root.sectionRef.current.label||root.sectionRef.current.sectionKey;
  sheet.dataset.documentSection=root.sectionRef.current.id;
  sheet.style.width='calc('+width+' * var(--sheet-pt))';
  sheet.style.minHeight=unit(height);
  if(paperCover)sheet.style.height=unit(height);
  sheet.dataset.pageSize=layout?.size??'A4';
  const body=element('div');body.className='definition-body';
  if(!formatWorkspace)body.dataset.addOwner=refKey(root.ref);
  if(root.sectionRef.current.source.kind==='blank'){
    const empty=element('div');empty.className='empty-authoring-paper';
    const native=nativeLayout(root.sectionRef.current);
    const layoutButton=button('+ ตารางไร้เส้น 50/50',()=>{
      if(native&&cellAdd&&!compactWorkbench.matches)cellAdd.openLayouts(layoutButton,body);
      else tryStage(layoutChange(root));
    });
    if(native){
      layoutButton.dataset.addLayout='';
      updateLayoutShortcut(layoutButton);
    }
    empty.append(element('strong','กระดาษเปล่า'),element('p','เริ่มจากข้อความ แบ่งหน้าซ้ายขวา หรือจัดข้อมูลเป็นตาราง'),
      button('+ เพิ่มข้อความ',()=>tryStage({kind:'node',at:root.ref,type:'text-block'})),
      layoutButton,
      button('+ เพิ่มตาราง',()=>tryStage({kind:'node',at:root.ref,type:'table'})),
      button('+ เพิ่มพื้นที่ (Area)',()=>askArea(root.ref)));
    if(draft.readOnly)empty.replaceChildren(element('strong','กระดาษเปล่า'));
    body.append(empty);
  }
  const margin=layout?.margin??{};
  let top=margin.top,bottom=margin.bottom;
  const bands:Outline[]=[];
  function bandSlot(item:Outline){
    const band=item.band!,placement=band.placement,header=item.ref.band==='header';
    const edge=header?'top':'bottom';
    const offset=placement?.offset??margin[edge];
    const view=element('div');view.className='definition-band';view.dataset.band=item.ref.band;
    view.style.marginInlineStart=length(placement?.left??margin.left);
    view.style.marginInlineEnd=length(placement?.right??margin.right);
    const style=draft.definition.styles[band.baseTextStyleId??''] as {lineHeightPt?:number}|undefined;
    const lineHeight=style?.lineHeightPt;
    const height=band.sizing?.height?points(band.sizing.height):Math.max(lineHeight??12,points(band.sizing?.minHeight));
    view.style.minHeight=unit(height);
    const handle=choose(item,'','definition-band-hit');
    handle.setAttribute('aria-label','เลือก'+item.label);
    handle.title='เลือกพื้นที่'+item.label;
    if(header){
      view.style.setProperty('--header-inset',length(placement?.left??margin.left) || '0px');
      handle.classList.add('header-edge');
    }else handle.append(element('span',item.label));
    const content=element('div');content.className='definition-band-content';content.dataset.addOwner=refKey(item.ref);
    content.append(...item.children.map(contents));
    view.append(handle,content);
    const limit=band.sizing?.mode==='fixed'?band.sizing.height:band.sizing?.maxHeight;
    if(limit&&!paperCover&&!draft.readOnly){
      content.dataset.limitPt=String(points(limit));
      const warning=element('div');
      warning.setAttribute('role','alert');warning.hidden=true;
      warning.style.cssText='background:#fff1db;color:#852900;padding:4px 8px;font-size:13px;line-height:1.45';
      view.append(warning);
      const bandSizeObserver=new ResizeObserver(entries=>{
        for(const {target,contentRect} of entries){
          const page=target.closest<HTMLElement>('.definition-sheet');
          const note=target.nextElementSibling as HTMLElement;
          if(!page||!note||!page.offsetWidth)continue;
          const cap=Number(target.getAttribute('data-limit-pt'));
          const used=contentRect.height*Number(page.dataset.widthPt)/page.getBoundingClientRect().width;
          note.hidden=used<=cap+.1;
          if(!note.hidden)note.textContent=(target.closest('.definition-band-header')?'หัวกระดาษ':'ท้ายกระดาษ')+
            ' สูงประมาณ '+Math.ceil(used)+' pt เกิน '+cap+' pt · ลดข้อความหรือเพิ่มความสูงในขนาดและระยะ';
        }
      });
      bandSizeObserver.observe(content);
    }
    const slot=element('div');slot.className='definition-band-slot definition-band-'+item.ref.band;
    slot.style.minHeight=length(margin[edge]);
    slot.style.paddingTop=length(header?offset:band.gap);
    slot.style.paddingBottom=length(header?band.gap:offset);
    if(points(offset)>=20)view.dataset.roomForLabel='true';
    slot.append(view);
    return slot;
  }
  const focused=formatWorkspace&&outlines.get(refKey(formatWorkspace));
  // Split at explicit authored breaks before contents() can allocate any descendants.
  // Keep area/format splitting, repeated bands and very tall tables on their own paths.
  const lazyPages=paperWindows&&!draft.readOnly&&!focused&&root.children.some(item=>item.type==='page-break')&&
    root.children.every(item=>!item.ref.band&&['text-block','image','line','columns','table','page-break'].includes(item.type)&&
      (item.type!=='table'||item.children.length<rowThreshold));
  const pages:Outline[][]=[[]];
  if(lazyPages)for(const item of root.children){
    pages.at(-1)!.push(item);
    if(item.type==='page-break')pages.push([]);
  }
  for(const item of lazyPages?[]:focused?[focused]:root.children){
    if(item.ref.band&&item.band){
      bands.push(item);
      if(item.ref.band==='header')top=undefined;else bottom=undefined;
    }else body.append(contents(item));
  }
  body.style.padding=[top,margin.right,bottom,margin.left].map(value=>unit(points(value))).join(' ');
  sheet.prepend(body);
  const control=choose(root,root.label+' · '+sheet.dataset.pageSize,'definition-section-control');
  if(focused?.parent){
    const area=focused.parent;
    switcher.classList.add('format-workspace-nav');
    switcher.append(button('← กลับโครงเอกสาร',()=>switchFormatWorkspace(area)),element('strong','Area '+area.label));
    for(const sibling of area.children){
      const tab=button(sibling.label,()=>switchFormatWorkspace(sibling));
      tab.setAttribute('aria-pressed',String(sibling===focused));switcher.append(tab);
    }
    switcher.append(button('+ เพิ่ม Format',()=>askFormat(area)));
    const bottom=area.node?.props?.verticalAlign==='bottom';
    const align=button(bottom?'ตำแหน่ง: ชิดล่าง':'ตำแหน่ง: ต่อจากเนื้อหา',()=>{
      const change=applyStructureChange(draft.definition,{kind:'area-bottom',at:area.ref,bottom:!bottom});
      stageDefinition(change.definition,focused.ref,'area-bottom');
    });
    align.disabled=!bottom&&!bottomAreaAvailable(draft.definition,area.ref);
    align.title=align.disabled?'ใช้กับ Area สุดท้ายระดับ Section ที่รองรับ':bottom?'เปลี่ยนเป็นต่อจากเนื้อหา':'วางชิดล่างของหน้าสุดท้าย';
    switcher.append(align);
    const items=area.node?.props?.minPreviousItems;
    const count=items??area.node?.props?.minPreviousRows??0;
    if(count||areaRowsAvailable(draft.definition,area.ref)){
      switcher.append(button(count?'อยู่กับท้ายตาราง ≥ '+count+(items?' รายการ':' แถว'):'อยู่กับท้ายตาราง · อัตโนมัติ',()=>{
        ask('อยู่หน้าเดียวกับ Area',[
          {key:'unit',label:'นับเป็น',options:[['rows','แถว'],['items','รายการ']],value:items?'items':'rows'},
          {key:'rows',label:'จำนวนขั้นต่ำ',numeric:true,value:String(count)}
        ],values=>{
          const change=applyStructureChange(draft.definition,{kind:'area-rows',at:area.ref,count:Number(values.rows),unit:values.unit==='items'?'items':'rows'});
          stageDefinition(change.definition,focused.ref,'area-rows');
        },'หนึ่งรายการรวมทุกแถวรายละเอียด · ไม่นับหัวตาราง · 0 ใช้การแบ่งหน้าเดิม · ถ้าพื้นที่ไม่พอ ระบบจะแบ่งหน้าตามพื้นที่จริง',
        controls=>{const input=controls.get('rows') as HTMLInputElement;input.min='0';input.step='1';});
      }));
    }
    if(area.children.length===1&&area.parent?.type==='section'&&!focused.format?.repeats?.length)switcher.append(button('ย้ายไปหัวหรือท้ายกระดาษ',()=>moveToBand(area.ref)));
    const innerWidth=width-points(margin.left)-points(margin.right);
    const measure=element('small');
    switcher.append(measure);
    const blocks=Array.from(body.querySelectorAll<HTMLElement>(':scope > .definition-format > .definition-block'));
    // The editable placeholder grid can wrap differently from the print sample.
    // Reuse its measured reference outside the paper so labels never add height.
    const tables=focused.children.filter(item=>item.type==='table');
    const singleTable=draft.tableMeasurement&&tables.length===1?tables[0]:undefined;
    if(singleTable){
      const printSize=element('small');
      printSize.className='format-table-height';
      printSize.dataset.tableHeightRef=refKey(singleTable.ref);
      switcher.append(printSize);
    }
    formatSizeObserver?.disconnect();
    formatSizeObserver=new ResizeObserver(()=>{
      const bounds=sheet.getBoundingClientRect();
      if(!bounds.width)return;
      const rects=blocks.map(node=>node.getBoundingClientRect());
      const span=rects.length?Math.max(...rects.map(r=>r.bottom))-Math.min(...rects.map(r=>r.top)):0;
      const mm=(pt:number)=>(pt*25.4/72).toFixed(1);
      measure.textContent=(layout?.size??'A4')+' · พื้นที่กว้าง '+mm(innerWidth)+' มม.'+
        (singleTable&&blocks.length===1?'':' · โครงบนจอสูง '+mm(span*width/bounds.width)+' มม.');
    });
    formatSizeObserver.observe(sheet);
    blocks.forEach(node=>formatSizeObserver!.observe(node));
  }else switcher.prepend(control);
  const unitPanel=element('section');unitPanel.className='definition-section';unitPanel.append(switcher);
  // Authored page breaks create a new sheet. Keep the original controls so the Tree
  // and canvas continue to select the same definition IDs.
  function split(block:HTMLElement):HTMLElement[][]{
    if(block.dataset.kind==='page-break')return [[block],[]];
    if(!block.classList.contains('definition-area')&&!block.classList.contains('definition-format'))return [[block]];
    const fragments=partition([...block.children] as HTMLElement[]);
    if(fragments.length===1)return [[block]];
    return fragments.map(children=>{
      if(!children.length)return [];
      const wrapper=block.cloneNode(false) as HTMLElement;
      wrapper.append(...children);return [wrapper];
    });
  }
  function partition(blocks:HTMLElement[]){
    const pages:HTMLElement[][]=[[]];
    for(const block of blocks){
      const fragments=split(block);
      pages.at(-1)!.push(...fragments[0]);
      pages.push(...fragments.slice(1));
    }
    return pages;
  }
  function populate(content:HTMLElement,blocks:HTMLElement[]){
    content.replaceChildren(...blocks);
    if(paperAuthoring&&!paperOnly&&!draft.readOnly&&!focused&&root.sectionRef.current.source.fragment){
      const fragment=root.sectionRef.current.source.fragment;
      const peers=blocks.filter(block=>block.dataset.buildNode&&block.dataset.kind!=='page-break'&&
        nodeAt(fragment,block.dataset.buildNode)?.props?.verticalAlign!=='bottom');
      if(peers.length>1){
        // In the normal page margin, keep a lane free for row grips and +.
        content.style.setProperty('--block-outset','clamp(27px, '+unit(points(margin.left))+' + 5px, 62px)');
        const siblings=new Map(root.children.filter(item=>!item.ref.band).map(item=>[item.id,item]));
        for(const block of peers){
          const item=siblings.get(block.dataset.buildNode!);
          if(!item||!['text-block','image','table','columns'].includes(item.type)||item.node?.props?.anchorId)continue;
          const control=paperNodes.get(item);
          if(!control)continue;
          const label=kinds[item.type];
          const grip=item.type==='table'?control:button('',()=>pickPaperItem(item,control));
          if(grip!==control){
            grip.setAttribute('aria-label','เลือก'+label+'ทั้งก้อน');
            block.append(grip);
          }
          grip.dataset.blockGrip=label;
          grip.title='ลากย้าย'+label+'ทั้งก้อน หรือคลิกเพื่อเลือก';
          grip.setAttribute('aria-description',grip.title);
        }
        mountBlockGrips(content,{
          viewport:paperViewport,
          current:()=>canUsePaperCommands()&&!literalEdit?.composing&&!liveLine?.view.composing&&
            !dropCells.size&&!paper.hasAttribute('data-placing-cell')?draft.definition:undefined,
          targets:id=>{
            const item=siblings.get(id)!;
            return reorderTargets(draft.definition,item.ref,ownerHint(item));
          },
          begin:()=>{clearPaperHover();closePaperContext();layerTools.classList.add('block-moving');paper.dataset.movingNode='';},
          end:()=>{layerTools.classList.remove('block-moving');delete paper.dataset.movingNode;},
          commit:(id,{delta,target},line)=>{
            if(!canUsePaperCommands()||!finishPaperLiteral(true))return;
            if(liveHost)closePaperParagraph();
            const before=draft.definition;
            tryStage({kind:'reorder',at:siblings.get(id)!.ref,delta,targetId:target});
            if(before===draft.definition||selection?.ref.nodeId!==id)return;
            const moved=paperNodes.get(selection)?.closest('.definition-body > [data-build-node]');
            if(moved)alignPaperDrop(moved,line,delta>0);
          }
        });
      }
    }
    const grid=bodyGrid;
    if(!focused&&(openGrid||grid?.props?.extendVerticalBordersToBodyEnd)){
      // Let the header and footer consume their actual heights before positioning the closing area.
      const closing=blocks.find(block=>block.hasAttribute('data-import-ending'));
      if(closing){
        content.style.display='flex';content.style.flexDirection='column';
        closing.style.marginTop='auto';
      }
    }
    if(!focused&&grid?.props?.extendVerticalBordersToBodyEnd){
      const edge=grid.props.borders?.insideVertical;
      let x=points(margin.left);
      for(const column of grid.columns?.slice(0,-1)??[]){
        x+=points(column.width);
        const rule=element('div');
        rule.dataset.bodyRule='';rule.setAttribute('aria-hidden','true');
        rule.style.cssText='position:absolute;pointer-events:none;transform:translateX(-50%)';
        rule.style.left=unit(x);rule.style.top=length(top)||'0';rule.style.bottom=length(bottom)||'0';
        rule.style.width=unit(points(edge?.width??grid.props.borderWidth)||.5);
        rule.style.backgroundColor=hex(edge?.color??grid.props.borderColor??'000000');
        content.append(rule);
      }
    }
    if(root.sectionRef.current.bodySideBorders&&!focused){
      const frame=element('div');frame.className='definition-body-frame';frame.setAttribute('aria-hidden','true');
      frame.style.insetInlineStart=length(margin.left);frame.style.insetInlineEnd=length(margin.right);
      frame.style.top=length(top)||'0';frame.style.bottom=length(bottom)||'0';content.append(frame);
    }
  }
  const authored=lazyPages?pages.map(()=>[]):partition([...body.children] as HTMLElement[]);
  for(const [index,blocks] of (paperCover?authored.slice(0,1):authored).entries()){
    const page=index===0?sheet:sheet.cloneNode(false) as HTMLElement;
    if(lazyPages){
      const items=pages[index];
      let mounted=false;
      const show=()=>{
        if(mounted)return;
        registerControl=true;
        const content=body.cloneNode(false) as HTMLElement;
        populate(content,items.map(contents));
        page.style.minHeight=unit(height);
        page.replaceChildren(content);
        mounted=true;
      };
      page.replaceChildren();
      items.forEach(item=>paperWindows!.onReveal(item,page,show));
      paperWindows!.registerPage(page,()=>mounted,(view,pt)=>{
        const rect=page.getBoundingClientRect();
        if(rect.bottom>=view.top-160&&rect.top<=view.bottom+160){show();return true;}
        if(mounted){
          if(inUse(page))return true;
          page.style.minHeight=unit(Math.max(height,rect.height/pt));
          items.forEach(releasePaperSubtree);page.replaceChildren();mounted=false;
        }
        return false;
      });
    }else{
      const content=index===0?body:body.cloneNode(false) as HTMLElement;
      populate(content,blocks);
      if(index>0)page.append(content);
    }
    registerControl=index===0;
    page.append(...bands.map(bandSlot));
    if(index===0&&!formatWorkspace&&(imported?.frames?.length||imported?.formLines?.length)&&bands.some(item=>item.ref.band==='header')){
      const layer=svg('svg',{'data-import-frames':'','aria-hidden':'true',viewBox:'0 0 '+width+' '+height});
      Object.assign(layer.style,{position:'absolute',top:'0',left:'0',width:unit(width),height:unit(height),
        pointerEvents:'none',fill:'none'});
      for(const [x,y,right,bottom,weight,r,g,b] of imported.frames??[]){
        layer.append(svg('rect',{x,y,width:right-x,height:bottom-y,stroke:'rgb('+r+','+g+','+b+')','stroke-width':weight}));
      }
      for(const [x1,y1,x2,y2,weight,r,g,b,...dash] of imported.formLines??[]){
        layer.append(svg('line',{x1,y1,x2,y2,stroke:'rgb('+r+','+g+','+b+')','stroke-width':weight,
          ...(dash.length?{'stroke-dasharray':dash.join(' ')}:{})}));
      }
      page.append(layer);
    }
    page.dataset.authoringPage=String(index+1);
    page.setAttribute('aria-label',root.label+' · หน้า '+(index+1));
    page.addEventListener('click',event=>{
      if(event.target===page||(event.target as Element).classList.contains('definition-body'))select(root,false);
    });
    unitPanel.append(page);
  }
  return unitPanel;
}


function alignPaperDrop(moved:Element,line:number,down:boolean){
  const rect=moved.getBoundingClientRect(),view=paperViewport.getBoundingClientRect();
  const correction=rect.top-droppedTop(line,rect.height,down,view);
  if(Math.abs(correction)>=.5)paperViewport.scrollTop+=correction;
}
function scrollWithin(viewport:HTMLElement,target:HTMLElement){
  const box=viewport.getBoundingClientRect(), selected=target.getBoundingClientRect();
  if(selected.left<box.left)viewport.scrollLeft+=selected.left-box.left-8;
  else if(selected.right>box.right)viewport.scrollLeft+=selected.right-box.right+8;
  if(selected.top<box.top)viewport.scrollTop+=selected.top-box.top-8;
  else if(selected.bottom>box.bottom)viewport.scrollTop+=selected.bottom-box.bottom+8;
}
function variableScopes(item:Outline){
  const scopes: {scope:string;label:string;schema:Schema}[]=[
    {scope:'global',label:'ทั้งเอกสาร',schema:draft.definition.globalSchema},
    {scope:'section',label:'ส่วนเอกสาร',schema:item.sectionRef.current.inputSchema}
  ];
  if(item.band)scopes.push({scope:item.ref.band!,label:item.ref.band==='header'?'หัวกระดาษ':'ท้ายกระดาษ',schema:item.band.inputSchema});
  if(item.format)scopes.push({scope:'local',label:'รูปแบบ · '+item.format.key,schema:item.format.inputSchema});
  const host=item.format??item.band??item.sectionRef.current.source;
  const lineage=new Set<string>();
  for(let p:Outline|undefined=item;p;p=p.parent)if(p.node)lineage.add(p.node.id);
  const scopeField=(source?:{scope:string;key:string})=>source?scopes.find(x=>x.scope===source.scope)?.schema.fields[source.key]:undefined;
  const group=host.rowGroups?.find(group=>group.rowTemplateIds.some(row=>lineage.has(row)));
  const groupSchema=scopeField(group?.source)?.items;
  if(group&&groupSchema){
    scopes.push({scope:'group',label:'กลุ่ม · '+group.source.key+'[]',schema:groupSchema});
    const member=group.memberRepeat;
    const schema=groupSchema.fields[member.source.key]?.items;
    if(schema&&lineage.has(member.rowTemplateId))
      scopes.push({scope:'item',label:'รายการในกลุ่ม · '+member.source.key+'[]',schema});
  }
  const repeat=host.repeats?.find(repeat=>lineage.has(repeat.rowTemplateId));
  const cellRepeat=host.cellRepeats?.find(repeat=>repeat.childTemplateIds.some(node=>lineage.has(node)));
  const activeRepeat=cellRepeat??repeat;
  const itemSchema=scopeField(activeRepeat?.source)?.items;
  if(activeRepeat?.source&&itemSchema){
    const old=scopes.findIndex(x=>x.scope==='item');
    if(old>=0)scopes.splice(old,1);
    scopes.push({scope:'item',label:'รายการที่วนซ้ำ · '+activeRepeat.source.key+'[]',schema:itemSchema});
  }
  return scopes;
}
const variableGroups=new Map<Schema,HTMLElement>();
const variableTargets=new Map<Schema,Map<string,Outline[]>>();
let contextVariables:HTMLElement;
function variableGroup(schema:Schema,scope:string,label:string,at?:Ref){
  const container=element('details');container.className='scope';container.open=true;
  container.dataset.scope=scope;
  if(at)container.dataset.owner=refKey(at);
  container.append(element('summary',label));
  const value=q('variable-detail');
  function fields(current:Schema,base=''):HTMLUListElement{
    const list=element('ul');
    for(const [key,definition] of Object.entries(current.fields)){
      const path=base+key,li=element('li');
      const count=variableTargets.get(current)?.get(key)?.length??0;
      const field=button(key+' · '+(definition.formula?'ผลรวม':definition.type)+' · '+count+' จุด',()=>{
        variables.querySelector('[aria-current=true]')?.removeAttribute('aria-current');
        field.setAttribute('aria-current','true');
        value.textContent=label+' › '+path+' · '+definition.type;
        showBindingTargets(current,key,label+' › '+path);
        if(at&&scope==='section'&&!base&&definition.type==='number'&&creationMode()&&!draft.readOnly){
          value.append(' ',button(definition.formula?'แก้สูตรผลรวม':'ตั้งสูตรผลรวม',()=>editSum(at,key)));
        }
      });
      field.className='variable-field';
      field.setAttribute('aria-label',key+' · '+(definition.formula?'ผลรวม':definition.type));
      field.setAttribute('aria-description','ใช้ '+count+' จุด');
      field.dataset.variableScope=scope;field.dataset.variablePath=path;
      li.append(field);
      if(at&&scope==='section'&&!base&&creationMode()&&!draft.readOnly&&definition.computed?.calculation==='packageTotalInWords'){
        const change=button('แก้สูตรรวมยอด',()=>askPackageTotal(at,key));
        change.dataset.schemaAction='';change.setAttribute('aria-label','แก้สูตรรวมยอด '+key);li.append(change);
      }
      if(definition.items)li.append(fields(definition.items,path+'[].'));
      list.append(li);
    }
    return list;
  }
  container.append(Object.keys(schema.fields).length?fields(schema):element('p','ยังไม่มีตัวแปร'));
  if(at&&creationMode()&&!draft.readOnly){
    const add=button('+ ประกาศตัวแปร',()=>askVariable(at,scope as 'global'|'section'|'local'|'header'|'footer',label));
    const part:Part=scope==='global'?'globalSchema':scope==='section'?'section-schema':scope==='local'?'format-schema':'band-schema';
    if(scope==='section'){
      const total=button('+ รวมยอดเป็นคำ',()=>askPackageTotal(at));
      total.dataset.schemaAction='';container.append(total);
    }
    const edit=button('แก้ไข / ลบตัวแปร',()=>editPart(at,part,'ตัวแปร · '+label));
    for(const control of [add,edit]){control.dataset.schemaAction='';container.append(control);}
  }
  variableGroups.set(schema,container);
  return container;
}
function drawDefinitionVariables(){
  variableGroups.clear();variableTargets.clear();
  for(const item of outlines.values()){
    const source=boundSource(item);
    if(!source)continue;
    const scope=variableScopes(item).find(scope=>scope.scope===source.scope);
    if(!scope)continue;
    let fields=variableTargets.get(scope.schema);
    if(!fields)variableTargets.set(scope.schema,fields=new Map());
    const targets=fields.get(source.key);
    if(targets)targets.push(item);
    else fields.set(source.key,[item]);
  }
  const groups:HTMLElement[]=[variableGroup(draft.definition.globalSchema,'global','ทั้งเอกสาร',roots[0].ref)];
  for(const [index,root] of roots.entries()){
    const section=element('section');section.className='variable-section';section.dataset.sectionId=root.id;
    section.append(element('h3','Section '+(index+1)+' · '+root.label),
      variableGroup(root.sectionRef.current.inputSchema,'section','ตัวแปรของ Section',root.ref));
    for(const band of ['header','footer'] as const){
      const definition=root.sectionRef.current[band];
      if(definition)section.append(variableGroup(definition.inputSchema,band,band==='header'?'หัวกระดาษ':'ท้ายกระดาษ',{...root.ref,band}));
    }
    function formats(item:Outline){
      if(item.type==='area'){
        const area=element('section');area.className='variable-area';area.append(element('h4','Area · '+item.label));
        for(const child of item.children)if(child.format)
          area.append(variableGroup(child.format.inputSchema,'local','Format · '+child.label,child.ref));
        section.append(area);
      }else item.children.forEach(formats);
    }
    root.children.forEach(formats);
    groups.push(section);
  }
  contextVariables=element('div');
  variables.replaceChildren(...groups,contextVariables);
}
function boundSource(item:Outline){
  const inline=item.inline;
  return inline?.type==='field-ref'&&inline.scope&&inline.key?{scope:inline.scope,key:inline.key}:
    item.node?.type==='image'?item.node.props?.source:undefined;
}
function focusVisiblePaperSelection(){
  const target=selection&&paperNodes.get(selection);
  if(target){
    const bounds=target.getBoundingClientRect(),view=paperViewport.getBoundingClientRect();
    const x=bounds.left+bounds.width/2,y=bounds.top+bounds.height/2;
    if(bounds.width&&bounds.height&&x>=view.left&&x<=view.right&&y>=view.top&&y<=view.bottom){
      target.focus({preventScroll:true});return;
    }
  }
  paperViewport.focus({preventScroll:true});
}
function focusPaper(item:Outline){
  showBuildPaper();
  select(item,true);
  const selected=selection;
  if(paperAuthoring&&selected?.inline?.type==='field-ref'&&!textTools.hidden)setTextToolsOpen(true);
  const target=selected&&paperNodes.get(selected);
  if(!selected||!target||!paper.contains(target)){paperViewport.focus({preventScroll:true});return;}
  if(liveLine&&selected.type==='field-ref'&&liveRef&&selected.parent&&refKey(selected.parent.ref)===refKey(liveRef)&&liveLine.selectField(selected.inline!.id!)){target.scrollIntoView({block:'nearest'});return;}
  target.focus({preventScroll:true});
  scrollWithin(paper.parentElement!,target);
  const bounds=target.getBoundingClientRect();
  const toolbar=document.querySelector('.editor-title')?.getBoundingClientRect();
  if(bounds.top<Math.max(0,toolbar?.bottom??0)+8||bounds.bottom>window.innerHeight-8)
    target.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
}
function showBindingTargets(schema:Schema,key:string,label:string){
  const candidates=variableTargets.get(schema)?.get(key)??[];
  if(candidates.length===1){focusPaper(candidates[0]);return;}
  q('binding-inspector').hidden=false;
  q('binding-name').textContent=label;
  q<HTMLButtonElement>('binding-name').disabled=true;
  q('binding-return').hidden=true;
  q('binding-targets').replaceChildren(...(candidates.length?candidates.map((item,index)=>button('จุดที่ '+(index+1)+' · '+outlinePath(item),()=>focusPaper(item))):
    [element('p','ยังไม่มีจุดที่ผูกบนกระดาษ')]));
}
q('binding-name').addEventListener('click',()=>{if(selection&&boundSource(selection))focusPaper(selection);});
q('binding-return').addEventListener('click',()=>{if(selection)focusPaper(selection);});
function drawVariables(item:Outline){
  const selected=item.inline?.type==='field-ref'&&item.inline.scope&&item.inline.key
    ?{scope:item.inline.scope,key:item.inline.key}:item.node?.type==='image'?item.node.props?.source:undefined;
  q('binding-inspector').hidden=!selected;
  q('binding-return').hidden=!selected;
  q('binding-targets').replaceChildren();
  q<HTMLButtonElement>('binding-name').disabled=!selected;
  q('binding-name').textContent=selected?selected.scope+' · '+selected.key:'';
  variables.querySelector('[aria-current=true]')?.removeAttribute('aria-current');
  q('variable-detail').textContent='';
  for(const stale of contextVariables.children){
    for(const [schema,group] of variableGroups)if(group===stale)variableGroups.delete(schema);
  }
  const scopes=variableScopes(item);
  contextVariables.replaceChildren(...scopes.filter(scope=>scope.scope==='group'||scope.scope==='item')
    .map(({schema,scope,label})=>variableGroup(schema,scope,label)));
  if(selected){
    const scope=scopes.find(scope=>scope.scope===selected.scope);
    const group=scope&&variableGroups.get(scope.schema);
    const field=group&&[...group.querySelectorAll<HTMLButtonElement>('[data-variable-path]')]
      .find(control=>control.dataset.variablePath===selected.key);
    if(field&&scope){field.setAttribute('aria-current','true');q('variable-detail').textContent=scope.label+' › '+field.textContent;}
  }
}

let lastRowAdjustment:{definition:Definition;key:string;before:number}|undefined;
function structureMillimeters(node:Element,sheet:HTMLElement){
  return node.getBoundingClientRect().height*Number(sheet.dataset.widthPt)/sheet.getBoundingClientRect().width*25.4/72;
}
let stopStructureRuler:(()=>void)|undefined;
function measureSelectedStructure(item:Outline){
  stopStructureRuler?.();stopStructureRuler=undefined;
  const tools=q('row-measure-tools');
  if(tools.matches(':popover-open'))tools.hidePopover();
  tools.hidden=true;
  tableActions.hidden=true;
  for(const arrow of rowArrows)arrow.hidden=true;
  if(paperOnly||draft.readOnly||!['table','table-row'].includes(item.type))return;
  const wrapper=paperNodes.get(item)?.closest<HTMLElement>('.definition-table');
  const table=wrapper?.querySelector<HTMLTableElement>(':scope > table');
  const sheet=wrapper?.closest<HTMLElement>('.definition-sheet');
  if(!table||!sheet||!wrapper)return;
  const selected=item.type==='table'?table:Array.from(table.rows).find(row=>row.dataset.rowRef===refKey(item.ref));
  if(!selected)return;
  const tableItem=item.type==='table'?item:item.parent;
  const windowed=tableItem&&windowGrid(draft.definition,tableItem.ref);
  const independent=paperAuthoring&&tableItem&&(windowed??plainBodyTable(draft.definition,tableItem.ref));
  let widths:HTMLElement|undefined;
  function mountWidths(){
    if(widths||!independent||item.type!=='table')return;
    const plan=paperTableMetrics(draft.definition,item.ref);
    if(!plan)return;
    widths=widthMenu(item.ref,plan,tablePositionEnabled,change=>{
      if(selection===item&&canUsePaperCommands())tryStage(change);
    });
    q('row-measure-result').after(widths);
    return plan;
  }
  const openWidths=(event:Event)=>{if((event as ToggleEvent).newState==='open')mountWidths();};
  // The standalone restore button only needs the total. Compute content
  // minima for the other columns when the user actually opens the menu.
  if(windowed)tools.addEventListener('beforetoggle',openWidths);
  const metrics=windowed&&item.type==='table'
    ?{total:tableGeometry(windowed.table).total,available:newTableWidth(draft.definition,item.ref)}
    :mountWidths();
  const restore=metrics&&metrics.total<metrics.available-1e-7&&element('button','↔ 100%');
  if(restore){
    restore.type='button';
    restore.className='table-restore-width';
    restore.title='ขยายตารางเต็มพื้นที่เนื้อหา';
    restore.setAttribute('aria-label',restore.title);
    restore.onclick=()=>{
      if(selection===item&&canUsePaperCommands())tryStage({kind:'paper-table',at:item.ref,action:'resize',percent:100});
    };
    tableActions.after(restore);
  }
  const order=item.type==='table-row'&&paperAuthoring&&canUsePaperCommands()&&item.parent&&independent
    ?currentRowOrder(item)??structureOrder(draft.definition,item.ref,ownerHint(item)):undefined;
  for(const [id,delta,reason] of [['paper-row-up',-1,order?.up],['paper-row-down',1,order?.down]] as const){
    const move=q<HTMLButtonElement>(id);
    move.hidden=!order||order.ids.length<2;
    move.disabled=!!reason;
    move.title=reason??'';
    move.onclick=()=>{
      if(selection!==item||!canUsePaperCommands()||!order||reason)return;
      tryStage({kind:'reorder',at:item.ref,delta});
      const control=selection&&paperNodes.get(selection);
      if(control)scrollWithin(paperViewport,paperFrame(control));
    };
  }
  const ruler=element('div');ruler.className='structure-ruler';
  const label=element('span');
  if(!paperAuthoring)ruler.append(label);
  wrapper.append(ruler);
  selected.classList.add('ruler-target');
  const rowSelected=item.type==='table-row';
  function configure(){
    const owner=rowSelected?item.parent:item;
    const append=q<HTMLButtonElement>('row-append');
    append.hidden=!owner||(!windowed&&!canAddPlainRows(draft.definition,owner.ref));
    append.onclick=()=>{if(owner&&canUsePaperCommands())tryStage(independent
      ?{kind:'paper-table',at:owner.ref,action:'append-row'}:{kind:'node',at:owner.ref,type:'table-row'});};
    const adjust=q<HTMLButtonElement>('row-measure-edit');
    adjust.hidden=!rowSelected||!item.node?.cellIds?.length;
    append.disabled=adjust.disabled=isSaving||hasConflict;
    tools.hidden=false;
    tableActions.hidden=!paperAuthoring;
    tableActions.textContent=rowSelected?'จัดแถว ▾':'จัดตาราง ▾';
    const column=q<HTMLButtonElement>('table-append-column');
    column.hidden=!owner||(!windowed&&!canAppendColumn(draft.definition,owner.ref))||
      (paperAuthoring&&!owner.ref.band&&!owner.ref.formatId&&!independent);
    column.disabled=isSaving||hasConflict;
    column.onclick=()=>{if(owner&&canUsePaperCommands())tryStage(independent
      ?{kind:'paper-table',at:owner.ref,action:'append-column'}:{kind:'table-column',at:owner.ref});};
    const repeat=q<HTMLButtonElement>('set-row-repeat');
    const host=item.format??item.sectionRef.current.source;
    const rule=host.repeats?.find(r=>r.rowTemplateId===item.id);
    repeat.hidden=!!item.ref.band||!rowSelected||!!rule||!owner||Number((selected as HTMLTableRowElement).dataset.authoredRow)<=Number(owner.node?.props?.headerRowCount??0)||!!host.rowGroups?.some(g=>g.rowTemplateIds.includes(item.id));
    repeat.onclick=()=>askRowRepeat(item);
    return rule;
  }
  // Bind commands synchronously. For a windowed table the initial observer
  // notification already measures the new columns before the first paint.
  const windowRule=windowed?configure():undefined;
  function update(){
    const bounds=selected!.getBoundingClientRect(),base=wrapper!.getBoundingClientRect(),page=sheet!.getBoundingClientRect();
    if(!page.width)return;
    const mm=structureMillimeters(selected!,sheet!);
    ruler.style.top=(bounds.top-base.top-wrapper!.clientTop)+'px';
    ruler.style.left=(bounds.left-base.left-wrapper!.clientLeft-5)+'px';
    ruler.style.height=bounds.height+'px';
    const rule=windowed?windowRule:configure();
    label.textContent=(item.type==='table'?'ตาราง':'แถว '+(selected as HTMLTableRowElement).dataset.authoredRow)+' · '+mm.toFixed(1)+' มม.';
    tableActions.title=label.textContent;
    const prior=lastRowAdjustment;
    const comparison=prior?.definition===draft.definition&&prior.key===refKey(item.ref);
    q('row-measure-result').textContent=(rowSelected?'แถว '+(selected as HTMLTableRowElement).dataset.authoredRow:'ตาราง')+
      (comparison?' · ก่อนปรับ '+prior.before.toFixed(1)+' มม. → หลังปรับ ':' · สูง ')+mm.toFixed(1)+' มม.'+(rule?' · วนตาม '+rule.source?.key+'[]':'');
  }
  const observer=new ResizeObserver(update);
  for(const node of [sheet,wrapper,table,...(table.hasAttribute('data-windowed')?[selected]:table.rows)])observer.observe(node);
  if(!windowed)update();
  stopStructureRuler=()=>{
    tools.removeEventListener('beforetoggle',openWidths);
    observer.disconnect();selected.classList.remove('ruler-target');ruler.remove();
    if(widths)widths.remove();
    if(restore)restore.remove();
  };
}
function select(item: Outline, measure: boolean, spacing?:'before'|'after') {
  if(literalEdit&&literalEdit.item!==item){
    const target=refKey(item.ref);
    if(!finishPaperLiteral(true))return;
    item=outlines.get(target)??item;
  }
  closePaperContext();
  if(!formatWorkspace&&item.ref.formatId&&!paperOnly&&!draft.readOnly){
    let owner:Outline|undefined=item;
    while(owner&&owner.type!=='format')owner=owner.parent;
    if(owner?.parent?.type==='area'){
      switchFormatWorkspace(owner);
      if(owner!==item)select(item,measure,spacing);
      return;
    }
  }
  const started=performance.now();
  if(paper.classList.contains('has-column-highlight')){
    for(const cell of paper.querySelectorAll('.column-highlight'))cell.classList.remove('column-highlight');
    paper.classList.remove('has-column-highlight');
  }
  if(selection) {
    treeNodes.get(treeItem(selection))?.removeAttribute('aria-current');
    if(selection.ref.band){
      const key=CSS.escape(refKey(selection.ref));
      for(const control of paper.querySelectorAll('[data-paper-ref="'+key+'"]'))control.removeAttribute('aria-current');
    }else paperNodes.get(selection)?.removeAttribute('aria-current');
  }
  if(inlineTarget&&inlineTarget!==item)closeInlineEditor();
  if(liveRef&&refKey(item.parent?.type==='text-block'?item.parent.ref:item.ref)!==refKey(liveRef))closePaperParagraph();
  selection=item;
  updateModeButton();
  updateAddOwner();
  if(treeActive()){
    const currentControl=treeNodes.get(treeItem(item));
    if(!currentControl||currentControl.closest("[hidden]")){
      reveal(treeItem(item));
      const scroll=tree.scrollTop;
      treeNodes.clear();rootRows.clear();drawTree(item);tree.scrollTop=scroll;
    }
  }
  let root=item;
  const path=[root.label];
  while(root.parent){root=root.parent;path.unshift(root.label);}
  const preferred=item.format;
  if(preferred){
    let area=item.parent;while(area&&area.type!=='area')area=area.parent;
    if(area&&item.ref.formatId)activeFormats.set(refKey(area.ref),item.ref.formatId);
  }
  const currentSheet=sectionSheets.get(root);
  paperWindows?.ensure(item,measure);
  paperWindows?.schedule();
  const control=paperNodes.get(item);
  if(preferred&&(!currentSheet?.contains(control??null)||control?.classList.contains('definition-format-choice'))){
    for(const [candidate] of paperNodes)if(candidate.sectionRef.current===root.sectionRef.current)paperNodes.delete(candidate);
    const nextSheet=drawSectionPaper(root,preferred);
    currentSheet?.replaceWith(nextSheet);sectionSheets.set(root,nextSheet);measuredPaper.refreshLabels();
    if(!measure){const target=paperNodes.get(item);if(target)scrollWithin(paper.parentElement!,target);}
  }
  const treeTarget=treeNodes.get(treeItem(item));
  treeTarget?.setAttribute('aria-current','true');
  if(!measure&&treeTarget)scrollTreeTarget(treeTarget);
  if(item.ref.band){
    const key=CSS.escape(refKey(item.ref));
    for(const control of paper.querySelectorAll('[data-paper-ref="'+key+'"]'))control.setAttribute('aria-current','true');
  }else paperNodes.get(item)?.setAttribute('aria-current','true');
  q('selection').textContent=item.label;
  q('selection-detail').textContent=item.detail??(item.inline?.type==='text'?'แก้ข้อความนี้ได้บนกระดาษ':kinds[item.type]??item.type);
  const target=paperNodes.get(item);
  q<HTMLButtonElement>('zoom-selection').disabled=!target||item.type==='section';
  if(measure&&target&&paper.contains(target)){
    const viewport=paper.parentElement!;
    const row=item.type==='table-row'?target.closest<HTMLElement>('table[data-windowed] tr[data-authored-row]'):null;
    scrollWithin(viewport,row&&row.offsetHeight<=viewport.clientHeight?row:target);
  }
  q('path').textContent=path.join(' › ');
  form.hidden=item.type!=='section'||!!draft.readOnly;
  if(item.type==='section'&&!hasConflict) input.value=item.label;
  if(!hasConflict)status.textContent='';
  drawVariables(item);
  fitPaper();
  showLayoutFacts(item,spacing);
  measureSelectedStructure(item);
  showActions(item);
  refreshPaperContextToggle();
  updatePaperTools(item);
  refreshStylePanel();
  if(measure)afterPaint('flowdoc:tree-selection',started,{type:item.type});
}
function reveal(item:Outline){
  for(let parent=item.parent;parent;parent=parent.parent)expanded.set(refKey(parent.ref),true);
}
const isDirty=()=>paged?!!paged.edits.size||pendingLiteralText()!==undefined:
  Boolean(!openingRows&&!openingFailed&&draft&&draft.definition!==savedDefinition);
function confirmNavigation(event:BeforeUnloadEvent){event.preventDefault();event.returnValue='';}
type CatalogEntry={templateId:string;relatedDrafts?:{id:string;source:number}[];issuerVersion?:number|null;libraryVersions?:{pinned:number|null;versions:number[]}};
let draftContext:{parent:string;source?:number;active?:number}|undefined;
const compareSaved=q<HTMLButtonElement>('compare-saved');
compareSaved.onclick=()=>{
  if(!draftContext||!templateId||isDirty()||pendingSave||isSaving||hasConflict)return;
  const query=new URLSearchParams({phase1:'1',compareDraft:templateId});
  location.assign('/library.html?'+query+'#'+draftContext.parent);
};
async function readDraftContext(){
  if(embedded||!templateId||paperOnly||sharedPreview||company)return;
  try{
    const response=await fetch('/api/editor-phase1/catalog');
    if(!response.ok)return;
    const entries=(await response.json()).items as CatalogEntry[];
    const parent=entries.find(row=>row.relatedDrafts?.some(copy=>copy.id===templateId))??entries.find(row=>row.templateId===templateId);
    if(!parent)return;
    const source=parent.relatedDrafts?.find(copy=>copy.id===templateId)?.source;
    draftContext={parent:parent.templateId,source,active:parent.issuerVersion??parent.libraryVersions?.pinned??parent.libraryVersions?.versions[0]};
    if(draft)updateDraftHeader();
  }catch{/* The draft remains available if the library is offline. */}
}
let latestReviewSubmission: ReviewSubmission | undefined;
let reviewStatusRequest: AbortController | undefined;
let reviewStatusLoaded=false, sendingReviewSubmission=false;
let reviewStatusError='';

function updateReviewSubmissionControls(dirty=isDirty()||!!pendingSave){
  if(!embedded)return;
  submitReviewDraft.hidden=!embedded.canSubmitReview;
  if(!embedded.canSubmitReview&&!embedded.canReadStatus){
    retryReviewStatus.hidden=true;
    reviewSubmissionNotice.textContent='';
    return;
  }
  const latest=latestReviewSubmission;
  const currentAlreadySent=latest?.draftRevision===draft.revision&&
    (latest.status!=='superseded'&&latest.status!=='needs_resubmission');
  submitReviewDraft.disabled=!embedded.canSubmitReview||dirty||isSaving||hasConflict||accessLost||!draft.revision||
    currentAlreadySent||sendingReviewSubmission||!reviewStatusLoaded;
  submitReviewDraft.textContent=sendingReviewSubmission?'กำลังส่งให้ตรวจ…':'ส่งให้ตรวจ';
  retryReviewStatus.hidden=reviewStatusLoaded||!reviewStatusError||accessLost;
  reviewSubmissionNotice.textContent=reviewStatusError||
    (latest?'ฉบับร่าง '+latest.draftRevision+' · '+reviewSubmissionStatus(latest.status):
      reviewStatusLoaded?'':'กำลังตรวจสถานะร่างที่ส่ง…');
}

async function loadReviewSubmission(){
  if(!embedded||!draft||accessLost)return;
  if(!embedded.canReadStatus){
    reviewStatusLoaded=true;
    updateReviewSubmissionControls();
    return;
  }
  reviewStatusRequest?.abort();
  const request=new AbortController();
  reviewStatusRequest=request;
  reviewStatusError='';
  updateReviewSubmissionControls();
  try{
    const response=await fetchEditorEmbed(endpoint+'/review-submissions',{
      signal:AbortSignal.any([request.signal,AbortSignal.timeout(15000)])
    });
    if(request.signal.aborted||readLost||handleEmbedAccess(response))return;
    if(!response.ok)throw Error('Review status unavailable');
    const result=await response.json() as {items:ReviewSubmission[]};
    if(request.signal.aborted)return;
    latestReviewSubmission=result.items
      .filter(item=>item.draftId===embedded.draftId)
      .sort((left,right)=>right.draftRevision-left.draftRevision||right.submittedAt.localeCompare(left.submittedAt))[0];
    reviewStatusLoaded=true;
  }catch{
    if(!request.signal.aborted){
      reviewStatusLoaded=false;
      reviewStatusError='โหลดสถานะร่างที่ส่งไม่สำเร็จ';
    }
  }finally{
    if(reviewStatusRequest===request)updateReviewSubmissionControls();
  }
}

submitReviewDraft.onclick=async()=>{
  if(!embedded?.canSubmitReview||submitReviewDraft.disabled)return;
  if(literalEdit&&!finishPaperLiteral(true))return;
  if(isDirty()||pendingSave)return;
  const draftRevision=draft.revision;
  sendingReviewSubmission=true;
  reviewStatusError='';
  updateReviewSubmissionControls();
  try{
    const response=await fetchEditorEmbed(endpoint+'/review-submissions',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({draftRevision}),signal:AbortSignal.timeout(15000)
    });
    if(readLost||handleEmbedAccess(response))return;
    if(!response.ok)throw Error('Review submission failed');
    const result=await response.json() as Omit<ReviewSubmission,'sourceVersion'|'submittedBy'>;
    if(readLost)return;
    if(result.draftId!==embedded.draftId||result.draftRevision!==draftRevision||
       !['pending_review','reviewed','approved','published'].includes(result.status)||!result.submissionId)throw Error('Review submission unavailable');
    notifyEditorParent('submitted',draftRevision);
    latestReviewSubmission={...result,sourceVersion:embedded.sourceVersion,submittedBy:''};
    void loadReviewSubmission();
  }catch{reviewStatusError='ยังยืนยันการส่งไม่ได้ กดส่งให้ตรวจอีกครั้ง';}
  finally{sendingReviewSubmission=false;if(!readLost)updateReviewSubmissionControls();}
};
retryReviewStatus.onclick=()=>void loadReviewSubmission();
if(embedded?.canReadStatus)window.addEventListener('focus',()=>{if(!sendingReviewSubmission)void loadReviewSubmission();});

// Limited sessions use the read-only canvas and a single scoped paragraph command.
const modeButton=document.createElement('button');
modeButton.id='edit-embedded-paragraph';
modeButton.type='button';
modeButton.hidden=true;
if(embedded)saveDraft.before(modeButton);
const limitedEdit=()=>embedded?.canSave&&(embedded.editorMode==='content'||embedded.editorMode==='design');
function modeParagraph(){
  const item=selection?.type==='text-block'?selection:selection?.parent;
  if(item?.type!=='text-block'||item.ref.band||item.ref.formatId||!item.ref.nodeId)return;
  const section=draft.definition.sections.find(s=>s.id===item.ref.sectionId);
  const node=section?.source.fragment?.nodes[item.ref.nodeId];
  if(node?.type!=='text-block'||!section)return;
  if(embedded?.editorMode==='content'&&!node.children?.some(c=>c.type==='text'&&typeof c.text==='string'))return;
  return {item,node,section};
}
function updateModeButton(){
  modeButton.hidden=!limitedEdit()||showingPreview||accessLost;
  if(modeButton.hidden)return;
  const target=modeParagraph();
  modeButton.disabled=!target||isSaving||hasConflict||!!pendingSave;
  modeButton.textContent=!target?'เลือกย่อหน้าในเนื้อหา':embedded?.editorMode==='design'?'จัดรูปแบบย่อหน้า':'แก้ข้อความ';
}
modeButton.onclick=()=>{
  const target=modeParagraph();
  if(!target||!limitedEdit()||modeButton.disabled)return;
  const {node,item,section}=target;
  const content=embedded?.editorMode==='content';
  const fields:FormField[]=[];
  if(content){
    node.children?.forEach((part,index)=>{
      if(part.type==='text'&&typeof part.text==='string')fields.push({key:'text'+index,label:'ข้อความ '+(fields.length+1),multiline:true,value:part.text});
    });
  }else{
    fields.push({key:'align',label:'จัดแนว',value:node.props?.textAlign??'keep',options:[['keep','ตามเดิม'],['left','ชิดซ้าย'],['center','กึ่งกลาง'],['right','ชิดขวา']]});
    const styles:[string,string][]=Object.keys(draft.definition.styles).map(id=>[id,id]);
    fields.push({key:'style',label:'สไตล์ย่อหน้า',value:node.props?.textStyleId??'',options:[['','ตามเดิม'],...styles]});
  }
  let controls:FormControls;
  ask(modeButton.textContent!,fields,values=>{
    if(!limitedEdit()||isSaving||accessLost||hasConflict||modeParagraph()?.node!==node)throw Error('สิทธิ์หรือย่อหน้าเปลี่ยนแล้ว กรุณาเปิดใหม่');
    const next=structuredClone(node);
    if(content){
      next.children?.forEach((part,i)=>{
        const input=controls.get('text'+i);
        if(input&&input.value!==part.text)part.text=input.value;
      });
    }else{
      if(values.align!=='keep')(next.props??={}).textAlign=values.align;
      if(values.style)(next.props??={}).textStyleId=values.style;
    }
    if(JSON.stringify(next)===JSON.stringify(node))return;
    const fragment=section.source.fragment!;
    const source={...section.source,fragment:{...fragment,nodes:{...fragment.nodes,[node.id]:next}}};
    const sections=draft.definition.sections.map(s=>s===section?{...s,source}:s);
    showDraft({...draft,definition:{...draft.definition,sections}},item.ref);
    status.textContent='แก้แล้ว · กดบันทึกร่างเพื่อเก็บการเปลี่ยนแปลง';
  },content?'ตัวแปรและรูปแบบจะคงเดิม':'เปลี่ยนเฉพาะย่อหน้านี้ สไตล์ส่วนกลางจะคงเดิม',inputs=>{controls=inputs;});
};
function updateDraftHeader(){
  updateModeButton();
  if(!draft||paperOnly||sharedPreview)return;
  const dirty=isDirty()||!!pendingSave;
  const compact=compactPreviewOnly();
  q('structure-pending').hidden=compact||directPreview||!!draft.readOnly||(showingPreview&&!dirty);
  const sourceVersion=embedded?.sourceVersion??draft.sourceVersion??draftContext?.source;
  const origin=sourceVersion?'ร่างจากรุ่น '+sourceVersion:'ฉบับร่างปัจจุบัน';
  const state=accessLost?'ไม่มีสิทธิ์บันทึก':hasConflict?'มีฉบับใหม่กว่า':isSaving?'กำลังบันทึก':pendingSave?'รอยืนยันผลบันทึก':isDirty()?'มีการแก้ไขที่ยังไม่บันทึก':draft.revision?'บันทึกครั้งที่ '+draft.revision:'ยังไม่บันทึก';
  q('revision').textContent=[origin,embedded||submissionId?'ฉบับร่าง '+draft.revision:'',
    !(embedded||submissionId)||dirty||accessLost||hasConflict||isSaving?state:'',
    draftContext?.active?'ระบบรับงานใช้รุ่น '+draftContext.active:''].filter(Boolean).join(' · ');
  // The row range belongs to Build. Removing its full-read button at
  // confirmation would move the user's live Preview field under the pointer.
  editorBadge.hidden=!draft.readOnly||!!paged&&showingPreview;
  editorBadge.textContent=openingRows?'กำลังโหลดตาราง · '+openingRows.rows+' จาก '+openingRows.total+' แถว':draft.readOnly?(embedded?.canSubmitReview?'ดูและส่งตรวจ':'อ่านอย่างเดียว'):'';
  completeTable.hidden=!paged||showingPreview&&!sourceOpening;
  completeTable.textContent=showingPreview?'เปิดร่างเต็มเพื่อส่งออก':'เปิดร่างเต็ม';
  completeTable.disabled=!!paged&&(isLoading||isSaving||!!pendingSave);
  if(paged){
    const {start,rows,total}=paged.page;
    editorBadge.textContent='แก้ข้อความ · แถว '+(start+1)+'–'+(start+rows)+' จาก '+total;
  }
  const canReview=Boolean(!embedded&&company&&draft.canReview);
  defineTab.hidden=compact;
  if(limitedEdit())editorBadge.textContent='เลือกย่อหน้าในเนื้อเอกสารเพื่อแก้ไข';
  defineTab.textContent=limitedEdit()?(embedded?.editorMode==='content'?'แก้เนื้อหา':'ออกแบบ'):paged?'แก้ข้อความ':draft.readOnly?'ดูโครง':'แก้โครง';
  const destination=!showingPreview&&!accessLost?pendingTrialReturn?.destination:undefined;
  previewTab.textContent=destination?'กลับไปยัง'+destination:draft.readOnly&&canReview?'ตรวจร่าง':'Preview';
  saveDraft.hidden=compact||directPreview||!!embedded&&!embedded.canSave||!!draft.readOnly&&!paged&&!limitedEdit()||(showingPreview&&!dirty&&!isSaving);
  saveDraft.disabled=!dirty||isSaving||hasConflict||!!draft.readOnly&&!paged&&!limitedEdit()||!!invalidInspector;
  saveDraft.title=invalidInspector?'แก้ค่ารูปแบบที่ไม่ถูกต้องก่อนบันทึกร่าง':'';
  saveDraft.textContent=isSaving?'กำลังบันทึก…':pendingSave?'ลองบันทึกอีกครั้ง':'บันทึกร่าง';
  saveAndReturnPreview.hidden=!destination||!dirty||saveDraft.hidden;
  saveAndReturnPreview.disabled=saveDraft.disabled;
  saveAndReturnPreview.textContent=(savingToPreview?'กำลังบันทึกเพื่อกลับไปยัง':
    pendingSave?'ลองบันทึกและกลับไปยัง':'บันทึกร่างและกลับไปยัง')+(destination??' Preview');
  saveDraft.classList.toggle('primary',!showingPreview&&saveAndReturnPreview.hidden);
  reviewButton.hidden=compact||!canReview||!showingPreview;
  reviewButton.disabled=!canReview||!!draft.reviewBlocked||dirty||isSaving||hasConflict||reviewButton.dataset.locked==='true';
  reviewButton.classList.toggle('primary',showingPreview&&!reviewButton.disabled);
  reviewButton.title=dirty?'บันทึกการแก้ไขก่อนยืนยันตรวจร่าง':'';
  compareSaved.hidden=compact||directPreview||!draftContext?.active||!!draft.readOnly;
  compareSaved.disabled=dirty||isSaving||hasConflict||!draft.revision;
  compareSaved.title=compareSaved.disabled?'บันทึกร่างก่อนทาบ':'เทียบโครงที่บันทึกกับรุ่นที่ระบบรับงานใช้อยู่';
  updateReviewSubmissionControls(dirty);
  workbar.hidden=compact;
}
function updatePreviewAvailability(dirty=isDirty()||!!pendingSave){
  if(embedded)previewTab.hidden=!embedded.canPreview;
  previewTab.disabled=!!embedded&&!embedded.canPreview||personalPreviewUnavailable||previewInputsPending||Boolean(embedded&&!draft?.revision)||((dirty||!templateId)&&!workingPreview())||isSaving||hasConflict||!!invalidInspector;
  if(paged&&dirty)previewTab.disabled=true;
  previewTab.title=personalPreviewUnavailable?'Preview ยังไม่พร้อมใช้งานในพื้นที่ส่วนตัว':
    previewInputsPending?'กำลังเตรียมพื้นหลังและข้อมูลตัวอย่าง':
    invalidInspector?'แก้ค่ารูปแบบที่ไม่ถูกต้องก่อนลองข้อมูล':
    previewTab.disabled?'บันทึกโครงก่อนลองข้อมูล':workingPreview()?'ดูโครงที่แก้ก่อนบันทึก':
    !showingPreview&&pendingTrialReturn?.destination?'กลับตำแหน่งที่เลือกไว้':'ลองค่าตัวแปรบนกระดาษเสมือน';
}
function refreshDraftControls(){
  const dirty=isDirty()||!!pendingSave;
  updateDraftHeader();
  if(dirty)window.addEventListener('beforeunload',confirmNavigation);
  else window.removeEventListener('beforeunload',confirmNavigation);
  q<HTMLButtonElement>('undo-structure').disabled=!dirty||isSaving||hasConflict||!history.length;
  q<HTMLButtonElement>('discard-structure').disabled=!dirty||isSaving||!!pendingSave||hasConflict||!savedDefinition;
  if(embedded){
    q('add-section').hidden=!embedded.canSave||!!draft.readOnly;
    paperContextToggle.hidden=!paperAuthoring||!embedded.canSave||!!draft.readOnly;
  }
  q<HTMLButtonElement>('add-section').disabled=isSaving||hasConflict||!!draft.readOnly;
  updatePreviewAvailability(dirty);
  save.disabled=dirty||isSaving||hasConflict||!templateId||!!draft.readOnly;
  input.readOnly=dirty||isSaving||!!draft.readOnly;
}
function refreshButtons(){
  refreshDraftControls();
  if(cellAdd){
    const unavailable=!!draft.readOnly||accessLost;
    if(unavailable)buildDrawers?.close('add');
    editorAddPanel.hidden=editorAddToggle.hidden=unavailable;
    const disabled=isSaving||hasConflict||unavailable;
    for(const id of ['add-cell-text','add-table-column','add-image','add-table','add-two-columns','add-page-break','add-line'])q<HTMLButtonElement>(id).disabled=disabled;
    updateAddOwner();
    if(disabled)cellAdd.cancel();
    else cellAdd.refreshPoints();
  }
  if(isSaving||hasConflict||draft.readOnly||accessLost){
    frameResize?.close();
    if(frameParentLayer){
      clearColumnEdges?.();clearColumnEdges=undefined;frameParentLayer=undefined;
      backToFrame.hidden=true;layerTools.removeAttribute('data-frame-parent-tools');
    }
  }
  if(liveLine)liveLine.view.setProps({editable:()=>!isSaving&&!hasConflict&&!draft.readOnly});
  if(selection){showActions(selection);refreshStylePanel();}
  refreshPaperContextToggle();
  for(const control of variables.querySelectorAll<HTMLButtonElement>('[data-schema-action]'))control.disabled=isSaving||hasConflict;
}
const measuredPaper=installMeasuredPaper(paper,ref=>{const item=outlines.get(refKey(ref));if(item)select(item,false);});
let typedMeasurementTimer:number|undefined;
function updateMeasuredDraft(data:Draft){
  measuredPaper.update(data.definition,!embedded && !submissionId && data.tableMeasurement && templateId && !paperVersion && !paperOnly ? endpoint+(company?'/measurements':'/measured-paper') : '',data.revision);
}
function showDraft(data: Draft, keep?: Ref) {
  if(readLost)return;
  dismissTablePicker?.();dismissTablePicker=undefined;
  clearTableReplay();
  cellAdd?.cancel();
  clearParagraphCopies();
  clearTimeout(typedMeasurementTimer);
  if(embedded&&(!embedded.canSave||limitedEdit()))data={...data,readOnly:true};
  draft=data;
  title.textContent=data.name;
  q('revision').textContent=data.revision?'Model 20 · Revision '+data.revision:'Model 20 · ฉบับร่างใหม่';
  const steps=q('creation-steps');
  steps.hidden=Boolean(templateId)||!creationMode();
  if(!steps.hidden){
    const blocks=data.definition.sections.flatMap(s=>s.source.fragment?.rootIds.map(id=>nodeAt(s.source.fragment!,id))??[]);
    steps.textContent=!blocks.length?'เลือกส่วนแรกบนกระดาษ หรือเปิดเมนู เพิ่ม':
      blocks.some(node=>node.type==='table')?'คลิกช่องในตารางเพื่อแก้ข้อความ':
      'เลือกชิ้นงานเพื่อจัดตำแหน่ง แล้วบันทึกร่างเพื่อแก้ต่อภายหลัง';
  }
  delete reviewButton.dataset.locked;
  reviewNotice.textContent=!paperOnly&&company&&data.canReview&&data.reviewBlocked?'คุณร่วมแก้ร่างนี้ ต้องให้ผู้ตรวจอีกคนยืนยัน':
    submissionId&&data.submissionStatus?reviewSubmissionStatus(data.submissionStatus):'';
  if(directPreview){
    editor.hidden=true;
    editor.inert=true;
    document.body.dataset.revision=String(data.revision);
    refreshButtons();
    return;
  }
  editor.inert=compactPreviewOnly();
  const prior=new Map(roots.filter(root=>!editedOutlineSections.has(root.sectionRef.current.id)).map(root=>[root.sectionRef.current,root]));
  editedOutlineSections.clear();
  roots=data.definition.sections.map(section=>prior.get(section)??outline(section));
  outlines=new Map();
  const index=(item:Outline)=>{outlines.set(refKey(item.ref),item);item.children.forEach(index);};
  roots.forEach(index);
  for(const key of expanded.keys())if(!outlines.has(key))expanded.delete(key);
  if(formatWorkspace&&!outlines.has(refKey(formatWorkspace))){formatWorkspace=undefined;sectionSheets.clear();}
  const focused=formatWorkspace&&outlines.get(refKey(formatWorkspace));
  const requested=keep&&outlines.get(refKey(keep));
  const selected=focused&&requested?.ref.formatId!==focused.ref.formatId?focused:requested??roots[0];
  for(const [key,id] of activeFormats)if(!data.definition.areaFormats?.[id])activeFormats.delete(key);
  if(selection){
    treeNodes.get(treeItem(selection))?.removeAttribute('aria-current');
    paperNodes.get(selection)?.removeAttribute('aria-current');
  }
  selection=undefined;
  if(treeActive()){
    reveal(treeItem(selected));
    const scroll=tree.scrollTop;
    for(const item of treeNodes.keys())if(outlines.get(refKey(item.ref))!==item)treeNodes.delete(item);
    for(const item of rootRows.keys())if(!roots.includes(item))rootRows.delete(item);
    drawTree(selected);
    tree.scrollTop=scroll;
  }
  const viewport=paper.parentElement!,paperScroll=viewport.scrollTop,paperScrollLeft=viewport.scrollLeft;
  for(const [root] of sectionSheets)if(!roots.includes(root))sectionSheets.delete(root);
  for(const [item] of paperNodes)if(outlines.get(refKey(item.ref))!==item)paperNodes.delete(item);
  {
    if(!editingTransaction)closePaperParagraph();
    const sheets=roots.filter(root=>!focused||root.sectionRef.current===focused.sectionRef.current).map(root=>{
      let sheet=sectionSheets.get(root);
      if(!sheet){sheet=drawSectionPaper(root,root.sectionRef.current===selected.sectionRef.current?selected.format:undefined);sectionSheets.set(root,sheet);}
      return sheet;
    });
    if(editingTransaction&&liveHost&&liveRef){
      const active=outlines.get(refKey(liveRef));
      if(active)paperWindows?.ensure(active);
      const block=active&&paperNodes.get(active)?.closest<HTMLElement>('.definition-text');
      const oldSheets=[...paper.children];
      const hadEditorFocus=liveHost.contains(document.activeElement);
      // Typing replaces a section in place. Keep its old sheet connected until the caret moves across.
      sheets.forEach((sheet,index)=>{
        if(sheet.parentElement!==paper)paper.insertBefore(sheet,oldSheets[index]??null);
      });
      if(active&&block&&liveHost.parentElement!==block){
        for(const child of block.children)if(!child.hasAttribute('data-block-grip'))(child as HTMLElement).hidden=true;
        if('moveBefore' in Element.prototype)(block as HTMLElement & {moveBefore:(n:Node,b:Node|null)=>void}).moveBefore(liveHost,null);
        else{
          block.append(liveHost);
          if(hadEditorFocus)liveLine?.view.focus();
        }
      }
      for(const sheet of oldSheets)if(!sheets.includes(sheet as HTMLElement))sheet.remove();
      viewport.scrollLeft=paperScrollLeft;
      if(active)mapLiveParagraph(active);
    }else paper.replaceChildren(...sheets);
    viewport.scrollTop=paperScroll;
  }
  drawDefinitionVariables();
  select(selected,false);
  refreshButtons();
  editor.hidden=showingPreview||compactPreviewOnly();
  paperWindows?.prune();
  // The loading grid is narrower than the actual editor. Size the paper only
  // after revealing it so the first window isn't built at the loading zoom.
  if(paperWindows&&!editor.hidden){fitPaper();paperWindows.paint();}
  if(!openingRows&&!paged&&!compactPreviewOnly())updateMeasuredDraft(data);
  document.body.dataset.revision=String(data.revision);
}
reviewButton.onclick=async()=>{
  if(reviewButton.hidden||reviewButton.disabled)return;
  const reviewed=draft;
  reviewButton.dataset.locked='true';reviewButton.disabled=true;
  try{
    const response=await fetch(endpoint+'/reviews',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:reviewed.revision})});
    if(draft!==reviewed||!reviewButton.isConnected)return;
    if(submissionId&&response.ok){draft.canReview=false;draft.submissionStatus='reviewed';}
    reviewNotice.textContent=response.ok?'บันทึกการตรวจร่าง '+reviewed.revision+' แล้ว':response.status===403?'สิทธิ์ตรวจร่างถูกถอนแล้ว':response.status===409?(submissionId?'ร่างนี้ตรวจไม่ได้แล้ว กรุณาเปิดรายการล่าสุด':'ร่างเปลี่ยนรุ่นแล้ว กรุณาเปิดใหม่'):'บันทึกการตรวจไม่ได้';
    reviewButton.dataset.locked=String(response.status===403||response.status===409);
  }catch{
    if(draft!==reviewed||!reviewButton.isConnected)return;
    reviewNotice.textContent='ติดต่อ Service ไม่สำเร็จ ลองอีกครั้ง';
    delete reviewButton.dataset.locked;
  }
  updateDraftHeader();
};
const dialog=q<HTMLDialogElement>('structure-dialog'), actionForm=q<HTMLFormElement>('structure-form');
type FormField={key:string;label:string;options?:[string,string][];value?:string;numeric?:boolean;multiline?:boolean};
type FormControls=Map<string,HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>;
function ask(title:string, fields:FormField[], run:(values:Record<string,string>)=>void, note?:string, setup?:(controls:FormControls)=>void){
  const prior=selection?.ref;
  let submitted=false;
  const heading=element('h2',title);heading.id='structure-dialog-title';
  dialog.setAttribute('aria-labelledby',heading.id);actionForm.replaceChildren(heading);
  if(note)actionForm.append(element('p',note));
  const controls:FormControls=new Map();
  for(const field of fields){
    const label=element('label',field.label);
    const control=field.options?element('select'):field.multiline?element('textarea'):element('input');
    control.required=true;control.name=field.key;
    if(control instanceof HTMLInputElement&&field.numeric){control.type='number';control.min='0';control.step='any';}
    if(control instanceof HTMLSelectElement)for(const [value,text] of field.options??[]){
      const option=element('option',text);option.value=value;control.append(option);
    }
    if(field.value!==undefined)control.value=field.value;
    controls.set(field.key,control);label.append(control);actionForm.append(label);
  }
  const error=element('p');error.id='structure-error';error.setAttribute('role','alert');
  const submit=element('button','ยืนยัน');submit.type='submit';submit.className='primary';
  actionForm.append(error,submit,button('ยกเลิก',()=>dialog.close()));
  actionForm.onsubmit=event=>{
    event.preventDefault();
    try{run(Object.fromEntries([...controls].map(([key,el])=>[key,el.value.trim()])));submitted=true;dialog.close();}
    catch(e){error.textContent=e instanceof Error?e.message:'แก้โครงไม่สำเร็จ';}
  };
  if(setup&&prior)dialog.addEventListener('close',()=>{
    const original=outlines.get(refKey(prior));
    if(submitted||!original||selection===original)return;
    select(original,false);
    q('paper-actions').querySelector<HTMLButtonElement>('.paper-quick-action button')?.focus({preventScroll:true});
  },{once:true});
  setup?.(controls);
  dialog.showModal();
}
function stage(change:Change,recordUndo=true){
  if(compactPreviewOnly()||isSaving||hasConflict||draft.readOnly)return;
  if(paperAuthoring&&change.kind==='node'&&change.type==='table'&&!change.tablePreset&&!change.tableSize){
    if(!canUsePaperCommands())return;
    const current=draft.definition;
    dismissTablePicker?.();
    dismissTablePicker=pickTableSize({
      paper,key:refKey(change.at),position:change.position,available:newTableWidth(current,change.at),
      commit:tableSize=>{
        if(current===draft.definition&&canUsePaperCommands())tryStage({...change,tableSize});
      },
    });
    return;
  }
  if(change.kind==='table-divider'&&liveLine?.view.composing)return;
  const resized=change.kind==='table-divider'?resizeWindowPair(draft.definition,change):undefined;
  const row=change.kind==='reorder'&&change.targetId?outlines.get(refKey(change.at)):undefined;
  const moved=row?.type==='table-row'&&row.rowIndex!==undefined&&row.parent?.type==='table'&&
    change.kind==='reorder'&&change.targetId
    ?reorderWindowRow(draft.definition,row.parent.ref,change.at,row.rowIndex,change.targetId,change.delta):undefined;
  const result=moved??resized??applyStructureChange(draft.definition,change);
  const directResize=change.kind==='table-divider'&&change.frameOwner&&!change.header&&refKey(change.cell)===refKey(change.at)
    ||change.kind==='paper-table'&&change.action==='resize';
  const targetId=change.kind==='reorder'?change.targetId:undefined;
  if((directResize||targetId)&&stagePaperChange(result.definition,result.selection,change.kind,recordUndo,targetId,moved))return;
  if(change.kind==='format'&&formatWorkspace){
    formatWorkspace=result.selection;
    sectionSheets.clear();paperNodes.clear();
  }
  stageDefinition(result.definition,result.selection,change.kind,recordUndo);
  if(change.kind==='node'&&change.tableSize){
    if(recordUndo&&history.length)history[history.length-1].insertedTable=result.selection;
    focusTableStart(result.selection);
  }
  if(change.kind==='node'&&change.type==='text-block')focusPaperParagraph(outlines.get(refKey(result.selection)));
  if(change.kind==='table-insert-column')focusPlacedCell();
  if(change.kind==='duplicate-row'&&selection){
    status.textContent='เพิ่มสำเนาใต้แถวเดิมแล้ว · เลือก '+selection.label+' · ย้อนกลับได้';
    const control=paperNodes.get(selection);
    if(control)scrollWithin(paperViewport,paperFrame(control));
    if(!copyRow.hidden)copyRow.focus({preventScroll:true});
  }
}
function focusTableStart(ref:Ref){
  const table=outlines.get(refKey(ref));
  const cell=table?.children.find(child=>child.type==='table-row')?.children.find(child=>child.type==='table-cell');
  const paragraph=cell?.children.find(child=>child.type==='text-block');
  if(!focusPaperParagraph(paragraph))focusPlacedCell();
}
function focusPaperParagraph(paragraph?:Outline){
  if(!paragraph||!paperAuthoring||!canUsePaperCommands()||sampleView||!editableParagraph(paragraph))return false;
  paperWindows?.ensure(paragraph);
  const block=paperNodes.get(paragraph)?.closest<HTMLElement>('.definition-text');
  if(!block?.isConnected||!block.querySelector('.paper-paragraph-display'))return false;
  scrollWithin(paperViewport,block);
  activateParagraph(paragraph,block);
  const view=liveLine?.view;
  if(!view||!block.contains(view.dom))return false;
  view.focus();
  view.dispatch(view.state.tr.setSelection(TextSelection.atEnd(view.state.doc)));
  return true;
}
function focusPlacedCell(){
  const control=selection&&paperNodes.get(selection);
  if(!control){paperViewport.focus({preventScroll:true});return;}
  scrollWithin(paperViewport,control);
  control.focus({preventScroll:true});
}
function rememberStructureEdit(focusPaper=false){
  clearTableReplay();
  history.push({definition:draft.definition,selection:selection!.ref,focusPaper});
  if(history.length>20)history.shift();
}
function stageTypedRuns(ref:Ref,parts:Inline[]){
  if(isSaving||hasConflict||draft.readOnly)return false;
  const paragraph=outlines.get(refKey(ref));
  const section=draft.definition.sections.find(candidate=>candidate.id===ref.sectionId);
  const format=ref.formatId?draft.definition.areaFormats?.[ref.formatId]:undefined;
  const band=ref.band?section?.[ref.band]:undefined;
  const fragment=(format??band??section?.source)?.fragment;
  const node=fragment&&ref.nodeId&&nodeAt(fragment,ref.nodeId);
  if(!paragraph||!section||!fragment||!node||node.type!=='text-block')return false;
  let emptyTransition:HTMLElement|null=null;
  if(paragraph.children.length!==parts.length){
    const singleLiteral=parts.length===0&&paragraph.children.length===1&&paragraph.children[0].type==='text'||
      paragraph.children.length===0&&parts.length===1&&parts[0].type==='text';
    if(!singleLiteral||selection!==paragraph||format||band||node.props?.heightMode==='fixed')return false;
    emptyTransition=liveHost?.parentElement?.querySelector('.paper-paragraph-display p')??null;
    if(!emptyTransition)return false;
  }
  const changed:number[]=[];
  if(!emptyTransition)for(const [i,part] of parts.entries()){
    const item=paragraph.children[i],old=item.inline;
    if(!old||part.type!==old.type||part.id!==old.id)return false;
    // Only literal text can take this route. New runs, bindings and formatting use the full projection.
    if(JSON.stringify({...old,text:undefined})!==JSON.stringify({...part,text:undefined}))return false;
    if(old.text===part.text)continue;
    if(part.type!=='text')return false;
    changed.push(i);
  }
  if(!changed.length&&!emptyTransition)return false;
  const wasDirty=isDirty(),first=!editedOutlineSections.size;
  rememberStructureEdit();
  // Old definitions are undo and save snapshots. Copy the path to this node only.
  const nextNode={...node,children:parts};
  const previous=draft.definition;
  const cell=paragraph.parent,row=cell?.parent,table=row?.parent;
  const windowed=cell?.type==='table-cell'&&row?.type==='table-row'&&row.rowIndex!==undefined&&
    table?.type==='table'&&!!windowGrid(previous,table.ref);
  const nextFragment=windowed?replaceWindowNode(fragment,nextNode):
    {...fragment,nodes:{...fragment.nodes,[node.id]:nextNode}};
  if(format&&ref.formatId){
    const areaFormats={...draft.definition.areaFormats,[ref.formatId]:{...format,fragment:nextFragment}};
    draft={...draft,definition:{...draft.definition,areaFormats}};
  }else{
    const nextSection=band&&ref.band?{...section,[ref.band]:{...band,fragment:nextFragment}}:
      {...section,source:{...section.source,fragment:nextFragment}};
    paragraph.sectionRef.current=nextSection;
    draft={...draft,definition:{...draft.definition,sections:draft.definition.sections.map(s=>s===section?nextSection:s)}};
  }
  if(windowed){
    editedWindowCell(previous,draft.definition,table.ref,row.rowIndex!,cell.id,node.id);
    if(!emptyTransition||(!node.children?.[0]?.textStyleId&&!parts[0]?.textStyleId))
      refreshStylePanel.preserveUsage(previous,draft.definition);
  }
  if(first||preview||trialBase||pendingPreview||authoritativePreview)cancelPreview();
  if(emptyTransition){
    // Literal children are represented by their paragraph in the tree. Its paper copy
    // just needs the same single span or empty-line break as drawSectionPaper.
    const old=paragraph.children[0];
    if(old){outlines.delete(refKey(old.ref));paperNodes.delete(old);liveTextControls.delete(old);}
    paragraph.children=[];
    const part=parts[0];
    if(part){
      const id='inline:'+part.id;
      const item:Outline={id,ref:{...paragraph.ref,part:id},type:part.type,label:inlineText(part),inline:part,sectionRef:paragraph.sectionRef,parent:paragraph,children:[]};
      paragraph.children.push(item);
      const control=displayParagraphPart(part);
      control.dataset.paperRef=refKey(item.ref);
      if(paperAuthoring)connectPaperLiteral(item,control);
      outlines.set(refKey(item.ref),item);paperNodes.set(item,control);
      emptyTransition.replaceChildren(control);
    }else emptyTransition.replaceChildren(element('br'));
  }
  const label=parts.map(inlineText).join('');
  // A format may appear in several sections. A band can appear on every authored page.
  liveParagraphCopies??=format?[...outlines.values()].filter(p=>p.type==='text-block'&&p.ref.formatId===ref.formatId&&p.ref.nodeId===node.id):[paragraph];
  for(const copy of liveParagraphCopies){
    editedOutlineSections.add(copy.ref.sectionId);
    copy.node=nextNode;copy.label=label.trim()?label:label?'เว้นวรรค':kinds['text-block'];
    for(const index of changed){
      const item=copy.children[index],part=parts[index];
      item.inline=part;item.label=inlineText(part);
      let controls=liveTextControls.get(item);
      if(!controls){
        const mapped=paperNodes.get(item);
        controls=band||format?[...paper.querySelectorAll<HTMLElement>('[data-paper-ref="'+CSS.escape(refKey(item.ref))+'"]')]:mapped?[mapped]:[];
        liveTextControls.set(item,controls);
      }
      for(const control of controls){
        updatePlainText(control,part.text??'');
        if(control.dataset.authorInline==='text')typedAriaLabels.set(control,'แก้ข้อความ '+part.text);
      }
      updateTextCaption(item);
    }
    for(let item:Outline|undefined=copy;item;item=item.parent)updateTextCaption(item);
  }
  if(selection&&(selection===paragraph||selection.parent===paragraph)){
    editedCaption=selection;
    updatePlainText(q('selection'),selection.label);
    updatePlainText(q('path'),outlinePath(selection));
  }
  clearTimeout(typedLabelTimer);
  typedLabelTimer=window.setTimeout(flushTypedLabels,180);
  if(draft.tableMeasurement){
    clearTimeout(typedMeasurementTimer);
    typedMeasurementTimer=window.setTimeout(()=>updateMeasuredDraft(draft),150);
  }
  if(first||!wasDirty){
    refreshDraftControls();
    status.textContent=workingPreview()?'แก้บนกระดาษแล้ว · เปิด Preview ได้ก่อนบันทึก':'แก้บนกระดาษแล้ว · กดบันทึกร่างก่อนเปิด Preview';
  }
  return true;
}
function updateTextCaption(item:Outline){
  const button=treeNodes.get(item),caption=button?.children[1];
  if(!button||!caption)return;
  const label=treeCaption(item);
  updatePlainText(caption,label);
  const kind=button.getAttribute('aria-description')??item.type;
  typedTitles.set(button,label!==item.label&&!item.inline?label:item.label===kind?kind:item.label+' · '+kind);
}
// Replacing children while typing invalidates styles for the entire expanded tree.
function updatePlainText(el:Element,text:string){
  const child=el.firstChild;
  if(child instanceof Text&&!child.nextSibling){
    if(child.data!==text)child.data=text;
  }else if(el.textContent!==text)el.textContent=text;
}
// Reuse existing rows for a simple body reorder. Row-specific content follows
// its ID while position labels in both the paper and the tree follow the slot.
function rowProjection(table:HTMLTableElement,item:Outline,row:Outline,node:DocNode){
  // Rebuild indexed windows after reordering instead of moving a single LI.
  if(treeWindows&&treeActive()&&item.children.length>=rowThreshold)return;
  const rows=item.children,from=rows.indexOf(row),to=node.rowIds!.indexOf(row.id);
  // Edge-specific borders depend on position. Let the full renderer repaint those.
  if(node.props?.borders||node.props?.borderStyle||rows.length!==table.rows.length||
    from<0||to<0||from===to||rows.some((r,i)=>r.type!=='table-row'||table.rows[i].dataset.rowRef!==refKey(r.ref)))return;
  const source=table.rows[from],target=table.rows[to];
  const branch=treeNodes.get(row)?.closest('li'),destination=treeNodes.get(rows[to])?.closest('li');
  if(!!branch!==!!destination)return;
  return ()=>{
    if(from<to){target.after(source);if(branch)destination!.after(branch);}
    else{target.before(source);if(branch)destination!.before(branch);}
    rows.splice(from,1);rows.splice(to,0,row);
    for(let i=Math.min(from,to);i<=Math.max(from,to);i++){
      const r=rows[i],tr=table.rows[i],handle=paperNodes.get(r)!,button=treeNodes.get(r);
      r.label='แถว '+(i+1);
      if(paperWindows)r.rowIndex=i;
      tr.dataset.authoredRow=String(i+1);
      handle.setAttribute('aria-label','เลือก'+r.label);
      updatePlainText(handle,r.label);
      if(button){
        updatePlainText(button.children[1],r.label);
        button.title=r.label+' · แถว';
        button.previousElementSibling?.setAttribute('aria-label','ขยายหรือยุบ '+r.label);
      }
    }
  };
}
type RowMove=ReturnType<typeof reorderWindowRow>;
function tableProjection(section:Section,selected:Outline,action:string,moved?:RowMove){
  const item=action==='reorder'?selected.parent:selected;
  if(item?.type!=='table'||item.parent?.type!=='section')return;
  const node=section.source.fragment&&nodeAt(section.source.fragment,item.id);
  const block=paperNodes.get(item)?.closest<HTMLElement>('.definition-table');
  const table=block?.querySelector<HTMLTableElement>(':scope > table');
  const columns=table?.querySelector<HTMLTableColElement>(':scope > colgroup');
  // Only plain, independent tables have this layer. Rebind its drag handlers
  // to the new widths so the next gesture starts at the displayed divider.
  const edges=block?.querySelector<HTMLElement>(':scope > .paper-table-edges');
  if(node?.type!=='table'||!block||!table?.isConnected||!columns||!edges||
    columns.children.length!==node.columns?.length)return;
  if(table.hasAttribute('data-windowed')){
    if(moved){
      const {from,to}=moved,range=rowWindows.get(table);
      if(!range||treeActive()||item.children[from]!==selected||node.rowIds?.[to]!==selected.id||
        item.children.length!==node.rowIds.length)return;
      // Custom outer edges require repainting when a different row touches one.
      if(node.props?.borders&&(Math.min(from,to)===0||Math.max(from,to)===node.rowIds.length-1))return;
      return ()=>{
        item.node=node;
        range.move(from,to,(row,index,tr)=>{
          row.rowIndex=index;
          row.label='แถว '+(index+1);
          const handle=tr&&paperNodes.get(row);
          if(handle){
            handle.setAttribute('aria-label','เลือก'+row.label);
            updatePlainText(handle,row.label);
          }
        });
      };
    }
    if(action!=='table-divider'||node.rowIds!==item.node?.rowIds)return;
  }else if(table.rows.length!==node.rowIds?.length)return;
  const project=action==='reorder'?rowProjection(table,item,selected,node):undefined;
  if(action==='reorder'&&!project)return;
  return ()=>{
    item.node=node;
    if(project)project();
    else{
      const geometry=sizePaperTable(block,table,columns,node,item);
      edges.replaceWith(paperTableControls(block,table,item,geometry));
      if(action==='table-divider')cellAdd?.refreshColumns(table);
    }
  };
}
// Root reorders preserve descendant IDs. Move the mounted block and its
// tree branch together. Rebuild normally for split pages and complex layouts.
function blockProjection(section:Section,selected:Outline,targetId:string){
  const parent=selected.parent,ids=section.source.fragment?.rootIds;
  if(parent?.type!=='section'||!ids)return;
  if(treeWindows&&treeActive()&&parent.children.length>=rowThreshold)return;
  const items=parent.children,from=items.indexOf(selected);
  const to=items.findIndex(i=>i.id===targetId&&!i.ref.band);
  if(from<0||to<0||from===to)return;
  const source=paperNodes.get(selected)?.closest<HTMLElement>('.definition-body > [data-build-node]');
  const body=source?.parentElement;
  if(!body?.isConnected||!source||!source.querySelector(':scope > [data-block-grip]'))return;
  const peers=Array.from(body.children).filter((el):el is HTMLElement=>el instanceof HTMLElement&&!!el.dataset.buildNode);
  const target=peers.find(el=>el.dataset.buildNode===targetId);
  if(!target||peers.length!==ids.length||peers.some(el=>!['text-block','image','table','columns','line'].includes(el.dataset.kind!)))return;
  const order=items.slice();
  order.splice(from,1);order.splice(to,0,selected);
  const roots=order.filter(i=>!i.ref.band);
  if(roots.length!==ids.length||roots.some((i,n)=>i.id!==ids[n]))return;
  const branch=treeNodes.get(selected)?.closest('li'),other=treeNodes.get(items[to])?.closest('li');
  if(!!branch!==!!other)return;
  return ()=>{
    const next=from<to?target.nextSibling:target;
    // Keep the table connected, including all of its cell controls.
    if('moveBefore' in Element.prototype)
      (body as HTMLElement & {moveBefore:(node:Node,before:Node|null)=>void}).moveBefore(source,next);
    else body.insertBefore(source,next);
    if(branch)other!.parentElement!.insertBefore(branch,from<to?other!.nextSibling:other!);
    // The tree's expand handler retains this array, so preserve its identity.
    items.splice(from,1);items.splice(to,0,selected);
    let number=0;
    for(const item of roots)if(item.type==='table'){
      const control=paperNodes.get(item);
      const name='เลือกตาราง '+(++number);
      control?.setAttribute('aria-label',name);
      if(control&&!control.hasAttribute('data-block-grip'))control.title=name;
    }
  };
}

function stagePaperChange(definition:Definition,at:Ref,action:string,recordUndo:boolean,targetId?:string,moved?:RowMove){
  if(!paperAuthoring||!canUsePaperCommands()||readLost||formatWorkspace||frameParentLayer||
    editingTransaction||literalEdit||liveHost&&!(action==='table-divider'&&windowGrid(definition,at))||
    dropCells.size||!at.nodeId||at.band||at.formatId||at.part)return false;
  const selected=outlines.get(refKey(at));
  const section=definition.sections.find(s=>s.id===at.sectionId);
  if(!selected||!section)return false;
  const project=targetId&&selected.parent?.type==='section'
    ?blockProjection(section,selected,targetId):tableProjection(section,selected,action,moved);
  if(!project)return false;

  const started=performance.now();
  if(recordUndo)rememberStructureEdit();
  // Destroying a focused paragraph can read its layout. Do that before
  // projecting new columns so selection does not flush a half-updated table.
  const windowDivider=action==='table-divider'&&windowGrid(definition,at);
  if(windowDivider&&liveRef)closePaperParagraph();
  cancelPreview();
  clearPaperHover();
  clearParagraphCopies();
  clearTimeout(typedMeasurementTimer);
  clearColumnEdges?.();clearColumnEdges=undefined;
  const reordered=action==='reorder'&&targetId&&selected.parent?.type==='section'&&
    transferRootOrder(draft.definition,definition,at);
  moved?.transfer();
  if(windowDivider||reordered||moved)
    refreshStylePanel.preserveUsage(draft.definition,definition);
  draft={...draft,definition};
  editedOutlineSections.add(section.id);
  selected.sectionRef.current=section;
  project();
  select(selected,false);
  refreshDraftControls();
  updateMeasuredDraft(draft);
  finishStructureEdit(action,started);
  return true;
}
function stageDefinition(definition:Definition,keep:Ref,action:string,recordUndo=true){
  if(isSaving||hasConflict||draft.readOnly)return;
  const started=performance.now();
  if(recordUndo)rememberStructureEdit(action==='table-insert-column');
  cancelPreview();
  const counts=updateImportedCounts(definition,countGroups());
  showDraft({...draft,definition:counts.definition},keep);
  finishStructureEdit(action,started);
  if(counts.invalid)status.textContent='ยอดรวมยังไม่พร้อม · ใส่จำนวนเต็มตั้งแต่ 0 ในช่องจำนวนของกลุ่ม';
}
function finishStructureEdit(action:string,started:number){
  status.textContent=workingPreview()?'แก้บนกระดาษแล้ว · เปิด Preview ได้ก่อนบันทึก':'แก้บนกระดาษแล้ว · กดบันทึกร่างก่อนเปิด Preview';
  afterPaint('flowdoc:structure-edit',started,{action});
}
function outlinePath(item:Outline){
  const labels=[item.label];for(let p=item.parent;p;p=p.parent)labels.unshift(p.label);
  return labels.join(' › ');
}
function ownerHint(item?:Outline){
  return paperWindows?item:undefined;
}
function destinations(item:Outline){
  if(item.parent?.type==='column'&&(item.ref.band||bodyLane(item.parent))&&['text-block','image','line'].includes(item.type))
    return (item.parent.parent?.children??[]).filter(column=>column!==item.parent&&!item.node?.props?.anchorId);
  if(item.type==='area')return roots.filter(x=>x.sectionRef.current!==item.sectionRef.current);
  if(item.type==='format')return [...outlines.values()].filter(x=>x.type==='area'&&x!==item.parent);
  if(['text-block','image'].includes(item.type)&&item.parent?.type==='table-cell')
    return (item.parent.parent?.children??[]).filter(x=>x!==item.parent&&canMoveBetweenCells(draft.definition,item.ref,x.ref,ownerHint(item),ownerHint(x)));
  return [];
}
function askFormat(area:Outline){
  ask('เพิ่ม Format ใน '+area.label,[{key:'key',label:'ชื่อในนิยาม'}],v=>stage({kind:'format',at:area.ref,key:v.key}));
}
function askRowRepeat(row:Outline){
  const sources=variableScopes(row).filter(s=>['local','section','global'].includes(s.scope)).flatMap(s=>Object.entries(s.schema.fields).filter(([,f])=>f.type==='array').map(([key])=>[s.scope+':'+key,s.label+' · '+key+'[]'] as [string,string]));
  const number=(row.parent?.node?.rowIds??[]).indexOf(row.id)+1;
  const header:FormField[]=(number===2&&!row.parent?.node?.props?.headerRowCount)?[{key:'header',label:'แถวแรก',options:[['yes','ใช้เป็นหัวตาราง'],['no','คงเป็นแถวเนื้อหา']]}]:[];
  ask('ใช้แถว '+number+' เป็นแถวรายการ',[{key:'source',label:'ชุดข้อมูล',options:[...sources,['new','สร้างชุดรายการใหม่']]},...header],values=>{
    if(values.source!=='new'){
      const [scope,key]=values.source.split(':') as ['local'|'section'|'global',string];
      stage({kind:'repeat-row',at:row.ref,scope,key,header:values.header==='yes'});return;
    }
    const cells=row.children.filter(c=>c.type==='table-cell');
    const inputs:FormField[]=[{key:'key',label:'ชื่อชุดรายการ'}];
    for(const [i] of cells.entries())inputs.push({key:'field'+i,label:'ชื่อตัวแปรคอลัมน์ '+(i+1)},{key:'type'+i,label:'ชนิดข้อมูล',options:[['string','ข้อความ'],['number','ตัวเลข'],['date','วันที่']]});
    queueMicrotask(()=>ask('สร้างชุดข้อมูลของแถว',inputs,v=>stage({kind:'repeat-row',at:row.ref,scope:row.format?'local':'section',key:v.key,header:values.header==='yes',fields:cells.map((_,i)=>({key:v['field'+i],type:v['type'+i] as 'number'|'string'|'date'}))})));
  });
}
function askArea(at:Ref){
  const owner=outlines.get(refKey(at));
  ask(owner?'เพิ่ม Area ใน '+outlinePath(owner):'เพิ่ม Area พร้อม Format แรก',[{key:'key',label:'ชื่อ Area'},{key:'format',label:'ชื่อ Format แรก'}],
    v=>stage({kind:'area',at,key:v.key,format:v.format}),'Area เป็นตำแหน่งบนกระดาษ ส่วน Format กำหนดสิ่งที่จะวางในพื้นที่นี้');
}
function editSum(at:Ref,key:string){
  const section=draft.definition.sections.find(section=>section.id===at.sectionId)!;
  const datasets=Object.entries(section.inputSchema.fields).filter(([,field])=>field.type==='array').map(([key,field])=>{
    const fields=Object.entries(field.items?.fields??{});
    return {key,label:field.label??key,names:fields.filter(([,f])=>f.type==='string'&&!f.computed),
      numbers:fields.filter(([,f])=>f.type==='number'&&!f.formula)};
  }).filter(dataset=>dataset.names.length&&dataset.numbers.length);
  const numbers=sumSources(draft.definition,section);
  const names=datasets.length?sumSources(draft.definition,section,'string'):[];
  const choices=[...numbers.map(option=>({...option,byName:false})),...names.map(option=>({...option,byName:true}))];
  const formula=section.inputSchema.fields[key].formula;
  const selected=choices.findIndex(({source,byName})=>formula&&byName===Boolean(formula.lookup)&&source.areaId===formula.source.areaId&&
    source.formatKey===formula.source.formatKey&&source.arrayField===formula.source.arrayField&&source.valueField===formula.source.valueField);
  ask('สูตรผลรวม · '+key,[
    {key:'source',label:'รวมตัวเลขจาก',value:String(selected),options:[['-1','รับค่าโดยตรง'],
      ...choices.map(({label,byName},i):[string,string]=>[String(i),(byName?'ค้นจากชื่อ · ':'')+label])]},
    {key:'dataset',label:'ชุดข้อมูลอ้างอิง',value:formula?.lookup?.arrayField??datasets[0]?.key,options:datasets.map(d=>[d.key,d.label])},
    {key:'match',label:'ช่องชื่อที่ใช้จับคู่',options:[]},
    {key:'amount',label:'ช่องตัวเลขที่จะรวม',options:[]}
  ],values=>{
    const choice=choices[Number(values.source)];
    const next=structuredClone(draft.definition);
    const field=next.sections.find(s=>s.id===section.id)!.inputSchema.fields[key];
    if(!choice)delete field.formula;
    else{
      field.formula={operation:'sum',source:choice.source};
      if(choice.byName)field.formula.lookup={arrayField:values.dataset,keyField:values.match,valueField:values.amount};
      delete field.default;delete field.required;
    }
    if(JSON.stringify(field.formula)!==JSON.stringify(formula))stageDefinition(next,at,'section-sum');
  },undefined,controls=>{
    const source=controls.get('source')!,dataset=controls.get('dataset')!;
    const updateFields=()=>{
      const active=datasets.find(d=>d.key===dataset.value);
      for(const [name,fields,selectedKey] of [
        ['match',active?.names,formula?.lookup?.keyField],['amount',active?.numbers,formula?.lookup?.valueField]
      ] as const){
        const picker=controls.get(name) as HTMLSelectElement;
        picker.replaceChildren(...(fields??[]).map(([key,field])=>new Option(field.label??key,key)));
        if(active?.key===formula?.lookup?.arrayField&&selectedKey)picker.value=selectedKey;
      }
    };
    const updateMode=()=>{
      const enabled=choices[Number(source.value)]?.byName===true;
      for(const name of ['dataset','match','amount']){
        const picker=controls.get(name)!;picker.disabled=!enabled;picker.closest('label')!.hidden=!enabled;
      }
    };
    source.addEventListener('change',updateMode);dataset.addEventListener('change',updateFields);
    updateFields();updateMode();
  });
}
function askPackageTotal(at:Ref,existing?:string){
  const section=draft.definition.sections.find(s=>s.id===at.sectionId)!;
  const lists=packageSources(section);
  const prior=existing?section.inputSchema.fields[existing]?.computed:undefined;
  if(!lists.length||prior&&!lists.some(l=>l.key===prior.arrayField)){
    status.textContent='กำหนดแถววนซ้ำใน Section ที่มีช่องข้อความสำหรับจำนวนและหน่วยก่อนสร้างสูตร';
    return;
  }
  ask(existing?'แก้สูตรรวมยอด · '+existing:'รวมยอดจากแถววนซ้ำเป็นคำ',[
    ...existing?[]:[{key:'key',label:'ชื่อตัวแปรภาษาอังกฤษ',value:Object.hasOwn(section.inputSchema.fields,'packageSummary')?'':'packageSummary'}],
    {key:'arrayField',label:'รายการที่วนซ้ำ',options:lists.map(l=>[l.key,l.label]),value:prior?.arrayField},
    {key:'quantity',label:'ช่องจำนวน',options:[]},{key:'unit',label:'ช่องหน่วย',options:[]},
    {key:'format',label:'รูปแบบคำอ่านภาษาอังกฤษ',value:prior?.format??'standard',
      options:[['standard','ทั่วไป · ตามหน่วยในรายการ'],['rectangularTank','ถังทรงเหลี่ยม · TK'],['cylindricalTank','ถังทรงกระบอก · ISO TANK']]}
  ],v=>stageDefinition(setPackageTotal(draft.definition,at,v,existing),at,'variable'),
  'ใช้จำนวนเต็มในช่องข้อความและหน่วยเดียวกันทุกแถว จากนั้นแทรกตัวแปรนี้ในตำแหน่งสรุป',controls=>{
    const list=controls.get('arrayField')!;
    const update=()=>{
      const columns=lists.find(l=>l.key===list.value)!.columns;
      for(const key of ['quantity','unit'] as const){
        const select=controls.get(key) as HTMLSelectElement;
        select.replaceChildren(new Option('เลือกช่อง',''),...columns.map(([id,label])=>new Option(label,id)));
        if(prior?.arrayField===list.value)select.value=prior.inputs[key];
      }
    };
    list.addEventListener('change',update);update();
  });
}
function askVariable(at:Ref,scope:'global'|'section'|'local'|'header'|'footer',label:string){
  const types:[string,string][]=[['string','ข้อความ'],['date','วันที่'],['image','ภาพ'],['link','ลิงก์']];
  if(!['header','footer'].includes(scope))types.push(['number','ตัวเลข'],['array','รายการ']);
  const section=draft.definition.sections.find(s=>s.id===at.sectionId);
  const inputs:[string,string][] = Object.entries(section?.inputSchema.fields??{}).filter(([,f])=>f.type==='string'&&!f.computed).map(([key,f])=>[key,f.label??key]);
  const canCompute=scope==='section'&&inputs.length>=2;
  if(canCompute)types.push(['computed','คำอ่านจำนวนพร้อมหน่วย']);
  ask('ประกาศตัวแปร · '+label,[{key:'key',label:'ชื่อตัวแปร'},{key:'type',label:'ชนิด',options:types},
    {key:'required',label:'การส่งค่า',options:[['no','ไม่บังคับ'],['yes','บังคับ']]},
    {key:'timeZone',label:'เขตเวลาของรายงานสำหรับ timestamp',value:'Asia/Bangkok'},
    ...(canCompute?[{key:'quantity',label:'จำนวน',options:inputs},{key:'unit',label:'หน่วย',options:inputs,value:inputs[1][0]}]:[])],
    v=>stageDefinition(addVariable(draft.definition,at,scope,{...v,calculation:'packageQuantityInWords'}),at,'variable'),undefined,controls=>{
      const type=controls.get('type')!;
      const update=()=>{for(const key of ['required','quantity','unit']){
        const control=controls.get(key);if(!control)continue;
        const visible=(type.value==='computed')===(key!=='required');control.disabled=!visible;control.closest('label')!.hidden=!visible;
      }
        const zone=controls.get('timeZone')!;zone.disabled=type.value!=='date';zone.closest('label')!.hidden=zone.disabled;
      };
      type.addEventListener('change',update);update();
    });
}
function currentParagraph(){
  return selection?.inline?selection.parent:selection?.type==='text-block'?selection:undefined;
}
const refreshStylePanel=installTemplateStyles({
  definition:()=>draft.definition,
  styleId:()=>currentParagraph()?.node?.props?.textStyleId,
  locked:()=>!!draft.readOnly||isSaving||hasConflict||showingPreview,
  assign:id=>{const item=currentParagraph();if(item)stage({kind:'paragraph-style',at:item.ref,styleId:id});},
  apply:styles=>{if(selection)stageDefinition(applyPart(draft.definition,selection.ref,'styles',styles),selection.ref,'shared-style');},
  fonts:()=>listFonts()
});
let bodyColumnsEnabled=false,tablePositionEnabled=false,columnTablesEnabled=false;
const bodyPreset=q<HTMLSelectElement>('body-column-preset');
const nativeLayout=(section:Section)=>bodyColumnsEnabled&&section.role!=='cover';
const bodyLane=(item:Outline)=>item.type==='column'&&!item.ref.band&&!item.ref.formatId&&nativeLayout(item.sectionRef.current);
function layoutLabel(){
  return bodyColumnsEnabled?bodyPreset.selectedOptions[0].textContent!:'ตารางไร้เส้น 50/50';
}
function layoutChange(owner:Outline,position?:{anchor:string;side:'before'|'after'},weights?:number[]):Change {
  return nativeLayout(owner.sectionRef.current)
    ?{kind:'node',at:owner.ref,type:'columns',layoutWeights:weights??columnPreset(bodyPreset.value).weights,position}
    :{kind:'node',at:owner.ref,type:'table',tablePreset:'two-columns',position};
}
function updateLayoutShortcut(quick=paper.querySelector<HTMLButtonElement>('[data-add-layout]')){
  if(!quick)return;
  if(cellAdd&&!compactWorkbench.matches){
    quick.textContent='+ เลือกคอลัมน์ ▾';
    quick.setAttribute('aria-expanded','false');
  }else{
    quick.textContent='+ '+layoutLabel();
    quick.removeAttribute('aria-expanded');
  }
}
compactWorkbench.addEventListener('change',()=>updateLayoutShortcut());
function showColumnPreset(){
  q('body-column-options').querySelector('.column-diagram')?.remove();
  if(bodyColumnsEnabled)bodyPreset.after(columnDiagram(columnPreset(bodyPreset.value),true));
}
function showBodyColumns(enabled:boolean){
  bodyColumnsEnabled=enabled;
  q('body-column-options').hidden=!enabled;
  showColumnPreset();
  const caption=q('add-two-columns').children[1];
  caption.replaceChildren(enabled?'เพิ่มคอลัมน์':'แบ่งสองฝั่ง',
    element('small',enabled?'วางเนื้อหาแยกกันในแต่ละคอลัมน์':'ตารางไร้เส้น 50/50'));
  q('add-cell-text').title=enabled?'วางบนกระดาษ ในคอลัมน์ หรือในเซลล์':'วางบนกระดาษหรือในเซลล์ที่รองรับ';
  q('add-cell-text-help').textContent=q('add-cell-text').title;
  for(const id of ['add-cell-text','add-image','add-line','add-two-columns'])q(id).draggable=!enabled;
}
bodyPreset.addEventListener('change',()=>{
  showColumnPreset();
  cellAdd?.cancel();
  updateLayoutShortcut();
});
let cellRulesEnabled=!!document.querySelector('meta[name="flowdoc-cell-rules"]');
let workingPreviewEnabled=!!document.querySelector('meta[name="flowdoc-working-preview"]');
const workingPreview=()=>workingPreviewEnabled&&isDirty()&&!sharedPreview&&!personalPreview&&!draft.readOnly;
const previewEndpoint=()=>templateId?endpoint:editorApi+'/unsaved';
let fontCatalog:Promise<FontOption[]>|undefined;
function listFonts(){
  return fontCatalog??=editorFetch(embedded?'/api/editor/embed/fonts':'/api/editor-phase1/fonts').then(async response=>{
    if(!response.ok)throw Error('เปิดคลังฟอนต์ไม่ได้');
    if(!embedded&&!company){
      workingPreviewEnabled=response.headers.get('X-FlowDoc-Working-Preview')==='1';
      cellRulesEnabled=response.headers.get('X-FlowDoc-Cell-Rules')==='1';
      tablePositionEnabled=response.headers.get('X-FlowDoc-Table-Position')==='1';
      columnTablesEnabled=response.headers.get('X-FlowDoc-Column-Tables')==='1';
      showBodyColumns(response.headers.get('X-FlowDoc-Body-Columns')==='1');
    }
    const body=await response.json();
    if(!Array.isArray(body?.value?.releases))throw Error('เปิดคลังฟอนต์ไม่ได้');
    return body.value.releases as FontOption[];
  }).catch(()=>{fontCatalog=undefined;return [];});
}
async function editPart(at:Ref,part:Part,label:string,focusNodeId?:string){
  const fonts=part==='styles'?await listFonts():[];
  if(isSaving||hasConflict)return;
  const section=draft.definition.sections.find(s=>s.id===at.sectionId)!;
  const variables=new Set<string>();
  function names(schema:Schema|undefined){
    for(const [key,field] of Object.entries(schema?.fields??{})){
      variables.add(key);
      if(field.items)names(field.items);
    }
  }
  for(const schema of [draft.definition.globalSchema,section.inputSchema,section.header?.inputSchema,
    section.footer?.inputSchema,draft.definition.areaFormats?.[at.formatId??'']?.inputSchema])names(schema);
  openVisualAuthoring(q<HTMLDialogElement>('visual-definition-dialog'),part,label,partValue(draft.definition,at,part),{
    font:fonts.map(font=>({value:font.releaseId,label:font.familyName+' · '+font.version+' · '+font.faces.map(face=>face.weight+' '+face.style).join(', ')})),
    style:Object.keys(draft.definition.styles).map(key=>({value:key,label:key})),
    variable:[...variables].map(key=>({value:key,label:key})),
  },value=>stageDefinition(applyPart(draft.definition,at,part,value),focusNodeId?selection!.ref:at,'part'),focusNodeId);
}
function paperSettings(item:Outline){
  const at=item.ref;
  const layout=draft.definition.pageLayouts?.[item.sectionRef.current.pageLayoutId??draft.definition.book.defaultPageLayoutId]?.page;
  const edges=['top','right','bottom','left'] as const;
  const labels=['บน','ขวา','ล่าง','ซ้าย'];
  ask('ขนาดกระดาษและระยะขอบ',[{key:'size',label:'ขนาด',value:layout?.size??'A4',options:[['A4','A4'],['Letter','Letter']]},
    {key:'orientation',label:'แนว',value:layout?.orientation??'portrait',options:[['portrait','แนวตั้ง'],['landscape','แนวนอน']]},
    ...edges.map((key,i)=>{const length=layout?.margin?.[key];return {key,label:'ขอบ'+labels[i]+' (pt)',numeric:true,value:String(length?length.value*(length.unit==='mm'?72/25.4:1):36)};})],
    v=>stageDefinition(changePage(draft.definition,at,settings(v)),at,'page'));
}
function bandSettings(item:Outline){
  const at=item.ref,band=item.band!;
  const get=(length?:Length)=>String(length?length.value*(length.unit==='mm'?72/25.4:1):0);
  const margin=draft.definition.pageLayouts?.[item.sectionRef.current.pageLayoutId??draft.definition.book.defaultPageLayoutId]?.page.margin;
  const footer=at.band==='footer',edge=footer?'bottom':'top',sizing=band.sizing;
  ask('ขนาดและระยะ · '+item.label,[{key:'left',label:'จากขอบซ้าย (pt)',numeric:true,value:get(band.placement?.left??margin?.left)},
    {key:'right',label:'จากขอบขวา (pt)',numeric:true,value:get(band.placement?.right??margin?.right)},
    {key:'offset',label:'จากขอบ'+(footer?'ล่าง':'บน')+' (pt)',numeric:true,value:get(band.placement?.offset??margin?.[edge])},
    {key:'mode',label:'ความสูงของแถบ',value:sizing?.height?'fixed':'content',options:[['content','ตามเนื้อหา'],['fixed','กำหนดความสูง']]},
    {key:'height',label:'ความสูง (pt)',numeric:true,value:sizing?.height?get(sizing.height):'40'},
    {key:'minHeight',label:'ความสูงขั้นต่ำ (pt)',numeric:true,value:sizing?.minHeight?get(sizing.minHeight):''},
    {key:'maxHeight',label:'ความสูงสูงสุด (pt)',numeric:true,value:sizing?.maxHeight?get(sizing.maxHeight):''},
    {key:'gap',label:'ระยะถึงเนื้อหา (pt)',numeric:true,value:get(band.gap)}],
    values=>{
      const pt=(key:string):Length=>{const value=Number(values[key]);if(!Number.isFinite(value)||value<0||value>420)throw Error('ตรวจระยะ 0–420 pt');return {value,unit:'pt'};};
      const minimum=(draft.definition.styles[band.baseTextStyleId??''] as {lineHeightPt?:number})?.lineHeightPt??0;
      const size=(key:string):Length=>{
        const value=Number(values[key]);
        if(!Number.isFinite(value)||value<=0||value<minimum)throw Error('ความสูงต้องไม่น้อยกว่าหนึ่งบรรทัด ('+minimum+' pt)');
        return {unit:'pt',value};
      };
      const next={...band};
      if(values.mode==='fixed')next.sizing={mode:'fixed',height:size('height')};
      else{
        const minHeight=values.minHeight?size('minHeight'):undefined;
        const maxHeight=values.maxHeight?size('maxHeight'):undefined;
        if(minHeight&&maxHeight&&minHeight.value>maxHeight.value)throw Error('ความสูงขั้นต่ำต้องไม่เกินความสูงสูงสุด');
        next.sizing={mode:'content',...(minHeight?{minHeight}:{}),...(maxHeight?{maxHeight}:{})};
      }
      // Setting a height must not switch an inherited page margin to explicit placement.
      if(values.left!==get(band.placement?.left??margin?.left)||values.right!==get(band.placement?.right??margin?.right)||
        values.offset!==get(band.placement?.offset??margin?.[edge]))
        next.placement={mode:'page',left:pt('left'),right:pt('right'),offset:pt('offset')};
      if(values.gap!==get(band.gap))next.gap=pt('gap');
      stageDefinition(applyPart(draft.definition,at,'band',next),at,'band-settings');
    },'ตามเนื้อหา · เว้นว่างได้ หากเกินความสูงสูงสุด ให้ลดข้อความหรือเพิ่มพื้นที่ก่อนส่งออก',controls=>{
      const mode=controls.get('mode')!;
      for(const key of ['minHeight','maxHeight']){
        const input=controls.get(key) as HTMLInputElement;
        input.required=false;input.placeholder=key==='minHeight'?'ตามเนื้อหา':'ตามพื้นที่หน้า';
      }
      const update=()=>{
        for(const key of ['height','minHeight','maxHeight']){
          const control=controls.get(key)!;
          control.disabled=(key==='height')!==(mode.value==='fixed');
          control.closest('label')!.style.display=control.disabled?'none':'';
        }
      };
      mode.addEventListener('change',update);update();
    });
}
function nodeOptions(item:Outline):[string,string][]{
  const tableName=paperAuthoring?'ตาราง…':'ตาราง 2 คอลัมน์';
  if(bodyLane(item)){
    const options:[string,string][]=[['text-block','ข้อความ'],['image','ภาพ'],['line','เส้น']];
    if(columnTablesEnabled&&paperAuthoring)options.push(['table',tableName]);
    return options;
  }
  if(item.type==='table-cell'){
    const options:[string,string][]=[['text-block','ข้อความ'],['image','ภาพ']];
    if(cellRulesEnabled)options.push(['line','เส้น']);return options;
  }
  if(['header','footer'].includes(item.type))return [['text-block','ข้อความ'],['table',tableName],['line','เส้น'],['image','ภาพ']];
  if(['section','format'].includes(item.type))return [['text-block','ข้อความ'],['table',tableName],['line','เส้น'],['page-break','ขึ้นหน้าใหม่'],['image','ภาพ'],['table-of-contents','สารบัญ']];
  return [];
}
function moveToBand(at:Ref){
  ask('ย้ายไปหัวหรือท้ายกระดาษ',[{key:'band',label:'ตำแหน่ง',options:[['header','หัวกระดาษ'],['footer','ท้ายกระดาษ']]},{key:'prefix',label:'คำนำหน้าชื่อตัวแปรใหม่',value:'page'}],values=>{
    const result=applyStructureChange(draft.definition,{kind:'to-band',at,band:values.band as 'header'|'footer',prefix:values.prefix});
    formatWorkspace=undefined;sectionSheets.clear();paperNodes.clear();
    stageDefinition(result.definition,result.selection,'to-band');
  },'สร้างตัวแปรชุดใหม่ให้หัวหรือท้าย เช่น pageLogo แทน logo แล้วเอา Area เดิมออก ข้อมูลของ Area เดิมจะต้องกรอกใหม่');
}
function addNodeAt(item:Outline,type:string,position?:{anchor:string;side:'before'|'after'}){
  const at=item.ref;
  if(type==='image'){
      const scopes:[string,Schema|undefined][]=[['global',draft.definition.globalSchema],['section',item.sectionRef.current.inputSchema],
        ['local',item.format?.inputSchema],...(item.ref.band?[[item.ref.band,item.band?.inputSchema] as [string,Schema|undefined]]:[])];
      const images=scopes.flatMap(([scope,schema])=>Object.entries(schema?.fields??{}).filter(([,f])=>f.type==='image')
        .map(([key])=>[scope+':'+key,scope+' › '+key] as [string,string]));
      const scope=item.format?'local':item.ref.band??'section';
      ask('กรอบภาพ',[
        {key:'source',label:'ตัวแปรภาพ',options:[...images,[':new','สร้างตัวแปรภาพใน '+scope]]},
        {key:'key',label:'ชื่อตัวแปรใหม่'},
        {key:'width',label:'ความกว้าง (pt)',numeric:true,value:'120'},
        {key:'height',label:'ความสูง (pt)',numeric:true,value:'60'},
      ],values=>{
        const fresh=values.source===':new';
        const [binding,key]=fresh?[scope,values.key]:values.source.split(':');
        stage({kind:'node',at,type:'image',source:{scope:binding,key},position,
          imageFrame:{width:Number(values.width),height:Number(values.height),declare:fresh}});
      },undefined,controls=>{
        const name=controls.get('key')!,source=controls.get('source')!;
        const sync=()=>{name.disabled=source.value!==':new';name.required=!name.disabled;name.parentElement!.hidden=name.disabled;};
        source.addEventListener('change',sync);sync();
      });
  }else stage({kind:'node',at,type,position});
}
function chooseNode(item:Outline,options:[string,string][],position?:{anchor:string;side:'before'|'after'}){
  ask((position?(position.side==='before'?'แทรกก่อน':'แทรกหลัง'):'เพิ่มใน')+' · '+item.label,[{key:'type',label:'ชนิดองค์ประกอบ',options}],v=>{
    if(v.type==='image'||v.type==='table')queueMicrotask(()=>addNodeAt(item,v.type,position));
    else addNodeAt(item,v.type,position);
  });
}
function askBinding(item:Outline){
  const choices=new Map(variableScopes(item).flatMap(({scope,label,schema})=>Object.entries(schema.fields)
    .filter(([,f])=>['string','number','date','link'].includes(f.type)).map(([key,field])=>{
      const caption=field.label&&field.label!==key?field.label+' ('+key+')':key;
      return [scope+':'+key,{field,label:label+' › '+caption}] as const;
    })));
  const options=[...choices].map(([key,value]):[string,string]=>[key,value.label]);
  if(!options.length){status.textContent='ประกาศตัวแปรข้อความ ตัวเลข วันที่ หรือลิงก์ในขอบเขตนี้ก่อน';return;}
  const prior=item.inline?.type==='field-ref'?item.inline:undefined;
  ask('ผูกตัวแปรกับข้อความ',[
    {key:'field',label:'ตัวแปร',options,value:prior?prior.scope+':'+prior.key:options[0][0]},
    {key:'numberDisplay',label:'แสดงตัวเลขเป็น',value:prior?.numberDisplay??'digits',options:[['digits','ตัวเลข · 123'],['words-th','คำอ่านไทย · หนึ่งร้อยยี่สิบสาม'],['words-en','คำอ่านอังกฤษ · ONE HUNDRED TWENTY THREE']]},
    {key:'dateDisplay',label:'แสดงวันที่เป็น',value:prior?.dateDisplay??'iso',options:[['iso','2026-12-02'],['dmy','02/12/2026'],['th-short','2 ธ.ค. 2569']]},
  ],values=>{
    const [scope,key]=values.field.split(':');
    const mode=values.numberDisplay,date=values.dateDisplay,type=choices.get(values.field)?.field.type;
    stage({kind:'binding',at:item.ref,scope,key,
      ...(type==='number'&&(mode==='words-th'||mode==='words-en')?{numberDisplay:mode}:{}),
      ...(type==='date'&&(date==='dmy'||date==='th-short')?{dateDisplay:date}:{})});
  },undefined,controls=>{
    const field=controls.get('field')!;
    const update=()=>{
      const type=choices.get(field.value)?.field.type;
      for(const key of ['number','date']){
        const display=controls.get(key+'Display')!;
        display.disabled=type!==key;display.closest('label')!.hidden=display.disabled;
      }
    };
    field.addEventListener('change',update);update();
  });
}
function displayLength(value:Length){return new Intl.NumberFormat('th-TH',{maximumFractionDigits:3}).format(value.value)+' '+value.unit;}
const frameInspector=q<HTMLFormElement>('frame-inspector');
function editableBandFrame(item:Outline){
  return item.type==='frame'&&Boolean(item.ref.band)&&creationMode()&&!draft.readOnly;
}
function editableFrameSource(frame:HTMLElement){
  const control=frame.querySelector<HTMLElement>(':scope > .definition-frame-hit');
  const key=control?.dataset.paperRef;
  const item=key?outlines.get(key):undefined;
  if(!control||!item||!canUsePaperCommands()||!paper.contains(frame))return;
  const legacy=item.node?.props?.outline && item.type==='text-block'?legacyFrameInfo(draft.definition,item.ref):undefined;
  if(!legacy&&!editableBandFrame(item))return;
  return {control,item,legacy};
}
// Keep the selected occurrence: a repeated header can have several on-paper controls for one ref.
let frameParentLayer:{ownerKey:string;frameKey:string;sheetIndex:number;label:string}|undefined;
function controlInFrameSheet(key:string){
  if(!frameParentLayer)return;
  const sheet=paper.querySelectorAll('.definition-sheet')[frameParentLayer.sheetIndex];
  return sheet?.querySelector<HTMLElement>('[data-paper-ref="'+CSS.escape(key)+'"]');
}
function frameBandLimits(item:Outline,frame:HTMLElement,band:Band){
  const sizing=band.sizing;
  const limit=sizing?.mode==='fixed'?sizing.height:sizing?.maxHeight;
  const sheet=frame.closest<HTMLElement>('.definition-sheet');
  const layoutId=item.sectionRef.current.pageLayoutId??draft.definition.book.defaultPageLayoutId;
  const margin=draft.definition.pageLayouts?.[layoutId]?.page.margin;
  // The Core combined-band rule only applies on pages whose bands contain no table.
  const hasTable=sheet?.querySelector('.definition-band-content > .definition-table');
  const combinedBandLimitPt=sheet&&margin?.top&&margin.bottom&&!hasTable
    ? 0.4*(Number(sheet.dataset.heightPt)-lengthInPoints(margin.top)-lengthInPoints(margin.bottom))
    : undefined;
  return {bandHeightLimitPt:limit?lengthInPoints(limit):undefined,combinedBandLimitPt};
}
function frameParentTools(item:Outline,frame:HTMLElement){
  const owner=item.parent;
  if(!owner)return {};
  let label:string,canAdjust:boolean;
  if(owner.type==='table-cell'){
    const row=owner.parent,table=row?.parent,fragment=item.band?.fragment;
    if(!row||!table?.node||!fragment)return {};
    const start=owner.node?.props?.columnIndex??row.children.indexOf(owner);
    const span=owner.node?.props?.colSpan??1;
    label=span>1?'คอลัมน์ '+(start+1)+'–'+(start+span):'คอลัมน์ '+(start+1);
    canAdjust=[start-1,start+span-1].some(left=>!!tableDividerLimits(table.node!,fragment,left,{definition:draft.definition,at:table.ref}));
  }else if(owner.type==='column'){
    const start=Number(owner.ref.part?.slice(7));
    label=owner.label;
    canAdjust=[start-1,start].some(left=>!!layoutDividerLimits(draft.definition,owner.ref,left));
  }else return {};
  const parentAction=canAdjust?{label:'ปรับเส้นแบ่งคอลัมน์',run(){
    if(!canUsePaperCommands()||!frame.isConnected||outlines.get(refKey(owner.ref))!==owner)return;
    const sheet=frame.closest<HTMLElement>('.definition-sheet');
    if(!sheet)return;
    const ownerKey=refKey(owner.ref);
    frameParentLayer={ownerKey,frameKey:refKey(item.ref),sheetIndex:[...paper.querySelectorAll('.definition-sheet')].indexOf(sheet),label};
    const control=controlInFrameSheet(ownerKey);
    if(!control){frameParentLayer=undefined;return;}
    frameResize?.close();
    paperNodes.set(owner,control);
    select(owner,false);
    paperFrame(control).querySelector<HTMLElement>(':scope>.column-resize-edge[data-edge=right],:scope>.column-resize-edge[data-edge=left]')?.focus({preventScroll:true});
  }}:undefined;
  return {parentLabel:label,parentAction};
}
const frameResize=paperAuthoring?mountFrameResize(paper,{
  select(frame){
    const source=editableFrameSource(frame);
    if(!source)return;
    if(liveHost && frame.contains(liveHost))closePaperParagraph();
    if(compactWorkbench.matches&&editor.dataset.panel!=='paper')showBuildPaper();
    paperNodes.set(source.item,source.control);
    if(selection!==source.item)select(source.item,false);
    closePaperContext();
  },
  target(frame){
    const source=editableFrameSource(frame);
    if(!source)return;
    const {control,item,legacy}=source;
    const band=item.ref.band&&item.sectionRef.current[item.ref.band];
    const props=item.node?.props;
    if(!band||!props||!item.node)return;
    const maxWidthPt=legacy?.maxWidthPt??frameAvailableWidth(draft.definition,item.sectionRef.current,band,band.fragment,item.node.id);
    const insets=frameInsets(legacy?.geometry??props);
    if(!Number.isFinite(maxWidthPt)||maxWidthPt<insets.horizontal+.01)return;
    const usableWidth=legacy?.minWidthPt??(insets.horizontal+Math.max(.01,frameContentWidth(draft.definition,item.ref)));
    // Existing narrow columns can still be selected and widened using the parent control.
    const minWidthPt=Math.min(usableWidth,maxWidthPt);
    const content=legacy?.content??Boolean(item.node.childIds?.length);
    const height=content?props.minHeight:props.height;
    return {
      ...frameParentTools(item,frame),
      ...frameBandLimits(item,frame,band),
      widthPt:legacy?.widthPt??(props.width?lengthInPoints(props.width):maxWidthPt),
      heightPt:legacy?.heightPt??(height?lengthInPoints(height):insets.vertical),
      minWidthPt,minHeightPt:legacy?.minHeightPt??insets.vertical,maxWidthPt,content,
      commit(size){
        if(selection!==item||editableFrameSource(frame)?.item!==item)return;
        const geometry={...props};
        if(size.width!==undefined)geometry.width={unit:'pt',value:size.width};
        if(size.height!==undefined)geometry[content?'minHeight':'height']={unit:'pt',value:size.height};
        const key=CSS.escape(control.dataset.paperRef!);
        const selector='.definition-frame-hit[data-paper-ref="'+key+'"]';
        const occurrence=Array.from(paper.querySelectorAll(selector)).indexOf(control);
        try{
          if(legacy)stage({kind:'resize-outlined-frame',at:item.ref,size});
          else stage({kind:'frame-geometry',at:item.ref,geometry});
        }
        catch(error){status.textContent=error instanceof Error?error.message:'ปรับขนาดกรอบไม่สำเร็จ';return frame;}
        const nextKey=CSS.escape(refKey(selection.ref));
        const next=paper.querySelectorAll('.definition-frame-hit[data-paper-ref="'+nextKey+'"]')[occurrence];
        return next?.closest<HTMLElement>(paperFrameSelector)??undefined;
      }
    };
  }
}):undefined;
let inspectedFrame:Outline|undefined;
let applyingFrameInput=false;
function setInspectorInputInvalid(inspector:'frame'|'cell',invalid:boolean){
  const next=invalid?inspector:invalidInspector===inspector?undefined:invalidInspector;
  if(next===invalidInspector)return;
  invalidInspector=next;
  updateDraftHeader();
  updatePreviewAvailability();
}
function showFrameInspector(item:Outline){
  const editable=editableBandFrame(item);
  frameInspector.hidden=!editable;
  if(!editable){
    inspectedFrame=undefined;
    frameInspector.replaceChildren();
    frameInspector.oninput=frameInspector.onchange=null;
    setInspectorInputInvalid('frame',false);
    return;
  }
  const locked=isSaving||hasConflict;
  const sameFrame=inspectedFrame&&refKey(inspectedFrame.ref)===refKey(item.ref);
  if(item===inspectedFrame||(applyingFrameInput&&sameFrame)){
    inspectedFrame=item;
    frameInspector.querySelector('fieldset')!.disabled=locked;
    return;
  }
  const showAdvanced=sameFrame&&frameInspector.querySelector('details')?.open;
  inspectedFrame=item;
  setInspectorInputInvalid('frame',false);
  const props=item.node?.props,fixed=!item.node?.childIds?.length;
  const display=(length?:Length,fallback='')=>length?String(Number(lengthInPoints(length).toFixed(8))):fallback;
  const fields=[
    {key:'width',label:'ความกว้าง (pt)',value:display(props?.width),placeholder:'พอดีพื้นที่'},
    {key:'height',label:fixed?'ความสูงคงที่ (pt)':'ความสูงขั้นต่ำ (pt)',
      value:display(fixed?props?.height:props?.minHeight),placeholder:fixed?'':'ตามข้อความ',required:fixed},
    {key:'stroke',label:'ความหนาเส้นขอบ (pt)',value:display(props?.border?.width,'0.5'),required:true},
    {key:'borderColor',label:'สีเส้นขอบ',value:'#'+(props?.border?.color??'000000').toLowerCase()},
    ...paddingSides.map(side=>({key:side,label:'ขอบด้าน'+paddingNames[side]+' (pt)',value:display(props?.padding?.[side],'0')})),
  ];
  const heading=element('h3','รูปแบบกรอบ');heading.className='frame-inspector-heading';heading.id='frame-inspector-title';
  const description=element('p',fixed?'กรอบขนาดคงที่':'กรอบขยายตามข้อความ');description.className='frame-inspector-description';
  const controls=new Map<string,HTMLInputElement>();
  function fieldGrid(group:typeof fields){
    const grid=element('div');grid.className='frame-inspector-grid';
    for(const field of group){
      const label=element('label',field.label);label.className='frame-inspector-field';
      const input=element('input');input.name=field.key;input.value=field.value;
      if(field.key==='borderColor')input.type='color';
      else{
        input.type='number';input.min='0';input.step='any';
        input.required=Boolean('required' in field&&field.required);
        input.placeholder='placeholder' in field?field.placeholder??'':'';
      }
      controls.set(field.key,input);label.append(input);grid.append(label);
    }
    return grid;
  }
  const advanced=element('details');advanced.className='frame-inspector-advanced';advanced.open=Boolean(showAdvanced);
  advanced.append(element('summary','ระยะขอบด้านใน'),fieldGrid(fields.slice(4)));
  const feedback=element('p');feedback.id='frame-inspector-feedback';feedback.className='frame-inspector-feedback';
  feedback.setAttribute('role','status');
  const note=element('p','เห็นผลบนกระดาษทันที กดบันทึกร่างเมื่อแก้เสร็จ');note.className='frame-inspector-note';
  const options=element('fieldset');options.disabled=locked;
  options.append(fieldGrid(fields.slice(0,4)),advanced,note,feedback);
  frameInspector.replaceChildren(heading,description,options);
  frameInspector.onsubmit=event=>event.preventDefault();
  let applied=Object.fromEntries(fields.map(field=>[field.key,field.value]));
  let lastEdit:{control:HTMLInputElement;definition:Definition}|undefined;
  let invalidControl:HTMLInputElement|undefined;
  function showError(control?:HTMLInputElement,message=''){
    if(invalidControl!==control){
      invalidControl?.removeAttribute('aria-invalid');
      invalidControl?.removeAttribute('aria-describedby');
      control?.setAttribute('aria-invalid','true');
      control?.setAttribute('aria-describedby',feedback.id);
      invalidControl=control;
    }
    if(feedback.textContent!==message)feedback.textContent=message;
    if(message)feedback.dataset.error='true';
    else delete feedback.dataset.error;
    setInspectorInputInvalid('frame',Boolean(message));
  }
  const update=(event:Event)=>{
    const control=event.target;
    const current=inspectedFrame;
    if(!(control instanceof HTMLInputElement)||!current||selection!==current||isSaving||hasConflict||draft.readOnly)return;
    const invalid=[...controls.values()].find(input=>!input.validity.valid);
    if(invalid){
      showError(invalid,invalid.validity.valueMissing?'กรุณากรอกค่าในช่องที่ระบุ':'กรุณากรอกตัวเลขตั้งแต่ 0 ขึ้นไป');
      return;
    }
    const values=Object.fromEntries([...controls].map(([key,input])=>[key,
      input.type==='number'&&input.value!==''?String(Number(input.value)):input.value]));
    if(fields.every(field=>values[field.key]===applied[field.key])){showError();return;}
    const currentProps=current.node?.props;
    const length=(key:string,prior?:Length,fallback='')=>{
      const value=values[key];
      return !value||value===display(prior,fallback)?prior:{unit:'pt' as const,value:Number(value)};
    };
    const width=values.width?length('width',currentProps?.width):undefined;
    const height=values.height?length('height',fixed?currentProps?.height:currentProps?.minHeight):undefined;
    const stroke=length('stroke',currentProps?.border?.width,'0.5');
    const color=values.borderColor.slice(1).toUpperCase();
    const borderColor=color===(currentProps?.border?.color??'000000').toUpperCase()?currentProps?.border?.color:color;
    const padding=Object.fromEntries(paddingSides.flatMap(side=>{
      const value=length(side,currentProps?.padding?.[side],'0');
      return value?[[side,value]]:[];
    }));
    const recordUndo=lastEdit?.control!==control||lastEdit.definition!==draft.definition;
    applyingFrameInput=true;
    try{
      stage({kind:'frame-geometry',at:current.ref,geometry:{
        ...(width?{width}:{}),...(height?(fixed?{height}:{minHeight:height}):{}),
        ...(Object.keys(padding).length?{padding}:{}),
        ...(stroke||borderColor?{border:{...(stroke?{width:stroke}:{}),...(borderColor?{color:borderColor}:{})}}:{}),
      }},recordUndo);
      applied=values;
      lastEdit={control,definition:draft.definition};
      showError();
    }catch(error){
      showError(control,error instanceof Error?error.message:'แก้กรอบไม่สำเร็จ');
    }finally{applyingFrameInput=false;}
  };
  frameInspector.oninput=frameInspector.onchange=update;
  options.addEventListener('focusout',event=>{if(lastEdit?.control===event.target)lastEdit=undefined;});
}
function focusFrameInspector(){
  q('item-view').click();
  if(paperAuthoring||compactWorkbench.matches)setBuildPanel('properties');
  frameInspector.querySelector('input')?.focus();
}
function editLineSpacing(item:Outline,side:'before'|'after'){
  if(isSaving||hasConflict||draft.readOnly)return;
  const before=side==='before';
  const prior=(before?item.node?.props?.spaceBefore:item.node?.props?.spaceAfter)??{value:0,unit:'pt'};
  const label=before?'ระยะเว้นก่อนเส้น':'ระยะเว้นหลังเส้น';
  ask('ปรับ'+label,[{key:'length',label:label+' ('+prior.unit+')',numeric:true,value:String(prior.value)}],values=>{
    const value=Number(values.length);
    if(value!==prior.value)stage({kind:'line-spacing',at:item.ref,side,length:{value,unit:prior.unit}});
  },outlinePath(item)+' · ใส่ 0 เพื่อนำระยะเว้นนี้ออก');
}
const paddingNames={top:'บน',right:'ขวา',bottom:'ล่าง',left:'ซ้าย'};
function inspectColumn(table:Outline,index:number){
  select(table,true);
  const width=table.node?.columns?.[index]?.width;
  if(width){
    const description=element('p','คอลัมน์ '+(index+1)+' · กว้าง '+displayLength(width));
    description.className='layout-column-result';description.setAttribute('role','status');
    q('layout-facts').prepend(description);
  }
  const view=paperNodes.get(table)?.closest('.definition-table');
  paper.classList.toggle('has-column-highlight',Boolean(view));
  for(const cell of view?.querySelectorAll<HTMLTableCellElement>(':scope > table > tbody > tr > td')??[]){
    const start=Number(cell.dataset.authoredColumn)-1;
    cell.classList.toggle('column-highlight',start<=index&&index<start+cell.colSpan);
  }
}
function editTableRow(table:Outline,current?:Outline){
  const rows=table.children.filter(child=>child.type==='table-row');
  const headerCount=table.node?.props?.headerRowCount??0;
  const available=rows.slice(headerCount);
  const chosen=current&&available.includes(current)?current:available[0];
  if(!chosen)return;
  ask('แก้แถวในตาราง',[
    {key:'row',label:'แถวต้นแบบ',value:chosen.id,options:available.map((row,index)=>[row.id,'แถว '+(index+headerCount+1)])},
    {key:'break',label:'เมื่อแถวไม่พอดีท้ายหน้า',options:[['keep','ย้ายทั้งแถวไปหน้าถัดไป'],['split','อนุญาตให้แบ่งแถวข้ามหน้า']]},
  ],values=>{
    const row=available.find(item=>item.id===values.row)!;
    const allowBreak=values.break==='split';
    if(allowBreak!==Boolean(row.node?.props?.allowBreak))stage({kind:'row-break',at:row.ref,allowBreak});
  },'การตั้งค่านี้ใช้กับแถวต้นแบบที่เลือก รวมถึงทุกครั้งที่แถวนี้ถูกนำมาวนซ้ำ'+
    (headerCount?' · หัวตารางอยู่ด้วยกันเสมอ':''),controls=>{
    const picker=controls.get('row')!,setting=controls.get('break')!;
    const update=()=>{
      const row=available.find(item=>item.id===picker.value)!;
      setting.value=row.node?.props?.allowBreak?'split':'keep';
      select(row,true);
    };
    picker.addEventListener('change',update);update();
  });
}
const linkedColumnLabel='ปรับแนวคอลัมน์ร่วม';
function editLinkedColumns(at:Ref,chosen:number){
  const pair=linkedGridFor(draft.definition,at);
  if(!pair)return;
  const body=pair.body.table.columns??[],ending=pair.ending.table.columns??[];
  if(!body.length||body.length!==ending.length){
    status.textContent='ตรวจแนวคอลัมน์ร่วม · ตารางเนื้อหากับท้าย Section ต้องมีจำนวนคอลัมน์เท่ากัน';
    return;
  }
  const asPoints=(column:typeof body[number])=>column.width?String(lengthInPoints(column.width)):'';
  const available=pair.available.toFixed(2);
  const formFields=body.map((column,index)=>{
    const fromBody=asPoints(column),fromEnd=asPoints(ending[index]);
    const current=fromBody===fromEnd?'':` · เนื้อหา ${fromBody||'—'} / ท้าย Section ${fromEnd||'—'}`;
    return {key:String(index),label:'คอลัมน์ '+(index+1)+' (pt)'+current,numeric:true,value:fromBody||fromEnd};
  });
  ask(linkedColumnLabel,formFields,values=>{
    const widths=body.map((_,index)=>Number(values[index]));
    stage({kind:'linked-column-widths',at,widths});
    const updated=outlines.get(refKey(at));
    if(updated)inspectColumn(updated,chosen);
  },'ใช้กับตารางเนื้อหาและตารางท้าย Section พร้อมกัน · พื้นที่เนื้อหา '+available+' pt',controls=>{
    const summary=element('p');
    summary.className='linked-column-total';summary.setAttribute('role','status');
    actionForm.querySelector('h2')!.after(summary);
    const refresh=()=>{
      const total=[...controls.values()].reduce((sum,control)=>sum+Number(control.value),0);
      summary.textContent='รวม '+total.toFixed(2)+' / '+available+' pt'+
        (total>pair.available+1e-6?' · ลดความกว้างคอลัมน์อื่นเพื่อชดเชย':'');
    };
    for(const control of controls.values())control.addEventListener('input',refresh);
    refresh();
  });
}
function editTableColumn(table:Outline,chosen:number){
  if(linkedGridFor(draft.definition,table.ref)){editLinkedColumns(table.ref,chosen);return;}
  const columns=table.node?.columns??[];
  if(!columns.length)return;
  const index=chosen<columns.length?chosen:0;
  ask('แก้ความกว้างคอลัมน์',[
    {key:'column',label:'คอลัมน์',value:String(index),options:columns.map((_,i)=>[String(i),'คอลัมน์ '+(i+1)])},
    {key:'width',label:'ความกว้าง (pt)',numeric:true},
  ],values=>{
    const column=Number(values.column),value=Number(values.width);
    const prior=columns[column]?.width;
    if(prior&&value===lengthInPoints(prior))return;
    stage({kind:'column-width',at:table.ref,column,length:{value,unit:'pt'}});
    const updated=outlines.get(refKey(table.ref));
    if(updated)inspectColumn(updated,column);
  },'เปลี่ยนความกว้างของคอลัมน์นี้ตลอดทั้งตาราง',controls=>{
    const picker=controls.get('column')!,width=controls.get('width')!;
    const update=()=>{
      const column=Number(picker.value),prior=columns[column]?.width;
      width.value=prior?String(lengthInPoints(prior)):'';
      inspectColumn(table,column);
    };
    picker.addEventListener('change',update);update();
  });
}
function editTableCell(table:Outline,current?:Outline){
  const targets=table.children.filter(child=>child.type==='table-row').flatMap((row,index)=>
    row.children.filter(child=>child.type==='table-cell').map((cell,position)=>({
      cell,label:'แถว '+(index+1)+' · คอลัมน์ '+((cell.node?.props?.columnIndex??position)+1)+
        ((cell.node?.props?.colSpan??1)>1?' (เซลล์ผสาน)':''),
    })));
  const chosen=targets.find(target=>target.cell===current)??targets[0];
  if(!chosen)return;
  const padding=(cell:Outline,side:typeof paddingSides[number])=>{
    const prior=cell.node?.props?.padding?.[side];
    return prior?lengthInPoints(prior):defaultCellPadding;
  };
  ask('แก้ระยะขอบในเซลล์',[
    {key:'cell',label:'เซลล์',value:chosen.cell.id,options:targets.map(({cell,label})=>[cell.id,label])},
    ...paddingSides.map(side=>({key:side,label:'ขอบ'+paddingNames[side]+' (pt)',numeric:true})),
  ],values=>{
    const {cell}=targets.find(target=>target.cell.id===values.cell)!;
    const changed=paddingSides.flatMap(side=>{
      const value=Number(values[side]);
      return value===padding(cell,side)?[]:[[side,{value,unit:'pt' as const}]];
    });
    if(changed.length)stage({kind:'cell-padding',at:cell.ref,padding:Object.fromEntries(changed)});
  },'ระยะจากขอบเซลล์ถึงเนื้อหาภายใน · ใช้กับเซลล์ที่เลือก',controls=>{
    const picker=controls.get('cell')!;
    const update=()=>{
      const {cell}=targets.find(target=>target.cell.id===picker.value)!;
      for(const side of paddingSides)controls.get(side)!.value=String(padding(cell,side));
      select(cell,true);
    };
    picker.addEventListener('change',update);update();
  });
}
function paintControl(item:Outline,property:'color'|'borderColor'|'fillColor',label:string,liveApply?:(value:string,control:HTMLElement)=>void){
  const group=element('fieldset');group.className='paint-control';group.dataset.paint=property;
  group.append(element('legend',label));
  const current=item.node?.props?.[property]?.toUpperCase();
  const apply=(value:string,control:HTMLElement)=>{
    if(liveApply)liveApply(value,control);
    else if(value!==current)tryStage({kind:'paint',at:item.ref,property,value});
  };
  for(const [value,name] of [['172A3A','กรมท่า'],['286695','น้ำเงิน'],['187A65','เขียว'],['B94C39','แดง'],['FFFFFF','ขาว'],['000000','ดำ']]){
    const swatch=button('',()=>apply(value,swatch));swatch.style.backgroundColor='#'+value;
    swatch.dataset.color=value;swatch.title=name+' #'+value;swatch.setAttribute('aria-label',swatch.title);
    swatch.setAttribute('aria-pressed',String(value===current));group.append(swatch);
  }
  const custom=element('input');custom.type='color';custom.value='#'+(current??'000000');
  custom.title='เลือกสีเอง';custom.setAttribute('aria-label',label+' · เลือกสีเอง');
  const applyCustom=()=>apply(custom.value.substring(1).toUpperCase(),custom);
  custom.addEventListener('change',applyCustom);
  if(liveApply)custom.addEventListener('input',applyCustom);
  group.append(custom);group.disabled=!liveApply&&(isSaving||hasConflict||draft.readOnly===true);
  return group;
}
const cellInspector=q<HTMLFormElement>('cell-inspector');
let inspectedCell:Outline|undefined;
let applyingCellInput=false;
function showCellInspector(item:Outline){
  cellInspector.hidden=paperOnly||item.type!=='table-cell';
  if(cellInspector.hidden){
    inspectedCell=undefined;
    cellInspector.replaceChildren();
    setInspectorInputInvalid('cell',false);
    return;
  }
  const locked=isSaving||hasConflict||!!draft.readOnly;
  const sameCell=inspectedCell&&refKey(inspectedCell.ref)===refKey(item.ref);
  if(item===inspectedCell||(applyingCellInput&&sameCell)){
    inspectedCell=item;
    cellInspector.querySelector('fieldset')!.disabled=locked;
    return;
  }
  inspectedCell=item;
  setInspectorInputInvalid('cell',false);
  const row=item.parent!,table=row.parent!;
  const rowNumber=(table.node?.rowIds?.indexOf(row.id)??-1)+1;
  const props=item.node?.props;
  const column=(props?.columnIndex??row.children.indexOf(item))+1;
  const across=props?.colSpan??1,down=props?.rowSpan??1;
  const merged=[across>1&&across+' คอลัมน์',down>1&&down+' แถว'].filter(Boolean).join(' × ');
  const position='แถว '+rowNumber+' · คอลัมน์ '+column+(merged?' · เซลล์ผสาน '+merged:'');
  const heading=element('h3','รูปแบบเซลล์');heading.id='cell-inspector-title';heading.className='cell-inspector-heading';
  const description=element('p',position);description.className='cell-inspector-description';
  const paddingValue=(cell:Outline,side:typeof paddingSides[number])=>{
    const length=cell.node?.props?.padding?.[side];
    return length?Number(lengthInPoints(length).toFixed(8)):defaultCellPadding;
  };
  const grid=element('div');grid.className='cell-inspector-grid';
  const controls=paddingSides.map(side=>{
    const label=element('label','ขอบ'+paddingNames[side]+' (pt)');label.className='cell-inspector-field';
    const input=element('input');input.type='number';input.min='0';input.step='any';input.required=true;
    input.value=String(paddingValue(item,side));
    label.append(input);grid.append(label);
    return {side,input};
  });
  const feedback=element('p');feedback.id='cell-inspector-feedback';feedback.className='cell-inspector-feedback';
  feedback.setAttribute('role','status');
  const note=element('p','ปรับเฉพาะเซลล์ที่เลือก · กดบันทึกร่างเมื่อแก้เสร็จ');note.className='cell-inspector-note';
  let lastEdit:{control:HTMLElement;definition:Definition}|undefined;
  let invalid:HTMLInputElement|undefined;
  function reportError(control?:HTMLInputElement,message=''){
    if(invalid!==control){
      invalid?.removeAttribute('aria-invalid');
      invalid?.removeAttribute('aria-describedby');
      control?.setAttribute('aria-invalid','true');
      control?.setAttribute('aria-describedby',feedback.id);
      invalid=control;
    }
    if(feedback.textContent!==message)feedback.textContent=message;
    feedback.toggleAttribute('data-error',Boolean(message));
    setInspectorInputInvalid('cell',Boolean(message));
  }
  function stageCell(change:Change,control:HTMLElement){
    const recordUndo=lastEdit?.control!==control||lastEdit.definition!==draft.definition;
    applyingCellInput=true;
    try{
      stage(change,recordUndo);
      lastEdit={control,definition:draft.definition};
    }finally{applyingCellInput=false;}
  }
  function currentCell(){
    return inspectedCell&&selection===inspectedCell&&!isSaving&&!hasConflict&&!draft.readOnly?inspectedCell:undefined;
  }
  const updatePadding=(event:Event)=>{
    const current=currentCell(),control=event.target;
    if(!current||!(control instanceof HTMLInputElement))return;
    const bad=controls.find(({input})=>!input.validity.valid);
    if(bad){
      reportError(bad.input,'ระบุระยะขอบเป็นตัวเลขตั้งแต่ 0 pt');
      return;
    }
    const padding=Object.fromEntries(controls.flatMap(({side,input})=>
      input.valueAsNumber===paddingValue(current,side)?[]:[[side,{value:input.valueAsNumber,unit:'pt' as const}]]));
    try{
      if(Object.keys(padding).length)stageCell({kind:'cell-padding',at:current.ref,padding},control);
      reportError();
    }catch(error){
      reportError(control,error instanceof Error?error.message:'ปรับระยะขอบเซลล์ไม่สำเร็จ');
    }
  };
  grid.oninput=grid.onchange=updatePadding;
  const paint=paintControl(item,'fillColor','สีพื้นเซลล์',(value,control)=>{
    const current=currentCell();
    if(!current||current.node?.props?.fillColor?.toUpperCase()===value)return;
    try{stageCell({kind:'paint',at:current.ref,property:'fillColor',value},control);}
    catch(error){status.textContent=error instanceof Error?error.message:'ปรับสีพื้นเซลล์ไม่สำเร็จ';return;}
    for(const swatch of paint.querySelectorAll<HTMLButtonElement>('button[data-color]')){
      swatch.setAttribute('aria-pressed',String(swatch.dataset.color===value));
    }
    const custom=paint.querySelector('input')!;
    if(custom.value.slice(1).toUpperCase()!==value)custom.value='#'+value;
  });
  const options=element('fieldset');options.disabled=locked;
  options.addEventListener('focusout',event=>{if(lastEdit?.control===event.target)lastEdit=undefined;});
  options.append(grid,paint,note,feedback);
  cellInspector.replaceChildren(heading,description,options);
  cellInspector.onsubmit=event=>event.preventDefault();
}
function isBandNode(item:Outline){
  return Boolean(item.node&&!item.ref.part&&item.band&&Object.hasOwn(item.band.fragment.nodes,item.id));
}
function bandItemPages(item:Outline){
  const band=item.band;
  if(band?.lastNodeIds?.includes(item.id)||band?.finalImageIds?.includes(item.id))return 'last';
  return band?.firstPageOnly?.includes(item.id)||band?.firstNodeIds?.includes(item.id)?'first':'all';
}
function editBandItemPages(item:Outline){
  const current=bandItemPages(item);
  const band=item.ref.band==='header'?'หัวกระดาษ':'ท้ายกระดาษ';
  const mode=item.ref.band==='header'?item.sectionRef.current.headerMode:item.sectionRef.current.footerMode;
  const note=mode&&mode!=='all'?(mode==='none'?'Section นี้ซ่อน'+band+'อยู่':mode==='first'?'Section นี้แสดง'+band+'เฉพาะหน้าแรก':
    'Section นี้แสดง'+band+'เฉพาะหน้าถัดไป ถ้าเลือกหน้าแรก ชิ้นงานนี้จะไม่แสดง'):undefined;
  ask('แสดงบนหน้า · '+item.label,[{key:'mode',label:'แสดงบนหน้า',value:current,options:[['all','ทุกหน้าที่แสดง'+band],['first','หน้าแรกของ Section'],['last','หน้าสุดท้ายของ Section']]}],values=>{
    const mode=values.mode==='first'||values.mode==='last'?values.mode:'all';
    if(mode!==current)stage({kind:'band-item-pages',at:item.ref,mode});
  },note??'นับหน้าในส่วนเอกสารนี้ เมื่อซ่อนชิ้นงานจะคงพื้นที่เดิมไว้');
}
function showLayoutFacts(item:Outline,spacing?:'before'|'after'){
  const panel=q('layout-facts'),summary=q('paper-layout-summary'),actions=q('paper-layout-actions');
  actions.replaceChildren();
  panel.replaceChildren();summary.textContent='';summary.hidden=true;
  const note=(label:string,value:string)=>{
    const block=element('div');block.className='layout-fact';
    block.append(element('strong',label),element('p',value));panel.append(block);
    if(summary.hidden){summary.textContent=label+' · '+value;summary.hidden=false;}
  };
  const navigate=(label:string,target:Outline)=>panel.append(button(label,()=>select(target,true)));
  const edit=(command:PropertyCommand,label:string,run:()=>void)=>{
    const control=button(label,run);control.disabled=isSaving||hasConflict||draft.readOnly===true;
    control.dataset.propertyCommand=command;
    if(!draft.readOnly)actions.append(control);
    return control;
  };
  const paint=q('paper-paint');paint.replaceChildren();
  if(item.type==='line')paint.append(paintControl(item,'color','สีเส้น'));
  if(item.type==='table')paint.append(paintControl(item,'borderColor','สีขอบตาราง'));
  const lineage:Outline[]=[];
  for(let current:Outline|undefined=item;current;current=current.parent)lineage.push(current);
  const table=lineage.find(current=>current.type==='table');
  measuredPaper.inspect(table?.ref);
  measuredPaper.refreshLabels();
  const row=lineage.find(current=>current.type==='table-row');
  const cell=lineage.find(current=>current.type==='table-cell');
  const band=lineage.find(current=>current.type==='header'||current.type==='footer');
  const props=item.node?.props;
  if(table){
    const rows=table.node?.rowIds?.length??0,columns=table.node?.columns?.length??0;
    const rowNumber=row&&table.node?.rowIds?table.node.rowIds.indexOf(row.id)+1:0;
    const cellIndex=cell&&row?.node?.cellIds?row.node.cellIds.indexOf(cell.id):-1;
    const column=cell?(cell.node?.props?.columnIndex??cellIndex)+1:0;
    const position=[rowNumber?'แถว '+rowNumber+(rowNumber<=(table.node?.props?.headerRowCount??0)?' (หัวตาราง)':''):'',
      column?'คอลัมน์ '+column+(cell?.node?.props?.colSpan&&cell.node.props.colSpan>1?' ครอบ '+cell.node.props.colSpan+' คอลัมน์':''):''].filter(Boolean);
    note(position.length?'อยู่ในตาราง · '+position.join(' · '):'ตาราง',rows+' แถวต้นแบบ × '+columns+' คอลัมน์');
    const summary=hasTableEnding(table.sectionRef.current,table.id);
    const footer=table.node?.props?.extendVerticalBordersToBodyEnd||canReachFooter(draft.definition,table.sectionRef.current,table.id);
    if(!draft.readOnly&&!table.ref.band&&!table.ref.formatId&&(summary||footer)){
      const label=element('label','เส้นแบ่งคอลัมน์');
      label.className='table-rule-ending';
      const choice=element('select');
      choice.setAttribute('aria-label','จุดสิ้นสุดเส้นแบ่งคอลัมน์');
      choice.append(new Option('จบที่แถวสุดท้าย','row'));
      if(summary)choice.append(new Option('ยืดถึงส่วนสรุป','summary'));
      if(footer)choice.append(new Option('ยืดถึงท้ายกระดาษ (Footer)','footer'));
      const p=table.node?.props;
      choice.value=p?.extendVerticalBordersToBodyEnd?'footer':p?.extendVerticalBordersToEnding?'summary':'row';
      const hidden=(p?.borders?.insideVertical?.style??p?.borderStyle??'single')==='none';
      choice.disabled=hidden;
      choice.onchange=()=>stage({kind:'table-rule-end',at:table.ref,extend:choice.value==='footer'?'footer':choice.value==='summary'});
      label.append(choice);
      if(hidden)label.append(element('small','เปิดเส้นแบ่งคอลัมน์ในเส้นขอบตารางก่อน'));
      paint.append(label);
    }
    if(item!==cell){
      actions.append(element('strong','แก้ตาราง'));
      {
        const available=table.children.filter(child=>child.type==='table-row'&&child.children.some(cell=>cell.type==='table-cell'));
        if(available.length){const adjust=edit('row-space','ปรับระยะใต้ข้อความทั้งแถว',()=>ask('ระยะใต้ข้อความในทุกเซลล์ของแถว',[
          {key:'row',label:'แถวในแม่แบบ',value:(row??available[0]).id,options:available.map((entry,index)=>[entry.id,String(index+1)])},
          {key:'padding',label:'ระยะใต้ข้อความ (มม.)',numeric:true}
        ],values=>{
          const amount=Number(values.padding);if(!Number.isFinite(amount)||amount<0)throw Error('ระยะต้องเป็นศูนย์หรือมากกว่า');
          const target=available.find(entry=>entry.id===values.row)!;
          const {definition}=applyStructureChange(draft.definition,{kind:'row-bottom-padding',at:target.ref,bottom:{value:amount,unit:'mm'}});
          const wrapper=paperNodes.get(target)?.closest('.definition-table');
          const rendered=wrapper?.querySelector('tr[data-row-ref="'+CSS.escape(refKey(target.ref))+'"]');
          const sheet=wrapper?.closest<HTMLElement>('.definition-sheet');
          if(!rendered||!sheet)throw Error('เลือกแถวที่ต้องการวัดบนกระดาษอีกครั้ง');
          lastRowAdjustment={definition,key:refKey(target.ref),before:structureMillimeters(rendered,sheet)};
          stageDefinition(definition,target.ref,'row-padding');
        },'ความสูงแถวปรับตามเนื้อหาและระยะในเซลล์',controls=>{
          const setCurrent=()=>{
            const target=available.find(entry=>entry.id===controls.get('row')!.value)!;
            const values=target.children.filter(child=>child.type==='table-cell').map(child=>{
              const bottom=child.node?.props?.padding?.bottom;
              return Math.round((bottom?lengthInPoints(bottom):defaultCellPadding)*25.4/72*100)/100;
            });
            const input=controls.get('padding') as HTMLInputElement;
            const mixed=values.some(value=>value!==values[0]);
            input.value=mixed?'':String(values[0]);
            input.placeholder=mixed?'หลายค่า · ใส่ค่าใหม่สำหรับทุกเซลล์':'';
            input.step='any';input.min='0';
          };
          if(row)controls.get('row')!.disabled=true;
          controls.get('row')!.addEventListener('change',setCurrent);setCurrent();
        }));
        q<HTMLButtonElement>('row-measure-edit').onclick=()=>adjust.click();
        }
      }
      const editRow=edit('row-break','การแบ่งหน้าแถว',()=>editTableRow(table,row));
      if(rows<=(table.node?.props?.headerRowCount??0)){
        editRow.disabled=true;editRow.title='ตารางนี้มีเฉพาะหัวตาราง';
      }
      const widthLabel=linkedGridFor(draft.definition,table.ref)?linkedColumnLabel:'ความกว้างคอลัมน์';
      edit('width',widthLabel,()=>editTableColumn(table,Math.max(0,column-1)));
      edit('cell-padding','ระยะขอบในเซลล์',()=>editTableCell(table,cell));
    }
    if(row)note('การแบ่งหน้า',
      rowNumber<=(table.node?.props?.headerRowCount??0)?'หัวตารางอยู่ด้วยกัน':
      row.node?.props?.allowBreak?'อนุญาตให้แบ่งแถวข้ามหน้า':'ย้ายทั้งแถวไปหน้าถัดไปเมื่อพื้นที่ไม่พอ');
    if(table.node?.props?.borderColor?.toUpperCase()==='FFFFFF')
      note('เส้นขอบสีขาว','ตารางนี้กำหนดเส้นขอบสีขาวไว้ กรอบสีเขียวอ่อนบนกระดาษช่วยให้เห็นโครงของตาราง');
    const rules=table.children.filter(child=>child.type==='row-group'||child.type==='repeat');
    if(rules.length)note('ตารางนี้มีแถววนซ้ำ',rules.map(rule=>rule.label).join(' · '));
    const padding=cell?.node?.props?.padding;
    if(cell){
      const values=paddingSides.map(side=>paddingNames[side]+' '+(padding?.[side]?displayLength(padding[side]):defaultCellPadding+' pt'));
      note('ระยะขอบในเซลล์',values.join(' · '));
    }
    if(cell&&cell!==item)navigate('เลือกเซลล์',cell);
    if(table!==item)navigate('เลือกตาราง',table);
  }
  if(isBandNode(item))note('แสดงบนหน้า',bandItemPages(item)==='last'?'หน้าสุดท้ายของ Section':bandItemPages(item)==='first'?'หน้าแรกของ Section':'ตามการตั้งค่าของ'+(item.ref.band==='header'?'หัวกระดาษ':'ท้ายกระดาษ'));
  if(item.type==='text-block'&&!item.node?.children?.length&&props?.heightMode==='fixed'&&props.height){
    const prior=props.height;
    note('ความสูงบล็อกเว้นระยะ',displayLength(prior));
    edit('height','ปรับความสูง',()=>ask('ปรับความสูงบล็อกเว้นระยะ',[
      {key:'height',label:'ความสูง ('+prior.unit+')',numeric:true,value:String(prior.value)},
    ],values=>{
      const value=Number(values.height);
      if(value!==prior.value)stage({kind:'spacer-height',at:item.ref,length:{unit:prior.unit,value}});
    }));
  }
  if(item.type==='line'){
    edit('stroke','ความยาวและความหนาเส้น',()=>ask('ความยาวและความหนาเส้น',[
      {key:'width',label:'ความยาว (pt)',numeric:true,value:props?.width?String(lengthInPoints(props.width)):''},
      {key:'thickness',label:'ความหนา (pt)',numeric:true,value:props?.thickness?String(lengthInPoints(props.thickness)):'0.5'},
      {key:'align',label:'จัดแนว',value:props?.align??'left',options:[['left','ชิดซ้าย'],['center','กึ่งกลาง'],['right','ชิดขวา']]}
    ],v=>stage({kind:'rule-geometry',at:item.ref,width:{unit:'pt',value:Number(v.width)},thickness:{unit:'pt',value:Number(v.thickness)},align:v.align as 'left'|'center'|'right'})));
    edit('before','ปรับระยะก่อนเส้น',()=>editLineSpacing(item,'before'));
    edit('after','ปรับระยะหลังเส้น',()=>editLineSpacing(item,'after'));
    const lengths=[props?.spaceBefore&&'ก่อนเส้น '+displayLength(props.spaceBefore),
      props?.spaceAfter&&'หลังเส้น '+displayLength(props.spaceAfter)].filter(Boolean);
    const chosen=spacing==='before'?props?.spaceBefore:spacing==='after'?props?.spaceAfter:undefined;
    if(chosen)note(spacing==='before'?'ช่องว่างก่อนเส้น':'ช่องว่างหลังเส้น','เส้นนี้กำหนดให้เว้น '+displayLength(chosen));
    if(lengths.length)note('ระยะที่ตั้งไว้กับเส้น',lengths.join(' · '));
    if(props?.color?.toUpperCase()==='FFFFFF')note('เส้นสีขาว','เส้นกลืนกับกระดาษ แต่ระยะเว้นก่อนหรือหลังเส้นยังมีผล');
  }
  const peers=item.parent?.children??[];
  const index=peers.indexOf(item);
  if(index>=0&&item.type!=='line'){
    for(const [neighbor,key,direction] of [[peers[index-1],'spaceAfter','ด้านบน'],[peers[index+1],'spaceBefore','ด้านล่าง']] as const){
      const length=neighbor?.type==='line'?neighbor.node?.props?.[key]:undefined;
      if(!length||length.value<=0)continue;
      note('ช่องว่าง'+direction,'เส้นที่อยู่ติดกันตั้งระยะเว้น '+displayLength(length));
      navigate('ไปยังเส้น'+direction,neighbor);
    }
  }
  const binding=item.inline?.type==='field-ref'&&item.inline.scope&&item.inline.key
    ?{scope:item.inline.scope,key:item.inline.key}:item.node?.type==='image'?item.node.props?.source:undefined;
  if(binding){
    const source=variableScopes(item).find(scope=>scope.scope===binding.scope);
    if(source)note('ผูกกับตัวแปร '+binding.key,source.label+' · ใส่ค่าตอนสร้างเอกสาร');
  }
  const text=lineage.find(current=>current.type==='text-block');
  const styleId=text?.node?.props?.textStyleId??(text?band?.band?.baseTextStyleId:undefined);
  const style=styleId?draft.definition.styles[styleId] as {lineHeightPt?:number}|undefined:undefined;
  if(style?.lineHeightPt)note('ระยะบรรทัดของข้อความ',style.lineHeightPt+' pt ตามสไตล์ข้อความ');
  if(item.type==='frame'){
    note('ความกว้างกรอบ',props?.width?displayLength(props.width):'ตามพื้นที่ที่วาง');
    if(props?.height)note('ความสูงคงที่',displayLength(props.height));
    else note('ความสูงกรอบ',props?.minHeight?'ตามข้อความ · ขั้นต่ำ '+displayLength(props.minHeight):'ตามข้อความ');
  }
  if(item.type==='columns'&&props?.gap)note('ช่องว่างระหว่างคอลัมน์',displayLength(props.gap));
  if(item===band&&band.band){
    const definition=band.band;
    const values=[definition.placement?.offset&&'จากขอบกระดาษ '+displayLength(definition.placement.offset),
      definition.sizing?.height&&'ความสูง '+displayLength(definition.sizing.height),
      definition.gap&&'เว้นถึงเนื้อหา '+displayLength(definition.gap)].filter(Boolean);
    if(values.length)note('ตำแหน่ง'+itemType(band),values.join(' · '));
  }
  if(item.type==='table-of-contents')note('สารบัญอัตโนมัติ','Engine ดึงข้อความและเลขหน้าจากหัวข้อที่กำหนดระดับสารบัญไว้');
  if(item.type==='section'){
    const margins=draft.definition.pageLayouts?.[item.sectionRef.current.pageLayoutId??draft.definition.book.defaultPageLayoutId]?.page.margin;
    if(margins){
      const values=(['top','right','bottom','left'] as const).flatMap((side,i)=>margins[side]?[[ 'บน','ขวา','ล่าง','ซ้าย'][i]+' '+displayLength(margins[side])]:[]);
      if(values.length)note('ระยะขอบกระดาษ',values.join(' · '));
    }
    note('เริ่มจากกระดาษ','คลิกกรอบตารางหรือแถบระยะเว้นเพื่อดูว่าเป็นของส่วนไหน');
  }
  if(!panel.childElementCount)note(itemType(item),'ดูตำแหน่งจากชื่อส่วนเหนือกระดาษ และคลิกรายการใกล้กันเพื่อดูระยะของส่วนนั้น');
}
const editorTitle=document.querySelector<HTMLElement>('.editor-title')!;
const titleSize=new ResizeObserver(()=>document.documentElement.style.setProperty('--editor-title-height',editorTitle.offsetHeight+'px'));
titleSize.observe(editorTitle);
function itemType(item:Outline){return item.type==='text-block'?'กล่องข้อความ':kinds[item.type]??item.type;}
const paperPathDetails=q<HTMLDetailsElement>('paper-path-full');
const paperPathSummary=q('paper-path-summary');
paperPathDetails.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||!paperPathDetails.open)return;
  event.preventDefault();
  paperPathDetails.open=false;
  paperPathSummary.focus({preventScroll:true});
});
function showInspectorCaption(item:Outline){
  const selected=q('paper-selection');
  const type=itemType(item);
  const hasType=item.label===type||item.label.startsWith(type+' ');
  selected.replaceChildren(element('span',hasType?item.label:type));
  if(!hasType)selected.append(document.createTextNode(item.label));
  selected.title=outlinePath(item);
  const current=q('paper-path-list').querySelector('[aria-current]');
  if(current)updatePlainText(current,hasType?item.label:type+' '+item.label);
}
function showPaperLocation(item:Outline){
  const path=q('paper-path'),near=q('paper-path-near'),full=q('paper-path-list'),order=q('paper-order');
  const selected=q('paper-selection');
  near.replaceChildren();full.replaceChildren();order.replaceChildren();
  const ancestors:Outline[]=[];
  for(let parent=item.parent;parent;parent=parent.parent)ancestors.unshift(parent);
  path.hidden=!ancestors.length;
  if(path.hidden)paperPathDetails.open=false;
  const label=(piece:Outline)=>{
    const type=itemType(piece);
    return piece.label===type||piece.label.startsWith(type+' ')?piece.label:type+' '+piece.label;
  };
  const addJump=(ancestor:Outline,list:HTMLElement)=>{
    const jump=button(label(ancestor),()=>{
      if(formatWorkspace&&ancestor.ref.formatId!==formatWorkspace.formatId)switchFormatWorkspace(ancestor);
      else select(ancestor,true);
      if(jump.isConnected)return;
      const next=[...list.querySelectorAll('button')].at(-1);
      (path.hidden?selected:next??paperPathSummary).focus({preventScroll:true});
      if(next&&list===full)scrollWithin(full,next);
    });
    jump.title=outlinePath(ancestor);
    const entry=element('li');
    entry.append(jump);list.append(entry);
  };
  if(ancestors.length){
    // A variable in a table already shows its text block in the full path.
    const end=item.inline&&item.parent?.type==='text-block'&&item.parent.parent?.type==='table-cell'?ancestors.length-1:ancestors.length;
    for(const ancestor of ancestors.slice(Math.max(0,end-2),end))addJump(ancestor,near);
    for(const ancestor of ancestors)addJump(ancestor,full);
    const entry=element('li'),current=element('span',label(item));
    current.setAttribute('aria-current','location');
    entry.append(current);full.append(entry);
  }
  showInspectorCaption(item);
  if(draft.readOnly){
    order.append(element('p','ดูโครงต้นฉบับ · เปิดฉบับแก้ไขเพื่อเปลี่ยนโครง'));
    return;
  }

  if(item.inline&&item.parent){
    const parent=item.parent;
    order.append(button('เลือก'+itemType(parent),()=>select(parent,true)),
      element('span','เลือกทั้งกล่องเพื่อย้ายหรือลบ'));
    return;
  }
  const ordered=item;
  const state=currentRowOrder(ordered)??structureOrder(draft.definition,ordered.ref,ownerHint(ordered));
  if(state?.ids.length===1&&state.up==='ถึงขอบเขตที่ย้ายได้แล้ว')return;
  if(item.type==='table-cell'&&item.parent){
    const row=item.parent;
    order.append(button('เลือก'+itemType(row),()=>select(row,true)),element('span','เซลล์อยู่กับแถว'));
    return;
  }
  if(!state){
    if(item.type==='format')order.append(element('p','จัดลำดับได้จากองค์ประกอบภายใน Format'));
    return;
  }
  const peers=ordered.parent?.children??roots;
  const peerLabel=(index:number)=>{
    const peer=peers.find(candidate=>candidate.id===state.ids[index]);
    return peer?(index+1)+'. '+peer.label:undefined;
  };
  const previous=peerLabel(state.index-1),next=peerLabel(state.index+1);
  order.append(element('strong','ลำดับ '+(state.index+1)+' จาก '+state.ids.length));
  const neighbors=[previous&&'ก่อนหน้า '+previous,next&&'ถัดไป '+next].filter(Boolean).join(' · ');
  if(neighbors){
    const detail=element('span',neighbors);detail.title=neighbors;order.append(detail);
  }
  const controls=element('div');
  for(const [delta,name,reason] of [[-1,'เลื่อนขึ้น',state.up],[1,'เลื่อนลง',state.down]] as const){
    const control=button(name,()=>{
      const keyboard=document.activeElement===control;
      tryStage({kind:'reorder',at:ordered.ref,delta});
      if(keyboard){
        const buttons=order.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
        const next=Array.from(buttons).find(candidate=>candidate.dataset.delta===String(delta))??buttons[0];
        next?.focus({preventScroll:true});
      }
    });
    control.dataset.delta=String(delta);
    control.title=reason||'สลับกับ '+(delta===-1?previous:next);
    control.disabled=Boolean(reason)||isSaving||hasConflict;
    controls.append(control);
  }
  if(state.up&&state.down){
    order.append(element('span',state.up));
    return;
  }
  order.append(controls);
}
function showColumnInsertActions(item:Outline){
  const controls=q('column-insert-options');
  let cell:Outline|undefined=item;
  while(cell&&cell.type!=='table-cell')cell=cell.parent;
  const target=paperAuthoring&&cell?cell.ref:undefined;
  const tile=q('add-table-column');
  const problem=target?tableColumnInsertProblem(draft.definition,target,ownerHint(cell)):undefined;
  const available=!!target&&!problem;
  if(!available&&tile.getAttribute('aria-pressed')==='true')cellAdd?.cancel();
  controls.hidden=!available;
  q('add-owner-caption').hidden=available;
  if(!available||!target)return;
  for(const side of ['before','after'] as const){
    const control=q<HTMLButtonElement>('insert-column-'+side);
    control.disabled=!canUsePaperCommands();
    control.onclick=()=>{
      if(canUsePaperCommands()&&finishPaperLiteral(true))
        tryStage({kind:'table-insert-column',at:target,side});
    };
  }
}
let inspectorKey:string|undefined;
let selectionCanCopyRow=false;
function showActions(item:Outline){
  const key=refKey(item.ref);
  if(key!==inspectorKey){
    inspectorKey=key;
    const panel=q('editor-properties-panel');
    if(panel.hasAttribute('data-drawer-open'))panel.querySelector('.inspector-scroll')!.scrollTop=0;
    if(!hasConflict)q<HTMLDetailsElement>('advanced-details').open=false;
  }
  showColumnInsertActions(item);
  if(caret?.item!==item)caret=undefined;
  updateTagTools(item);
  const actions=q('actions'),paperActions=q('paper-actions');
  actions.replaceChildren();paperActions.replaceChildren();
  showPaperLocation(item);
  showFrameInspector(item);
  showCellInspector(item);
  selectionCanCopyRow=false;
  if(draft.readOnly)return;
  const quick=element('div');
  quick.className='paper-quick-action';
  const additions=element('details');
  const list=element('div');list.className='paper-command-list';
  additions.append(element('summary','+ เพิ่ม'),list);
  const edits=element('div'),management=element('div');
  const priority=propertyOrder(item.type,draft.tableMeasurement);
  const primary:HTMLButtonElement[][]=priority.map(()=>[]);
  const add=(name:string,run:()=>void,kind:'add'|'edit'|'more'='edit',command?:PropertyCommand,short=name)=>{
    const rank=command?priority.indexOf(command):-1;
    const control=button(rank>=0?short:name.replace('เพิ่ม node','เพิ่มองค์ประกอบ'),()=>{
      additions.open=false;
      run();
    });
    if(rank>=0&&name!==short)control.title=name;
    if(command==='choose-column')control.className='choose-lane';
    control.disabled=isSaving||hasConflict;
    if(rank>=0)primary[rank].push(control);
    else (kind==='add'?list:kind==='edit'?edits:management).append(control);
    return control;
  };
  if(creationMode()){
    const part:Part=item.ref.formatId?'format-schema':item.ref.band?'band-schema':'section-schema';
    const owner=item.format?.label??item.format?.key??(item.ref.band?(item.ref.band==='header'?'หัวกระดาษ':'ท้ายกระดาษ'):item.sectionRef.current.label);
    add('นิยามตัวแปร',()=>void editPart(item.ref,part,'ตัวแปร · '+owner),'more');
  }
  function finish(){
    for(const layout of q('paper-layout-actions').querySelectorAll<HTMLButtonElement>('button')){
      const control=add(layout.textContent??'',()=>layout.click(),'edit',layout.dataset.propertyCommand as PropertyCommand);
      control.disabled||=layout.disabled;
      control.title=layout.title;
    }
    if(item.node&&item.parent?.type==='section'&&item.sectionRef.current.source.fragment?.rootIds.includes(item.id)&&
      item.node.props?.verticalAlign!=='bottom'){
      add(nativeLayout(item.sectionRef.current)?'เพิ่มคอลัมน์ด้านล่าง':'เพิ่มตารางไร้เส้น 50/50 ด้านล่าง',
        ()=>tryStage(layoutChange(item.parent!,{anchor:item.id,side:'after'})),'add');
    }
    if(!list.childElementCount&&item.parent){
      let destination:Outline|undefined=item.parent;
      while(destination&&!['section','area','format','header','footer','table','table-cell'].includes(destination.type))destination=destination.parent;
      if(destination){
        const parent=destination;
        add('ไปที่ '+itemType(parent)+' เพื่อเพิ่ม',()=>select(parent,true),'more');
      }
    }
    quick.append(...primary.flat());
    if(quick.childElementCount)paperActions.prepend(quick);
    if(list.childElementCount)paperActions.insertBefore(additions,paperActions.querySelector('.paper-remove'));
    if(edits.childElementCount){edits.className='property-edits';actions.append(edits);}
    if(management.childElementCount){management.className='property-management';actions.append(management);}
  }
  function addInlineContentEditor(){
    if(!creationMode()||!item.parent||(!item.ref.formatId&&!item.ref.band))return;
    const parent=item.parent;
    const {sectionId,formatId,band}=item.ref;
    add('เพิ่มหรือลบส่วนของข้อความ',()=>editPart({sectionId,formatId,band},
      band?'band':'format','แก้เนื้อหา · '+parent.label,parent.id));
  }
  if(item.inline?.type==='text'){
    add('แก้ข้อความ',()=>openInlineEditor(item),'edit','text');
    addInlineContentEditor();
    finish();return;
  }
  if(item.inline?.type==='field-ref'&&(paperAuthoring||creationMode())){
    add('เปลี่ยนตัวแปรที่ผูก',()=>askBinding(item),'edit','binding','เปลี่ยนตัวแปร');
    add('ลบแท็กนี้',()=>stage({kind:'remove-tag',at:item.ref}),'more');
    addInlineContentEditor();
    finish();return;
  }
  if(paperAuthoring&&!compactWorkbench.matches&&!sampleView&&(item.type==='table-cell'||bodyLane(item))&&singleParagraph(item)){
    add('แก้ข้อความ',()=>{if(!editInside.hidden)editInside.click();},'edit','text');
  }
  if(item.type==='column'&&(item.ref.band||bodyLane(item))){
    const at=item.ref;
    const weights=item.parent!.node!.columns!.map(column=>column.weight??1);
    const index=Number(at.part!.slice(7));
    add('ปรับสัดส่วน · '+columnShares(weights)[index],()=>askColumnWeight(item),'edit','resize-column');
    add('+ คอลัมน์ซ้าย',()=>tryStage({kind:'layout-column',at,action:'add-before'}),'add');
    add('+ คอลัมน์ขวา',()=>tryStage({kind:'layout-column',at,action:'add-after'}),'add');
  }
  if(item.type==='columns'&&item.node?.columns){
    const shares=columnShares(item.node.columns.map(column=>column.weight??1));
    for(const lane of item.children)if(lane.type==='column'){
      const index=Number(lane.ref.part!.slice(7));
      add(lane.label+' · '+shares[index],()=>select(lane,true),'edit','choose-column');
    }
  }
  if(item.type==='table-row'&&paperAuthoring&&canCopyPaperRow(item)){
    selectionCanCopyRow=true;
    add('ทำสำเนาทั้งแถว',()=>tryStage({kind:'duplicate-row',at:item.ref}),'edit','copy-row');
  }
  if(item.ref.part){finish();return;}
  const at=item.ref;
  if(item.type==='section')add('+ เพิ่ม Section',addSection,'add');
  if(item.type==='section'||(item.type==='table-cell'&&!at.formatId&&!at.band)){
    add('+ เพิ่ม Area',()=>askArea(at),'add');
  }
  if(item.type==='section'){
    add(item.sectionRef.current.bodySideBorders?'เอากรอบข้างเนื้อหาออก':'ตีกรอบข้างเนื้อหาทุกหน้า',()=>stage({kind:'side-frame',at,enabled:!item.sectionRef.current.bodySideBorders}));
    add('ขนาดกระดาษและระยะขอบ',()=>paperSettings(item),'edit','paper','ตั้งกระดาษ');
    for(const band of ['header','footer'] as const)if(!item.sectionRef.current[band])add(band==='header'?'+ เพิ่มหัวกระดาษ':'+ เพิ่มท้ายกระดาษ',()=>stageDefinition(addBand(draft.definition,at,band),{sectionId:at.sectionId,band},'band'),'add');
  }
  if(!at.band&&!at.formatId&&item.node&&['area','text-block','line','image'].includes(item.type)&&item.sectionRef.current.source.fragment?.rootIds.includes(item.node.id)){
    add('ย้ายไปหัวหรือท้ายกระดาษ',()=>moveToBand(at));
  }
  if(item.parent?.node?.props?.rowSpan===2&&(item.parent.node.props.colSpan??1)===1&&item.parent.node.childIds?.[0]!==item.id)
    add('แบ่งเซลล์ก่อนชิ้นงานนี้',()=>stage({kind:'split-cell-at-content',at}));
  if(item.type==='text-block'&&at.band&&item.parent?.type==='table-cell')
    add(item.node?.props?.outline?'เอากรอบข้อความออก':'ตีกรอบข้อความ',()=>stage({kind:'cell-outline',at,enabled:!item.node?.props?.outline}));
  if(item.type==='area')add('+ เพิ่ม Format',()=>askFormat(item),'add','add-format');
  const options=nodeOptions(item);
  if(options.length)add('+ เพิ่ม node',()=>chooseNode(item,options),'add');
  if(creationMode()&&item.type==='text-block')add('ผูกตัวแปร',()=>askBinding(item));
  if(creationMode()&&item.node&&item.parent){
    const parent=item.parent, choices=nodeOptions(parent);
    if(choices.length){
      add('+ แทรกก่อน',()=>chooseNode(parent,choices,{anchor:item.id,side:'before'}),'add');
      add('+ แทรกหลัง',()=>chooseNode(parent,choices,{anchor:item.id,side:'after'}),'add');
    }
  }
  if(isBandNode(item))quick.append(add('แสดงบนหน้า · '+({first:'หน้าแรก',last:'หน้าสุดท้าย',all:'ทุกหน้า'}[bandItemPages(item)]),()=>editBandItemPages(item)));
  if(item.type==='header'||item.type==='footer'){
    quick.append(add('ขนาดและระยะของแถบ',()=>bandSettings(item),'edit','band','ขนาดและระยะ'));
    add('+ เพิ่มเลขหน้า',()=>ask('เพิ่มเลขหน้า',[{key:'field',label:'ชนิด',options:[['current','เลขหน้าปัจจุบัน'],['total','จำนวนหน้าทั้งหมด'],['sectionTotal','จำนวนหน้าของ Section']]}],
      v=>stage({kind:'node',at,type:'page-field',pageField:v.field as 'current'|'total'|'sectionTotal'})),'add');
  }
  if(item.type==='text-block'){
    const editable=item.children.filter(child=>child.inline?.type==='text');
    if(editable.length===1)add('แก้ข้อความ',()=>openInlineEditor(editable[0]),'edit','text');
    else if(paperAuthoring&&!sampleView&&!item.children.length&&editableParagraph(item))
      add('แก้ข้อความ',()=>focusPaperParagraph(item),'edit','text');
  }
  const plainRows=item.type==='table'&&(!!windowGrid(draft.definition,at)||canAddPlainRows(draft.definition,at));
  if(item.type==='table'&&!plainRows&&creationMode()&&at.formatId){
    add('จัดแถวและกฎการวนใน Format',()=>editPart({sectionId:at.sectionId,formatId:at.formatId},'format','จัดแถว · '+item.label,item.id),'add');
  }
  if(plainRows){
    add('+ เพิ่มแถว',()=>tryStage({kind:'node',at,type:'table-row'}),'add','add-row');
    add('+ เพิ่ม Row Group',()=>{
      const sources=groupSources(draft.definition,at);
      if(!sources.length){status.textContent='ตารางนี้ต้องมีตัวแปรรายการกลุ่มและรายการสมาชิกที่ประกาศไว้ก่อน';return;}
      ask('สร้าง Row Group',[{key:'source',label:'ตัวแปรกลุ่ม → รายการสมาชิก',
        options:sources.map((x,i)=>[String(i),x.scope+': '+x.key+'[] › '+x.member+'[]'])}],
        v=>stage({kind:'group',at,...sources[Number(v.source)]}),
        'เพิ่มแถวเริ่มกลุ่ม แถวสมาชิก และแถวกรณีไม่มีสมาชิกเป็นชุดเดียวกัน');
    });
  }
  if(['text-block','image','line'].includes(item.type)){
    add('จัดแนวนอน',()=>ask('จัดแนวนอน',[{key:'align',label:'ตำแหน่งในพื้นที่',options:[['left','ชิดซ้าย'],['center','กึ่งกลาง'],['right','ชิดขวา']],value:item.node?.props?.textAlign??item.node?.props?.align??'left'}],
      v=>stage({kind:'horizontal-align',at,align:v.align as 'left'|'center'|'right'})),'edit','align');
  }
  if(item.type==='text-block'&&item.node?.props?.textStyleId){
    const style=draft.definition.styles[item.node.props.textStyleId] as {fontSize:Length;lineHeightPt:number;font?:{weight:number}};
    add('ขนาดข้อความและระยะบรรทัด',()=>ask('ขนาดข้อความและระยะบรรทัด',[
      {key:'size',label:'ขนาดอักษร (pt)',numeric:true,value:String(lengthInPoints(style.fontSize))},
      {key:'leading',label:'ระยะบรรทัด (pt)',numeric:true,value:String(style.lineHeightPt)},
      {key:'bold',label:'น้ำหนัก',options:[['normal','ปกติ'],['bold','หนา']],value:(style.font?.weight??400)>=700?'bold':'normal'}
    ],v=>stage({kind:'block-metrics',at,size:Number(v.size),leading:Number(v.leading),bold:v.bold==='bold'}),'ใช้กับกล่องนี้'),'edit','metrics','ขนาดและระยะบรรทัด');
    const parts=item.node.children??[];
    if(at.band&&parts.every(c=>['text','line-break'].includes(c.type)&&!c.styleOverride&&!c.textStyleId)){
      add('แก้ข้อความหลายบรรทัด',()=>ask('แก้ข้อความหลายบรรทัด',[{key:'text',label:'ข้อความ',multiline:true,value:parts.map(c=>c.type==='line-break'?'\n':c.text).join('')}],v=>{
        const next:Inline[]=[];
        for(const [i,line] of v.text.split(/\r?\n/).entries()){
          if(i)next.push({id:crypto.randomUUID(),type:'line-break'});if(line)next.push({id:crypto.randomUUID(),type:'text',text:line});
        }
        stage({kind:'paragraph-parts',at,parts:next});
      }));
    }
  }
  if(item.type==='text-block'&&item.node?.children?.some((c,i,all)=>c.type==='field-ref'&&i>0&&all[i-1].type!=='line-break')){
    add('ขึ้นบรรทัดใหม่ก่อนตัวแปร',()=>{
      const parts=[...item.node!.children!],index=parts.findIndex((c,i)=>c.type==='field-ref'&&i>0&&parts[i-1].type!=='line-break');
      parts.splice(index,0,{id:crypto.randomUUID(),type:'line-break'});
      stage({kind:'paragraph-parts',at,parts});
    });
  }
  if(item.type==='text-block'&&['format','section','header','footer'].includes(item.parent?.type??'')&&item.node?.children?.some(c=>c.type==='field-ref')){
    add('แยกป้ายกับค่าลงตาราง',()=>ask('แยกป้ายกับค่าลงตาราง',[
      {key:'labelWidth',label:'ความกว้างช่องป้าย (pt)',numeric:true},{key:'tableWidth',label:'ความกว้างทั้งตาราง (pt)',numeric:true}
    ],v=>stage({kind:'label-value-table',at,labelWidth:Number(v.labelWidth),tableWidth:Number(v.tableWidth)})));
  }
  if(item.type==='table'&&!at.band&&item.node?.props?.headerRowCount===1){
    const enabled=item.node.props.repeatHeaderRows===true;
    add(enabled?'แสดงหัวตารางเฉพาะหน้าแรก':'แสดงหัวตารางซ้ำเมื่อขึ้นหน้าใหม่',()=>stage({kind:'repeat-heading',at,enabled:!enabled}));
  }
  if(item.type==='table'){
    quick.append(add('เส้นขอบตาราง',()=>{
      const captions:Record<TableEdge,string>={top:'ขอบบน',right:'ขอบขวา',bottom:'ขอบล่าง',left:'ขอบซ้าย',insideHorizontal:'เส้นแบ่งแถว',insideVertical:'เส้นแบ่งคอลัมน์',headerBottom:'เส้นใต้หัวตาราง'};
      const options:[string,string][]=[['','ตามค่าของตาราง'],['single','เส้นทึบ'],['none','ไม่มีเส้น'],['dashed','เส้นประ'],['dotted','เส้นจุด'],['double','เส้นคู่'],['dashSmallGap','เส้นประถี่'],['thickThinWideGap','เส้นหนาคู่เส้นบาง']];
      const fields=tableEdges.flatMap<FormField>(key=>{
        const stroke=item.node?.props?.borders?.[key];
        return [
          {key,label:captions[key],options:options.map(([v,t])=>[v||'inherit',t]),value:stroke?.style??'inherit'},
          {key:'width-'+key,label:'หนา (pt)',numeric:true,value:stroke?.width?String(+points(stroke.width).toFixed(6)):''}
        ];
      });
      ask('เส้นขอบตาราง',fields,values=>{
        const styles:Partial<Record<TableEdge,StrokeStyle|'inherit'>>={};
        const widths:Partial<Record<TableEdge,number|null>>={};
        for(const side of tableEdges){
          styles[side]=values[side] as StrokeStyle|'inherit';
          const key='width-'+side;
          if(values[key]!==fields.find(field=>field.key===key)?.value)widths[side]=values[key]?Number(values[key]):null;
        }
        stage({kind:'table-edges',at,styles,widths});
      },'เว้นว่างเพื่อใช้ความหนาตามตาราง หรือกำหนด 0.25–12 pt ทีละ 0.125 pt',controls=>{
        for(const side of tableEdges){
          const width=controls.get('width-'+side) as HTMLInputElement;
          width.required=false;width.min='0.25';width.max='12';width.step='0.125';width.placeholder='ตามตาราง';
          width.setAttribute('aria-label','ความหนา'+captions[side]+' (pt)');
          const label=controls.get(side)!.parentElement!,row=element('div');
          row.style.cssText='display:grid;grid-template-columns:minmax(0,1fr) 105px;gap:10px';
          label.before(row);row.append(label,width.parentElement!);
        }
      });
    },'edit','borders'));
  }
  if(item.type==='table-cell'){
    const options=memberSpanOptions(draft.definition,at);
    if(options){
      if(options.length)quick.append(add('ผสานในแถว',()=>ask('ผสานเซลล์ในแถวรายละเอียด',
        [{key:'through',label:'ช่วงที่ผสาน',options}],
        values=>stage({kind:'merge',at,through:Number(values.through)}),
        'ใช้กับทุกแถวรายละเอียดของกลุ่มนี้ เนื้อหาจะเรียงต่อกันในช่องซ้ายสุด')));
      if((item.node?.props?.colSpan??1)>1)quick.append(add('แยกเซลล์',()=>tryStage({kind:'split',at})));
    }else{
      add('ผสานกับเซลล์ขวา',()=>tryStage({kind:'merge',at}));
      add('ผสานกับเซลล์ล่าง',()=>tryStage({kind:'merge-down',at}));
      add('แยกเซลล์',()=>tryStage({kind:'split',at}));
    }
  }
  const targets=destinations(item);
  if(targets.length){
    add('ย้ายไป…',()=>{
      ask('ย้าย '+item.label,[{key:'target',label:'ตำแหน่งใหม่',options:targets.map(x=>[refKey(x.ref),outlinePath(x)])}],
        v=>stage({kind:'move',at,to:outlines.get(v.target)!.ref}));
    },'more');
  }
  if(item.type==='section'&&sectionPublicationEnabled)add('เผยแพร่เวอร์ชันใหม่',()=>{
    ask('เผยแพร่เวอร์ชันใหม่',[],()=>{void publishSectionBackground();});
  });
  if(item.type==='section'&&sectionBackgroundEnabled)add('พื้นหลังกระดาษ',()=>void editSectionBackground(item));
  if(creationMode()){
    const part=(key:Part,label:string)=>add(label,()=>editPart(at,key,label),'edit',key==='format'||key==='band'?'format':undefined,key==='band'?'แก้รูปแบบ':'แก้ Format');
    if(item.type==='section'){part('globalSchema','ตัวแปรทั้งเอกสาร');part('section-schema','ตัวแปรของ Section');part('styles','สไตล์เอกสาร');part('section-settings','กฎของ Section');}
    if(!at.formatId&&!at.band&&(item.node||item.type==='section')&&item.sectionRef.canEditContent()){
      if(item.type==='section')part('section-content','จัดเนื้อหาและสไตล์ของ Section');
      if(item.node)add('แก้รูปแบบรายการนี้',()=>editPart({sectionId:at.sectionId},'section-content','แก้รูปแบบ · '+item.label,item.id),'edit','format','แก้รูปแบบ');
    }
    if(item.type==='format')part('format','จัดเนื้อหา ตัวแปร และการวนแถว');
    if(item.type==='header'||item.type==='footer')part('band','จัดเนื้อหาและรูปแบบหัว–ท้าย');
    if(item.node&&at.formatId)add('แก้รูปแบบรายการนี้',()=>editPart({sectionId:at.sectionId,formatId:at.formatId},'format','แก้รูปแบบ · '+item.label,item.id),'edit','format','แก้รูปแบบ');
    if(item.type==='frame'&&at.band)add('แก้รูปแบบรายการนี้',focusFrameInspector,'edit','format','แก้รูปแบบ');
    else if(item.node&&at.band)add('แก้รูปแบบรายการนี้',()=>editPart({sectionId:at.sectionId,band:at.band},'band','แก้รูปแบบ · '+item.label,item.id),'edit','format','แก้รูปแบบ');
  }
  if(item.type!=='table-cell'){
    const label='ลบ '+itemType(item);
    const remove=()=>ask(label+' · '+item.label,[],()=>stage({kind:'delete',at}),
      outlinePath(item)+(item.children.length?' · รายการย่อยจะถูกลบด้วย':'')+' · ย้อนกลับได้ก่อนบันทึก');
    const locked=item.type==='section'&&roots.length===1;
    if(!locked){
      const direct=button('ลบ',remove);
      direct.className='paper-remove';
      direct.setAttribute('aria-label',label);
      direct.title=label;
      direct.disabled=isSaving||hasConflict;
      paperActions.append(direct);
    }
  }
  finish();
}
const inlineEditor=q<HTMLFormElement>('inline-editor'), inlineInput=q<HTMLInputElement>('inline-value');
const paperContext=element('section');
paperContext.id='paper-pick-context';
paperContext.className='paper-pick-context';
paperContext.dataset.paperContext='';
paperContext.setAttribute('aria-label','คำสั่งตรงตำแหน่งที่เลือก');
paperContext.hidden=true;
q('editor-paper-panel').append(paperContext);
const paperContextToggle=button('คำสั่ง',()=>{
  if(!paperContext.hidden&&paperContextTrigger===paperContextToggle){
    closePaperContext(true);return;
  }
  const item=selection,control=item&&paperNodes.get(item);
  if(!item||!control||!canUsePaperCommands())return;
  scrollWithin(paper.parentElement!,control);
  openPaperContext(item,control,paperContextToggle);
});
paperContextToggle.hidden=!paperAuthoring;
paperContextToggle.disabled=true;
paperContextToggle.setAttribute('aria-label','คำสั่งชิ้นที่เลือก');
paperContextToggle.setAttribute('aria-controls',paperContext.id);
paperContextToggle.setAttribute('aria-expanded','false');
q('paper-aids').after(paperContextToggle);
let paperContextAnchor:HTMLElement|undefined;
let paperContextTrigger:HTMLElement|undefined;
function refreshPaperContextToggle(){
  paperContextToggle.disabled=!paperAuthoring||!selection||!paperNodes.get(selection)?.isConnected||
    ['line-break','system-page-field'].includes(selection.type)||!canUsePaperCommands();
  if(paperContextToggle.disabled)closePaperContext();
}
function closePaperContext(restoreFocus=false){
  if(paperContext.hidden)return;
  paperContext.hidden=true;
  paperContextTrigger?.setAttribute('aria-expanded','false');
  if(restoreFocus)paperContextTrigger?.focus({preventScroll:true});
  paperContextAnchor=undefined;
  paperContextTrigger=undefined;
}
function positionPaperContext(){
  if(paperContext.hidden)return;
  const page=paper.parentElement!.getBoundingClientRect(),control=paperContextAnchor;
  if(!control?.isConnected||page.width<=12||page.height<=24){
    closePaperContext();return;
  }
  const marker=control.getBoundingClientRect();
  if(!marker.width||!marker.height||marker.bottom<=page.top||marker.top>=page.bottom||marker.right<=page.left||marker.left>=page.right){
    closePaperContext();return;
  }
  const gap=6;
  paperContext.style.setProperty('--paper-context-width',Math.floor(page.width-2*gap)+'px');
  paperContext.style.setProperty('--paper-context-height',Math.floor(page.height/2-gap)+'px');
  const width=paperContext.offsetWidth,height=paperContext.offsetHeight;
  const minLeft=page.left+gap,maxLeft=page.right-width-gap,minTop=page.top+gap,maxTop=page.bottom-height-gap;
  const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(value,max));
  const frame=(control.matches('.definition-band-hit')?control.closest('.definition-band'):paperFrame(control))??control;
  const target=frame.getBoundingClientRect();
  const nearLeft=clamp(marker.left,minLeft,maxLeft),nearTop=clamp(marker.top,minTop,maxTop);
  const positions=[
    [nearLeft,target.bottom+gap],[nearLeft,target.top-height-gap],
    [target.right+gap,nearTop],[target.left-width-gap,nearTop],
  ];
  const clear=positions.find(([x,y])=>x>=minLeft&&x<=maxLeft&&y>=minTop&&y<=maxTop);
  const centerX=marker.left+marker.width/2,centerY=marker.top+marker.height/2;
  const fallbackLeft=centerX<page.left+page.width/2?maxLeft:minLeft;
  const markerNearTop=centerY<page.top+page.height/2;
  const overlapsMarker=centerX>=fallbackLeft&&centerX<=fallbackLeft+width;
  let fallbackTop=markerNearTop?minTop:maxTop;
  if(overlapsMarker)fallbackTop=markerNearTop?maxTop:minTop;
  const [left,top]=clear??[fallbackLeft,fallbackTop];
  paperContext.style.left=left+'px';paperContext.style.top=top+'px';
}
function openPaperContext(item:Outline,control:HTMLElement,trigger=control){
  if(!canUsePaperCommands()||!control.isConnected)return;
  const caption=element('div');
  caption.className='paper-context-caption';
  const wording=element('div',item.inline?.type==='field-ref'?'ช่องข้อมูลที่เลือก':itemType(item));
  if(item.inline?.type==='field-ref')wording.append(element('code',item.inline.key??''));
  const close=button('×',()=>closePaperContext(true));
  close.setAttribute('aria-label','ปิดคำสั่งบนกระดาษ');
  caption.append(wording,close);
  const list=element('div');list.className='paper-context-options';
  const labels=new Set<string>();
  const commands=(selector:string)=>Array.from(document.querySelectorAll<HTMLButtonElement>(selector));
  function appendControls(controls:HTMLButtonElement[]){
    for(const source of controls){
      const label=source.textContent?.trim();
      if(!label||source.disabled||source.hidden||labels.has(label))continue;
      labels.add(label);
      const action=button(label,()=>{closePaperContext();source.click();});
      action.dataset.contextAction='';action.title=source.title;
      list.append(action);
    }
  }
  if(item.type==='area'){
    for(const format of item.children.filter(child=>child.format?.ownerAreaId===item.node?.props?.areaId)){
      const enter=button(format.label,()=>{closePaperContext();switchFormatWorkspace(format);});
      enter.dataset.contextAction='';enter.dataset.contextFormat=format.ref.formatId;
      list.append(enter);
    }
    appendControls(commands('#paper-actions details:first-of-type .paper-command-list button'));
  }else if(item.inline?.type==='field-ref'){
    appendControls(commands('#paper-actions .paper-quick-action button'));
    const details=button('ดูตัวแปรในคุณสมบัติ',()=>{
      closePaperContext();
      q('item-view').click();
      setBuildPanel('properties');
      q('binding-name').focus({preventScroll:true});
    });
    details.dataset.contextAction='';list.append(details);
  }else{
    appendControls(commands('#paper-actions .paper-quick-action button'));
    appendControls(commands('#paper-order button'));
    appendControls(commands('#paper-actions details:first-of-type .paper-command-list button'));
    if(item.type==='column'&&!columnEdit.hidden)appendControls([columnEdit]);
    if(!list.childElementCount)appendControls(commands('#actions .property-edits button'));
    if(item.type==='frame'&&!list.childElementCount&&!frameInspector.hidden){
      const frame=button('แก้รูปแบบกรอบ',()=>{closePaperContext();focusFrameInspector();});
      frame.dataset.contextAction='';list.append(frame);
    }
    const frame=item.type==='frame'||(item.type==='text-block'&&item.node?.props?.outline)
      ?control.closest<HTMLElement>(paperFrameSelector):null;
    if(frameResize&&frame&&editableFrameSource(frame)){
      const resize=button('ปรับขนาดบนกระดาษ',()=>{closePaperContext();frameResize.open(frame);});
      resize.dataset.contextAction='';list.prepend(resize);
    }
  }
  if(!list.childElementCount)return;
  closePaperContext();
  layerMenu.hidden=true;layerChoice.setAttribute('aria-expanded','false');
  columnMenu.hidden=true;columnEdit.setAttribute('aria-expanded','false');
  paperContext.replaceChildren(caption,list);
  paperContextAnchor=control;
  paperContextTrigger=trigger;
  trigger.setAttribute('aria-controls',paperContext.id);
  trigger.setAttribute('aria-expanded','true');
  paperContext.hidden=false;
  positionPaperContext();
  if(!paperContext.hidden)list.querySelector<HTMLButtonElement>('button')?.focus({preventScroll:true});
}
document.addEventListener('pointerdown',event=>{
  if(!paperContext.hidden&&event.target instanceof Node&&!paperContext.contains(event.target)&&!paperContextTrigger?.contains(event.target))closePaperContext();
});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!paperContext.hidden){event.preventDefault();closePaperContext(true);}
});
paper.parentElement!.addEventListener('scroll',positionPaperContext,{passive:true});
window.addEventListener('resize',positionPaperContext);
type PaperLiteralEdit={
  item:Outline;control:HTMLElement;original:Node[];label:string|null;
  listeners:AbortController;composing:boolean;pointerOutside:boolean;typed:LocalTextChunk[];
};
let literalEdit:PaperLiteralEdit|undefined;
const literalActions=element('div');
literalActions.className='paper-literal-actions';
literalActions.setAttribute('role','group');
literalActions.setAttribute('aria-label','แก้ข้อความบนกระดาษ');
literalActions.hidden=true;
const applyLiteral=button('ใช้ข้อความ',()=>finishPaperLiteral(true,true));
applyLiteral.dataset.literalApply='';
const cancelLiteral=button('ยกเลิก',()=>finishPaperLiteral(false,true));
cancelLiteral.dataset.literalCancel='';
const literalWidth=element('span');
literalWidth.hidden=true;
literalActions.append(applyLiteral,cancelLiteral,literalWidth);
function showLiteralWidth(edit:PaperLiteralEdit){
  literalWidth.hidden=true;
  const session=paged,control=edit.control,text=control.textContent;
  if(!sharedText||!sharedFont||!session||!canOpenPreviewRows(session)||!previewViewEnabled||edit.composing||
    !text?.trim()||text.length>8192||!control.closest('tr[data-authored-row]'))return;
  const {revision}=session.page.draft;
  const current=()=>literalEdit===edit&&!edit.composing&&session===paged&&revision===session.page.draft.revision&&
    text===control.textContent&&!accessLost&&!readLost&&!editorSession&&!hasConflict&&!showingPreview;
  if(!current())return;
  const binding=literalFont(edit.item.parent?.node,draft.definition.styles,sharedFont);
  if(binding)sharedText.measure(session.page.draft,binding,text,(pt:number)=>{
    if(!current())return;
    literalWidth.textContent='กว้าง '+(pt*25.4/72).toFixed(1)+' มม.';
    literalWidth.hidden=false;
    positionLiteralActions();
  });
}
literalActions.addEventListener('pointerdown',event=>event.preventDefault());
q('editor-paper-panel').append(literalActions);
function positionLiteralActions(){
  if(!literalEdit?.control.isConnected)return;
  const ink=literalEdit.control.getBoundingClientRect(),workspace=paper.parentElement!.getBoundingClientRect();
  const width=literalActions.offsetWidth,height=literalActions.offsetHeight;
  const below=ink.bottom+5;
  literalActions.style.left=Math.min(workspace.right-width-5,Math.max(workspace.left+5,ink.left))+'px';
  literalActions.style.top=(below+height<=workspace.bottom?below:Math.max(workspace.top+4,ink.top-height-5))+'px';
}
paper.parentElement!.addEventListener('scroll',positionLiteralActions,{passive:true});
window.addEventListener('resize',positionLiteralActions);
function pendingLiteralText(){
  if(!literalEdit)return;
  const text=literalEdit.control.textContent??'';
  return text===literalEdit.item.inline?.text?undefined:text;
}
function confirmLiteralNavigation(event:BeforeUnloadEvent){
  if(pendingLiteralText()!==undefined){
    event.preventDefault();event.returnValue='';
  }
}
function finishPaperLiteral(apply:boolean,focus=false){
  const current=literalEdit;
  if(!current)return true;
  const {item,control,original,label,listeners}=current;
  let change:ReturnType<typeof applyStructureChange>|undefined;
  const text=control.textContent??'';
  if(apply&&text!==item.inline?.text){
    if(current.composing||(!paged&&!canUsePaperCommands()))return false;
    try{
      if(paged&&item.inline?.type==='text'){
        if(!text.trim())throw Error('กรอกข้อความก่อนยืนยัน');
        previewPreload.clear();
        paged.record(item.ref,item.inline.text??'',text);
        item.inline.text=text;
        item.label=text;
        if(item===selection)showInspectorCaption(item);
      }else change=applyStructureChange(draft.definition,{kind:'inline-text',at:item.ref,text});
    }
    catch(error){
      status.textContent=error instanceof Error?error.message:'แก้ข้อความไม่สำเร็จ';
      if(focus)control.focus({preventScroll:true});
      return false;
    }
  }
  literalEdit=undefined;
  listeners.abort();
  window.removeEventListener('beforeunload',confirmLiteralNavigation);
  literalActions.hidden=true;
  control.removeAttribute('contenteditable');
  control.removeAttribute('data-paper-literal-edit');
  control.setAttribute('role','button');
  if(label)control.setAttribute('aria-label',label);
  else control.removeAttribute('aria-label');
  control.replaceChildren(...original);
  if(paged){
    control.textContent=item.inline?.text??'';
    control.setAttribute('aria-label','แก้ข้อความ '+control.textContent);
    refreshDraftControls();
  }
  if(change){
    if(current.typed.length){
      const key=refKey(item.ref);
      localParagraphInput.set(key,[...(localParagraphInput.get(key)??[]),...current.typed]);
    }
    stageDefinition(change.definition,change.selection,'inline-text');
  }
  if(focus){
    const selected=outlines.get(refKey(item.ref));
    (selected&&paperNodes.get(selected)||control).focus({preventScroll:true});
  }
  return true;
}
function beginPaperLiteral(item:Outline,control:HTMLElement,point?:MouseEvent){
  if(control.matches('button')||control.dataset.authorInline!=='text'||!control.isConnected)return false;
  if(literalEdit?.control===control)return true;
  const rangeAtPoint=(document as Document & {caretRangeFromPoint?:(x:number,y:number)=>Range|null}).caretRangeFromPoint;
  const clicked=point&&point.detail>0?rangeAtPoint?.call(document,point.clientX,point.clientY):null;
  const cursor=clicked&&control.contains(clicked.startContainer)?clicked:null;
  const edit:PaperLiteralEdit={
    item,control,original:Array.from(control.childNodes,node=>node.cloneNode(true)),
    label:control.getAttribute('aria-label'),listeners:new AbortController(),composing:false,pointerOutside:false,typed:[],
  };
  literalEdit=edit;
  const {signal}=edit.listeners;
  trackParagraphInput(control,item.ref,{chunks:edit.typed,signal});
  control.dataset.paperLiteralEdit='';
  control.setAttribute('contenteditable','plaintext-only');
  control.setAttribute('role','textbox');
  control.setAttribute('aria-label','ข้อความบนกระดาษ');
  literalActions.hidden=false;
  showLiteralWidth(edit);
  control.focus({preventScroll:true});
  const activeRange=cursor??document.createRange();
  if(!cursor){activeRange.selectNodeContents(control);activeRange.collapse(false);}
  const wordSelection=window.getSelection();
  wordSelection?.removeAllRanges();wordSelection?.addRange(activeRange);
  positionLiteralActions();
  window.addEventListener('beforeunload',confirmLiteralNavigation);
  control.addEventListener('input',positionLiteralActions,{signal});
  if(paged)control.addEventListener('input',()=>{previewPreload.clear();refreshDraftControls();showLiteralWidth(edit);},{signal});
  control.addEventListener('compositionstart',()=>{edit.composing=true;literalWidth.hidden=true;},{signal});
  control.addEventListener('compositionend',()=>{edit.composing=false;positionLiteralActions();showLiteralWidth(edit);},{signal});
  control.addEventListener('keydown',event=>{
    if(event.isComposing||edit.composing||event.keyCode===229)return;
    if(event.key==='Enter'||event.key==='Escape'){
      event.preventDefault();event.stopPropagation();finishPaperLiteral(event.key==='Enter',true);
    }
  },{signal});
  control.addEventListener('beforeinput',event=>{
    if(!edit.composing&&(event.inputType==='insertParagraph'||event.inputType==='insertLineBreak'))event.preventDefault();
  },{signal});
  control.addEventListener('paste',event=>{
    event.preventDefault();
    const selection=window.getSelection(),range=selection?.rangeCount?selection.getRangeAt(0):undefined;
    if(!range||!control.contains(range.commonAncestorContainer))return;
    const text=event.clipboardData?.getData('text/plain').replace(/\r?\n/g,' ')??'';
    if(!text)return;
    const node=document.createTextNode(text);
    range.deleteContents();range.insertNode(node);range.setStartAfter(node);range.collapse(true);
    selection?.removeAllRanges();selection?.addRange(range);positionLiteralActions();showLiteralWidth(edit);
  },{signal});
  document.addEventListener('pointerdown',event=>{
    edit.pointerOutside=event.target instanceof Node&&!control.contains(event.target)&&!literalActions.contains(event.target);
  },{signal,capture:true});
  control.addEventListener('blur',()=>{
    const complete=()=>setTimeout(()=>{
      if(literalEdit!==edit||edit.composing||control.contains(document.activeElement)||literalActions.contains(document.activeElement))return;
      finishPaperLiteral(true);
    },0);
    if(edit.pointerOutside)document.addEventListener('pointerup',complete,{signal,once:true,capture:true});
    else complete();
  },{signal});
  return true;
}
let inlineTarget:Outline|undefined;
function closeInlineEditor(){
  inlineTarget=undefined;inlineEditor.hidden=true;q('inline-error').textContent='';
}
function openInlineEditor(item:Outline,source?:HTMLElement,point?:MouseEvent){
  if(item.inline?.type!=='text'||isSaving||hasConflict||draft.readOnly)return;
  const parent=editableParagraph(item);
  const printed=source??paperNodes.get(item);
  const block=printed?.closest<HTMLElement>('.definition-text');
  if(paperAuthoring&&canUsePaperCommands()&&!sampleView&&parent&&printed&&block?.querySelector('.paper-paragraph-display')){
    const index=parent.children.indexOf(item);
    if(index<0)return;
    const offset=point?.detail?caretInPrintedText(printed,printedCaretAt(point.clientX,point.clientY)):0;
    activateParagraph(parent,block);
    if(!liveLine)return;
    const view=liveLine.view;
    const pos=paragraphPartPosition(parent,index,offset??0);
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc,pos)));
    view.focus();
    setTextToolsOpen(true);
    return;
  }
  select(item,!source);
  const anchor=source&&paper.contains(source)?source:paperNodes.get(item);
  if(!anchor||!paper.contains(anchor))return;
  if(paperAuthoring&&canUsePaperCommands()&&beginPaperLiteral(item,anchor,point))return;
  inlineTarget=item;
  const at=anchor.getBoundingClientRect();
  const width=Math.min(320,window.innerWidth-24);
  inlineEditor.style.left=Math.max(12,Math.min(at.left,window.innerWidth-width-12))+'px';
  inlineEditor.style.top=Math.max(12,Math.min(at.bottom+6,window.innerHeight-160))+'px';
  inlineEditor.style.width=width+'px';
  inlineInput.value=item.inline.text??'';inlineEditor.hidden=false;
  inlineInput.focus({preventScroll:true});inlineInput.select();
}
inlineEditor.addEventListener('submit',event=>{
  event.preventDefault();
  const item=inlineTarget;
  if(!item)return;
  const text=inlineInput.value;
  if(text===item.inline?.text){closeInlineEditor();return;}
  try{
    stage({kind:'inline-text',at:item.ref,text});closeInlineEditor();
    const current=outlines.get(refKey(item.ref));
    if(current)paperNodes.get(current)?.focus({preventScroll:true});
  }
  catch(e){q('inline-error').textContent=e instanceof Error?e.message:'แก้ข้อความไม่สำเร็จ';}
});
inlineEditor.addEventListener('keydown',event=>{
  if(event.key==='Escape'){event.preventDefault();const target=inlineTarget;closeInlineEditor();if(target)paperNodes.get(target)?.focus();}
});
q('inline-cancel').addEventListener('click',closeInlineEditor);
let paperZoom=75;
let fitMode:'page'|'width'|'manual'=unifiedPaper?'width':'manual';
const paperViewport=paper.parentElement!;
const completeTable=button('เปิดร่างเต็ม',()=>void load());
completeTable.hidden=true;
editorBadge.after(completeTable);
let sliceRequest:AbortController|undefined,rangeFrame=0;
function scheduleRows(){
  if(!paged||rangeFrame||isLoading)return;
  rangeFrame=requestAnimationFrame(()=>{rangeFrame=0;void followRows();});
}
function sizeRowGaps(){
  const rows=paper.querySelectorAll<HTMLElement>('tr[data-authored-row]');
  if(!rows.length)return 0;
  const heights=Array.from(rows,r=>r.getBoundingClientRect().height).sort((a,b)=>a-b);
  const height=heights[Math.floor(heights.length/2)];
  if(height>0)for(const gap of paper.querySelectorAll<HTMLElement>('td[data-row-space]')){
    gap.style.height=(Number(gap.dataset.rowSpace)*height)+'px';
  }
  return height;
}
async function followRows(){
  const session=paged;
  if(!session||showingPreview||isLoading||isSaving||pendingSave||sliceRequest||literalEdit?.composing||hasConflict)return;
  const first=paper.querySelector<HTMLElement>('tr[data-authored-row]');
  if(!first)return;
  const height=sizeRowGaps(),view=paperViewport.getBoundingClientRect();
  const origin=first.getBoundingClientRect().top-session.page.start*height;
  const range=nextRows(view.top-origin,view.bottom-origin,height,session.page);
  if(!range)return;
  const {start,count}=range;
  const {revision,fingerprint}=session.page.draft;
  const request=sliceRequest=new AbortController();
  try{
    const response=await editorFetch(endpoint,{headers:{...editorAccountHeaders,
      'X-FlowDoc-Draft-Open':['slice='+start,count,revision,fingerprint].join(',')},
      signal:AbortSignal.any([request.signal,AbortSignal.timeout(15000)])});
    if(!response.ok)throw Error('Unavailable');
    const result=await response.json();
    if(request.signal.aborted||paged!==session||isLoading||readLost)return;
    const slice=checkSlice<Draft>(result.slice,session.page.draft.templateId,start,count);
    if(literalEdit?.composing||!finishPaperLiteral(true))return;
    // Keep the viewport anchored when the old DOM is replaced. Unloaded rows
    // are represented by two distances, not a list of placeholder objects.
    const top=paperViewport.scrollTop,left=paperViewport.scrollLeft;
    session.replace(slice);
    renderSlice(session);
    paperViewport.scrollTop=top;paperViewport.scrollLeft=left;
    scheduleRows();
  }catch{
    if(!request.signal.aborted&&paged===session)status.textContent='โหลดแถวไม่ได้ · เปิดร่างเต็มเพื่อตรวจรุ่นอีกครั้ง';
  }finally{if(sliceRequest===request)sliceRequest=undefined;}
}
function renderSlice(session:PagedTable<Draft>){
  showDraft(session.page.draft);
  sizeRowGaps();
  document.body.dataset.rowStart=String(session.page.start);
}
paperViewport.addEventListener('scroll',scheduleRows,{passive:true});
window.addEventListener('resize',scheduleRows);
paper.addEventListener('compositionend',scheduleRows);
const paperWindows=paperAuthoring&&editorQuery.get('paperWindow')==='1'
  ?new PaperWindows(paperViewport,()=>paperZoom*4/300):undefined;
const treeWindows=paperWindows?new TreeWindows(q('editor-tree-panel'),tree,releaseTreeBranch):undefined;
function jumpToPaperText({block,from,to}:PaperTextHit<Outline>){
  select(block,true);
  const target=paperNodes.get(block)?.closest<HTMLElement>('.definition-text');
  if(!target?.isConnected)return false;
  if(editableParagraph(block)){
    activateParagraph(block,target);
    const view=liveLine?.view;
    if(!view||!target.contains(view.dom)||to>view.state.doc.content.size-1)return false;
    view.focus();
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc,from,to)));
    // Centre the actual text, not the row marker. Leave room for the floating
    // formatting controls and keep the requested row as the next paint's anchor.
    const rect=view.coordsAtPos(from),bounds=paperViewport.getBoundingClientRect();
    paperViewport.scrollBy({
      top:(rect.top+rect.bottom)/2-bounds.top-paperViewport.clientHeight/2,
      left:rect.left<bounds.left||rect.right>bounds.right?rect.left-bounds.left-paperViewport.clientWidth/2:0,
      behavior:'instant'
    });
    return true;
  }
  // Some imported styles show literal controls instead of a paragraph editor.
  let pos=1;
  for(const child of block.children){
    const end=pos+(child.inline?.type==='text'?(child.inline.text??'').length:1);
    if(from<end){
      const control=paperNodes.get(child);
      if(!control?.isConnected)return false;
      control.focus({preventScroll:true});
      scrollWithin(paperViewport,control);
      return true;
    }
    pos=end;
  }
  return false;
}
if(paperWindows)attachPaperFind({
  button:q<HTMLButtonElement>('paper-find-open'),dialog:q<HTMLDialogElement>('paper-find'),paper,
  enabled:()=>!!draft&&!editor.hidden&&canUsePaperCommands()&&!sampleView&&!liveLine?.view.composing&&!literalEdit?.composing,
  roots:visibleTreeRoots,revision:()=>draft.definition,jump:jumpToPaperText
});
let pendingPaperAnchor:ReturnType<typeof paperAnchor>;
const buildSheets=()=>Array.from(paper.querySelectorAll<HTMLElement>('.definition-sheet'));
const previewSheets=()=>Array.from(previewPaper.querySelectorAll<HTMLElement>('.preview-page-sheet'));
function setPaperZoom(value:number){
  measuredPaper.zoom(String(4/3*value/100)+'px');
  paperZoom=value;
  paper.style.setProperty('--sheet-pt',String(4/3*value/100)+'px');
  paperWindows?.zoom();
  if(unifiedPaper){
    previewPanel.style.setProperty('--preview-point',String(4/3*value/100)+'px');
    q('preview-zoom-level').textContent=Math.round(value)+'%';
    q<HTMLButtonElement>('preview-zoom-out').disabled=value<=20;
    q<HTMLButtonElement>('preview-zoom-in').disabled=value>=250;
    q('preview-zoom-fit').setAttribute('aria-pressed',String(fitMode==='width'));
  }
  q('paper-zoom').textContent=Math.round(value)+'%';
  q('zoom-fit').setAttribute('aria-pressed',String(fitMode==='page'));
  q('zoom-width').setAttribute('aria-pressed',String(fitMode==='width'));
  positionPaperContext();
  cellAdd?.refreshGuide();
  q<HTMLButtonElement>('zoom-out').disabled=value<=20;
  q<HTMLButtonElement>('zoom-in').disabled=value>=250;
}
function fitPaper(fromPreviewResize=false){
  const previewActive=unifiedPaper&&showingPreview;
  const viewport=previewActive?previewPaper:paperViewport;
  if(fitMode==='manual'||!viewport.clientWidth)return;
  const sheet=previewActive?(previewSheets()[pageIndex]??previewSheets()[0]):
    (selection&&paperNodes.get(selection)?.closest<HTMLElement>('.definition-sheet'))??
    (selection&&sectionSheets.get(roots.find(root=>root.sectionRef.current===selection!.sectionRef.current)!)?.querySelector<HTMLElement>('.definition-sheet'))??
    paper.querySelector<HTMLElement>('.definition-sheet');
  if(!sheet)return;
  const tools=paperCover?null:sheet.parentElement?.querySelector<HTMLElement>('.definition-section-tools,.preview-page-label');
  const width=Number(sheet.dataset.widthPt)*4/3,height=Number(sheet.dataset.heightPt)*4/3;
  if(!Number.isFinite(width)||width<=0||!Number.isFinite(height)||height<=0)return;
  const viewportStyle=getComputedStyle(viewport);
  const horizontal=parseFloat(viewportStyle.paddingLeft)+parseFloat(viewportStyle.paddingRight);
  const vertical=parseFloat(viewportStyle.paddingTop)+parseFloat(viewportStyle.paddingBottom);
  const toolStyle=tools&&getComputedStyle(tools);
  const toolbar=tools&&toolStyle?tools.offsetHeight+parseFloat(toolStyle.marginTop)+parseFloat(toolStyle.marginBottom):0;
  const comfortableWidth=previewActive&&window.innerWidth>=1000?Math.min(viewport.clientWidth,window.innerWidth>=1600?1216:996):viewport.clientWidth;
  const byWidth=(comfortableWidth-horizontal-8)/width*100;
  const byHeight=(viewport.clientHeight-vertical-toolbar-6)/height*100;
  const scale=Math.min(250,fitMode==='width'?byWidth:Math.min(byWidth,byHeight));
  // A newly populated Preview fires ResizeObserver even after its initial fit.
  if(!fromPreviewResize||scale!==paperZoom)setPaperZoom(scale);
}
setPaperZoom(paperZoom);
function changePaperScale(value:number,clientX?:number,clientY?:number){
  const view=paperViewport.getBoundingClientRect();
  const x=clientX??view.left+paperViewport.clientWidth/2;
  const y=clientY??view.top+paperViewport.clientHeight/2;
  const at=document.elementFromPoint(x,y);
  const anchor=at&&paper.contains(at)?at.closest<HTMLElement>('[data-paper-ref],.definition-sheet')??paper:paper;
  const before=anchor.getBoundingClientRect();
  const rx=(x-before.left)/Math.max(1,before.width);
  const ry=(y-before.top)/Math.max(1,before.height);
  resetDockOrigin(paper);
  fitMode='manual';
  setPaperZoom(Math.max(20,Math.min(250,value)));
  const after=anchor.getBoundingClientRect();
  paperViewport.scrollBy({left:after.left+rx*after.width-x,top:after.top+ry*after.height-y,behavior:'instant'});
}
function zoomPaper(delta:number){
  const step=delta>0?Math.floor(paperZoom/25):Math.ceil(paperZoom/25);
  changePaperScale(step*25+delta);
}
function isZoomInput(target:EventTarget|null){
  return target instanceof Element&&!!target.closest('input,textarea,select,[contenteditable]:not([contenteditable=false])');
}
paperViewport.addEventListener('wheel',event=>{
  if(!event.ctrlKey||event.altKey||event.metaKey||!event.cancelable||!event.deltaY||isZoomInput(event.target))return;
  event.preventDefault();
  const units=event.deltaMode===WheelEvent.DOM_DELTA_LINE?16:event.deltaMode===WheelEvent.DOM_DELTA_PAGE?paperViewport.clientHeight:1;
  const delta=Math.max(-120,Math.min(120,event.deltaY*units));
  changePaperScale(paperZoom*Math.exp(-delta*.0025),event.clientX,event.clientY);
},{passive:false});
paperViewport.addEventListener('keydown',event=>{
  if(!event.ctrlKey||event.altKey||event.metaKey||event.isComposing||isZoomInput(event.target))return;
  if(!['+','=','-','0'].includes(event.key))return;
  event.preventDefault();
  if(event.key==='0')changePaperScale(100);
  else zoomPaper(event.key==='-'?-25:25);
});
q('zoom-selection').addEventListener('click',()=>{
  const target=selection&&paperNodes.get(selection);
  if(!target)return;
  resetDockOrigin(paper);
  fitMode='manual';
  setPaperZoom(Math.max(125,paperZoom));
  const box=target.getBoundingClientRect(),view=paperViewport.getBoundingClientRect();
  paperViewport.scrollBy(box.left+box.width/2-view.left-paperViewport.clientWidth/2,
    box.top+box.height/2-view.top-paperViewport.clientHeight/2);
  target.focus({preventScroll:true});
});
function fitView(mode:'width'|'page'){
  resetDockOrigin(paper);
  fitMode=mode;fitPaper();
  const current=selection&&paperNodes.get(selection);
  if(!current)return;
  const page=current.closest<HTMLElement>('.definition-sheet')??current.closest('.definition-section')?.querySelector<HTMLElement>('.definition-sheet');
  if(mode==='page'&&page)scrollWithin(paperViewport,page);
  else scrollWithin(paperViewport,current);
}
q('zoom-fit').addEventListener('click',()=>fitView('page'));
q('zoom-width').addEventListener('click',()=>fitView('width'));
function hasLinkedBodyGrid(section:Section){
  const fragment=section.source.fragment;
  return fragment?.rootIds.some(id=>{
    const node=nodeAt(fragment,id);
    if(node.type==='table')return node.props?.extendVerticalBordersToBodyEnd;
    return node.type==='area'&&Object.values(draft.definition.areaFormats??{}).some(format=>
      format.ownerAreaId===node.props?.areaId&&format.fragment.rootIds.some(root=>
        format.fragment.nodes[root]?.props?.extendVerticalBordersToBodyEnd));
  })??false;
}
function addAreaOwner(item:Outline|undefined){
  if(!item||item.ref.band||item.ref.formatId)return;
  if(item.type==='section'&&!hasLinkedBodyGrid(item.sectionRef.current))return item;
  if(item.type==='table-cell'&&cellTextChildIds(draft.definition,item.ref,ownerHint(item)))return item;
}
function addFormatOwner(item:Outline|undefined){
  for(let owner=item;owner;owner=owner.parent){
    if(owner.type==='area')return owner;
  }
}
function updateAddOwner(){
  const area=q<HTMLButtonElement>('add-area'),format=q<HTMLButtonElement>('add-format');
  const areaOwner=draft&&addAreaOwner(selection),formatOwner=addFormatOwner(selection);
  const enabled=Boolean(draft)&&canUsePaperCommands();
  const caption=q('add-owner-caption');
  caption.textContent=caption.title=selection?outlinePath(selection):'เลือกตำแหน่งบนกระดาษหรือในโครงสร้าง';
  q<HTMLButtonElement>('add-palette-section').disabled=!enabled;
  area.hidden=false;
  area.disabled=!enabled||!areaOwner;
  area.textContent='+ พื้นที่ (Area)';
  area.title=areaOwner?'เพิ่มพื้นที่ใน '+areaOwner.label:'เลือกส่วนเอกสารหรือเซลล์ที่รองรับเพื่อเพิ่มพื้นที่';
  format.hidden=!formatOwner;
  format.disabled=!enabled;
  format.textContent=formatOwner?'เพิ่ม Format ใน '+formatOwner.label:'เพิ่ม Format';
}
q('add-area').addEventListener('click',()=>{
  if(!canUsePaperCommands()||!finishPaperLiteral(true))return;
  const owner=addAreaOwner(selection);
  if(!owner)return;
  cellAdd?.cancel();
  askArea(owner.ref);
});
q('add-format').addEventListener('click',()=>{
  if(!canUsePaperCommands()||!finishPaperLiteral(true))return;
  const owner=addFormatOwner(selection);
  if(!owner)return;
  cellAdd?.cancel();
  askFormat(owner);
});
const workspace=paperViewport.closest<HTMLElement>('.workspace')!;
const insertOnPaper=()=>Boolean(draft)&&canUsePaperCommands()&&!compactWorkbench.matches&&
  !editor.hidden&&!editor.inert&&!workspace.inert&&!paper.hidden&&!workspace.closest('[inert]');
cellAdd=paperAuthoring?mountCellAdd(paper,editorAddPanel,{
  text:q<HTMLButtonElement>('add-cell-text'),
  column:q<HTMLButtonElement>('add-table-column'),
  image:q<HTMLButtonElement>('add-image'),
  table:q<HTMLButtonElement>('add-table'),
  'two-columns':q<HTMLButtonElement>('add-two-columns'),
  'page-break':q<HTMLButtonElement>('add-page-break'),
  line:q<HTMLButtonElement>('add-line'),
},{
  group:q('paper-add-placement'),
  label:q('paper-add-tool'),
  result:q('paper-add-result'),
  hint:q('paper-add-hint'),
  cancel:q<HTMLButtonElement>('paper-add-cancel'),
  dismiss:q<HTMLButtonElement>('paper-add-dismiss'),
},{
  paperEnabled:insertOnPaper,
  enabled:()=>insertOnPaper()&&!editorAddPanel.inert,
  start(){
    if(!finishPaperLiteral(true))return false;
    closePaperContext();closeInlineEditor();closePaperParagraph();
    if(textTools.hasAttribute('data-expanded'))setTextToolsOpen(false);
    if(dropCells.size)stopPaperMove();
    return true;
  },
  layoutLabel,
  layoutPresets:()=>bodyColumnsEnabled?bodyPreset:undefined,
  textTarget(key){
    const item=outlines.get(key),ref=item?.ref;
    if(ref&&item&&bodyLane(item))return {ref,childIds:item.children.map(child=>child.id)};
    const childIds=ref&&cellTextChildIds(draft.definition,ref,ownerHint(item));
    if(ref&&childIds)return {ref,childIds};
  },
  columnTarget(key){
    const cell=outlines.get(key);
    if(!cell)return {reason:'เลือกเซลล์ในตารางเนื้อหาที่รองรับ'};
    const problem=tableColumnInsertProblem(draft.definition,cell.ref,ownerHint(cell));
    if(!problem)return {at:cell.ref,label:cell.label};
    const row=cell.parent,table=row?.parent,host=cell.format??cell.band??cell.sectionRef.current.source;
    if(table?.type==='table'&&row&&host.repeats?.some(rule=>rule.tableId===table.id||rule.rowTemplateId===row.id)){
      return {reason:'ตารางนี้มีแถววนซ้ำ · ลองตารางเนื้อหาหนึ่งแถว'};
    }
    if(cell.band||(table?.node?.props?.headerRowCount??0)>0){
      return {reason:'ตารางนี้อยู่ในส่วนหัวหรือมีแถวหัวตาราง · ลองตารางเนื้อหาหนึ่งแถว'};
    }
    if(table?.children.some(row=>row.children.some(item=>
      (item.node?.props?.colSpan??1)>1||(item.node?.props?.rowSpan??1)>1))){
      return {reason:'ตารางนี้มีเซลล์ที่รวมกัน · ลองตารางที่ไม่มีเซลล์รวม'};
    }
    return {reason:problem};
  },
  blockTarget(key,type,position){
    const owner=outlines.get(key);
    if(!owner)return;
    if(type==='two-columns'){
      if(owner.type!=='section'||(bodyColumnsEnabled&&!nativeLayout(owner.sectionRef.current)))return;
    }else if(!nodeOptions(owner).some(([kind])=>kind===type))return;
    if(owner.type==='section'&&hasLinkedBodyGrid(owner.sectionRef.current))return;
    if(owner.type==='table-cell'&&!cellTextChildIds(draft.definition,owner.ref,ownerHint(owner)))return;
    if(position){
      const anchor=owner.children.find(child=>child.ref.nodeId===position.anchor&&!child.ref.part);
      if(!anchor||(position.side==='after'&&anchor.node?.props?.verticalAlign==='bottom'))return;
      const host=owner.band??owner.format??owner.sectionRef.current.source;
      if(host.cellRepeats?.some(repeat=>repeat.childTemplateIds.includes(position.anchor)))return;
    }
    return owner.ref;
  },
  placeBlock(type,at,position,weights){
    const owner=outlines.get(refKey(at));
    if(!owner)return;
    if(type==='image')addNodeAt(owner,type,position);
    else if(type==='two-columns')tryStage(layoutChange(owner,position,weights));
    else tryStage({kind:'node',at,type,position});
  },
  place:tryStage,
  feedback(tool,at,side,anchor,ownerKey){
    const message=q('add-placement-status');
    message.hidden=!tool;
    if(!tool){message.textContent='';return;}
    const owner=at?outlines.get(refKey(at)):ownerKey?outlines.get(ownerKey):undefined;
    const location=side==='before'?'ก่อน':side==='after'?'หลัง':'';
    const adjacent=anchor&&owner?.children.find(child=>child.ref.nodeId===anchor&&!child.ref.part);
    const cell=owner?.type==='table-cell';
    const rowCells=cell?owner.parent?.children.filter(child=>child.type==='table-cell'):undefined;
    const column=cell?owner.node?.props?.columnIndex??rowCells?.indexOf(owner):undefined;
    const aPair=rowCells?.length===2;
    const where=aPair&&column===0?'ช่องซ้าย':aPair&&column===1?'ช่องขวา':owner?.label;
    let label:string;
    if(at&&owner){
      label=tool==='column'?'แทรกคอลัมน์'+location+owner.label:
        where+(adjacent?' · '+location+itemType(adjacent):'');
    }else if(tool==='text'){
      label=cell?'เซลล์นี้ใช้เพิ่มข้อความไม่ได้ · เลือกเซลล์เนื้อหาปกติที่ไม่ได้วนซ้ำ':q('add-cell-text').title;
    }else if(tool==='column'){
      label=(cell&&owner&&tableColumnInsertProblem(draft.definition,owner.ref,ownerHint(owner)))||'ชิดขอบซ้ายหรือขวาของเซลล์ที่รองรับ';
    }else if(tool==='two-columns'){
      label=owner&&hasLinkedBodyGrid(owner.sectionRef.current)?'เลือก Section ที่ไม่ได้ใช้แนวคอลัมน์ร่วม':
        'ชี้ตำแหน่งในเนื้อหาเพื่อเพิ่ม'+layoutLabel();
    }else{
      label=tool==='table'?'เลือกจุด + ก่อนหรือหลังชิ้นงานเพื่อวางตาราง':
        owner?'จุดนี้วางไม่ได้ · เลือกจุด + บนกระดาษ':'เลือกจุด + บนกระดาษเพื่อวาง';
    }
    if(message.textContent!==label)message.textContent=label;
  },
}):undefined;
const layerTools=element('div');
layerTools.className='node-tools';layerTools.hidden=true;
const layerMenu=element('div');layerMenu.className='node-layer-menu';layerMenu.hidden=true;
const grip=button('⠿',()=>{});
grip.setAttribute('aria-label','ย้ายกล่องข้อความ');grip.title='ลากกล่องข้อความ หรือกดเพื่อเลือกเซลล์ปลายทาง';
const layerChoice=button('▱ ชั้น',()=>{
  columnMenu.hidden=true;columnEdit.setAttribute('aria-expanded','false');
  layerMenu.hidden=!layerMenu.hidden;
  layerChoice.setAttribute('aria-expanded',String(!layerMenu.hidden));
  if(!layerMenu.hidden)layerMenu.querySelector('button')?.focus();
});
layerChoice.setAttribute('aria-expanded','false');
function selectPaperLayer(target:Outline,focus:HTMLButtonElement){
  if(literalEdit&&!finishPaperLiteral(true))return;
  const ref=refKey(target.ref);
  const current=outlines.get(ref);
  if(!current)return;
  if(formatWorkspace&&!current.ref.formatId)switchFormatWorkspace(current);
  else {
    if(formatWorkspace&&current.ref.formatId!==formatWorkspace.formatId){
      const owner=outlines.get(refKey({sectionId:current.ref.sectionId,formatId:current.ref.formatId}));
      if(owner)switchFormatWorkspace(owner);
    }
    const item=outlines.get(ref);
    if(item)select(item,false);
  }
  nodeToolFrame?.flush();
  (focus.hidden?layerChoice:focus).focus({preventScroll:true});
}
const parentChoice=button('',()=>{
  if(selection?.parent)selectPaperLayer(selection.parent,parentChoice);
});
parentChoice.hidden=true;
function previewOnChoice(choice:HTMLButtonElement,resolve:()=>Outline|undefined){
  function preview(){
    const item=resolve(),control=item&&paperNodes.get(item);
    if(item&&control)showPaperHover(item,control,true);
    else clearPaperHover();
  }
  choice.addEventListener('mouseenter',preview);
  choice.addEventListener('focus',preview);
  choice.addEventListener('mouseleave',clearPaperHover);
  choice.addEventListener('blur',clearPaperHover);
}
previewOnChoice(parentChoice,()=>selection?.parent);
function scopeButton(label:string){
  let target:Outline|undefined;
  const choice=button(label,()=>{if(target)selectPaperLayer(target,layerChoice)});
  choice.className='paper-scope-choice';
  choice.setAttribute('aria-label',label);
  choice.hidden=true;
  previewOnChoice(choice,()=>target);
  return {choice,show(item?:Outline){
    target=item;
    choice.hidden=!item;
    if(item){
      const name=item.type==='table'||item.type==='columns'?itemType(item):item.label;
      updatePlainText(choice,name);
      choice.title='เลือก'+name;
      choice.setAttribute('aria-description',name);
    }
  }};
}
const cellScope=scopeButton('เลือกเซลล์'),rowScope=scopeButton('เลือกทั้งแถว'),tableScope=scopeButton('เลือกทั้งตาราง');
const laneScope=scopeButton('เลือกคอลัมน์'),groupScope=scopeButton('เลือกชุดคอลัมน์');
function singleParagraph(item?:Outline){
  if(item?.type!=='table-cell'&&item?.type!=='column')return;
  const child=item.children.length===1?item.children[0]:undefined;
  if(child?.type==='text-block'&&editableParagraph(child)&&(!child.children.length||child.children.some(p=>p.inline?.type==='text')))return child;
}
const editInside=button('แก้ข้อความ',()=>{
  if(finishPaperLiteral(true))focusPaperParagraph(singleParagraph(selection));
});
editInside.hidden=true;
editInside.className='paper-edit-inside';
const copyRow=button('ทำสำเนาทั้งแถว',()=>{
  if(selection?.type==='table-row'&&canUsePaperCommands())tryStage({kind:'duplicate-row',at:selection.ref});
});
copyRow.className='paper-copy-row';
copyRow.hidden=true;
function canCopyPaperRow(row:Outline){
  const plain=currentRowOrder(row);
  return plain?copyableRowContent(plain.grid.fragment,plain.row):canDuplicatePlainRow(draft.definition,row.ref);
}
function updateTableScope(item:Outline){
  const active=paperAuthoring&&canUsePaperCommands()&&!frameParentLayer;
  const path=paperScopes<Outline>(item);
  const row=active&&path.table&&path.row?.parent===path.table?path.row:undefined;
  const cell=row?path.cell:undefined;
  const lane=active&&path.lane&&bodyLane(path.lane)?path.lane:undefined;
  editInside.hidden=sampleView||!active||(!cell&&!lane)||!singleParagraph(item);
  cellScope.show(item===cell?undefined:cell);
  rowScope.show(item===row?undefined:row);
  tableScope.show(row?path.table:undefined);
  laneScope.show(item===lane?undefined:lane);
  groupScope.show(lane?.parent);
  parentChoice.hidden=!item.parent||!!row&&(item.parent===row||item.parent===row.parent)||
    item.parent===cell||item.parent===lane||item.parent===lane?.parent;
  copyRow.hidden=item!==row||!selectionCanCopyRow;
  if(!copyRow.hidden)copyRow.textContent='ทำสำเนาทั้งแถว · '+item.node!.cellIds!.length+' ช่อง';
}
const movementRole=element('small');movementRole.className='node-movement-role';
const nodeCaption=element('span');nodeCaption.className='node-caption';
const paperSelectionCaption=element('span');
paperSelectionCaption.className='paper-selection-caption';
paperSelectionCaption.hidden=true;
const paperNodeDock=element('div');paperNodeDock.id='paper-node-dock';
paperContextToggle.after(paperSelectionCaption,paperNodeDock);
const tableActions=element('button','จัดตาราง ▾');
tableActions.type='button';
tableActions.className='table-actions';
tableActions.hidden=true;
const rowArrows=[q<HTMLButtonElement>('paper-row-up'),q<HTMLButtonElement>('paper-row-down')];
if(paperAuthoring){
  // Keep transient commands out of the paper's flex column. The existing
  // toolbar owns the selection and the native popover owns secondary actions.
  const menu=q('row-measure-tools');
  menu.popover='auto';
  tableActions.popoverTargetElement=menu;
  tableActions.setAttribute('aria-controls',menu.id);
  menu.addEventListener('beforetoggle',event=>{
    if((event as ToggleEvent).newState!=='open')return;
    const r=tableActions.getBoundingClientRect();
    menu.style.left=Math.max(8,Math.min(innerWidth-260,r.left))+'px';
    menu.style.top=r.bottom+5+'px';
    menu.style.maxHeight=Math.max(80,innerHeight-r.bottom-18)+'px';
  });
  menu.addEventListener('click',event=>{
    const target=event.target as Element;
    if(!target.closest('.paper-table-widths')&&target.closest('button')&&menu.matches(':popover-open'))menu.hidePopover();
  });
  for(const [i,arrow] of rowArrows.entries()){
    arrow.title=i?'เลื่อนแถวลง':'เลื่อนแถวขึ้น';
    arrow.setAttribute('aria-label',arrow.title);
    arrow.textContent=i?'↓':'↑';
    arrow.hidden=true;
  }
  const controls=paperContextToggle.parentElement!;
  controls.before(paperNodeDock);
  const view=q('paper-view-menu');
  const compact=matchMedia('(max-width:1280px)');
  const narrow=matchMedia('(max-width:1040px)');
  const arrangeControls=()=>{
    const aids=q('paper-aids'),fit=q('zoom-fit'),width=q('zoom-width'),zoom=q('zoom-selection');
    if(compact.matches)view.prepend(zoom,aids);
    else paperContextToggle.before(zoom,aids);
    if(narrow.matches)view.prepend(fit,width);
    else q('zoom-out').before(fit,width);
  };
  for(const query of [compact,narrow])query.addEventListener('change',arrangeControls);
  arrangeControls();
}
const backToFrame=button('กลับไปเลือกกรอบ',()=>{
  if(!frameParentLayer)return;
  const frame=controlInFrameSheet(frameParentLayer.frameKey)?.closest<HTMLElement>(paperFrameSelector);
  if(frame)frameResize?.choose(frame);
});
backToFrame.dataset.frameReturn='';backToFrame.hidden=true;
const columnMenu=element('div');columnMenu.className='node-layer-menu column-menu';columnMenu.hidden=true;
const columnEdit=button('แก้คอลัมน์',()=>{
  columnMenu.hidden=!columnMenu.hidden;layerMenu.hidden=true;
  columnEdit.setAttribute('aria-expanded',String(!columnMenu.hidden));
  layerChoice.setAttribute('aria-expanded','false');
});
layerTools.append(grip,nodeCaption,movementRole,backToFrame,columnEdit,copyRow,editInside,cellScope.choice,rowScope.choice,tableScope.choice,laneScope.choice,groupScope.choice,parentChoice,layerChoice,layerMenu,columnMenu);
if(paperAuthoring)copyRow.after(...rowArrows,tableActions);
workspace.append(layerTools);
let hitStack:Outline[]=[];
let dragBox:Outline|undefined;
let anchor:HTMLElement|undefined;
let pointHits:Outline[]=[];
let pointerStart:{x:number;y:number}|undefined;
let dragged=false;
type PaperDrop={target:Outline;change:Change;label:string;blocked?:string;fields?:MoveBinding[];edge?:'before'|'after'};
const dropCells=new Map<HTMLElement,PaperDrop>();
const hoverLabel=element('span');
hoverLabel.className='node-hover-label';
// Keep this fixed, non-interactive label in the layout. Replacing its
// children or toggling display on every crossing restyles long tables.
hoverLabel.append(document.createTextNode(''));
hoverLabel.style.visibility='hidden';
hoverLabel.setAttribute('aria-hidden','true');
workspace.append(hoverLabel);
let hoverFrame:HTMLElement|undefined;
function clearPaperHover(){
  if(!hoverFrame)return;
  hoverFrame.classList.remove('node-hover-frame','paper-scope-preview');
  hoverFrame=undefined;
  hoverLabel.style.visibility='hidden';
}
function showPaperHover(item:Outline,control:HTMLElement,fromChoice=false){
  if(!control.isConnected||item===selection||dropCells.size||paper.hasAttribute('data-moving-node')||
     paper.hasAttribute('data-placing-cell')||liveLine?.view.composing){clearPaperHover();return;}
  const box=previewBox(paperFrame(control));
  if(box===hoverFrame)return;
  clearPaperHover();
  const bounds=box.getBoundingClientRect(),view=paperViewport.getBoundingClientRect();
  if(!bounds.width||!bounds.height||bounds.bottom<=view.top||bounds.top>=view.bottom||
     bounds.left>=view.right||bounds.right<=view.left)return;
  hoverFrame=box;
  box.classList.add(fromChoice?'paper-scope-preview':'node-hover-frame');
  const label=item.type==='column'?item.label:itemType(item);
  updatePlainText(hoverLabel,previewCaption(item.type,label,box));
  const width=hoverLabel.offsetWidth,height=hoverLabel.offsetHeight;
  const clampLeft=(x:number)=>Math.max(view.left,Math.min(x,view.right-width));
  let left=clampLeft(bounds.left),top=bounds.top-height-3;
  const tools=textTools.getBoundingClientRect();
  const overlaps=left<tools.right&&left+width>tools.left&&top<tools.bottom&&top+height>tools.top;
  // Keep a row caption above its grip when the formatting bar is open.
  // Dropping it below the row can hide the next line of the document.
  const beside=tools.left-width-4;
  if(overlaps&&top>=view.top&&beside>=view.left&&left-beside<=width)left=beside;
  else if((top<view.top||overlaps)&&bounds.bottom+height+3<=view.bottom){
    left=clampLeft(bounds.right-width);
    top=bounds.bottom+3;
  }
  hoverLabel.style.left=left+'px';
  hoverLabel.style.top=Math.max(view.top,top)+'px';
  hoverLabel.style.visibility='visible';
}
const dropReason=element('p');dropReason.className='node-drop-reason';dropReason.hidden=true;
dropReason.setAttribute('role','status');workspace.append(dropReason);
function explainDrop(target?:PaperDrop){
  dropReason.textContent=target?.blocked?target.label+' · '+target.target.label+' — '+target.blocked:'';
  dropReason.hidden=!target?.blocked;
}
function paperDrops(item:Outline):PaperDrop[]{
  const drops:PaperDrop[]=[];
  const order=reorderTargets(draft.definition,item.ref,ownerHint(item));
  for(const peer of item.parent?.children??roots){
    const delta=order.get(peer.id);
    if(delta)drops.push({target:peer,change:{kind:'reorder',at:item.ref,delta,targetId:peer.id},
      edge:delta<0?'before':'after',label:delta<0?'แทรกก่อน':'แทรกหลัง'});
  }
  for(const target of destinations(item)){
    if(item.type==='format'&&(target.ref.formatId||item.parent===target))continue;
    const change:Change={kind:'move',at:item.ref,to:target.ref};
    if(item.type==='area'||item.type==='format'){
      try{applyStructureChange(draft.definition,change);}catch(error){
        const fields=error instanceof FormatBindingRequired?error.fields:undefined;
        const canRebind=fields?.every(({key})=>Object.values(target.sectionRef.current.inputSchema.fields)
          .some(f=>f.type===item.sectionRef.current.inputSchema.fields[key]?.type&&['string','date','link'].includes(f.type)));
        drops.push({target,change,label:canRebind?'ผูกตัวแปรเพื่อวาง':'วางไม่ได้',fields,
          blocked:error instanceof Error?error.message:'ปลายทางนี้รับรายการไม่ได้'});
        continue;
      }
    }
    drops.push({target,change,label:target.type==='table-cell'?'วางที่นี่':'ย้ายเข้า '+itemType(target)});
  }
  return drops;
}
function dropUnder(el:Element|null){
  for(let e=el;e&&e!==paper;e=e.parentElement)if(e instanceof HTMLElement&&dropCells.has(e))return e;
}

function paperFrame(control:HTMLElement){
  if(control.dataset.kind==='area')return control.closest<HTMLElement>('.definition-area')??control;
  if(control.dataset.kind==='table-cell')return control.closest<HTMLElement>('td')??control;
  if(control.dataset.kind==='table-row')return control.closest<HTMLElement>('tr')??control;
  if(control.dataset.kind==='frame')return control.closest<HTMLElement>('.definition-frame')??control;
  if(control.matches('.definition-marker,.definition-control,.ProseMirror'))return control.closest<HTMLElement>('.definition-block')??control;
  return control;
}
// Opt-in for the 5100 comparison. The regular route keeps synchronous placement.
const nodeToolFrame=paperAuthoring&&editorQuery.get('nodeTools')==='frame'
  ?paperToolFrame(placeNodeTools):undefined;
let paperViewportVisible=true;
function positionNodeTools(){
  placeNodeTools(!!nodeToolFrame);
}
function placeNodeTools(defer=false){
  if(!anchor?.isConnected||(defer ? editor.hidden||!paperViewportVisible : !workspace.offsetWidth)){
    nodeToolFrame?.cancel();
    layerTools.hidden=true;
    paperSelectionCaption.hidden=true;
    return;
  }
  // In a table, the space beside a paragraph belongs to another cell or row.
  const compactSection=selection?.type==='section'&&!!anchor.closest('.canvas-drawer-stage')&&window.matchMedia('(max-width:800px)').matches;
  const inspectingText=paperAuthoring&&!textTools.hidden;
  const docked=(paperAuthoring&&(selection?.type==='table'||selection?.type==='columns'||!groupScope.choice.hidden))||!tableScope.choice.hidden||inspectingText||compactSection||selection?.type==='area'||(!!anchor.closest('td')&&!!editableParagraph(selection));
  // The dock is in normal flow. Update it immediately without measuring the paper.
  if(defer&&!docked){
    nodeToolFrame!.request();
    return;
  }
  nodeToolFrame?.cancel();
  const parent=docked?(paperAuthoring?paperNodeDock:q('paper-edit-tools')):workspace;
  if(layerTools.parentElement!==parent)parent.append(layerTools);
  layerTools.classList.toggle('docked',docked);
  if(docked){
    layerTools.hidden=false;
    paperSelectionCaption.hidden=true;
    layerMenu.style.maxHeight='min(45vh, 320px)';
    return;
  }
  const r=anchor.getBoundingClientRect(),v=paperViewport.getBoundingClientRect(),w=workspace.getBoundingClientRect();
  layerTools.hidden=r.bottom<=v.top||r.top>=v.bottom||r.right<=v.left||r.left>=v.right;
  paperSelectionCaption.hidden=!paperAuthoring||!layerTools.hidden;
  if(layerTools.hidden)return;
  const beside=r.top-layerTools.offsetHeight-3<v.top&&r.right+layerTools.offsetWidth+4<v.right;
  const width=layerTools.offsetWidth;
  const clampLeft=(x:number)=>Math.max(v.left,Math.min(x,v.right-width-6));
  let left=clampLeft(beside?r.right+4:r.left);
  const height=layerTools.offsetHeight,above=r.top-height-3;
  const areaTools=anchor.closest('.definition-area')?.querySelector(':scope>.definition-area-tools')?.getBoundingClientRect();
  const below=areaTools&&areaTools.bottom>above&&areaTools.top<r.top&&r.bottom+height+4<=v.bottom;
  let top=Math.max(v.top,Math.min(below?r.bottom+4:above,v.bottom-height));
  const table=anchor.closest('table');
  if(table){
    const sheet=table.closest('.definition-sheet')??table;
    const obstacles=[r,...Array.from(sheet.querySelectorAll('.definition-inline,.paper-paragraph-display,.tree-paper-line .ProseMirror,.definition-area-tools,.definition-image,.definition-rule'),el=>el.getBoundingClientRect())];
    const candidates=[[left,top],[left,r.bottom+4],[clampLeft(r.right+5),r.top],[clampLeft(r.left-width-5),r.top]];
    for(const y of [above,r.bottom+4])for(const x of [r.right-width,table.getBoundingClientRect().left,v.left+3,v.right-width-6])
      candidates.push([clampLeft(x),y]);
    const clear=candidates.find(([x,y])=>y>=v.top&&y+height<=v.bottom&&
      !obstacles.some(o=>o.width&&o.height&&o.left<x+width+1&&o.right>x-1&&o.top<y+height+1&&o.bottom>y-1));
    if(clear)[left,top]=clear;
  }
  layerTools.style.left=(left-w.left)+'px';
  layerTools.style.top=(top-w.top)+'px';
  layerMenu.style.maxHeight=Math.max(70,v.bottom-w.top-parseFloat(layerTools.style.top)-layerTools.offsetHeight-4)+'px';
}
paper.addEventListener('click',event=>{
  clearPaperHover();
  pointHits=[];
  for(const hit of document.elementsFromPoint(event.clientX,event.clientY)){
    if(!paper.contains(hit))continue;
    const control=hit.closest<HTMLElement>('[data-paper-ref]');
    if(!control||getComputedStyle(control).opacity==='0')continue;
    const item=outlines.get(control.dataset.paperRef??'');
    if(item&&!pointHits.includes(item))pointHits.push(item);
  }
  queueMicrotask(()=>{pointHits=[];});
},true);
function previewPaperHit(event:PointerEvent){
  const hit=event.target as Element;
  if(hit.closest('.paper-table-edges,.paper-insert-slot,[data-block-grip]'))return;
  const divider=hit.closest('.column-resize-edge');
  if(divider){
    if(!divider.hasAttribute('data-body-divider'))return;
    return divider.closest('.definition-columns')?.parentElement?.querySelector<HTMLElement>(':scope > .definition-control');
  }
  const direct=hit.closest<HTMLElement>('[data-paper-ref]');
  if(direct&&direct.dataset.authorInline!=='text'&&!direct.matches('.ProseMirror'))return direct;
  const block=hit.closest<HTMLElement>('.definition-text,td[data-build-cell],.definition-table,[data-body-column]');
  if(!block)return direct;
  if(block.matches('.definition-text')){
    const marker=block.querySelector<HTMLElement>(':scope > .definition-marker');
    const paragraph=marker&&outlines.get(marker.dataset.paperRef??'');
    if(!paragraph||!editableParagraph(paragraph)||!block.querySelector('.paper-paragraph-display'))return direct??marker;
    const owner=paperContainer(block);
    const tail=owner&&(liveHost?.contains(hit)?liveParagraphTail(hit,event):paragraphTargetsOwner(hit,paragraph.children,event.shiftKey));
    return tail&&paragraph.parent?paperNodes.get(paragraph.parent):marker;
  }
  return direct??block.querySelector<HTMLElement>(
    ':scope > .definition-cell-control, :scope > .definition-table-handle, :scope > .definition-control[data-kind=column]');
}
paper.addEventListener('pointermove',event=>{
  if(!paperAuthoring||event.pointerType==='touch'||event.buttons||literalEdit||dropCells.size||
     paper.hasAttribute('data-placing-cell')||!paper.classList.contains('show-guides')){
    clearPaperHover();return;
  }
  const control=previewPaperHit(event);
  const item=control&&outlines.get(control.dataset.paperRef??'');
  if(control&&item)showPaperHover(item,control);
  else clearPaperHover();
},{passive:true});
paper.addEventListener('pointerleave',()=>{
  clearPaperHover();
  for(const el of dropCells.keys())el.classList.remove('node-drop-over');
});
paper.addEventListener('pointercancel',clearPaperHover);
paper.addEventListener('keydown',clearPaperHover);
window.addEventListener('blur',clearPaperHover);
window.addEventListener('resize',clearPaperHover);
paperViewport.addEventListener('scroll',clearPaperHover,{passive:true});
new MutationObserver(()=>{
  if(paper.hasAttribute('data-placing-cell')||!paper.classList.contains('show-guides'))clearPaperHover();
}).observe(paper,{attributeFilter:['data-placing-cell','class']});
function stopPaperMove(){
  explainDrop();
  for(const el of dropCells.keys()){el.classList.remove('node-drop','node-drop-over');el.removeAttribute('data-drop-label');el.removeAttribute('data-drop-edge');el.removeAttribute('data-drop-blocked');if(!(el instanceof HTMLButtonElement))el.removeAttribute('tabindex');}
  dropCells.clear();workspace.querySelector('.node-drag-source')?.classList.remove('node-drag-source');
  delete paper.dataset.movingNode;
  layerTools.classList.remove('moving');grip.textContent='⠿ '+nodeCaption.textContent;layerChoice.disabled=parentChoice.disabled=false;
}
function askColumnWeight(item:Outline){
  const at=item.ref,columns=item.parent!.node!.columns!,index=Number(at.part!.slice(7));
  ask('ปรับสัดส่วน '+item.label,[{key:'weight',label:'สัดส่วนความกว้าง',numeric:true,value:String(columns[index].weight??1)}],
    values=>stage({kind:'layout-column',at,action:'weight',weight:Number(values.weight)}),'สัดส่วนของชุดนี้ '+columns.map(c=>c.weight??1).join(' : '));
}
function editColumn(item:Outline){
  columnMenu.hidden=true;columnMenu.replaceChildren();columnEdit.setAttribute('aria-expanded','false');
  columnEdit.hidden=item.type!=='column'||(!item.ref.band&&!bodyLane(item))||!!draft.readOnly||hasConflict||isSaving;
  if(columnEdit.hidden)return;
  const at=item.ref,columns=item.parent!.node!.columns!,index=Number(at.part!.slice(7));
  const weight=columns[index].weight??1;
  const addContent=(target:Ref,type:'text-block'|'line')=>{
    columnMenu.hidden=true;columnEdit.setAttribute('aria-expanded','false');
    if(!target.band)tryStage({kind:'node',at:target,type});
    else if(type==='line')tryStage({kind:'column-content',at:target,type});
    else ask('ใส่ข้อความในคอลัมน์ '+(Number(target.part!.slice(7))+1),[{key:'text',label:'ข้อความ'}],
      values=>stage({kind:'column-content',at:target,type,text:values.text}));
  };
  const resize=button('ปรับสัดส่วน · '+weight,()=>askColumnWeight(item));
  columnMenu.append(resize,button('+ คอลัมน์ซ้าย',()=>tryStage({kind:'layout-column',at,action:'add-before'})),
    button('+ คอลัมน์ขวา',()=>tryStage({kind:'layout-column',at,action:'add-after'})));
  for(const [type,name] of [['text-block','ข้อความ'],['line','เส้น']] as const){
    let origin:{x:number;y:number}|undefined,dragging=false,suppressClick=false;
    const targets=new Map<HTMLElement,Outline>();
    const tool=button('⠿ '+name,()=>{if(!suppressClick)addContent(at,type);suppressClick=false;});
    tool.className='column-insert';tool.title='ลากไปวาง หรือกดเพื่อใส่ใน '+item.label;
    function clear(){
      for(const frame of targets.keys()){
        frame.classList.remove('node-drop','node-drop-over');delete frame.dataset.dropLabel;
      }
      origin=undefined;dragging=false;targets.clear();layerTools.classList.remove('column-placing');
      document.removeEventListener('keydown',cancel);
    }
    function cancel(event:KeyboardEvent){if(event.key==='Escape'){suppressClick=true;clear();}}
    tool.onpointerdown=e=>{
      if(e.button!==0)return;
      origin={x:e.clientX,y:e.clientY};suppressClick=false;tool.setPointerCapture(e.pointerId);
      document.addEventListener('keydown',cancel);
    };
    const hit=(x:number,y:number)=>document.elementFromPoint(x,y)?.closest<HTMLElement>('.definition-columns>[data-kind=column]');
    tool.onpointermove=e=>{
      if(!origin)return;
      if(!dragging&&Math.hypot(e.clientX-origin.x,e.clientY-origin.y)>5){
        dragging=true;suppressClick=true;layerTools.classList.add('column-placing');
        for(const column of item.parent!.children){
          const control=paperNodes.get(column);if(!control)continue;
          const frame=paperFrame(control);targets.set(frame,column);
          frame.classList.add('node-drop');frame.dataset.dropLabel='วาง'+name;
        }
      }
      if(dragging){const over=hit(e.clientX,e.clientY);for(const frame of targets.keys())frame.classList.toggle('node-drop-over',over===frame);}
    };
    tool.onpointerup=e=>{
      const frame=dragging&&hit(e.clientX,e.clientY),target=frame&&targets.get(frame);
      clear();if(target)addContent(target.ref,type);
    };
    tool.onpointercancel=()=>{suppressClick=true;clear();};
    columnMenu.append(tool);
  }
  const del=button('ลบ '+item.label,()=>ask('ลบ '+item.label,[],()=>stage({kind:'layout-column',at,action:'remove'}),
    item.children.length?'ลบเนื้อหาภายใน '+item.children.length+' รายการด้วย':'คอลัมน์นี้ว่าง'));
  del.disabled=columns.length<=1;columnMenu.append(del);
}
function liveDividerLimits(at:Ref,left:number){
  const grid=plainBodyTable(draft.definition,at);
  return grid&&tableDividerLimits(grid.table,grid.fragment,left,{definition:draft.definition,at});
}
function mountTableDivider(selected:Outline,frameOwner=false){
  if(selected.type==='table'&&paperAuthoring&&canUsePaperCommands()){
    const grid=windowGrid(draft.definition,selected.ref)??plainBodyTable(draft.definition,selected.ref);
    const el=paperNodes.get(selected)?.closest('.definition-table')?.querySelector('table');
    if(!grid||!el?.rows[0])return;
    const {table}=grid;
    const widths=table.columns!.map(c=>c.width?lengthInPoints(c.width):0);
    const columns=Array.from(el.querySelectorAll<HTMLTableColElement>(':scope > colgroup > col'));
    if(columns.length!==widths.length||widths.some(w=>w<=0))return;
    const clear=Array.from(el.rows[0].cells).slice(0,-1).map((td,i)=>
      mountColumnEdges(td,widths,i,(left,fraction)=>{
        if(selection===selected&&canUsePaperCommands())tryStage({
          kind:'table-divider',at:selected.ref,cell:selected.ref,left,fraction,frameOwner:true
        });
      },{columns:[columns],linked:false,rightOnly:true,deferLimits:el.hasAttribute('data-windowed'),
        limits:left=>liveDividerLimits(selected.ref,left)}));
    return ()=>clear.forEach(remove=>remove());
  }
  let cell:Outline|undefined=selected;
  while(cell&&cell.type!=='table-cell')cell=cell.parent;
  const table=cell?.parent?.parent;
  if(!cell||table?.type!=='table')return;
  const control=paperNodes.get(cell),td=control?.closest('td');
  if(!td||(!frameOwner&&td.colSpan!==1))return;
  const widths=(table.node?.columns??[]).map(c=>c.width?lengthInPoints(c.width):0);
  if(widths.length<2||widths.some(w=>w<=0))return;
  const cols=(el:Element)=>Array.from(el.querySelectorAll<HTMLTableColElement>(':scope > colgroup > col'));
  const groups=[cols(td.closest('table')!)];
  const column=Number(td.dataset.authoredColumn)-1,cellRef=cell.ref;
  if(frameOwner){
    const fragment=table.band?.fragment;
    if(!table.node||!fragment||groups[0].length!==widths.length)return;
    const boundaryEnd=column+td.colSpan;
    const affected=[...td.closest('table')!.querySelectorAll<HTMLTableCellElement>(':scope > tbody > tr > td[data-authored-column]')].filter(cell=>{
      const start=Number(cell.dataset.authoredColumn)-1;
      return start>=column&&start+cell.colSpan<=boundaryEnd;
    });
    for(const cell of affected)cell.dataset.frameOwnerColumn='';
    const clear=mountColumnEdges(td,widths,column,(left,fraction)=>tryStage({
      kind:'table-divider',at:table.ref,cell:cellRef,left,fraction,frameOwner:true
    }),{columns:groups,linked:false,colSpan:td.colSpan,
      limits:left=>tableDividerLimits(table.node!,fragment,left,{definition:draft.definition,at:table.ref})});
    return ()=>{
      clear();
      for(const cell of affected)delete cell.dataset.frameOwnerColumn;
    };
  }
  const bodyTable=paperAuthoring&&canUsePaperCommands()&&(windowGrid(draft.definition,table.ref)??plainBodyTable(draft.definition,table.ref));
  if(bodyTable&&groups[0].length===widths.length){
    return mountColumnEdges(td,widths,column,(left,fraction)=>tryStage({
      kind:'table-divider',at:table.ref,cell:cellRef,left,fraction,frameOwner:true
    }),{columns:groups,linked:false,deferLimits:td.closest('table')!.hasAttribute('data-windowed'),
      limits:left=>liveDividerLimits(table.ref,left)});
  }
  // Delivery Order headings live in the page header, separately from each cargo line.
  // Verify the labels, bindings and geometry before treating two tables as a pair.
  if(table.format?.key!=='cargo'&&table.ref.band!=='header')return;
  const tables=[...outlines.values()].filter(h=>h.type==='table'&&h.sectionRef.current===table.sectionRef.current&&
    h.node?.columns?.length===widths.length&&h.node.columns.every((c,i)=>c.width&&Math.abs(lengthInPoints(c.width)-widths[i])<0.001));
  const visible=tables.flatMap(h=>{
    const el=paperNodes.get(h)?.closest('.definition-table')?.querySelector('table');
    return el?[{h,el,cells:el.rows[0]?.cells}]:[];
  });
  const headers=visible.filter(({h,cells})=>h.ref.band==='header'&&cells?.[0]?.textContent?.includes('MARK AND NUMBERS')&&
    cells[1]?.textContent?.includes('DESCRIPTION OF GOODS'));
  const cargo=visible.filter(({h,cells})=>h.format?.key==='cargo'&&cells?.[0]?.querySelector('.definition-token')?.textContent?.trim()==='{{marks}}'&&
    cells[1]?.querySelector('.definition-token')?.textContent?.trim()==='{{description}}');
  if(headers.length!==1||cargo.length!==1)return;
  const header=headers[0],body=cargo[0];
  if(table!==header.h&&table!==body.h)return;
  groups.push(cols(table===body.h?header.el:body.el));
  return mountColumnEdges(td,widths,column,(left,fraction)=>tryStage({
    kind:'table-divider',at:body.h.ref,header:header.h.ref,cell:cellRef,left,fraction
  }),{columns:groups,linked:true});
}
let clearColumnEdges:(()=>void)|undefined;
function updatePaperTools(item:Outline){
  clearPaperHover();
  if(frameParentLayer?.ownerKey!==refKey(item.ref) || !canUsePaperCommands())frameParentLayer=undefined;
  backToFrame.hidden=!frameParentLayer;
  layerTools.toggleAttribute('data-frame-parent-tools',!!frameParentLayer);
  frameResize?.refresh();
  clearColumnEdges?.();clearColumnEdges=undefined;
  stopPaperMove();layerMenu.hidden=true;layerChoice.setAttribute('aria-expanded','false');
  editColumn(item);
  const control=(frameParentLayer&&controlInFrameSheet(frameParentLayer.ownerKey))||paperNodes.get(item);
  if(control&&frameParentLayer)paperNodes.set(item,control);
  anchor?.classList.remove('node-selected-frame');
  anchor=control?paperFrame(control):undefined;
  anchor?.classList.add('node-selected-frame');
  if(anchor&&item.type==='column'&&(item.ref.band||(!paperAuthoring&&bodyLane(item)))&&!draft.readOnly&&!isSaving&&!hasConflict){
    const weights=item.parent!.node!.columns!.map(c=>c.weight??1);
    const lanes=anchor.parentElement?.children;
    const sheet=anchor.closest<HTMLElement>('.definition-sheet');
    const bounds=(frameParentLayer||bodyLane(item))&&lanes&&sheet?{
      limits:(left:number)=>layoutDividerLimits(draft.definition,item.ref,left),
      pairPoints:(left:number)=>(lanes[left].getBoundingClientRect().width+lanes[left+1].getBoundingClientRect().width)*
        Number(sheet.dataset.widthPt)/sheet.getBoundingClientRect().width
    }:undefined;
    clearColumnEdges=mountColumnEdges(anchor,weights,Number(item.ref.part!.slice(7)),(left,fraction)=>
      tryStage({kind:'column-boundary',at:item.ref,left,fraction,frameOwner:bounds?true:undefined}),undefined,bounds);
  }
  if(!clearColumnEdges&&!draft.readOnly&&!isSaving&&!hasConflict)clearColumnEdges=mountTableDivider(item,!!frameParentLayer);
  dragBox=item.inline?item.parent:item;
  // Only the actual grip gesture needs destination objects for every peer.
  const enabled=dragBox&&!draft.readOnly&&!isSaving&&!hasConflict;
  const rowOrder=enabled&&currentRowOrder(dragBox!);
  const options=enabled&&!rowOrder?paperDrops(dragBox!):[];
  const canOrder=rowOrder?!rowOrder.up||!rowOrder.down:options.some(drop=>drop.edge);
  const canPlace=options.some(drop=>!drop.edge&&!drop.blocked);
  if(!options.length&&!canOrder)dragBox=undefined;
  movementRole.textContent=draft.readOnly?'อ่านอย่างเดียว':dragBox
    ?(item.inline?'ย้ายทั้งกล่อง':canOrder&&canPlace?'สลับ / ย้ายเข้า':canOrder?'สลับลำดับ':canPlace?'ย้ายเข้า':'ดูข้อจำกัด')
    :item.ref.part||['header','footer','table-cell'].includes(item.type)?'อยู่กับ '+(item.parent?itemType(item.parent):'โครง'):'คงตำแหน่ง';

  const kind=itemType(item),label=item.label.replace(/^\{\{(.+)\}\}$/,'$1');
  // A paragraph label can lag while its editor is live. Use the scope
  // controls for the exact cell/row/column, not a copy of the typed value.
  const inContainer=item.type==='text-block'&&item.parent&&
    (item.parent.type==='table-cell'||bodyLane(item.parent));
  const caption=inContainer?'ข้อความ':label===kind||label.startsWith(kind+' ')?label:kind+' · '+label;
  const scope=item.type==='table-cell'&&item.parent?.type==='table-row'?caption+' · '+item.parent.label:caption;
  paperSelectionCaption.textContent=scope;paperSelectionCaption.title=scope;
  nodeCaption.hidden=!!dragBox;nodeCaption.textContent=scope;nodeCaption.title=scope;
  grip.hidden=!dragBox;
  if(dragBox){
    const name='ย้าย'+itemType(dragBox);
    grip.textContent='⠿ '+scope;grip.setAttribute('aria-label',name);grip.title=name+' · '+dragBox.label;
  }
  if(frameParentLayer){
    dragBox=undefined;grip.hidden=true;nodeCaption.hidden=false;nodeCaption.textContent=frameParentLayer.label;
    nodeCaption.title=frameParentLayer.label;columnEdit.hidden=true;
    movementRole.textContent=item.type==='table-cell'?'ลากเส้นแบ่งร่วม · มีผลทุกแถวในตาราง':'ลากเส้นแบ่ง · แบ่งพื้นที่กับคอลัมน์ข้างเคียง';
  }
  hitStack=[...new Set([item,...pointHits])];
  for(let parent=item.parent;parent;parent=parent.parent)if(!hitStack.includes(parent))hitStack.push(parent);
  updateTableScope(item);
  parentChoice.textContent=item.parent?'เลือก'+itemType(item.parent):'';
  if(item.parent&&item.parent.label!==itemType(item.parent)){
    const label=item.parent.label;
    parentChoice.title=label;
    if(item.parent.type==='table-cell'||item.parent.type==='table-row'||item.parent.type==='column'){
      parentChoice.textContent='เลือก'+label;
    }
  }else parentChoice.removeAttribute('title');
  layerMenu.replaceChildren(...hitStack.map(candidate=>{
    const name=itemType(candidate);
    const choice=button(name+(candidate.label===name?'':' · '+candidate.label),()=>selectPaperLayer(candidate,layerChoice));
    previewOnChoice(choice,()=>candidate);
    return choice;
  }));
  positionNodeTools();
}
function startPaperMove(){
  const box=dragBox;
  if(!box||draft.readOnly||hasConflict||isSaving)return;
  cellAdd?.cancel();
  select(box,false);
  const source=paperNodes.get(box);if(!source)return;
  for(const drop of paperDrops(box)){
    const control=paperNodes.get(drop.target);
    if(!control||!control.isConnected)continue;
    const el=paperFrame(control);
    if(!el.getClientRects().length)continue;
    dropCells.set(el,drop);el.tabIndex=0;el.classList.add('node-drop');el.dataset.dropLabel=drop.label;
    if(drop.edge)el.dataset.dropEdge=drop.edge;
    if(drop.blocked)el.dataset.dropBlocked=drop.blocked;
  }
  if(!dropCells.size)return;
  clearPaperHover();
  paper.dataset.movingNode='';
  paperFrame(source).classList.add('node-drag-source');layerTools.classList.add('moving');
  const row=box.parent?.parent;
  const host=box.format??box.band??box.sectionRef.current.source;
  const repeat=row&&host.repeats?.some(rule=>rule.rowTemplateId===row.id);
  grip.textContent='⠿ '+box.label+(repeat?' · ทุกแถวที่วนซ้ำ':'');layerChoice.disabled=parentChoice.disabled=true;positionNodeTools();
  nodeToolFrame?.flush();
}
function placePaperBox(cell?:HTMLElement){
  const target=cell&&dropCells.get(cell),source=dragBox;
  stopPaperMove();
  if(target?.blocked){
    explainDrop(target);
    if(source&&target.fields&&target.change.kind==='move'){
      const change=target.change,fields=target.fields,section=target.target.sectionRef.current;
      const inputs=fields.map((field,index)=>{
        const type=source.sectionRef.current.inputSchema.fields[field.key]?.type;
        const options:[string,string][]=Object.entries(section.inputSchema.fields)
          .filter(([,f])=>f.type===type&&['string','date','link'].includes(type)).map(([key])=>[key,key]);
        return {key:String(index),label:(source.type==='area'?field.format+' · ':'')+field.key+' → '+section.label,options};
      });
      if(inputs.some(input=>!input.options.length)){
        dropReason.append(' · ประกาศตัวแปรชนิดเดียวกันใน Section ปลายทางก่อน');return;
      }
      const rebind=button('เลือกตัวแปรปลายทาง',()=>{
        ask('ย้าย '+source.label+' ไป '+target.target.label,inputs.map(i=>({...i,options:[['','เลือกตัวแปร'],...i.options]})),values=>{
          const bindings=Object.fromEntries(fields.map((field,index)=>[field.id,values[String(index)]]));
          stage({...change,bindings});
        },'เปลี่ยนทุกจุดใน Format ที่ใช้ตัวแปรเดิม · ย้อนทั้งการย้ายและการผูกได้ในครั้งเดียว');
      });
      dropReason.append(' ',rebind);rebind.focus({preventScroll:true});
    }
    return;
  }
  if(source&&target)tryStage(target.change);
}
function cellAt(x:number,y:number){return dropUnder(document.elementFromPoint(x,y));}
grip.addEventListener('pointerdown',e=>{
  if(e.button!==0)return;
  pointerStart={x:e.clientX,y:e.clientY};dragged=false;grip.setPointerCapture(e.pointerId);
});
grip.addEventListener('pointermove',e=>{
  if(!pointerStart)return;
  if(!dragged&&Math.hypot(e.clientX-pointerStart.x,e.clientY-pointerStart.y)>5){dragged=true;startPaperMove();}
  if(dragged){
    const view=paperViewport.getBoundingClientRect();
    if(!cellAt(e.clientX,e.clientY)&&e.clientY>=view.top&&e.clientY<=view.bottom){
      if(e.clientY<view.top+36)paperViewport.scrollTop-=28;
      else if(e.clientY>view.bottom-36)paperViewport.scrollTop+=28;
    }
    const over=cellAt(e.clientX,e.clientY);explainDrop(over&&dropCells.get(over));for(const el of dropCells.keys())el.classList.toggle('node-drop-over',el===over);}
});
grip.addEventListener('pointerup',e=>{
  pointerStart=undefined;if(dragged)placePaperBox(cellAt(e.clientX,e.clientY));
});
grip.addEventListener('pointercancel',()=>{pointerStart=undefined;dragged=false;stopPaperMove();});
grip.addEventListener('click',()=>{
  if(!dragged){
    if(dropCells.size)stopPaperMove();
    else{startPaperMove();dropCells.keys().next().value?.focus({preventScroll:true});}
  }
  dragged=false;
});
paper.addEventListener('focusin',e=>{
  if(dropCells.size){
    const target=dropUnder(e.target as HTMLElement);
    explainDrop(target&&dropCells.get(target));
    for(const el of dropCells.keys())el.classList.toggle('node-drop-over',el===target);
  }
});
paper.addEventListener('pointerover',e=>{
  if(dropCells.size){
    const target=dropUnder(e.target as Element);
    explainDrop(target&&dropCells.get(target));
    for(const el of dropCells.keys())el.classList.toggle('node-drop-over',el===target);
  }
});
q('build-left-tabs').addEventListener('click',()=>{
  pointerStart=undefined;
  stopPaperMove();
  clearPaperHover();
});
document.addEventListener('pointerdown',event=>{
  if(!dropCells.size||dragged||!(event.target instanceof Node))return;
  if(!paper.contains(event.target)&&!layerTools.contains(event.target))stopPaperMove();
});
paper.addEventListener('click',e=>{
  if(!dropCells.size)return;
  e.preventDefault();e.stopImmediatePropagation();placePaperBox(dropUnder(e.target as Element));
},true);
document.addEventListener('keydown',e=>{
  if((e.key==='Enter'||e.key===' ')&&e.target instanceof HTMLElement&&dropCells.has(e.target)){
    const blocked=dropCells.get(e.target)?.blocked;
    e.preventDefault();placePaperBox(e.target);nodeToolFrame?.flush();if(!blocked)grip.focus({preventScroll:true});return;
  }
  if(e.key==='Escape'&&!columnMenu.hidden&&!document.querySelector('dialog[open]')){
    columnMenu.hidden=true;columnEdit.setAttribute('aria-expanded','false');columnEdit.focus();
  }
  if(e.key==='Escape'&&(dropCells.size||!layerMenu.hidden)){
    pointerStart=undefined;stopPaperMove();layerMenu.hidden=true;layerChoice.setAttribute('aria-expanded','false');layerChoice.focus();e.preventDefault();
  }
});
paperViewport.addEventListener('scroll',positionNodeTools,{passive:true});
new ResizeObserver(([entry])=>{
  paperViewportVisible=entry.contentRect.width>0;
  positionNodeTools();positionPaperContext();
}).observe(paperViewport);
function sizeWorkspace(){
  if(!workspace.offsetWidth)return;
  const top=Math.round(editor.getBoundingClientRect().top+window.scrollY);
  editor.style.setProperty('--workbench-top',top+'px');
}
const chromeSize=new ResizeObserver(sizeWorkspace);
for(const part of [editorTitle,status,q('structure-pending'),buildRuler])chromeSize.observe(part);
window.addEventListener('resize',sizeWorkspace);
let lastBuildWidth=window.innerWidth;
window.addEventListener('resize',()=>{
  if(lastBuildWidth!==window.innerWidth)resetDockOrigin(paper);
  lastBuildWidth=window.innerWidth;
});
new ResizeObserver(()=>{if(!unifiedPaper||!showingPreview)fitPaper();}).observe(paperViewport);
q('zoom-in').addEventListener('click',()=>zoomPaper(25));
q('zoom-out').addEventListener('click',()=>zoomPaper(-25));
q('show-guides').addEventListener('click',()=>{
  const control=q('show-guides'),show=control.getAttribute('aria-pressed')!=='true';
  control.setAttribute('aria-pressed',String(show));
  paper.classList.toggle('show-guides',show);
  q('guide-legend').hidden=paperAuthoring||!show;
});
q('show-handles').addEventListener('click',()=>{
  const control=q('show-handles'),show=control.getAttribute('aria-pressed')!=='true';
  control.setAttribute('aria-pressed',String(show));
  paper.classList.toggle('show-handles',show);
  floatingTextTools?.refresh();
});
function tryStage(change:Change){
  try{stage(change);}catch(e){status.textContent=e instanceof Error?e.message:'แก้โครงไม่สำเร็จ';}
}
function addSection(){ask('เพิ่ม Section',[{key:'label',label:'ชื่อส่วนเอกสาร'}],v=>stage({kind:'section',label:v.label}));}
q('add-section').addEventListener('click',addSection);
q('add-palette-section').addEventListener('click',()=>{
  if(canUsePaperCommands()&&finishPaperLiteral(true)){
    cellAdd?.cancel();
    addSection();
  }
});
// A one-step replay of this insertion only. Any subsequent edit or draft
// change invalidates it, including edits made directly in a paragraph.
const replayTable=button('ทำซ้ำการแทรกตาราง',()=>{
  const replay=undoneTable;
  if(!replay||replay.base!==draft.definition||!canUsePaperCommands()||pendingSave||compactPreviewOnly())return;
  stageDefinition(replay.definition,replay.table,'node');
  history[history.length-1].insertedTable=replay.table;
  focusTableStart(replay.table);
});
replayTable.id='redo-table';
replayTable.hidden=true;
q('structure-pending').after(replayTable);
function clearTableReplay(){
  undoneTable=undefined;
  if(!replayTable.hidden)replayTable.hidden=true;
}
q('undo-structure').addEventListener('click',()=>{
  if(isSaving||hasConflict)return;
  const prior=history.pop();
  if(!prior)return;
  const definition=draft.definition;
  showDraft({...draft,definition:prior.definition},prior.selection);
  if(prior.insertedTable){
    undoneTable={base:prior.definition,definition,table:prior.insertedTable};
    replayTable.hidden=false;
  }
  if(prior.focusPaper)focusPlacedCell();
  status.textContent='ย้อนการแก้โครงขั้นล่าสุดแล้ว';
});
q('discard-structure').addEventListener('click',()=>{
  if(isSaving||pendingSave||hasConflict||!savedDefinition)return;
  ask('ยกเลิกการแก้โครงทั้งหมด',[],()=>{
    localParagraphInput.clear();history.length=0;showDraft({...draft,definition:savedDefinition!},selection?.ref);
    status.textContent='กลับไปใช้โครงที่บันทึกล่าสุดแล้ว';
  },'การแก้ในหน้านี้จะถูกทิ้ง');
});
let accessLost=false;
function paragraphTexts(definition:Definition){
  const texts=new Map<string,string>();
  function visit(value:unknown,path:string){
    if(!value||typeof value!=='object')return;
    if(Array.isArray(value)){value.forEach((child,index)=>visit(child,path+'/'+index));return;}
    const obj=value as Record<string,unknown>;
    const key=typeof obj.id==='string'?path.slice(0,path.lastIndexOf('/')+1)+obj.id:path;
    if(obj.type==='text-block'&&Array.isArray(obj.children)){
      texts.set(key,(obj.children as Inline[]).map(p=>p.type==='line-break'?'\n':p.type==='field-ref'?'{{'+p.key+'}}':p.text??'').join(''));
    }else for(const [name,child] of Object.entries(obj))visit(child,key+'/'+name);
  }
  visit(definition.sections,'sections');visit(definition.areaFormats,'formats');return texts;
}
let stoppedLiteralInput:string[]=[];
function localLiteralInput(text:string|undefined){
  if(text===undefined)return [];
  return (literalEdit?.typed??[]).filter(chunk=>text.includes(chunk.text)).map(chunk=>chunk.text);
}
function stopCompanyEditing(){
  sharedText?.close();
  if(accessLost)return;
  const pending=pendingLiteralText();
  stoppedLiteralInput=localLiteralInput(pending);
  finishPaperLiteral(false);
  previewPreload.clear();
  accessLost=true;hasConflict=true;
  const previous=savedDefinition?paragraphTexts(savedDefinition):new Map<string,string>();
  const changed=[...paragraphTexts(draft.definition)].filter(([key,value])=>value&&value!==previous.get(key));
  const recovered=q<HTMLTextAreaElement>('recovery-text');
  const recoveryTexts=changed.map(([,value])=>value);
  if(pending)recoveryTexts.push(pending);
  recovered.value=recoveryTexts.join('\n\n');
  q('draft-recovery').hidden=false;q('recovery-label').hidden=!recoveryTexts.length;q('copy-recovery').hidden=!recoveryTexts.length;
  status.textContent=embedded?embedAccessExpired+' · การแก้ไขยังไม่ถูกบันทึก':
    'บันทึกไม่ได้แล้ว · การแก้ไขยังไม่ถูกบันทึกในบริษัท';
  refreshButtons();
}
q('copy-recovery').onclick=async()=>{
  const field=q<HTMLTextAreaElement>('recovery-text');
  try{await navigator.clipboard.writeText(field.value);q('recovery-result').textContent='คัดลอกข้อความแล้ว';}
  catch{field.focus();field.select();q('recovery-result').textContent='เลือกข้อความไว้แล้ว ใช้คำสั่งคัดลอกของเครื่อง';}
};
let readLost=false;
function closeRevokedDraft(showUnsavedText=true){
  sharedText?.close();
  if(readLost)return;
  previewPreload.clear();
  readLost=true;
  pausedTrial=undefined;
  const recovery=q('draft-recovery');
  const changed=[...stoppedLiteralInput,...localLiteralInput(pendingLiteralText())];
  finishPaperLiteral(false);stoppedLiteralInput=[];
  for(const chunks of localParagraphInput.values()){
    const item=outlines.get(refKey(chunks[0].ref));
    const value=item?.inline?.text??item?.node?.children?.map(part=>part.type==='line-break'?'\n':part.type==='field-ref'?'{{'+part.key+'}}':part.text??'').join('');
    if(value)for(const chunk of chunks)if(value.includes(chunk.text))changed.push(chunk.text);
  }
  localParagraphInput.clear();
  const recoveryText=showUnsavedText?changed.join('\n\n'):'';
  q<HTMLTextAreaElement>('recovery-text').value=recoveryText;
  q('recovery-label').hidden=q('copy-recovery').hidden=!recoveryText;
  recovery.querySelector('[role=alert]')!.textContent=embedded?embedAccessExpired:recoveryText?'สิทธิ์เปิดโครงนี้สิ้นสุดลง เก็บข้อความที่แก้ก่อนออกจากหน้านี้':
    readPreviewRequested?'เปิด Preview ไม่ได้ กรุณาตรวจสิทธิ์จากคลังโครงเอกสาร':'สิทธิ์เปิดโครงนี้สิ้นสุดลง';
  if(!embedded){
    const home=document.createElement('a');
    home.href=readPreviewRequested?(editorDetailsLink?.href??editorLibraryLink.href):editorLibraryLink.href;
    home.textContent=readPreviewRequested&&editorDetailsLink?'กลับรายละเอียดโครงเอกสาร':'กลับคลังโครงเอกสาร';
    recovery.append(home);
  }
  recovery.hidden=false;
  document.querySelectorAll('dialog[open]').forEach(dialog=>(dialog as HTMLDialogElement).close());
  document.body.replaceChildren(recovery);document.title='สิทธิ์เปิดโครงสิ้นสุดลง · FlowDoc';
  history.length=0;
  if(!showUnsavedText){
    editorSession=undefined;
    trialForm?.dispose();
    trialForm=undefined;
    pendingSave=undefined;
  }
}
let checkingAccess=false;
async function checkEditingAccess(){
  if(!company||paperOnly||sharedPreview||!templateId||!draft||document.hidden||isSaving||readLost||checkingAccess||editorSession)return;
  checkingAccess=true;
  const checkedDraft=draft;
  const checkedSubmissionStatus=draft.submissionStatus;
  try{
    const response=await fetch(endpoint+'/access',{cache:'no-store',headers:editorAccountHeaders,signal:AbortSignal.timeout(5000)});
    const denied=response.status===403||response.status===404||Boolean(submissionId&&response.status===401);
    if(!denied&&!response.ok)return;
    const rights:{canRead:boolean;reviewBlocked?:boolean;canReview:boolean;readOnly:boolean;submissionStatus?:ReviewSubmission['status']}|undefined=
      denied?undefined:await response.json();
    if(checkedDraft!==draft||isSaving||editorSession||(submissionId&&draft.submissionStatus!==checkedSubmissionStatus))return;
    const unsaved=isDirty()||pendingLiteralText()!==undefined;
    if(!rights?.canRead){
      if(submissionId){cancelPreview();closeRevokedDraft(false);}
      else if(unsaved||accessLost)closeRevokedDraft();
      else location.replace((submissionId&&editorDetailsLink?.href)||('/library.html?'+new URLSearchParams({phase1:'1',company})));
      return;
    }
    if(hasConflict)return;
    if(rights.readOnly!==!!draft.readOnly){
      if(unsaved&&rights.readOnly)stopCompanyEditing();
      else if(!unsaved)location.reload();
      return;
    }
    if(rights.canReview!==!!draft.canReview||!!rights.reviewBlocked!==!!draft.reviewBlocked||
      (submissionId&&rights.submissionStatus&&rights.submissionStatus!==draft.submissionStatus)){
      draft.reviewBlocked=rights.reviewBlocked;
      draft.canReview=rights.canReview;
      if(submissionId&&rights.submissionStatus)draft.submissionStatus=rights.submissionStatus;
      delete reviewButton.dataset.locked;
      reviewNotice.textContent=rights.canReview&&rights.reviewBlocked?'คุณร่วมแก้ร่างนี้ ต้องให้ผู้ตรวจอีกคนยืนยัน':
        submissionId&&draft.submissionStatus?reviewSubmissionStatus(draft.submissionStatus):
        rights.canReview?'คุณยืนยันตรวจร่างนี้ได้แล้ว':'สิทธิ์ตรวจร่างถูกถอนแล้ว';
      updateDraftHeader();
    }
  }catch{/* A network interruption cannot establish a change in permissions. */}
  finally{checkingAccess=false;}
}
async function checkEmbeddedAccess(){
  if(!embedded||document.hidden||readLost||checkingAccess)return;
  checkingAccess=true;
  try{
    const response=await editorFetch(endpoint+'/access',{signal:AbortSignal.timeout(5000)});
    if(handleEmbedAccess(response)||!response.ok||!draft||readLost)return;
    const list=response.headers.get('X-FlowDoc-Editor-Actions');
    if(list===null)return;
    // A new grant always requires a new launch. Drop revoked controls immediately.
    const actions=new Set(list.split(','));
    const lostSave=embedded.canSave&&!actions.has(embedded.saveGrant);
    const lostStatus=embedded.canReadStatus&&!actions.has('editor.submissionStatus');
    const lostSubmit=embedded.canSubmitReview&&!actions.has('editor.submit');
    const lostPreview=embedded.canPreview&&!actions.has('preview.view');
    if(!lostSave&&!lostStatus&&!lostSubmit&&!lostPreview)return;
    notifyEditorParent('permissionsChanged');
    if(lostSubmit)embedded.canSubmitReview=false;
    if(lostStatus){
      embedded.canReadStatus=false;
      reviewStatusRequest?.abort();
      latestReviewSubmission=undefined;
      reviewStatusError='';
      reviewStatusLoaded=true;
    }
    if(lostPreview){
      embedded.canPreview=false;
      if(showingPreview)changeMode('define');
    }
    if(lostSave){
      embedded.canSave=false;
      if(isDirty()||pendingSave||isSaving||literalEdit||liveLine){
        stopCompanyEditing();
      }else if(!showingPreview)showDraft({...draft,readOnly:true},selection?.ref);
      draft.readOnly=true;
    }
    refreshButtons();
  }catch{/* Wait for a definitive access response on the next check. */}
  finally{checkingAccess=false;}
}
const embedAccessTimer=embedded?window.setInterval(()=>void checkEmbeddedAccess(),5000):undefined;
if(embedded){
  window.addEventListener('focus',()=>void checkEmbeddedAccess());
  document.addEventListener('visibilitychange',()=>void checkEmbeddedAccess());
}
if(company&&!paperOnly&&!sharedPreview){
  window.setInterval(()=>void checkEditingAccess(),5000);
  window.addEventListener('focus',()=>void checkEditingAccess());
}
const sessionDialog=q<HTMLDialogElement>('editor-session-dialog');
const sessionForm=q<HTMLFormElement>('editor-session-form');
const sessionPassword=q<HTMLInputElement>('editor-session-password');
const sessionStatus=q('editor-session-status');
const draftKeyDialog=q<HTMLDialogElement>('draft-key-dialog');
const draftKeyForm=q<HTMLFormElement>('draft-key-form');
const draftKeyInput=q<HTMLInputElement>('draft-key-input');
const draftKeyPrefix='editor-draft-';
let signingIn=false;
type SessionAction='preview'|'save';
let editorSession:{action:SessionAction;draft:Draft;endpoint:string;templateId:string|null;returnAfterSave?:TrialReturn}|undefined;
const sessionLocked=q('editor-session-locked');
const sessionLockedMessage=q('editor-session-locked-message');
const sessionReopen=q<HTMLButtonElement>('editor-session-reopen');
const editorMain=document.querySelector('main')!;
let resumingPreviewSession=false;
function recoverDraftKey(){
  draftKeyInput.setCustomValidity('');
  const current=draft.docKey??'';
  draftKeyInput.value=current.startsWith(draftKeyPrefix)?current.slice(draftKeyPrefix.length):'';
  if(!draftKeyDialog.open)draftKeyDialog.showModal();
  draftKeyInput.select();
}
draftKeyInput.oninput=()=>draftKeyInput.setCustomValidity('');
q('draft-key-cancel').onclick=()=>draftKeyDialog.close();
draftKeyDialog.addEventListener('close',()=>{
  if(!isSaving&&!saveDraft.disabled)saveDraft.focus();
});
draftKeyForm.onsubmit=event=>{
  event.preventDefault();
  if(templateId||isSaving||pendingSave||draft.readOnly)return;
  const key=draftKeyInput.value.trim(),docKey=draftKeyPrefix+key;
  if(!/^[a-z0-9-]{1,42}$/.test(key)||docKey===draft.docKey){
    draftKeyInput.setCustomValidity('กรอกรหัสใหม่โดยใช้ a–z ตัวเลข หรือ - ไม่เกิน 42 ตัว');
    draftKeyInput.reportValidity();
    return;
  }
  // The key is separate from edits on the paper. An undo after a failed retry
  // should retain the new key while restoring the previous content.
  const withDocKey=(definition:Definition)=>({...definition,docKey});
  draft={...draft,docKey,definition:withDocKey(draft.definition)};
  for(const entry of history)entry.definition=withDocKey(entry.definition);
  draftKeyDialog.close();
  void saveStructure();
};
function openSessionDialog(){
  if(!editorSession||!editorLogin||sessionDialog.open||signingIn)return;
  q<HTMLInputElement>('editor-session-login').value=decodeURIComponent(editorLogin);
  sessionStatus.textContent='';
  sessionDialog.showModal();
  sessionPassword.focus();
}
function resumeEditorSession(action:SessionAction,openDialog=true,returnAfterSave?:TrialReturn){
  sharedText?.close();
  if(editorSession)return;
  if(!editorAccount||!editorLogin){
    status.textContent='เซสชันหมดอายุ กรุณาเปิดร่างจากคลังโครงเอกสาร';
    return;
  }
  editorSession={action,draft,endpoint,templateId,returnAfterSave};
  if(action==='preview'&&paperEdit&&!pendingTrialReturn){
    const {key,occurrence,pageIndex}=paperEdit;
    const caret=trialPaperValue.selectionStart;
    pendingTrialReturn={point:{key,occurrence,pageIndex,offset:caret},template:templateId,
      shape:previewInputShape(draft.definition),caret};
  }
  const previewPosition=showingPreview?paperAnchor(previewPaper,previewSheets()):undefined;
  cancelPreview();
  pendingPaperAnchor=previewPosition??pendingPaperAnchor;
  document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach(dialog=>dialog.close());
  editorMain.hidden=editorMain.inert=true;
  sessionLocked.hidden=false;
  sessionReopen.hidden=false;
  sessionLockedMessage.textContent='งานยังอยู่ในแท็บนี้ กรุณาเข้าสู่บัญชีเดิมเพื่อทำต่อ';
  if(openDialog)openSessionDialog();
  else sessionReopen.focus();
}
function handleWorkspacePreviewAccess(response:Response){
  if(handleEmbedAccess(response))return true;
  if(!workspaceRenderer)return false;
  const retry=resumingPreviewSession;
  resumingPreviewSession=false;
  if(response.status===401&&editorAccount&&!submissionId&&!sharedPreview&&!paperOnly){
    resumeEditorSession('preview',!signingIn&&!retry);
    return true;
  }
  if([401,403,404].includes(response.status)){
    cancelPreview();
    closeRevokedDraft(false);
    return true;
  }
  return false;
}
sessionReopen.onclick=openSessionDialog;
q<HTMLAnchorElement>('editor-session-exit').href=editorLibraryLink.href;
q('editor-session-exit').onclick=event=>{
  if(!window.confirm('ออกจากร่างและทิ้งงานที่ยังอยู่ในแท็บนี้หรือไม่'))event.preventDefault();
};
q('editor-session-cancel').onclick=()=>sessionDialog.close();
sessionDialog.addEventListener('close',()=>{
  sessionPassword.value='';
  if(editorSession)sessionReopen.focus();
});
sessionForm.addEventListener('submit',async event=>{
  event.preventDefault();
  const recovery=editorSession;
  if(signingIn||!recovery)return;
  signingIn=true;
  const submit=sessionForm.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  submit.disabled=true;
  sessionStatus.textContent='กำลังเข้าสู่ระบบ…';
  try{
    const body=JSON.stringify({login:q<HTMLInputElement>('editor-session-login').value,password:sessionPassword.value});
    sessionPassword.value='';
    const response=await fetch('/login',{method:'POST',headers:{'Content-Type':'application/json',...editorAccountHeaders},
      body,signal:AbortSignal.timeout(15000)});
    if(!sessionDialog.open||editorSession!==recovery)return;
    if(!response.ok){
      sessionStatus.textContent=response.status===401?'เข้าสู่บัญชีเดิมไม่สำเร็จ กรุณาตรวจรหัสผ่าน':
        response.status===429?'ลองหลายครั้งแล้ว กรุณารอสักครู่':'เข้าสู่ระบบไม่ได้ในขณะนี้ การแก้ไขยังอยู่';
      sessionPassword.focus();
      return;
    }
    if(recovery.templateId){
      const check=await fetch(recovery.endpoint,{headers:editorAccountHeaders,cache:'no-store',signal:AbortSignal.timeout(15000)});
      if(!sessionDialog.open||editorSession!==recovery)return;
      if(check.status===403||check.status===404){
        closeRevokedDraft(false);
        return;
      }
      if(!check.ok){
        sessionStatus.textContent='ยังยืนยันสิทธิ์ของร่างไม่ได้ กรุณาลองอีกครั้ง';
        return;
      }
      const reply=await check.json() as ServiceReply;
      if(!sessionDialog.open||editorSession!==recovery)return;
      const authorized=reply.ok?reply.value:undefined;
      if(!authorized||authorized.templateId!==recovery.templateId||draft!==recovery.draft){
        sessionStatus.textContent='ยังระบุร่างเดิมไม่ได้ กรุณาตรวจจากคลังโครงเอกสาร';
        return;
      }
      if(!recovery.draft.readOnly&&authorized.readOnly){
        closeRevokedDraft(false);
        return;
      }
      if(recovery.action==='preview'&&(authorized.revision!==draft.revision||authorized.fingerprint!==draft.fingerprint)){
        sessionStatus.textContent='ร่างมีรุ่นใหม่แล้ว งานในแท็บนี้ยังอยู่ เปิดคลังในอีกแท็บเพื่อตรวจรุ่นล่าสุด';
        return;
      }
    }
    editorSession=undefined;
    sessionDialog.close();
    sessionLocked.hidden=true;
    editorMain.hidden=editorMain.inert=false;
    if(recovery.action==='save')await saveStructure(recovery.returnAfterSave);
    else {
      status.textContent='กลับเข้าใช้งานแล้ว';
      resumingPreviewSession=true;
      if(trialForm)trialForm.refresh();
      else await loadPreview();
    }
  }catch{sessionStatus.textContent='ติดต่อระบบไม่ได้ การแก้ไขยังอยู่';}
  finally{signingIn=false;submit.disabled=false;}
});
async function saveStructure(returnAfterSave?:TrialReturn){
  if(embedded&&!embedded.canSave)return;
  if(openingRows||openingFailed||compactPreviewOnly()||editorSession)return;
  if(literalEdit&&!finishPaperLiteral(true))return;
  if((!isDirty()&&!pendingSave)||isSaving||hasConflict||draft.readOnly&&!paged&&!limitedEdit()||!!invalidInspector)return;
  if(paged&&(isLoading||!paged.edits.size||!templateId))return;
  if(paged)sliceRequest?.abort();
  if(!pendingSave&&updateImportedCounts(draft.definition,countGroups()).invalid){
    status.textContent='บันทึกไม่ได้ · ตรวจช่องจำนวนในกลุ่มที่ยอดรวมเป็น — แล้วใส่จำนวนเต็มตั้งแต่ 0';return;
  }
  const linkedIssue=!paged&&linkedColumnIssue(draft.definition);
  if(linkedIssue&&!pendingSave){
    const table=outlines.get(refKey(linkedIssue.at));
    if(table)select(table,true);
    status.textContent='บันทึกยังไม่ได้ · '+linkedIssue.message+' · ใช้ «'+linkedColumnLabel+'»';
    return;
  }
  const started=performance.now(), keep=selection?.ref;
  previewPreload.clear();
  saveTimings.cancel();
  let stateReady:(()=>void)|undefined;
  let savedForReturn=false,rowsSaved=false;
  savingToPreview=Boolean(returnAfterSave);
  isSaving=true;refreshButtons();
  status.textContent='กำลังตรวจโครงกับ Core และบันทึก…';
  try{
    const attempt=pendingSave=paged?pendingSave??paged.saveRequest(endpoint+'/structure'):
      draftSaveRequest(pendingSave,templateId?endpoint+'/structure':editorApi,
        templateId?'PUT':'POST',draft.definition,draft.revision);
    const response=await editorFetch(attempt.url,{method:attempt.method,headers:{'Content-Type':'application/json',...editorAccountHeaders,
      ...(paged?{'X-FlowDoc-Row-Ack':'1'}:{})},
      body:attempt.body,signal:AbortSignal.timeout(20000)});
    if(readLost||handleEmbedAccess(response))return;
    if(response.status===401){resumeEditorSession('save',!signingIn,returnAfterSave);return;}
    if(!draftSaveNeedsRetry(response.status))pendingSave=undefined;
    if(company&&(response.status===403||response.status===404)){
      stopCompanyEditing();return;
    }
    const result=await response.json() as ServiceReply;
    const readAt=performance.now();
    if(response.status===409&&result.issues?.[0]?.code==='STALE_CURRENT'){
      sharedText?.close();
      hasConflict=true;conflict.hidden=false;q<HTMLDetailsElement>('advanced-details').open=true;status.textContent='มีฉบับใหม่กว่า · การแก้โครงในหน้านี้ยังอยู่';return;
    }
    const issue=result.issues?.[0];
    if(response.status===409&&attempt.method==='POST'&&issue?.code==='TEMPLATE_IDENTITY_CONFLICT'&&issue.path==='docKey'){
      status.textContent='บันทึกร่างไม่ได้ · กรุณาใช้รหัสโครงอื่น';
      recoverDraftKey();
      return;
    }
    if(response.ok&&result.ok&&paged&&result.value&&!result.value.definition){
      sharedText?.saved(paged.page.draft,paged.edits);
      paged.acknowledge(result.value);
      previewPreload.confirm(paged.page.draft);
      rowsSaved=true;
      pendingSave=undefined;
      document.body.dataset.revision=String(draft.revision);
      status.textContent='บันทึกข้อความแล้ว · ครั้งที่ '+draft.revision;
      const revision=draft.revision;
      const timing=saveTimings.start(readAt,revision);
      stateReady=timing.state;
      afterPaint('flowdoc:structure-save',started,{revision},()=>{
        if(!readLost&&!accessLost&&!isSaving&&paged&&draft.revision===revision&&
            saveDraft.disabled&&!previewTab.disabled)timing.frame();
      });
      scheduleRows();
      return;
    }
    if(!response.ok||!result.ok||!result.value?.definition||
      (attempt.method==='PUT'&&result.value.templateId!==templateId)){
      status.textContent=issue&&!pendingSave?'Core ไม่รับโครงนี้ · '+issue.code+' · '+(issue.path??''):'ยังยืนยันผลบันทึกไม่ได้ · กดลองบันทึกอีกครั้ง';
      return;
    }
    const newer=!paged&&draftChangedAfterRequest(attempt,draft.definition);
    if(paged){
      sharedText?.close();
      paged=undefined;
      delete document.body.dataset.rowStart;
    }
    pendingSave=undefined;
    if(attempt.method==='POST'){
      templateId=result.value.templateId;endpoint=editorApi+'/'+encodeURIComponent(templateId);
      buildDrawers?.bindDraft(panelKey(templateId));
      historyReplaceDraft(templateId);
    }
    if(!newer)localParagraphInput.clear();
    history.length=0;savedDefinition=result.value.definition;cancelPreview();
    const definition=newer?{...draft.definition,templateId:result.value.templateId,
      ...(result.value.docKey?{docKey:result.value.docKey}:{})}:savedDefinition;
    await readSectionBackgrounds().catch(()=>{sectionBackgroundEnabled=false;sectionBackgrounds={};});
    if(readLost)return;
    showDraft({...result.value,definition,importedTables:result.value.importedTables??draft.importedTables,excelPreview:result.value.excelPreview??draft.excelPreview,templateImageKeys:draft.templateImageKeys,importSample:draft.importSample,importImages:draft.importImages,importBackgrounds:draft.importBackgrounds},keep);
    if(embedded)void loadReviewSubmission();
    if(showingPreview)openPreview();
    if(embedded)notifyEditorParent('saved',result.value.revision);
    status.textContent=newer?'ยืนยันการบันทึกครั้งก่อนแล้ว · ยังมีการแก้ไขใหม่ที่ต้องบันทึก':'บันทึกร่างแล้ว · ครั้งที่ '+draft.revision;
    savedForReturn=Boolean(!newer&&returnAfterSave&&pendingTrialReturn===returnAfterSave&&
      templateId===returnAfterSave.template&&draft.revision===result.value.revision);
    afterPaint('flowdoc:structure-save',started,{revision:draft.revision});
  }catch{status.textContent='ยังยืนยันผลบันทึกไม่ได้ · กดลองบันทึกอีกครั้ง';}
  finally{
    if(!rowsSaved)previewPreload.clear();
    isSaving=false;
    savingToPreview=false;
    if(!readLost){
      refreshButtons();
      if(stateReady&&!accessLost&&saveDraft.disabled&&!previewTab.disabled)stateReady();
      if(compactPreviewOnly())openCompactWorkspace();
      else if(savedForReturn&&!previewTab.disabled&&!showingPreview&&!editorSession&&!accessLost)changeMode('preview');
    }
  }
}
saveDraft.addEventListener('click',()=>void checkPaperFonts(()=>void saveStructure(),true));
saveAndReturnPreview.addEventListener('click',()=>{
  if(!saveAndReturnPreview.disabled&&pendingTrialReturn?.destination)void checkPaperFonts(()=>void saveStructure(pendingTrialReturn),true);
});
function firstTable(data:Draft){
  const fragment=data.definition.sections[0]?.source.fragment;
  const node=fragment&&nodeAt(fragment,fragment.rootIds[0]);
  return node?.type==='table'?node:undefined;
}
let previewRowsEnabled=false,previewViewEnabled=false;
let notifyPreviewView:(()=>void)|undefined;
async function readDraft(part?:string,cancel?:AbortSignal):Promise<Draft> {
  const requestHeaders=part?{'X-FlowDoc-Draft-Open':part,
    ...(sharedText&&part.startsWith('slice=0,')?{'X-FlowDoc-Shared-Text':'1'}:{})}:undefined;
  const timeout=AbortSignal.timeout(15000);
  const response=await editorFetch(paperVersion?endpoint+'/versions/'+encodeURIComponent(paperVersion):endpoint,{headers:{...sharedPreviewHeaders,...editorAccountHeaders,...requestHeaders},signal:cancel?AbortSignal.any([cancel,timeout]):timeout});
  if(cancel&&[401,403,404].includes(response.status)){
    endOpeningRows(false);
    closeRevokedDraft(false);
    throw Error('Draft unavailable');
  }
  if(embedded&&[401,403,404].includes(response.status))throw Error(embedAccessExpired);
  workingPreviewEnabled=!embedded&&response.headers.get('X-FlowDoc-Working-Preview')==='1';
  cellRulesEnabled=response.headers.get('X-FlowDoc-Cell-Rules')==='1';
  tablePositionEnabled=!embedded&&!company&&response.headers.get('X-FlowDoc-Table-Position')==='1';
  columnTablesEnabled=!embedded&&!company&&response.headers.get('X-FlowDoc-Column-Tables')==='1';
  showBodyColumns(!embedded&&!company&&response.headers.get('X-FlowDoc-Body-Columns')==='1');
  if(sharedPreview&&response.status===410)throw Error(shareUnavailable);
  const reply=await response.json() as ServiceReply & {opening?:NonNullable<typeof openingRows>;slice?:RowSlice<Draft>};
  if(response.ok&&reply.ok&&reply.slice&&part?.startsWith('slice=0,')&&templateId){
    const first=checkSlice(reply.slice,templateId,0,Number(part.slice(8)));
    previewRowsEnabled=(reply as {previewRowsEnabled?:boolean}).previewRowsEnabled===true;
    previewViewEnabled=previewRowsEnabled&&(reply as {previewViewEnabled?:boolean}).previewViewEnabled===true;
    const fonts=(first as typeof first&{textBinding?:{engineVersion:string;workerFonts:WorkerFont[]}}).textBinding;
    sharedFont=sharedText&&previewViewEnabled&&fonts?.engineVersion===__FLOWDOC_WORKER_CORE_VERSION__&&
      fonts.workerFonts?.length===1&&browserFont(fonts.workerFonts[0])?.key==='400'?fonts.workerFonts[0]:undefined;
    paged=new PagedTable(first);
    return first.draft;
  }
  if(response.ok&&reply.ok&&reply.opening&&part?.startsWith('rows=')){
    const {draft:head,rows,total}=reply.opening;
    if(head.readOnly!==true||head.templateId!==templateId||!head.fingerprint||!head.revision||
       head.definition.nodeModelVersion!==20||head.definition.sections.length!==1||
       !Number.isSafeInteger(rows)||firstTable(head)?.rowIds?.length!==rows||
       part!=='rows='+rows||!Number.isSafeInteger(total)||total<=rows||readLost)throw Error('Draft unavailable');
    openingRows=reply.opening;
    previewInputsPending=true;
    document.body.dataset.openingRows=String(rows);
    showDraft(head);
    delete document.body.dataset.editorOpening;
    // Avoid downloading the remainder before the first sheet has painted.
    if(!document.hidden){
      await document.fonts.ready;
      await new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
    }
    if(readLost)throw Error('Draft unavailable');
    return readDraft('complete');
  }
  if(!response.ok||!reply.ok||!reply.value||(!sharedPreview&&reply.value.templateId!==templateId)||
    (submissionId&&(!reply.value.readOnly||reply.value.originalTemplateId!==submittedTemplateId||
      reply.value.submissionId!==submissionId))||
    reply.value.definition.nodeModelVersion!==20||!reply.value.definition.sections.length)throw Error('Draft unavailable');
  if(sharedPreview&&reply.expiresAt){
    const time=new Intl.DateTimeFormat('th-TH',{dateStyle:'medium',timeStyle:'short'}).format(new Date(reply.expiresAt));
    q('revision').textContent='Revision '+reply.value.revision+' · ลิงก์ใช้ได้ถึง '+time;
  }
  return reply.value;
}
function cancelPreview() {
  servicePages?.stop();
  pageRanges?.stop();
  layoutRecoveryButton.hidden=true;
  stopScheduledServicePreview();
  setWaitingPaperField();
  authoritativePreview=undefined;authoritativeTrial=undefined;nextServicePreview=undefined;disposePreviewWorker();clearEditingPages();renderedTrial=undefined;
  issuePreviewId=undefined;
  pendingPreview?.abort();pendingPreview=undefined;
  if(embedded){
    for(const url of privatePreviewImages.values())URL.revokeObjectURL(url);
    privatePreviewImages.clear();
  }
  closePaperEdit();
  resetPreviewPages();paperInteractionBlocked=false;jump.disabled=true;
  preview=undefined;trialBase=undefined;previewPaper.replaceChildren();
  delete previewPaper.dataset.revision;
  delete previewPaper.dataset.run;
  q('page-number').textContent='';
  previewUtils.hidden=true;previewPageNavigation.hidden=true;
  previous.disabled=true;next.disabled=true;
}
type PreviewRows=RowSlice<Draft>&{resume?:boolean;engineVersion:string;workerFonts:WorkerFont[]};
type RowOpening={prefix:PreviewRows;worker:Worker;request:AbortController;ready:Promise<boolean>;resolve:(ok:boolean)=>void};
let rowOpening:RowOpening|undefined;
// Keep the paged-mode guard after handoff without retaining the 64-row
// source, terminated Worker or its callbacks while the Service owns the view.
let sourceOpening:RowOpening|'service'|undefined;
function releaseSourceOpening(){
  if(!sourceOpening||sourceOpening==='service')return;
  const {worker}=sourceOpening;
  sourceOpening='service';
  worker.onmessage=worker.onerror=null;
  worker.terminate();
}
function leaveSourcePreview(){
  if(!sourceOpening)return;
  releaseSourceOpening();
  sourceOpening=undefined;
  trialVersion='';
  printLayout.disabled=false;
  cancelPreview();
  pageIndex=0;
  // cancelPreview flushes the last paper edit. Preserve the same input
  // snapshot as a normal remount, without keeping the hidden form alive.
  if(trialForm&&!accessLost&&!readLost&&trialTemplateId===templateId){
    pausedTrial=trialForm.captureDraft();
    trialForm.dispose();
    trialForm=undefined;
    trialDefinition=undefined;
    q('trial-form').replaceChildren();
  }
}
function canOpenPreviewRows(session:PagedTable<Draft>){
  if(!previewRowsEnabled||!personalPreview||benchmark||compactPreviewOnly()||fullTrialTransport||resumablePreview||
    layoutRecoveryTrial||pendingTrialReturn||pageIndex||typeof Worker==='undefined'||session.page.total<100)return false;
  const {fingerprint,definition}=session.page.draft;
  return fingerprint.startsWith('rows-v1:')&&!requiresServiceFields(definition);
}
function schedulePreviewFiles(session:PagedTable<Draft>){
  if(sharedFont)return;
  previewSession.prefetchWhenIdle([previewWorkerUrl,...previewEngineFiles],()=>
    paged===session&&!isSaving&&!isLoading&&!showingPreview&&!editorSession&&!readLost&&!accessLost&&
    !hasConflict&&!pendingSave&&!previewPreload.active&&canOpenPreviewRows(session));
}
function newOpeningWorker(){
  return new Worker(previewWorkerUrl,{type:'module'});
}
async function readPreviewRows(session:PagedTable<Draft>):Promise<RowOpening|undefined>{
  if(!canOpenPreviewRows(session)){previewPreload.clear();return;}
  const {templateId:id,revision,fingerprint,definition}=session.page.draft;
  let worker:Worker|undefined;
  try{
    if(!sharedFont){
      worker=previewPreload.take(session.page.draft)??prepareOpeningWorker(newOpeningWorker());
      worker.onerror=e=>e.preventDefault();
    }
    // The full-read handoff compares exactly 48 rows. Only negotiate a
    // longer prefix when this browser can also open a Service window.
    const pair=previewViewEnabled&&typeof crypto.randomUUID==='function';
    const [reply,backgrounds]=await Promise.all([
      editorFetch(endpoint,{headers:{...editorAccountHeaders,...(pair?{'X-FlowDoc-Preview-Prefix':'64'}:{}),
          'X-FlowDoc-Draft-Open':'preview-rows='+revision+','+fingerprint},
        signal:AbortSignal.timeout(2500)}).then(r=>r.ok?r.json():undefined),
      readBackgroundAssets().then(()=>sectionBackgroundEnabled&&!Object.keys(sectionBackgrounds).length),
    ]);
    const prefix:PreviewRows=reply?.previewRows;
    if(readLost||accessLost||editorSession||paged!==session||!backgrounds||!reply?.ok||!prefix||prefix.engineVersion!==__FLOWDOC_WORKER_CORE_VERSION__||
      !prefix.workerFonts?.length||!prefix.workerFonts.every(f=>browserFont(f))||
      prefix.total!==session.page.total||prefix.draft.revision!==revision||prefix.draft.fingerprint!==fingerprint||
      !sameOpeningSchema(definition,checkSlice(prefix,id,0,pair&&prefix.resume===true&&prefix.rows===64?64:48).draft.definition)||
      !openingDraft(prefix,{sections:[{}]})){sharedText?.close();return;}
    if(sharedText&&sharedFont&&prefix.rows===64&&prefix.workerFonts.length===1&&
      browserFont(prefix.workerFonts[0])?.id===browserFont(sharedFont)?.id&&
      !Object.hasOwn(prefix.workerFonts[0],'id')){
      worker=sharedText.bind(prefix.draft,prefix.workerFonts[0]) as unknown as Worker;
    }else if(!worker){
      sharedText?.close();sharedFont=undefined;
      worker=prepareOpeningWorker(newOpeningWorker());
      worker.onerror=e=>e.preventDefault();
    }
    let resolve!:(ok:boolean)=>void;
    const ready=new Promise<boolean>(done=>{resolve=done;});
    const opening={prefix,worker,request:new AbortController(),ready,resolve};
    worker=undefined;
    return opening;
  }catch{sharedText?.close();return;}
  finally{worker?.terminate();}
}

function sameOpeningSchema(slice:Definition,prefix:Definition){
  return previewInputShape(slice)===previewInputShape(prefix)&&!requiresServiceFields(prefix);
}

function drawOpeningRows(opening:RowOpening,trial:Trial,current:()=>boolean,usable:()=>boolean){
  const {prefix,worker}=opening;
  const {revision,definition}=prefix.draft;
  const clip=openingDraft(prefix,trial);
  const pair=prefix.rows===64;
  if(!clip)return;
  const started=performance.now();
  worker.onmessage=({data})=>{
    const following=pair&&data.following===true&&data.pages?.length===1&&
      (data.rows===32||data.rows===clip.rows&&Number.isSafeInteger(data.measuredRows)&&data.measuredRows>0&&data.measuredRows<=clip.rows);
    if((rowOpening!==opening&&sourceOpening!==opening)||!current()||!usable()||!showingPreview||readLost||accessLost||preview||
       data.kind!==(pair?'visible-range':'visible-page')||data.index!==0||(!following&&data.rows!==clip.rows)||data.revision!==revision)return worker.terminate();
    const ink=pair?data.pages:[data.page];
    if(!Array.isArray(ink)||!ink.length||ink.length>2||ink.some(page=>!page))return worker.terminate();
    // Only sealed pages are navigable. The Service still owns the final count.
    const pages=ink.map(page=>({...page,sectionDefinitionId:definition.sections[0].id}));
    mountPreview({revision,fingerprint:sourceOpening===opening?prefix.draft.fingerprint:'',renderPath:'browser-first-page',pageCount:pages.length,pageIndex:0,
      pages,engineVersion:prefix.engineVersion,engineMs:0,renderMs:performance.now()-started,layoutHash:''},0);
    if(pages.length===1)startPageRanges(trial,prefix.workerFonts,prefix.draft.fingerprint,
      ()=>current()&&usable()&&(!following||sourceOpening===opening),worker,following);
    else worker.terminate();
    previewStatus.textContent=sourceOpening===opening?'หน้า 1 พร้อมใช้งาน · กำลังจัดหน้าถัดไป…':'หน้า 1 พร้อมใช้งาน · กำลังตรวจเอกสารทั้งฉบับ…';
    afterPaint('flowdoc:visible-preview',started,{revision,rows:data.measuredRows??data.rows});
  };
  worker.postMessage({kind:pair?'opening-pair':'visible-only',clip,revision,fonts:prefix.workerFonts,trial,hold:true,fingerprint:prefix.draft.fingerprint});
}

function endOpeningRows(confirmed:boolean){
  const opening=rowOpening;
  if(!opening)return;
  rowOpening=undefined;
  if(!confirmed||!pageRanges)opening.worker.terminate();
  printLayout.disabled=false;
  refreshPreview.disabled=false;
  if(confirmed){
    if(preview?.renderPath==='browser-first-page')preview.fingerprint=draft.fingerprint;
    trialVersion=templateId+'/'+draft.revision+'/'+draft.fingerprint;
    trialDefinition=draft.definition;
    pageRanges?.confirm();
    trialExport.hidden=false;
    q('trial-view').hidden=false;
    refreshPreviewTemplateCommand();
  }else{
    opening.request.abort();
    cancelPreview();
    // Keep authorized input for mountTrial's normal same-template restore.
    trialVersion='';
    if(readLost||accessLost||trialTemplateId!==templateId)trialDefinition=undefined;
  }
  opening.resolve(confirmed);
}

async function load(forPreview=false) {
  if(!forPreview){previewPreload.clear();sharedText?.close();}
  if(isLoading||readLost||paged&&(isSaving||pendingSave))return;
  const previous=paged;
  if(previous){
    if(literalEdit?.composing||!finishPaperLiteral(true))return;
    sliceRequest?.abort();
    editor.inert=true;
    completeTable.disabled=true;
    status.textContent='กำลังตรวจร่างเต็มก่อนดำเนินการ…';
  }
  isLoading=true;
  const started=performance.now();
  const reloadButton=q<HTMLButtonElement>('reload');
  reloadButton.disabled=true;
  try{
    // Request one viewport of plain rows only for a new personal Build.
    // The slice is never the saved definition or a source for Preview.
    const windowed=paperWindows&&!draft&&!company&&!embedded&&!submissionId&&!sharedPreview&&
      !directPreview&&!paperOnly&&!paperVersion&&!compactPreviewOnly();
    const pt=Math.min(2.5,Math.max(0.75,(window.innerWidth-32)/595));
    const count=Math.min(64,Math.ceil(window.innerHeight/((18+2*defaultCellPadding)*pt))+1);
    const part=windowed?(editorQuery.get('paperRows')==='1'?'slice=0,':'rows=')+count:
      previous?(forPreview&&previous.page.draft.fingerprint.startsWith('rows-v1:')?'complete-preview':'complete'):undefined;
    const early=previous&&part==='complete-preview'?await readPreviewRows(previous):undefined;
    if(early&&(readLost||accessLost||previous!==paged||isDirty())){early.worker.terminate();return;}
    // Preserve the paged Build while Preview uses a server-authorized
    // row range. A full read still owns export and unsupported operations.
    if(early?.prefix.resume&&previewViewEnabled&&typeof crypto.randomUUID==='function'){
      cancelPreview();
      sourceOpening=early;
      trialVersion='';
      changeMode('preview',true);
      printLayout.disabled=true;
      trialExport.hidden=true;
      return;
    }
    const full=readDraft(part,early?.request.signal);
    if(early){
      // Start the independent full read before building the input panel.
      void full.catch(()=>{});
      cancelPreview();
      rowOpening=early;
      changeMode('preview',true);
      printLayout.disabled=true;
      refreshPreview.disabled=true;
      trialExport.hidden=true;
    }
    const data=await full;
    if(early&&rowOpening!==early)return;
    if(readLost)return;
    if(paged&&!previous){
      renderSlice(paged);
      schedulePreviewFiles(paged);
      delete document.body.dataset.editorOpening;
      afterPaint('flowdoc:open-definition',started,{revision:data.revision});
      return;
    }
    if(previous&&sourceOpening)leaveSourcePreview();
    const merged=previous?.complete(data);
    let keep:Ref|undefined,restoreFocus=false,scrollLeft=0;
    const staged=!!openingRows||openingFailed;
    if(openingRows){
      const head=openingRows.draft;
      // Never merge the two reads. If another tab saved a new revision,
      // open it from scratch and discard selection from the old version.
      if(data.revision===head.revision&&data.fingerprint===head.fingerprint){
        const table=firstTable(data),prefix=firstTable(head);
        if(data.definition.sections[0]?.id!==head.definition.sections[0]?.id||!prefix||!table||
          table.id!==prefix.id||table.rowIds?.length!==openingRows.total||
          !prefix.rowIds?.every((id,i)=>table.rowIds?.[i]===id))throw Error('Draft unavailable');
        keep=selection?.ref;
        restoreFocus=paper.contains(document.activeElement);
        scrollLeft=paperViewport.scrollLeft;
      }
    }
    const handoff=early&&showingPreview&&!accessLost&&!data.importSample&&!data.importSourcePages&&
      !data.excelPreview&&sameOpeningRows(early.prefix.draft.definition,data.definition,early.prefix.total);
    if(early&&!handoff)endOpeningRows(false);
    if(!early)cancelPreview();
    pendingSave=undefined;hasConflict=false;localParagraphInput.clear();history.length=0;savedDefinition=data.definition;conflict.hidden=true;
    if(sharedPreview){
      templateId=data.templateId;draft=data;title.textContent=data.name;
      changeMode('preview');return;
    }
    if(paperOnly){
      if(!paperVersion){
        const assets=paperCover?readBackgroundAssets():readSectionBackgrounds();
        await assets.catch(()=>{sectionBackgrounds={};});
      }
      const readOnlyDraft={...data,readOnly:true};
      if(paperCover){
        draft=readOnlyDraft;
        paper.replaceChildren(drawSectionPaper(outline(data.definition.sections[0])));
        editor.hidden=false;
        document.body.dataset.revision=String(data.revision);
      }else showDraft(readOnlyDraft);
      paper.inert=true;paper.classList.remove('show-guides');
      fitMode=paperCover||new URLSearchParams(location.search).get('fit')==='page'?'page':'width';fitPaper();
      await document.fonts.ready;fitPaper();
      // Allow one laid-out paper frame before the parent removes its cover.
      if(window.parent!==window)await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
      window.parent.postMessage({type:'flowdoc-paper-ready',revision:data.revision,fingerprint:data.fingerprint},location.origin);return;
    }
    const openForReview=!draft&&company&&data.readOnly&&data.canReview;
    const openForPreview=directPreview&&data.revision>0;
    previewInputsPending=true;
    openingRows=undefined;openingFailed=false;
    if(previous){
      sharedText?.close();
      paged=undefined;
      delete document.body.dataset.rowStart;
      keep=selection?.ref;
    }
    showDraft(merged?{...data,definition:merged}:data,keep);
    if(staged){
      delete document.body.dataset.openingRows;
      paperViewport.scrollLeft=scrollLeft;
      if(restoreFocus)focusVisiblePaperSelection();
    }
    if(embedded){
      notifyEditorParent('ready',data.revision);
      void loadReviewSubmission();
    }
    delete document.body.dataset.editorOpening;
    let fromCard=0;
    if(!embedded)try{
      fromCard=Number(sessionStorage.getItem('flowdoc:open:'+templateId));
      sessionStorage.removeItem('flowdoc:open:'+templateId);
    }catch{/* Storage can be unavailable while the editor is still usable. */}
    afterPaint('flowdoc:open-definition',started,{revision:data.revision});
    const offset=fromCard-performance.timeOrigin;
    if(fromCard&&offset<=started&&started-offset<20000)afterPaint('flowdoc:open-from-library',offset<0?0:offset,{revision:data.revision,navigationMs:offset<0?-offset:0});
    void readDraftContext();
    previewTab.setAttribute('aria-busy','true');
    previewTab.title='กำลังเตรียมพื้นหลังและข้อมูลตัวอย่าง';
    const prepareTimer=window.setTimeout(()=>{previewTab.dataset.preparing='';},180);
    // Background assets and preview values are secondary to editing the definition.
    void readPublicationAccess().then(()=>{if(selection?.type==='section')showActions(selection);}).catch(()=>{});
    const backgrounds=(early?Promise.resolve():readBackgroundAssets().catch(()=>{})).then(()=>{
      updateSheetBackgrounds();
      if(selection?.type==='section')showActions(selection);
    });
    const sample=company&&!submissionId&&data.excelPreview?fetch(endpoint+'/temporary-data',{cache:'no-store',signal:AbortSignal.timeout(8000)})
      .then(async response=>{if(response.ok){
        const values=await response.json();
        const assets=values.templateAssets;
        draft.templateImageKeys=assets?.keys;
        draft.importSample=values.importSample;
        draft.importImages=assets?.images??values.importImages;
        draft.importBackgrounds=assets?.backgrounds??values.importBackgrounds;
        refreshImportedImages();
      }}).catch(()=>{status.textContent='โหลดข้อมูลตัวอย่างไม่ได้ ยังแก้โครงได้';}):undefined;
    if(data.importSourcePages)q<HTMLDetailsElement>('variable-panel').open=true;
    try{await Promise.all([backgrounds,sample]);}
    finally{
      window.clearTimeout(prepareTimer);
      previewInputsPending=false;
      previewTab.removeAttribute('aria-busy');
      previewTab.removeAttribute('data-preparing');
      previewTab.removeAttribute('title');
    }
    if(readLost)return;
    refreshButtons();
    if(handoff&&rowOpening===early){endOpeningRows(true);return;}
    if(compactPreviewOnly())openCompactWorkspace();
    else if(!previewTab.disabled&&(openForPreview||openForReview&&draft.canReview))changeMode('preview');
    else if(directPreview){previewStatus.textContent='บันทึกโครงก่อนเปิด Preview';}
    else if(showingPreview)openPreview();
  }catch(error){
    if(readLost||error instanceof DOMException&&error.name==='AbortError'&&previous&&!rowOpening)return;
    if(previous&&paged){
      status.textContent='ตรวจร่างเต็มไม่ได้ · ข้อความที่แก้ยังอยู่ในหน้านี้ กรุณาตรวจรุ่นแล้วลองอีกครั้ง';
      return;
    }
    if(openingRows||document.body.dataset.openingRows){
      openingFailed=true;
      editor.hidden=true;editor.inert=true;paper.replaceChildren();
      selection=undefined;roots=[];outlines.clear();paperNodes.clear();treeNodes.clear();
      delete document.body.dataset.revision;
      delete document.body.dataset.openingRows;
      editorBadge.hidden=true;
      openingRows=undefined;
    }
    if(embedded&&error instanceof Error&&error.message===embedAccessExpired){
      endEmbeddedPreviewSession();
    }else if(sharedPreview){
      title.textContent='เปิด Preview ไม่ได้';
      status.textContent=error instanceof Error&&error.message===shareUnavailable?shareUnavailable:'โหลด Preview ไม่สำเร็จ กรุณาลองใหม่';
    }else{
      q('retry-draft').hidden=paperOnly;
      status.textContent=readPreviewRequested?'เปิด Preview ไม่ได้ กรุณาลองใหม่หรือกลับรายละเอียดโครงเอกสาร':'เปิดร่างไม่ได้ กรุณาลองอีกครั้ง';
      if(paperOnly)window.parent.postMessage({type:'flowdoc-paper-failed'},location.origin);
    }
  }finally{
    if(rowOpening){endOpeningRows(false);changeMode('define');}
    delete document.body.dataset.editorOpening;
    isLoading=false;reloadButton.disabled=false;
    if(previous&&paged)editor.inert=false;
    if(paged)completeTable.disabled=false;
  }
}
function svg(name: string, attrs: Record<string,string|number>) {
  const item=document.createElementNS('http://www.w3.org/2000/svg',name);
  for(const [key,value] of Object.entries(attrs))item.setAttribute(key,String(value));
  return item;
}
const color=(value:string)=>value.startsWith('#')?value:'#'+value;
const assetUrl=(id:string,run?:string)=>previewEndpoint()+(run?'/preview-runs/'+encodeURIComponent(run)+'/assets/':'/preview-assets/')+encodeURIComponent(id);
const privatePreviewImages=new Map<string,string>();
const previewImageKey=(id:string,run?:string)=>embedded?run+'/'+id:id;
async function readyImages(page:DrawPage,run?:string,signal?:AbortSignal){
  if(sharedPreview||embedded){
    const ids=[...new Set((page.sampleImages??[]).flatMap(image=>image.resourceId?[image.resourceId]:[]))];
    if(embedded&&ids.length&&!run)throw Error('Preview asset run unavailable');
    for(const id of ids){
      signal?.throwIfAborted();
      const key=previewImageKey(id,run);
      if(privatePreviewImages.has(key))continue;
      const timeout=AbortSignal.timeout(15000);
      const response=await editorFetch(assetUrl(id,run),{
        headers:sharedPreviewHeaders,signal:signal?AbortSignal.any([signal,timeout]):timeout
      });
      if(embedded&&(response.status===401||response.status===403))throw Error(embedAccessExpired);
      if(!response.ok)throw Error('Preview asset unavailable');
      const url=URL.createObjectURL(await response.blob());
      const asset=new Image();asset.src=url;
      try{
        await asset.decode();
        signal?.throwIfAborted();
      }catch(error){URL.revokeObjectURL(url);throw error;}
      if(privatePreviewImages.has(key))URL.revokeObjectURL(url);
      else privatePreviewImages.set(key,url);
      if(privatePreviewImages.size>64){
        const first=privatePreviewImages.keys().next().value!;
        URL.revokeObjectURL(privatePreviewImages.get(first)!);privatePreviewImages.delete(first);
      }
    }
    return;
  }
  const urls=[...new Set((page.sampleImages??[]).flatMap(image=>image.resourceId?[assetUrl(image.resourceId,run)]:[]))];
  for(let i=0;i<urls.length;i+=4)await Promise.all(urls.slice(i,i+4).map(url=>{
    const asset=new Image();asset.src=url;return asset.decode();
  }));
}
function visitBorderStrokes(page:DrawPage,stroke:(x1:number,y1:number,x2:number,y2:number,width:number,color:string,dash:number[],cap:CanvasLineCap)=>void){
  for(const b of page.borders??[]){
    const w=b.widthPt,style=b.style??'single';
    const dx=b.x2Pt-b.x1Pt,dy=b.y2Pt-b.y1Pt,length=Math.hypot(dx,dy);
    if(!length)continue;
    const paint=(weight:number,offset=0,dash:number[]=[],cap:CanvasLineCap='butt')=>{
      const x=-dy/length*offset,y=dx/length*offset;
      stroke(b.x1Pt+x,b.y1Pt+y,b.x2Pt+x,b.y2Pt+y,weight,color(b.color),dash,cap);
    };
    const dash=(a:number,b:number)=>[a*w,b*w];
    if(style==='double'){paint(w,-w);paint(w,w);}
    else if(style==='thickThinWideGap'){paint(.6*w,-.2*w,dash(4,12));paint(.2*w,.4*w,dash(4,12));}
    else if(style==='dashed')paint(w,0,dash(3,2));
    else if(style==='dotted')paint(w,0,dash(0,2),'round');
    else if(style==='dashSmallGap')paint(.96*w,0,dash(3.2,1.6));
    else paint(w);
  }
}
function paintBorders(sheet:SVGElement,page:DrawPage){
  visitBorderStrokes(page,(x1,y1,x2,y2,width,ink,dash,cap)=>{
    sheet.append(svg('line',{x1,y1,x2,y2,stroke:ink,'stroke-width':width,
      ...(dash.length?{'stroke-dasharray':dash.join(' ')}:{}),...(cap==='round'?{'stroke-linecap':cap}:{})}));
  });
}
const canvasInk=new WeakMap<Element,(occurrence?:string)=>void>();
function canvasSurface(page:DrawPage,cssWidth:number,sheet:SVGElement){
  // Keep the experiment on pages whose paint is entirely described by Engine geometry.
  if(!page.glyphs||page.lines.some(line=>!line.glyphUses)||(page.sampleImages??[]).some(image=>image.resourceId))return;
  const canvas=element('canvas'),context=canvas.getContext('2d');
  if(!context)return;
  const ctx=context;
  const ratio=Math.min(cssWidth*devicePixelRatio/page.widthPt,Math.sqrt(1_400_000/(page.widthPt*page.heightPt)));
  canvas.width=Math.max(1,Math.floor(page.widthPt*ratio));canvas.height=Math.max(1,Math.floor(page.heightPt*ratio));
  const scaleX=canvas.width/page.widthPt,scaleY=canvas.height/page.heightPt;
  canvas.setAttribute('aria-hidden','true');
  const surface=element('div');surface.className='preview-canvas-surface';surface.append(canvas,sheet);
  const glyphs=new Map(Object.entries(page.glyphs).map(([id,path])=>[id,new Path2D(path)]));
  const editable=new Set(page.lines.flatMap(line=>line.edit?[line.edit.occurrence]:[]));
  let hidden:string|undefined,painted=false;
  function paint(occurrence?:string){
    const active=occurrence&&editable.has(occurrence)?occurrence:undefined;
    if(painted&&active===hidden)return;
    hidden=active;painted=true;
    ctx.setTransform(scaleX,0,0,scaleY,0,0);
    ctx.fillStyle=color(page.backgroundColor);ctx.fillRect(0,0,page.widthPt,page.heightPt);
    for(const f of page.fills??[]){
      ctx.fillStyle=color(f.color);ctx.fillRect(f.xPt,f.yPt,f.widthPt,f.heightPt);
    }
    visitBorderStrokes(page,(x1,y1,x2,y2,width,ink,dash,cap)=>{
      ctx.strokeStyle=ink;ctx.lineWidth=width;ctx.lineCap=cap;ctx.setLineDash(dash);
      ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
    });
    for(const line of page.lines){
      if(active&&line.edit?.occurrence===active)continue;
      ctx.fillStyle=color(line.color);
      const scale=line.scale??1;
      for(const [glyph,x,y] of line.glyphUses!){
        const path=glyphs.get(glyph);
        if(!path)continue;
        ctx.setTransform(scale*scaleX,0,0,-scale*scaleY,x*scaleX,y*scaleY);ctx.fill(path);
      }
    }
    ctx.setTransform(scaleX,0,0,scaleY,0,0);
    for(const image of page.sampleImages??[])if(image.color){
      ctx.fillStyle=color(image.color);ctx.fillRect(image.xPt,image.yPt,image.widthPt,image.heightPt);
    }
  }
  canvasInk.set(surface,paint);
  return surface;
}
const trialPaperValue=q<HTMLTextAreaElement>('trial-paper-value');
const paperMarkers=q('trial-paper-markers');
const paperCaret=element('span');paperCaret.className='paper-caret';
let trialForm:ReturnType<typeof mountTrial>|undefined;
let paperInteractionBlocked=false;
let renderedTrial:Trial|undefined;
let editingPages:{revision:number;trial:Trial;indexes:Set<number>;current:()=>boolean}|undefined;
const committedSheets=new Map<number,Element|null>();
function clearEditingPages(){
  committedSheets.clear();
  editingPages=undefined;
  delete previewPaper.dataset.editingRun;
}
type PaperInputRun=NonNullable<ReturnType<typeof recordPaperEdit>>;
type PaperEdit={key:string;occurrence:string;pageIndex:number;affinity:'before'|'after';inputRun?:PaperInputRun;composing:boolean;previous?:TrialTab;next?:TrialTab};
type PaperHit={element:SVGElement;edit:PreviewEdit;pageIndex:number;width:number;left:number;stops:[number,number][]};
let paperEdit:PaperEdit|undefined,paperPositionFrame=0;
let paperDrag:{pointer:number;owner:PaperEdit;anchor:number}|undefined;
let paperBeforeInput:{owner:PaperEdit;type:string;value:string;offset:number}|undefined;
const trialHits=new WeakMap<Element,PaperHit>();
const hitsBySheet=new WeakMap<Element,Map<string,PaperHit[]>>();
function textTrialValue(trial:Trial|undefined,key:string){
  let value:unknown=trial;
  for(const part of JSON.parse(key) as (string|number)[]){
    value=value&&typeof value==='object'&&Object.hasOwn(value,part)?(value as Record<string|number,unknown>)[part]:undefined;
  }
  return typeof value==='string'?value.replace(/\r\n?/g,'\n'):undefined;
}
function paintedPaperValue(key:string,index?:number){
  return textTrialValue(index!==undefined&&editingPages?.indexes.has(index)?editingPages.trial:renderedTrial,key);
}
function paperOffsets(key:string,input:string,index=paperEdit?.pageIndex){
  const run=paperEdit?.key===key?paperEdit.inputRun:undefined;
  return paperOffsetMap(paintedPaperValue(key,index)??input,input,run?.value===input?run:undefined);
}
function pagePaperHits(index:number){
  const surface=pageSlots[index]?.firstElementChild;
  const sheet=surface instanceof SVGElement?surface:surface?.querySelector('svg');
  return sheet?hitsBySheet.get(sheet):undefined;
}
function editingLines(occurrence:string){
  return [...mountedPages].sort((a,b)=>a-b).flatMap(index=>pagePaperHits(index)?.get(occurrence)??[]);
}
function paperAffinity(edit:PreviewEdit,offset:number){
  return offset===edit.end&&offset>edit.start?'before':'after';
}
function refreshPaperTabStops(){
  const seen=new Set<string>();
  for(const index of [...mountedPages].sort((a,b)=>a-b)){
    for(const [occurrence,[first]] of pagePaperHits(index)??[]){
      const tabindex=seen.has(occurrence)?'-1':'0';
      if(first.element.getAttribute('tabindex')!==tabindex)first.element.setAttribute('tabindex',tabindex);
      seen.add(occurrence);
    }
  }
}
function restorePaperHitFocus(previous:PaperHit|undefined){
  if(!previous||previous.element.isConnected||document.activeElement!==document.body)return;
  const hit=pagePaperHits(previous.pageIndex)?.get(previous.edit.occurrence)?.[0];
  (hit?.element??editLayout).focus({preventScroll:true});
}
function caretX(hit:PaperHit,offset:number){
  let point=hit.stops[0][0];
  for(const [x,start] of hit.stops){
    if(start>offset)break;
    point=x;
  }
  return Math.max(0,Math.min(hit.width,hit.left+point));
}
function pointOffset(hit:PaperHit,x:number){
  for(const [index,[left,offset]] of hit.stops.entries()){
    const right=hit.stops[index+1]?.[0];
    if(right===undefined||x<hit.left+(left+right)/2)return offset;
  }
  return hit.edit.end;
}
function hitOffset(hit:PaperHit,clientX:number){
  const bounds=hit.element.getBoundingClientRect();
  return pointOffset(hit,(clientX-bounds.left)*hit.width/bounds.width);
}
function positionPaperEditor(follow=false){
  if(paperPositionFrame){cancelAnimationFrame(paperPositionFrame);paperPositionFrame=0;}
  const edit=paperEdit;
  previewPaper.classList.toggle('editing-exact-field',!!edit&&!canvasPreview);
  trialPaperValue.classList.toggle('worker-caret',!!edit);
  delete paperMarkers.dataset.pageIndex;
  if(!edit||!showingPreview){paperMarkers.replaceChildren();return;}
  const lines=editingLines(edit.occurrence);
  const offsets=paperOffsets(edit.key,trialPaperValue.value);
  const start=offsets.toPaper(trialPaperValue.selectionStart),end=offsets.toPaper(trialPaperValue.selectionEnd);
  const cursor=trialPaperValue.selectionDirection==='backward'?start:end;
  const caret:PaperHit|undefined=paperCaretLine(lines,cursor,edit.pageIndex,edit.affinity);
  if(!caret){paperMarkers.replaceChildren();return;}
  if(follow&&document.activeElement===trialPaperValue){
    const bounds=caret.element.getBoundingClientRect();
    if(bounds.top<0||bounds.bottom>innerHeight)caret.element.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
  }
  paperMarkers.dataset.pageIndex=String(caret.pageIndex);
  edit.pageIndex=caret.pageIndex;
  edit.previous=caret.edit.previous;edit.next=caret.edit.next;
  const caretBounds=caret.element.getBoundingClientRect();
  const left=caretBounds.left+caretX(caret,cursor)*caretBounds.width/caret.width;
  function place(target:HTMLElement,x:number,y:number,height:number){
    const style=target.style,screenX=x+'px',screenY=y+'px',lineHeight=height+'px';
    if(style.left!==screenX)style.left=screenX;
    if(style.top!==screenY)style.top=screenY;
    if(style.height!==lineHeight)style.height=lineHeight;
  }
  place(trialPaperValue,left,Math.max(0,Math.min(innerHeight-1,caretBounds.top)),1);
  if(start===end){
    if(caretBounds.bottom<=0||caretBounds.top>=innerHeight){paperMarkers.replaceChildren();return;}
    place(paperCaret,left,caretBounds.top,caretBounds.height);
    if(paperMarkers.firstElementChild!==paperCaret||paperMarkers.childElementCount!==1)paperMarkers.replaceChildren(paperCaret);
    return;
  }
  const marks=document.createDocumentFragment();
  function mark(hit:PaperHit,from:number,to:number){
    const bounds=hit.element.getBoundingClientRect();
    const scale=bounds.width/hit.width;
    const x=caretX(hit,from),left=bounds.left+x*scale;
    if(bounds.bottom<=0||bounds.top>=innerHeight)return;
    const span=element('span');
    place(span,left,bounds.top,bounds.height);
    span.style.width=(caretX(hit,to)-x)*scale+'px';
    marks.append(span);
  }
  for(const hit of lines){
    if(hit.edit.end>start&&hit.edit.start<end)mark(hit,Math.max(start,hit.edit.start),Math.min(end,hit.edit.end));
  }
  if(caretBounds.bottom>0&&caretBounds.top<innerHeight){
    place(paperCaret,left,caretBounds.top,caretBounds.height);marks.append(paperCaret);
  }
  paperMarkers.replaceChildren(marks);
}
function schedulePaperPosition(){
  if(!paperEdit||paperPositionFrame)return;
  paperPositionFrame=requestAnimationFrame(()=>{paperPositionFrame=0;positionPaperEditor();});
}
function beginPaperEdit(edit:PreviewEdit,offset:number|'end',index:number){
  if(paperInteractionBlocked)return;
  const value=trialForm?.read(edit.key);
  if(value===undefined)return;
  pendingTrialReturn=undefined;
  closeTemplateLocations();
  templateStatus.textContent='';
  trialSelectionVersion++;
  paperEdit={key:edit.key,occurrence:edit.occurrence,pageIndex:index,affinity:offset==='end'?'before':paperAffinity(edit,offset),
    composing:false,previous:edit.previous,next:edit.next};
  if(trialPaperValue.value!==value)trialPaperValue.value=value;
  const label=trialForm?.reveal(edit.key);if(label)void locateFormField(edit.key,label,false,index);
  trialPaperValue.setAttribute('aria-label',label?'พิมพ์บนกระดาษ · '+label:'พิมพ์บนกระดาษ');
  trialPaperValue.hidden=false;
  const caret=offset==='end'?value.length:paperOffsets(edit.key,value,index).toInput(offset);
  trialPaperValue.setSelectionRange(caret,caret);
  previewTemplatePoint={key:edit.key,occurrence:edit.occurrence,pageIndex:index,offset:caret};
  refreshPreviewTemplateCommand();
  positionPaperEditor();
  trialPaperValue.focus({preventScroll:true});
}
function closePaperEdit(){
  trialForm?.flushPaperValue();
  paperEdit=undefined;paperDrag=undefined;paperBeforeInput=undefined;trialPaperValue.hidden=true;
  positionPaperEditor();
}
function leavePaperEdit(active:PaperEdit,tabBoundary=false){
  const lines=editingLines(active.occurrence);
  const primary=lines.find(hit=>hit.element.getAttribute('tabindex')==='0');
  const hit=tabBoundary?primary:lines.find(hit=>hit.pageIndex===active.pageIndex)??primary;
  closePaperEdit();
  (hit?.element??editLayout).focus({preventScroll:true});
}
function syncPaperEdit(composing:boolean,direction?:TrialTailDirection){
  if(!paperEdit)return;
  const active=paperEdit,{key,occurrence}=active,value=trialPaperValue.value;
  const fallback={key,occurrence,pageIndex:active.pageIndex,offset:trialPaperValue.selectionStart};
  const readFocus=()=>paperEdit===active?{...fallback,pageIndex:active.pageIndex,offset:trialPaperValue.selectionStart}:fallback;
  stopScheduledServicePreview();
  setWaitingPaperField();
  trialForm?.write(key,value,readFocus,composing,direction);
  // During a multi-page edit, undo to the committed value can reuse the
  // mounted sheets in the input event, even if another keystroke follows it.
  const canUndo=editingPages?.current()&&renderedTrial&&
    trialValueChanges(renderedTrial,editingPages.trial,new Set([key]))?.length===1;
  let previous:unknown=renderedTrial;
  if(canUndo)for(const part of JSON.parse(key))previous=(previous as Record<string,unknown>)?.[part];

  if(canUndo&&previous===value){
    restoreCommittedSheets();
    positionPaperEditor(true);
    reportPage(active.pageIndex);
    pumpPages();
  }else restorePreviousEdit(active,value);
  schedulePaperPosition();
  if(!previewStatus.textContent?.startsWith('กำลังจัดหน้า'))previewStatus.textContent='กำลังจัดหน้าตามข้อความที่พิมพ์…';
}
trialPaperValue.addEventListener('compositionstart',()=>{
  if(paperEdit){paperEdit.composing=true;paperEdit.inputRun=undefined;}
});
trialPaperValue.addEventListener('beforeinput',event=>{
  const {isComposing,inputType}=event as InputEvent;
  const {selectionStart,selectionEnd,value}=trialPaperValue;
  paperBeforeInput=paperEdit&&!isComposing&&!paperEdit.composing&&selectionStart===selectionEnd
    ?{owner:paperEdit,type:inputType,value,offset:selectionStart}:undefined;
});
trialPaperValue.addEventListener('input',event=>{
  const {isComposing,inputType}=event as InputEvent;
  const before=paperBeforeInput;paperBeforeInput=undefined;
  if(paperEdit){
    const {selectionStart,selectionEnd,value}=trialPaperValue;
    paperEdit.inputRun=before?.owner===paperEdit&&before.type===inputType&&selectionStart===selectionEnd
      ?recordPaperEdit(paperEdit.inputRun,inputType,before.value,before.offset,value,selectionStart):undefined;
    if(!isComposing&&!paperEdit.composing){
      if(inputType.startsWith('insert'))paperEdit.affinity=inputType==='insertLineBreak'?'after':'before';
      else if(inputType==='deleteContentBackward')paperEdit.affinity='after';
    }
  }
  syncPaperEdit(Boolean(paperEdit?.composing||isComposing),trialTailDirection(trialPaperValue,inputType));
});
trialPaperValue.addEventListener('compositionend',()=>{
  if(!paperEdit)return;
  paperEdit.composing=false;syncPaperEdit(false);
});
async function tabOnPaper(active:PaperEdit,direction:'previous'|'next',stop:TrialTab){
  const {value,selectionStart,selectionEnd}=trialPaperValue;
  const stillEditing=()=>paperEdit===active&&document.activeElement===trialPaperValue&&
    trialPaperValue.value===value&&trialPaperValue.selectionStart===selectionStart&&trialPaperValue.selectionEnd===selectionEnd;
  const before=preview;
  await ensurePage(stop.pageIndex);
  if(!stillEditing())return;
  const target=active[direction];
  if(!target)return;
  if(preview!==before||target.pageIndex!==stop.pageIndex||target.occurrence!==stop.occurrence){
    await ensurePage(target.pageIndex);
    if(!stillEditing()||active[direction]?.pageIndex!==target.pageIndex||active[direction]?.occurrence!==target.occurrence)return;
  }
  const hit=pagePaperHits(target.pageIndex)?.get(target.occurrence)?.[0];
  if(!hit?.element.isConnected||paperInteractionBlocked||trialForm?.read(hit.edit.key)===undefined)return;
  trialForm.flushPaperValue();
  hit.element.scrollIntoView({block:'nearest',inline:'nearest'});
  beginPaperEdit(hit.edit,hit.edit.start,target.pageIndex);
  reportPage(target.pageIndex);
}
function selectPaperRange(anchor:number,offset:number){
  trialPaperValue.setSelectionRange(Math.min(anchor,offset),Math.max(anchor,offset),offset<anchor?'backward':'forward');
  positionPaperEditor();
}
trialPaperValue.addEventListener('keydown',event=>{
  if(!paperEdit||paperEdit.composing||event.isComposing)return;
  if(event.key==='Escape'){event.preventDefault();leavePaperEdit(paperEdit);return;}
  if(event.key==='Tab'){
    const direction=event.shiftKey?'previous':'next',stop=paperEdit[direction];
    if(stop){event.preventDefault();void tabOnPaper(paperEdit,direction,stop);}
    else leavePaperEdit(paperEdit,true);
    return;
  }
  if(!event.ctrlKey&&!event.metaKey&&!event.altKey&&['ArrowLeft','ArrowRight'].includes(event.key))
    paperEdit.affinity=event.key==='ArrowLeft'?'after':'before';
  if(!trialPaperValue.classList.contains('worker-caret')||event.ctrlKey||event.metaKey||event.altKey||!['ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
  event.preventDefault();
  const lines=editingLines(paperEdit.occurrence),offsets=paperOffsets(paperEdit.key,trialPaperValue.value);
  const {selectionStart:start,selectionEnd:end,selectionDirection:direction}=trialPaperValue;
  const offset=offsets.toPaper(direction==='backward'?start:end);
  const line:PaperHit|undefined=paperCaretLine(lines,offset,paperEdit.pageIndex,paperEdit.affinity);
  if(!line)return;
  const adjacent=lines[lines.indexOf(line)+(event.key==='ArrowUp'?-1:1)];
  const target=event.key==='Home'||event.key==='End'?line:adjacent??line;
  const next=event.key==='Home'?line.edit.start:event.key==='End'?line.edit.end:
    adjacent?pointOffset(adjacent,caretX(line,offset)):offset;
  paperEdit.pageIndex=target.pageIndex;paperEdit.affinity=paperAffinity(target.edit,next);
  const input=offsets.toInput(next);
  selectPaperRange(event.shiftKey?(direction==='backward'?end:start):input,input);
});
trialPaperValue.addEventListener('blur',closePaperEdit);
trialPaperValue.addEventListener('select',schedulePaperPosition);
document.addEventListener('selectionchange',schedulePaperPosition);
window.addEventListener('resize',schedulePaperPosition);
window.addEventListener('scroll',event=>{if(event.target!==trialPaperValue)schedulePaperPosition();},true);
window.addEventListener('pointermove',event=>{
  if(!paperDrag||event.pointerId!==paperDrag.pointer||paperEdit!==paperDrag.owner)return;
  const element=document.elementFromPoint(event.clientX,event.clientY),hit=element&&trialHits.get(element);
  if(hit?.edit.occurrence!==paperEdit.occurrence)return;
  const position=hitOffset(hit,event.clientX);
  paperEdit.pageIndex=hit.pageIndex;paperEdit.affinity=paperAffinity(hit.edit,position);
  const offset=paperOffsets(paperEdit.key,trialPaperValue.value).toInput(position);
  selectPaperRange(paperDrag.anchor,offset);
});
function endPaperDrag(event:PointerEvent){
  if(paperDrag?.pointer===event.pointerId)paperDrag=undefined;
}
window.addEventListener('pointerup',endPaperDrag);
window.addEventListener('pointercancel',endPaperDrag);
const markSources=new WeakMap<SVGElement,DrawPage>();
let formSelection:{key:string;label:string}|undefined;
let waitingPaperField:string|undefined;
function setWaitingPaperField(key?:string){
  if(waitingPaperField===key)return;
  waitingPaperField=key;
  for(const mark of previewPaper.querySelectorAll<SVGElement>('[data-mark-key]'))
    mark.toggleAttribute('data-pending',key!==undefined&&mark.dataset.markKey===key);
}
function drawFormSelection(sheet:SVGElement){
  sheet.querySelectorAll('.form-field-mark').forEach(mark=>mark.remove());
  if(printAccurate||!formSelection)return;
  const {key}=formSelection;
  const geometry=markSources.get(sheet);
  const hits=sheet.querySelectorAll<SVGRectElement>('[data-trial-key="'+CSS.escape(key)+'"]');
  const fields=new Map<string,{xPt:number;yPt:number;widthPt:number;heightPt:number}[]>();
  for(const hit of hits){
    const occurrence=hit.dataset.trialOccurrence!;
    if(!fields.has(occurrence))fields.set(occurrence,[]);
    fields.get(occurrence)!.push({xPt:hit.x.baseVal.value,yPt:hit.y.baseVal.value,widthPt:hit.width.baseVal.value,heightPt:hit.height.baseVal.value});
  }
  for(const [occurrence,boxes] of fields){
    const group=svg('g',{'aria-hidden':'true'});
    group.classList.add('form-field-mark');group.dataset.markKey=key;group.dataset.fieldFrame=occurrence;
    group.toggleAttribute('data-pending',waitingPaperField===key);
    const neighbors=[...(geometry?.lines??[]).filter(line=>line.edit?.occurrence!==occurrence),...(geometry?.sampleImages??[])];
    const box=paperFieldBox(boxes,neighbors);
    if(box){
      group.append(svg('rect',{x:box.xPt,y:box.yPt,width:box.widthPt,height:box.heightPt,
        rx:.6,class:'field-frame-box'}));
    }else{
      const shape=paperFieldShape(boxes);
      group.append(svg('path',{d:shape.outline,class:'field-frame-outline'}));
    }
    sheet.append(group);
  }
  const marks=fields.size?[]:(geometry?.formMarks??[]).filter(mark=>mark.keys.includes(key));
  for(const mark of marks){
    const box=svg('rect',{x:mark.xPt-1,y:mark.yPt-1,width:Math.max(9,mark.widthPt)+2,
      height:Math.max(6,mark.heightPt)+2,rx:1,'aria-hidden':'true'});
    box.classList.add('form-field-mark');box.dataset.markKey=key;
    box.toggleAttribute('data-pending',waitingPaperField===key);sheet.append(box);
  }
}
async function locateFormField(key:string,label:string,scroll=true,fromPage=pageIndex){
  if(printAccurate)return;
  if(scroll){
    trialSelectionVersion++;
    previewTemplatePoint=undefined;
    pendingTrialReturn=undefined;
    closeTemplateLocations();
    templateStatus.textContent='';
  }
  formSelection={key,label};
  refreshPreviewTemplateCommand();
  const result=preview;
  const status=q('trial-location');
  if(!result)return;
  const pageFromIndex=result.fieldPages?.[key];
  let target:number|undefined;
  for(const index of [...mountedPages].sort((a,b)=>Math.abs(a-fromPage)-Math.abs(b-fromPage))){
    const sheet=pageSlots[index]?.querySelector('svg[aria-label]');
    if(sheet instanceof SVGElement){
      drawFormSelection(sheet);
      if(target===undefined&&sheet.querySelector('.form-field-mark'))target=index;
    }
  }
  target??=pageFromIndex;
  if(target===undefined){
    status.textContent=label+' · ยังไม่มีตำแหน่งบนหน้าที่จัดแล้ว';
    return;
  }
  if(!await ensurePage(target)||preview!==result||formSelection?.key!==key||!showingPreview)return;
  const sheet=pageSlots[target].querySelector('svg[aria-label]');
  if(!(sheet instanceof SVGElement))return;
  drawFormSelection(sheet);
  const mark=sheet.querySelector('.form-field-mark');
  if(!mark){status.textContent=label+' · ยังไม่มีตำแหน่งบนหน้าที่จัดแล้ว';return;}
  status.textContent=label+' · หน้า '+(target+1);
  if(scroll){
    const box=mark.getBoundingClientRect(),viewport=previewPaper.getBoundingClientRect();
    const top=box.top<viewport.top||box.bottom>viewport.bottom
      ? (box.top+box.bottom-viewport.top-viewport.bottom)/2 : 0;
    const left=box.left<viewport.left ? box.left-viewport.left
      : box.right>viewport.right ? box.right-viewport.right : 0;
    if(top||left)previewPaper.scrollBy({top,left,behavior:'instant'});
    reportPage(target);
  }
}
type GlyphInk={signature:string;node:SVGElement};
type PaperInkLayer={shell:string;layer:SVGElement;runs:GlyphInk[]};
const glyphInkBySheet=new WeakMap<SVGElement,PaperInkLayer>();
function paperInkShell(page:DrawPage){
  return JSON.stringify([page.widthPt,page.heightPt,page.backgroundColor,page.sectionDefinitionId,page.fills,page.borders,page.sampleImages,page.glyphs]);
}
function paintPaperInk(layer:SVGElement,page:DrawPage,index:number,previous:GlyphInk[]=[]){
  const reusable=new Map<string,SVGElement[]>();
  for(const {signature,node} of previous){
    if(!reusable.has(signature))reusable.set(signature,[]);
    reusable.get(signature)!.push(node);
  }
  const runs=page.lines.map(line=>{
    const signature=JSON.stringify([line.text,line.color,line.scale,line.edit?.occurrence,line.glyphUses]);
    let run=reusable.get(signature)?.shift();
    if(!run){
      run=svg('g',{fill:color(line.color),'aria-label':line.text});
      if(line.edit)run.dataset.trialInk=line.edit.occurrence;
      else run.dataset.trialLiteral='';
      for(const [glyph,x,y] of line.glyphUses!)
        run.append(svg('use',{href:'#p'+index+'-'+glyph,transform:'translate('+x+' '+y+') scale('+line.scale+' -'+line.scale+')'}));
    }
    return {signature,node:run};
  });
  for(const unused of reusable.values())for(const node of unused)node.remove();
  for(const [i,{node}] of runs.entries())if(layer.children[i]!==node)layer.insertBefore(node,layer.children[i]??null);
  return runs;
}
function showPage(page:DrawPage,index:number) {
  if(!preview)return;
  if(page.sectionDefinitionId)pageSlots[index].dataset.documentSection=page.sectionDefinitionId;
  const focused=document.activeElement&&trialHits.get(document.activeElement);
  const sheet=svg('svg',{viewBox:'0 0 '+page.widthPt+' '+page.heightPt,role:preview.previewId?'group':'img','aria-label':'กระดาษ Engine หน้า '+(index+1)});
  const background=sectionBackgroundImage(page.sectionDefinitionId);
  const surface=!background&&canvasPreview&&preview.previewId?canvasSurface(page,pageSlots[index].clientWidth||previewPaper.clientWidth,sheet):undefined;
  if(surface){
    for(const line of page.lines)sheet.append(svg('g',{role:'img','aria-label':line.text}));
    canvasInk.get(surface)?.();
  }else{
    sheet.append(svg('rect',{width:page.widthPt,height:page.heightPt,fill:color(page.backgroundColor)}));
    if(background){
      const id=page.sectionDefinitionId!;
      const [x,y,r,b]=(!sectionBackgrounds[id]&&draft.importBackgrounds?.[id]?.box)||[0,0,page.widthPt,page.heightPt];
      sheet.append(svg('image',{href:background,x,y,width:r-x,height:b-y,preserveAspectRatio:'none','data-section-background':id}));
    }
    for(const f of page.fills??[])sheet.append(svg('rect',{x:f.xPt,y:f.yPt,width:f.widthPt,height:f.heightPt,fill:color(f.color)}));
    paintBorders(sheet,page);
    if(!background&&page.glyphs&&!(page.sampleImages??[]).some(image=>image.resourceId)&&page.lines.every(line=>line.glyphUses)){
      const layer=svg('g',{});
      sheet.append(layer);
      glyphInkBySheet.set(sheet,{shell:paperInkShell(page),layer,runs:paintPaperInk(layer,page,index)});
    }else for(const line of page.lines){
      if(line.glyphUses){
        const run=svg('g',{fill:color(line.color),'aria-label':line.text});
        if(line.edit)run.dataset.trialInk=line.edit.occurrence;
        else run.dataset.trialLiteral='';
        for(const [glyph,x,y] of line.glyphUses)
          run.append(svg('use',{href:'#p'+index+'-'+glyph,transform:'translate('+x+' '+y+') scale('+line.scale+' -'+line.scale+')'}));
        sheet.append(run);
      }else{
        const text=svg('text',{x:line.xPt,y:line.yPt+line.baselineOffsetPt,fill:color(line.color),
          'font-size':line.fontSizePt,'font-weight':line.weight??400,'xml:space':'preserve'});
        if(line.edit)text.dataset.trialInk=line.edit.occurrence;
        else text.dataset.trialLiteral='';
        text.textContent=line.text;sheet.append(text);
      }
    }
    if(page.glyphs){
      const defs=svg('defs',{});
      for(const [id,path] of Object.entries(page.glyphs))defs.append(svg('path',{id:'p'+index+'-'+id,d:path}));
      sheet.prepend(defs);
    }
    for(const image of page.sampleImages??[]){
      const bounds={x:image.xPt,y:image.yPt,width:image.widthPt,height:image.heightPt};
      if(image.resourceId){const url=sharedPreview||embedded
          ?privatePreviewImages.get(previewImageKey(image.resourceId,preview.previewId))
          :assetUrl(image.resourceId,preview.previewId);
        if(url)sheet.append(svg('image',{...bounds,href:url,preserveAspectRatio:'none'}));}
      else if(image.color)sheet.append(svg('rect',{...bounds,fill:color(image.color)}));
    }
  }
  mountTrialHits(sheet,page,index);
  pageSlots[index]?.replaceChildren(surface??sheet);mountedPages.add(index);
  refreshPaperTabStops();restorePaperHitFocus(focused??undefined);schedulePaperPosition();
}
function mountTrialHits(sheet:SVGElement,page:DrawPage,index:number){
  sheet.querySelector('.trial-hit-layer')?.remove();
  if(compactPreviewOnly())return;
  const hits=svg('g',{class:'trial-hit-layer'});
  const byOccurrence=new Map<string,PaperHit[]>();
  const frameLayer=svg('g',{'aria-hidden':'true'});
  if(!printAccurate)for(const frame of page.frameHits??[]){
    if(frame.outline)continue;
    const hit=svg('rect',{class:'trial-frame-hit',x:frame.xPt,y:frame.yPt,width:frame.widthPt,height:frame.heightPt,fill:'transparent'});
    hit.addEventListener('click',()=>{
      const target=byOccurrence.get(frame.occurrence)?.at(-1);
      if(target?.edit.key===frame.key)beginPaperEdit(target.edit,'end',index);
    });
    frameLayer.append(hit);
  }
  if(frameLayer.childElementCount)hits.append(frameLayer);
  for(const line of page.lines){
    const edit=line.edit;
    if(printAccurate||!edit||trialForm?.read(edit.key)===undefined)continue;
    const width=Math.max(edit.contentWidth??(edit.blank?80:line.widthPt),1);
    const left=edit.align==='right'?width-line.widthPt:edit.align==='center'?(width-line.widthPt)/2:0;
    const hit=svg('rect',{x:line.xPt-left,y:line.yPt,width,
      height:line.heightPt,fill:'transparent',tabindex:byOccurrence.has(edit.occurrence)?-1:0,role:'button','aria-label':edit.blank?'พิมพ์ค่า '+JSON.parse(edit.key).at(-1):'แก้ค่า '+line.text});
    hit.dataset.fontSize=String(line.fontSizePt);hit.dataset.align=edit.align??'left';hit.dataset.inkColor=color(line.color);hit.dataset.weight=String(line.weight??400);
    if(edit.blank)hit.classList.add('trial-field-blank');
    const record:PaperHit={element:hit,edit,pageIndex:index,width,left,stops:paperCaretStops(edit,line.widthPt) as [number,number][]};
    hit.classList.add('trial-field-hit');trialHits.set(hit,record);
    if(!byOccurrence.has(edit.occurrence))byOccurrence.set(edit.occurrence,[]);
    byOccurrence.get(edit.occurrence)!.push(record);
    hit.dataset.trialKey=edit.key;hit.dataset.trialOccurrence=edit.occurrence;hit.dataset.start=String(edit.start);hit.dataset.end=String(edit.end);
    hit.addEventListener('pointerdown',event=>{
      if(event.pointerType!=='mouse'||event.button!==0||paperInteractionBlocked)return;
      event.preventDefault();
      beginPaperEdit(edit,hitOffset(record,event.clientX),index);
      if(paperEdit?.occurrence===edit.occurrence)paperDrag={pointer:event.pointerId,owner:paperEdit,anchor:trialPaperValue.selectionStart};
    });
    hit.addEventListener('click',event=>{
      const pointer=event as PointerEvent;
      if(pointer.pointerType!=='mouse')beginPaperEdit(edit,hitOffset(record,pointer.clientX),index);
    });
    hit.addEventListener('keydown',event=>{
      const key=(event as KeyboardEvent).key;
      if(key==='Enter'||key===' '){event.preventDefault();beginPaperEdit(edit,edit.start,index);}
    });
    hits.append(hit);
  }
  sheet.append(hits);hitsBySheet.set(sheet,byOccurrence);markSources.set(sheet,page);drawFormSelection(sheet);
}
let pageSlots:HTMLElement[]=[];
let pageObserver:IntersectionObserver|undefined;
const nearbyPages=new Set<number>(),mountedPages=new Set<number>();
const pageLoads=new Map<number,Promise<boolean>>();
const retainedPages=new Map<number,{sheet:Element;nodes:number;bitmapBytes:number}>();
const retainedPageLimit=8,retainedNodeLimit=8000,retainedBitmapLimit=24*1024*1024;
let retainedNodes=0,retainedBitmapBytes=0;
function resetPreviewPages(){
  stopPageLoads();
  retainedPages.clear();retainedNodes=0;retainedBitmapBytes=0;
  pageObserver?.disconnect();pageObserver=undefined;
  nearbyPages.clear();mountedPages.clear();pageSlots=[];
}
function stopPageLoads(){
  pendingPage?.abort();pendingPage=undefined;pageLoads.clear();
}
function removeRetainedPage(index:number){
  const cached=retainedPages.get(index);
  if(cached){retainedPages.delete(index);retainedNodes-=cached.nodes;retainedBitmapBytes-=cached.bitmapBytes;}
  return cached?.sheet;
}
function restorePage(index:number){
  const sheet=removeRetainedPage(index);
  if(!sheet)return false;
  pageSlots[index].replaceChildren(sheet);mountedPages.add(index);
  refreshPaperTabStops();
  if(paperEdit?.pageIndex===index)positionPaperEditor();
  return true;
}
function retainPage(index:number){
  if(preview?.renderPath==='service-window')return;
  if(editingPages?.indexes.has(index))return;
  const sheet=pageSlots[index].firstElementChild;
  if(!sheet)return;
  const nodes=1+sheet.querySelectorAll('*').length;
  const canvas=sheet.querySelector('canvas');
  const bitmapBytes=canvas?canvas.width*canvas.height*4:0;
  if(nodes>retainedNodeLimit||bitmapBytes>retainedBitmapLimit)return;
  retainedPages.set(index,{sheet,nodes,bitmapBytes});retainedNodes+=nodes;retainedBitmapBytes+=bitmapBytes;
  while(retainedPages.size>retainedPageLimit||retainedNodes>retainedNodeLimit||retainedBitmapBytes>retainedBitmapLimit)
    removeRetainedPage(retainedPages.keys().next().value!);
}
// A provisional range belongs to one form and revision. Keep the page
// shells already on screen, and grow only when the reader reaches the edge.
let pageRanges:ReturnType<typeof startPageRanges>|undefined;
function startPageRanges(trial:Trial,fonts:WorkerFont[],fingerprint:string,current:()=>boolean,warm?:Worker,following=false){
  const owner=preview!,revision=owner.revision;
  let worker=warm,confirmed=!warm,busy=false,rows=48,wanted=false,paused=false;
  let target:number|undefined,idle=0;
  const valid=()=>preview===owner&&current()&&showingPreview&&!readLost&&!accessLost&&
    draft.revision===revision&&owner.fingerprint===draft.fingerprint;
  function release(){
    clearTimeout(idle);worker?.terminate();worker=undefined;
  }
  function releaseWhenIdle(){
    // Keep the verified fonts while a reader is already waiting for the
    // complete draft. Do not hold a second runtime for the whole book.
    idle=window.setTimeout(()=>{if(!wanted)release();},750);
  }
  function stop(){
    release();
    if(pageRanges===session)pageRanges=undefined;
  }
  function waitForBook(){
    paused=true;
    release();
  }
  function append(index:number,pages:DrawPage[]){
    const additions=document.createDocumentFragment();
    for(const page of pages){
      page.sectionDefinitionId=draft.definition.sections[0].id;
      owner.pages.push(page);
      previewSheet(owner.pageCount++,[page.widthPt,page.heightPt,''],additions);
    }
    previewPaper.append(additions);
    for(const slot of pageSlots.slice(index))pageObserver?.observe(slot);
    const move=target;target=undefined;
    reportPage(pageIndex);
    if(move===index){
      previewStatus.textContent='กำลังจัดหน้าที่เหลือ…';
      void goPage(move);
    }
  }
  function run(){
    if(!confirmed||!wanted||busy||paused||!valid())return;
    const index=owner.pageCount;
    try{
      const clip=rangeDraft(draft.definition,trial,index,rows);
      if(!clip)return waitForBook();
      busy=true;
      clearTimeout(idle);
      worker??=newOpeningWorker();
      worker.onerror=e=>{e.preventDefault();waitForBook();};
      worker.onmessage=({data})=>{
        if(pageRanges!==session||!valid()||paused)return stop();
        if(data.kind!=='visible-range'||data.index!==index||data.revision!==revision||data.rows!==clip.rows||
          !data.pages?.length||data.pages.length>2||owner.pageCount!==index)return waitForBook();
        rows=clip.rows;busy=wanted=false;
        append(index,data.pages);
        releaseWhenIdle();
      };
      worker.postMessage({kind:'visible-range',clip,revision,fingerprint,fonts,trial});
    }catch{waitForBook();}
  }
  const session={
    confirm(){confirmed=true;run();},
    stop,
    destination:()=>target,
    request(move=false){
      if(move){
        target=owner.pageCount;
        notifyPreviewView?.();
        next.disabled=true;
        previewStatus.textContent='กำลังจัดหน้า '+(target+1)+'…';
      }
      wanted=true;
      run();
    },
    stay(){target=undefined;},
  };
  pageRanges=session;
  if(warm&&following){
    // Let Next record a destination immediately. Service may win the race
    // and take that destination before the second Worker message arrives.
    warm.onerror=e=>{e.preventDefault();waitForBook();};
    warm.onmessage=({data})=>{
      if(pageRanges!==session||!valid()||paused)return stop();
      if(data.kind!=='visible-range'||data.revision!==revision||data.index!==1||data.rows!==64||
        owner.pageCount!==1||data.pages?.length!==1||!data.pages[0])return waitForBook();
      stop();
      append(1,data.pages);
    };
  }else if(warm)releaseWhenIdle();
  reportPage(pageIndex);
  return session;
}
// A Service window owns only the current sheet and its neighbors. Keep the
// known scroll extent across backward jumps, not previously rendered pages.
let servicePages:{stop():void;move(index:number):void}|undefined;
function startServicePages(trial:Trial,initial:Preview,selected:number,current:()=>boolean){
  servicePages?.stop();
  const {revision,fingerprint}=initial,url=previewEndpoint()+'/preview';
  // Scope reusable drawings to one immutable trial. Replacing a neighbor
  // must not detach the visible sheet or its edit target.
  const windowKey=sourceOpening?crypto.randomUUID():undefined;
  let high=0,total:number|undefined,desired=selected,running=false;
  const controller=new AbortController();
  const valid=()=>servicePages===session&&!controller.signal.aborted&&current()&&showingPreview&&
    !readLost&&!accessLost&&draft.revision===revision&&draft.fingerprint===fingerprint;
  const session={stop(){
    controller.abort();
    if(servicePages===session)servicePages=undefined;
  },move(index:number){
    if(!valid()||index<0||index>high||index>=(total??2000))return;
    desired=index;
    if(!running&&preview?.pageIndex!==index)void advance();
  }};
  function display(data:Preview){
    const count=data.knownPages!,center=data.pageIndex!;
    if(data.renderPath!=='service-window'||data.revision!==revision||data.fingerprint!==fingerprint||
       !Number.isInteger(count)||count<1||count>2000||!Number.isInteger(center)||center<0||center>=count||
       !data.pages?.[0]||typeof data.more!=='boolean'||!data.paged)throw Error('Invalid page window');
    if(!data.more){
      total=count;
      desired=Math.min(desired,count-1);
    }
    high=Math.max(high,count);
    data.pageCount=total??high;
    data.more=total===undefined;
    data.layoutHash='';
    if(desired!==center&&!data.priorityPages?.some(([i])=>i===desired)){
      pageRanges?.stop();
      return;
    }
    previewStatus.textContent=data.more?'ตัวอย่างฉบับร่าง · จัดหน้าตามที่อ่าน':'ตัวอย่างฉบับร่าง · '+total+' หน้า';
    if(windowKey){
      data.pageKeys=[];
      for(const i of [center,...(data.priorityPages??[]).map(([i])=>i)])data.pageKeys[i]=windowKey+'/'+i;
    }
    mountPreview(data,desired);
  }
  async function advance(){
    running=true;
    let requested=desired;
    try{
      while(valid()&&preview?.pageIndex!==desired){
        requested=desired;
        previewStatus.textContent='กำลังจัดหน้าบริเวณหน้า '+(requested+1)+'…';
        const response=await editorFetch(url,{method:'POST',headers:{...rendererHeaders,'Content-Type':'application/json'},
          body:JSON.stringify({expectedRevision:revision,fingerprint,trial,
            view:{run:crypto.randomUUID(),page:requested+1,window:true}}),
          signal:AbortSignal.any([controller.signal,AbortSignal.timeout(120000)])});
        if(!valid()||handleWorkspacePreviewAccess(response))return;
        if(response.status===412&&sourceOpening){session.stop();void load();return;}
        if(response.status===409){session.stop();cancelPreview();previewStatus.textContent='ร่างเปลี่ยนแล้ว กรุณาเปิดใหม่';return;}
        if(!response.ok)throw Error('Page unavailable');
        const data=await response.json() as Preview;
        if(!valid())return;
        if(requested!==desired)continue;
        if(data.pageIndex!==requested)throw Error('Page unavailable');
        display(data);
      }
    }catch{
      if(valid())previewStatus.textContent='จัดหน้าไม่สำเร็จ · ลองเลือกหน้าอีกครั้ง';
    }finally{
      running=false;
      if(valid()&&requested!==desired&&preview?.pageIndex!==desired)void advance();
    }
  }
  servicePages=session;
  display(initial);
  if(!running&&initial.pageIndex!==desired)void advance();
  return session;
}
function reportPage(index:number){
  if(!preview)return;
  if(index<pageIndex)pageRanges?.stay();
  pageIndex=index;
  notifyPreviewView?.();
  const partial=preview.renderPath==='browser-first-page'||!!preview.more;
  q('page-number').textContent='หน้า '+(index+1)+(preview.more?' · จัดตามที่อ่าน':partial?' · กำลังจัดหน้าต่อ…':' / '+preview.pageCount);
  previewUtils.hidden=false;previewPageNavigation.hidden=preview.pageCount<2&&!pageRanges;
  jump.value=String(index+1);jump.max=String(preview.pageCount);jump.disabled=partial&&preview.pageCount<2;
  previous.disabled=index===0;next.disabled=index===preview.pageCount-1&&!preview.more&&(!pageRanges||pageRanges.destination()!==undefined);
  if(preview.renderPath==='service-window')servicePages?.move(index);
  prunePages();
}
function prunePages(){
  if(!pageObserver)return;
  const focused=document.activeElement&&trialHits.get(document.activeElement);
  let pruned=false;
  for(const index of mountedPages){
    // The observer may still report the previous viewport just after
    // a Next click. The current source window already bounds these sheets.
    if(sourceOpening&&preview?.renderPath==='service-window'&&preview.pageKeys?.[index])continue;
    if(nearbyPages.has(index)||index===pageIndex||index===paperEdit?.pageIndex||index===(focused||undefined)?.pageIndex)continue;
    retainPage(index);
    pageSlots[index]?.replaceChildren();mountedPages.delete(index);
    pruned=true;
  }
  if(pruned)refreshPaperTabStops();
}
function pumpPages(){
  if(!showingPreview)return;
  for(const index of [...nearbyPages].sort((a,b)=>Math.abs(a-pageIndex)-Math.abs(b-pageIndex))){
    if(pageLoads.size>=2&&!retainedPages.has(index))continue;
    if(!pageSlots[index]?.childElementCount)void ensurePage(index);
  }
}
function ensurePage(index:number):Promise<boolean>{
  const slot=pageSlots[index],result=preview,controller=pendingPage;
  if(!slot||!result||!controller)return Promise.resolve(false);
  if(slot.childElementCount||restorePage(index))return Promise.resolve(true);
  if(result.renderPath==='service-window'&&result.pageIndex!==index&&!result.priorityPages?.some(([i])=>i===index))
    return Promise.resolve(false);
  const ongoing=pageLoads.get(index);
  if(ongoing)return ongoing;
  const run=(async()=>{
    let refreshSharedPage=false;
    try{
      let page=result.paged?(index===(result.pageIndex??0)?result.pages[0]:result.priorityPages?.find(([i])=>i===index)?.[1]):result.pages[index];
      if(!page){
        if(result.renderPath==='browser-wasm'){
          const local=await workerPage(result.previewId!,index);page=local.page;if(result.pageKeys)result.pageKeys[index]=local.key;
        }else{
        const route=result.previewId?'/preview-runs/'+encodeURIComponent(result.previewId)+'/pages/'+index:'/preview-pages/'+result.revision+'/'+index;
        const response=await editorFetch(endpoint+route,{headers:rendererHeaders,signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])});
        if(controller.signal.aborted||preview!==result||editorSession)return false;
        // A page run can expire independently of the account session.
        if(response.status===401&&handleWorkspacePreviewAccess(response))return false;
        if(embedded&&response.status===403&&handleEmbedAccess(response))return false;
        if(response.status===410){previewStatus.textContent=shareUnavailable;return false;}
        const data=await response.json();
        refreshSharedPage=sharedPreview&&response.status===404&&data.error==='PREVIEW_EXPIRED';
        if(!response.ok||data.revision!==result.revision||data.index!==index||!data.page)throw Error('Page unavailable');
        page=data.page as DrawPage;
        }
      }
      await readyImages(page,result.previewId,controller.signal);
      if(preview!==result||controller.signal.aborted||!showingPreview)return false;
      if(!editingPages?.indexes.has(index))showPage(page,index);
      return true;
    }catch(error){
      if(embedded&&error instanceof Error&&error.message===embedAccessExpired&&!controller.signal.aborted){
        endEmbeddedPreviewSession();return false;
      }
      if(!controller.signal.aborted&&preview===result&&!editingPages?.indexes.has(index)){
        nearbyPages.delete(index);
        const retry=button('ลองเปิดหน้า '+(index+1)+' อีกครั้ง',()=>{
          slot.replaceChildren();
          if(refreshSharedPage){trialBase=undefined;reportPage(index);trialForm?.refresh();}
          else void ensurePage(index);
        });
        retry.className='preview-page-retry';slot.replaceChildren(retry);
      }
      return false;
    }
  })();
  pageLoads.set(index,run);
  void run.finally(()=>{
    if(preview===result&&pageLoads.get(index)===run){pageLoads.delete(index);pumpPages();}
  });
  return run;
}
function previewSheet(i:number,data:[number,number,string],additions:DocumentFragment){
  const label='หน้า '+(i+1)+(data[2]?' · '+data[2]:'');
  let sheet=pageSlots[i],page=sheet?.parentElement;
  if(!page){
    page=element('section');page.className='preview-page';page.dataset.pageIndex=String(i);
    const caption=element('p');caption.className='preview-page-label';
    sheet=element('div');sheet.className='preview-page-sheet';sheet.dataset.pageIndex=String(i);
    page.append(caption,sheet);pageSlots.push(sheet);additions.append(page);
  }
  page.setAttribute('aria-label',label);page.firstElementChild!.textContent=label;
  sheet.style.aspectRatio=data[0]+'/'+data[1];
  sheet.dataset.widthPt=String(data[0]);sheet.dataset.heightPt=String(data[1]);
  sheet.dataset.sectionLabel=data[2]||'';
  page.style.setProperty('--page-width-pt',String(data[0]));
}
function mountPreview(result:Preview,focusPage?:number){
  const fromRange=!!pageRanges;
  pageRanges?.stop();
  const prior=preview,oldIndex=pageIndex;
  const focused=document.activeElement&&trialHits.get(document.activeElement);
  const edited=editingPages?.indexes;
  const priorOverlayMatches=editingPages!==undefined&&result.previewId==='worker-'+editingPages.revision;
  clearEditingPages();
  stopPageLoads();
  pendingPage=new AbortController();
  preview=result;paperInteractionBlocked=false;
  const start=result.pageIndex??0,selected=focusPage??start;
  const initial=result.pages[0];
  const ready=new Map([[start,initial],...(result.priorityPages??[])]);
  const confirmed=new Set(result.confirmedPages);
  const reusable=(index:number)=>{
    const key=result.pageKeys?.[index];
    return edited?.has(index)?priorOverlayMatches&&confirmed.has(index):
      Boolean(key&&key===prior?.pageKeys?.[index]&&prior?.fingerprint===result.fingerprint);
  };
  for(const index of retainedPages.keys())if(edited?.has(index)||!reusable(index))removeRetainedPage(index);
  for(const index of mountedPages){
    if(reusable(index)){
      if(edited?.has(index))mountTrialHits(pageSlots[index].querySelector('svg')!,ready.get(index)!,index);
      else if(result.renderPath==='service-window'){
        // Reused SVG must not pin the previous response's copy of this page.
        const page=ready.get(index),sheet=pageSlots[index].querySelector('svg');
        if(page&&sheet)markSources.set(sheet,page);
      }
      continue;
    }
    const actual=ready.get(index)??(!result.paged?result.pages[index]:undefined);
    const promote=actual&&prior&&(prior.renderPath==='browser-first-page'||
      prior.renderPath==='service-window'&&result.renderPath==='service-window')&&
      prior.revision===result.revision&&prior.fingerprint===result.fingerprint&&(result.previewId||result.renderPath==='service-window')&&
      !canvasPreview&&!sectionBackgroundImage(actual.sectionDefinitionId);
    if(actual&&(promote||index===start&&paperEdit&&result.renderPath==='browser-wasm')&&
      !edited?.has(index)&&actual.lines.every(line=>line.glyphUses)){
      const sheet=pageSlots[index].firstElementChild;
      const ink=sheet instanceof SVGElement?glyphInkBySheet.get(sheet):undefined;
      if(ink&&ink.shell===paperInkShell(actual)){
        // Update edit targets and any changed runs from the authoritative
        // page. Keep the existing sheet and glyph paths when the shell fits.
        if(promote)sheet!.setAttribute('role','group');
        ink.runs=paintPaperInk(ink.layer,actual,index,ink.runs);
        mountTrialHits(sheet as SVGElement,actual,index);
        continue;
      }
    }
    pageSlots[index].replaceChildren();mountedPages.delete(index);
  }
  while(pageSlots.length>result.pageCount){
    const sheet=pageSlots.pop()!;
    pageObserver?.unobserve(sheet);nearbyPages.delete(pageSlots.length);
    sheet.parentElement!.remove();
  }
  const additions=document.createDocumentFragment();
  const firstNew=pageSlots.length;
  for(let i=0;i<result.pageCount;i++){
    const data=result.pageSizes?.[i]??[result.pages[i]?.widthPt??initial.widthPt,result.pages[i]?.heightPt??initial.heightPt,''];
    const before=prior?.pageSizes?.[i];
    if(i<firstNew&&before?.[0]===data[0]&&before[1]===data[1]&&before[2]===data[2])continue;
    previewSheet(i,data,additions);
  }
  previewPaper.append(additions);
  previewPaper.dataset.revision=String(result.revision);
  if(result.previewId)previewPaper.dataset.run=result.previewId;
  if(paperEdit&&!fromRange)paperEdit.pageIndex=selected;
  // The opening sheet already has its size and label. Fit that shell before
  // attaching the SVG so the browser never has to lay out ink at Build zoom.
  const fitShell=unifiedPaper&&showingPreview&&!prior&&!firstNew&&!paperEdit&&
    result.renderPath==='browser-first-page'&&selected===start;
  if(fitShell){
    reportPage(selected);
    fitPaper();
    // Nonzero offsets depend on the final scroll extent of the sheet.
    if(pendingPaperAnchor?.atTop&&pendingPaperAnchor.atLeft)restorePreviewPosition();
  }
  if(!mountedPages.has(start)&&!restorePage(start))showPage(initial,start);
  for(const [index,page] of result.priorityPages??[])
    if((edited?.has(index)||index===selected)&&!mountedPages.has(index))showPage(page,index);
  if(selected!==start&&!result.paged&&result.pages[selected]&&!mountedPages.has(selected))showPage(result.pages[selected],selected);
  refreshPaperTabStops();
  restorePaperHitFocus(focused??undefined);
  if(!fitShell)reportPage(selected);
  if(selected!==start)void ensurePage(selected);
  if(prior&&selected!==oldIndex)pageSlots[selected]?.parentElement?.scrollIntoView({block:'start'});
  positionPaperEditor(!!paperEdit&&!fromRange);
  if(!pageObserver){
    const observer=new IntersectionObserver(entries=>{
      if(pageObserver!==observer)return;
      for(const entry of entries){
        const index=Number((entry.target as HTMLElement).dataset.pageIndex);
        if(pageSlots[index]!==entry.target)continue;
        if(entry.isIntersecting)nearbyPages.add(index);
        else nearbyPages.delete(index);
      }
      prunePages();pumpPages();trackVisiblePage();
    },{rootMargin:'600px 0px'});
    pageObserver=observer;
  }
  for(const slot of pageSlots.slice(firstNew))pageObserver.observe(slot);
  pumpPages();
  if(unifiedPaper&&showingPreview){
    // Refit when opening the document or rebuilding the page shells. Field
    // edits that only replace ink on an existing page leave the zoom alone.
    if(firstNew===0&&!fitShell)fitPaper();
    restorePreviewPosition();
  }
  if(showingPreview&&!accessLost&&!readLost&&mountedPages.has(start))previewSession.opened();
}
function restorePreviewPosition(){
  if(pendingPaperAnchor&&restorePaperAnchor(previewPaper,pageSlots,pendingPaperAnchor))pendingPaperAnchor=undefined;
}
async function goPage(index:number,stillCurrent=()=>true){
  const result=preview,slot=pageSlots[index];
  if(result?.renderPath==='service-window'&&servicePages&&index>=0&&
     (index<result.pageCount||index===result.pageCount&&result.more)&&
     index!==result.pageIndex&&!result.priorityPages?.some(([i])=>i===index)){
    servicePages.move(index);return true;
  }
  if(pageRanges&&index===result?.pageCount){pageRanges.request(true);return true;}
  if(!result||!slot)return false;
  pageRanges?.stay();
  if(!await ensurePage(index)||preview!==result||!stillCurrent())return false;
  slot.parentElement?.scrollIntoView({block:'start'});
  reportPage(index);
  return true;
}
let trackPageFrame=0;
function trackVisiblePage(){
  if(!showingPreview||!preview||trackPageFrame)return;
  trackPageFrame=requestAnimationFrame(()=>{
    trackPageFrame=0;
    let best=pageIndex,distance=Infinity;
    for(const index of nearbyPages){
      const box=pageSlots[index]?.getBoundingClientRect();
      if(!box||box.bottom<0||box.top>window.innerHeight)continue;
      const score=Math.abs((box.top+box.bottom)/2-window.innerHeight/2);
      if(score<distance){distance=score;best=index;}
    }
    if(best!==pageIndex)reportPage(best);
    if(pageRanges&&preview&&best>=preview.pageCount-2){
      const bottom=pageSlots.at(-1)?.getBoundingClientRect().bottom;
      if(bottom!==undefined&&bottom<=window.innerHeight+600)pageRanges.request();
    }
  });
}
window.addEventListener('scroll',trackVisiblePage,{passive:true});
if(unifiedPaper){
  previewPaper.addEventListener('scroll',trackVisiblePage,{passive:true});
  new ResizeObserver(()=>{if(showingPreview)fitPaper(true);}).observe(previewPaper);
}

const previewTools=q('trial-paper-tools');
const previewToolsSize=new ResizeObserver(()=>{
  previewPanel.style.setProperty('--preview-tools-height',previewTools.offsetHeight+'px');
});
previewToolsSize.observe(previewTools);
mountPreviewWorkspace(previewPanel,previewPaper,()=>pageSlots[pageIndex]?.parentElement??null,trialPaperValue,()=>{
  schedulePaperPosition();
  pumpPages();
},unifiedPaper?{
  get:()=>paperZoom,
  set:value=>{fitMode='manual';setPaperZoom(Math.max(20,Math.min(250,value)));},
  fit:()=>{fitMode='width';fitPaper();},
}:undefined);

let workerActive=false,rejectedWorker='',verifiedFonts:WorkerFont[]=[];
let probing:{revision:number;id:number;hash:string;timeout:number}|undefined;
let authoritativeTrial:Trial|undefined;
let authoritativePreview:Preview|undefined;
type PreviousEdit={key:string;occurrence:string;trial:Trial;pages:Map<number,DrawPage>};
let previousEdit:PreviousEdit|undefined;
function occurrencePages(result:Preview,occurrence:string){
  if(result.paged)return [];
  return result.pages.flatMap((page,index)=>page.lines.some(line=>line.edit?.occurrence===occurrence)?[index]:[]);
}
function rememberPreviousEdit(trial:Trial|undefined){
  const focus=trial?.focus;
  if(!workerActive||!focus||!authoritativePreview||!authoritativeTrial||!trial)return;
  const changes=trialValueChanges(authoritativeTrial,trial,new Set([focus.key]));
  if(changes?.length===0)return;
  previousEdit=undefined;
  if(changes?.length!==1)return;
  const indexes=occurrencePages(authoritativePreview,focus.occurrence);
  if(!indexes.length||indexes.at(-1)!-indexes[0]>2)return;
  const pages=new Map<number,DrawPage>();
  for(let i=Math.max(0,indexes[0]-1);i<=Math.min(authoritativePreview.pages.length-1,indexes.at(-1)!+2);i++)
    pages.set(i,authoritativePreview.pages[i]);
  previousEdit={key:focus.key,occurrence:focus.occurrence,trial:authoritativeTrial,pages};
}
function restorePreviousEdit(active:PaperEdit,value:string){
  const saved=previousEdit;
  if(!workerActive||!saved||saved.key!==active.key||saved.occurrence!==active.occurrence||!renderedTrial)return;
  let prior:unknown=saved.trial;
  for(const part of JSON.parse(active.key))prior=(prior as Record<string,unknown>)?.[part];
  if(prior!==value||!trialValueChanges(saved.trial,renderedTrial,new Set([active.key])))return;
  restoreCommittedSheets();
  const indexes=new Set([...saved.pages.keys()].filter(i=>pageSlots[i]&&(mountedPages.has(i)||i===active.pageIndex||
    saved.pages.get(i)!.lines.some(line=>line.edit?.occurrence===active.occurrence))));
  if(!indexes.size)return;
  for(const i of indexes)committedSheets.set(i,pageSlots[i].firstElementChild);
  editingPages={revision:0,trial:saved.trial,current:()=>paperEdit===active&&trialPaperValue.value===value,indexes};
  for(const i of indexes)showPage(saved.pages.get(i)!,i);
  positionPaperEditor(true);reportPage(active.pageIndex);pumpPages();
}
function hasCurrentPaperFocus(focus:Trial['focus']){
  return !!focus&&!!paperEdit&&focus.key===paperEdit.key&&focus.occurrence===paperEdit.occurrence&&
    focus.pageIndex===paperEdit.pageIndex&&focus.offset===trialPaperValue.selectionStart;
}
function focusOnServicePage(result:Preview,trial?:Trial){
  const focus=trial?.focus;
  if(!focus||result.paged||!hasCurrentPaperFocus(focus))return;
  const indexes=occurrencePages(result,focus.occurrence);
  const contains=(index:number)=>result.pages[index]?.lines.some(line=>line.edit?.occurrence===focus.occurrence&&
    line.edit.start<=focus.offset&&focus.offset<=line.edit.end);
  return contains(focus.pageIndex)?focus.pageIndex:indexes.find(contains);
}
function disableWorker(){
  previousEdit=undefined;rejectedWorker=trialVersion;
  restoreCommittedSheets();
  disposePreviewWorker();
  if(preview?.renderPath==='browser-wasm'&&authoritativePreview&&showingPreview){
    renderedTrial=authoritativeTrial;
    mountPreview(authoritativePreview,Math.min(pageIndex,authoritativePreview.pageCount-1));
  }
  positionPaperEditor();
}
function preparingPreviewEngine(){
  previewStatus.textContent='กำลังเตรียมตัวจัดหน้าสำหรับพิมพ์บนกระดาษ…';
}
function finishWorkerProbe(){
  if(probing)window.clearTimeout(probing.timeout);
  if(probing&&preview&&previewStatus.textContent?.startsWith('กำลังเตรียมตัวจัดหน้า'))
    previewStatus.textContent='ตัวอย่างฉบับร่าง · '+preview.pageCount+' หน้า';
  probing=undefined;
}
// Keep a verified-font prefix warm for a short time, without posting the
// complete draft. A later focus can always start a cold proof instead.
type DeferredProbe={worker?:Worker;expiry?:number;scheduled?:boolean};
let deferredProbe:DeferredProbe|undefined;
function clearDeferredProbe(){
  const pending=deferredProbe;
  deferredProbe=undefined;
  if(!pending)return;
  window.clearTimeout(pending.expiry);
  pending.worker?.terminate();
}
function focusedTrialText(){
  const field=document.activeElement;
  return field===trialPaperValue||field instanceof HTMLTextAreaElement&&q('trial-form').contains(field);
}
function requestFocusedProbe(){
  const pending=deferredProbe;
  if(!pending||pending.scheduled||!focusedTrialText())return;
  pending.scheduled=true;
  // Give the caret a frame before cloning any draft for the Worker.
  requestAnimationFrame(()=>window.setTimeout(()=>{
    pending.scheduled=false;
    if(deferredProbe!==pending||pendingPreview||!showingPreview||!focusedTrialText())return;
    const result=authoritativePreview,trial=authoritativeTrial;
    if(!result||!trial||preview!==result||renderedTrial!==trial||issuePreviewId!==result.previewId||
      result.revision!==draft.revision||result.fingerprint!==draft.fingerprint)return;
    try{
      probeWorker(result,trial,()=>{
        const warm=pending.worker;
        pending.worker=undefined;
        return warm;
      },true);
    }finally{clearDeferredProbe();}
  },0));
}
trialPaperValue.addEventListener('focus',requestFocusedProbe);
q('trial-form').addEventListener('focusin',requestFocusedProbe);
function probeWorker(result:Preview,trial:Trial,takeOpening?:()=>Worker|undefined,focused=false){
  if(result.blankMarkersOmitted||result.engineVersion!==__FLOWDOC_WORKER_CORE_VERSION__||previewWorker||rejectedWorker===trialVersion||!eligibleWorkerTrial(trial)||!result.workerFonts?.length||!result.layoutHash)return;
  if(result.workerFonts.some(f=>!browserFont(f)))return;
  const legacy=result.workerFonts.every(f=>'id' in f);
  if(legacy&&result.pageCount!==1)return;
  const mode=tableProbeMode(draft.definition,trial);
  if(mode==='service')return;
  if(mode==='focus'&&!focused){
    const pending:DeferredProbe={worker:takeOpening?.()};
    deferredProbe=pending;
    if(pending.worker){
      pending.worker.onmessage=null;
      pending.worker.onerror=()=>{pending.worker?.terminate();pending.worker=undefined;};
      pending.expiry=window.setTimeout(()=>{
        pending.worker?.terminate();
        pending.worker=undefined;
      },probeTimeoutMs);
    }
    requestFocusedProbe();
    return;
  }
  verifiedFonts=result.workerFonts;
  const revision=++workerSequence;
  probing={revision,id:++workerSequence,hash:result.layoutHash,timeout:window.setTimeout(disableWorker,probeTimeoutMs)};
  previewPanel.dataset.layoutEngine='preparing';
  preparingPreviewEngine();
  try{getPreviewWorker(takeOpening?.()).postMessage({kind:'layout',revision,trial});}catch{disableWorker();}
}
function eligibleWorkerTrial(trial:Trial){
  return Boolean(company||embedded)&&!printAccurate&&!workingPreview()&&!sharedPreview&&!paperOnly&&!draft.readOnly&&
    !isDirty()&&!draft.importSourcePages&&!trial.images.length&&!trial.numberBlanks?.length&&!trialStructureHasFormulas&&
    !Object.keys(sectionBackgrounds).length&&!fullTrialTransport&&!resumablePreview&&typeof Worker!=='undefined';
}
function requiresServiceFields(definition:Definition){
  function dependsOnService(schema:Schema|undefined):boolean{
    return !!schema&&Object.values(schema.fields).some(field=>field.computed||field.formula||dependsOnService(field.items));
  }
  return dependsOnService(definition.globalSchema)||definition.sections.some(s=>
    s.source.fragment?.rootIds.some(id=>s.source.fragment?.nodes[id]?.props?.extendVerticalBordersToEnding||s.source.fragment?.nodes[id]?.props?.minPreviousRows||s.source.fragment?.nodes[id]?.props?.minPreviousItems)||
    s.source.rowGroups?.some(group=>group.summary)||[s.inputSchema,s.header?.inputSchema,s.footer?.inputSchema].some(dependsOnService))||
    Object.values(definition.areaFormats??{}).some(format=>format.rowGroups?.some(group=>group.summary)||dependsOnService(format.inputSchema));
}
let trialStructureHasFormulas=false;
let nextServicePreview:(()=>Promise<void>)|undefined;
let servicePreviewRunning=false;
let servicePreviewTimer:number|undefined;
function stopScheduledServicePreview(){
  window.clearTimeout(servicePreviewTimer);
  servicePreviewTimer=undefined;
}
function scheduleSettledServicePreview(render:()=>Promise<void>){
  stopScheduledServicePreview();
  servicePreviewTimer=window.setTimeout(()=>{
    servicePreviewTimer=undefined;
    void scheduleServicePreview(render);
  },250);
}
async function scheduleServicePreview(render:()=>Promise<void>){
  nextServicePreview=render;
  if(servicePreviewRunning)return;
  servicePreviewRunning=true;
  try{while(nextServicePreview){const next:()=>Promise<void>=nextServicePreview;nextServicePreview=undefined;await next();}}
  finally{servicePreviewRunning=false;}
}
let previewWorker:Worker|undefined,workerSequence=0,paintedWorkerRevision=0;
type WorkerLayout={trial:Trial;current:()=>boolean;usable:()=>boolean;pendingTail:()=>TrialTailEdit|undefined;started:number;
  paperInput?:{owner:PaperEdit;run:PaperInputRun;value:string}};
const workerLayouts=new Map<number,WorkerLayout>();
let warmLayoutRunning:number|undefined,warmLayoutPending:WorkerLayout|undefined;
let overflowTrial:Trial|undefined;
const legacyWorker=()=>verifiedFonts.every(f=>'id' in f);
const previewOverflowMessage='ข้อมูลยาวจนหัวหรือท้ายกระดาษกินพื้นที่เนื้อหา · ลองย่อข้อความเพื่อจัดหน้าใหม่';
const layoutRecoveryButton=button('กลับไปแก้โครง',()=>void returnFromLayoutFailure());
layoutRecoveryButton.id='preview-layout-recovery';
layoutRecoveryButton.hidden=true;
previewStatus.after(layoutRecoveryButton);
let previewBuildOrigin:{ref?:Ref;top:number;left:number}|undefined;
let layoutRecoveryTrial:{
  template:string|null;inputs:string;sample:import('./editor-trial').ImportedSample;images:import('./editor-trial').ImportImages;
}|undefined;
function previewInputShape(definition:Definition){
  return JSON.stringify([
    definition.globalSchema,
    definition.sections.map(section=>[
      section.id,section.sectionKey,section.inputSchema,section.header?.inputSchema,section.footer?.inputSchema,
    ]),
    Object.entries(definition.areaFormats??{}).map(([id,format])=>[id,format.ownerAreaId,format.key,format.inputSchema]),
  ]);
}
type TrialPoint=NonNullable<Trial['focus']>;
type TrialReturn={point:TrialPoint;template:string|null;shape:string;ref?:Ref;caret?:number;destination?:string};
let previewTemplatePoint:TrialPoint|undefined;
let pendingTrialReturn:TrialReturn|undefined;
let openingTemplate=false;
let savingToPreview=false;
let trialSelectionVersion=0;
const templateActions=q('trial-template-actions');
const templateContext=q('trial-template-context');
const templateAction=q<HTMLButtonElement>('trial-edit-template');
const templateLocations=q('trial-template-locations');
const templateStatus=q('trial-template-status');

function canOpenPreviewTemplate(){
  return showingPreview&&Boolean(draft&&templateId&&!draft.readOnly)&&!printAccurate&&!paperOnly&&
    !directPreview&&!sharedPreview&&!compactPreviewOnly()&&!editorSession&&!accessLost&&!isSaving&&!hasConflict;
}
function templatePoints():TrialPoint[]{
  if(!preview)return [];
  if(previewTemplatePoint)return [previewTemplatePoint];
  const key=formSelection?.key;
  if(!key||preview.paged)return [];
  const points=new Map<string,TrialPoint>();
  preview.pages.forEach((page,pageIndex)=>{
    for(const {edit} of page.lines)if(edit&&edit.key===key&&!points.has(edit.occurrence)){
      points.set(edit.occurrence,{key,occurrence:edit.occurrence,pageIndex,offset:edit.start});
    }
  });
  return [...points.values()];
}
function refreshPreviewTemplateCommand(){
  templateActions.hidden=!canOpenPreviewTemplate()||(!previewTemplatePoint&&!formSelection);
  if(templateActions.hidden){
    closeTemplateLocations();
    return;
  }
  const key=previewTemplatePoint?.key??formSelection?.key;
  const path=key?JSON.parse(key) as (string|number)[]:[];
  const index=path.at(-2);
  const rows=typeof index==='number'?path.slice(0,-2).reduce<unknown>((node,part)=>
    node&&typeof node==='object'?(node as Record<string|number,unknown>)[part]:undefined,renderedTrial):undefined;
  const repeat=typeof index==='number'&&Array.isArray(rows)&&index>=0&&index<rows.length;
  const label=formSelection?.key===key?formSelection?.label:undefined;
  templateContext.textContent=(label??String(path.at(-1)??''))+(repeat?' · รายการ '+(index+1)+' จาก '+rows.length:'');
  templateContext.title=templateContext.textContent;
  templateAction.textContent=repeat?'แก้ต้นแบบทุกแถว':'แก้ต้นแบบ';
  templateAction.disabled=openingTemplate;
}
function closeTemplateLocations(){
  templateLocations.hidden=true;
  templateAction.setAttribute('aria-expanded','false');
}
templateActions.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||templateLocations.hidden)return;
  event.preventDefault();
  closeTemplateLocations();
  templateAction.focus();
});
templateAction.addEventListener('pointerdown',event=>{
  if(document.activeElement===trialPaperValue)event.preventDefault();
});
templateAction.onclick=()=>{
  const wasOpen=!templateLocations.hidden;
  closeTemplateLocations();
  if(wasOpen)return;
  const targets=templatePoints();
  templateLocations.replaceChildren();
  templateStatus.textContent='';
  if(targets.length===1)void openPreviewTemplate(targets[0]);
  else if(targets.length){
    for(const [index,target] of targets.entries()){
      const section=preview?.pageSizes?.[target.pageIndex]?.[2];
      templateLocations.append(button(['จุดที่ '+(index+1),section,'หน้า '+(target.pageIndex+1)].filter(Boolean).join(' · '),()=>{
        closeTemplateLocations();
        void openPreviewTemplate(target);
      }));
    }
    templateLocations.hidden=false;
    templateAction.setAttribute('aria-expanded','true');
    templateLocations.querySelector('button')?.focus();
  }else templateStatus.textContent='เลือกตำแหน่งของตัวแปรบนกระดาษเพื่อแก้ต้นแบบ';
};
async function openPreviewTemplate(point:TrialPoint){
  if(openingTemplate||!canOpenPreviewTemplate())return;
  if(paperEdit?.composing){
    templateStatus.textContent='ยืนยันคำที่กำลังพิมพ์ก่อนเปิดต้นแบบ';
    return;
  }
  const source=draft,result=preview,sample=renderedTrial,form=trialForm,selected=trialSelectionVersion;
  const hits=result?.paged?pagePaperHits(point.pageIndex)?.get(point.occurrence)?.map(hit=>hit.edit):
    result?.pages[point.pageIndex]?.lines.map(line=>line.edit);
  if(!result||!sample||!hits?.some(hit=>hit?.key===point.key&&hit.occurrence===point.occurrence)||
      result.revision!==source.revision||result.fingerprint!==source.fingerprint||
      ![__FLOWDOC_WORKER_CORE_VERSION__,__FLOWDOC_WORKER_CORE_VERSION__+' / WASM'].includes(result.engineVersion)){
    templateStatus.textContent='ยังระบุต้นแบบจากผลจัดหน้านี้ไม่ได้ กรุณาเลือกจุดบนกระดาษอีกครั้ง';
    return;
  }
  openingTemplate=true;
  refreshPreviewTemplateCommand();
  try{
    trialForm?.flushPaperValue();
    const coreUrl=new URL('/worker-engine/core.mjs',location.origin).href;
    const core=await import(/* @vite-ignore */ coreUrl);
    const {fingerprint}=source;
    const definition=source.definition as Definition & {docKey:string;version:string};
    const input={docKey:definition.docKey,version:definition.version,data:sample.data,sections:sample.sections};
    const {input:marked}=previewInput(input,sample.blanks,definition);
    const prepared=core.prepareGeneration({definition,fingerprint},marked);
    if(!prepared.ok)throw Error('Trial data unavailable');
    const composition=core.composeDocument({definition,fingerprint},prepared.value);
    if(!composition.ok)throw Error('Trial sources unavailable');
    const authored=authoredTrialField(definition,composition.value,input,point.key,point.occurrence);
    if(!canOpenPreviewTemplate()||draft!==source||form!==trialForm||selected!==trialSelectionVersion)return;
    if(previewTemplatePoint&&previewTemplatePoint.occurrence!==point.occurrence)return;
    if(formSelection?.key!==point.key)return;
    if(!authored)throw Error('Trial source unavailable');
    const item=outlines.get(refKey(authored.ref));
    if(item?.inline?.type!=='field-ref')throw Error('Draft field unavailable');
    const field=formSelection?.label??item.inline.key;
    const destination=authored.repeat?(item.inline.key==='goods'?'สินค้า ':'รายการ ')+authored.repeat.number:field;
    const returnPoint={point,template:templateId,shape:previewInputShape(definition),ref:item.ref,destination};
    changeMode('define');
    selectPaperLayer(item,layerChoice);
    if(selection&&refKey(selection.ref)===refKey(item.ref)){
      pendingTrialReturn=returnPoint;
      updateDraftHeader();
      updatePreviewAvailability();
      if(authored.repeat){
        const message=item.inline.key+' · ต้นแบบแถว · ใช้กับ '+authored.repeat.count+' รายการ';
        paperSelectionCaption.textContent=message;
        nodeCaption.textContent=message;
        status.textContent=message;
      }
    }
  }catch{
    if(showingPreview)templateStatus.textContent='ยังระบุต้นแบบจุดนี้ไม่ได้ เปิดแก้โครงเพื่อเลือกตำแหน่งเอง';
  }finally{
    openingTemplate=false;
    refreshPreviewTemplateCommand();
  }
}
async function restoreTrialPoint(result:Preview){
  const restore=pendingTrialReturn;
  if(!restore||!showingPreview)return;
  const {point,ref}=restore;
  const applicable=restore.template===templateId&&restore.shape===previewInputShape(draft.definition)&&
    (!ref||outlines.has(refKey(ref)));
  const contains=(page:DrawPage)=>page.lines.some(line=>line.edit?.key===point.key&&line.edit.occurrence===point.occurrence);
  const index=applicable?(result.paged
    ?[...(result.priorityPages??[]),[result.pageIndex??0,result.pages[0]] as [number,DrawPage]].find(([,page])=>contains(page))?.[0]
    :result.pages.findIndex(contains)):undefined;
  if(index!==undefined&&index>=0){
    const mounted=await ensurePage(index);
    if(pendingTrialReturn!==restore||preview!==result||!showingPreview||editorSession)return;
    const target=mounted?pagePaperHits(index)?.get(point.occurrence)?.find(hit=>hit.edit.key===point.key):undefined;
    if(target){
      pendingTrialReturn=undefined;
      target.element.scrollIntoView({block:'nearest',inline:'nearest'});
      reportPage(index);
      if(restore.caret!==undefined){
        beginPaperEdit(target.edit,'end',index);
        trialPaperValue.setSelectionRange(restore.caret,restore.caret);
        positionPaperEditor();
      }else{
        const label=trialForm?.reveal(point.key);
        if(label)void locateFormField(point.key,label,false,index);
        previewTemplatePoint={...point,pageIndex:index};
        target.element.focus({preventScroll:true});
        refreshPreviewTemplateCommand();
      }
      templateStatus.textContent='กลับมาที่ตำแหน่งเดิมแล้ว';
      return;
    }
  }
  if(pendingTrialReturn!==restore||preview!==result||!showingPreview)return;
  pendingTrialReturn=undefined;
  templateStatus.textContent='ไม่พบตำแหน่งเดิมในฉบับนี้';
}
async function returnFromLayoutFailure(){
  if(!showingPreview||directPreview||compactPreviewOnly()||sharedPreview||draft.readOnly)return;
  const template=templateId, origin=previewBuildOrigin;
  let valuesKept=false;
  layoutRecoveryTrial=undefined;
  layoutRecoveryButton.disabled=true;
  try{
    if(trialForm){
      const inputs=previewInputShape(draft.definition);
      const {sample,images}=await currentWorkbook();
      if(showingPreview&&templateId===template){
        layoutRecoveryTrial={template,inputs,sample,images};valuesKept=true;
      }
    }
  }catch{/* Return to Build even if the current Preview inputs cannot be captured. */}
  finally{layoutRecoveryButton.disabled=false;}
  if(templateId!==template||!showingPreview||compactPreviewOnly())return;
  changeMode('define');
  showBuildPaper();
  requestAnimationFrame(()=>{
    const selected=origin?.ref&&outlines.get(refKey(origin.ref));
    if(selected){
      select(selected,false);
      paperNodes.get(selected)?.focus({preventScroll:true});
    }
    if(origin){paperViewport.scrollTop=origin.top;paperViewport.scrollLeft=origin.left;}
    status.textContent=valuesKept?'กลับมาแก้โครงแล้ว · เก็บข้อมูลทดลองไว้สำหรับโครงที่ใช้ช่องข้อมูลชุดเดิม':'กลับมาแก้โครงแล้ว';
  });
}
function canPaintPendingTail(task:WorkerLayout){
  const focus=task.trial.focus;
  if(focus?(focus.occurrence!==paperEdit?.occurrence||focus.key!==paperEdit?.key):paperEdit)return false;
  const edit=task.pendingTail();
  if(!edit)return false;
  const painted=paintedPaperValue(edit.key,paperEdit?.pageIndex);
  return painted!==undefined&&continuesTailEdit(edit.direction,painted,edit.value);
}
function pendingPaperInput(task:WorkerLayout){
  const input=task.paperInput;
  if(!input||paperEdit!==input.owner||paperEdit.inputRun!==input.run||document.activeElement!==trialPaperValue)return;
  const {value,selectionStart,selectionEnd}=trialPaperValue;
  if(value===input.run.value&&selectionStart===input.run.caret&&selectionEnd===selectionStart&&
    advancesPaperEdit(input.run,input.value,value))return input;
}
function canPaintPendingPaperInput(task:WorkerLayout){
  const input=pendingPaperInput(task);
  if(!input)return false;
  const painted=paintedPaperValue(input.owner.key,input.owner.pageIndex);
  return painted!==undefined&&advancesPaperEdit(input.run,painted,input.value);
}
type WorkerPage={page:DrawPage;key:string};
const workerPages=new Map<number,{resolve:(result:WorkerPage)=>void;reject:(error:Error)=>void}>();
function disposePreviewWorker(){
  clearDeferredProbe();
  workerActive=false;finishWorkerProbe();previousEdit=undefined;
  previewPanel.dataset.layoutEngine='service';
  warmLayoutRunning=undefined;warmLayoutPending=undefined;overflowTrial=undefined;
  previewWorker?.terminate();previewWorker=undefined;
  workerLayouts.clear();
  for(const {reject} of workerPages.values())reject(Error('Preview closed'));
  workerPages.clear();
}
function getPreviewWorker(opening?:Worker){
  if(previewWorker)return previewWorker;
  const worker=opening??newOpeningWorker();
  previewWorker=worker;
  worker.onerror=()=>{
    if(previewWorker!==worker)return;
    disableWorker();
  };
  worker.onmessage=({data})=>{
    if(previewWorker!==worker)return;
    if(data.kind==='page'){
      const task=workerPages.get(data.id);
      workerPages.delete(data.id);
      if(data.error)task?.reject(Error(data.error));
      else task?.resolve({page:data.page,key:data.key});
      return;
    }
    if(data.kind==='proof'&&probing&&data.id===probing.id){
      workerActive=data.layoutHash===probing.hash;finishWorkerProbe();
      if(workerActive)previewPanel.dataset.layoutEngine='browser';
      else disableWorker();
      return;
    }
    const task=workerLayouts.get(data.revision);
    if(probing&&data.kind==='layout'&&probing.revision===data.revision){
      if(data.error){disableWorker();return;}
      worker.postMessage({kind:'proof',id:probing.id,run:data.preview.previewId});return;
    }
    if(data.kind==='editing-pages'){
      if(task&&authoritativeTrial===task.trial)return;
      const focus=task?.trial.focus;
      if(!preview||!showingPreview||paperInteractionBlocked||!task?.current()||
        (focus&&focus.occurrence!==paperEdit?.occurrence)||(!focus&&paperEdit)||data.revision<=paintedWorkerRevision||
        data.revision<=(editingPages?.revision??0))return;
      const pages=data.pages as [number,DrawPage][];
      if(!pages.length||!pages.every(([index])=>pageSlots[index]))return;
      if(paperEdit){
      const before=paperEdit.pageIndex;
      paperEdit.pageIndex=data.focusPage;
      if(before!==paperEdit.pageIndex)pageSlots[paperEdit.pageIndex]?.parentElement?.scrollIntoView({block:'start'});
      }
      const visible=pages.filter(([index])=>{
        if(index===data.focusPage)return true;
        const bounds=pageSlots[index].getBoundingClientRect();
        return bounds.bottom>0&&bounds.top<innerHeight;
      });
      restoreCommittedSheets();
      for(const [index] of visible)committedSheets.set(index,pageSlots[index].firstElementChild);
      editingPages={revision:data.revision,trial:task.trial,current:task.current,indexes:new Set(visible.map(([index])=>index))};
      for(const [index,page] of visible)showPage(page,index);
      reportPage(paperEdit?.pageIndex??pageIndex);
      positionPaperEditor(true);
      previewPaper.dataset.editingRun='worker-'+data.revision;
      return;
    }
    workerLayouts.delete(data.revision);
    if(data.revision===warmLayoutRunning){
      warmLayoutRunning=undefined;
      const next=warmLayoutPending;warmLayoutPending=undefined;
      if(next?.usable()&&(next.current()||(waitingPaperField===undefined&&
        (next.pendingTail()||pendingPaperInput(next)))))sendWorkerPreview(next);
    }
    if(data.kind!=='layout'||!task?.usable()||!showingPreview||data.revision<=paintedWorkerRevision)return;
    const current=task.current();
    if(!current&&(waitingPaperField!==undefined||!(canPaintPendingPaperInput(task)||canPaintPendingTail(task))))return;
    if(data.error){
      if(current&&!task.trial.focus)setWaitingPaperField();
      if(legacyWorker()&&data.layoutOverflow){
        if(current){overflowTrial=task.trial;previewStatus.textContent=previewOverflowMessage;}
        return;
      }
      if(editingPages&&editingPages.revision===data.revision){
        const {indexes}=editingPages;
        clearEditingPages();
        for(const index of indexes){
          pageSlots[index]?.replaceChildren();mountedPages.delete(index);
          void ensurePage(index);
        }
      }
      disableWorker();
      return;
    }
    const result=data.preview as Preview;
    if(result.revision!==draft.revision||result.fingerprint!==draft.fingerprint)return;
    if(current)overflowTrial=undefined;
    if(current&&!task.trial.focus)setWaitingPaperField();
    if(authoritativeTrial===task.trial){
      if(result.layoutHash&&result.layoutHash!==authoritativePreview?.layoutHash)disableWorker();
      return;
    }
    paintedWorkerRevision=data.revision;
    const desired=!hasCurrentPaperFocus(task.trial.focus)?Math.min(paperEdit?.pageIndex??pageIndex,result.pageCount-1):undefined;
    renderedTrial=task.trial;
    mountPreview(result,desired);
    previewStatus.textContent='ตัวอย่างฉบับร่าง · '+result.pageCount+' หน้า';
    afterPaint('flowdoc:engine-preview',task.started,{revision:result.revision,inputRevision:data.revision,
      pageCount:result.pageCount,engineMs:result.engineMs,renderMs:result.renderMs,renderPath:result.renderPath});
  };
  worker.postMessage({kind:'open',draft,fonts:verifiedFonts,visible:false,resume:!!opening});
  return worker;
}
function workerPage(run:string,index:number){
  if(!previewWorker)return Promise.reject(Error('Browser Engine unavailable'));
  const id=++workerSequence;
  return new Promise<WorkerPage>((resolve,reject)=>{
    workerPages.set(id,{resolve,reject});
    previewWorker!.postMessage({kind:'page',id,run,index});
  });
}
function restoreCommittedSheets(){
  const focused=document.activeElement&&trialHits.get(document.activeElement);
  for(const [index,sheet] of committedSheets){
    const slot=pageSlots[index];
    if(!slot)continue;
    if(sheet){slot.replaceChildren(sheet);mountedPages.add(index);}
    else{slot.replaceChildren();mountedPages.delete(index);}
  }
  if(committedSheets.size){refreshPaperTabStops();restorePaperHitFocus(focused??undefined);}
  clearEditingPages();
}
function sendWorkerPreview(task:WorkerLayout){
  const worker=getPreviewWorker(),revision=++workerSequence;
  workerLayouts.set(revision,task);
  warmLayoutRunning=revision;
  worker.postMessage({kind:'layout',revision,trial:task.trial});
}
function queueWorkerPreview(trial:Trial,current:()=>boolean,usable:()=>boolean,pendingTail:()=>TrialTailEdit|undefined){
  if(editingPages&&renderedTrial&&trialValueChanges(renderedTrial,trial,new Set())?.length===0&&
    JSON.stringify(renderedTrial.blanks)===JSON.stringify(trial.blanks)){
    restoreCommittedSheets();
    positionPaperEditor(true);
    if(paperEdit)reportPage(paperEdit.pageIndex);
    pumpPages();
  }
  const task:WorkerLayout={trial,current,usable,pendingTail,started:performance.now()};
  const owner=paperEdit,run=owner?.inputRun;
  if(owner&&run&&trial.focus?.key===owner.key&&trial.focus.occurrence===owner.occurrence&&textTrialValue(trial,owner.key)===run.value){
    task.paperInput={owner,run,value:run.value};
  }
  if(warmLayoutRunning!==undefined)warmLayoutPending=task;
  else sendWorkerPreview(task);
}
function endEmbeddedPreviewSession(){
  if(readLost)return;
  window.clearInterval(embedAccessTimer);
  reviewStatusRequest?.abort();
  reviewStatusRequest=undefined;
  previewPreload.clear();
  accessLost=true;
  closeEditorEmbedSession();
  cancelPreview();
  closeRevokedDraft(false);
}
function handleEmbedAccess(response:Response){
  if(!embedded||![401,403,404].includes(response.status))return false;
  endEmbeddedPreviewSession();
  return true;
}
async function loadPreview(trial?:Trial,current=()=>true,usable=current,structure=0,fields?:ReadonlyMap<string,HTMLTextAreaElement>) {
  if(!draft||editorSession||readLost||pendingPreview||!showingPreview||(isDirty()&&!workingPreview()))return;
  if(embedded&&(!embedded.canPreview||!trial||!draft.revision||pendingSave||accessLost||hasConflict||isSaving))return;
  layoutRecoveryButton.hidden=true;
  const started=performance.now(), revision=draft.revision, fingerprint=draft.fingerprint;
  const readerPreview=readPreviewRequested&&draft.readOnly&&!draft.canReview;
  const owner=paperEdit,run=owner?.inputRun;
  const focus=trial?.focus;
  const requested=focus&&textTrialValue(trial,focus.key);
  function samePaperEdit(){
    if(!owner||owner!==paperEdit||!run||run!==owner.inputRun||
      focus?.key!==owner.key||focus.occurrence!==owner.occurrence||requested===undefined||
      document.activeElement!==trialPaperValue)return false;
    const {value,selectionStart,selectionEnd}=trialPaperValue;
    const painted=paintedPaperValue(owner.key,owner.pageIndex);
    return run.value===value&&run.caret===selectionStart&&selectionStart===selectionEnd&&
      advancesPaperEdit(run,requested,value)&&painted!==undefined&&advancesPaperEdit(run,painted,requested);
  }
  const stale=()=>!current()&&(workerActive||waitingPaperField!==undefined||
    !samePaperEdit());
  clearPreviewIssue();issuePreviewId=undefined;
  clearDeferredProbe();
  servicePages?.stop();
  const request=new AbortController();pendingPreview=request;
  let opening:Worker|undefined,canResume=false;
  const takeOpening=()=>{
    if(!canResume)return;
    const worker=opening;
    opening=undefined;
    return worker;
  };
  const stopOpening=()=>{opening?.terminate();opening=undefined;};
  request.signal.addEventListener('abort',stopOpening,{once:true});
  refreshPreview.disabled=true;
  const progressTimer=window.setTimeout(()=>{
    if(pendingPreview===request&&usable()&&!stale())previewStatus.textContent=preview
      ?'กำลังจัดหน้าใหม่ · แสดงผลก่อนหน้า'
      :'กำลังจัดหน้าตัวอย่าง…';
  },180);
  try{
    const signal=AbortSignal.any([request.signal,AbortSignal.timeout(120000)]);
    const working=workingPreview();
    const post=(input:object)=>editorFetch(previewEndpoint()+(working?'/working-preview':'/preview'),{method:'POST',headers:{...rendererHeaders,'Content-Type':'application/json'},
      body:JSON.stringify({expectedRevision:revision,...(workspaceRenderer&&fingerprint?{fingerprint}:{}),...(working?{definition:draft.definition}:{}),...(!personalPreview&&!working&&trial&&!printAccurate&&resumablePreview?{layoutMode:'resume'}:{}),...input}),signal});
    // Only an opted-in full saved request has a viewport. Page numbers are
    // one-based scheduling hints, independent of the trial and its proof.
    const viewPage=()=>1+(pageRanges?.destination()??pageIndex);
    const view=previewViewEnabled&&personalPreview&&workspaceRenderer&&trial&&fingerprint&&
      !working&&!printAccurate&&!trial.focus&&!draft.importSourcePages&&typeof crypto.randomUUID==='function'
      ?{run:crypto.randomUUID(),page:viewPage(),window:true}:undefined;
    if(sourceOpening&&!view){void load();return;}
    const full=trial?{trial}:benchmark?{sample:'benchmark'}:{};
    const postFull=async()=>{
      if(!view)return post(full);
      const url=previewEndpoint()+'/preview-view';
      let sent=view.page=viewPage(),sequence=0,timer=0;
      const notify=()=>{
        if(timer)return;
        timer=window.setTimeout(()=>{
          timer=0;
          const page=viewPage();
          if(page===sent||pendingPreview!==request||signal.aborted||!usable()||stale()||
             draft.revision!==revision||draft.fingerprint!==fingerprint)return;
          sent=page;
          void editorFetch(url,{method:'POST',headers:{...rendererHeaders,'Content-Type':'application/json'},
            body:JSON.stringify({run:view.run,page,sequence:++sequence,expectedRevision:revision,fingerprint}),
            signal:AbortSignal.any([signal,AbortSignal.timeout(2000)])}).catch(()=>{});
        },40);
      };
      notifyPreviewView=notify;
      function stop(){
        signal.removeEventListener('abort',stop);
        window.clearTimeout(timer);
        if(notifyPreviewView===notify)notifyPreviewView=undefined;
      }
      signal.addEventListener('abort',stop,{once:true});
      try{return await post({...full,view});}finally{stop();}
    };
    const base=trialBase;
    const changes=!workspaceRenderer&&!working&&!printAccurate&&!fullTrialTransport&&trial&&base&&fields&&base.structure===structure
      ?trialValueChanges(base.trial,trial,fields):undefined;
    const patch=changes&&base&&trial?{trialPatch:{basePreviewId:base.previewId,changes,pageIndex:trial.pageIndex,focus:trial.focus}}:undefined;
    const first=trial&&workspaceRenderer&&!preview&&!authoritativePreview&&!working&&!embedded&&
      !sharedPreview&&!paperOnly&&!printAccurate&&!draft.readOnly&&!isDirty()&&!draft.importSourcePages&&
      !trialStructureHasFormulas&&!Object.keys(sectionBackgrounds).length&&!fullTrialTransport&&!resumablePreview&&
      !pageIndex&&typeof Worker!=='undefined'?visibleDraft(draft.definition,trial):undefined;
    if(first){
      try{
        opening=newOpeningWorker();
        opening.onerror=e=>{e.preventDefault();stopOpening();};
      }catch{stopOpening();}
    }
    let response=await (first?post({...full,firstPage:true}):patch?post(patch):postFull());
    if(!usable()||pendingPreview!==request)return;
    if(handleWorkspacePreviewAccess(response))return;
    if(stale())return;
    if(sourceOpening&&response.status===412){void load();return;}
    let data=await response.json() as Preview & {firstPage?:boolean;error?:string;issues?:{code:string;path?:string;message?:string;reason?:string}[]};
    if(response.ok&&first&&trial&&data.firstPage===true){
      if(!usable()||pendingPreview!==request||stale())return;
      if(data.revision!==revision||data.fingerprint!==fingerprint)throw Error('Stale preview');
      const fonts=data.workerFonts;
      if(opening&&data.engineVersion===__FLOWDOC_WORKER_CORE_VERSION__&&fonts?.length&&fonts.every(f=>browserFont(f))){
        try{
          const worker=opening,hold=eligibleWorkerTrial(trial)&&tableProbeMode(draft.definition,trial)!=='service';
          worker.onmessage=({data:message})=>{
            if(opening!==worker)return;
            if(message.kind!=='visible-page'||message.index!==0||message.revision!==revision||
              signal.aborted||pendingPreview!==request||!usable()||!current()||!showingPreview||preview||
              draft.revision!==revision||draft.fingerprint!==fingerprint)return stopOpening();
            if(hold)canResume=true;
            else stopOpening();
            // A tentative page never owns a previewId, page total, proof or export.
            window.clearTimeout(progressTimer);
            mountPreview({revision,fingerprint,renderPath:'browser-first-page',pageCount:1,pageIndex:0,
              pages:[{...message.page,sectionDefinitionId:draft.definition.sections[0].id}],engineVersion:__FLOWDOC_WORKER_CORE_VERSION__,engineMs:0,
              renderMs:performance.now()-started,layoutHash:''},0);
            previewStatus.textContent='หน้า 1 พร้อมใช้งาน · กำลังจัดหน้าที่เหลือ…';
            if(personalPreview&&previewRowsEnabled&&!hold)startPageRanges(trial,fonts,fingerprint,()=>current()&&usable());
            afterPaint('flowdoc:visible-preview',started,{revision,rows:message.rows});
          };
          worker.postMessage({kind:'visible-only',clip:first,revision,fingerprint,fonts,trial,hold});
        }catch{stopOpening();}
      }
      response=await postFull();
      if(!canResume)stopOpening();
      if(!usable()||pendingPreview!==request||handleWorkspacePreviewAccess(response)||stale())return;
      data=await response.json() as typeof data;
    }
    if(patch&&response.status===409&&data.error==='trial_base_unavailable'){
      if(!usable()||pendingPreview!==request)return;
      trialBase=undefined;
      if(!current())return;
      response=await postFull();
      if(!usable()||pendingPreview!==request)return;
      if(handleWorkspacePreviewAccess(response))return;
      data=await response.json() as typeof data;
    }
    if(!usable()||pendingPreview!==request||stale())return;
    if(response.status===409){
      if(workerActive||probing)disableWorker();
      previewStatus.textContent=readerPreview?'ร่างเปลี่ยนแล้ว กรุณากลับรายละเอียดโครงเอกสารแล้วเปิด Preview อีกครั้ง':
        'ฉบับนี้มี revision ใหม่กว่าในระบบ กรุณาโหลดฉบับล่าสุด';
      return;
    }
    if(!response.ok){
      if(current()&&!trial?.focus)setWaitingPaperField();
      const layoutIssue=data.issues?.find(issue=>issue.code==='LAYOUT_FAILED');
      const legacyLayoutFailure=Boolean(layoutIssue&&workerActive&&legacyWorker()&&response.status===422);
      const knownBandOverflow=legacyLayoutFailure&&trial===overflowTrial;
      if(!legacyLayoutFailure&&(workerActive||probing))disableWorker();
      const detail=data.issues?.slice(0,4).map(issue=>{
        const message=issue.message??'';
        const label=message.startsWith('Duplicate Lookup name:')?'ชื่อซ้ำในชุดอ้างอิง':
          message==='Lookup name not found'?'ไม่พบชื่อในชุดอ้างอิง':message==='Lookup name is empty'?'ชื่อในชุดอ้างอิงว่าง':issue.code;
        return (issue.path??'ข้อมูล')+' · '+label;
      }).join(' / ');
      if(pendingPreview===request&&current()){
        previewStatus.textContent=response.status===410?shareUnavailable:
          response.status===429?'Engine กำลังจัดหน้าอีกชุด ลองใหม่เมื่อพร้อม':
          data.error==='invalid_image'?'เปิดภาพไม่ได้ กรุณาเลือกไฟล์ PNG หรือ JPEG ที่ถูกต้อง':
          data.error==='resume_preview_disabled'?'แล็บนี้ยังไม่ได้เปิดการจัดหน้าต่อจากจุดพัก':
          data.error==='font_not_ready'?'ยังโหลดฟอนต์สำหรับจัดหน้าไม่ได้ · กลับไปแก้โครงแล้วตรวจฟอนต์ในสไตล์ หากยังพบปัญหาให้ผู้ดูแลตรวจไฟล์ฟอนต์':
          readerPreview&&response.status>=500?'ระบบจัดหน้า Preview ยังไม่พร้อม กรุณาลองจัดหน้าใหม่':
          knownBandOverflow?previewOverflowMessage:
          layoutIssue?.reason==='group-label-does-not-fit'?'ป้ายหัวกลุ่มข้อมูลวางในพื้นที่ที่กำหนดไม่พอ · ตรวจขนาดป้ายและพื้นที่ของกลุ่ม':
          layoutIssue?.reason==='omitted-destination'?'จัดหน้าตัวอย่างไม่ได้เพราะจุดอ้างอิงที่ผูกไว้ไม่อยู่ในผลจัดหน้า · ตรวจตำแหน่งอ้างอิงในโครง':
          layoutIssue?.path?.startsWith('header.nodes.')?'จัดหัวกระดาษไม่พอดี · ตรวจความสูงในขนาดและระยะ หรือลดข้อความหัวกระดาษ':
          layoutIssue?.path?.startsWith('footer.nodes.')?'จัดท้ายกระดาษไม่พอดี · ตรวจความสูงในขนาดและระยะ หรือลดข้อความท้ายกระดาษ':
          layoutIssue?'จัดหน้าตัวอย่างจากโครงและข้อมูลชุดนี้ไม่ได้ · ตรวจขนาดข้อความ พื้นที่ และระยะเว้นในโครง':
          detail?'ตรวจค่าตัวแปร · '+detail:'จัดหน้าทดลองไม่สำเร็จ';
        layoutRecoveryButton.hidden=!layoutIssue||directPreview||compactPreviewOnly()||sharedPreview||!!draft.readOnly;
        if((readerPreview||embedded)&&(response.status===429||response.status>=500))refreshPreview.hidden=false;
      }
      return;
    }
    if(!response.ok||!data.pages?.length||data.revision!==revision||data.fingerprint!==fingerprint)throw Error('Preview unavailable');
    if(data.renderPath==='service-window'&&trial&&view){
      if(!current()||!showingPreview||signal.aborted)return;
      setWaitingPaperField();
      authoritativePreview=undefined;authoritativeTrial=undefined;trialBase=undefined;
      renderedTrial=trial;previewHasBlankMarkers=!!trial.blanks.length&&!data.blankMarkersOmitted;
      releaseSourceOpening();
      startServicePages(trial,data,pageRanges?.destination()??pageIndex,current);
      refreshPreviewTemplateCommand();
      return;
    }
    if(benchmark)await Promise.all([document.fonts.load('300 12px FlowDocLab'),document.fonts.load('400 12px FlowDocLab')]);
    await readyImages(data.pages[0],data.previewId,signal);
    const visibleTarget=()=>{
      const keepPage=(trial&&!hasCurrentPaperFocus(trial.focus))||Boolean(preview&&!trial?.focus);
      const visible=pageRanges?pageRanges.destination()??pageIndex:paperEdit?.pageIndex??pageIndex;
      const desired=keepPage?Math.min(visible,data.pageCount-1):undefined;
      return focusOnServicePage(data,trial)??desired;
    };
    const ready=new Set([data.pageIndex??0]);
    let selected:number|undefined;
    while(pendingPreview===request&&usable()&&draft.revision===revision&&showingPreview){
      selected=visibleTarget();
      if(selected===undefined||ready.has(selected))break;
      const page=(data.paged?undefined:data.pages[selected])??data.priorityPages?.find(([index])=>selected===index)?.[1];
      if(!page)break;
      await readyImages(page,data.previewId,signal);
      ready.add(selected);
    }
    if(pendingPreview!==request||!usable()||draft.revision!==revision||!showingPreview)return;
    if(stale())return;
    if(current()&&!trial?.focus)setWaitingPaperField();
    rememberPreviousEdit(trial);
    authoritativePreview=data;authoritativeTrial=trial;
    trialBase=!printAccurate&&trial&&data.trialPatchBase&&data.previewId?{previewId:data.previewId,trial,structure}:undefined;
    const displayedLayoutHash=renderedTrial===trial&&preview?.renderPath==='browser-wasm'?preview.layoutHash:undefined;
    if(displayedLayoutHash&&displayedLayoutHash!==data.layoutHash)disableWorker();
    else if(!displayedLayoutHash)mountPreview(data,selected);
    renderedTrial=trial;
    if(current()&&trial)probeWorker(data,trial,takeOpening);
    if(current())trialForm?.setFormulaResults(data.formulaResults??[]);
    if(formSelection)void locateFormField(formSelection.key,formSelection.label,false);
    refreshPreviewTemplateCommand();
    if(pendingTrialReturn&&current()&&preview===data)void restoreTrialPoint(data);
    issuePreviewId=trial&&current()?data.previewId:undefined;
    previewHasBlankMarkers=!!trial?.blanks.length&&!data.blankMarkersOmitted;
    if(pendingPreview!==request)return;
    if((readerPreview||embedded)&&current())refreshPreview.hidden=true;
    const blankHint=data.blankMarkersOmitted?' · เติมช่องว่างได้จากแบบฟอร์ม':'';
    if(probing)preparingPreviewEngine();
    else previewStatus.textContent=current()?(printAccurate?'หน้าที่จะออก PDF · ':'')+(working?'ตัวอย่างที่ยังไม่บันทึก · ':'ตัวอย่างฉบับร่าง · ')+data.pageCount+' หน้า'+blankHint:
      'แสดงผลจัดหน้าล่าสุดระหว่างพิมพ์ · กำลังจัดหน้าต่อ…';
    afterPaint('flowdoc:engine-preview',started,{revision,pageCount:data.pageCount,engineMs:data.engineMs,renderMs:data.renderMs,layoutHash:data.layoutHash,renderPath:data.renderPath});
  }catch(error){
    if(!request.signal.aborted&&pendingPreview===request&&!stale()){
      if(embedded&&error instanceof Error&&error.message===embedAccessExpired){
        endEmbeddedPreviewSession();return;
      }
      if(current()&&!trial?.focus)setWaitingPaperField();
      if(workerActive||probing)disableWorker();
      if(current()){
        previewStatus.textContent='จัดหน้าทดลองไม่สำเร็จ ลองจัดหน้าใหม่อีกครั้ง';
        if(readerPreview||embedded)refreshPreview.hidden=false;
      }
    }
  }finally{
    stopOpening();
    window.clearTimeout(progressTimer);
    if(pendingPreview===request){
      pendingPreview=undefined;refreshPreview.disabled=false;
      if(current()&&!servicePages&&preview?.renderPath==='browser-first-page')cancelPreview();
      showPreviewIssue();
    }
  }
}
let trialDefinition:Definition|undefined;
let pausedTrial:RetainedTrial|undefined;
let trialTemplateId:string|null;
let trialVersion='',issuePreviewId:string|undefined;
let printAccurate=false,previewHasBlankMarkers=false;
const printLayout=q<HTMLButtonElement>('preview-print-layout');
const editLayout=q<HTMLButtonElement>('preview-edit-layout');
function updatePreviewView(on:boolean){
  printLayout.setAttribute('aria-pressed',String(on));
  editLayout.setAttribute('aria-pressed',String(!on));
  q('trial-edit-hint').textContent=on?'แสดงหน้ากระดาษตามข้อมูลจริง แก้ข้อมูลได้ในฟอร์มด้านซ้าย':'พิมพ์บนกระดาษหรือในฟอร์ม ค่าจะตรงกันทั้งสองฝั่ง';
}
function setPrintLayout(on:boolean){
  if(printAccurate===on||compactPreviewOnly()&&on)return;
  clearPreviewIssue();issuePreviewId=undefined;
  printAccurate=on;
  pendingTrialReturn=undefined;
  previewTemplatePoint=undefined;
  refreshPreviewTemplateCommand();
  updatePreviewView(on);
  cancelPreview();
  if(showingPreview)trialForm?.refresh();
}
printLayout.onclick=async()=>{
  const currentForm=trialForm;
  if(printAccurate||!currentForm)return;
  printLayout.disabled=true;
  try{
    await currentForm.exportSnapshot();
    if(showingPreview&&currentForm===trialForm)setPrintLayout(true);
  }catch(error){
    if(showingPreview&&currentForm===trialForm)
      previewStatus.textContent=error instanceof Error?error.message:'ตรวจข้อมูลก่อนดูหน้าที่จะออก PDF';
  }finally{printLayout.disabled=false;}
};
editLayout.onclick=()=>setPrintLayout(false);

const trialExport=q<HTMLDetailsElement>('trial-export');
installPreviewShare(()=>!embedded&&!submissionId&&!sharedPreview&&showingPreview&&draft.canSharePreview&&!isDirty()
  ?{endpoint,revision:draft.revision,fingerprint:draft.fingerprint}:undefined);
installTrialExport(trialExport,q('trial-export-status'),()=>{
  if(rowOpening||sourceOpening||embedded||submissionId||!showingPreview||isDirty()||!trialForm||!draft.docKey||trialVersion!==templateId+'/'+draft.revision+'/'+draft.fingerprint)return;
  const exportingDraft=draft,exportingVersion=trialVersion;
  return {url:endpoint+'/export',docKey:draft.docKey,revision:draft.revision,fingerprint:draft.fingerprint,
    onUnauthorized:response=>showingPreview&&draft===exportingDraft&&trialVersion===exportingVersion&&
      !isDirty()&&!!editorAccount&&!!editorLogin&&!sharedPreview&&!paperOnly&&handleWorkspacePreviewAccess(response),
    headers:rendererHeaders,snapshot:trialForm.exportSnapshot};
});
let importedPdf: {key:string; url:string}|undefined;
let importedPdfRequest: AbortController|undefined;
function stopImportedPreview(){
  importedPdfRequest?.abort();
  importedPdfRequest=undefined;
}
async function openImportedPreview(){
  const key=endpoint+'/'+draft.revision+'/'+draft.fingerprint;
  const feedback=q('maersk-preview-feedback');
  const frame=q<HTMLIFrameElement>('maersk-preview-frame');
  const download=q<HTMLAnchorElement>('maersk-preview-download');
  const retry=q<HTMLButtonElement>('maersk-preview-retry');
  q('maersk-preview-source').textContent='หน้าต้นฉบับ '+draft.importSourcePages!.join(', ')+' · Revision '+draft.revision;
  if(importedPdf?.key===key){
    frame.hidden=false;download.hidden=false;return;
  }
  stopImportedPreview();
  if(importedPdf)URL.revokeObjectURL(importedPdf.url);
  importedPdf=undefined;frame.removeAttribute('src');frame.hidden=true;download.hidden=true;retry.hidden=true;
  const controller=new AbortController();
  importedPdfRequest=controller;
  feedback.textContent='กำลังออก PDF จากร่างที่บันทึกผ่าน FlowDocMake…';
  try{
    const response=await fetch(endpoint+'/maersk-preview',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({expectedRevision:draft.revision}),signal:AbortSignal.any([controller.signal,AbortSignal.timeout(90000)])});
    if(!response.ok || !response.headers.get('Content-Type')?.includes('application/pdf')){
      const result=await response.json();
      throw Error(result.issues?.[0]?.code??'PREVIEW_FAILED');
    }
    const pdf=await response.blob();
    if(controller.signal.aborted)return;
    const url=URL.createObjectURL(pdf);
    importedPdf={key,url};frame.src=url;download.href=url;frame.hidden=false;download.hidden=false;
    feedback.textContent='';
  }catch(error){
    if(controller.signal.aborted)return;
    const code=error instanceof Error?error.message:'';
    feedback.textContent='ออก PDF ไม่สำเร็จ'+(/^[A-Z_]+$/.test(code)?' · '+code:'');
    retry.hidden=false;
  }finally{if(importedPdfRequest===controller)importedPdfRequest=undefined;}
}
q('maersk-preview-retry').addEventListener('click',()=>void openImportedPreview());
const recordPicker=q<HTMLSelectElement>('import-record');
let recordIndex=0;
async function currentWorkbook(){
  if(!trialForm)throw Error('กรุณารอให้ข้อมูล Preview พร้อม');
  const snap=await trialForm.exportSnapshot({includeEmptyDates:true});
  const edited=snap.sections as import('./editor-trial').ImportedRecord[];
  const stored=draft.importSample;
  const rows=stored&&!q('import-record-label').hidden?
    stored.sections.map((row,i)=>i===recordIndex?edited[0]:row):edited;
  const images={...draft.importImages,...Object.fromEntries(snap.images.map(i=>[i.id,i.bytes]))};
  return {sample:{data:snap.data,sections:rows},images};
}
recordPicker.onchange=async()=>{
  const next=Number(recordPicker.value);recordPicker.disabled=true;
  try{
    const {sample,images}=await currentWorkbook();
    draft.importSample=sample;draft.importImages=images;refreshImportedImages();recordIndex=next;
    cancelPreview();trialDefinition=undefined;pageIndex=0;openPreview();
  }catch(e){recordPicker.value=String(recordIndex);workbookStatus.textContent=String(e);}
  finally{recordPicker.disabled=false;}
};
const workbookStatus=q('excel-status');
const clearExcelDialog=q<HTMLDialogElement>('preview-clear-dialog');
const excelClear=q<HTMLButtonElement>('excel-clear');
const excelMenus=Array.from(q('preview-excel').querySelectorAll<HTMLDetailsElement>('details'));
function closeExcelMenu(menu:HTMLDetailsElement,restoreFocus=false){
  menu.open=false;
  if(restoreFocus)menu.querySelector('summary')?.focus();
}
document.addEventListener('click',event=>{
  for(const menu of excelMenus)if(menu.open&&!menu.contains(event.target as Node))closeExcelMenu(menu);
});
for(const menu of excelMenus)menu.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&menu.open){event.preventDefault();closeExcelMenu(menu,true);}
});
window.addEventListener('pagehide',()=>{
  if(draft?.excelPreview&&draft.importSample){
    void fetch(endpoint+'/temporary-data',{method:'DELETE',keepalive:true}).catch(()=>{});
  }
});
q('excel-download').onclick=async()=>{
  closeExcelMenu(excelMenus[0],true);
  if(!draft.importSample&&!trialForm)return;
  try{
    const {exportData}=await import('./preview-workbook');
    const {sample,images}=await currentWorkbook();
    const blob=await exportData(draft.templateId,sample,images,draft.definition);
    const url=URL.createObjectURL(blob), link=document.createElement('a');
    link.href=url;link.download='FlowDoc-'+templateId+'.xlsx';link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
    workbookStatus.textContent='ดาวน์โหลด Excel แล้ว';
  }catch(e){workbookStatus.textContent=String(e);}
};
q('excel-upload').onclick=()=>{
  closeExcelMenu(excelMenus[0],true);
  q<HTMLInputElement>('excel-file').click();
};
q<HTMLInputElement>('excel-file').onchange=async event=>{
  const input=event.currentTarget as HTMLInputElement,file=input.files?.[0];input.value='';
  if(!file)return;
  try{
    const {importData}=await import('./preview-workbook');
    const {sample,images}=await importData(draft.templateId,file,draft.definition);
    if(sample.sections.some(r=>!draft.definition.sections.some(s=>s.sectionKey===r.sectionKey)))throw Error('ชุดข้อมูลอ้างถึง Section ที่ไม่มีในโครง');
    draft.importSample=sample;draft.importImages=images;refreshImportedImages();recordIndex=0;
    cancelPreview();trialDefinition=undefined;pageIndex=0;openPreview();
    workbookStatus.textContent='กำลังแสดงข้อมูลจาก '+file.name;
  }catch(e){workbookStatus.textContent=String(e);}
};
excelClear.onclick=()=>{
  closeExcelMenu(excelMenus[1],true);
  clearExcelDialog.returnValue='cancel';
  clearExcelDialog.showModal();
};
clearExcelDialog.addEventListener('close',async()=>{
  if(clearExcelDialog.returnValue!=='clear'||excelClear.disabled)return;
  excelClear.disabled=true;
  try{
    if(draft.excelPreview){
      const res=await fetch(endpoint+'/temporary-data',{method:'DELETE'});
      if(!res.ok)throw Error('temporary_data_clear_failed');
    }
    delete draft.importSample;delete draft.importImages;delete draft.importBackgrounds;refreshImportedImages();cancelPreview();trialDefinition=undefined;recordIndex=0;pageIndex=0;openPreview();
    workbookStatus.textContent='ล้างข้อมูลชั่วคราวแล้ว';
  }catch{workbookStatus.textContent='ล้างข้อมูลไม่สำเร็จ ลองอีกครั้ง';}
  finally{excelClear.disabled=false;}
});
function openPreview(){
  if(readLost)return;
  if(!embedded&&!submissionId&&draft.importSourcePages&&!draft.excelPreview&&!workingPreview()){void openImportedPreview();return;}
  const compact=compactPreviewOnly();
  const custom=compact||!benchmark||workingPreview();
  trialExport.hidden=Boolean(embedded||submissionId)||compact||!custom||workingPreview();
  q('trial-view').hidden=!custom||sharedPreview||!!draft.readOnly&&!rowOpening;
  q('open-preview-share').hidden=Boolean(embedded||submissionId)||workingPreview()||sharedPreview||!draft.canSharePreview||draft.revision<1;
  q('trial-input').hidden=compact||!custom;
  q('legacy-preview-description').hidden=custom;
  q('trial-edit-hint').hidden=!custom;
  const blankSheet=q('trial-empty-sheet');blankSheet.hidden=!custom;
  const page=draft.definition.pageLayouts?.[draft.definition.sections[0]?.pageLayoutId??draft.definition.book.defaultPageLayoutId]?.page;
  const [short,long]=paperSizes[page?.size??'A4']??paperSizes.A4;
  blankSheet.querySelector<HTMLElement>('.preview-page-sheet')!.style.aspectRatio=page?.orientation==='landscape'?long+'/'+short:short+'/'+long;
  blankSheet.style.setProperty('--page-width-pt',String(page?.orientation==='landscape'?long:short));
  refreshPreview.hidden=custom;
  if(!custom){if(!preview)void loadPreview();return;}
  let version=templateId+'/'+draft.revision+'/'+draft.fingerprint;
  let opening=rowOpening;
  const reuseCurrentTrial=trialVersion===version&&trialDefinition===draft.definition;
  const recoveryTrial=layoutRecoveryTrial?.template===templateId&&layoutRecoveryTrial.inputs===previewInputShape(draft.definition)
    ?layoutRecoveryTrial:undefined;
  if(!reuseCurrentTrial)layoutRecoveryTrial=undefined;
  const sample=recoveryTrial?.sample??draft.importSample;
  q('preview-excel').hidden=Boolean(embedded||submissionId)||(!draft.excelPreview&&(!company||sharedPreview||draft.readOnly===true||draft.revision<1));
  q<HTMLButtonElement>('excel-download').disabled=false;
  const records=sample?.sections??[];
  const hasRecords=draft.definition.sections.length===1 && records.length>0 &&
    records.every(row=>row.sectionKey===draft.definition.sections[0].sectionKey);
  q('import-record-label').hidden=!hasRecords;
  if(hasRecords){
    recordPicker.replaceChildren(...records.map((_,i)=>new Option('ใบที่ '+(i+1)+' จาก '+records.length,String(i))));
    if(recordIndex>=records.length)recordIndex=0;
    recordPicker.value=String(recordIndex);
  }
  if(reuseCurrentTrial){if((!preview||!issuePreviewId)&&!pendingPreview)trialForm?.refresh();return;}
  disposePreviewWorker();clearEditingPages();renderedTrial=undefined;trialStructureHasFormulas=requiresServiceFields(draft.definition);
  const retained=!recoveryTrial&&trialTemplateId===templateId
    ?pausedTrial??(trialDefinition?trialForm?.captureDraft():undefined):undefined;
  pausedTrial=undefined;
  trialVersion=version;trialDefinition=draft.definition;trialTemplateId=templateId;trialBase=undefined;
  formSelection=undefined;q('trial-location').textContent='';
  printAccurate=false;updatePreviewView(false);
  trialForm?.dispose();closePaperEdit();
  previewStatus.textContent='กำลังจัดหน้า…';
  const starter=new Map<string,string>();
  for(const id of activeFormats.values()){
    const format=draft.definition.areaFormats?.[id];
    if(format)starter.set(format.ownerAreaId,format.key);
  }
  trialForm=mountTrial(q<HTMLFormElement>('trial-form'),q<HTMLInputElement>('trial-search'),draft.definition,starter,(structural,key,waitingOnForm)=>{
    pageRanges?.stop();
    clearPreviewIssue();issuePreviewId=undefined;
    stopScheduledServicePreview();
    if(structural){
      pendingTrialReturn=undefined;
      previewTemplatePoint=undefined;
      trialSelectionVersion++;
      closeTemplateLocations();
      refreshPreviewTemplateCommand();
      setWaitingPaperField();
      formSelection=undefined;q('trial-location').textContent='';
      previewPaper.querySelectorAll('.form-field-mark').forEach(mark=>mark.remove());
      disposePreviewWorker();clearEditingPages();
      paperInteractionBlocked=true;closePaperEdit();
    }else if(waitingOnForm){
      setWaitingPaperField(key);
      return;
    }
    previewStatus.textContent='กำลังอัปเดต…';
  },async(trial,current,usable,structure,fields,pendingTail)=>{
    if(sourceOpening&&sourceOpening!=='service'&&!preview&&current()&&usable())drawOpeningRows(sourceOpening,trial,current,usable);
    // Keep one form, including edits made on the tentative page. Its first
    // render waits here until the full read confirms the same source.
    if(opening){
      if(rowOpening===opening&&current()&&usable())drawOpeningRows(opening,trial,current,usable);
      if(!await opening.ready||!usable())return;
      opening=undefined;
      version=trialVersion;
      if(!current())return;
    }
    if(trialVersion!==version||!showingPreview||(isDirty()&&!workingPreview()))return;
    if(!current()&&waitingPaperField!==undefined)return;
    if(printAccurate){
      const snapshot=await trialForm!.exportSnapshot();
      if(!current()||!usable()||!printAccurate||!showingPreview)return;
      await loadPreview({...snapshot,blanks:[],pageIndex},current,usable,structure,fields);
    }else{
      const returning=pendingTrialReturn;
      const target=returning?.template===templateId?returning?.point:undefined;
      const snapshot={...trial,pageIndex,focus:target??trial.focus};
      if(workerActive&&!target&&eligibleWorkerTrial(snapshot)){
        queueWorkerPreview(snapshot,current,usable,pendingTail);
        const verify=async()=>{if(current()&&showingPreview)await loadPreview(snapshot,current,usable,structure,fields);};
        if(trial.focus||legacyWorker())scheduleSettledServicePreview(verify);
        else void scheduleServicePreview(verify);
      }else{
        if(workerActive)disableWorker();
        if(servicePreviewRunning)await scheduleServicePreview(()=>loadPreview(snapshot,current,usable,structure,fields));
        else await loadPreview(snapshot,current,usable,structure,fields);
      }
    }
  },(key,label)=>{void locateFormField(key,label);},sample?{data:sample.data,sections:hasRecords?[records[recordIndex]]:records,images:recoveryTrial?.images??draft.importImages}:
    draft.templateImageKeys?{data:draft.templateImageKeys,images:draft.importImages}:undefined,
  ()=>workerActive?24:80,(message,fill)=>{
    setWaitingPaperField();
    if(message){
      cancelPreview();
      previewStatus.textContent=message;
      const prompt=document.createElement('div');
      prompt.className='package-preview-prompt';
      const heading=document.createElement('strong');
      heading.textContent='กรอกข้อมูลสินค้าเพื่อดูยอดรวม';
      const detail=document.createElement('p');
      detail.textContent=message;
      prompt.append(heading,detail);
      if(fill){
        const trySample=document.createElement('button');
        trySample.type='button';trySample.className='primary';
        trySample.textContent='เติมตัวอย่างเพื่อดูหน้าเอกสาร';
        trySample.onclick=fill;
        prompt.append(trySample);
      }
      previewPaper.replaceChildren(prompt);
      refreshButtons();
    }
  },retained,!!(draft.importSourcePages||draft.importedTables?.length));
}
let previewIssueRequest:AbortController|undefined;
function clearPreviewIssue(){
  previewIssueRequest?.abort();
  previewIssueRequest=undefined;
  q('preview-issue-slot').replaceChildren();
}
function issueContext():IssueContext|undefined{
  if(embedded||workspaceRenderer||sharedPreview||draft.readOnly||!templateId||!draft.docKey||isDirty())return;
  return {url:endpoint+'/issue',templateId,name:draft.name,docKey:draft.docKey,revision:draft.revision,fingerprint:draft.fingerprint,
    currentRun:()=>!pendingPreview&&trialForm&&trialVersion===templateId+'/'+draft.revision+'/'+draft.fingerprint
      &&!previewHasBlankMarkers&&preview?.previewId===issuePreviewId?issuePreviewId:undefined,
    needsPrintLayout:()=>!!issuePreviewId&&previewHasBlankMarkers,
    openPrintLayout:()=>{changeMode('preview');setPrintLayout(true);},
    snapshot:()=>trialForm!.exportSnapshot(),openPreview:()=>changeMode('preview'),
    refreshSource:()=>{void load().then(()=>changeMode('preview'));}};
}
function showPreviewIssue(){
  if(!showingPreview||!printAccurate||previewIssueRequest||compactPreviewOnly())return;
  const context=issueContext();
  if(!context?.currentRun())return;
  previewIssueRequest=new AbortController();
  q('preview-issue-slot').append(issuePanel(context,previewIssueRequest.signal,'preview'));
}
function changeMode(mode:'define'|'preview',startingRows=false) {
  if(editorSession||openingRows||openingFailed)return;
  if(mode==='define'&&sourceOpening)leaveSourcePreview();
  if(mode==='define'&&rowOpening)endOpeningRows(false);
  if(paged&&!startingRows&&!(mode==='define'&&showingPreview)){
    if(mode==='preview'&&!isLoading&&!previewTab.disabled&&finishPaperLiteral(true)&&!isDirty())
      void load(true).then(()=>{if(!paged&&!showingPreview&&!readLost&&!previewTab.disabled)changeMode('preview');});
    return;
  }
  clearPaperHover();
  pointerStart=undefined;
  stopPaperMove();
  const toPreview=mode==='preview';
  if(readLost||(!toPreview&&(directPreview||compactPreviewOnly()))||(embedded&&toPreview&&(!embedded.canPreview||previewTab.disabled)))return;
  if(toPreview&&literalEdit&&(!finishPaperLiteral(true)||previewTab.disabled))return;
  if(toPreview){
    cellAdd?.cancel();
    frameResize?.close();
    if(frameParentLayer){clearColumnEdges?.();clearColumnEdges=undefined;}
  }
  closePaperContext();closeInlineEditor();
  if(!toPreview){
    pendingTrialReturn=undefined;
    previewTemplatePoint=undefined;
    closeTemplateLocations();
    templateStatus.textContent='';
    trialSelectionVersion++;
  }else previewTab.textContent='Preview';
  if(toPreview&&!showingPreview)previewBuildOrigin={ref:selection?.ref,top:paperViewport.scrollTop,left:paperViewport.scrollLeft};
  if(!toPreview)layoutRecoveryButton.hidden=true;
  const imported=!embedded&&!submissionId&&!!draft.importSourcePages&&!draft.excelPreview&&!workingPreview();
  const switching=unifiedPaper&&!imported&&toPreview!==showingPreview;
  if(switching){
    if(toPreview)pendingPaperAnchor=paperAnchor(paperViewport,buildSheets());
    else pendingPaperAnchor=paperAnchor(previewPaper,previewSheets())??pendingPaperAnchor;
  }
  showingPreview=toPreview;previewPanel.hidden=!toPreview||imported;editor.hidden=mode!=='define';
  refreshPaperContextToggle();
  q('maersk-import-preview').hidden=!toPreview||!imported;
  defineTab.setAttribute('aria-pressed',String(mode==='define'));previewTab.setAttribute('aria-pressed',String(toPreview));
  updateDraftHeader();
  if(toPreview){
    openPreview();
    if(pendingTrialReturn&&preview&&issuePreviewId&&preview.revision===draft.revision&&!isDirty())void restoreTrialPoint(preview);
    if(!imported){positionPaperEditor();pumpPages();showPreviewIssue();}
    refreshPreviewTemplateCommand();
  }
  else {clearPreviewIssue();if(imported)stopImportedPreview();}
  if(!toPreview){
    updateMeasuredDraft(draft);measuredPaper.showStructure();closePaperEdit();
    if(frameParentLayer&&selection)updatePaperTools(selection);
  }
  if(switching&&pendingPaperAnchor){
    const target=toPreview?previewPaper:paperViewport;
    const sheets=toPreview?previewSheets():buildSheets();
    if(restorePaperAnchor(target,sheets,pendingPaperAnchor))pendingPaperAnchor=undefined;
  }
  if(!toPreview){
    clearDeferredProbe();
    if(paged)schedulePreviewFiles(paged);
  }
  if(!toPreview&&(pendingPreview||previewWorker)){
    cancelPreview();refreshPreview.disabled=false;
    if(!benchmark)previewStatus.textContent='กำลังรอเปิดกระดาษทดลอง';
  }
}
let resumeWideBuild=false;
let widePreviewLayout:boolean|undefined;

function openCompactWorkspace(){
  editor.hidden=editor.inert=true;
  q('new-document').hidden=true;
  const notice=q('compact-build-notice');
  if(draft&&templateId&&draft.revision>0&&!isDirty()&&!pendingSave&&!literalEdit&&!previewTab.disabled){
    notice.hidden=true;
    widePreviewLayout??=printAccurate;
    setPrintLayout(false);
    changeMode('preview');
    return;
  }
  if(!draft&&templateId){
    showOpeningWorkspace();
    return;
  }
  if(showingPreview){
    showingPreview=false;
    resumeWideBuild=!directPreview;
    cancelPreview();
    stopImportedPreview();
  }
  previewPanel.hidden=true;
  q('maersk-import-preview').hidden=true;
  const dirty=Boolean(draft&&(isDirty()||pendingSave||literalEdit));
  q('compact-build-message').textContent=dirty
    ?'การแก้ไขยังอยู่ในแท็บนี้ ขยายหน้าต่างบนคอมเพื่อทำต่อ'
    :templateId?'ฉบับนี้ยังเปิด Preview ไม่ได้':'เปิดร่างที่บันทึกแล้วจากคลังเพื่อดู Preview';
  q<HTMLAnchorElement>('compact-build-library').href=editorLibraryLink.href;
  const saved=q<HTMLAnchorElement>('compact-saved-preview');
  saved.hidden=!dirty||!templateId||!draft?.revision||personalPreviewUnavailable;
  if(!saved.hidden){
    const url=new URL(location.href);
    url.searchParams.set('view','preview');
    saved.href=url.href;
  }
  notice.hidden=false;
  updateDraftHeader();
}

compactPreviewMedia.addEventListener('change',()=>{
  if(sharedPreview||paperOnly||openingFailed||openingRows)return;
  const compact=compactPreviewOnly();
  if(compact){
    resumeWideBuild=!!draft&&!directPreview&&!showingPreview;
    if(literalEdit)finishPaperLiteral(true);
    cellAdd?.cancel();
    frameResize?.close();
    closePaperContext();
    closeInlineEditor();
    for(const id of ['structure-dialog','visual-definition-dialog','draft-key-dialog','editor-session-dialog',
                     'preview-clear-dialog','preview-share-dialog']){
      const dialog=q<HTMLDialogElement>(id);
      if(dialog.open)dialog.close();
    }
  }
  document.body.toggleAttribute('data-compact-preview',compact);
  if(showingPreview)cancelPreview();
  if(compact){openCompactWorkspace();return;}
  if(!directPreview)document.title='โครงเอกสาร · FlowDoc';
  q('compact-build-notice').hidden=true;
  if(!draft){
    if(newMode&&!templateId)q('new-document').hidden=false;
    else showOpeningWorkspace();
    return;
  }
  editor.inert=directPreview;
  if(widePreviewLayout!==undefined){
    setPrintLayout(widePreviewLayout);
    widePreviewLayout=undefined;
  }
  if(resumeWideBuild&&!directPreview){
    changeMode('define');
  }else if(showingPreview)changeMode('preview');
  else{
    editor.hidden=directPreview;
    updateDraftHeader();
  }
  resumeWideBuild=false;
});

form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(compactPreviewOnly())return;
  const item=selection,label=input.value.trim();
  if(!item||item.type!=='section'||!label||!templateId||isSaving||hasConflict||isDirty()||pendingSave||draft.readOnly)return;
  if(label===item.sectionRef.current.label){status.textContent='ชื่อส่วนยังเหมือนเดิม';return;}
  const definition={...draft.definition,sections:draft.definition.sections.map(section=>
    section.id===item.id?{...section,label}:section)};
  stageDefinition(definition,item.ref,'rename-section');
  await saveStructure();
});
// The library revalidates embedded papers. A paper opened directly has no parent to do it.
if(paperOnly&&company&&templateId&&window.top===window&&document.querySelector('meta[name="flowdoc-company-paper-access"]')){
  const libraryUrl=new URL('/library.html',location.origin);
  libraryUrl.search=new URLSearchParams({phase1:'1',company}).toString();
  libraryUrl.hash=templateId;
  let checking=false;
  async function recheckPaper(){
    if(checking||document.visibilityState!=='visible')return;
    checking=true;
    try{
      const response=await fetch(endpoint+'/access',{signal:AbortSignal.timeout(8000)});
      if(response.status===401){location.replace('/');return;}
      if(response.ok){
        const rights=await response.json();
        if(paperVersion?rights.canViewVersions:rights.canRead)return;
      }else if(response.status!==403&&response.status!==404)return;
      location.replace(libraryUrl.href);
    }catch{/* Retry on the next check if the lab is offline. */}
    finally{checking=false;}
  }
  window.addEventListener('focus',recheckPaper);
  document.addEventListener('visibilitychange',recheckPaper);
  window.setInterval(recheckPaper,5000);
}
q('retry-draft').onclick=()=>{q('retry-draft').hidden=true;showOpeningWorkspace();void load();};
q('reload').addEventListener('click',()=>void load());
watchPreviewIntent(workbar,previewTab,()=>{
  if(sharedFont)return;
  const session=paged;
  if(!session||document.hidden||showingPreview||isLoading||hasConflict||editorSession||
    readLost||accessLost||previewInputsPending||invalidInspector||literalEdit)return;
  // A mouse can reach the still disabled button while the PUT is pending.
  // Only a successful acknowledgement may bind that worker to a revision.
  if(isSaving?!pendingSave:previewTab.disabled||pendingSave||isDirty())return;
  previewPreload.onIntent(()=>canOpenPreviewRows(session)?newOpeningWorker():undefined,
    isSaving?undefined:session.page.draft);
});
// Only check a complete editable draft on an explicit action. Never inspect row placeholders.
async function checkPaperFonts(next:()=>void,saving=false){
  if(!draft||!paperAuthoring||showingPreview||draft.readOnly||paged||pendingSave||compactPreviewOnly()||
    !Object.values(draft.definition.styles).some(style=>(style as FamilyStyle).font)){
    next();return;
  }
  if(!finishPaperLiteral(true)||liveLine?.view.composing)return;
  const source=draft.definition;
  const current=()=>draft.definition===source&&canUsePaperCommands()&&!readLost&&!isLoading&&!pendingSave&&
    !compactPreviewOnly()&&!editorSession&&!paged&&!(saving?saveDraft:previewTab).disabled;
  // A catalog outage must never prevent saving a work in progress.
  if(saving&&!fontCatalog){next();return;}
  const fonts=await listFonts();
  if(!current()||document.querySelector('dialog[open]'))return;
  const problem=fonts.length?checkFonts(source.styles,outlines.values(),fonts,source===savedDefinition?draft.fontReadiness:undefined):undefined;
  const unavailable=source===savedDefinition&&draft.fontReadiness?.status==='incomplete';
  if(!problem&&(saving||fonts.length&&!unavailable)){next();return;}
  const first=problem?.first;
  const item=first&&outlines.get(refKey(first.at));
  const snippet=item&&(first?.index===undefined?item.label:item.children[first.index]?.label);
  const visit=()=>{
    if(!item||!current())return;
    closePaperParagraph();
    select(item,true);
    if(!focusPaperParagraph(item)||!liveLine)return;
    const view=liveLine.view,index=first?.index;
    const from=index===undefined?1:paragraphPartPosition(item,index,0);
    const to=index===undefined?view.state.doc.content.size-1:paragraphPartPosition(item,index+1,0);
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc,from,to)).scrollIntoView());
  };
  fontNotice({
    fonts,problem,unavailable,location:item?.parent&&outlinePath(item.parent),
    sample:snippet&&snippet.slice(0,80)+(snippet.length>80?'…':''),
    visit:item?visit:undefined,
    retry:()=>{if(current()){fontCatalog=undefined;void checkPaperFonts(next,saving);}},
    save:saving?()=>{if(current())void saveStructure();}:undefined,
    proceed:!saving&&(!problem||problem.uncertain)?()=>{if(current())next();}:undefined,
    repair:(font,face)=>{
      if(!problem||!current())return;
      closePaperParagraph();
      const at=item?.ref??selection?.ref??roots[0]?.ref;
      if(!at)return;
      if(problem.styleId){
        const styles=fixStyle(source.styles,problem.styleId,font,face);
        stageDefinition(applyPart(source,at,'styles',styles),at,'shared-style');
      }else if(first?.index!==undefined&&item?.node?.children){
        stage({kind:'paragraph-parts',at,parts:fixRun(item.node.children,first.index,face)});
      }else return;
      status.textContent='เปลี่ยนเป็น '+font.familyName+' '+faceLabel(face)+' แล้ว · '+(workingPreview()?'กด Preview เพื่อตรวจอีกครั้ง':'กดบันทึกร่างแล้วเปิด Preview อีกครั้ง');
    }
  });
}
previewTab.addEventListener('click',()=>void checkPaperFonts(()=>changeMode('preview')));
defineTab.addEventListener('click',()=>changeMode('define'));
previous.addEventListener('click',()=>void goPage(pageIndex-1));
next.addEventListener('click',()=>void goPage(pageIndex+1));
jump.addEventListener('change',()=>{if(jump.checkValidity()&&jump.value)void goPage(Number(jump.value)-1);});
refreshPreview.addEventListener('click',()=>{
  if((readPreviewRequested||embedded)&&trialForm)trialForm.refresh();
  else void loadPreview();
});
function historyReplaceDraft(id:string){
  const params=new URLSearchParams({id});
  if(company)params.set('company',company);
  if(fromTemplate)params.set('from',fromTemplate);
  if(fromTab)params.set('fromTab',fromTab);
  window.history.replaceState(null,'','/phase1-editor.html?'+params);
  setEditorDetailsLink(fromTemplate??id);
}
if(sharedPreview){
  q('editor-brand').removeAttribute('href');
  editorBadge.textContent='Preview ที่แชร์';editorBadge.hidden=false;
  q('editor-library-link').hidden=true;
  document.title='Preview ที่แชร์ · FlowDoc';
  void load();
}else if(newMode&&!templateId){
  delete document.body.dataset.editorOpening;
  q('title').textContent='สร้างโครงเอกสาร';q('new-document').hidden=compactPreviewOnly();
  if(compactPreviewOnly())openCompactWorkspace();
  q('new-document-scope').textContent=workspaceName+' · ยังไม่ได้บันทึกร่าง';
  const newForm=q<HTMLFormElement>('new-document-form');
  const keyInput=newForm.elements.namedItem('key') as HTMLInputElement;
  if(!keyInput.value)keyInput.value='doc-'+crypto.randomUUID().replaceAll('-','');
  const paperOptions=q<HTMLDetailsElement>('new-paper-options');
  newForm.addEventListener('invalid',event=>{
    if(event.target instanceof Element&&paperOptions.contains(event.target))paperOptions.open=true;
  },true);
  function updateNewSheet(){
    const values=new FormData(newForm),size=String(values.get('size')),landscape=values.get('orientation')==='landscape';
    const [short,long]=paperSizes[size]??paperSizes.A4,[width,height]=landscape?[long,short]:[short,long];
    const sheet=q('new-sheet');sheet.style.aspectRatio=width+' / '+height;
    const inner=sheet.firstElementChild as HTMLElement;
    for(const side of paddingSides)inner.style[side]=Math.max(0,Math.min(180,Number(values.get(side))||0))/(side==='left'||side==='right'?width:height)*100+'%';
    q('new-sheet-label').textContent=size+' · '+(landscape?'แนวนอน':'แนวตั้ง');
  }
  newForm.addEventListener('input',updateNewSheet);updateNewSheet();
  newForm.addEventListener('submit',async event=>{
    event.preventDefault();
    const submit=newForm.querySelector<HTMLButtonElement>('button[type=submit],button:not([type])')!;
    if(submit.disabled||compactPreviewOnly())return;
    submit.disabled=true;
    try{
      const values=Object.fromEntries(new FormData(newForm)) as Record<string,string>;
      const fonts=await listFonts();
      const sarabun=fonts.filter(f=>f.familyName==='Sarabun'&&f.faces.some(face=>face.weight===400&&face.style==='normal'))
        .sort((a,b)=>b.version-a.version)[0];
      if(!sarabun){
        fontCatalog=undefined;
        throw Error('โหลด Sarabun ตัวปกติจากคลังไม่ได้ กรุณาลองเริ่มวางโครงอีกครั้ง');
      }
      if(compactPreviewOnly())return;
      const data=newDefinition(values,sarabun.releaseId);
      q('new-document').hidden=true;showDraft(data);
    }catch(error){q('new-document-error').textContent=error instanceof Error?error.message:'ตั้งกระดาษไม่สำเร็จ';}
    finally{submit.disabled=false;}
  });
}else void load();

