import {plainBodyTable,tableDividerLimits,type Change,type Definition,type Ref} from './editor-structure';

type DividerChange=Extract<Change,{kind:'table-divider'}>;

// Only called for independent rectangular body tables. Keep the selected-cell
// and selected-table keyboard controls. These hit strips are pointer proxies.
export function addDividerTargets(layer:HTMLElement,at:Ref,widths:number[],
  definition:()=>Definition|undefined,commit:(change:DividerChange)=>void){
  const total=widths.reduce((a,b)=>a+b,0);
  if(widths.length<2||!widths.every(w=>Number.isFinite(w)&&w>0))return;
  let offset=0;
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
    const def=definition(),grid=def&&plainBodyTable(def,at);
    if(!grid)return;
    const left=Number(edge.dataset.divider);
    const bounds=tableDividerLimits(grid.table,grid.fragment,left,{definition:def,at});
    const box=layer.getBoundingClientRect(),pair=widths[left]+widths[left+1];
    if(!bounds||!box.width||!box.height||!pair)return;
    const {min,max}=bounds;
    const origin=event.clientX,id=event.pointerId,initial=widths[left]/pair;
    const start=parseFloat(edge.style.left);
    const tip=document.createElement('output');
    // Keep the label node stable. Replacing its children on every move
    // would schedule a rebuild of the paper's insertion points.
    const label=document.createTextNode('');
    tip.append(label);
    const listeners=new AbortController(),{signal}=listeners;
    const view=layer.ownerDocument.defaultView!;
    let value=initial;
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
      label.data=Number((value*pair).toFixed(1))+'  |  '+Number(((1-value)*pair).toFixed(1))+' pt';
      edge.toggleAttribute('data-at-limit',value===min||value===max);
    }
    function position(x:number){
      const delta=x-origin;
      if(Math.abs(delta)<=1)return initial;
      return Math.max(min,Math.min(max,initial+delta*total/box.width/pair));
    }
    function reset(){
      listeners.abort();
      if(edge.hasPointerCapture(id))edge.releasePointerCapture(id);
      edge.style.left=start+'%';
      edge.classList.remove('dragging');
      delete edge.dataset.atLimit;delete layer.dataset.dividing;
      tip.remove();
    }
    show(initial);
    edge.addEventListener('pointermove',e=>{
      if(e.pointerId!==id)return;
      e.stopPropagation();
      const next=position(e.clientX);
      if(next!==value)show(next);
    },{signal});
    edge.addEventListener('pointerup',e=>{
      if(e.pointerId!==id)return;
      const fraction=position(e.clientX);
      reset();
      if(layer.isConnected&&Math.abs(fraction-initial)>1e-10)
        commit({kind:'table-divider',at,cell:at,left,fraction,frameOwner:true});
    },{signal});
    for(const name of ['lostpointercapture','pointercancel'] as const)
      edge.addEventListener(name,e=>{if(e.pointerId===id)reset();},{signal});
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
