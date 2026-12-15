import {plainBodyTable,tableDividerLimits,tableDividerSteps,widthFontRevision,type Change,type Definition,type DividerLimits,type Ref} from './editor-structure';

type DividerChange=Extract<Change,{kind:'table-divider'}>;

// Only called for independent rectangular body tables. Keep the selected-cell
// and selected-table keyboard controls. These hit strips are pointer proxies.
export function addDividerTargets(layer:HTMLElement,at:Ref,widths:number[],
  definition:()=>Definition|undefined,commit:(change:DividerChange)=>void,windowed=false){
  const total=widths.reduce((a,b)=>a+b,0);
  if(widths.length<2||!widths.every(w=>Number.isFinite(w)&&w>0))return;
  let offset=0;
  // Scoped to this mounted layer and immutable editor revision only.
  const prepared=new WeakMap<Definition,Map<number,{revision:number;bounds:DividerLimits}>>();
  for(let left=0;left<widths.length-1;left++){
    offset+=widths[left];
    const edge=document.createElement('span');
    edge.dataset.divider=String(left);
    edge.setAttribute('aria-hidden','true');
    edge.style.left=offset/total*100+'%';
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
    }else{
      const cached=prepared.get(def)?.get(left);
      if(cached?.revision===revision)bounds=cached.bounds;
    }
    const box=layer.getBoundingClientRect(),pair=widths[left]+widths[left+1];
    if(!box.width||!box.height||!pair)return;
    const origin=event.clientX,id=event.pointerId,initial=widths[left]/pair;
    const start=parseFloat(edge.style.left);
    const tip=document.createElement('output');
    // Keep the label node stable. Replacing its children on every move
    // would schedule a rebuild of the paper's insertion points.
    const label=document.createTextNode('');
    tip.append(label);
    const listeners=new AbortController(),{signal}=listeners;
    const view=layer.ownerDocument.defaultView!;
    let value=initial,x=origin,released=false,started=false;
    const current=()=>layer.isConnected&&definition()===def&&revision===widthFontRevision()&&
      !layer.closest('[data-placing-cell],[data-moving-node]');
    edge.setPointerCapture(id);
    layer.dataset.dividing='';
    edge.classList.add('dragging');
    tip.style.top=Math.max(0,Math.min(100,(event.clientY-box.top)/box.height*100))+'%';
    edge.append(tip);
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
      tip.remove();
    }
    function finish(){
      const fraction=position(x);
      reset();
      if(bounds&&current()&&Math.abs(fraction-initial)>1e-10)
        commit({kind:'table-divider',at,cell:at,left,fraction,frameOwner:true});
    }
    // Only the guide moves until the entire pair (including offscreen cells)
    // is verified. A fast release keeps its last coordinate, never a guessed width.
    const prepare=()=>{
      if(started||bounds)return;
      started=true;
      const channel=new MessageChannel();
      let scan:ReturnType<typeof tableDividerSteps>|undefined;
      channel.port1.onmessage=()=>{
        if(signal.aborted)return;
        // The very first canvas measurement can itself start a font load.
        // Restart the reduction rather than mixing widths from two faces.
        if(revision!==widthFontRevision()){
          revision=widthFontRevision();scan=undefined;
        }
        if(!current())return reset();
        const deadline=performance.now()+4;
        if(!scan){
          const grid=plainBodyTable(def,at);
          if(!grid)return reset();
          scan=tableDividerSteps(grid.table,grid.fragment,left,{definition:def,at});
        }
        do{
          const result=scan.next();
          if(result.done){
            if(!result.value)return reset();
            bounds=result.value;
            const cache=prepared.get(def)??new Map();
            cache.set(left,{revision,bounds});
            prepared.set(def,cache);
            if(released)finish();else show(position(x));
            return;
          }
        }while(performance.now()<deadline);
        channel.port2.postMessage(null);
      };
      const frame=view.requestAnimationFrame(()=>channel.port2.postMessage(null));
      signal.addEventListener('abort',()=>{
        view.cancelAnimationFrame(frame);
        channel.port1.close();channel.port2.close();
      },{once:true});
    };
    show(initial);
    view.addEventListener('pointerdown',()=>{if(released)reset();},{capture:true,signal});
    edge.addEventListener('pointermove',e=>{
      if(e.pointerId!==id||released)return;
      e.stopPropagation();
      x=e.clientX;
      const next=position(x);
      if(next!==value)show(next);
      if(next!==initial)prepare();
    },{signal});
    edge.addEventListener('pointerup',e=>{
      if(e.pointerId!==id||released)return;
      released=true;x=e.clientX;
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
