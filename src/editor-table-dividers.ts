import {plainBodyTable,tableDividerLimits,tableDividerSteps,widthFontRevision,type Change,type Definition,type DividerLimits,type Ref} from './editor-structure';
import {measureWindowPair,readyWindowLimits,windowGrid} from './editor-window-divider';

type DividerChange=Extract<Change,{kind:'table-divider'}>;

// Only called for independent rectangular body tables. Keep the selected-cell
// and selected-table keyboard controls. These hit strips are pointer proxies.
export function addDividerTargets(layer:HTMLElement,at:Ref,widths:number[],
  definition:()=>Definition|undefined,commit:(change:DividerChange)=>void,windowed=false){
  const total=widths.reduce((a,b)=>a+b,0);
  if(widths.length<2||!widths.every(w=>Number.isFinite(w)&&w>0))return;
  let offset=0;
  for(let left=0;left<widths.length-1;left++){
    offset+=widths[left];
    const edge=document.createElement('span');
    edge.dataset.divider=String(left);
    edge.setAttribute('aria-hidden','true');
    edge.style.left=offset/total*100+'%';
    // A child insertion on pointerdown invalidates paper :has() selectors
    // and schedules a rebuild of every insertion point. Keep this subtree
    // stable, including the text node. The paper observer also watches hidden.
    const tip=document.createElement('output');
    tip.style.display='none';
    tip.append(document.createTextNode(''));
    edge.append(tip);
    layer.append(edge);
  }
  layer.addEventListener('pointerdown',event=>{
    const target=event.target;
    if(!(target instanceof HTMLElement)||target.dataset.divider===undefined||
       !event.isPrimary||event.button!==0||event.pointerType==='touch'||
       layer.matches('[data-sizing],[data-dividing]')||layer.closest('[data-placing-cell],[data-moving-node]'))return;
    event.preventDefault();event.stopPropagation();
    const edge=target;
    const def=definition();
    if(!def)return;
    const left=Number(edge.dataset.divider);
    let revision=widthFontRevision();
    let bounds:DividerLimits|undefined;
    if(!windowed){
      const grid=plainBodyTable(def,at);
      if(!grid)return;
      bounds=tableDividerLimits(grid.table,grid.fragment,left,{definition:def,at});
      if(!bounds)return;
    }else bounds=readyWindowLimits(def,at,left);
    const box=layer.getBoundingClientRect(),pair=widths[left]+widths[left+1];
    if(!box.width||!box.height||!pair)return;
    const origin=event.clientX,id=event.pointerId,initial=widths[left]/pair;
    const start=parseFloat(edge.style.left);
    const tip=edge.firstElementChild as HTMLOutputElement;
    const label=tip.firstChild as Text;
    const listeners=new AbortController(),{signal}=listeners;
    const view=layer.ownerDocument.defaultView!;
    let value=initial,x=origin,released=false,queued=false;
    let shrink:number|undefined,channel:MessageChannel|undefined;
    let scan:ReturnType<typeof tableDividerSteps>|undefined;
    const current=()=>layer.isConnected&&definition()===def&&revision===widthFontRevision()&&
      !layer.closest('[data-placing-cell],[data-moving-node]');
    edge.setPointerCapture(id);
    layer.dataset.dividing='';
    edge.classList.add('dragging');
    tip.style.top=Math.max(0,Math.min(100,(event.clientY-box.top)/box.height*100))+'%';
    tip.style.display='';
    // Preview just the divider. Laying out a 500-row table on every move
    // both moves the pointer target vertically and blocks the next frame.
    function show(next:number){
      value=next;
      edge.style.left=start+(value-initial)*pair/total*100+'%';
      edge.toggleAttribute('data-pending',!bounds);
      label.data=bounds?Number((value*pair).toFixed(1))+'  |  '+Number(((1-value)*pair).toFixed(1))+' pt':'กำลังตรวจความกว้าง…';
      edge.toggleAttribute('data-at-limit',!!bounds&&(value===bounds.min||value===bounds.max));
    }
    function position(x:number){
      const delta=x-origin;
      if(Math.abs(delta)<=1)return initial;
      return Math.max(bounds?.min??0,Math.min(bounds?.max??1,initial+delta*total/box.width/pair));
    }
    function reset(){
      listeners.abort();
      if(edge.hasPointerCapture(id))edge.releasePointerCapture(id);
      edge.style.left=start+'%';
      edge.classList.remove('dragging');
      delete edge.dataset.atLimit;delete edge.dataset.pending;delete layer.dataset.dividing;
      tip.style.display='none';
      label.data='';
    }
    function finish(){
      const fraction=position(x);
      reset();
      if(bounds&&current()&&Math.abs(fraction-initial)>1e-10)
        commit({kind:'table-divider',at,cell:at,left,fraction,frameOwner:true});
    }
    // Decide from the raw pointer, not from the clamped guide. A reversal or
    // fast release can cross the origin before the previous scan finishes.
    const point=(clientX:number)=>{
      x=clientX;
      if(!windowed||Math.abs(x-origin)<=1)return;
      const next=x>origin?left+1:left;
      if(shrink===next&&revision===widthFontRevision())return;
      shrink=next;
      revision=widthFontRevision();
      scan=undefined;
      bounds=readyWindowLimits(def,at,left,shrink);
    };
    // Only the guide moves until the shrinking side and both floors are safe.
    const prepare=()=>{
      if(queued||bounds)return;
      queued=true;
      if(channel){channel.port2.postMessage(null);return;}
      const work=channel=new MessageChannel();
      let yieldedForFonts=false;
      work.port1.onmessage=()=>{
        if(signal.aborted||bounds){queued=false;return;}
        // The very first canvas measurement can itself start a font load.
        // Restart the reduction rather than mixing widths from two faces.
        if(revision!==widthFontRevision()){
          revision=widthFontRevision();scan=undefined;
        }
        if(!current())return reset();
        const deadline=performance.now()+4;
        if(!scan){
          if(windowGrid(def,at))scan=measureWindowPair(def,at,left,shrink);
          else{
            const grid=plainBodyTable(def,at);
            if(!grid)return reset();
            scan=tableDividerSteps(grid.table,grid.fragment,left,{definition:def,at});
          }
        }
        do{
          const result=scan.next();
          if(result.done){
            queued=false;
            if(!result.value)return reset();
            bounds=result.value;
            if(released)finish();else show(position(x));
            return;
          }
          // The first canvas batch can start a local font request. Continuing
          // immediately would measure hundreds of rows about to be discarded.
          // Wait once, with a cap for slow or unrelated fonts. The guide
          // keeps following pointer moves and the revision check still applies.
          if(windowed&&!yieldedForFonts&&view.document.fonts?.status==='loading'){
            yieldedForFonts=true;
            const fonts=view.document.fonts;
            const resume=()=>{
              view.clearTimeout(timer);
              fonts.removeEventListener('loadingdone',resume);
              if(!signal.aborted)work.port2.postMessage(null);
            };
            const timer=view.setTimeout(resume,64);
            fonts.addEventListener('loadingdone',resume,{once:true,signal});
            signal.addEventListener('abort',()=>view.clearTimeout(timer),{once:true});
            return;
          }
        }while(performance.now()<deadline);
        work.port2.postMessage(null);
      };
      const frame=view.requestAnimationFrame(()=>work.port2.postMessage(null));
      signal.addEventListener('abort',()=>{
        view.cancelAnimationFrame(frame);
        work.port1.close();work.port2.close();
      },{once:true});
    };
    show(initial);
    view.addEventListener('pointerdown',()=>{if(released)reset();},{capture:true,signal});
    edge.addEventListener('pointermove',e=>{
      if(e.pointerId!==id||released)return;
      e.stopPropagation();
      point(e.clientX);
      const next=position(x);
      if(next!==value)show(next);
      if(next!==initial)prepare();
    },{signal});
    edge.addEventListener('pointerup',e=>{
      if(e.pointerId!==id||released)return;
      released=true;point(e.clientX);
      if(bounds||position(x)===initial)return finish();
      show(position(x));prepare();
    },{signal});
    edge.addEventListener('lostpointercapture',e=>{if(!released&&e.pointerId===id)reset();},{signal});
    edge.addEventListener('pointercancel',e=>{if(e.pointerId===id)reset();},{signal});
    view.addEventListener('blur',reset,{signal});
    view.addEventListener('keydown',e=>{
      if(e.key!=='Escape')return;
      e.preventDefault();e.stopPropagation();reset();
    },{capture:true,signal});
  });
  layer.addEventListener('click',e=>{
    if(e.target instanceof HTMLElement&&e.target.hasAttribute('data-divider'))e.stopPropagation();
  });
}
