// Editing surface only. Keep layout estimates, never detached controls, outside the window.
export const rowThreshold=48;

export class RowHeights {
  private deltas:Float64Array;
  private scale=1;
  constructor(readonly count:number,private estimate:number){
    this.deltas=new Float64Array(count+1);
  }
  rescale(estimate:number,ratio:number){
    this.estimate=estimate;
    this.scale*=ratio;
  }
  top(index:number){
    let y=0;
    for(let i=index;i>0;i-=i&-i)y+=this.deltas[i];
    return index*this.estimate+y*this.scale;
  }
  measure(index:number,height:number){
    if(!(height>0))return false;
    const delta=height-(this.top(index+1)-this.top(index));
    if(Math.abs(delta)<0.001)return false;
    for(let i=index+1;i<=this.count;i+=i&-i)this.deltas[i]+=delta/this.scale;
    return true;
  }
  at(y:number){
    let lo=0,hi=this.count;
    while(lo<hi){
      const i=(lo+hi)>>>1;
      if(this.top(i+1)>y)hi=i;else lo=i+1;
    }
    return lo;
  }
  range(start:number,end:number,extra:number){
    if(end<=0||start>=this.top(this.count))return [0,0];
    return [Math.max(0,this.at(start)-extra),Math.min(this.count,this.at(end)+1+extra)];
  }
}

type Refresh=(view:DOMRect,pt:number)=>boolean;

// Observe only shells. One scroll callback serves the visible groups and pinned edits.
export class PaperWindows {
  private hosts=new Map<HTMLElement,Refresh>();
  private scales=new Map<HTMLElement,(pt:number)=>void>();
  private active=new Set<HTMLElement>();
  private frame=0;
  private observer:IntersectionObserver;
  private resize:ResizeObserver;
  private reveal=new WeakMap<object,()=>void>();
  constructor(private viewport:HTMLElement,private point:()=>number){
    this.observer=new IntersectionObserver(entries=>{
      for(const entry of entries){
        const host=entry.target as HTMLElement;
        if(this.hosts.has(host))this.active.add(host);
      }
      this.paint();
    },{root:viewport,rootMargin:'160px 0px'});
    this.resize=new ResizeObserver(this.schedule);
    this.resize.observe(viewport);
    viewport.addEventListener('scroll',this.schedule,{passive:true});
    viewport.addEventListener('focusout',this.schedule);
  }
  register(host:HTMLElement,refresh:Refresh,scale?:(pt:number)=>void){
    this.hosts.set(host,refresh);
    if(scale)this.scales.set(host,scale);
    this.active.add(host);
    this.observer.observe(host);
    this.resize.observe(host);
    this.schedule();
  }
  // The existing zoom handler reads the anchor box synchronously. Resize only
  // numeric spacers here, then choose new rows after it has restored scrollTop.
  zoom(){
    const pt=this.point();
    for(const scale of this.scales.values())scale(pt);
    this.schedule();
  }
  onReveal(item:object,host:HTMLElement,ensure:()=>void){
    this.reveal.set(item,()=>{
      this.active.add(host);
      ensure();
    });
  }
  ensure(item:{parent?:object}){
    for(let key:typeof item|undefined=item;key;key=key.parent){
      const show=this.reveal.get(key);
      if(show){show();break;}
    }
  }
  prune(){
    for(const host of this.hosts.keys())if(!host.isConnected){
      this.observer.unobserve(host);this.resize.unobserve(host);
      this.active.delete(host);this.hosts.delete(host);this.scales.delete(host);
    }
  }
  schedule=()=>{
    if(!this.frame&&this.active.size)this.frame=requestAnimationFrame(this.paint);
  };
  paint=()=>{
    cancelAnimationFrame(this.frame);this.frame=0;
    if(!this.active.size||!this.viewport.clientHeight)return;
    const view=this.viewport.getBoundingClientRect(),pt=this.point();
    for(const host of this.active){
      if(!host.isConnected){this.prune();continue;}
      if(!this.hosts.get(host)!(view,pt))this.active.delete(host);
    }
  };
}

export function inUse(el:HTMLElement){
  const selection=document.getSelection();
  return el.contains(document.activeElement)||!!(selection&&!selection.isCollapsed&&
    (el.contains(selection.anchorNode)||el.contains(selection.focusNode)))||
    el.matches('.paper-row-source,.node-drag-source,:active')||
    !!el.querySelector('[aria-current=true],.ProseMirror,.paper-row-source,.node-drag-source');
}

type RowOptions<T extends object>={
  rows:T[];
  create:(index:number)=>HTMLTableRowElement;
  release:(row:T)=>void;
  estimate:(pt:number)=>number;
  selected:()=>boolean;
  viewport:HTMLElement;
};

export function windowRows<T extends object>(windows:PaperWindows,body:HTMLTableSectionElement,opts:RowOptions<T>){
  const {rows,create,release,estimate,selected,viewport}=opts;
  const table=body.closest('table')!;
  table.dataset.windowed='';
  table.setAttribute('aria-rowcount',String(rows.length));
  table.style.overflowAnchor='none';
  const mounted=new Map<number,HTMLTableRowElement>();
  const heights=new RowHeights(rows.length,estimate(1));
  let scale=1,last=0,zoomed=true;
  const gaps:HTMLTableRowElement[]=[];
  // Reconcile in place. Moving a focused row, even inside the same tbody, breaks IME.
  function reconcile(){
    let start=0,used=0;
    function gap(end:number,before:HTMLTableRowElement|null){
      if(end<=start)return;
      let spacer=gaps[used++];
      if(!spacer){
        spacer=document.createElement('tr');spacer.setAttribute('aria-hidden','true');
        spacer.style.pointerEvents='none';gaps.push(spacer);
      }
      // Empty rows do not paint the outer half of the collapsed table border.
      const height=(heights.top(end)-heights.top(start)+(start===0 ? .5 : 0)+(end===rows.length ? .5 : 0))+'px';
      if(spacer.style.height!==height)spacer.style.height=height;
      if(spacer.parentNode!==body||spacer.nextSibling!==before)body.insertBefore(spacer,before);
    }
    for(const index of [...mounted.keys()].sort((a,b)=>a-b)){
      const row=mounted.get(index)!;
      gap(index,row);start=index+1;
    }
    gap(rows.length,null);
    while(gaps.length>used)gaps.pop()!.remove();
  }
  function mount(index:number){
    if(mounted.has(index))return false;
    const tr=create(index);
    tr.setAttribute('aria-rowindex',String(index+1));
    let next=rows.length;
    for(const i of mounted.keys())if(i>index&&i<next)next=i;
    body.insertBefore(tr,mounted.get(next)??null);
    mounted.set(index,tr);
    return true;
  }
  function ensure(index:number){
    if(mount(index))reconcile();
  }
  rows.forEach((row,index)=>windows.onReveal(row,table,()=>ensure(index)));
  reconcile();
  function setScale(pt:number){
    if(scale===pt)return;
    heights.rescale(estimate(pt),pt/scale);
    scale=pt;zoomed=true;reconcile();
  }
  windows.register(table,(view,pt)=>{
    setScale(pt);
    const box=table.getBoundingClientRect();
    if(!box.width)return false;
    const rescale=zoomed;
    zoomed=false;
    const y=view.top-box.top,anchor=heights.at(y),before=heights.top(anchor);
    const extra=rescale?3:Math.min(10,3+Math.floor(Math.abs(y-last)/100));
    last=y;
    const [start,end]=heights.range(y-160,y+view.height+160,extra);
    let changed=rescale;
    for(const [i,tr] of mounted){
      if(i>=start&&i<end||i===0&&selected()||inUse(tr))continue;
      tr.remove();mounted.delete(i);release(rows[i]);changed=true;
    }
    for(let i=start;i<end;i++)if(mount(i))changed=true;
    // Batch reads after all row writes. No full table scan on scroll or drag.
    let measured=false;
    for(const [i,tr] of mounted)if(heights.measure(i,tr.getBoundingClientRect().height))measured=true;
    if(changed||measured)reconcile();
    if(measured){
      if(!rescale&&y>0)viewport.scrollTop+=heights.top(anchor)-before;
      windows.schedule();
    }
    return start!==end||mounted.size>0||Math.abs(y+view.height)<180;
  },setScale);
  return {ensure,geometry:()=>heights};
}
