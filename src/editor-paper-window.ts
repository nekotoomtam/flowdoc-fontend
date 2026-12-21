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
  // Shift only the affected interval. Read each neighbour before overwriting
  // it so estimated and measured heights travel with the same row IDs.
  move(from:number,to:number){
    const height=(i:number)=>this.top(i+1)-this.top(i);
    const moved=height(from),step=from<to?1:-1;
    for(let i=from;i!==to;i+=step)this.measure(i,height(i+step));
    this.measure(to,moved);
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
type PageShell={host:HTMLElement;mounted:()=>boolean};
const pageMargin=160;

// IntersectionObserver may deliver the new shells after the next paint.
// Find them before painting, even after a scrollbar jump past every active page.
export function includePages(pages:PageShell[],view:DOMRect,active:Set<HTMLElement>){
  let lo=0,hi=pages.length;
  while(lo<hi){
    const mid=(lo+hi)>>>1;
    if(pages[mid].host.getBoundingClientRect().bottom<view.top-pageMargin)lo=mid+1;
    else hi=mid;
  }
  let anchor:{host:HTMLElement;top:number}|undefined,first:typeof anchor;
  for(let i=lo;i<pages.length;i++){
    const {host,mounted}=pages[i],{top,bottom}=host.getBoundingClientRect();
    if(top>view.bottom+pageMargin)break;
    active.add(host);
    if(bottom<=view.top||top>=view.bottom)continue;
    // Keep previously visible content in place when a taller page appears above it.
    if(!anchor&&mounted())anchor={host,top};
    first??={host,top};
  }
  return anchor??first;
}

export class PaperWindows {
  private pages:PageShell[]=[];
  private hosts=new Map<HTMLElement,Refresh>();
  private scales=new Map<HTMLElement,(pt:number)=>void>();
  private active=new Set<HTMLElement>();
  private frame=0;
  private observer:IntersectionObserver;
  private resize:ResizeObserver;
  private reveal=new WeakMap<object,(anchor:boolean)=>void>();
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
    // A scroll event can already have a pending animation frame. Fill distant
    // page shells now so that frame cannot expose an empty page after a jump.
    viewport.addEventListener('scroll',()=>this.pages.length?this.paint():this.schedule(),{passive:true});
    viewport.addEventListener('focusout',this.schedule);
  }
  registerPage(host:HTMLElement,mounted:()=>boolean,refresh:Refresh){
    this.pages.push({host,mounted});
    this.register(host,refresh);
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
  onReveal(item:object,host:HTMLElement,ensure:(anchor:boolean)=>void){
    this.reveal.set(item,anchor=>{
      this.active.add(host);
      ensure(anchor);
    });
  }
  ensure(item:{parent?:object},anchor=false){
    for(let key:typeof item|undefined=item;key;key=key.parent){
      const show=this.reveal.get(key);
      if(show){show(anchor);break;}
    }
  }
  prune(){
    // Section edits may splice replacement sheets ahead of previously registered ones.
    this.pages=this.pages.filter(p=>p.host.isConnected).sort((a,b)=>{
      if(a.host===b.host)return 0;
      return a.host.compareDocumentPosition(b.host)&Node.DOCUMENT_POSITION_FOLLOWING?-1:1;
    });
    for(const host of this.hosts.keys())if(!host.isConnected){
      this.observer.unobserve(host);this.resize.unobserve(host);
      this.active.delete(host);this.hosts.delete(host);this.scales.delete(host);
    }
  }
  schedule=()=>{
    if(!this.frame&&(this.active.size||this.pages.length))this.frame=requestAnimationFrame(this.paint);
  };
  paint=()=>{
    cancelAnimationFrame(this.frame);this.frame=0;
    if(!(this.active.size||this.pages.length)||!this.viewport.clientHeight)return;
    const view=this.viewport.getBoundingClientRect(),pt=this.point();
    const anchor=includePages(this.pages,view,this.active);
    for(const host of this.active){
      if(!host.isConnected){this.prune();continue;}
      if(!this.hosts.get(host)!(view,pt))this.active.delete(host);
    }
    if(anchor?.host.isConnected){
      const delta=anchor.host.getBoundingClientRect().top-anchor.top;
      if(Math.abs(delta)>=.5){
        this.viewport.scrollTop+=delta;
        this.schedule();
      }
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

// The authored row number is one-based. Gaps in the DOM do not count as rows.
export function tabNeighbour(event:KeyboardEvent,row:number,count:number){
  if(event.key!=='Tab'||event.defaultPrevented||event.isComposing||
     event.altKey||event.ctrlKey||event.metaKey||!Number.isInteger(row)||row<1||row>count)return;
  const next=event.shiftKey?row-2:row;
  return next>=0&&next<count?next:undefined;
}

// On an explicit jump, new measurements inside the viewport can push the
// requested row past its bottom. Ordinary scrolling still pins the top edge.
export function rowAnchor(heights:RowHeights,y:number,height:number,requested?:number){
  if(requested!==undefined&&heights.top(requested)<y+height&&heights.top(requested+1)>y)return requested;
  return heights.at(y);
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
  let requested:number|undefined;
  function ensure(index:number){
    if(mount(index))reconcile();
  }
  // A focused row stays mounted when scrolled away. Restore its neighbour
  // before the browser walks the tab order, leaving native focus and IME intact.
  body.addEventListener('keydown',event=>{
    if(event.key!=='Tab'||!(event.target instanceof Element))return;
    const tr=event.target.closest<HTMLTableRowElement>('tr[data-authored-row]');
    if(tr?.parentElement!==body)return;
    const next=tabNeighbour(event,Number(tr.dataset.authoredRow),rows.length);
    if(next===undefined||mounted.has(next))return;
    ensure(next);
    windows.schedule();
  });
  function bind(row:T,index:number){
    windows.onReveal(row,table,anchor=>{
      ensure(index);
      if(anchor)requested=index;
    });
  }
  rows.forEach(bind);
  function move(from:number,to:number,update:(row:T,index:number,tr?:HTMLTableRowElement)=>void){
    const lo=Math.min(from,to),hi=Math.max(from,to);
    const indexAfter=(i:number)=>i===from?to:i<lo||i>hi?i:i+(from<to?-1:1);
    const source=mounted.get(from);
    const shifted=[...mounted].filter(([i])=>i>=lo&&i<=hi);
    for(const [i] of shifted)mounted.delete(i);
    for(const [i,tr] of shifted)mounted.set(indexAfter(i),tr);
    heights.move(from,to);
    rows.splice(to,0,...rows.splice(from,1));
    if(requested!==undefined)requested=indexAfter(requested);
    for(let i=lo;i<=hi;i++){
      const tr=mounted.get(i);
      if(tr){
        tr.dataset.authoredRow=String(i+1);
        tr.setAttribute('aria-rowindex',String(i+1));
      }
      update(rows[i],i,tr);
      bind(rows[i],i);
    }
    if(source){
      let next=rows.length;
      for(const i of mounted.keys())if(i>to&&i<next)next=i;
      body.insertBefore(source,mounted.get(next)??null);
    }
    reconcile();
  }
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
    const y=view.top-box.top,anchor=rowAnchor(heights,y,view.height,requested),before=heights.top(anchor);
    requested=undefined;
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
  return {ensure,move,geometry:()=>heights};
}
