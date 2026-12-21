// Panel changes are not zoom commands. Preserve the paper's screen origin,
// except where the new viewport hides the item being edited.
type Horizontal = {left:number;right:number};

// Only geometry can wait. A new selection may dock the toolbar or need focus
// before the next paint, so never retain a node or its rectangle in the queue.
export function paperToolFrame(place:()=>void,clock:Pick<Window,'requestAnimationFrame'|'cancelAnimationFrame'>=window){
  let pending:number|undefined;
  function cancel(){
    if(pending===undefined)return;
    clock.cancelAnimationFrame(pending);
    pending=undefined;
  }
  return {
    request(){
      if(pending!==undefined)return;
      pending=clock.requestAnimationFrame(()=>{
        pending=undefined;
        place();
      });
    },
    flush(){
      if(pending===undefined)return;
      cancel();
      place();
    },
    cancel
  };
}

export function dockShift(view:Horizontal,previous:Horizontal,selection?:Horizontal){
  if(!selection || selection.right<=previous.left || selection.left>=previous.right)return 0;
  const left=Math.max(previous.left,selection.left),right=Math.min(previous.right,selection.right);
  if(right-left<=view.right-view.left){
    if(left<view.left)return view.left-left;
    if(right>view.right)return view.right-right;
  }else if(right<=view.left || left>=view.right){
    return (view.left+view.right-left-right)/2;
  }
  return 0;
}

// A shift to reveal an edit is temporary. Scrolling horizontally or choosing
// a new zoom establishes a new origin instead of replaying an old correction.
const origins=new WeakMap<HTMLElement,{home:number;applied:number}>();

export function dockLeft(view:Horizontal,before:Horizontal,current:number,home:number,active?:Horizontal){
  const delta=home-current;
  const translate=(box:Horizontal)=>({left:box.left+delta,right:box.right+delta});
  return home+dockShift(view,translate(before),active&&translate(active));
}

export function resetDockOrigin(paper:HTMLElement){
  origins.delete(paper);
  paper.style.removeProperty('min-width');
  paper.style.removeProperty('margin-inline-start');
  paper.style.removeProperty('margin-inline-end');
}

function edges(viewport:HTMLElement){
  const view=viewport.getBoundingClientRect(),css=getComputedStyle(viewport);
  const left=view.left+viewport.clientLeft+parseFloat(css.paddingLeft);
  const right=view.left+viewport.clientLeft+viewport.clientWidth-parseFloat(css.paddingRight);
  return {left,right,top:view.top,bottom:view.top+viewport.clientHeight,
    end:view.right-parseFloat(css.borderRightWidth)-parseFloat(css.paddingRight)};
}

function editTarget(paper:HTMLElement,selected?:HTMLElement){
  const selection=paper.ownerDocument.getSelection();
  const node=selection?.focusNode;
  if(node&&selection&&selected?.contains(node)&&node.parentElement?.closest('[contenteditable=true]')){
    // Work on a separate range. Changing the editor selection breaks composition.
    const point=paper.ownerDocument.createRange();
    point.setStart(node,selection.focusOffset);
    point.collapse(true);
    const caret=point.getBoundingClientRect();
    if(caret.height)return {left:caret.left-10,right:caret.right+10,top:caret.top,bottom:caret.bottom};
  }
  return selected?.getBoundingClientRect();
}

export function captureDockOrigin(paper:HTMLElement,selected:HTMLElement|undefined,lockZoom:()=>void){
  const viewport=paper.parentElement!,before=edges(viewport),origin=paper.getBoundingClientRect();
  const prior=origins.get(paper);
  const home=prior&&Math.abs(prior.applied-origin.left)<1?prior.home:origin.left;
  const box=editTarget(paper,selected);
  const active=box&&box.right>box.left&&box.bottom>before.top&&box.top<before.bottom?box:undefined;
  return ()=>{
    const after=edges(viewport);
    if(before.left===after.left&&before.right===after.right)return;
    lockZoom();
    // Freeze the strip width so auto-centred pages don't move when space opens.
    paper.style.minWidth=origin.width+'px';
    const left=dockLeft(after,before,origin.left,home,active);
    const offset=left-after.left;
    paper.style.marginInlineStart=Math.max(0,offset)+'px';
    // Include the scrollbar gutter in the scroll range. Otherwise Chrome
    // clamps scrollLeft when the left drawer opens or the right one closes.
    paper.style.marginInlineEnd=(offset<0?Math.max(0,after.end-left-origin.width):0)+'px';
    viewport.scrollLeft=Math.max(0,-offset);
    const applied=paper.getBoundingClientRect();
    origins.set(paper,{home,applied:applied.left});
    viewport.scrollTop+=applied.top-origin.top;
  };
}
