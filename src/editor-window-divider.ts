import {nodeAt,replaceWindowNode} from './editor-fragment-update';
import {defaultCellPadding,lengthInPoints,refKey,widthFontRevision,windowCellMinimum,
  type Change,type Definition,type DividerLimits,type DocNode,type Ref} from './editor-structure';

// Two max trees per measured track. A smaller replacement must also remove
// the old maximum, even when a second equal maximum lives off screen.
class Track {
  readonly dirty=new Set<number>();
  readonly natural:Float64Array;
  readonly floor:Float64Array;
  constructor(readonly count:number){
    this.natural=new Float64Array(count*2);
    this.floor=new Float64Array(count*2);
  }
  put(row:number,cell:{natural:number;floor:number}){
    let i=this.count+row;
    this.natural[i]=cell.natural;this.floor[i]=cell.floor;
    while(i>1){
      i>>=1;
      this.natural[i]=Math.max(this.natural[i*2],this.natural[i*2+1]);
      this.floor[i]=Math.max(this.floor[i*2],this.floor[i*2+1]);
    }
  }
}

type Entry={table:DocNode;tracks:Map<number,Track>;revision:number;checkedPadding:boolean};
// Never attach mutable measurement state to a definition, its undo snapshots,
// or a serialized document. Only explicitly known immutable changes inherit it.
const active=new WeakMap<Definition,Map<string,Entry>>();

// Called only after plainBodyTable and windowRows have accepted the shape.
export function registerWindowTable(def:Definition,at:Ref,table:DocNode){
  const tables=active.get(def)??new Map<string,Entry>();
  tables.set(refKey(at),{table,tracks:new Map(),revision:widthFontRevision(),checkedPadding:false});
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
  if(column<0||!nodeAt(grid.fragment,cellId)?.childIds?.includes(paragraphId))return;
  grid.entry.tracks.get(column)?.dirty.add(rowIndex);
  transfer(source,next);
}

function limits(table:DocNode,entry:Entry,left:number):DividerLimits|undefined{
  const a=entry.tracks.get(left),b=entry.tracks.get(left+1);
  const u=table.columns?.[left]?.width,v=table.columns?.[left+1]?.width;
  if(!entry.checkedPadding||!a||!b||a.dirty.size||b.dirty.size||!u||!v)return;
  const x=lengthInPoints(u),y=lengthInPoints(v),total=x+y;
  if(!Number.isFinite(total)||x<=0||y<=0||a.floor[1]>x+1e-7||b.floor[1]>y+1e-7)return;
  const min=Math.min(x,a.natural[1]),right=Math.min(y,b.natural[1]);
  if(total-min-right<1e-7)return;
  return {min:min/total,max:1-right/total};
}

export function readyWindowLimits(def:Definition,at:Ref,left:number){
  const grid=windowGrid(def,at);
  if(grid)return limits(grid.table,grid.entry,left);
}

export function* measureWindowPair(definition:Definition,at:Ref,left:number):Generator<void,DividerLimits|undefined>{
  const grid=windowGrid(definition,at);
  if(!grid)return;
  const {table,fragment,entry}=grid,rows=table.rowIds!,columns=table.columns!;
  if(!Number.isInteger(left)||left<0||left+1>=columns.length||!rows.length)return;
  const ctx={definition,at},revision=entry.revision;
  const widths=columns.map(c=>c.width?lengthInPoints(c.width):NaN);
  if(widths.some(w=>!Number.isFinite(w)||w<=0))return;
  const current=()=>revision===widthFontRevision()&&active.get(definition)?.get(refKey(at))===entry;
  const read=(row:DocNode,i:number,col:number,track:Track)=>{
    const cell=nodeAt(fragment,row.cellIds![col]);
    const value=cell&&windowCellMinimum(fragment,cell,ctx);
    if(!value)return false;
    track.put(i,value);return true;
  };
  const missing=new Map<number,Track>();
  for(const col of [left,left+1]){
    const track=entry.tracks.get(col);
    if(!track){missing.set(col,new Track(rows.length));continue;}
    let count=0;
    for(const i of track.dirty){
      if(!read(nodeAt(fragment,rows[i]),i,col,track))return;
      if(++count%8===0){yield;if(!current())return;}
    }
    track.dirty.clear();
  }
  if(missing.size){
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
      for(const [col,track] of missing)if(!read(row,i,col,track))return;
      if((i+1)%8===0){yield;if(!current())return;}
    }
    if(!current())return;
    for(const [col,track] of missing)entry.tracks.set(col,track);
    entry.checkedPadding=true;
  }
  return limits(table,entry,left);
}

// Only a direct pointer resize may take this path. Recheck the live revision
// and both complete maxima here. All other commands keep full validation.
export function resizeWindowPair(source:Definition,change:Extract<Change,{kind:'table-divider'}>){
  const {at,left,fraction}=change;
  if(!change.frameOwner||change.header||refKey(change.cell)!==refKey(at)||!Number.isInteger(left))return;
  const grid=windowGrid(source,at);
  if(!grid)return;
  const {entry,section,fragment,table}=grid,bounds=limits(table,entry,left);
  if(!bounds||!Number.isFinite(fraction)||fraction<=0||fraction>=1||fraction<bounds.min||fraction>bounds.max)return;
  const columns=table.columns!.slice();
  const total=lengthInPoints(columns[left].width!)+lengthInPoints(columns[left+1].width!);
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
