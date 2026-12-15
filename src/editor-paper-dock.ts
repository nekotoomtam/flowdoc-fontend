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

export function resetDockOrigin(paper:HTMLElement){
  paper.style.removeProperty('min-width');
  paper.style.removeProperty('margin-inline-start');
}

function edges(viewport:HTMLElement){
  const view=viewport.getBoundingClientRect(),css=getComputedStyle(viewport);
  const left=view.left+viewport.clientLeft;
  return {left:left+parseFloat(css.paddingLeft),right:left+viewport.clientWidth-parseFloat(css.paddingRight),
    top:view.top,bottom:view.top+viewport.clientHeight};
}

export function captureDockOrigin(paper:HTMLElement,selected:HTMLElement|undefined,lockZoom:()=>void){
  const viewport=paper.parentElement!,before=edges(viewport),origin=paper.getBoundingClientRect();
  const box=selected?.getBoundingClientRect();
  const active=box&&box.width&&box.height&&box.bottom>before.top&&box.top<before.bottom?box:undefined;
  return ()=>{
    const after=edges(viewport);
    if(before.left===after.left&&before.right===after.right)return;
    lockZoom();
    // Freeze the strip width so auto-centred pages don't move when space opens.
    paper.style.minWidth=origin.width+'px';
    const offset=origin.left+dockShift(after,before,active)-after.left;
    paper.style.marginInlineStart=Math.max(0,offset)+'px';
    viewport.scrollLeft=Math.max(0,-offset);
    viewport.scrollTop+=paper.getBoundingClientRect().top-origin.top;
  };
}
