// Map between the current input and the last snapshot visible on the paper.
// Positions in a change that has not been laid out yet share its visible edge.
export function paperOffsetMap(rendered,input,run){
  if(run&&advancesPaperEdit(run,rendered,input)){
    const paintedEnd=rendered.length-run.suffix.length,inputEnd=input.length-run.suffix.length;
    const edge=Math.min(paintedEnd,inputEnd);
    const map=(offset,fromEnd,toEnd)=>offset<=edge?offset:offset>=fromEnd?toEnd+offset-fromEnd:edge;
    return {toPaper:offset=>map(offset,inputEnd,paintedEnd),toInput:offset=>map(offset,paintedEnd,inputEnd)};
  }
  let prefix=0,suffix=0;
  const limit=Math.min(rendered.length,input.length);
  while(prefix<limit&&rendered[prefix]===input[prefix])prefix++;
  while(suffix<limit-prefix&&rendered[rendered.length-1-suffix]===input[input.length-1-suffix])suffix++;
  const renderedEnd=rendered.length-suffix,inputEnd=input.length-suffix;
  const map=(offset,fromEnd,toEnd)=>offset<=prefix?offset:offset>=fromEnd?toEnd+offset-fromEnd:prefix;
  return {
    toPaper:offset=>map(offset,inputEnd,renderedEnd),
    toInput:offset=>map(offset,renderedEnd,inputEnd),
  };
}

export function recordPaperEdit(run,type,before,offset,after,caret){
  const change=after.length-before.length;
  if(caret!==offset+change)return;
  const inserted=type==='insertText'&&change>0&&after.slice(0,offset)+after.slice(caret)===before;
  const deleted=type==='deleteContentBackward'&&change<0&&before.slice(0,caret)+before.slice(offset)===after;
  if(!inserted&&!deleted)return;
  if(run&&run.type===type&&run.value===before&&run.caret===offset){
    run.value=after;run.caret=caret;
    return run;
  }
  return {type,head:before.slice(0,offset),suffix:before.slice(offset),value:after,caret};
}

export function advancesPaperEdit(run,before,after){
  const {head,suffix,type}=run;
  if(!before.endsWith(suffix)||!after.endsWith(suffix))return false;
  const old=before.slice(0,before.length-suffix.length),next=after.slice(0,after.length-suffix.length);
  return type==='insertText'?old.startsWith(head)&&next.length>old.length&&next.startsWith(old):
    head.startsWith(old)&&next.length<old.length&&old.startsWith(next);
}

// The visible box may enclose the short last line, provided it stays within
// the text column and contains no other content of the document.
export function paperFieldBox(boxes,neighbors){
  if(boxes.length===1)return boxes[0];
  const lines=[...boxes].sort((a,b)=>a.yPt-b.yPt);
  const right=box=>box.xPt+box.widthPt,bottom=box=>box.yPt+box.heightPt;
  const epsilon=0.002;
  for(let i=1;i<lines.length;i++){
    const before=lines[i-1],after=lines[i];
    if(after.yPt<=before.yPt||after.yPt-bottom(before)>Math.min(before.heightPt,after.heightPt)/2||
        Math.min(right(before),right(after))-Math.max(before.xPt,after.xPt)<=epsilon)return;
  }
  const xPt=Math.min(...lines.map(box=>box.xPt)),yPt=lines[0].yPt;
  const xEnd=Math.max(...lines.map(right)),yEnd=Math.max(...lines.map(bottom));
  if(neighbors.some(box=>Math.min(xEnd,right(box))-Math.max(xPt,box.xPt)>epsilon&&
    Math.min(yEnd,bottom(box))-Math.max(yPt,box.yPt)>epsilon))return;
  return {xPt,yPt,widthPt:xEnd-xPt,heightPt:yEnd-yPt};
}

// Reserve room for live input, starting at its measured text position.
export function paperFieldRoom(field,frame,obstacles,pageHeightPt){
  const right=field.xPt+field.widthPt,bottom=field.yPt+field.heightPt;
  const margin=frame?.outline ? .25 : 1;
  const framed=frame&&field.xPt>=frame.xPt-.5&&field.yPt>=frame.yPt-.5&&
    field.xPt<frame.xPt+frame.widthPt-margin&&field.yPt<frame.yPt+frame.heightPt-margin;
  const xPt=framed?Math.max(field.xPt,frame.xPt+margin):field.xPt;
  const yPt=framed?Math.max(field.yPt,frame.yPt+margin):field.yPt;
  const limitX=framed?frame.xPt+frame.widthPt-margin:right;
  const limitY=framed?frame.yPt+frame.heightPt-margin:pageHeightPt;
  let xEnd=limitX,yEnd=limitY;
  for(const other of obstacles){
    if(other.xPt>=right-.01&&other.yPt<bottom&&other.yPt+other.heightPt>yPt)
      xEnd=Math.min(xEnd,other.xPt-.5);
  }
  xEnd=Math.max(Math.min(right,limitX),xEnd);
  for(const other of obstacles){
    if(other.yPt+other.heightPt>bottom+.01&&other.xPt<xEnd&&other.xPt+other.widthPt>xPt)
      yEnd=Math.min(yEnd,other.yPt-.5);
  }
  yEnd=Math.max(framed?Math.min(bottom,limitY):bottom,yEnd);
  return {xPt,yPt,widthPt:Math.max(0,xEnd-xPt),heightPt:Math.max(0,yEnd-yPt)};
}

// Build one contour from measured line spans. Draw only exposed edges at the
// join so wrapped lines keep their actual widths without a border between them.
export function paperFieldShape(boxes){
  const round=value=>Math.round(value*1000)/1000;
  const sorted=values=>[...new Set(values)].sort((a,b)=>a-b);
  const rects=boxes.map(({xPt,yPt,widthPt,heightPt})=>[round(xPt),round(yPt),round(xPt+widthPt),round(yPt+heightPt)])
    .filter(([left,top,right,bottom])=>right>left&&bottom>top);
  const rows=[...rects].sort((a,b)=>a[1]-b[1]);
  for(let i=1;i<rows.length;i++){
    const [x,y,right,bottom]=rows[i], [previousX,previousY,previousRight,previousBottom]=rows[i-1];
    const gap=y-previousBottom,sharedLeft=Math.max(x,previousX),sharedRight=Math.min(right,previousRight);
    if(gap>0&&gap<=Math.min(bottom-y,previousBottom-previousY)/2&&sharedLeft<sharedRight){
      rects.push([sharedLeft,previousBottom,sharedRight,y]);
    }
  }
  const levels=sorted(rects.flatMap(([,top,,bottom])=>[top,bottom]));
  const covered=(intervals,x)=>intervals.some(([left,right])=>left<=x&&x<right);
  let fill='',outline='',previous=[];
  for(const [i,top] of levels.entries()){
    const bottom=levels[i+1],spans=[];
    if(bottom!==undefined){
      for(const [left,,right] of rects.filter(([,y,,end])=>y<=top&&end>=bottom).sort((a,b)=>a[0]-b[0])){
        const last=spans.at(-1);
        if(last&&left<=last[1])last[1]=Math.max(last[1],right);
        else spans.push([left,right]);
      }
    }
    const edges=sorted([...previous,...spans].flat());
    for(let edge=0;edge<edges.length-1;edge++){
      const left=edges[edge],right=edges[edge+1];
      if(covered(previous,left)!==covered(spans,left))outline+=`M${left} ${top}H${right}`;
    }
    for(const [left,right] of spans){
      fill+=`M${left} ${top}H${right}V${bottom}H${left}Z`;
      outline+=`M${left} ${top}V${bottom}M${right} ${top}V${bottom}`;
    }
    previous=spans;
  }
  return {fill,outline};
}

export function paperCaretStops(edit,lineWidth){
  if(edit.blank)return [[0,edit.start]];
  const offsets=new Set(),stops=[];
  for(const [x,start] of edit.clusters){
    if(offsets.has(start))continue;
    offsets.add(start);stops.push([x,start]);
  }
  if(!offsets.has(edit.end))stops.push([lineWidth,edit.end]);
  return stops;
}

// A soft wrap shares one input offset between the end of one row and the start of the next.
export function paperCaretLine(lines,offset,pageIndex,affinity){
  const matching=lines.filter(({edit})=>edit.start<=offset&&offset<=edit.end);
  const pick=candidates=>candidates.find(({edit})=>edit.start<offset&&offset<edit.end)
    ??candidates.find(({edit})=>affinity==='before'?edit.end===offset:edit.start===offset)
    ??candidates[0];
  return pick(matching.filter(line=>line.pageIndex===pageIndex))??pick(matching)
    ??lines.find(line=>line.edit.start>offset)??lines.at(-1);
}
