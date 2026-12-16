import {createPreviewQueue} from './preview-worker-queue.mjs';

// Only JSON trial values are eligible. Avoid hashing the draft, copying the
// input or accepting a file, a sparse array or an unfamiliar control type.
export function samePreviewInput(before,after){
  if(!before||!after||before.images?.length||after.images?.length)return false;
  let remaining=50000;
  function same(a,b,depth=0){
    if(--remaining<0||depth>48)return false;
    if(Object.is(a,b))return true;
    if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
    if(Array.isArray(a)){
      if(!Array.isArray(b)||a.length!==b.length)return false;
      for(let i=0;i<a.length;i++)if(!Object.hasOwn(a,i)||!Object.hasOwn(b,i)||!same(a[i],b[i],depth+1))return false;
      return true;
    }
    if(Object.getPrototypeOf(a)!==Object.prototype||Object.getPrototypeOf(b)!==Object.prototype)return false;
    const keys=Object.keys(a);
    return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&same(a[k],b[k],depth+1));
  }
  // Compare all fields except presentation coordinates. A changed input
  // always goes through the normal Core validation and composition path.
  const {pageIndex:oldIndex,focus:oldFocus,...left}=before;
  const {pageIndex:newIndex,focus:newFocus,...right}=after;
  return same(left,right);
}

export function createPreviewSession({draft,fonts},ops){
  const controller=new AbortController(),{signal}=controller;
  const send=message=>{if(!signal.aborted)ops.post(message);};
  const assets=ops.loadAssets(fonts);
  void assets.catch(()=>{}); // Layout reports a load failure to the existing Service fallback.
  let lastComplete,layoutCache=ops.initialCache,running;
  const runs=new Map(),knownPages=new Set();
  function remember(index){
    knownPages.delete(index);
    knownPages.add(index);
    if(knownPages.size>24)knownPages.delete(knownPages.values().next().value);
  }
  async function keyFor(cache,index){
    const key=cache.keys.get(index)??await ops.pageKey(cache,index);
    cache.keys.set(index,key);
    return key;
  }
  async function layout({revision,trial}){
    const started=performance.now(),asset=await assets;
    signal.throwIfAborted();
    // The font runtime and read-only drawings belong to this open draft.
    layoutCache??=asset.core.createBrowserLayoutCache({reusePages:true});
    const {cache,engineMs,editing}=samePreviewInput(lastComplete?.trial,trial)
      ?{cache:lastComplete,engineMs:0}
      :await ops.compute({draft,revision,trial,asset,previous:lastComplete,layoutCache,signal,send});
    signal.throwIfAborted();
    const pageIndex=ops.trialFocusPage(trial,cache.draw,cache.bindings);
    remember(pageIndex);
    const pageKeys=Array(cache.draw.pages.length).fill(null);
    await Promise.all([...knownPages].filter(i=>i<pageKeys.length).map(async i=>{
      pageKeys[i]=await keyFor(cache,i);
    }));
    const header=await ops.header({draft,revision,started,cache,editing,engineMs,pageIndex,pageKeys});
    signal.throwIfAborted();
    runs.set(header.previewId,cache);
    lastComplete=cache;
    while(runs.size>2)runs.delete(runs.keys().next().value);
    return header;
  }
  const queue=createPreviewQueue(layout,({revision},preview,error)=>{
    const layoutOverflow=error?.message==='Page bands leave no body space';
    send({kind:'layout',revision,preview,layoutOverflow,error:error?.message??(error?JSON.stringify(error):undefined)});
  },({revision})=>send({kind:'superseded',revision}));
  async function receive(message){
    if(signal.aborted)return;
    if(message.kind==='layout'){
      // An active submit drains its pending replacement too. Keep that
      // promise until the drain ends before freeing any native fonts.
      const work=queue.submit(message);
      if(!running){
        running=work;
        const done=()=>{running=undefined;};
        void work.then(done,done);
      }
      return work;
    }
    const {kind,id,run,index}=message,cache=runs.get(run);
    if(kind==='page'){
      try{
        if(!cache?.draw.pages[index])throw Error('Browser Engine page no longer available');
        remember(index);
        const key=await keyFor(cache,index);
        send({kind,id,key,page:ops.projectTrialPage(cache,index)});
      }catch(error){send({kind,id,error:error.message});}
    }else if(kind==='proof'){
      if(!cache)return send({kind,id,error:'Browser Engine revision is no longer retained'});
      try{
        // A proof for a multi-page probe must not become a header hash.
        // The Editor still waits for its independent Service confirmation.
        cache.proof??=cache.layoutHash??ops.projectedLayoutHash(cache);
        send({kind,id,layoutHash:await cache.proof});
      }catch(error){delete cache.proof;send({kind,id,error:error.message});}
    }
  }
  function close(){
    if(signal.aborted)return;
    controller.abort();
    runs.clear();knownPages.clear();lastComplete=layoutCache=undefined;
    void Promise.allSettled([running,assets]).then(([,loaded])=>{
      if(loaded.status==='fulfilled')loaded.value.runtime.dispose();
    });
  }
  return {receive,close};
}
