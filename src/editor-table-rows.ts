import {scrollDragEdge,visibleGap} from './editor-drag-edge';

// A gap is measured before removing the source. Both gaps touching it are no-ops.
export function rowDestination(midpoints:number[],source:number,headers:number,y:number){
  return findDestination(midpoints.length,i=>midpoints[i],source,headers,y);
}
function findDestination(count:number,midpoint:(i:number)=>number,source:number,headers:number,y:number,visible?:(gap:number)=>number|undefined){
  let lo=headers,hi=count;
  while(lo<hi){
    const mid=(lo+hi)>>>1;
    if(y<midpoint(mid))hi=mid;
    else lo=mid+1;
  }
  const gap=visible?visible(lo):lo;
  if(gap===undefined)return;
  const index=gap>source?gap-1:gap;
  if(index===source||source<headers||source>=count)return;
  return {index,gap};
}

type RowHooks={
  geometry?:()=>{count:number;top:(i:number)=>number};
  viewport:HTMLElement;
  headers:number;
  current:()=>object|undefined;
  begin:()=>void;
  move:(from:number,to:number,line:number)=>void;
};

// Reuse the row selectors and delegate to the table. No pointer listeners per cell.
export function mountRowGrips(table:HTMLTableElement,hooks:RowHooks){
  const {viewport,headers}=hooks;
  let suppress:HTMLElement|undefined;
  table.addEventListener('click',e=>{
    if(e.detail&&e.target===suppress){e.preventDefault();e.stopImmediatePropagation();}
    suppress=undefined;
  },true);
  table.addEventListener('pointerdown',event=>{
    if(!event.isPrimary||event.button!==0)return;
    suppress=undefined;
    const grip=event.target instanceof Element?event.target.closest<HTMLButtonElement>('[data-row-grip]'):null;
    const row=grip?.closest('tr');
    if(!grip||!row||row.closest('table')!==table)return;
    const model=hooks.current();
    const authored=()=>hooks.geometry?Number(row.dataset.authoredRow)-1:row.rowIndex;
    const from=authored(),id=event.pointerId;
    if(!model||from<headers)return;
    const listeners=new AbortController(),{signal}=listeners;
    let x=event.clientX,y=event.clientY,frame=0;
    let drag:ReturnType<typeof start>|undefined;
    grip.setPointerCapture(id);
    event.preventDefault();
    function valid(){return row!.isConnected&&hooks.current()===model&&authored()===from;}
    function start(){
      hooks.begin();
      const box=table.getBoundingClientRect();
      const handle=grip!.getBoundingClientRect();
      const reachLeft=Math.max(44,box.left-handle.left+4),reachRight=Math.max(8,handle.right-box.right+4);
      const rects=hooks.geometry?[]:Array.from(table.rows,r=>r.getBoundingClientRect());
      const tops=rects.map(r=>r.top-box.top);
      if(rects.length)tops.push(rects.at(-1)!.bottom-box.top);
      const geometry=hooks.geometry?.();
      // Include the outer half of the collapsed border in window coordinates.
      const inset=geometry?row!.getBoundingClientRect().top-box.top-geometry.top(from):0;
      const top=(i:number)=>geometry?inset+geometry.top(i):tops[i];
      const count=geometry?.count??rects.length;
      const line=document.createElement('div'),ghost=document.createElement('div');
      line.className='paper-row-line';ghost.className='paper-row-ghost';
      line.setAttribute('aria-hidden','true');ghost.setAttribute('aria-hidden','true');
      const badge=document.createElement('b'),label=document.createTextNode('');
      badge.append(label);ghost.append(badge);
      if(box.left>123)badge.className='outside';
      for(const cell of row!.cells){
        const part=document.createElement('span');
        part.style.width=cell.getBoundingClientRect().width+'px';
        part.textContent=Array.from(cell.querySelectorAll('[data-author-inline]'),el=>el.textContent).join(' ').trim()||'—';
        ghost.append(part);
      }
      line.style.width=ghost.style.width=box.width+'px';
      row!.classList.add('paper-row-source');
      table.classList.add('paper-row-dragging');
      document.body.append(ghost,line);
      return {line,ghost,label,top,count,reachLeft,reachRight};
    }
    function target(scroll=false){
      const box=table.getBoundingClientRect(),view=viewport.getBoundingClientRect();
      const {top,count,reachLeft,reachRight}=drag!;
      const aligned=x>=Math.max(view.left,box.left-reachLeft)&&x<=Math.min(view.right,box.right+reachRight);
      const dy=scroll&&aligned?scrollDragEdge(viewport,view,y,box.top+top(headers),box.bottom,12):0;
      if(dy)schedule();
      const screen=(i:number)=>box.top-dy+top(i);
      const inside=aligned&&y>=view.top&&y<=view.bottom&&y>=(headers?screen(headers):box.top-dy-8)&&y<=box.bottom-dy+8;
      const drop=inside?findDestination(count,i=>(screen(i)+screen(i+1))/2,from,headers,y,
        gap=>visibleGap(gap,headers,count,screen,view)):undefined;
      return {box,drop,inside,lineY:drop?screen(drop.gap):0};
    }
    function render(){
      frame=0;
      if(!drag||!valid())return cancel();
      const {box,drop,inside,lineY}=target(true);
      const {line,ghost,label}=drag;
      const caption=drop?'แถว '+(from+1)+' → '+(drop.index+1):inside?'แถว '+(from+1):'วางในตารางเดิม';
      // Retain the text node as we cross rows. Replacing the children
      // forces Chrome to restyle the document for every new destination.
      if(label.data!==caption)label.data=caption;
      ghost.toggleAttribute('data-outside',!inside);
      ghost.style.transform='translate3d('+box.left+'px,'+(y-18)+'px,0)';
      line.style.visibility=drop?'visible':'hidden';
      if(drop)line.style.transform='translate3d('+box.left+'px,'+(lineY-1)+'px,0)';
    }
    function schedule(){if(drag&&!frame)frame=requestAnimationFrame(render);}
    function cancel(){
      listeners.abort();
      cancelAnimationFrame(frame);
      if(drag){
        drag.line.remove();drag.ghost.remove();row!.classList.remove('paper-row-source');
        table.classList.remove('paper-row-dragging');
        drag=undefined;
      }
      if(grip!.hasPointerCapture(id))grip!.releasePointerCapture(id);
    }
    grip.addEventListener('pointermove',e=>{
      if(e.pointerId!==id)return;
      x=e.clientX;y=e.clientY;
      if(!drag){
        if(Math.hypot(x-event.clientX,y-event.clientY)<5)return;
        suppress=grip;
        if(!valid())return cancel();
        drag=start();
      }
      e.stopPropagation();
      schedule();
    },{signal});
    grip.addEventListener('pointerup',e=>{
      if(e.pointerId!==id)return;
      x=e.clientX;y=e.clientY;
      const position=drag&&valid()?target():undefined;
      cancel();
      if(position?.drop)hooks.move(from,position.drop.index,position.lineY);
    },{signal});
    for(const name of ['lostpointercapture','pointercancel'] as const)
      grip.addEventListener(name,e=>{if(e.pointerId===id)cancel();},{signal});
    window.addEventListener('keydown',e=>{
      if(e.key!=='Escape')return;
      e.preventDefault();e.stopPropagation();suppress=grip;cancel();
    },{capture:true,signal});
    window.addEventListener('blur',cancel,{signal});
    window.addEventListener('resize',cancel,{signal});
    viewport.addEventListener('scroll',schedule,{signal,passive:true});
  });
}
