import {scrollDragEdge,visibleGap} from './editor-drag-edge';

type Plan={index:number;gap:number;target:string;delta:1|-1};
type Hooks={
  viewport:HTMLElement;
  current:()=>object|undefined;
  targets:(id:string)=>ReadonlyMap<string,-1|1>;
  begin:()=>void;
  end:()=>void;
  commit:(id:string,plan:Plan,line:number)=>void;
};

// The insertion line belongs to the list of direct siblings, even over a cell
// or one lane of a columns node. Both gaps next to the source are a no-op.
export function blockDestination(ids:string[],midpoints:number[],source:number,y:number,
  allowed:ReadonlyMap<string,-1|1>,visible?:(gap:number)=>number|undefined):Plan|undefined{
  let lo=0,hi=midpoints.length;
  while(lo<hi){
    const mid=(lo+hi)>>>1;
    if(y<midpoints[mid])hi=mid;
    else lo=mid+1;
  }
  const gap=visible?visible(lo):lo;
  if(gap===undefined)return;
  const index=gap>source?gap-1:gap;
  if(index===source||source<0||source>=ids.length)return;
  const target=ids[index],delta=index>source?1:-1;
  if(allowed.get(target)===delta)return {index,gap,target,delta};
}

export function mountBlockGrips(body:HTMLElement,hooks:Hooks){
  const {viewport}=hooks;
  let suppress:Element|undefined;
  body.addEventListener('click',event=>{
    if(event.detail&&event.target===suppress){event.preventDefault();event.stopImmediatePropagation();}
    suppress=undefined;
  },true);
  body.addEventListener('pointerdown',event=>{
    if(!event.isPrimary||event.button!==0)return;
    suppress=undefined;
    const grip=event.target instanceof HTMLButtonElement?event.target:undefined;
    if(!grip||!grip.hasAttribute('data-block-grip'))return;
    const block=grip.parentElement,sourceId=block?.dataset.buildNode,model=hooks.current();
    if(!block||!sourceId||block.parentElement!==body||!model)return;
    const pointer=event.pointerId;
    const controller=new AbortController(),{signal}=controller;
    let x=event.clientX,y=event.clientY,frame=0;
    let drag:ReturnType<typeof start>;
    let resize:ResizeObserver|undefined;
    event.preventDefault();event.stopPropagation();
    grip.setPointerCapture(pointer);

    function valid(){return body.isConnected&&block!.parentElement===body&&hooks.current()===model;}
    function start(){
      const peers=Array.from(body.children).filter((el):el is HTMLElement=>
        el instanceof HTMLElement&&!!el.dataset.buildNode&&el.dataset.kind!=='page-break');
      const ids=peers.map(el=>el.dataset.buildNode!);
      const from=ids.indexOf(sourceId!);
      const allowed=hooks.targets(sourceId!);
      if(from<0||!ids.some(id=>allowed.has(id)))return;
      hooks.begin();
      function measure(){
        const boxes=peers.map(el=>el.getBoundingClientRect());
        const first=boxes[0],last=boxes[boxes.length-1];
        const tops=boxes.map(r=>r.top);
        tops.push(last.bottom);
        return {first,last,tops,midpoints:boxes.map(r=>r.top+r.height/2),
          scrollX:viewport.scrollLeft,scrollY:viewport.scrollTop,view:viewport.getBoundingClientRect()};
      }
      const bounds=measure();
      const line=document.createElement('div'),badge=document.createElement('div');
      line.className='block-drop-line';badge.className='block-drag-label';
      line.setAttribute('aria-hidden','true');badge.setAttribute('aria-hidden','true');
      const label=document.createTextNode('');
      badge.append(label);
      line.style.width=bounds.first.width+'px';
      block!.classList.add('block-drag-source');
      document.body.append(line,badge);
      resize=new ResizeObserver(()=>{
        if(!drag)return;
        drag.bounds=measure();
        line.style.width=drag.bounds.first.width+'px';
        schedule();
      });
      resize.observe(body);resize.observe(viewport);
      return {line,badge,label,ids,from,allowed,bounds};
    }
    function locate(d:NonNullable<typeof drag>,scroll=false){
      const {ids,from,allowed,bounds}=d;
      const {view,first,last,tops,midpoints}=bounds;
      const left=first.left-(viewport.scrollLeft-bounds.scrollX);
      let dy=viewport.scrollTop-bounds.scrollY;
      const aligned=x>=Math.max(view.left,left-65)&&x<=Math.min(view.right,left+first.width+8);
      if(scroll&&aligned){
        const moved=scrollDragEdge(viewport,view,y,first.top-dy,last.bottom-dy,14);
        if(moved){dy+=moved;schedule();}
      }
      const inside=aligned&&y>=view.top&&y<=view.bottom&&y+dy>=first.top-12&&y+dy<=last.bottom+12;
      const screen=(i:number)=>tops[i]-dy;
      const plan=inside?blockDestination(ids,midpoints,from,y+dy,allowed,
        gap=>visibleGap(gap,0,ids.length,screen,view)):undefined;
      return {inside,plan,left,top:plan?screen(plan.gap):0};
    }
    function paint(){
      frame=0;
      if(!drag||!valid())return stop();
      const {line,badge,label,from,bounds:{view}}=drag;
      const {inside,plan,left,top}=locate(drag,true);
      const title=grip!.getAttribute('data-block-grip')!;
      const caption=plan?title+' · '+(from+1)+' → '+(plan.index+1):inside?title:'วางในส่วนเดิม';
      if(label.data!==caption)label.data=caption;
      badge.toggleAttribute('data-outside',!inside);
      const bx=Math.max(view.left+4,Math.min(view.right-160,left+12));
      const by=Math.max(view.top+4,Math.min(view.bottom-36,y+(y>view.top+54?-46:14)));
      badge.style.transform='translate3d('+bx+'px,'+by+'px,0)';
      line.style.visibility=plan?'visible':'hidden';
      if(plan)line.style.transform='translate3d('+left+'px,'+(top-1)+'px,0)';
    }
    function schedule(){if(drag&&!frame)frame=requestAnimationFrame(paint);}
    function stop(){
      resize?.disconnect();
      controller.abort();cancelAnimationFrame(frame);
      if(drag){
        drag.line.remove();drag.badge.remove();drag=undefined;
        block!.classList.remove('block-drag-source');
        hooks.end();
      }
      if(grip!.hasPointerCapture(pointer))grip!.releasePointerCapture(pointer);
    }
    grip.addEventListener('pointermove',e=>{
      if(e.pointerId!==pointer)return;
      x=e.clientX;y=e.clientY;
      if(!drag){
        if(Math.hypot(x-event.clientX,y-event.clientY)<5)return;
        suppress=grip;
        if(!valid()||!(drag=start()))return stop();
      }
      e.stopPropagation();schedule();
    },{signal});
    grip.addEventListener('pointerup',e=>{
      if(e.pointerId!==pointer)return;
      x=e.clientX;y=e.clientY;
      const position=drag&&valid()?locate(drag):undefined;
      stop();
      if(position?.plan)hooks.commit(sourceId,position.plan,position.top);
    },{signal});
    // A replaced sheet loses capture on the document, not the removed button.
    for(const name of ['pointercancel','lostpointercapture'] as const)
      document.addEventListener(name,e=>{if(e.pointerId===pointer)stop();},{signal,capture:true});
    window.addEventListener('keydown',e=>{
      if(e.key!=='Escape')return;
      e.preventDefault();e.stopPropagation();suppress=grip;stop();
    },{signal,capture:true});
    window.addEventListener('blur',stop,{signal});
    window.addEventListener('resize',stop,{signal});
    viewport.addEventListener('scroll',schedule,{passive:true,signal});
  });
}
