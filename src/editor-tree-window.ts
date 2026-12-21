import {RowHeights} from './editor-paper-window';

// The selected path can be far from the current scroll position. Mount its
// ancestor in each large list before measuring or scrolling the selection.
type Link={parent?:Link;rowIndex?:number};
export function branchIndex<T extends Link>(items:T[],wanted?:T){
  while(wanted&&wanted.parent!==items[0]?.parent)wanted=wanted.parent as T|undefined;
  if(!wanted)return -1;
  const i=wanted.rowIndex;
  return i!==undefined&&items[i]===wanted?i:items.indexOf(wanted);
}

type Branch={
  paint:(top:number,bottom:number)=>void;
  ensure:(index:number)=>void;
};

export class TreeWindows {
  private branches=new Map<HTMLUListElement,Branch>();
  private frame=0;
  private size:ResizeObserver;
  constructor(private panel:HTMLElement,private tree:HTMLElement,private release:(el:HTMLElement)=>void){
    this.size=new ResizeObserver(this.schedule);
    this.size.observe(panel);
    panel.addEventListener('scroll',this.schedule,{capture:true,passive:true});
    tree.addEventListener('focusout',this.schedule);
    // Tab from a pinned control must reach its logical neighbour even if the
    // user scrolled to another part of the tree without moving keyboard focus.
    tree.addEventListener('keydown',event=>{
      if(event.key!=='Tab'||!(event.target instanceof Element))return;
      let row=event.target.closest<HTMLElement>('li[aria-posinset]');
      while(row){
        const branch=row.parentElement as HTMLUListElement;
        this.branches.get(branch)?.ensure(Number(row.getAttribute('aria-posinset'))-(event.shiftKey?2:0));
        row=branch.closest('li[aria-posinset]');
      }
    });
  }
  schedule=()=>{
    if(this.branches.size&&!this.frame)this.frame=requestAnimationFrame(this.paint);
  };
  prune(){
    for(const list of this.branches.keys())if(!this.tree.contains(list)){
      this.size.unobserve(list);
      this.branches.delete(list);
    }
  }
  paint=()=>{
    cancelAnimationFrame(this.frame);this.frame=0;
    if(!this.branches.size)return;
    this.prune();
    const outer=this.panel.getBoundingClientRect(),inner=this.tree.getBoundingClientRect();
    const top=Math.max(outer.top,inner.top),bottom=Math.min(outer.bottom,inner.bottom);
    if(bottom<=top)return;
    for(const [list,branch] of this.branches)if(list.isConnected)branch.paint(top,bottom);
    this.prune();
  };
  mount(list:HTMLUListElement,count:number,seed:number,create:(index:number)=>HTMLLIElement){
    const rows=new Map<number,HTMLLIElement>();
    const gaps:HTMLLIElement[]=[];
    // First estimate only. Use the actual row height once the panel is visible.
    const heights=new RowHeights(count,29.25);
    let calibrated=false;
    list.style.overflowAnchor='none';
    list.dataset.treeWindow=String(count);
    function placeGaps(){
      let start=0,used=0;
      function gap(end:number,ref:HTMLLIElement|null){
        if(end<=start)return;
        let spacer=gaps[used++];
        if(!spacer){
          spacer=document.createElement('li');
          spacer.setAttribute('aria-hidden','true');
          spacer.style.pointerEvents='none';
          gaps.push(spacer);
        }
        spacer.style.height=(heights.top(end)-heights.top(start))+'px';
        if(spacer.parentNode!==list||spacer.nextSibling!==ref)list.insertBefore(spacer,ref);
      }
      for(const i of [...rows.keys()].sort((a,b)=>a-b)){
        gap(i,rows.get(i)!);
        start=i+1;
      }
      gap(count,null);
      while(gaps.length>used)gaps.pop()!.remove();
    }
    function add(index:number){
      if(index<0||index>=count||rows.has(index))return false;
      const row=create(index);
      row.setAttribute('aria-posinset',String(index+1));
      row.setAttribute('aria-setsize',String(count));
      let next=count;
      for(const i of rows.keys())if(index<i&&i<next)next=i;
      list.insertBefore(row,rows.get(next)??null);
      rows.set(index,row);
      return true;
    }
    const paint=(top:number,bottom:number)=>{
      const box=list.getBoundingClientRect();
      if(!box.width)return;
      const y=top-box.top;
      const [from,to]=heights.range(y,bottom-box.top,3);
      let changed=false;
      for(const [i,row] of rows){
        if(i>=from&&i<to||row.contains(document.activeElement)||row.querySelector('[aria-current=true]'))continue;
        this.release(row);row.remove();rows.delete(i);changed=true;
      }
      for(let i=from;i<to;i++)if(add(i))changed=true;
      const anchor=heights.at(y),before=heights.top(anchor);
      let measured=false;
      for(const [i,row] of rows){
        if(!calibrated){
          const base=row.firstElementChild!.getBoundingClientRect().height;
          if(base>0){heights.rescale(base,1);calibrated=measured=true;}
        }
        if(heights.measure(i,row.getBoundingClientRect().height))measured=true;
      }
      if(changed||measured)placeGaps();
      if(measured){
        const delta=heights.top(anchor)-before;
        if(delta&&y>0&&anchor<count){
          const scroller=this.tree.scrollHeight>this.tree.clientHeight?this.tree:this.panel;
          scroller.scrollTop+=delta;
        }
        this.schedule();
      }
    };
    this.branches.set(list,{paint,ensure(index){if(add(index))placeGaps();}});
    add(seed);
    placeGaps();
    this.size.observe(list);
    this.schedule();
  }
}
