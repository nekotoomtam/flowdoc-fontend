import {previewEngineFiles,previewOutlineFile} from './preview-worker-assets.mjs';
import {createPreviewOutlines,openingOutlines} from './preview-outlines.mjs';
import {matchesOpening,sealedPage,sealedRange,stageOpening,visibleDraft} from './preview-first-page.mjs';
import {markBlankDates,markBlankRuns,previewInput,trialBindings} from '../scripts/trial-preview-bindings.mjs';
import {previewCommandBindingIdentity,projectTrialPage,trialFocusPage} from '../scripts/trial-preview-projection.mjs';
import {createPreviewSession} from './preview-worker-session.mjs';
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
async function loadOutline(key){
  const {url,sha256}=previewOutlineFile(key);
  const bytes=await fetchAsset(url).then(r=>r.arrayBuffer());
  if(await digest(bytes)!==sha256)throw Error('Browser outline digest mismatch');
  return JSON.parse(new TextDecoder().decode(bytes));
}
let openingModules;
function loadModules(){
  const [coreUrl,wasmUrl,binary]=previewEngineFiles;
  // Fetch only verified bundle paths, in parallel with Core and WASM.
  return Promise.all([
    import(/* @vite-ignore */ coreUrl),
    import(/* @vite-ignore */ wasmUrl).then(async module=>{
      await module.default({module_or_path:new URL(binary,self.location.origin)});
      return module;
    }),
  ]);
}
async function loadAssets(fontBindings){
  const modules=openingModules??loadModules();
  openingModules=undefined;
  const [[core,wasm],files]=await Promise.all([
    modules,
    Promise.all(fontBindings.map(async face=>{
      const binding=browserFont(face);
      if(!binding)throw Error('Font outside the browser bundle');
      const bytes=await fetchAsset(binding.path).then(r=>r.arrayBuffer());
      if(await digest(bytes)!==binding.sha256)throw Error('Browser font digest mismatch');
      return {binding,bytes};
    })),
  ]);
  const fonts=files.map(({binding:{id,sha256,key,selection},bytes})=>{
    return {id,key,sha256,selection,bytes:new Uint8Array(bytes)};
  });
  return {core,fonts,outlines:createPreviewOutlines(fonts,loadOutline),compose:core.createBrowserComposer?.()??core.composeDocument,runtime:textRuntime({core,wasm,fonts})};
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
    dispose(){for(const font of runtime.values())font.free();},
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
function watchEditingPage(base,send,revision,trial,definition,document,sample,paths){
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
        // A newly introduced face must wait for the complete projection.
        if(snapshot.commands.some(command=>!paths[command.fontId]))return;
        const projected=projectTrialPage({draw:{pages:[snapshot]},bindings,paths,fonts:Object.keys(paths)},0,pageIndex);
        pages.push([pageIndex,projected]);
      }
      published=new Map(pages.map(([pageIndex,page])=>[pageIndex,paperInk(page)]));
      send({kind:'editing-pages',revision,focusPage:caretPage,pages});
    },
  };
}
async function visiblePage({clip,trial,asset,signal,revision,cache,range=false,skip=0,limit=2,publish}){
  if(!clip)return;
  const {core,runtime,outlines}=asset,{definition,index,rows}=clip;
  const sample={docKey:definition.docKey,version:definition.version,data:trial.data,sections:trial.sections};
  const {input,marks}=previewInput(sample,trial.blanks,definition);
  // Keep the sample outside the full composer and proof. Only exact
  // measurements and guarded table breaks can cross the two layouts.
  const template={definition,fingerprint:''};
  const document=take(core.composeDocument(template,take(core.prepareGeneration(template,input))));
  markBlankRuns(document,marks);
  const table=document.rootIds.map(id=>document.nodes[id]).find(n=>n.type==='table');
  if(!table)return;
  const project=draw=>{
    const bindings=trialBindings(definition,document,sample,draw);
    const {paths}=outlines;
    const used=new Set(draw.pages.flatMap(page=>page.commands.map(command=>command.fontId)));
    return {draw,bindings,paths,fonts:Object.keys(paths).filter(id=>used.has(id))};
  };
  if(publish){
    // One composition and one live table flow. The earlier page stays in
    // draw for cross-page input offsets, but is never projected again.
    const opening=openingOutlines(runtime,outlines,table,document.nodes);
    return core.layoutBrowserOpening(document,opening.runtime,signal,async(partial,step)=>{
      const pageIndex=step.closedPages-1;
      await opening.ensure(new Set(partial.pages[pageIndex].commands.map(command=>command.fontId)));
      signal.throwIfAborted();
      publish({kind:'visible-range',revision,index:pageIndex,rows,following:pageIndex===0,
        measuredRows:step.measuredRows,retainedRows:step.retainedRows,pages:[localPage(project(partial),pageIndex)]});
    });
  }
  const draw=await core.layoutBrowserPreview(document,runtime,undefined,signal,cache);
  const indexes=range?sealedRange(draw,cache,table.id,clip):sealedPage(draw,cache,table.id,clip)?[index]:[];
  if(indexes.length<=skip)return;
  const selected=range?indexes.slice(skip,skip+limit):[index];
  await outlines.ensure(new Set(selected.flatMap(i=>draw.pages[i].commands.map(command=>command.fontId))));
  signal.throwIfAborted();
  const projection=project(draw);
  if(range)return {kind:'visible-range',revision,index:index+skip,rows,pages:selected.map(i=>localPage(projection,i))};
  return {kind:'visible-page',revision,index,rows,page:localPage(projection,index)};
}

function localPage(projection,index){
  const page=projectTrialPage(projection,index);
  delete page.pageNumbering;
  const local=new Set(page.lines.map(line=>line.edit?.occurrence));
  for(const {edit} of page.lines)if(edit){
    if(!local.has(edit.next))delete edit.next;
    if(!local.has(edit.previous))delete edit.previous;
  }
  return page;
}

let opening;
// The editor serializes requests on a dedicated, short-lived worker. A
// verified opening may donate its font runtime and measurement cache.
async function visibleRange({kind,clip,fonts,trial,revision,fingerprint}){
  if(opening&&!matchesOpening(opening,{draft:{revision,fingerprint},fonts,resume:true}))throw Error('Stale range');
  if(!opening){
    const asset=await loadAssets(fonts);
    opening={asset,cache:asset.core.createBrowserLayoutCache({reusePages:true}),fonts,revision,fingerprint};
  }
  const {asset,cache}=opening;
  const signal=new AbortController().signal;
  if(kind==='opening-pair'&&clip?.index===0&&clip.rows===64&&asset.core.layoutBrowserOpening){
    const count=await visiblePage({clip,asset,trial,revision,signal,publish:page=>self.postMessage(page)});
    if(count!==undefined){
      // Insufficient lookahead leaves the pending destination to Service.
      if(count<2)self.postMessage({kind:'unavailable'});
      return;
    }
  }
  const layout=(part,skip)=>visiblePage({clip:part,asset,trial,revision,cache,range:true,signal,skip,
    limit:part.rows===32?1:2});
  const result=kind==='opening-pair'?await stageOpening(clip,trial,layout,page=>self.postMessage(page)):await layout(clip,0);
  self.postMessage(result??{kind:'unavailable'});
}
async function visibleOnly({clip,fonts,trial,revision,fingerprint,hold}){
  const asset=await loadAssets(fonts);
  try{
    const cache=asset.core.createBrowserLayoutCache({reusePages:true});
    const page=await visiblePage({clip,asset,trial,revision,cache,signal:new AbortController().signal});
    if(page&&hold)opening={asset,cache,fonts,revision,fingerprint};
    self.postMessage(page??{kind:'unavailable'});
  }finally{
    if(opening?.asset!==asset)asset.runtime.dispose();
  }
}

async function compute({draft,revision,trial,asset,previous,layoutCache,signal,send,visible}){
  if(!previous&&visible){
    try{
      const page=await visiblePage({clip:visibleDraft(draft.definition,trial),trial,asset,signal,revision,cache:layoutCache});
      if(page)send(page);
    }catch{/* A prefix miss must not invalidate a complete layout. */}
    signal.throwIfAborted();
  }
  const {definition,fingerprint}=draft,{core,fonts,runtime}=asset;
  const sample={docKey:definition.docKey,version:definition.version,data:trial.data,sections:trial.sections};
  const template={definition,fingerprint};
  const {input,marks}=previewInput(sample,trial.blanks,definition);
  // Placeholder decorators edit the document in place and need a private graph.
  const reusable=!marks.size&&[trial.blanks,trial.dateBlanks,trial.numberBlanks,trial.images]
    .every(value=>value===undefined||(Array.isArray(value)&&!value.length));
  const document=take(asset.compose(template,take(core.prepareGeneration(template,input)),reusable));
  markBlankRuns(document,marks);
  markBlankDates(definition,document,sample,trial.dateBlanks);
  const {paths}=asset.outlines;
  const editing=watchEditingPage(previous,send,revision,trial,definition,document,sample,paths);
  const engineStart=performance.now();
  const draw=await core.layoutBrowserPreview(document,runtime,editing?.closed,signal,layoutCache);
  const engineMs=performance.now()-engineStart;
  if(draw.pages.length>2000)throw Error('Preview page limit exceeded');
  const bindings=trialBindings(definition,document,sample,draw);
  const used=new Set(draw.pages.flatMap(page=>page.commands.map(command=>command.fontId)));
  await asset.outlines.ensure(used);
  signal.throwIfAborted();
  const labels=new Map(definition.sections.map(section=>[section.sectionKey,section.label]));
  const sections=new Map(document.sections.map(section=>[section.sectionId,section.sectionKey]));
  const pageSizes=draw.pages.map(({widthPt,heightPt,sectionId})=>[widthPt,heightPt,labels.get(sections.get(sectionId))??'']);
  const cache={draw,bindings,paths,fonts:Object.keys(paths).filter(id=>used.has(id)),keys:new Map(),trial,
    pageSizes,needsHash:!fonts[0].selection||draw.pages.length===1};
  return {cache,editing,engineMs};
}

async function header({draft,revision,started,cache,editing,engineMs,pageIndex,pageKeys}){
  const {draw,bindings}=cache;
  const previewId='worker-'+revision;
  const initial=projectTrialPage(cache,pageIndex);
  if(!cache.layoutHash&&cache.needsHash)cache.layoutHash=await projectedLayoutHash(cache,initial,pageIndex);
  const priorityPages=editing?.published?[...editing.published.keys()].filter(index=>index!==pageIndex&&index<draw.pages.length)
    .map(index=>[index,projectTrialPage(cache,index)]):undefined;
  const confirmedPages=editing?.published?[[pageIndex,initial],...(priorityPages??[])]
    .filter(([index,page])=>editing.published.get(index)===paperInk(page)).map(([index])=>index):undefined;
  return {revision:draft.revision,fingerprint:draft.fingerprint,pages:[initial],priorityPages,confirmedPages,pageIndex,paged:true,
    pageCount:draw.pages.length,pageSizes:cache.pageSizes,pageKeys,previewId,renderPath:'browser-wasm',
    layoutHash:cache.layoutHash,
    fieldPages:bindings.fieldPages,engineVersion:__FLOWDOC_WORKER_CORE_VERSION__+' / WASM',engineMs,renderMs:performance.now()-started};
}

let session;
self.onmessage=({data:message})=>{
  if(message.kind==='prepare-visible'){
    // Start static bundle reads alongside the authorized window request.
    // Font data must still wait for the verified server bindings.
    openingModules??=loadModules();
    void openingModules.catch(()=>{});
    return;
  }
  if(message.kind==='visible-only')return visibleOnly(message).catch(()=>self.postMessage({kind:'unavailable'}));
  if(message.kind==='visible-range'||message.kind==='opening-pair')return visibleRange(message).catch(()=>self.postMessage({kind:'unavailable'}));
  if(message.kind==='open'){
    session?.close();
    const warm=matchesOpening(opening,message)?opening:undefined;
    if(opening&&!warm)opening.asset.runtime.dispose();
    opening=undefined;
    // A retry must not certify a sample using cuts left by a failed run.
    let first=!warm&&message.visible!==false;
    session=createPreviewSession(message,{
      initialCache:warm?.cache,loadAssets:warm?async()=>warm.asset:loadAssets,
      compute(args){
        const visible=first;
        first=false;
        return compute({...args,visible});
      },
      header,pageKey,projectTrialPage,trialFocusPage,projectedLayoutHash,
      post:message=>self.postMessage(message),
    });
  }else return session?.receive(message);
};
