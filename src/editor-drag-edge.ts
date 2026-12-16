type Bounds={top:number;bottom:number};

// Scroll before painting the indicator. A pointerup may run before another frame.
export function scrollDragEdge(viewport:HTMLElement,view:Bounds,y:number,start:number,end:number,step:number){
  const zone=34;
  const dy=y>=view.top-zone&&y<view.top+zone&&start<view.top?-step:
    y<=view.bottom+zone&&y>view.bottom-zone&&end>view.bottom?step:0;
  if(!dy)return 0;
  const before=viewport.scrollTop;
  viewport.scrollTop=before+dy;
  return viewport.scrollTop-before;
}

// The nearest boundary may still be just outside the paper. In that case
// use the other side of the item, but never invent a gap inside a tall item.
export function visibleGap(gap:number,first:number,count:number,top:(i:number)=>number,view:Bounds){
  const y=top(gap);
  if(y<view.top)gap++;
  else if(y>view.bottom)gap--;
  if(gap<first||gap>count)return;
  const edge=top(gap);
  return edge>=view.top&&edge<=view.bottom?gap:undefined;
}

// Removing a source above the gap makes the trailing edge land on the line.
// Rebuilding a virtual table can discard height estimates above that line.
export function droppedTop(line:number,height:number,down:boolean,view:Bounds){
  const top=line-(down?height:0);
  return height>view.bottom-view.top?top:Math.max(view.top,Math.min(top,view.bottom-height));
}
