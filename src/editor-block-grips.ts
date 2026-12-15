type Plan={index:number;gap:number;target:string;delta:1|-1};
type Hooks={
  viewport:HTMLElement;
  current:()=>object|undefined;
  targets:(id:string)=>ReadonlyMap<string,-1|1>;
  begin:()=>void;
  end:()=>void;
  commit:(id:string,plan:Plan)=>void;
};

// The insertion line belongs to the list of direct siblings, even over a cell
// or one lane of a columns node. Both gaps next to the source are a no-op.
export function blockDestination(ids:string[],midpoints:number[],source:number,y:number,
  allowed:ReadonlyMap<string,-1|1>):Plan|undefined{
  let lo=0,hi=midpoints.length;
  while(lo<hi){
    const mid=(lo+hi)>>>1;
    if(y<midpoints[mid])hi=mid;
    else lo=mid+1;
  }
  const index=lo>source?lo-1:lo;
  if(index===source||source<0||source>=ids.length)return;
  const target=ids[index],delta=index>source?1:-1;
  if(allowed.get(target)===delta)return {index,gap:lo,target,delta};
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
      const boxes=peers.map(el=>el.getBoundingClientRect());
      const first=boxes[0],last=boxes[boxes.length-1];
      const tops=boxes.map(r=>r.top);
      tops.push(last.bottom);
      const midpoints=boxes.map(r=>r.top+r.height/2);
      const line=document.createElement('div'),badge=document.createElement('div');
      line.className='block-drop-line';badge.className='block-drag-label';
      line.setAttribute('aria-hidden','true');badge.setAttribute('aria-hidden','true');
      const label=document.createTextNode('');
      badge.append(label);
      line.style.width=first.width+'px';
      block!.classList.add('block-drag-source');
      document.body.append(line,badge);
      return {line,badge,label,ids,from,allowed,tops,midpoints,first,last,
        scrollX:viewport.scrollLeft,scrollY:viewport.scrollTop,view:viewport.getBoundingClientRect()};
    }
    function locate(d:NonNullable<typeof drag>){
      const {view,first,last,tops,ids,midpoints,from,allowed}=d;
      const dx=viewport.scrollLeft-d.scrollX,dy=viewport.scrollTop-d.scrollY;
      const inside=x>=Math.max(view.left,first.left-dx-65)&&x<=Math.min(view.right,first.right-dx+8)
        &&y>=view.top&&y<=view.bottom&&y+dy>=first.top-12&&y+dy<=last.bottom+12;
      const plan=inside?blockDestination(ids,midpoints,from,y+dy,allowed):undefined;
      return {inside,plan,left:first.left-dx,dy,top:plan?tops[plan.gap]-dy:0};
    }
    function paint(){
      frame=0;
      if(!drag||!valid())return stop();
      const {line,badge,label,from,first,last,view}=drag;
      const {inside,plan,left,dy,top}=locate(drag);
      const title=grip!.getAttribute('data-block-grip')!;
      const caption=plan?title+' · '+(from+1)+' → '+(plan.index+1):inside?title:'วางในส่วนเดิม';
      if(label.data!==caption)label.data=caption;
      badge.toggleAttribute('data-outside',!inside);
      const bx=Math.max(view.left+4,Math.min(view.right-160,left+12));
      const by=Math.max(view.top+4,Math.min(view.bottom-36,y+(y>view.top+54?-46:14)));
      badge.style.transform='translate3d('+bx+'px,'+by+'px,0)';
      line.style.visibility=plan&&top>=view.top&&top<=view.bottom?'visible':'hidden';
      if(plan)line.style.transform='translate3d('+left+'px,'+(top-1)+'px,0)';
      const step=y<view.top+34?-14:y>view.bottom-34?14:0;
      if(inside&&step&&(step<0?first.top-dy<view.top:last.bottom-dy>view.bottom)){
        const old=viewport.scrollTop;
        viewport.scrollTop+=step;
        if(old!==viewport.scrollTop)schedule();
      }
    }
    function schedule(){if(drag&&!frame)frame=requestAnimationFrame(paint);}
    function stop(){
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
      const plan=position&&drag&&position.top>=drag.view.top&&position.top<=drag.view.bottom?position.plan:undefined;
      stop();
      if(plan)hooks.commit(sourceId,plan);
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
