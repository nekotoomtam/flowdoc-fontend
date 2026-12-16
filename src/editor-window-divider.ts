import {nodeAt,replaceWindowNode} from './editor-fragment-update';
import {defaultCellPadding,lengthInPoints,plainWindowFloor,refKey,widthFontRevision,windowCellFloor,windowCellMinimum,windowLiteralMinimum,windowWidthContext,
  type Change,type Definition,type DividerLimits,type DocNode,type Ref} from './editor-structure';

// One max tree per measured track. A smaller replacement must also remove
// the old maximum, even when a second equal maximum lives off screen.
class Track {
  readonly dirty=new Set<number>();
  readonly natural:Float64Array;
  constructor(readonly count:number){
    this.natural=new Float64Array(count*2);
  }
  put(row:number,value:number){
    let i=this.count+row;
    this.natural[i]=value;
    while(i>1){
      i>>=1;
      this.natural[i]=Math.max(this.natural[i*2],this.natural[i*2+1]);
    }
  }
}

type LiteralColumn={style:string;runs:(string|{text:string;end:number})[]};
type TextIndex={columns?:(LiteralColumn|undefined)[]};
type OutlineRow={children:{node?:DocNode;children:{type:string;node?:DocNode}[]}[]};

// Piggyback on the existing text-only window eligibility walk. Store string
// references, folding consecutive repeats. No font or layout work at open.
// undefined means not windowable, {} means use the general divider scan.
export function windowTextIndex(table:DocNode,rows:OutlineRow[]):TextIndex|undefined{
  let columns=table.columns?.map(():LiteralColumn|undefined=>({style:'',runs:[]}));
  if(rows.length!==table.rowIds?.length)columns=undefined;
  for(let i=0;i<rows.length;i++){
    const cells=rows[i].children;
    if(cells.length!==columns?.length)columns=undefined;
    for(let col=0;col<cells.length;col++){
      const cell=cells[col],parts=cell.children;
      if(!parts.every(child=>child.type==='text-block'))return;
      if(!columns)continue;
      const p=parts[0]?.node;
      if(cell.node?.type!=='table-cell'||cell.node.props?.padding||parts.length!==1||
         p?.type!=='text-block'||p.props?.outline){
        columns=undefined;
        continue;
      }
      const column=columns[col];
      if(!column)continue;
      const literal=p.children?.[0];
      const style=literal?.textStyleId??p.props?.textStyleId??'';
      if(p.children?.length!==1||literal?.type!=='text'||literal.styleOverride||i&&column.style!==style){
        columns[col]=undefined;
        continue;
      }
      column.style=style;
      const text=literal.text??'',runs=column.runs,last=runs[runs.length-1];
      if(last===text)runs[runs.length-1]={text,end:i+1};
      else if(typeof last==='object'&&last.text===text)last.end=i+1;
      else runs.push(text);
    }
  }
  return {columns};
}

// Keep a structural floor per track, even for an unmeasured growing side.
// Only a change in legacy outline geometry can alter it during typing.
type Entry=TextIndex&{table:DocNode;tracks:Map<number,Track>;floors:Map<number,number>;revision:number;checkedPadding:boolean};
// Never attach mutable measurement state to a definition, its undo snapshots,
// or a serialized document. Only explicitly known immutable changes inherit it.
const active=new WeakMap<Definition,Map<string,Entry>>();

// Called only after plainBodyTable and windowRows have accepted the shape.
export function registerWindowTable(def:Definition,at:Ref,table:DocNode,index?:TextIndex){
  const tables=active.get(def)??new Map<string,Entry>();
  const floors=new Map<number,number>();
  const columns=index?.columns;
  if(columns&&table.columns!.every(c=>c.width&&lengthInPoints(c.width)>2*defaultCellPadding)){
    for(let i=0;i<columns.length;i++)floors.set(i,plainWindowFloor);
  }
  tables.set(refKey(at),{table,columns:floors.size?columns:undefined,tracks:new Map(),floors,revision:widthFontRevision(),checkedPadding:floors.size>0});
  active.set(def,tables);
}

export function windowGrid(def:Definition,at:Ref){
  const entry=active.get(def)?.get(refKey(at));
  if(!entry)return;
  const section=def.sections.find(s=>s.id===at.sectionId),fragment=section?.source.fragment;
  const table=entry.table;
  if(!section||!fragment||nodeAt(fragment,table.id)!==table)return;
  if(entry.revision!==widthFontRevision()){
    entry.tracks.clear();
    entry.revision=widthFontRevision();
  }
  return {entry,section,fragment,table};
}

function transfer(source:Definition,next:Definition){
  const tables=active.get(source);
  if(!tables)return;
  active.delete(source);
  active.set(next,tables);
}

// stageTypedRuns replaces one literal paragraph, preserving the row and cell IDs.
// A stale owner hint discards the measurements rather than trusting its coordinates.
export function editedWindowCell(source:Definition,next:Definition,at:Ref,rowIndex:number,cellId:string,paragraphId:string){
  const grid=windowGrid(source,at);
  if(!grid)return;
  const row=nodeAt(grid.fragment,grid.table.rowIds![rowIndex]);
  const column=row?.cellIds?.indexOf(cellId)??-1;
  const cell=nodeAt(grid.fragment,cellId);
  if(column<0||!cell?.childIds?.includes(paragraphId))return;
  if(nodeAt(grid.fragment,paragraphId)?.props?.outline&&grid.entry.floors.has(column)){
    // A legacy blank frame (a single NBSP) has different horizontal insets.
    const fragment=next.sections.find(s=>s.id===at.sectionId)?.source.fragment;
    const updated=fragment&&nodeAt(fragment,cellId);
    if(!fragment||!updated)return;
    if(windowCellFloor(grid.fragment,cell)!==windowCellFloor(fragment,updated))grid.entry.floors.delete(column);
  }
  // An edit before the first drag (or a later font reload) must not reuse
  // the original literal. An already measured track still repairs one leaf.
  if(grid.entry.columns)grid.entry.columns[column]=undefined;
  grid.entry.tracks.get(column)?.dirty.add(rowIndex);
  transfer(source,next);
}

function limits(table:DocNode,entry:Entry,left:number,shrink?:number):DividerLimits|undefined{
  const a=entry.tracks.get(left),b=entry.tracks.get(left+1);
  const u=table.columns?.[left]?.width,v=table.columns?.[left+1]?.width;
  const floorA=entry.floors.get(left),floorB=entry.floors.get(left+1);
  if(!entry.checkedPadding||floorA===undefined||floorB===undefined||!u||!v)return;
  const first=a&&!a.dirty.size?a.natural[1]:undefined;
  const second=b&&!b.dirty.size?b.natural[1]:undefined;
  if((first===undefined&&shrink!==left+1)||(second===undefined&&shrink!==left))return;
  const x=lengthInPoints(u),y=lengthInPoints(v),total=x+y;
  if(!Number.isFinite(total)||x<=0||y<=0||floorA>x+1e-7||floorB>y+1e-7)return;
  // An unmeasured side may grow but cannot shrink, even by one pointer step.
  const min=Math.min(x,first??x),right=Math.min(y,second??y);
  if(total-min-right<1e-7)return;
  return {min:min/total,max:second===undefined?x/total:1-right/total};
}

export function readyWindowLimits(def:Definition,at:Ref,left:number,shrink?:number){
  const grid=windowGrid(def,at);
  if(grid)return limits(grid.table,grid.entry,left,shrink);
}

export function* measureWindowPair(definition:Definition,at:Ref,left:number,shrink?:number):Generator<void,DividerLimits|undefined>{
  const grid=windowGrid(definition,at);
  if(!grid)return;
  const {table,fragment,entry}=grid,rows=table.rowIds!,columns=table.columns!;
  if(!Number.isInteger(left)||left<0||left+1>=columns.length||!rows.length)return;
  if(shrink!==undefined&&shrink!==left&&shrink!==left+1)return;
  const ctx=windowWidthContext(definition,at),revision=entry.revision;
  const widths=columns.map(c=>c.width?lengthInPoints(c.width):NaN);
  if(widths.some(w=>!Number.isFinite(w)||w<=0))return;
  const current=()=>revision===widthFontRevision()&&active.get(definition)?.get(refKey(at))===entry;
  const missing=new Map<number,Track>();
  const floors=new Map<number,number>();
  for(const col of [left,left+1]){
    if(!entry.floors.has(col))floors.set(col,0);
    if(shrink!==undefined&&shrink!==col)continue;
    const track=entry.tracks.get(col);
    if(!track){missing.set(col,new Track(rows.length));continue;}
    let count=0;
    for(const i of track.dirty){
      const cell=nodeAt(fragment,nodeAt(fragment,rows[i]).cellIds![col]);
      const value=cell&&windowCellMinimum(fragment,cell,ctx);
      if(!value)return;
      track.put(i,value.natural);
      if(++count%8===0){yield;if(!current())return;}
    }
    track.dirty.clear();
  }
  for(const [col,track] of missing){
    const column=entry.columns?.[col];
    if(!column)continue;
    const minimum=windowLiteralMinimum(definition,column.style,column.runs.length);
    let i=0,count=0;
    for(const run of column.runs){
      const value=minimum(typeof run==='string'?run:run.text);
      if(!Number.isFinite(value))return;
      if(typeof run==='string')track.natural[rows.length+i++]=value;
      else{
        track.natural.fill(value,rows.length+i,rows.length+run.end);
        i=run.end;
      }
      if(++count%8===0){yield;if(!current())return;}
    }
    // Give the divider a chance to wait for a newly requested face even
    // when the whole column reduced to just one run.
    if(count%8){yield;if(!current())return;}
  }
  const unindexed=Array.from(missing).filter(([col])=>!entry.columns?.[col]);
  if(unindexed.length||floors.size){
    const structural=Array.from(floors.keys()).filter(col=>!missing.has(col));
    for(let i=0;i<rows.length;i++){
      const row=nodeAt(fragment,rows[i]);
      if(row?.type!=='table-row'||row.cellIds?.length!==columns.length)return;
      // Same positive inner-width guard as ensureCellContentWidth. This is
      // structural, so literal edits and valid pair resizes cannot invalidate it.
      if(!entry.checkedPadding)for(const [col,id] of row.cellIds.entries()){
        const cell=nodeAt(fragment,id),pad=cell?.props?.padding;
        const inset=(pad?.left?lengthInPoints(pad.left):defaultCellPadding)
          +(pad?.right?lengthInPoints(pad.right):defaultCellPadding);
        if(cell?.type!=='table-cell'||!Number.isFinite(inset)||widths[col]<=inset)return;
      }
      for(const col of structural){
        const cell=nodeAt(fragment,row.cellIds[col]);
        const floor=cell&&windowCellFloor(fragment,cell);
        if(floor===undefined||!Number.isFinite(floor)||floor>widths[col]+1e-7)return;
        floors.set(col,Math.max(floors.get(col)!,floor));
      }
      for(const [col,track] of unindexed){
        const cell=nodeAt(fragment,row.cellIds[col]);
        const value=cell&&windowCellMinimum(fragment,cell,ctx);
        if(!value)return;
        track.natural[rows.length+i]=value.natural;
        if(floors.has(col))floors.set(col,Math.max(floors.get(col)!,value.floor));
      }
      if((i+1)%8===0){yield;if(!current())return;}
    }
  }
  if(missing.size||floors.size){
    // Build each new tree bottom-up once, reserving ancestor updates for edits.
    for(const {natural} of missing.values())for(let i=rows.length-1;i>0;i--){
      natural[i]=Math.max(natural[2*i],natural[2*i+1]);
      if(i%512===0){yield;if(!current())return;}
    }
    if(!current())return;
    for(const [col,floor] of floors)entry.floors.set(col,floor);
    for(const [col,track] of missing)entry.tracks.set(col,track);
    entry.checkedPadding=true;
  }
  const bounds=limits(table,entry,left,shrink);
  // A blocked direction could still be reversible. Distinguish that case
  // from a fully locked pair before deciding whether to dismiss the guide.
  if(!bounds&&shrink!==undefined)return yield* measureWindowPair(definition,at,left);
  return bounds;
}

// Recompute direction from the actual commit, never trust the last pointermove.
export function resizeWindowPair(source:Definition,change:Extract<Change,{kind:'table-divider'}>){
  const {at,left,fraction}=change;
  if(!change.frameOwner||change.header||refKey(change.cell)!==refKey(at)||!Number.isInteger(left))return;
  const grid=windowGrid(source,at);
  if(!grid)return;
  const {entry,section,fragment,table}=grid;
  const u=table.columns?.[left]?.width,v=table.columns?.[left+1]?.width;
  if(!u||!v)return;
  const total=lengthInPoints(u)+lengthInPoints(v);
  const bounds=limits(table,entry,left,fraction>lengthInPoints(u)/total?left+1:left);
  if(!bounds||!Number.isFinite(fraction)||fraction<=0||fraction>=1||fraction<bounds.min||fraction>bounds.max)return;
  const columns=table.columns!.slice();
  columns[left]={...columns[left],width:{unit:'pt',value:total*fraction}};
  columns[left+1]={...columns[left+1],width:{unit:'pt',value:total*(1-fraction)}};
  const node={...table,columns};
  const updated=replaceWindowNode(fragment,node);
  const next={...section,source:{...section.source,fragment:updated}};
  const definition={...source,sections:source.sections.map(s=>s===section?next:s)};
  entry.table=node;
  transfer(source,definition);
  return {definition,selection:change.cell};
}
