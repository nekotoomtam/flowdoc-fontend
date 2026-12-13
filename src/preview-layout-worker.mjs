import {markBlankDates,markBlankRuns,previewInput,trialBindings} from '../scripts/trial-preview-bindings.mjs';
import {previewCommandBindingIdentity,projectTrialPage,trialFocusPage} from '../scripts/trial-preview-projection.mjs';
import {createPreviewQueue} from './preview-worker-queue.mjs';
import {trialValueChanges} from '../scripts/trial-value-delta.mjs';
import {browserFont} from '../scripts/preview-worker-fonts.mjs';

const encoder=new TextEncoder();
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
  byte=>byte.toString(16).padStart(2,'0')).join('');
const hash=text=>digest(encoder.encode(text));
async function fetchAsset(path){
  const response=await fetch(path);
  if(!response.ok)throw Error('Browser Engine asset unavailable');
  return response;
}
let assets,fontBindings;
function loadAssets(){
  return assets??=(async()=>{
    const root=new URL('/worker-engine/',self.location.origin);
    const coreUrl=new URL('core.mjs',root).href,wasmUrl=new URL('flowdoc_text_engine.js',root).href;
    const [core,wasm,outlines]=await Promise.all([
      import(/* @vite-ignore */ coreUrl),import(/* @vite-ignore */ wasmUrl),
      fetchAsset(new URL('outlines.json',root)).then(r=>r.json()),
    ]);
    await wasm.default({module_or_path:new URL('flowdoc_text_engine_bg.wasm',root)});
    const fonts=await Promise.all(fontBindings.map(async face=>{
      const binding=browserFont(face);
      if(!binding||!outlines[binding.key])throw Error('Font outside the browser bundle');
      const {id,path,sha256,key,selection}=binding;
      const bytes=await fetchAsset(path).then(r=>r.arrayBuffer());
      if(await digest(bytes)!==sha256)throw Error('Browser font digest mismatch');
      return {id,sha256,selection,bytes:new Uint8Array(bytes),outline:outlines[key]};
    }));
    return {core,fonts,runtime:textRuntime({core,wasm,fonts})};
  })();
}
function textRuntime({core,wasm,fonts}){
  const runtime=new Map(fonts.map(font=>[font.id,new wasm.FontTextRuntime(font.bytes)]));
  // Keep immutable native results across keystrokes within this worker.
  const shapes=new Map();
  let cachedBytes=0;
  function shapeRun(native,fontId,text){
    const key=fontId+'\0'+text;
    let result=shapes.get(key);
    if(result!==undefined){
      shapes.delete(key);shapes.set(key,result);
      return JSON.parse(result);
    }
    result=native.shape(text);
    const bytes=2*(key.length+result.length),limit=4*1024*1024;
    if(bytes<=limit){
      while(shapes.size&&(shapes.size>=1024||cachedBytes+bytes>limit)){
        const oldest=shapes.keys().next().value;
        cachedBytes-=2*(oldest.length+shapes.get(oldest).length);
        shapes.delete(oldest);
      }
      shapes.set(key,result);cachedBytes+=bytes;
    }
    return JSON.parse(result);
  }
  return {
    fontId:style=>core.selectFont(style,fonts).id,
    async breaks(text){
      return Array.from(runtime.get(fonts[0].id).breaks(text));
    },
    async shape(text,fontId,size){
      const spans=/[^\x00-\x7F]/.test(text)?core.scriptSpans(text):[{text,start:0}];
      const native=runtime.get(fontId);
      const shapes=spans.map(({text})=>{
        const raw=shapeRun(native,fontId,text);
        if(raw.glyphs.some(glyph=>glyph.glyphId===0))throw Error('FONT_GLYPH_MISSING');
        return core.decodeShape(raw,text,size);
      });
      if(shapes.length===1)return shapes[0];
      const combined={glyphs:[],ascentPt:0,descentPt:0,inkLeftPt:0,inkRightPt:0,glyphInkBoundsPt:[]};
      let cursor=0;
      for(const [index,shape] of shapes.entries()){
        const start=spans[index].start;
        combined.ascentPt=Math.max(combined.ascentPt,shape.ascentPt);
        combined.descentPt=Math.max(combined.descentPt,shape.descentPt);
        combined.inkLeftPt=Math.min(combined.inkLeftPt,cursor+shape.inkLeftPt);
        combined.inkRightPt=Math.max(combined.inkRightPt,cursor+shape.inkRightPt);
        for(const glyph of shape.glyphs)combined.glyphs.push({...glyph,
          clusterStartOffset:glyph.clusterStartOffset+start,clusterEndOffset:glyph.clusterEndOffset+start});
        combined.glyphInkBoundsPt.push(...shape.glyphInkBoundsPt);
        cursor+=shape.glyphs.reduce((total,glyph)=>total+glyph.advancePt,0);
      }
      return combined;
    },
  };
}
const take=result=>{
  if(!result.ok)throw Error(result.issues.map(issue=>issue.code+' '+issue.path).slice(0,4).join(' / '));
  return result.value;
};
let draft,lastComplete,layoutCache;
const runs=new Map();
const knownPages=new Map();
function remember(index){
  knownPages.delete(index);
  knownPages.set(index,true);
  if(knownPages.size>24)knownPages.delete(knownPages.keys().next().value);
}
function pageKey(cache,index,layout=JSON.stringify(cache.draw.pages[index])){
  const page=cache.draw.pages[index],bindings=cache.bindings;
  let source=layout+JSON.stringify(bindings.formMarks[index]);
  if(bindings.frameHits[index]?.length)source+=JSON.stringify(bindings.frameHits[index]);
  for(const [lineIndex,command] of page.commands.entries()){
    const identity=previewCommandBindingIdentity(bindings,command);
    if(identity)source+=JSON.stringify([lineIndex,identity]);
  }
  return hash(source);
}
function paperInk(page){
  return JSON.stringify([page.widthPt,page.heightPt,page.backgroundColor,page.borders,page.fills,page.sampleImages,
    page.formMarks,page.frameHits,page.glyphs,page.lines.map(({edit,...line})=>line)]);
}
function projectedLayoutHash(cache,initial,initialIndex){
  const pages=cache.draw.pages.map((_,index)=>JSON.stringify(index===initialIndex?initial:projectTrialPage(cache,index)));
  return hash('['+pages.join(',')+']');
}
function watchEditingPage(revision,trial,definition,document,sample,paths){
  const base=lastComplete;
  if(!base)return;
  const changes=trialValueChanges(base.trial,trial,base.bindings.locations);
  if(changes?.length!==1)return;
  const key=JSON.stringify(changes[0].path);
  const old=base.bindings.locations.get(key);
  if(!old?.length)return;
  const first=old[0];
  const focus=trial.focus??{key,occurrence:first.occurrence,pageIndex:first.pageIndex,offset:0};
  if(focus.key!==key||old.some(hit=>hit.occurrence!==focus.occurrence))return;
  const source=document.sourceMap[focus.occurrence];
  // Only publish a single editable body occurrence after Core seals its page.
  const rootParagraph=document.rootIds.includes(focus.occurrence)&&document.nodes[focus.occurrence]?.type==='text-block';
  if(!rootParagraph&&!Number.isInteger(source?.itemIndex)){
    const bodyCell=document.rootIds.some(id=>{
      const table=document.nodes[id];
      return table?.type==='table'&&table.rowIds.some((rowId,index)=>
        index>=table.props.headerRowCount&&document.nodes[rowId].cellIds.some(cellId=>
          document.nodes[cellId].childIds.includes(focus.occurrence)));
    });
    if(!bodyCell)return;
  }
  const firstOld=old[0].pageIndex,lastOld=old.at(-1).pageIndex;
  if(lastOld-firstOld>2)return;
  let published,caretPage;
  return {
    get published(){return published;},
    closed(draw){
      if(published)return;
      const index=draw.pages.length-1;
      if(index<firstOld-1||index>lastOld+2)return;
      if(caretPage===undefined&&!draw.pages[index].commands.some(line=>line.nodeId===focus.occurrence))return;
      const bindings=trialBindings(definition,document,sample,draw,focus.occurrence);
      const positions=(bindings.locations.get(focus.key)??[]).filter(hit=>hit.occurrence===focus.occurrence);
      const match=positions.find(hit=>hit.pageIndex===focus.pageIndex&&hit.start<=focus.offset&&focus.offset<=hit.end)
        ??positions.find(hit=>hit.start<=focus.offset&&focus.offset<=hit.end);
      if(!match)return;
      caretPage=match.pageIndex;
      const first=Math.min(firstOld,positions[0].pageIndex),last=Math.max(lastOld,caretPage);
      if(last>index||last-first>2)return;
      const pages=[];
      for(let pageIndex=first;pageIndex<=last;pageIndex++){
        const page=draw.pages[pageIndex],previous=base.draw.pages[pageIndex];
        if(!previous||page.pageRole!==previous.pageRole||page.sectionId!==previous.sectionId||page.sectionPageIndex!==previous.sectionPageIndex||
          page.widthPt!==previous.widthPt||page.heightPt!==previous.heightPt||
          draw.contentsSlots?.some(slot=>slot.pageIndex===pageIndex))return;
        const slots=[...(draw.pageFieldSlots??[]),...(draw.pageTexts??[])].filter(slot=>slot.pageIndex===pageIndex);
        const footer=previous.commands.filter(command=>command.id.startsWith('system-page-'));
        const visible=previous.pageNumbering?.visibility!=='hide';
        if(visible&&(slots.length!==footer.length||slots.some((slot,i)=>(slot.nodeId??slot.node.id)!==footer[i].nodeId)))return;
        // Page totals need the whole document. Hold the committed system fields
        // while showing the newly closed body from this same Engine.
        const snapshot={...page,commands:[...page.commands,...footer],pageNumbering:previous.pageNumbering,
          countedPageNumber:previous.countedPageNumber};
        const projected=projectTrialPage({draw:{pages:[snapshot]},bindings,paths,fonts:Object.keys(paths)},0,pageIndex);
        pages.push([pageIndex,projected]);
      }
      published=new Map(pages.map(([pageIndex,page])=>[pageIndex,paperInk(page)]));
      self.postMessage({kind:'editing-pages',revision,focusPage:caretPage,pages});
    },
  };
}
async function layout({revision,trial}){
  const started=performance.now(),asset=await loadAssets();
  const {definition,fingerprint}=draft,{core,fonts,runtime}=asset;
  const sample={docKey:definition.docKey,version:definition.version,data:trial.data,sections:trial.sections};
  const template={definition,fingerprint};
  const {input,marks}=previewInput(sample,trial.blanks,definition);
  const document=take(core.composeDocument(template,take(core.prepareGeneration(template,input))));
  markBlankRuns(document,marks);
  markBlankDates(definition,document,sample,trial.dateBlanks);
  const paths=Object.fromEntries(fonts.map(font=>[font.id,font.outline]));
  const editing=watchEditingPage(revision,trial,definition,document,sample,paths);
  const engineStart=performance.now();
  const signal=new AbortController().signal;
  layoutCache??=core.createBrowserLayoutCache();
  const draw=await core.layoutBrowserPreview(document,runtime,editing?.closed,signal,layoutCache);
  const engineMs=performance.now()-engineStart;
  if(draw.pages.length>2000)throw Error('Preview page limit exceeded');
  const bindings=trialBindings(definition,document,sample,draw);
  const used=new Set(draw.pages.flatMap(page=>page.commands.map(command=>command.fontId)));
  const cache={draw,bindings,paths,fonts:Object.keys(paths).filter(id=>used.has(id)),keys:new Map(),trial};
  const pageIndex=trialFocusPage(trial,draw,bindings);
  remember(pageIndex);
  const pageKeys=Array(draw.pages.length).fill(null);
  await Promise.all([...knownPages.keys()].filter(index=>index<draw.pages.length).map(async index=>{
    const key=await pageKey(cache,index);
    cache.keys.set(index,key);pageKeys[index]=key;
  }));
  const labels=new Map(definition.sections.map(section=>[section.sectionKey,section.label]));
  const sections=new Map(document.sections.map(section=>[section.sectionId,section.sectionKey]));
  const pageSizes=draw.pages.map(({widthPt,heightPt,sectionId})=>[widthPt,heightPt,labels.get(sections.get(sectionId))??'']);
  const previewId='worker-'+revision;
  const initial=projectTrialPage(cache,pageIndex);
  if(!fonts[0].selection||draw.pages.length===1)cache.layoutHash=await projectedLayoutHash(cache,initial,pageIndex);
  const priorityPages=editing?.published?[...editing.published.keys()].filter(index=>index!==pageIndex&&index<draw.pages.length)
    .map(index=>[index,projectTrialPage(cache,index)]):undefined;
  const confirmedPages=editing?.published?[[pageIndex,initial],...(priorityPages??[])]
    .filter(([index,page])=>editing.published.get(index)===paperInk(page)).map(([index])=>index):undefined;
  const header={revision:draft.revision,fingerprint,pages:[initial],priorityPages,confirmedPages,pageIndex,paged:true,
    pageCount:draw.pages.length,pageSizes,pageKeys,previewId,renderPath:'browser-wasm',
    layoutHash:cache.layoutHash,
    fieldPages:bindings.fieldPages,engineVersion:__FLOWDOC_WORKER_CORE_VERSION__+' / WASM',engineMs,renderMs:performance.now()-started};
  runs.set(previewId,cache);
  lastComplete=cache;
  while(runs.size>2)runs.delete(runs.keys().next().value);
  return header;
}
const queue=createPreviewQueue(layout,({revision},preview,error)=>{
  const layoutOverflow=error?.message==='Page bands leave no body space';
  self.postMessage({kind:'layout',revision,preview,layoutOverflow,error:error?.message??(error?JSON.stringify(error):undefined)});
},({revision})=>self.postMessage({kind:'superseded',revision}));
self.onmessage=async ({data:message})=>{
  if(message.kind==='open'){
    draft=message.draft;fontBindings=message.fonts;layoutCache=undefined;
    void loadAssets().catch(()=>{});
  }else if(message.kind==='layout'){
    void queue.submit(message);
  }else if(message.kind==='page'){
    const {id,run,index}=message,cache=runs.get(run);
    try{
      if(!cache?.draw.pages[index])throw Error('Browser Engine page no longer available');
      remember(index);
      const key=cache.keys.get(index)??await pageKey(cache,index);
      cache.keys.set(index,key);
      self.postMessage({kind:'page',id,key,page:projectTrialPage(cache,index)});
    }catch(error){self.postMessage({kind:'page',id,error:error.message});}
  }else if(message.kind==='proof'){
    const {id,run}=message,cache=runs.get(run);
    if(!cache)return self.postMessage({kind:'proof',id,error:'Browser Engine revision is no longer retained'});
    self.postMessage({kind:'proof',id,layoutHash:cache.layoutHash??await projectedLayoutHash(cache)});
  }
};
