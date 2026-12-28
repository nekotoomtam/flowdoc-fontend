import {copyRootOrder,nodeAt} from './editor-fragment-update';

export type Field = {type:string; label?:string; default?:unknown; allowEmpty?:boolean; items?:Schema; areaId?:string; required?:boolean; description?:string; timeZone?:string; computed?:{calculation?:'packageQuantityInWords'|'packageTotalInWords';arrayField?:string;format?:'rectangularTank'|'cylindricalTank';inputs:{quantity:string;unit:string}}; formula?:{operation:"sum";source:{areaId:string;formatKey:string;arrayField:string;valueField:string};lookup?:{arrayField:string;keyField:string;valueField:string}}};
export type Schema = {type?:'object'; fields:Record<string,Field>};
export type InlineStyle = {familyStyleId?:string;bold?:boolean;italic?:boolean;underline?:boolean;fontSizePt?:number;color?:string};
export type NumberDisplay = 'digits'|'words-th'|'words-en';
export type DateDisplay = 'iso'|'dmy'|'th-short';
export type Inline = {numberDisplay?:NumberDisplay;dateDisplay?:DateDisplay;id?:string; type:string; textStyleId?:string;styleOverride?:InlineStyle;text?:string; key?:string; scope?:string; field?:string;value?:unknown;target?:unknown;url?:unknown};
export type Length = {unit:'pt'|'mm';value:number};
export const paddingSides=['top','right','bottom','left'] as const;
type CellPadding=Partial<Record<typeof paddingSides[number],Length>>;
export const defaultCellPadding=4;
export const paperSizes:Record<string,[number,number]>={A4:[210*72/25.4,297*72/25.4],A3:[297*72/25.4,420*72/25.4],Letter:[612,792],Legal:[612,1008]};
export const lengthInPoints=(value:Length)=>value.unit==='mm'?value.value*72/25.4:value.value;
export const tableEdges=['top','right','bottom','left','insideHorizontal','insideVertical','headerBottom'] as const;
export type TableEdge=typeof tableEdges[number];
export type StrokeStyle='single'|'none'|'dashed'|'dotted'|'double'|'dashSmallGap'|'thickThinWideGap';
type Stroke={style?:StrokeStyle;width?:Length;color?:string};
export type DocNode = {
  id:string; type:string; role?:{role:string};
  props?:{outline?:boolean;areaId?:string;minPreviousRows?:number;minPreviousItems?:number;verticalAlign?:string;colSpan?:number;rowSpan?:number;columnIndex?:number;
    anchorId?:unknown;tableOffsetRatio?:number;headerRowCount?:number;extendVerticalBordersToBodyEnd?:boolean;extendVerticalBordersToEnding?:boolean;repeatHeaderRows?:boolean;allowBreak?:boolean;textStyleId?:string;heightMode?:'content'|'fixed';
    borders?:Partial<Record<TableEdge,Stroke>>;borderStyle?:StrokeStyle;
    width?:Length;height?:Length;minHeight?:Length;gap?:Length;border?:{width?:Length;color?:string};
    borderWidth?:Length;borderColor?:string;headerFillColor?:string;fillColor?:string;
    textAlign?:string;align?:string;color?:string;lineStyle?:StrokeStyle;thickness?:Length;spaceBefore?:Length;spaceAfter?:Length;padding?:CellPadding;source?:{scope:string;key:string}};
  rowIds?:string[];cellIds?:string[];childIds?:string[];
  columns?:{width?:Length;childIds?:string[];weight?:number}[];children?:Inline[];
};
export type Fragment = {rootIds:string[];nodes:Record<string,DocNode>};
type Repeat = {tableId:string;rowTemplateId:string;source?:{scope:string;key:string}};
type Group = {id:string;tableId:string;rowTemplateIds:string[];source:{scope:string;key:string};memberRepeat:{rowTemplateId:string;source:{scope:string;key:string};emptyRowTemplateId:string};summary?:{rowTemplateId:string;sumFields:string[]};pagination?:{keepStart:boolean}};
type CellRepeat = {id?:string;cellId:string;childTemplateIds:string[];source?:{scope:string;key:string}};
export type Host = {fragment?:Fragment;repeats?:Repeat[];rowGroups?:Group[];cellRepeats?:CellRepeat[]};
export type Format = Host & {sizing?:{mode:'auto'|'fixed';height?:Length};key:string;label?:string;ownerAreaId:string;inputSchema:Schema;fragment:Fragment};
export type Band = Host & {firstNodeIds?:string[];lastNodeIds?:string[];finalImageIds?:string[];firstPageOnly?:string[];baseTextStyleId?:string;inputSchema:Schema;fragment:Fragment;placement?:{mode:string;left:Length;right:Length;offset:Length};sizing?:{mode?:'content'|'fixed';height?:Length;minHeight?:Length;maxHeight?:Length};gap?:Length};
type BandMode = 'all'|'first'|'continuation'|'none';
export type Section = {id:string;label:string;nameBase?:string;sectionKey:string;pageLayoutId?:string;
  bodySideBorders?:boolean;role?:'body'|'cover';headerMode?:BandMode;footerMode?:BandMode;
  numbering?:{mode:'continue'|'restart'|'exclude';visibility?:'show'|'hide';startAt?:number};
  inputSchema:Schema;source:Host & {kind:string};header?:Band;footer?:Band};
export type Definition = {nodeModelVersion:number;book:{defaultPageLayoutId:string};styles:Record<string,unknown>;
  pageLayouts?:Record<string,{page:{size:string;orientation?:string;margin?:Partial<Record<'top'|'right'|'bottom'|'left',Length>>}}>;
  sections:Section[];areaFormats?:Record<string,Format>;globalSchema:Schema};
export type Ref = {sectionId:string;formatId?:string;band?:'header'|'footer';nodeId?:string;part?:string};
export type FrameGeometry=Pick<NonNullable<DocNode['props']>,'width'|'height'|'minHeight'|'padding'|'border'>;
export type Change = {kind:'section';label:string} | {kind:'area';at:Ref;key:string;format:string}
  | {kind:'format';at:Ref;key:string} | {kind:'node';at:Ref;type:string;layoutWeights?:number[];tableSize?:TableSize;tablePreset?:'two-columns';source?:{scope:string;key:string};imageFrame?:{width:number;height:number;declare?:boolean};pageField?:'current'|'total'|'sectionTotal';position?:{anchor:string;side:'before'|'after'}}
  | {kind:'duplicate-row';at:Ref}
  | {kind:'tag-style';at:Ref;style:InlineStyle} | {kind:'remove-tag';at:Ref}
  | {kind:'paragraph-style';at:Ref;styleId:string}
  | {kind:'paragraph-parts';at:Ref;parts:Inline[]}
  | {kind:'inline-text';at:Ref;text:string}
  | {kind:'column-boundary';at:Ref;left:number;fraction:number;frameOwner?:true}
  | {kind:'layout-column';at:Ref;action:'add-before'|'add-after'|'remove'|'weight';weight?:number}
  | {kind:'column-content';at:Ref;type:'text-block'|'line';text?:string}
  | {kind:'spacer-height';at:Ref;length:Length}
  | {kind:'frame-geometry';at:Ref;geometry:FrameGeometry}
  | {kind:'resize-outlined-frame';at:Ref;size:{width?:number;height?:number}}
  | {kind:'rule-geometry';at:Ref;width:Length;thickness:Length;align:'left'|'center'|'right'}
  | {kind:'line-spacing';at:Ref;side:'before'|'after';length:Length}
  | {kind:'paint';at:Ref;property:'color'|'borderColor'|'fillColor';value:string}
  | {kind:'row-break';at:Ref;allowBreak:boolean}
  | {kind:'table-divider';at:Ref;header?:Ref;cell:Ref;left:number;fraction:number;frameOwner?:true}
  | {kind:'column-width';at:Ref;column:number;length:Length}
  | {kind:'linked-column-widths';at:Ref;widths:number[]}
  | {kind:'horizontal-align';at:Ref;align:'left'|'center'|'right'}
  | {kind:'side-frame';at:Ref;enabled:boolean} | {kind:'to-band';at:Ref;band:'header'|'footer';prefix:string}
  | {kind:'split-cell-at-content';at:Ref}
  | {kind:'repeat-heading';at:Ref;enabled:boolean}
  | {kind:'label-value-table';at:Ref;labelWidth:number;tableWidth:number}
  | {kind:'block-metrics';at:Ref;size:number;leading:number;bold:boolean}
  | {kind:'cell-outline';at:Ref;enabled:boolean}
  | {kind:'table-rule-end';at:Ref;extend:boolean|'footer'}
  | {kind:'table-edges';at:Ref;styles:Partial<Record<TableEdge,StrokeStyle|'inherit'>>;widths?:Partial<Record<TableEdge,number|null>>}
  | {kind:'table-column';at:Ref}
  | {kind:'paper-table';at:Ref;action:'resize';percent:number;edge?:'left'|'right'}
  | {kind:'paper-table';at:Ref;action:'align';align:'left'|'center'|'right'}
  | {kind:'paper-table';at:Ref;action:'fit'|'equal'}
  | {kind:'paper-table';at:Ref;action:'append-column'|'append-row';index?:number}
  | {kind:'table-insert-column';at:Ref;side:'before'|'after'}
  | {kind:'area-rows';at:Ref;count:number;unit?:'rows'|'items'}
  | {kind:'area-bottom';at:Ref;bottom:boolean}
  | {kind:'repeat-row';at:Ref;scope:'local'|'section'|'global';key:string;fields?:{key:string;type:'string'|'number'|'date'}[];header:boolean}
  | {kind:'row-bottom-padding';at:Ref;bottom:Length}
  | {kind:'cell-padding';at:Ref;padding:CellPadding}
  | {kind:'band-item-pages';at:Ref;mode:'all'|'first'|'last'}
  | {kind:'insert-tag';at:Ref;offset:number;scope:string;key:string}
  | {kind:'binding';at:Ref;scope:string;key:string;numberDisplay?:NumberDisplay;dateDisplay?:DateDisplay}
  | {kind:'group';at:Ref;scope:'global'|'section'|'local';key:string;member:string}
  | {kind:'merge'|'merge-down'|'split';at:Ref;through?:number}
  | {kind:'reorder';at:Ref;delta:-1|1;targetId?:string} | {kind:'move';at:Ref;to:Ref;bindings?:Record<string,string>} | {kind:'delete';at:Ref};
const schema=():Schema=>({type:'object',fields:{}});
const uid=()=>crypto.randomUUID();
const pt=(value:number):Length=>({unit:'pt',value});
const fail=(message:string):never=>{throw Error(message);};
const keyPattern=/^[A-Za-z][A-Za-z0-9_-]{0,63}$/;
const rootTypes=['text-block','table','line','page-break'];
const own=(target:object,key:string)=>Object.hasOwn(target,key);
export const refKey=(ref:Ref)=>JSON.stringify([ref.sectionId,ref.formatId??'',ref.band??'',ref.nodeId??'',...(ref.part?[ref.part]:[])]);
const key=(name:string,fields:object)=>{
  if(!keyPattern.test(name)||['constructor','prototype'].includes(name))fail('ใช้ชื่อภาษาอังกฤษขึ้นต้น ตามด้วยตัวอักษร ตัวเลข _ หรือ -');
  if(own(fields,name))fail('ชื่อนี้มีอยู่แล้วในตำแหน่งนี้');
};
function resolve(def:Definition,ref:Ref){
  const section=def.sections.find(s=>s.id===ref.sectionId)??fail('ไม่พบ Section');
  const format=ref.formatId?(def.areaFormats?.[ref.formatId]??fail('ไม่พบ Format')):undefined;
  const host:Host=format??(ref.band?(section[ref.band]??fail('ไม่พบหัวหรือท้ายกระดาษ')):section.source);
  const fragment=host.fragment;
  const node=ref.nodeId?((fragment&&nodeAt(fragment,ref.nodeId))??fail('ไม่พบ node')):undefined;
  return {section,format,host,fragment,node};
}
function children(n:DocNode){
  return n.rowIds??n.cellIds??n.childIds??n.columns?.flatMap(c=>c.childIds??[])??[];
}
// Use the outline only to locate a candidate. All IDs and eligibility rules
// are checked against the current fragment, including after a move or undo.
type NodeHint={id:string;type:string;parent?:NodeHint;rowIndex?:number};
function placement(f:Fragment,id:string,hint?:NodeHint){
  if(!hint?.parent||hint.id!==id)return;
  const parent=hint.parent;
  if(['section','format','header','footer'].includes(parent.type)){
    if(f.rootIds.includes(id))return {parent:undefined,ids:f.rootIds};
    return;
  }
  // A column is an outline part. The columns node owns its child list.
  const parentId=parent.type==='column'?parent.parent?.id:parent.id;
  const node=parentId&&nodeAt(f,parentId);
  if(!node)return;
  const ids=node.rowIds??node.cellIds??node.childIds;
  if(ids){
    const index=hint.rowIndex;
    if((index!==undefined&&ids[index]===id)||ids.includes(id))return {parent:node,ids};
  }else{
    const list=node.columns?.find(c=>c.childIds?.includes(id))?.childIds;
    if(list)return {parent:node,ids:list};
  }
}
function nodeList(f:Fragment,id:string,hint?:NodeHint):string[]{
  if(f.rootIds.includes(id))return f.rootIds;
  const known=placement(f,id,hint);
  if(known)return known.ids;
  for(const n of Object.values(f.nodes)){
    for(const list of [n.rowIds,n.cellIds,n.childIds,...(n.columns??[]).map(c=>c.childIds)]){
      if(list?.includes(id))return list;
    }
  }
  return fail('node ไม่มีตำแหน่งในโครง');
}
function owner(f:Fragment,id:string,hint?:NodeHint){
  const known=placement(f,id,hint);
  if(known)return known.parent;
  return Object.values(f.nodes).find(n=>children(n).includes(id));
}
function subtree(f:Fragment,node:DocNode){
  const all=new Set<string>();
  function visit(n:DocNode){if(all.has(n.id))return;all.add(n.id);for(const id of children(n))visit(f.nodes[id]);}
  visit(node);return all;
}
function areaField(def:Definition,section:Section,areaId:string){
  for(const s of [section.inputSchema,def.globalSchema]){
    const match=Object.entries(s.fields).find(([,f])=>f.type==='area'&&f.areaId===areaId);
    if(match)return {schema:s,key:match[0],field:match[1]};
  }
  return fail('Area ไม่มีตัวแปรกำกับ');
}
const formatsFor=(def:Definition,areaId:string)=>Object.entries(def.areaFormats??{}).filter(([,f])=>f.ownerAreaId===areaId);
function areaIdOf(n:DocNode|undefined){
  if(n?.type!=='area'||!n.props?.areaId)return fail('เลือก Area ก่อน');
  return n.props.areaId;
}
function authored(section:Section){
  if(!section.source.fragment)section.source={kind:'authored',fragment:{rootIds:[],nodes:{}},repeats:[]};
  return section.source.fragment!;
}
function insertRoot(f:Fragment,id:string){
  const end=f.nodes[f.rootIds.at(-1)??''];
  f.rootIds.splice(end?.type==='area'&&end.props?.verticalAlign==='bottom'?-1:f.rootIds.length,0,id);
}
function text(def:Definition):DocNode{
  const textStyleId=Object.keys(def.styles)[0]??fail('เอกสารยังไม่มีสไตล์ข้อความ');
  return {id:uid(),type:'text-block',role:{role:'paragraph'},props:{textStyleId},children:[]};
}
function makeFormat(def:Definition,areaId:string,name:string){
  const formats=def.areaFormats??={};
  key(name,Object.fromEntries(formatsFor(def,areaId).map(([,f])=>[f.key,true])));
  const node=text(def), id='format-'+uid();
  formats[id]={key:name,ownerAreaId:areaId,inputSchema:schema(),repeats:[],fragment:{rootIds:[node.id],nodes:{[node.id]:node}}};
  return id;
}
function sectionBinding(value:unknown,handled?:Set<object>):string|undefined{
  if(!value||typeof value!=='object')return;
  if(!handled?.has(value)&&'scope' in value&&value.scope==='section')
    return 'key' in value&&typeof value.key==='string'?value.key:'ตัวแปร';
  for(const child of Object.values(value)){
    const found=sectionBinding(child,handled);if(found)return found;
  }
}
function staticHorizontalTable(host:Host,f:Fragment,table:DocNode){
  return !host.repeats?.some(r=>r.tableId===table.id)&&!host.rowGroups?.some(r=>r.tableId===table.id)
    &&(table.rowIds??[]).every(id=>(f.nodes[id].cellIds??[]).every(cell=>
      !(f.nodes[cell].props?.rowSpan&&f.nodes[cell].props!.rowSpan!>1)&&!host.cellRepeats?.some(rep=>rep.cellId===cell)));
}
function plainTable(host:Host,f:Fragment,table:DocNode){
  return staticHorizontalTable(host,f,table)&&(table.rowIds??[]).every(id=>
    f.nodes[id].cellIds!.every(cell=>(f.nodes[cell].props?.colSpan??1)===1));
}
export function canAddPlainRows(definition:Definition,at:Ref){
  const {host,node,fragment}=resolve(definition,at);
  return Boolean(node?.type==='table'&&fragment&&plainTable(host,fragment,node));
}
export function groupSources(def:Definition,at:Ref){
  const {section,format}=resolve(def,at);
  const scopes=[['global',def.globalSchema],['section',section.inputSchema],['local',format?.inputSchema]] as const;
  return scopes.flatMap(([scope,s])=>Object.entries(s?.fields??{}).flatMap(([key,field])=>
    field.type==='array'?Object.entries(field.items?.fields??{}).filter(([,item])=>item.type==='array')
      .map(([member])=>({scope,key,member})):[]));
}
function addGroup(def:Definition,change:Extract<Change,{kind:'group'}>){
  const {host,node,fragment:f}=resolve(def,change.at);
  if(node?.type!=='table'||!f||!plainTable(host,f,node))return fail('สร้างกลุ่มได้ในตารางที่ไม่มีการวนซ้ำหรือเซลล์ผสาน');
  if(!groupSources(def,change.at).some(x=>x.scope===change.scope&&x.key===change.key&&x.member===change.member))
    fail('เลือกตัวแปรรายการและรายการสมาชิกที่ประกาศไว้');
  const rowTemplateIds=Array.from({length:3},()=>makeRow(def,f,node.columns!.length));
  node.rowIds!.push(...rowTemplateIds);
  (host.rowGroups??=[]).push({id:uid(),tableId:node.id,rowTemplateIds,
    source:{scope:change.scope,key:change.key},
    memberRepeat:{rowTemplateId:rowTemplateIds[1],emptyRowTemplateId:rowTemplateIds[2],source:{scope:'group',key:change.member}},
    pagination:{keepStart:true}});
  return {...change.at,nodeId:rowTemplateIds[1]};
}
export function memberSpanOptions(def:Definition,at:Ref){
  const {host,node,fragment:f}=resolve(def,at);
  if(!f||node?.type!=='table-cell'||!host.rowGroups?.length)return;
  const row=owner(f,node.id),table=row&&owner(f,row.id);
  if(!row||!table||!host.rowGroups.some(g=>g.tableId===table.id&&g.memberRepeat.rowTemplateId===row.id))return;
  const index=row.cellIds!.indexOf(node.id);
  const start=(node.props?.columnIndex??index)+1;
  let end=start+(node.props?.colSpan??1)-1;
  const options:[string,string][]=[];
  for(const id of row.cellIds!.slice(index+1)){
    const cell=f.nodes[id];
    if((cell.props?.columnIndex??end)!==end||(cell.props?.rowSpan??1)!==1)break;
    end+=cell.props?.colSpan??1;
    options.push([String(end),'คอลัมน์ '+start+'–'+end]);
  }
  return options;
}
function changeCellSpan(def:Definition,at:Ref,kind:'merge'|'merge-down'|'split',through?:number){
  const {host,node,fragment:f}=resolve(def,at);
  if(node?.type!=='table-cell'||!f)return fail('เลือกเซลล์ก่อน');
  const row=owner(f,node.id),table=row&&owner(f,row.id);
  const member=memberSpanOptions(def,at);
  if(member&&(kind==='merge-down'||(node.props?.rowSpan??1)>1))return fail('ผสานได้เฉพาะภายในแถวรายละเอียดเดียวกัน');
  if(through!==undefined&&(kind!=='merge'||!member?.some(([end])=>Number(end)===through)))return fail('เลือกคอลัมน์ปลายทางในแถวรายละเอียด');
  if(!row||!table||host.repeats?.some(r=>r.tableId===table.id)||(!member&&host.rowGroups?.some(r=>r.tableId===table.id))||
    table.rowIds!.some(id=>f.nodes[id].cellIds!.some(cell=>host.cellRepeats?.some(r=>r.cellId===cell))))
    return fail('เลือกเซลล์ในตารางคงที่ก่อนผสาน');
  const rows=table.rowIds!.map(id=>f.nodes[id]);
  const rowIndex=rows.indexOf(row);
  for(const r of member?[row]:rows){
    let col=0;
    for(const id of r.cellIds!){
      const props=f.nodes[id].props??={};
      props.columnIndex??=col;
      col=props.columnIndex+(props.colSpan??1);
    }
  }
  const props=node.props!, start=props.columnIndex!, width=props.colSpan??1, height=props.rowSpan??1;
  if(kind==='split'){
    if(width===1&&height===1)return fail('เซลล์นี้ยังไม่ได้ผสาน');
    delete props.rowSpan;delete props.colSpan;
    for(let y=0;y<height;y++){
      const target=rows[rowIndex+y];
      for(let x=y===0?1:0;x<width;x++){
        const child=text(def);
        const cell:DocNode={id:uid(),type:'table-cell',props:{columnIndex:start+x},childIds:[child.id]};
        f.nodes[child.id]=child;f.nodes[cell.id]=cell;target.cellIds!.push(cell.id);
      }
      target.cellIds!.sort((a,b)=>f.nodes[a].props!.columnIndex!-f.nodes[b].props!.columnIndex!);
    }
  }else{
    const down=kind==='merge-down', target=down?rows[rowIndex+height]:row;
    const neighbor=target?.cellIds!.map(id=>f.nodes[id]).find(c=>c.props!.columnIndex===(down?start:start+width));
    if(!neighbor||(down?(neighbor.props!.colSpan??1)!==width:(neighbor.props!.rowSpan??1)!==height))
      return fail('ผสานได้เมื่อด้านที่ติดกันมีขนาดตรงกัน');
    if(down&&rowIndex<(table.props?.headerRowCount??0)&&rowIndex+height>=(table.props?.headerRowCount??0))
      return fail('ผสานข้ามหัวตารางที่ซ้ำทุกหน้าไม่ได้');
    if([...node.childIds!,...neighbor.childIds!].some(k=>f.nodes[k].type==='area'))return fail('ย้าย Area ออกจากเซลล์ก่อนผสาน');
    if(down)props.rowSpan=height+(neighbor.props!.rowSpan??1);
    else props.colSpan=width+(neighbor.props!.colSpan??1);
    for(const id of neighbor.childIds!){
      const child=f.nodes[id];
      // A newly split cell contains one empty editor placeholder, not a new line of cargo.
      if(member&&neighbor.childIds!.length===1&&child.type==='text-block'&&!child.children?.length&&
        child.role?.role==='paragraph'&&Object.keys(child.props??{}).every(k=>k==='textStyleId')&&
        child.props?.textStyleId===Object.keys(def.styles)[0])delete f.nodes[id];
      else node.childIds!.push(id);
    }
    target.cellIds!.splice(target.cellIds!.indexOf(neighbor.id),1);delete f.nodes[neighbor.id];
  }
  return at;
}
export function areaRowsAvailable(def:Definition,at:Ref){
  const {fragment}=resolve(def,at);
  return bottomAreaAvailable(def,at)&&fragment?.nodes[fragment.rootIds.at(-2)!]?.type==='table';
}
export function bottomAreaAvailable(def:Definition,at:Ref){
  const {section,node,fragment}=resolve(def,at);
  return !!node&&node.type==='area'&&section.role!=='cover'&&fragment?.rootIds.at(-1)===node.id&&
    formatsFor(def,areaIdOf(node)).every(([,f])=>f.sizing?.mode!=='fixed'&&!Object.values(f.fragment.nodes).some(n=>n.type==='page-break'||n.type==='table-of-contents'));
}
export function canAppendColumn(def:Definition,at:Ref){
  const {node,host,fragment}=resolve(def,at);
  return !!fragment&&node?.type==='table'&&!!node.columns?.length&&!host.rowGroups?.some(g=>g.tableId===node.id)&&
    !!node.rowIds?.length&&node.rowIds.every(id=>{
      const cells=fragment.nodes[id].cellIds??[];
      return cells.length===node.columns!.length&&cells.every((cid,i)=>{
        const props=fragment.nodes[cid].props;
        return (props?.colSpan??1)===1&&(props?.rowSpan??1)===1&&(props?.columnIndex??i)===i;
      });
    });
}
// Only the section or one of its direct body lanes can own a paper grid.
// Search roots, never the row/cell graph, when resolving its containing block.
function tableLane(f:Fragment,id:string){
  if(f.rootIds.includes(id))return;
  for(const root of f.rootIds){
    const group=f.nodes[root];
    if(group?.type!=='columns')continue;
    const column=group.columns?.find(c=>c.childIds?.includes(id));
    if(column)return {group,column};
  }
}
export function hasTableEnding(section:Section,id:string){
  const f=section.source.fragment;
  const index=f?.rootIds.indexOf(id)??-1;
  if(!f||index<0||index!==f.rootIds.length-2)return false;
  const table=f.nodes[id],ending=f.nodes[f.rootIds[index+1]];
  return table?.type==='table'&&(table.columns?.length??0)>1&&
    ending?.type==='area'&&ending.props?.verticalAlign==='bottom';
}
export function plainBodyTable(def:Definition,at:Ref){
  if(at.part||at.band||at.formatId||!at.nodeId)return;
  const host=def.sections.find(s=>s.id===at.sectionId)?.source;
  const fragment=host?.fragment,table=fragment?.nodes[at.nodeId];
  if(!host||!fragment||table?.type!=='table'||(!fragment.rootIds.includes(table.id)&&!tableLane(fragment,table.id))||
    !canAppendColumn(def,at)||!plainTable(host,fragment,table)||linkedGridFor(def,at))return;
  return {fragment,table};
}
function rowCopyPlan(def:Definition,at:Ref){
  if(at.part||at.band||at.formatId||!at.nodeId)return;
  const fragment=def.sections.find(s=>s.id===at.sectionId)?.source.fragment;
  const row=fragment?.nodes[at.nodeId];
  if(!fragment||row?.type!=='table-row'||!row.cellIds?.length||row.props?.anchorId)return;
  const table=owner(fragment,row.id);
  if(!table||!plainBodyTable(def,{...at,nodeId:table.id}))return;
  const index=table.rowIds!.indexOf(row.id);
  if(index<(table.props?.headerRowCount??0))return;
  if(copyableRowContent(fragment,row))return {fragment,table,row,index};
}
// A registered window has already checked the owning grid. The copy command
// still validates its full plan independently of the UI shortcut.
export function copyableRowContent(fragment:Fragment,row:DocNode){
  if(row.type!=='table-row'||!row.cellIds?.length||row.props?.anchorId)return false;
  for(const id of row.cellIds){
    const cell=nodeAt(fragment,id);
    if(cell?.type!=='table-cell'||cell.props?.anchorId||!cell.childIds)return false;
    for(const child of cell.childIds){
      const block=nodeAt(fragment,child);
      if(block?.type!=='text-block'||block.props?.anchorId||!block.children?.every(
        part=>part.type==='text'||part.type==='line-break'))return false;
    }
  }
  return true;
}
export function canDuplicatePlainRow(def:Definition,at:Ref){
  return !!rowCopyPlan(def,at);
}
function duplicatePlainRow(def:Definition,at:Ref):Ref{
  const plan=rowCopyPlan(def,at);
  if(!plan)return fail('ทำสำเนาได้เฉพาะแถวข้อความในตารางธรรมดาที่ไม่มีการผสานหรือวนซ้ำ');
  const {fragment,table,row,index}=plan;
  // Only follow the verified row → cell → paragraph path, never copy references.
  function copy(node:DocNode):string{
    const next=structuredClone(node);
    next.id=uid();
    if(next.type==='table-row')next.cellIds=next.cellIds!.map(id=>copy(fragment.nodes[id]));
    if(next.type==='table-cell')next.childIds=next.childIds!.map(id=>copy(fragment.nodes[id]));
    for(const part of next.children??[])part.id=uid();
    fragment.nodes[next.id]=next;
    return next.id;
  }
  const nodeId=copy(row);
  table.rowIds!.splice(index+1,0,nodeId);
  return {...at,nodeId};
}
function makeRow(def:Definition,f:Fragment,count:number){
  const row:DocNode={id:uid(),type:'table-row',props:{allowBreak:true},cellIds:[]};
  for(let i=0;i<count;i++){
    const t=text(def),cell:DocNode={id:uid(),type:'table-cell',props:{columnIndex:i},childIds:[t.id]};
    f.nodes[t.id]=t;f.nodes[cell.id]=cell;row.cellIds!.push(cell.id);
  }
  f.nodes[row.id]=row;return row.id;
}
function cleanHost(host:Host,ids:Set<string>){
  if(host.repeats)host.repeats=host.repeats.filter(r=>!ids.has(r.tableId));
  if(host.rowGroups)host.rowGroups=host.rowGroups.filter(r=>!ids.has(r.tableId));
  if(host.cellRepeats)host.cellRepeats=host.cellRepeats.filter(r=>!ids.has(r.cellId));
}
function protectAnchors(nodes:Record<string,DocNode>|undefined){
  if(Object.values(nodes??{}).some(n=>n.props?.anchorId))fail('รายการนี้มีจุดอ้างอิง ต้องจัดการลิงก์ก่อนลบ');
}
function removeArea(def:Definition,section:Section,n:DocNode){
  const id=areaIdOf(n), field=areaField(def,section,id);
  delete field.schema.fields[field.key];
  for(const [fid,format] of formatsFor(def,id)){protectAnchors(format.fragment.nodes);delete def.areaFormats![fid];}
}
function dynamicRow(host:Host,rowId:string|undefined){
  return Boolean(host.repeats?.some(r=>r.rowTemplateId===rowId)||host.rowGroups?.some(g=>g.rowTemplateIds.some(x=>x===rowId)));
}
export function cellTextChildIds(definition:Definition,at:Ref,hint?:NodeHint):readonly string[]|undefined{
  if(at.band||at.formatId||!at.nodeId)return;
  const source=definition.sections.find(section=>section.id===at.sectionId)?.source;
  const graph=source?.fragment;
  const cell=graph&&nodeAt(graph,at.nodeId);
  if(!source||!graph||cell?.type!=='table-cell'||!cell.childIds
    ||(cell.props?.colSpan??1)!==1||(cell.props?.rowSpan??1)!==1)return;
  const row=owner(graph,cell.id,hint),table=row&&owner(graph,row.id,hint?.parent);
  if(row?.type!=='table-row'||table?.type!=='table'||!graph.rootIds.includes(table.id)
    ||dynamicRow(source,row.id)||source.cellRepeats?.some(repeat=>repeat.cellId===cell.id))return;
  const headers=table.props?.headerRowCount??0;
  if(headers){
    const index=hint?.parent?.rowIndex,ids=table.rowIds!;
    if((index!==undefined&&ids[index]===row.id?index:ids.indexOf(row.id))<headers)return;
  }
  return cell.childIds;
}

function canDetach(host:Host,f:Fragment,node:DocNode,hint?:NodeHint){
  const parent=node.type==='table-row'?owner(f,node.id,hint):undefined;
  if(node.type==='table-cell')fail('ย้ายหรือลบเซลล์แยกจากตารางไม่ได้');
  if(node.type==='table-row'&&parent){
    if(!plainTable(host,f,parent))fail('แถวในตารางที่วนซ้ำหรือผสานต้องแก้พร้อมกฎตาราง');
    if(parent.rowIds!.indexOf(node.id)<(parent.props?.headerRowCount??0))fail('แถวหัวตารางต้องอยู่ด้านบน');
  }
  const issue=detachIssue(host,node);
  if(issue)fail(issue);
}
export function detachIssue(host:Host,node:DocNode){
  if(host.cellRepeats?.some(r=>r.childTemplateIds.includes(node.id)))return 'node นี้เป็นต้นแบบของรายการในเซลล์';
  if(node.props?.anchorId)return 'node นี้มีจุดอ้างอิงในเอกสาร';
}
function reorder<T>(list:T[],item:T,delta:number,min=0){
  const i=list.indexOf(item),next=i+delta;
  if(i<0||next<min||next>=list.length)fail('ถึงขอบเขตที่ย้ายได้แล้ว');
  [list[i],list[next]]=[list[next],list[i]];
}
function nodeReorder(host:Host,fragment:Fragment,node:DocNode,list:string[],delta:-1|1,hint?:NodeHint){
  canDetach(host,fragment,node,hint);
  const parent=owner(fragment,node.id,hint);
  reorder(list,node.id,delta,parent?.type==='table'?(parent.props?.headerRowCount??0):0);
  if(fragment.rootIds.includes(node.id)&&
    list.slice(0,-1).some(id=>nodeAt(fragment,id).props?.verticalAlign==='bottom'))
    fail('Area ท้ายหน้าต้องอยู่ท้าย Section');
}
export function reorderTargets(def:Definition,at:Ref,hint?:NodeHint){
  const targets=new Map<string,-1|1>();
  const state=structureOrder(def,at,hint);
  if(!state)return targets;
  const {host,fragment,node}=resolve(def,at);
  // At section level the only ordering boundary is a bottom-pinned Area.
  // Reuse the two direction checks instead of scanning every cell for
  // every possible destination of a large table.
  if(node&&fragment&&state.ids===fragment.rootIds&&!at.band&&!at.formatId&&
    !state.ids.slice(0,-1).some(id=>nodeAt(fragment,id).props?.verticalAlign==='bottom')){
    for(let i=0;i<state.ids.length;i++){
      const id=state.ids[i];
      if(i<state.index&&!state.up)targets.set(id,-1);
      if(i>state.index&&!state.down&&nodeAt(fragment,id).props?.verticalAlign!=='bottom')targets.set(id,1);
    }
    return targets;
  }
  // For rows the two checks in structureOrder cover the whole body.
  // Visiting each intermediate row would validate the entire grid each time.
  if(node?.type==='table-row'&&fragment){
    const parent=owner(fragment,node.id,hint);
    if(parent?.type==='table'&&state.ids===parent.rowIds){
      for(let i=parent.props?.headerRowCount??0;i<state.ids.length;i++){
        if(i<state.index&&!state.up)targets.set(state.ids[i],-1);
        if(i>state.index&&!state.down)targets.set(state.ids[i],1);
      }
      return targets;
    }
  }
  for(const delta of [-1,1] as const){
    if(delta===-1?state.up:state.down)continue;
    const copy=[...state.ids];
    for(let i=state.index+delta;i>=0&&i<copy.length;i+=delta){
      const target=copy[i];
      try{if(node&&fragment)nodeReorder(host,fragment,node,copy,delta,hint);}
      catch{break;}
      targets.set(target,delta);
    }
  }
  return targets;
}
export function structureOrder(definition:Definition,at:Ref,hint?:NodeHint){
  if(at.part)return;
  const {node,fragment,host,format}=resolve(definition,at);
  if(!node&&(format||at.band))return;
  const ids=node&&fragment?nodeList(fragment,node.id,hint):definition.sections.map(section=>section.id);
  const id=node?.id??at.sectionId;
  const check=(delta:-1|1)=>{
    try{
      const copy=[...ids];
      if(node&&fragment)nodeReorder(host,fragment,node,copy,delta,hint);
      else reorder(copy,id,delta);
      return '';
    }catch(error){return error instanceof Error?error.message:'จัดลำดับไม่ได้';}
  };
  return {ids,index:ids.indexOf(id),up:check(-1),down:check(1)};
}
export type TableSize={columns:number;rows:number};

// A single insertion creates a row node and two nodes plus an inline per cell.
// Bound the interactive allocation independently of the document schema.
export const tableInsertCellLimit=500;
export function tableSizeIssue(size:TableSize,available:number){
  const {columns,rows}=size;
  if(!Number.isSafeInteger(columns)||!Number.isSafeInteger(rows)||columns<2||rows<2)
    return 'ระบุจำนวนเต็มอย่างน้อย 2 ทั้งคอลัมน์และแถว';
  if(columns*rows>tableInsertCellLimit)return 'สร้างได้ครั้งละไม่เกิน '+tableInsertCellLimit+' ช่อง · ลดจำนวนคอลัมน์หรือแถว';
  // Reserve room for text in addition to the default left and right padding.
  const minimum=minimumTrack;
  if(!Number.isFinite(available)||available<minimum*2)return 'พื้นที่แคบเกินไปสำหรับตาราง · ลองลดระยะขอบ';
  if(available/columns<minimum)return 'พื้นที่นี้วางได้ไม่เกิน '+Math.floor(available/minimum)+' คอลัมน์ · ลดจำนวนคอลัมน์';
}
export function newTableWidth(def:Definition,at:Ref){
  const {section,node,fragment}=resolve(def,at);
  const band=at.band&&section[at.band];
  const page=def.pageLayouts?.[section.pageLayoutId??def.book.defaultPageLayoutId]?.page;
  const size=paperSizes[page?.size??'A4'];
  if(!size)return fail('ไม่พบขนาดกระดาษสำหรับตาราง');
  const available=size[page?.orientation==='landscape'?1:0]
    -widthPoints(band?.placement?.left??page?.margin?.left,0)
    -widthPoints(band?.placement?.right??page?.margin?.right,0);
  if(!band&&!at.formatId&&fragment&&node){
    const owner=node.type==='columns'&&at.part?.startsWith('column:')
      ?{group:node,column:node.columns?.[layoutColumn(def,at).index]}
      :node.type==='table'?tableLane(fragment,node.id):undefined;
    if(owner?.column){
      const columns=owner.group.columns!;
      const usable=available-widthPoints(owner.group.props?.gap,0)*(columns.length-1);
      return usable*(owner.column.weight??1)/columns.reduce((n,c)=>n+(c.weight??1),0);
    }
  }
  return available;
}
function addNode(def:Definition,at:Ref,type:string,source?:{scope:string;key:string},pageField?:'current'|'total'|'sectionTotal',position?:{anchor:string;side:'before'|'after'},tablePreset?:'two-columns',layoutWeights?:number[],tableSize?:TableSize):Ref {
  const {section,host,node,fragment,format}=resolve(def,at);
  if(type==='table-row'){
    if(node?.type!=='table'||!fragment||!plainTable(host,fragment,node))return fail('เพิ่มแถวตรงนี้ได้เฉพาะตารางที่ไม่มีแถววนหรือเซลล์ผสาน');
    const nodeId=makeRow(def,fragment,node.columns!.length);
    node.rowIds!.push(nodeId);return {...at,nodeId};
  }
  const cell=node?.type==='table-cell'?node:undefined;
  const lane=node?.type==='columns'&&!at.band?layoutColumn(def,at):undefined;
  if(node&&!cell&&!lane)fail('เลือกส่วนเอกสาร คอลัมน์ หรือตัวเซลล์เป็นตำแหน่งเพิ่ม');
  if(type==='columns'&&(node||at.band||format||section.role==='cover'||!layoutWeights||
     layoutWeights.length<1||layoutWeights.length>3||!layoutWeights.every(w=>Number.isFinite(w)&&w>0)||
     !Number.isFinite(layoutWeights.reduce((a,b)=>a+b,0))))return fail('เลือกคอลัมน์ 1–3 ช่องในเนื้อหาเอกสาร');
  const allowed=lane?['text-block','image','line','table']:cell?['text-block','image','line']:at.band?['text-block','line','image','page-field','table']:[...rootTypes,'image','table-of-contents','columns'];
  if(!allowed.includes(type))fail('ชนิด node นี้วางในตำแหน่งที่เลือกไม่ได้');
  const f=fragment??authored(section);
  const next:DocNode=type==='text-block'||type==='page-field'?text(def):{id:uid(),type,...(type==='line'?{props:{}}:{})};
  if(type==='page-field'){
    if(pageField!=='current'&&pageField!=='total'&&pageField!=='sectionTotal')return fail('เลือกชนิดเลขหน้า');
    next.children=[{id:uid(),type:'system-page-field',field:pageField,width:pt(28)} as Inline];
  }
  if(type==='image'){
    const scopes:Record<string,Schema|undefined>={global:def.globalSchema,section:section.inputSchema,local:format?.inputSchema};
    if(at.band)scopes[at.band]=section[at.band]?.inputSchema;
    if(!source||scopes[source.scope]?.fields[source.key]?.type!=='image')return fail('เลือกตัวแปรภาพในขอบเขตนี้');
    next.props={source,width:pt(120),height:pt(60)};
  }
  if(type==='columns'){
    next.props={gap:pt(12)};
    next.columns=layoutWeights!.map(weight=>({weight,childIds:[]}));
  }
  if(type==='table-of-contents')next.props={textStyleId:Object.keys(def.styles)[0],scope:{kind:'section'}} as DocNode['props'];
  if(type==='table'){
    const {columns=2,rows=1}=tableSize??{};
    if(lane&&!tableSize)return fail('เลือกขนาดตารางสำหรับคอลัมน์');
    let width=90;
    if(tableSize){
      if(tablePreset||(node&&!lane))return fail('ตำแหน่งนี้ไม่รองรับการสร้างตารางตามขนาด');
      const available=newTableWidth(def,at);
      const problem=tableSizeIssue(tableSize,available);
      if(problem)return fail(problem);
      width=available/columns;
    }else if(tablePreset){
      if(node||at.band||format)return fail('สองคอลัมน์วางได้ในเนื้อหา Section');
      const page=def.pageLayouts?.[section.pageLayoutId??def.book.defaultPageLayoutId]?.page;
      const [short,long]=paperSizes[page?.size??'A4']??paperSizes.A4;
      const available=(page?.orientation==='landscape'?long:short)
        -widthPoints(page?.margin?.left,0)-widthPoints(page?.margin?.right,0);
      if(!Number.isFinite(available)||available<=4*defaultCellPadding)
        return fail('ระยะขอบกระดาษเหลือพื้นที่ไม่พอสำหรับสองคอลัมน์');
      width=available/2;
    }
    Object.assign(next,{props:{headerRowCount:0,repeatHeaderRows:false,...(tablePreset?{borderStyle:'none'}:{})},
      columns:Array.from({length:columns},()=>({width:pt(width)})),
      rowIds:Array.from({length:rows},()=>makeRow(def,f,columns))});
  }
  f.nodes[next.id]=next;
  if(position){
    const list=lane?.ids??cell?.childIds??f.rootIds;
    const index=list.indexOf(position.anchor);
    if(index<0)return fail('เลือกตำแหน่งในส่วนเดียวกัน');
    if(position.side==='after'&&f.nodes[position.anchor]?.props?.verticalAlign==='bottom')return fail('Area ท้ายหน้าต้องอยู่ท้าย Section');
    if(host.cellRepeats?.some(r=>r.childTemplateIds.includes(position.anchor)))return fail('แทรกในรายการวนซ้ำต้องแก้พร้อมกฎรายการ');
    list.splice(index+(position.side==='after'?1:0),0,next.id);
  }else if(lane)lane.ids.push(next.id);
  else if(cell)cell.childIds!.push(next.id);
  else insertRoot(f,next.id);
  if(lane)return {...at,nodeId:next.id,part:undefined};
  if(type==='columns')return {...at,nodeId:next.id,part:'column:0'};
  return {...at,nodeId:next.id};
}
export function retainBandRules(band:Band,previous:Band=band){
  for(const field of ['firstNodeIds','lastNodeIds','finalImageIds'] as const){
    const ids=previous[field]?.filter(id=>Object.hasOwn(band.fragment.nodes,id)&&
      (field!=='finalImageIds'||band.fragment.nodes[id].type==='image'));
    if(ids?.length)band[field]=ids;else delete band[field];
  }
}
export function setBandFirstPageItems(band:Band,ids:readonly string[]){
  const selected=new Set(ids);
  const roots=band.fragment.rootIds.filter(id=>selected.has(id));
  if(roots.length)band.firstPageOnly=roots;
  else delete band.firstPageOnly;
}
function remove(def:Definition,at:Ref):Ref{
  const {section,host,format,fragment:f,node}=resolve(def,at);
  if(node&&f){
    canDetach(host,f,node);
    const list=nodeList(f,node.id), parent=owner(f,node.id);
    if(node.type==='table-row'&&list.length<=1)fail('ตารางต้องมีอย่างน้อยหนึ่งแถว');
    if(format&&list===f.rootIds&&list.length<=1)fail('Format ต้องมีอย่างน้อยหนึ่ง node');
    const ids=subtree(f,node);
    if([...ids].some(id=>f.nodes[id].props?.anchorId))fail('รายการนี้มีจุดอ้างอิง ต้องจัดการลิงก์ก่อนลบ');
    for(const id of ids)if(f.nodes[id].type==='area')removeArea(def,section,f.nodes[id]);
    cleanHost(host,ids);list.splice(list.indexOf(node.id),1);
    if(at.band){const band=section[at.band]!;if(band.firstPageOnly)setBandFirstPageItems(band,band.firstPageOnly);}
    for(const id of ids)delete f.nodes[id];
    if(at.band)retainBandRules(section[at.band]!);
    if(host===section.source&&!f.rootIds.length)section.source={kind:'blank'};
    return {...at,nodeId:parent?.id};
  }
  if(format){
    if(formatsFor(def,format.ownerAreaId).length<=1)fail('Area ต้องมีอย่างน้อยหนึ่ง Format');
    protectAnchors(format.fragment.nodes);
    delete def.areaFormats![at.formatId!];
    const area=Object.values(section.source.fragment?.nodes??{}).find(n=>n.type==='area'&&n.props?.areaId===format.ownerAreaId);
    return {sectionId:section.id,nodeId:area?.id};
  }
  if(at.band){delete section[at.band];return {sectionId:section.id};}
  if(def.sections.length<=1)fail('เอกสารต้องมีอย่างน้อยหนึ่ง Section');
  protectAnchors(section.source.fragment?.nodes);
  for(const n of Object.values(section.source.fragment?.nodes??{}))if(n.type==='area')removeArea(def,section,n);
  const i=def.sections.indexOf(section);def.sections.splice(i,1);
  return {sectionId:def.sections[Math.min(i,def.sections.length-1)].id};
}
export type MoveBinding={id:string;key:string;format:string};
export class FormatBindingRequired extends Error{
  constructor(message:string,readonly fields:MoveBinding[]){super(message);}
}
function rebindFormats(formats:Format[],source:Section,target:Section,area:boolean,bindings?:Record<string,string>){
  const required=new Map<string,MoveBinding>();
  const edits:{inline:Inline;id:string}[]=[];
  for(const format of formats){
    const refs=Object.values(format.fragment.nodes).flatMap(node=>node.type==='text-block'
      ?(node.children??[]).filter(i=>i.type==='field-ref'&&i.scope==='section'&&i.key):[]);
    const other=sectionBinding(format,new Set(refs));
    if(other)fail('Format '+format.key+' ผูกกับ '+other+' ของ Section '+source.label);
    for(const inline of refs){
      const key=inline.key!,id=area?JSON.stringify([format.key,key]):key;
      required.set(id,{id,key,format:format.key});
      edits.push({inline,id});
    }
  }
  const fields=[...required.values()];
  if(!fields.length)return;
  const first=fields[0];
  if(!bindings)throw new FormatBindingRequired('Format '+first.format+' ผูกกับ '+first.key+' ของ Section '+source.label,fields);
  for(const field of fields){
    const type=source.inputSchema.fields[field.key]?.type;
    if(!['string','date','link'].includes(type)||!own(bindings,field.id)||!own(target.inputSchema.fields,bindings[field.id])||
      target.inputSchema.fields[bindings[field.id]].type!==type)fail('เลือกตัวแปรปลายทางชนิดเดียวกับ '+field.key);
  }
  for(const {inline,id} of edits)inline.key=bindings[id];
}
function layoutColumn(def:Definition,at:Ref){
  const {node,fragment,section}=resolve(def,at);
  const index=Number(at.part?.slice(7));
  if(at.formatId||(!at.band&&section.role==='cover')||!fragment||node?.type!=='columns'||!fragment.rootIds.includes(node.id)||!node.columns||at.part!=='column:'+index||!node.columns[index]?.childIds)
    throw Error('เลือกคอลัมน์ในชุดคอลัมน์บนกระดาษ');
  return {columns:node.columns,index,ids:node.columns[index].childIds!,fragment};
}
function move(def:Definition,at:Ref,to:Ref,bindings?:Record<string,string>):Ref {
  const from=resolve(def,at), target=resolve(def,to);
  if(to.part?.startsWith('column:')){
    const targetColumn=layoutColumn(def,to),node=from.node;
    if(!node||!from.fragment||from.host!==target.host||at.part||!['text-block','image','line'].includes(node.type))
      return fail('ย้ายได้เฉพาะข้อความ ภาพ หรือเส้นในชุดคอลัมน์เดียวกัน');
    const source=targetColumn.columns.find(column=>column.childIds?.includes(node.id));
    if(!source?.childIds||source.childIds===targetColumn.ids)return fail('เลือกคอลัมน์อื่นในชุดเดียวกัน');
    canDetach(from.host,from.fragment,node);
    source.childIds.splice(source.childIds.indexOf(node.id),1);targetColumn.ids.push(node.id);return at;
  }
  if(from.format&&!from.node){
    const area=areaIdOf(target.node);
    if(area===from.format.ownerAreaId)fail('เลือก Area ปลายทางที่ต่างจากเดิม');
    if(formatsFor(def,from.format.ownerAreaId).length<=1)fail('Area เดิมต้องเหลืออย่างน้อยหนึ่ง Format');
    key(from.format.key,Object.fromEntries(formatsFor(def,area).map(([,f])=>[f.key,true])));
    if(from.section!==target.section)rebindFormats([from.format],from.section,target.section,false,bindings);
    from.format.ownerAreaId=area;
    return {sectionId:to.sectionId,formatId:at.formatId};
  }
  const f=from.fragment,node=from.node;
  if(!f||!node)return fail('รายการนี้ย้ายไปปลายทางใหม่ไม่ได้');
  if(node.type==='area'){
    if(to.nodeId||to.formatId||to.band||from.section===target.section)fail('เลือก Section อื่นเป็นปลายทาง');
    if(node.props?.verticalAlign==='bottom')fail('Area ท้ายหน้าต้องคงตำแหน่งใน Section เดิม');
    const aid=areaIdOf(node), field=areaField(def,from.section,aid);
    const destination=authored(target.section);
    if(own(destination.nodes,node.id))fail('ปลายทางมี node id นี้อยู่แล้ว');
    if(field.schema===from.section.inputSchema){
      key(field.key,target.section.inputSchema.fields);
      target.section.inputSchema.fields[field.key]=field.field;
      delete field.schema.fields[field.key];
    }
    rebindFormats(formatsFor(def,aid).map(([,format])=>format),from.section,target.section,true,bindings);
    const ids=nodeList(f,node.id);ids.splice(ids.indexOf(node.id),1);
    delete f.nodes[node.id];if(!f.rootIds.length)from.section.source={kind:'blank'};
    destination.nodes[node.id]=node;insertRoot(destination,node.id);
    return {...to,nodeId:node.id};
  }
  const toCell=cellMoveTarget(from,target);
  const list=nodeList(f,node.id);list.splice(list.indexOf(node.id),1);toCell.childIds!.push(node.id);
  return {...to,nodeId:node.id};
}
function cellMoveTarget(from:ReturnType<typeof resolve>,target:ReturnType<typeof resolve>,hint?:NodeHint,toHint?:NodeHint){
  const {node,fragment:f}=from;
  if(!node||!f)return fail('เลือกกล่องข้อความหรือรูปภาพ');
  if(!['text-block','image'].includes(node.type)||from.host!==target.host||target.node?.type!=='table-cell')
    fail('ย้ายข้อความหรือภาพได้ระหว่างเซลล์ในโครงเดียวกัน');
  const fromCell=owner(f,node.id,hint), toCell=target.node!;
  const row=fromCell?owner(f,fromCell.id,hint?.parent):undefined;
  if(fromCell?.type!=='table-cell'||toCell===fromCell||!row||owner(f,toCell.id,toHint)!==row||
    from.host.rowGroups?.some(group=>group.rowTemplateIds.includes(row.id)||group.memberRepeat.rowTemplateId===row.id||group.memberRepeat.emptyRowTemplateId===row.id)||from.host.cellRepeats?.some(r=>[fromCell.id,toCell.id].includes(r.cellId)))
    fail('เลือกเซลล์ในแถวเดียวกันที่ไม่ติดกฎกลุ่มแถวหรือการวนในเซลล์');
  canDetach(from.host,f,node);
  return toCell;
}
export function canMoveBetweenCells(def:Definition,at:Ref,to:Ref,hint?:NodeHint,toHint?:NodeHint){
  try{cellMoveTarget(resolve(def,at),resolve(def,to),hint,toHint);return true;}catch{return false;}
}
function layoutLength(length:Length){
  if(!['pt','mm'].includes(length.unit)||!Number.isFinite(lengthInPoints(length))||length.value<0)fail('กรอกระยะตั้งแต่ 0 ขึ้นไป');
}
function ensureCellContentWidth(table:DocNode,fragment:Fragment){
  const widths=(table.columns??[]).map(column=>column.width?lengthInPoints(column.width):0);
  for(const rowId of table.rowIds??[]){
    const row=fragment.nodes[rowId];
    for(const [index,cellId] of (row.cellIds??[]).entries()){
      const cell=fragment.nodes[cellId],props=cell.props;
      const start=props?.columnIndex??index;
      const width=widths.slice(start,start+(props?.colSpan??1)).reduce((sum,value)=>sum+value,0);
      const left=props?.padding?.left,right=props?.padding?.right;
      const inset=(left?lengthInPoints(left):defaultCellPadding)+(right?lengthInPoints(right):defaultCellPadding);
      if(!Number.isFinite(width)||width<=inset)fail('คอลัมน์แคบเกินระยะขอบในเซลล์ · เหลือพื้นที่ให้เนื้อหาด้วย');
    }
  }
}
export function frameAvailableWidth(def:Definition,section:Section,band:Band,fragment:Fragment,id:string){
  const parent=owner(fragment,id);
  if(parent?.type==='table-cell'){
    const row=owner(fragment,parent.id),table=row&&owner(fragment,row.id);
    const start=parent.props?.columnIndex??row?.cellIds?.indexOf(parent.id)??0;
    const width=table?.columns?.slice(start,start+(parent.props?.colSpan??1))
      .reduce((sum,column)=>sum+(column.width?lengthInPoints(column.width):0),0)??0;
    const {left,right}=parent.props?.padding??{};
    return width-(left?lengthInPoints(left):defaultCellPadding)-(right?lengthInPoints(right):defaultCellPadding);
  }
  if(parent?.type!=='columns')return 0;
  const columns=parent.columns??[],lane=columns.find(column=>column.childIds?.includes(id));
  const page=def.pageLayouts?.[section.pageLayoutId??def.book.defaultPageLayoutId]?.page;
  const [short,long]=paperSizes[page?.size??'A4']??paperSizes.A4;
  const left=band.placement?.left??page?.margin?.left,right=band.placement?.right??page?.margin?.right;
  const gap=parent.props?.gap?lengthInPoints(parent.props.gap):0;
  const available=(page?.orientation==='landscape'?long:short)-(left?lengthInPoints(left):0)-(right?lengthInPoints(right):0)-gap*(columns.length-1);
  return available*(lane?.weight??1)/columns.reduce((sum,column)=>sum+(column.weight??1),0);
}
export function frameInsets(geometry:FrameGeometry){
  const stroke=geometry.border?.width?lengthInPoints(geometry.border.width):.5;
  const inset=(side:typeof paddingSides[number])=>stroke+(geometry.padding?.[side]?lengthInPoints(geometry.padding[side]!):0);
  return {horizontal:inset('left')+inset('right'),vertical:inset('top')+inset('bottom')};
}
export type DividerLimits={min:number;max:number;minReason?:string;maxReason?:string};

const editableWidthStep=.01;
function widthPoints(length:Length|undefined,whenAbsent:number){
  if(length===undefined)return whenAbsent;
  return length && ['pt','mm'].includes(length.unit) && Number.isFinite(length.value) && length.value>=0
    ?lengthInPoints(length):NaN;
}

type LinkedTable={at:Ref;table:DocNode;fragment:Fragment};
type LinkedGrid={body:LinkedTable;ending:LinkedTable;available:number};

const linkedWidthTolerance=1e-6;

function linkedGrid(def:Definition,section:Section,requireEnabled=true):LinkedGrid|undefined{
  const fragment=section.source.fragment;
  if(!fragment||fragment.rootIds.length!==2)return;
  const [bodyId,endingId]=fragment.rootIds;
  const root=nodeAt(fragment,bodyId),endingRoot=nodeAt(fragment,endingId);
  if(endingRoot?.type!=='area'||endingRoot.props?.verticalAlign!=='bottom')return;
  const tableFor=(node:DocNode|undefined):LinkedTable|undefined=>{
    if(node?.type==='table')return {at:{sectionId:section.id,nodeId:node.id},table:node,fragment};
    if(node?.type!=='area'||!node.props?.areaId)return;
    const formats=formatsFor(def,node.props.areaId);
    if(formats.length!==1)return;
    const [[formatId,format]]=formats;
    const [tableId]=format.fragment.rootIds;
    const table=format.fragment.nodes[tableId];
    if(format.fragment.rootIds.length===1&&table?.type==='table')
      return {at:{sectionId:section.id,formatId,nodeId:table.id},table,fragment:format.fragment};
  };
  const body=tableFor(root),ending=tableFor(endingRoot);
  if(!body||!ending||(requireEnabled&&!body.table.props?.extendVerticalBordersToBodyEnd))return;
  const page=def.pageLayouts?.[section.pageLayoutId??def.book.defaultPageLayoutId]?.page;
  const size=paperSizes[page?.size??'A4'];
  if(!size)return;
  const available=size[page?.orientation==='landscape'?1:0]
    -widthPoints(page?.margin?.left,0)-widthPoints(page?.margin?.right,0);
  return {body,ending,available};
}

// Mirror Core's column-rule scope before offering the footer endpoint.
export function canReachFooter(def:Definition,section:Section,id:string){
  const f=section.source.fragment,footer=section.footer;
  if(!f||f.rootIds[0]!==id||section.role==='cover'||!footer||footer.fragment.nodes[footer.fragment.rootIds[0]]?.type!=='table'||
    (section.footerMode??'all')!=='all'||footer.firstPageOnly?.length||footer.placement||footer.sizing?.mode==='fixed'||
    widthPoints(footer.gap,0)>0||(section.header&&((section.headerMode??'all')!=='all'||section.header.firstPageOnly?.length)))return false;
  const table=f.nodes[id],p=table?.props;
  const plain=(t:DocNode,fragment:Fragment)=>!!t.rowIds?.length&&t.rowIds.every(row=>
    fragment.nodes[row]?.cellIds?.every(cell=>(fragment.nodes[cell]?.props?.colSpan??1)===1));
  if(table?.type!=='table'||(table.columns?.length??0)<2||p?.tableOffsetRatio||
    (p?.borders?.insideVertical?.style??p?.borderStyle??'single')!=='single'||!plain(table,f))return false;
  if(f.rootIds.length===1)return true;
  const pair=linkedGrid(def,section,false);
  return !!pair&&plain(pair.ending.table,pair.ending.fragment)&&
    !checkLinkedWidths(pair,linkedWidths(pair.body),linkedWidths(pair.ending));
}

export function linkedGridFor(def:Definition,at:Ref){
  const section=def.sections.find(item=>item.id===at.sectionId);
  const pair=section&&linkedGrid(def,section);
  const key=refKey(at);
  if(pair&&(key===refKey(pair.body.at)||key===refKey(pair.ending.at)))return pair;
}

function linkedWidths(member:LinkedTable){
  return (member.table.columns??[]).map(column=>widthPoints(column.width,NaN));
}

function checkLinkedWidths(pair:LinkedGrid,widths:number[],endingWidths:number[]){
  if(!widths.length||widths.length!==endingWidths.length)
    return 'ตารางเนื้อหากับตารางท้าย Section ต้องมีจำนวนคอลัมน์เท่ากัน';
  for(const [index,width] of widths.entries()){
    const column='คอลัมน์ '+(index+1);
    if(!Number.isFinite(width)||width<=0||!Number.isFinite(endingWidths[index])||endingWidths[index]<=0)
      return column+' ต้องกว้างกว่า 0 pt ทั้งสองตาราง';
    if(Math.abs(width-endingWidths[index])>=linkedWidthTolerance)
      return column+' กว้างต่างกัน · เนื้อหา '+width+' pt / ท้าย Section '+endingWidths[index]+' pt';
  }
  const total=widths.reduce((sum,width)=>sum+width,0);
  const endingTotal=endingWidths.reduce((sum,width)=>sum+width,0);
  if(Math.max(total,endingTotal)>pair.available+linkedWidthTolerance)
    return 'ความกว้างรวม '+Math.max(total,endingTotal).toFixed(2)+' pt เกินพื้นที่ '+pair.available.toFixed(2)+' pt · ลดความกว้างคอลัมน์อื่นเพื่อชดเชย';
  for(const [member,values] of [[pair.body,widths],[pair.ending,endingWidths]] as const){
    for(const rowId of member.table.rowIds??[]){
      const row=member.fragment.nodes[rowId];
      for(const [index,cellId] of (row?.cellIds??[]).entries()){
        const props=member.fragment.nodes[cellId]?.props;
        const start=props?.columnIndex??index;
        const width=values.slice(start,start+(props?.colSpan??1)).reduce((sum,value)=>sum+value,0);
        const padding=widthPoints(props?.padding?.left,defaultCellPadding)+widthPoints(props?.padding?.right,defaultCellPadding);
        if(!Number.isFinite(padding)||width<=padding)
          return 'คอลัมน์ '+(start+1)+' แคบเกินไป · ต้องมากกว่า '+padding+' pt เพื่อเหลือพื้นที่หลังหักขอบเซลล์';
      }
    }
  }
}

export function linkedColumnIssue(def:Definition){
  for(const section of def.sections){
    const pair=linkedGrid(def,section);
    if(!pair)continue;
    const message=checkLinkedWidths(pair,linkedWidths(pair.body),linkedWidths(pair.ending));
    if(message)return {at:pair.body.at,message};
  }
}

type WidthContext={definition:Definition;at:Ref;scan?:LiteralScan};
type WidthStyle={fontSize?:Length;fontFamilyKey?:string;fontWeight?:string;fontStyle?:string;
  font?:{releaseId?:string;weight?:number;style?:string}};
// Exists only while measuring windowed body cells. The generator is discarded
// on a font revision, edit, cancellation or change of drag direction.
type LiteralScan={style?:WidthStyle;size?:number;font?:string;labels:Map<string,number>;digits?:(text:string)=>number};
export function windowWidthContext(definition:Definition,at:Ref):WidthContext{
  return {definition,at,scan:{labels:new Map()}};
}
const wordBreaks=new Intl.Segmenter('th',{granularity:'word'});
const glyphBreaks=new Intl.Segmenter('th',{granularity:'grapheme'});
let measureContext:CanvasRenderingContext2D|null|undefined;
let canvasFont:string|undefined;
let widthCache=new WeakMap<Definition,Map<string,Map<string,number>>>();
// Literal runs survive immutable edits to neighbouring rows. Always compare
// the resolved style and text as callers can also edit definitions in place.
let literalWidths=new WeakMap<DocNode,{font:string;size:number;text:string;width:number}>();
let fontRevision=0;
export function widthFontRevision(){return fontRevision;}
export function invalidateTextWidths(){
  widthCache=new WeakMap();literalWidths=new WeakMap();canvasFont=undefined;fontRevision++;
}
function measureWord(def:Definition,word:string,font:string,size:number){
  if(measureContext===undefined&&typeof document!=='undefined'){
    measureContext=document.createElement('canvas').getContext('2d');
    document.fonts?.addEventListener('loadingdone',invalidateTextWidths);
  }
  let faces=widthCache.get(def);
  if(!faces){faces=new Map();widthCache.set(def,faces);}
  let cache=faces.get(font);
  if(!cache){cache=new Map();faces.set(font,cache);}
  let units=cache.get(word);
  if(units===undefined){
    if(measureContext){
      // A large reference em avoids hinting and fractional-pixel rounding at small paper sizes.
      if(canvasFont!==font){measureContext.font=font;canvasFont=font;}
      const measured=measureContext.measureText(word);
      units=(Math.max(0,measured.actualBoundingBoxLeft)+Math.max(measured.width,measured.actualBoundingBoxRight))/100;
    }else{
      // Document-only consumers have no browser font service. Reserve one em per grapheme.
      units=Array.from(glyphBreaks.segment(word)).length;
    }
    cache.set(word,units);
  }
  return units*size;
}

function measurementFont(def:Definition,style?:WidthStyle,override?:InlineStyle){
  const familyStyle=override?.familyStyleId?def.styles[override.familyStyleId] as WidthStyle|undefined:undefined;
  const release=familyStyle?.font?.releaseId??style?.font?.releaseId;
  const family=release&&typeof document!=='undefined'
    ?document.documentElement.style.getPropertyValue('--release-'+CSS.escape(release)):'';
  const weight=override?.bold===undefined?(style?.font?.weight??style?.fontWeight??'normal'):(override.bold?700:400);
  const slant=override?.italic===undefined?(style?.font?.style??style?.fontStyle??'normal'):(override.italic?'italic':'normal');
  return slant+' '+weight+' 100px '+(family?family+', ':'')+'FlowDocLab, sans-serif';
}

export const digitRunThreshold=128;
const bundledFont=/^normal (300|400|normal) 100px ("Sarabun", )?FlowDocLab, sans-serif$/;

// A cold canvas would only start fetching its fallback on the first word.
// Request just the relevant bundled faces without measuring or waiting.
export function warmWindowFonts(def:Definition,columns:({style:string;runs:{length:number}}|undefined)[]){
  if(typeof document==='undefined'||!document.fonts?.load)return;
  const weights=new Set<string>();
  for(const column of columns){
    if(!column||column.runs.length<digitRunThreshold)continue;
    const style=def.styles[column.style] as WidthStyle|undefined;
    if(widthPoints(style?.fontSize,0)<=0)continue;
    const face=bundledFont.exec(measurementFont(def,style));
    if(face)weights.add(face[1]==='normal'?'400':face[1]);
  }
  for(const weight of weights){
    void document.fonts.load(weight+' 100px FlowDocLab','0123456789').catch(()=>{ /* regular measurement still works */ });
  }
}

// The two bundled, upright FlowDocLab faces have constant ASCII digit
// advances, no overhang and no default pair adjustments for decimal runs.
// The asset test pins their bytes. A local Sarabun can precede FlowDocLab:
// changing only the fallback must change EVERY digit or we cannot use it.
function bundledDigitAdvance(def:Definition,font:string){
  if(typeof document==='undefined'||document.fonts?.status!=='loaded'||!document.fonts.forEach)return;
  const face=bundledFont.exec(font);
  if(!face)return;
  const weight=face[1]==='normal'?'400':face[1];
  let matches=0,loaded=false;
  document.fonts.forEach(f=>{
    if(f.family==='FlowDocLab'&&f.weight===weight&&f.style==='normal'){
      matches++;
      loaded=f.status==='loaded';
    }
  });
  if(matches!==1||!loaded)return;
  const advance=weight==='400'?55:54.5;
  // Batch by face so probing ten digits costs at most two font switches.
  if(face[2]){
    const alternate=font.replace('FlowDocLab, sans-serif','monospace');
    for(const digit of '0123456789')if(measureWord(def,digit,alternate,1)===advance/100)return;
  }
  for(const digit of '0123456789')if(measureWord(def,digit,font,1)!==advance/100)return;
  return advance;
}

function indexedDigits(def:Definition,font:string,size:number,requireUniform:boolean){
  let advance:number|undefined,checked=false;
  const widths:number[]=[];
  return (text:string)=>{
    if(text.length>6)return measureWord(def,text,font,size);
    if(!checked){
      advance=bundledDigitAdvance(def,font);
      checked=true;
    }
    if(!advance)return requireUniform?NaN:measureWord(def,text,font,size);
    const n=text.length;
    if(widths[n]!==undefined)return widths[n];
    // Keep the actual canvas result (including ink and rounding) per length.
    const units=measureWord(def,text,font,1);
    if(units!==advance*n/100){
      advance=undefined;
      if(requireUniform)return NaN;
    }
    return widths[n]=units*size;
  };
}

const labelledNumber=/^([a-zA-Z\u0e01-\u0e3a\u0e40-\u0e4e ]+) ([0-9]+)$/;
// Only these suffixes can share a measurement, and only after the face
// and actual ink for the sampled length have been verified on drag.
export function windowDigitPrefix(value:string){
  if(/^[0-9]{1,6}$/.test(value))return '';
  const match=value.length<=160&&labelledNumber.exec(value);
  return match&&match[2].length<=6?match[1]:undefined;
}

function scannedLiteralWidth(def:Definition,scan:LiteralScan,font:string,size:number,value:string){
  if(/^[0-9]+$/.test(value))return scan.digits?scan.digits(value):measureWord(def,value,font,size);
  // A plain space separates the word label from a final decimal token.
  // Keep joined IDs, signs, decimal points, NBSP and punctuation intact.
  const serial=labelledNumber.exec(value);
  const label=serial?serial[1]:value;
  let width=scan.labels.get(label);
  if(width===undefined){
    width=0;
    for(const part of wordBreaks.segment(label)){
      if(part.segment.trim())width=Math.max(width,measureWord(def,part.segment,font,size));
    }
    if(scan.labels.size<256&&label.length<=160)scan.labels.set(label,width);
  }
  if(!serial)return width;
  return Math.max(width,scan.digits?scan.digits(serial[2]):measureWord(def,serial[2],font,size));
}

// The index accepts one unstyled literal per cell, with the same resolved
// style and default insets throughout the track. Verify the face only on drag.
export const plainWindowFloor=2*defaultCellPadding+editableWidthStep;
export function windowLiteralMinimum(def:Definition,styleId:string,runs:number,requireUniform=false){
  // NaN rejects the whole group. The caller retries from exact text runs.
  if(requireUniform&&runs<digitRunThreshold)return ()=>NaN;
  const style=def.styles[styleId] as WidthStyle|undefined;
  const size=widthPoints(style?.fontSize,0);
  if(size<=0)return ()=>plainWindowFloor;
  const font=measurementFont(def,style),scan:LiteralScan={labels:new Map()};
  // Avoid probing up to twenty glyphs on small or already folded columns.
  if(runs>=digitRunThreshold)scan.digits=indexedDigits(def,font,size,requireUniform);
  return (text:string)=>{
    const width=scannedLiteralWidth(def,scan,font,size,text);
    return 2*defaultCellPadding+Math.max(editableWidthStep,Math.ceil(width*100)/100);
  };
}

function paragraphContentWidth(ctx:WidthContext,node:DocNode,wholeLine=false){
  const {definition:def,at}=ctx;
  const {section,format}=resolve(def,at),band=at.band?section[at.band]:undefined;
  const baseId=node.props?.textStyleId??band?.baseTextStyleId??'';
  let widest=0,line=0;
  for(const inline of node.children??[]){
    if(inline.type==='line-break'){line=0;continue;}
    const style=def.styles[inline.textStyleId??baseId] as WidthStyle|undefined;
    const override=inline.styleOverride;
    const size=override?.fontSizePt??widthPoints(style?.fontSize,0);
    if(size<=0)continue;
    let value=inline.text??'';
    const literal=!wholeLine&&inline.type==='text'&&node.children?.length===1;
    const scan=literal&&!override?ctx.scan:undefined;
    let font:string;
    if(scan){
      if(scan.style!==style||scan.size!==size||!scan.font){
        scan.style=style;scan.size=size;scan.font=measurementFont(def,style);
        scan.labels.clear();
      }
      font=scan.font;
    }else font=measurementFont(def,style,override);
    const consider=(word:string)=>{if(word.trim())widest=Math.max(widest,measureWord(def,word,font,size));};
    if(literal){
      const hit=literalWidths.get(node);
      if(hit&&hit.text===value&&hit.size===size&&hit.font===font)return hit.width;
    }
    if(inline.type==='field-ref'&&inline.key){
      // The Build tag is atomic. A supplied default is also representative of the printed value.
      consider('{{'+inline.key+'}}');
      const source=inline.scope==='global'?def.globalSchema:inline.scope==='section'?section.inputSchema:
        inline.scope===at.band&&band?band.inputSchema:inline.scope==='local'?format?.inputSchema:undefined;
      const sample=source?.fields[inline.key]?.default;
      if(typeof sample==='string'||typeof sample==='number')value=String(sample);
    }
    if(wholeLine){
      for(const [i,part] of value.split(/\r?\n/).entries()){
        if(i)line=0;
        line+=measureWord(def,part,font,size);
        widest=Math.max(widest,line);
      }
    }else if(scan)widest=scannedLiteralWidth(def,scan,font,size,value);
    else if(/^[0-9]+$/.test(value))consider(value);
    else for(const part of wordBreaks.segment(value))consider(part.segment);
    if(literal)literalWidths.set(node,{font,size,text:value,width:Math.ceil(widest*100)/100});
  }
  return Math.ceil(widest*100)/100;
}

/** Minimum inner width for the current text and displayed bindings, in document points. */
export function frameContentWidth(definition:Definition,at:Ref):number{
  const {fragment,node,section}=resolve(definition,at);
  const band=at.band?section[at.band]:undefined;
  if(!band||!fragment||!node)return 0;
  const ctx={definition,at};
  const legacy=node.type==='text-block'&&node.props?.outline;
  if(!legacy&&node.type!=='frame')return 0;
  const paragraphs=legacy?[node]:(node.childIds??[]).map(id=>fragment.nodes[id]).filter(n=>n?.type==='text-block');
  const minimum=paragraphs.reduce((max,p)=>Math.max(max,paragraphContentWidth(ctx,p)),0);
  const inset=legacy?frameInsets(legacyFrameGeometry(node)).horizontal:frameInsets(node.props??{}).horizontal;
  const current=widthPoints(node.props?.width,frameAvailableWidth(definition,section,band,fragment,node.id));
  // A previously narrow frame can widen immediately without forcing older content to reflow first.
  return Math.max(0,Math.min(minimum,current-inset));
}

// A cell or layout column stacks these children. Only the widest child sets its minimum.
function contentMinimum(fragment:Fragment,ids:string[],existingWidth:number,ctx?:WidthContext){
  let width=editableWidthStep,floor=editableWidthStep,reason='พื้นที่สำหรับเนื้อหา';
  for(const id of ids){
    const child=nodeAt(fragment,id);
    if(!child)return;
    const props=child.props;
    let required:number,label:string;
    if(child.type==='table'&&ctx&&ctx.at.part?.startsWith('column:')&&!ctx.at.band){
      const grid=paperTableMetrics(ctx.definition,{...ctx.at,nodeId:id,part:undefined});
      if(!grid||grid.total>existingWidth+1e-6)return;
      required=grid.minTotal*existingWidth/grid.total;
      label='ตารางและเนื้อหาในเซลล์';
    }else if(child.type==='frame'){
      const border=widthPoints(props?.border?.width,.5);
      const inset=2*border+widthPoints(props?.padding?.left,0)+widthPoints(props?.padding?.right,0);
      const text=ctx?frameContentWidth(ctx.definition,{...ctx.at,nodeId:id,part:undefined}):0;
      required=widthPoints(props?.width,inset+Math.max(editableWidthStep,text));
      if(!Number.isFinite(inset)||required<=inset)return;
      label=props?.width?'กรอบขนาดคงที่':text?'ข้อความในกรอบ':'ขอบในของกรอบ';
    }else if(child.type==='text-block'){
      const inset=props?.outline?frameInsets(legacyFrameGeometry(child)).horizontal:0;
      const text=ctx?paragraphContentWidth(ctx,child):0;
      floor=Math.max(floor,inset+editableWidthStep);
      required=Math.max(inset+editableWidthStep,Math.min(existingWidth,inset+text));
      label=text?'ข้อความใน'+(props?.outline?'กรอบ':'ช่อง'):'ขอบในของกรอบข้อความ';
    }else if(child.type==='line'||child.type==='image'){
      required=widthPoints(props?.width,child.type==='line'?editableWidthStep:NaN);
      label=child.type==='line'?'ความยาวเส้น':'ความกว้างภาพ';
    }else return;
    if(!Number.isFinite(required))return;
    if(required>width){width=required;reason=label;}
  }
  return {width,reason,floor};
}

// A growing track already fits its current text minimum (capped at the
// current inner width). Only padding and outlines can impose a higher floor.
export function windowCellFloor(fragment:Fragment,cell:DocNode){
  if(cell.type!=='table-cell'||!cell.childIds)return;
  const pad=widthPoints(cell.props?.padding?.left,defaultCellPadding)+widthPoints(cell.props?.padding?.right,defaultCellPadding);
  let floor=editableWidthStep;
  for(const id of cell.childIds){
    const child=nodeAt(fragment,id);
    if(child?.type!=='text-block')return;
    if(child.props?.outline)floor=Math.max(floor,frameInsets(legacyFrameGeometry(child)).horizontal+editableWidthStep);
  }
  return pad+floor;
}

// For plain text cells the natural minimum can exceed today's track width.
// Keep it uncapped so growing a track cannot make a later shrink lose text.
export function windowCellMinimum(fragment:Fragment,cell:DocNode,ctx:WidthContext){
  if(cell.type!=='table-cell'||!cell.childIds||cell.childIds.some(id=>nodeAt(fragment,id)?.type!=='text-block'))return;
  const pad=widthPoints(cell.props?.padding?.left,defaultCellPadding)+widthPoints(cell.props?.padding?.right,defaultCellPadding);
  const content=contentMinimum(fragment,cell.childIds,Infinity,ctx);
  if(!content||!Number.isFinite(pad))return;
  return {natural:pad+content.width,floor:pad+content.floor};
}

const sumWidths=(widths:number[])=>widths.reduce((sum,width)=>sum+width,0);
const minimumTrack=2*defaultCellPadding+12;

// Only independent body tables have the same tracks in Build, Preview and export.
// Preserve already narrow legacy columns, but never squeeze them further.
export function paperTableMetrics(definition:Definition,at:Ref,measureLines=false){
  const grid=plainBodyTable(definition,at);
  if(!grid)return;
  const {table,fragment}=grid,available=newTableWidth(definition,at);
  const widths=table.columns!.map(c=>widthPoints(c.width,NaN)),total=sumWidths(widths);
  if(!Number.isFinite(available)||available<=0||!widths.every(w=>Number.isFinite(w)&&w>0))return;
  const minimum=widths.map(w=>Math.min(w,minimumTrack)),preferred=[...minimum];
  const ctx={definition,at};
  for(const row of table.rowIds!){
    for(const [index,id] of fragment.nodes[row].cellIds!.entries()){
      const cell=fragment.nodes[id],pad=cell.props?.padding;
      const inset=widthPoints(pad?.left,defaultCellPadding)+widthPoints(pad?.right,defaultCellPadding);
      const content=contentMinimum(fragment,cell.childIds??[],widths[index]-inset,ctx);
      if(!content||!Number.isFinite(inset)||inset+content.width>widths[index]+1e-7)return;
      minimum[index]=Math.max(minimum[index],inset+content.width);
      if(measureLines)for(const childId of cell.childIds??[]){
        const child=fragment.nodes[childId];
        if(child.type!=='text-block')continue;
        const frame=child.props?.outline?frameInsets(legacyFrameGeometry(child)).horizontal:0;
        // Canvas measures at a reference em. Reserve a collapsed border and
        // glyph rounding at paper zoom so a fitting Thai line stays together.
        const line=paragraphContentWidth(ctx,child,true);
        const allowance=Math.max(3,line*.02);
        preferred[index]=Math.max(preferred[index],inset+frame+line+allowance);
      }
    }
  }
  const minTotal=Math.max(...minimum.map((m,i)=>m*total/widths[i]));
  const ratio=table.props?.tableOffsetRatio??0;
  if(!Number.isFinite(ratio)||ratio<0||ratio>1)return;
  const movable=definition.sections.find(s=>s.id===at.sectionId)?.role!=='cover'&&!table.props?.extendVerticalBordersToBodyEnd;
  const free=Math.max(0,available-total);
  return {widths,total,available,minimum,minTotal,preferred:preferred.map((w,i)=>Math.max(w,minimum[i])),
    movable,ratio,left:free*ratio,right:free*(1-ratio)};
}

export function edgeLimit(plan:NonNullable<ReturnType<typeof paperTableMetrics>>,edge:'left'|'right'){
  return plan.available-(edge==='left'?plan.right:plan.left);
}

function setTableOffset(table:DocNode,ratio:number){
  if(!Number.isFinite(ratio)||ratio < -1e-7||ratio>1+1e-7)return fail('ตำแหน่งตารางอยู่นอกพื้นที่เนื้อหา');
  if(ratio<1e-7){
    if(table.props)delete table.props.tableOffsetRatio;
  }else (table.props??={}).tableOffsetRatio=ratio>1-1e-7?1:Math.abs(ratio-.5)<1e-7 ? .5 : ratio;
}

// Keep the original ratios until a column hits its own minimum. Redistribute
// only the remaining space, so a wide image never steals the next cell's room.
function fitTracks(preferred:number[],minimum:number[],total:number){
  if(sumWidths(minimum)>total+1e-7)return fail('พื้นที่ไม่พอสำหรับคอลัมน์นี้ · ขยายตารางหรือลดเนื้อหาในช่องก่อน');
  const widths=[...preferred];
  let open=widths.map((_,i)=>i),free=total;
  while(open.length){
    const ratio=free/sumWidths(open.map(i=>preferred[i]));
    const rest=[];
    for(const i of open){
      widths[i]=preferred[i]*ratio;
      if(widths[i]<minimum[i]){
        widths[i]=minimum[i];free-=minimum[i];
      }else rest.push(i);
    }
    if(rest.length===open.length)break;
    open=rest;
  }
  return widths;
}

function paperWidths(def:Definition,change:Extract<Change,{kind:'paper-table'}>){
  const plan=paperTableMetrics(def,change.at,change.action==='fit');
  if(!plan)return fail('ปรับได้เฉพาะตารางเนื้อหาที่ไม่มีการวนซ้ำ เซลล์ผสาน หรือแนวร่วม');
  const {widths,total,available,minimum,preferred,minTotal}=plan;
  if(change.action==='align'){
    if(!plan.movable||total>available+1e-7)return fail('จัดแนวได้เฉพาะตารางเนื้อหาที่อยู่ในพื้นที่กระดาษ');
    const ratio=change.align==='left'?0:change.align==='center' ? .5 :change.align==='right'?1:NaN;
    setTableOffset(resolve(def,change.at).node!,ratio);
    return widths;
  }
  if(change.action==='resize'){
    const target=available*change.percent/100;
    if(!Number.isFinite(target)||target<=0||target>available+1e-7)return fail('ระบุความกว้างมากกว่า 0 และไม่เกิน 100%');
    if(target<minTotal-1e-7)return fail('เนื้อหาต้องการความกว้างอย่างน้อย '+Math.ceil(minTotal/available*1000)/10+'% · ลองปรับให้พอดีเนื้อหา');
    if(change.edge){
      if((change.edge==='left'&&!plan.movable)||target>edgeLimit(plan,change.edge)+1e-7)
        return fail('ขอบตารางเกินพื้นที่เนื้อหา');
      // Hold the opposite edge fixed. Menu sizes keep the existing alignment.
      const free=available-target;
      const ratio=free<1e-7?0:change.edge==='left'?1-plan.right/free:plan.left/free;
      setTableOffset(resolve(def,change.at).node!,ratio);
    }
    return widths.map(w=>w*target/total);
  }
  if(change.action==='fit')return fitTracks(preferred,minimum,Math.min(available,sumWidths(preferred)));
  if(total>available+1e-7)return fail('ตารางกว้างเกินพื้นที่ · ปรับให้พอดีเนื้อหาก่อน');
  if(change.action==='equal'){
    const width=total/widths.length;
    if(minimum.some(m=>m>width+1e-7))return fail('แบ่งเท่ากันแล้วช่องแคบเกินไป · ขยายตารางก่อน');
    return widths.map(()=>width);
  }
  if(change.action==='append-column'){
    const index=insertionIndex(change.index,widths.length);
    const desired=[...widths],limits=[...minimum];
    desired.splice(index,0,total/widths.length);
    limits.splice(index,0,minimumTrack);
    return fitTracks(desired,limits,total);
  }
  return widths;
}

function insertionIndex(index:number|undefined,count:number,first=0){
  if(index===undefined)return count;
  if(!Number.isInteger(index)||index<first||index>count)return fail('ตำแหน่งแทรกอยู่นอกตาราง');
  return index;
}
function appendTableColumn(def:Definition,table:DocNode,f:Fragment,index=table.columns!.length){
  const neighbor=Math.max(0,index-1);
  table.columns!.splice(index,0,structuredClone(table.columns![neighbor]));
  for(const id of table.rowIds!){
    const cells=f.nodes[id].cellIds!,previous=f.nodes[cells[neighbor]];
    const t=text(def),cid=uid();
    f.nodes[t.id]=t;
    f.nodes[cid]={id:cid,type:'table-cell',props:previous.props?.columnIndex===undefined?{}:{columnIndex:index},childIds:[t.id]};
    cells.splice(index,0,cid);
    for(let i=index+1;i<cells.length;i++){
      const props=f.nodes[cells[i]].props;
      if(props?.columnIndex!==undefined)props.columnIndex=i;
    }
  }
}

function tableColumnInsertion(definition:Definition,at:Ref,hint?:NodeHint){
  const unsupported='แทรกคอลัมน์ข้างเซลล์ได้ในตารางเนื้อหาหนึ่งแถวแบบธรรมดา';
  if(at.band||at.formatId||at.part||!at.nodeId)return unsupported;
  const source=definition.sections.find(section=>section.id===at.sectionId)?.source;
  const fragment=source?.fragment;
  const cell=fragment&&nodeAt(fragment,at.nodeId);
  if(!source||!fragment||cell?.type!=='table-cell'||!cell.childIds)return unsupported;
  const row=owner(fragment,cell.id,hint);
  const table=row&&owner(fragment,row.id,hint?.parent);
  if(row?.type!=='table-row'||!row.cellIds||table?.type!=='table'||!table.columns||
     table.rowIds?.length!==1||!fragment.rootIds.includes(table.id)||(table.props?.headerRowCount??0)>0||
     source.repeats?.some(rule=>rule.tableId===table.id||rule.rowTemplateId===row.id)||
     source.rowGroups?.some(rule=>rule.tableId===table.id||rule.rowTemplateIds.includes(row.id)))return unsupported;
  const {cellIds}=row,{columns}=table;
  if(columns.length!==cellIds.length||source.cellRepeats?.some(rule=>cellIds.includes(rule.cellId)))return unsupported;
  const explicit=cell.props?.columnIndex!==undefined;
  if(!cellIds.every((id,index)=>{
    const candidate=fragment.nodes[id],props=candidate?.props;
    return candidate?.type==='table-cell'&&Array.isArray(candidate.childIds)&&
      (props?.colSpan??1)===1&&(props?.rowSpan??1)===1&&
      (explicit?props?.columnIndex===index:!props||!['columnIndex','rowSpan','colSpan'].some(key=>own(props,key)));
  }))return unsupported;

  const index=cellIds.indexOf(cell.id);
  const width=columns[index].width;
  const widthPt=widthPoints(width,NaN);
  const padding=widthPoints(cell.props?.padding?.left,defaultCellPadding)+
    widthPoints(cell.props?.padding?.right,defaultCellPadding);
  if(!width||!Number.isFinite(widthPt)||!Number.isFinite(padding)||widthPt<=padding)
    return 'คอลัมน์นี้เหลือพื้นที่ในเซลล์ไม่พอ';
  const content=contentMinimum(fragment,cell.childIds,widthPt-padding,{definition,at});
  if(!content)return 'ยังประเมินความกว้างขั้นต่ำของชิ้นงานในเซลล์นี้ไม่ได้';
  const minimumExisting=padding+content.width;
  const minimumNew=2*defaultCellPadding+editableWidthStep;
  if(widthPt<minimumExisting+minimumNew)return 'คอลัมน์นี้แคบเกินกว่าจะแบ่งเพิ่ม';
  const newPt=Math.max(minimumNew,Math.min(widthPt/2,widthPt-minimumExisting));
  const newWidth={...width,value:width.value*(newPt/widthPt)};
  return {fragment,table,cellIds,columns,index,explicit,newWidth,originalWidth:{...width,value:width.value-newWidth.value}};
}

export function tableColumnInsertProblem(definition:Definition,at:Ref,hint?:NodeHint){
  const plan=tableColumnInsertion(definition,at,hint);
  return typeof plan==='string'?plan:undefined;
}

/** The divider fraction is always the left track's share of its adjacent pair. */
export function tableDividerLimits(table:DocNode,fragment:Fragment,left:number,ctx?:WidthContext):DividerLimits|undefined{
  const scan=tableDividerSteps(table,fragment,left,ctx);
  let result=scan.next();
  while(!result.done)result=scan.next();
  return result.value;
}

// Keep exactly the same occupancy, span and content checks for asynchronous
// pointer previews and synchronous command validation. No partial bounds escape.
export function* tableDividerSteps(table:DocNode,fragment:Fragment,left:number,ctx?:WidthContext):Generator<void,DividerLimits|undefined>{
  const widths=table.columns?.map(column=>widthPoints(column.width,NaN));
  if(table.type!=='table'||!table.rowIds?.length||!widths?.every(w=>Number.isFinite(w)&&w>0)||
     !Number.isInteger(left)||left<0||left+1>=widths.length)return;
  const pair=widths[left]+widths[left+1];
  let minWidth=editableWidthStep,rightMinWidth=editableWidthStep;
  let minReason='ความกว้างขั้นต่ำของคอลัมน์ '+(left+1),maxReason='ความกว้างขั้นต่ำของคอลัมน์ '+(left+2);
  const occupiedUntil=widths.map(()=>0);
  for(const [rowIndex,rowId] of table.rowIds.entries()){
    const row=fragment.nodes[rowId];
    if(row?.type!=='table-row'||!row.cellIds)return;
    for(const [index,cellId] of row.cellIds.entries()){
      const cell=fragment.nodes[cellId];
      if(cell?.type!=='table-cell'||!cell.childIds)return;
      const start=cell.props?.columnIndex??index,span=cell.props?.colSpan??1,end=start+span;
      const height=cell.props?.rowSpan??1;
      if(!Number.isInteger(start)||!Number.isInteger(span)||start<0||span<1||end>widths.length||
         !Number.isInteger(height)||height<1||rowIndex+height>table.rowIds.length)return;
      for(let col=start;col<end;col++){
        if(occupiedUntil[col]>rowIndex)return;
        occupiedUntil[col]=rowIndex+height;
      }
      // A cell covering both tracks keeps its entire width.
      if(end!==left+1&&start!==left+1)continue;
      const pad=widthPoints(cell.props?.padding?.left,defaultCellPadding)+widthPoints(cell.props?.padding?.right,defaultCellPadding);
      if(!Number.isFinite(pad))return;
      const cellWidth=widths.slice(start,end).reduce((sum,w)=>sum+w,0);
      const content=contentMinimum(fragment,cell.childIds,cellWidth-pad,ctx);
      if(!content)return;
      const isLeft=end===left+1;
      const fixed=widths.slice(isLeft?start:start+1,isLeft?end-1:end).reduce((sum,w)=>sum+w,0);
      const minimum=pad+content.width-fixed;
      const reason=(pad>0?'ขอบในเซลล์และ':'')+content.reason+' · แถว '+(rowIndex+1);
      if(isLeft&&minimum>minWidth){minWidth=minimum;minReason=reason;}
      if(!isLeft&&minimum>rightMinWidth){rightMinWidth=minimum;maxReason=reason;}
    }
    if(occupiedUntil.some(end=>end<=rowIndex))return;
    if((rowIndex+1)%8===0)yield;
  }
  if(minWidth>widths[left]+1e-7||rightMinWidth>widths[left+1]+1e-7||pair-minWidth-rightMinWidth<1e-7)return;
  return {min:Math.min(widths[left],minWidth)/pair,max:1-Math.min(widths[left+1],rightMinWidth)/pair,minReason,maxReason};
}

// Keep both the table's share of its lane and the track proportions. Capture
// absolute sizes before the weights, gap count or lane indices change.
function captureLaneTables(def:Definition,at:Ref){
  if(at.band)return ()=>{};
  const {columns,fragment}=layoutColumn(def,at);
  const tables=columns.flatMap(c=>(c.childIds??[]).flatMap(id=>{
    const table=fragment.nodes[id];
    if(table?.type!=='table')return [];
    const ref={...at,nodeId:id,part:undefined},metrics=paperTableMetrics(def,ref);
    if(!metrics)return fail('ตารางในคอลัมน์นี้ยังปรับขนาดไม่ได้');
    return [{table,ref,metrics}];
  }));
  return ()=>{
    for(const {table,ref,metrics} of tables){
      if(!fragment.nodes[table.id])continue;
      const available=newTableWidth(def,ref);
      if(Math.abs(available-metrics.available)<1e-7)continue;
      const scale=available/metrics.available;
      if(!Number.isFinite(scale)||metrics.total*scale<metrics.minTotal-1e-7)
        fail('พื้นที่คอลัมน์ไม่พอสำหรับตารางและเนื้อหาในเซลล์');
      table.columns!.forEach((track,i)=>{track.width=pt(metrics.widths[i]*scale);});
    }
  };
}
export function layoutDividerLimits(def:Definition,at:Ref,left:number):DividerLimits|undefined{
  const {node,fragment,section}=resolve(def,at);
  const band=at.band&&section[at.band],columns=node?.columns;
  if(at.formatId||(!band&&section.role==='cover')||node?.type!=='columns'||!fragment?.rootIds.includes(node.id)||!columns||
     !Number.isInteger(left)||!columns[left]?.childIds||!columns[left+1]?.childIds)return;
  const page=def.pageLayouts?.[section.pageLayoutId??def.book.defaultPageLayoutId]?.page;
  const size=paperSizes[page?.size??'A4'];
  if(!size)return;
  const weights=columns.map(c=>c.weight??1);
  if(!weights.every(w=>Number.isFinite(w)&&w>0))return;
  const available=size[page?.orientation==='landscape'?1:0]
    -widthPoints(band?.placement?.left??page?.margin?.left,0)-widthPoints(band?.placement?.right??page?.margin?.right,0)
    -widthPoints(node.props?.gap,0)*(columns.length-1);
  const unit=available/weights.reduce((sum,w)=>sum+w,0),pair=unit*(weights[left]+weights[left+1]);
  const ctx={definition:def,at};
  const first=contentMinimum(fragment,columns[left].childIds!,unit*weights[left],ctx);
  const second=contentMinimum(fragment,columns[left+1].childIds!,unit*weights[left+1],ctx);
  if(!Number.isFinite(pair)||pair<=0||!first||!second||first.width>unit*weights[left]+1e-7||
     second.width>unit*weights[left+1]+1e-7||pair-first.width-second.width<1e-7)return;
  return {min:Math.min(first.width,unit*weights[left])/pair,max:1-Math.min(second.width,unit*weights[left+1])/pair,
    minReason:first.reason+' · คอลัมน์ '+(left+1),maxReason:second.reason+' · คอลัมน์ '+(left+2)};
}

function checkDividerLimits(limits:DividerLimits|undefined,fraction:number){
  if(!limits||fraction<limits.min||fraction>limits.max)fail('ปรับได้ถึงพื้นที่ที่เหลือสำหรับขอบในและชิ้นงานของทั้งสองคอลัมน์');
}

function legacyFrameGeometry(node:DocNode,leading=0):FrameGeometry{
  const inline=node.children??[];
  const blank=inline.length===1&&inline[0].type==='text'&&inline[0].text==='\u00a0'&&
    Object.keys(inline[0]).every(key=>['id','type','text'].includes(key));
  return blank?{height:pt(leading)}:{padding:{left:pt(1.5),right:pt(1.5)}};
}
// Earlier header/footer forms drew boxes with an outlined paragraph filling its cell.
// Only an isolated, ordinary paragraph is interchangeable with a frame in this position.
export function legacyFrameInfo(def:Definition,at:Ref){
  if(!at.band||!at.nodeId||at.part||at.formatId)return;
  const section=def.sections.find(item=>item.id===at.sectionId),band=section?.[at.band];
  if(!section||!band)return;
  const fragment=band.fragment,node=fragment.nodes[at.nodeId];
  if(node?.type!=='text-block'||node.role?.role!=='paragraph'||node.props?.outline!==true||
    Object.keys(node.props).some(key=>!['outline','textStyleId','textAlign'].includes(key)))return;
  const cell=owner(fragment,node.id);
  if(cell?.type!=='table-cell'||cell.childIds?.length!==1||band.cellRepeats?.some(repeat=>repeat.cellId===cell.id))return;
  const inline=node.children??[];
  if(!inline.length||!inline.every(part=>['text','field-ref','line-break'].includes(part.type)))return;
  const style=def.styles[node.props.textStyleId??band.baseTextStyleId??''] as {lineHeightPt?:number}|undefined;
  const leading=style?.lineHeightPt;
  if(typeof leading!=='number'||!Number.isFinite(leading)||leading<=0)return;
  const geometry=legacyFrameGeometry(node,leading);
  const inset=frameInsets(geometry),widthPt=frameAvailableWidth(def,section,band,fragment,node.id);
  if(!Number.isFinite(widthPt)||widthPt<=inset.horizontal)return;
  const heightPt=leading*(1+inline.filter(part=>part.type==='line-break').length);
  return {geometry,content:!geometry.height,widthPt,heightPt,minWidthPt:inset.horizontal+Math.max(editableWidthStep,frameContentWidth(def,at)),
    minHeightPt:inset.vertical,maxWidthPt:widthPt};
}
function moveToPageBand(def:Definition,change:Extract<Change,{kind:'to-band'}>):Ref{
  const {section,fragment:body,node}=resolve(def,change.at);
  if(change.at.band||change.at.formatId||!node||!body?.rootIds.includes(node.id))return fail('เลือกชิ้นงานระดับ Section');
  const band=section[change.band]??={baseTextStyleId:Object.keys(def.styles)[0],inputSchema:schema(),fragment:{nodes:{},rootIds:[]}};
  let roots=[node.id],fragment=body;
  const bandKey=(k:string)=>change.prefix+k[0].toUpperCase()+k.slice(1);
  if(node.type==='area'){
    const aid=areaIdOf(node),formats=formatsFor(def,aid);
    if(formats.length!==1)return fail('ย้ายได้เฉพาะ Area ที่มี Format เดียว');
    const [fid,format]=formats[0];
    if(format.repeats?.length||format.rowGroups?.length||format.cellRepeats?.length||format.sizing?.mode==='fixed')return fail('หัวและท้ายกระดาษต้องใช้โครงคงที่');
    for(const [field,spec] of Object.entries(format.inputSchema.fields)){
      if(!['string','number','date','link','image'].includes(spec.type)||spec.formula||spec.computed||own(band.inputSchema.fields,bandKey(field)))return fail('พบตัวแปรซ้ำหรือชนิดที่ย้ายไปหัวท้ายไม่ได้: '+field);
    }
    const decl=areaField(def,section,aid);
    if(decl.schema!==section.inputSchema)return fail('Area ใช้นิยามตัวแปรกลาง');
    for(const [k,field] of Object.entries(format.inputSchema.fields)){
      key(bandKey(k),band.inputSchema.fields);band.inputSchema.fields[bandKey(k)]=structuredClone(field);
    }
    fragment=structuredClone(format.fragment);roots=fragment.rootIds;
    delete def.areaFormats![fid];delete decl.schema.fields[decl.key];
  }else if(!['text-block','line','image'].includes(node.type))return fail('เลือกข้อความ เส้น ภาพ หรือ Area คงที่');
  const convert=(v:unknown):void=>{
    if(!v||typeof v!=='object')return;
    if('scope' in v&&v.scope==='local'&&'key' in v&&typeof v.key==='string'){v.scope=change.band;v.key=bandKey(v.key);}
    for(const val of Object.values(v))convert(val);
  };
  for(const root of roots)for(const id of subtree(fragment,fragment.nodes[root])){
    const n=fragment.nodes[id];
    if(!['text-block','line','image','table','table-row','table-cell'].includes(n.type)||n.props?.anchorId||band.fragment.nodes[id])return fail('มีชิ้นงานที่ย้ายเข้าหัวท้ายไม่ได้');
    if(n.type==='text-block'&&n.children?.some(c=>c.styleOverride||c.textStyleId)){
      const parts=n.children.filter(c=>c.type!=='line-break');
      const sample=parts[0],override=sample?.styleOverride??{};
      if(!sample)return fail('ไม่พบข้อความที่ย้ายได้');
      if(parts.some(c=>c.textStyleId!==sample.textStyleId||JSON.stringify(c.styleOverride??{})!==JSON.stringify(override)))return fail('หัวท้ายรองรับสไตล์เดียวต่อกล่อง กรุณาแยกกล่องที่มีหลายสไตล์ก่อนย้าย');
      const styleId=sample.textStyleId??n.props!.textStyleId!;
      type Face={kind?:string;weight?:number;style?:string};
      type Style={font?:Face;fontSize:Length;lineHeightPt:number;color?:string;underline?:boolean};
      const derived=structuredClone(def.styles[styleId]) as Style;
      if(override.familyStyleId)derived.font=structuredClone((def.styles[override.familyStyleId] as Style).font);
      if(override.bold!==undefined||override.italic!==undefined){
        if(derived.font?.kind!=='library')return fail('เลือกสไตล์จากคลังฟอนต์ก่อนย้ายข้อความหนาหรือเอียง');
        if(override.bold!==undefined)derived.font.weight=override.bold?700:400;
        if(override.italic!==undefined)derived.font.style=override.italic?'italic':'normal';
      }
      if(override.color)derived.color=override.color;
      if(override.underline!==undefined)derived.underline=override.underline;
      if(override.fontSizePt){derived.lineHeightPt*=override.fontSizePt/lengthInPoints(derived.fontSize);derived.fontSize=pt(override.fontSizePt);}
      const match=Object.keys(def.styles).find(k=>JSON.stringify(def.styles[k])===JSON.stringify(derived));
      const k=match??'band-'+uid();if(!match)def.styles[k]=derived;
      n.props!.textStyleId=k;
      for(const c of n.children){delete c.styleOverride;delete c.textStyleId;}
    }
    convert(n);band.fragment.nodes[id]=n;
  }
  band.fragment.rootIds.push(...roots);
  body.rootIds.splice(body.rootIds.indexOf(node.id),1);delete body.nodes[node.id];
  return {sectionId:section.id,band:change.band};
}
function copyChangedSection(section:Section,change:Change):Section{
  // Only the root reorder branch below writes exclusively to rootIds.
  // Row lists, bands, formats and child containers need independent nodes.
  if(change.kind==='reorder'&&change.targetId&&change.at.nodeId&&
    !change.at.band&&!change.at.formatId&&!change.at.part){
    const fragment=section.source.fragment;
    if(fragment?.rootIds.includes(change.at.nodeId)&&fragment.rootIds.includes(change.targetId))
      return {...section,source:{...section.source,fragment:copyRootOrder(fragment)}};
  }
  return structuredClone(section);
}
export function applyStructureChange(source:Definition,change:Change):{definition:Definition;selection:Ref}{
  const affected=new Set<string>(), formats=new Set<string>();
  if('at' in change&&!(change.kind==='reorder'&&!change.at.nodeId)){
    affected.add(change.at.sectionId);
    if(change.at.formatId)formats.add(change.at.formatId);
  }
  if(change.kind==='linked-column-widths'){
    const pair=linkedGridFor(source,change.at);
    if(!pair)return fail('เลือกตารางที่ใช้แนวคอลัมน์ร่วม');
    for(const {at} of [pair.body,pair.ending])if(at.formatId)formats.add(at.formatId);
  }
  if(change.kind==='move'){
    affected.add(change.to.sectionId);
    if(change.bindings){
      const {node}=resolve(source,change.at);
      if(node?.type==='area')for(const [id] of formatsFor(source,areaIdOf(node)))formats.add(id);
    }
    if(change.to.formatId)formats.add(change.to.formatId);
  }
  const def:Definition={...source,
    ...(change.kind==='to-band'?{styles:{...source.styles}}:{}),
    globalSchema:{...source.globalSchema,fields:{...source.globalSchema.fields}},
    sections:source.sections.map(section=>affected.has(section.id)?copyChangedSection(section,change):section),
    ...(source.areaFormats?{areaFormats:Object.fromEntries(Object.entries(source.areaFormats).map(([id,format])=>
      [id,formats.has(id)?structuredClone(format):format]))}:{})};

  if(change.kind==='resize-outlined-frame'){
    const {at,size}=change,info=legacyFrameInfo(def,at);
    if(!info)return fail('เลือกกรอบในหัวหรือท้ายกระดาษก่อน');
    if(size.width===undefined&&size.height===undefined)return {definition:source,selection:at};
    const {fragment,node}=resolve(def,at);
    const cell=owner(fragment!,node!.id)!;
    const frameId=info.content?uid():node!.id;
    if(info.content){
      delete node!.props!.outline;
      cell.childIds![0]=frameId;
    }
    fragment!.nodes[frameId]={id:frameId,type:'frame',childIds:info.content?[node!.id]:[],props:info.geometry};
    const geometry={...info.geometry};
    if(size.width!==undefined)geometry.width=pt(size.width);
    if(size.height!==undefined)geometry[info.content?'minHeight':'height']=pt(size.height);
    change={kind:'frame-geometry',at:{...at,nodeId:frameId},geometry};
  }

  let selection:Ref;
  if(change.kind==='section'){
    const label=change.label.trim(),id=uid();
    if(!label||label.length>128)fail('กรอกชื่อ Section 1–128 ตัวอักษร');
    def.sections.push({id,label,nameBase:label,sectionKey:'S'+id.replaceAll('-',''),
      pageLayoutId:def.book.defaultPageLayoutId,inputSchema:schema(),source:{kind:'blank'}});
    selection={sectionId:id};
  }else if(change.kind==='area'){
    const {section,node:cell,fragment,host}=resolve(def,change.at),aid=uid();
    if(change.at.formatId||change.at.band||(cell&&cell.type!=='table-cell'))fail('Area ต้องอยู่ใน Section หรือเซลล์เนื้อหาของ Section');
    if(cell&&fragment){
      const row=owner(fragment,cell.id),table=row&&owner(fragment,row.id);
      if(!row||!table||table.rowIds!.indexOf(row.id)<(table.props?.headerRowCount??0)||dynamicRow(host,row.id)||host.cellRepeats?.some(r=>r.cellId===cell.id))
        fail('Area วางได้เฉพาะเซลล์เนื้อหาที่ไม่ได้วนซ้ำ');
    }
    key(change.key,section.inputSchema.fields);
    if(!keyPattern.test(change.format))fail('กรอกชื่อ Format แรกเป็นภาษาอังกฤษ');
    section.inputSchema.fields[change.key]={type:'area',areaId:aid,required:false};
    const f=authored(section),node:DocNode={id:uid(),type:'area',props:{areaId:aid}};
    f.nodes[node.id]=node;
    if(cell)cell.childIds!.push(node.id);else insertRoot(f,node.id);
    makeFormat(def,aid,change.format);
    selection={sectionId:section.id,nodeId:node.id};
  }else if(change.kind==='format'){
    const id=makeFormat(def,areaIdOf(resolve(def,change.at).node),change.key);
    selection={sectionId:change.at.sectionId,formatId:id};
  }else if(change.kind==='duplicate-row'){
    selection=duplicatePlainRow(def,change.at);
  }else if(change.kind==='node'){
    const frame=change.imageFrame;
    if(frame){
      if(change.type!=='image'||!change.source||![frame.width,frame.height].every(v=>Number.isFinite(v)&&v>0))return fail('กรอกขนาดกรอบภาพให้มากกว่า 0');
      if(frame.declare){
        const {section,format}=resolve(def,change.at);
        const target=format?.inputSchema??(change.at.band?section[change.at.band]?.inputSchema:section.inputSchema);
        if(!target)return fail('ไม่มีขอบเขตตัวแปรภาพ');
        key(change.source.key,target.fields);target.fields[change.source.key]={type:'image',required:false};
      }
    }
    selection=addNode(def,change.at,change.type,change.source,change.pageField,change.position,change.tablePreset,change.layoutWeights,change.tableSize);
    if(frame){const props=resolve(def,selection).node!.props!;props.width=pt(frame.width);props.height=pt(frame.height);}
  }else if(change.kind==='column-boundary'){
    const {columns,index}=layoutColumn(def,change.at);
    const {left,fraction}=change;
    if(!Number.isInteger(left)||!(left===index||left===index-1)||!columns[left]||!columns[left+1]||!(fraction>0&&fraction<1))
      return fail('เลือกขอบร่วมระหว่างสองคอลัมน์');
    if(change.frameOwner)checkDividerLimits(layoutDividerLimits(def,change.at,left),fraction);
    const resize=captureLaneTables(def,change.at);
    const total=(columns[left].weight??1)+(columns[left+1].weight??1);
    columns[left].weight=total*fraction;columns[left+1].weight=total*(1-fraction);
    resize();
    selection=change.at;
  }else if(change.kind==='layout-column'){
    const {columns,index,ids}=layoutColumn(def,change.at);
    const resize=captureLaneTables(def,change.at);
    let next=index;
    if(change.action==='weight'){
      if(!Number.isFinite(change.weight)||!(change.weight!>0))return fail('สัดส่วนต้องมากกว่า 0');
      columns[index].weight=change.weight;
    }else if(change.action==='remove'){
      if(columns.length===1)return fail('ต้องเหลืออย่างน้อยหนึ่งคอลัมน์');
      for(const id of [...ids])remove(def,{...change.at,nodeId:id,part:undefined});
      columns.splice(index,1);next=Math.min(index,columns.length-1);
    }else{
      next=index+(change.action==='add-after'?1:0);
      columns.splice(next,0,{weight:columns[index].weight??1,childIds:[]});
    }
    resize();
    selection={...change.at,part:'column:'+next};
  }else if(change.kind==='column-content'){
    const {fragment,ids}=layoutColumn(def,change.at);
    const node:DocNode=change.type==='line'?{id:uid(),type:'line',props:{}}:text(def);
    if(change.type==='text-block'){
      if(!change.text?.trim())return fail('กรอกข้อความที่จะวาง');
      node.children=[{id:uid(),type:'text',text:change.text}];
    }
    fragment.nodes[node.id]=node;ids.push(node.id);
    selection={...change.at,nodeId:node.id,part:undefined};
  }else if(change.kind==='spacer-height'){
    const {node}=resolve(def,change.at);
    if(node?.type!=='text-block'||node.children?.length||node.props?.heightMode!=='fixed'||!node.props.height)
      return fail('เลือกบล็อกเว้นระยะที่มีความสูงกำหนดไว้');
    layoutLength(change.length);
    if(change.length.value===0)return fail('ความสูงต้องมากกว่า 0');
    node.props.height=change.length;
    selection=change.at;
  }else if(change.kind==='line-spacing'){
    const {node}=resolve(def,change.at);
    if(node?.type!=='line')return fail('เลือกเส้นที่กำหนดระยะเว้น');
    layoutLength(change.length);
    (node.props??={})[change.side==='before'?'spaceBefore':'spaceAfter']=change.length;
    selection=change.at;
  }else if(change.kind==='paint'){
    const {node}=resolve(def,change.at);
    const target={color:'line',borderColor:'table',fillColor:'table-cell'}[change.property];
    if(!node||node.type!==target||!/^[0-9a-f]{6}$/i.test(change.value))return fail('ตรวจสอบสีและชิ้นส่วนที่เลือก');
    (node.props??={})[change.property]=change.value.toUpperCase();
    selection=change.at;
  }else if(change.kind==='row-break'){
    const {node,fragment}=resolve(def,change.at);
    if(node?.type!=='table-row'||!fragment)return fail('เลือกแถวในตาราง');
    const table=owner(fragment,node.id);
    if(!table||table.type!=='table'||table.rowIds!.indexOf(node.id)<(table.props?.headerRowCount??0))
      return fail('หัวตารางต้องอยู่ด้วยกัน');
    (node.props??={}).allowBreak=change.allowBreak;
    selection=change.at;
  }else if(change.kind==='table-divider'){
    const {left,fraction}=change;
    if(!Number.isInteger(left)||!Number.isFinite(fraction)||fraction<=0||fraction>=1)return fail('ระยะคอลัมน์ไม่ถูกต้อง');
    // A column resize clones the section without changing text or fonts.
    // Reuse measured glyphs, but validate every row again before writing.
    const measured=widthCache.get(source);
    if(measured)widthCache.set(def,new Map(measured));
    for(const ref of change.header?[change.at,change.header]:[change.at]){
      const {node,fragment}=resolve(def,ref);
      const first=node?.columns?.[left],second=node?.columns?.[left+1];
      if(node?.type!=='table'||!fragment||!first?.width||!second?.width)return fail('ไม่พบเส้นแบ่งคอลัมน์');
      if(change.frameOwner)checkDividerLimits(tableDividerLimits(node,fragment,left,{definition:def,at:ref}),fraction);
      const total=lengthInPoints(first.width)+lengthInPoints(second.width);
      first.width=pt(total*fraction);second.width=pt(total*(1-fraction));
      ensureCellContentWidth(node,fragment);
    }
    selection=change.cell;
  }else if(change.kind==='linked-column-widths'){
    const pair=linkedGridFor(def,change.at)!;
    const {widths}=change;
    if(widths.length!==pair.body.table.columns?.length||widths.length!==pair.ending.table.columns?.length)
      return fail('ตารางเนื้อหากับตารางท้าย Section ต้องมีจำนวนคอลัมน์เท่ากัน');
    const problem=checkLinkedWidths(pair,widths,widths);
    if(problem)return fail(problem);
    for(const {table} of [pair.body,pair.ending]){
      for(const [index,column] of table.columns!.entries())column.width=pt(widths[index]);
    }
    selection=change.at;
  }else if(change.kind==='column-width'){
    const {node,fragment}=resolve(def,change.at);
    const column=node?.columns?.[change.column];
    if(node?.type!=='table'||!fragment||!column)return fail('เลือกคอลัมน์ในตาราง');
    layoutLength(change.length);
    if(change.length.value===0)return fail('ความกว้างคอลัมน์ต้องมากกว่า 0');
    column.width=change.length;
    ensureCellContentWidth(node,fragment);
    selection=change.at;
  }else if(change.kind==='table-insert-column'){
    const plan=tableColumnInsertion(def,change.at);
    if(typeof plan==='string')return fail(plan);
    const {fragment,table,columns,cellIds,index,explicit,originalWidth,newWidth}=plan;
    const at=change.side==='before'?index:index+1;
    const id=uid();
    columns[index].width=originalWidth;
    columns.splice(at,0,{width:newWidth});
    cellIds.splice(at,0,id);
    fragment.nodes[id]={id,type:'table-cell',props:{},childIds:[]};
    if(explicit){
      for(let column=at;column<cellIds.length;column++){
        const cell=fragment.nodes[cellIds[column]];
        cell.props={...cell.props,columnIndex:column};
      }
    }
    ensureCellContentWidth(table,fragment);
    selection={...change.at,nodeId:id};
  }else if(change.kind==='table-column'){
    if(!canAppendColumn(def,change.at))return fail('เพิ่มคอลัมน์ได้ในตารางที่มีช่องตรงกันทุกแถว');
    const {node,fragment}=resolve(def,change.at);
    appendTableColumn(def,node!,fragment!);
    selection=change.at;
  }else if(change.kind==='paper-table'){
    const widths=paperWidths(def,change);
    const {node,fragment}=resolve(def,change.at),table=node!;
    if(change.action==='append-row'){
      const index=insertionIndex(change.index,table.rowIds!.length,table.props?.headerRowCount??0);
      table.rowIds!.splice(index,0,makeRow(def,fragment!,widths.length));
    }else if(change.action!=='align'){
      if(change.action==='append-column')appendTableColumn(def,table,fragment!,change.index);
      widths.forEach((w,i)=>{table.columns![i].width=pt(w);});
    }
    ensureCellContentWidth(table,fragment!);
    selection=change.at;
  }else if(change.kind==='area-rows'){
    const {node}=resolve(def,change.at);
    if(node?.type!=='area'||!Number.isSafeInteger(change.count)||change.count<0||
       (change.count&&!areaRowsAvailable(def,change.at)))return fail('ระบุจำนวนแถวเต็มตั้งแต่ 0 สำหรับ Area ท้ายตาราง');
    delete node.props!.minPreviousRows;
    delete node.props!.minPreviousItems;
    if(change.count)node.props![change.unit==='items'?'minPreviousItems':'minPreviousRows']=change.count;
    selection=change.at;
  }else if(change.kind==='area-bottom'){
    const {node}=resolve(def,change.at);
    if(node?.type!=='area'||(change.bottom&&!bottomAreaAvailable(def,change.at)))return fail('ชิดล่างได้เฉพาะ Area สุดท้ายที่รองรับ');
    if(change.bottom)node.props!.verticalAlign='bottom';else delete node.props!.verticalAlign;
    selection=change.at;
  }else if(change.kind==='repeat-row'){
    const {section,node,format,host,fragment}=resolve(def,change.at);
    if(!fragment||node?.type!=='table-row'||change.at.band)return fail('เลือกแถวเนื้อหา');
    const table=owner(fragment,node.id),index=table?.rowIds?.indexOf(node.id)??-1;
    if(!table||index<(table.props?.headerRowCount??0)||dynamicRow(host,node.id))return fail('เลือกแถวเนื้อหาที่ยังไม่ได้วน');
    const source=change.scope==='global'?def.globalSchema:change.scope==='local'?format?.inputSchema:section.inputSchema;
    if(!source)return fail('ไม่พบขอบเขตข้อมูล');
    if(change.fields){
      key(change.key,source.fields);
      const items=schema();
      for(const member of change.fields){key(member.key,items.fields);items.fields[member.key]={type:member.type};}
      source.fields[change.key]={type:'array',items};
    }
    if(source.fields[change.key]?.type!=='array')return fail('เลือกตัวแปรชนิดรายการ');
    if(change.header&&index===1&&!dynamicRow(host,table.rowIds![0]))(table.props??={}).headerRowCount=1;
    (host.repeats??=[]).push({tableId:table.id,rowTemplateId:node.id,source:{scope:change.scope,key:change.key}});
    selection=change.at;
  }else if(change.kind==='side-frame'){
    const {section}=resolve(def,change.at);
    if(change.enabled)section.bodySideBorders=true;else delete section.bodySideBorders;
    selection=change.at;
  }else if(change.kind==='split-cell-at-content'){
    const {fragment,node}=resolve(def,change.at);
    if(!node||!fragment)return fail('เลือกชิ้นงานในเซลล์ผสาน');
    const cell=owner(fragment,node.id),row=cell&&owner(fragment,cell.id),table=row&&owner(fragment,row.id);
    if(!cell||!row||!table||cell.props?.rowSpan!==2||(cell.props.colSpan??1)!==1)return fail('เลือกชิ้นงานในช่องที่คร่อมสองแถว');
    const splitAt=cell.childIds!.indexOf(node.id);
    if(splitAt<1)return fail('ต้องมีชิ้นงานที่จะอยู่เหนือเส้นแบ่ง');
    const nextRow=fragment.nodes[table.rowIds![table.rowIds!.indexOf(row.id)+1]];
    const remaining=cell.childIds!.splice(splitAt);
    changeCellSpan(def,{...change.at,nodeId:cell.id},'split');
    const lower=nextRow.cellIds!.map(id=>fragment.nodes[id]).find(c=>c.props?.columnIndex===cell.props!.columnIndex)!;
    for(const id of lower.childIds!)delete fragment.nodes[id];
    lower.childIds=remaining;selection=change.at;
  }else if(change.kind==='repeat-heading'){
    const {node}=resolve(def,change.at);
    if(node?.type!=='table'||node.props?.headerRowCount!==1)return fail('เลือกตารางที่กำหนดหัวตารางแล้ว');
    node.props.repeatHeaderRows=change.enabled;selection=change.at;
  }else if(change.kind==='label-value-table'){
    const {node,fragment}=resolve(def,change.at);
    if(node?.type!=='text-block'||!fragment?.rootIds.includes(node.id)||!node.children)return fail('เลือกย่อหน้าระดับบนที่มีป้ายและตัวแปร');
    const at=node.children.findIndex(c=>c.type==='field-ref');
    if(at<=0||!node.children.slice(0,at).every(c=>c.type==='text'))return fail('เลือกข้อความที่มีป้ายนำหน้าตัวแปร');
    const widths=[change.labelWidth,change.tableWidth-change.labelWidth];
    if(!widths.every(w=>Number.isFinite(w)&&w>defaultCellPadding*2))return fail('ระบุความกว้างที่เหลือพื้นที่ให้ทั้งสองช่อง');
    const value:DocNode={...structuredClone(node),id:uid(),children:node.children.splice(at)};
    delete value.props?.anchorId;
    const rowId=makeRow(def,fragment,2),row=fragment.nodes[rowId];
    for(const [i,id] of row.cellIds!.entries()){
      const cell=fragment.nodes[id];delete fragment.nodes[cell.childIds![0]];cell.childIds=[i===0?node.id:value.id];
    }
    const table:DocNode={id:uid(),type:'table',rowIds:[rowId],columns:widths.map(w=>({width:pt(w)})),props:{headerRowCount:0,repeatHeaderRows:false}};
    fragment.nodes[table.id]=table;fragment.nodes[value.id]=value;
    fragment.rootIds.splice(fragment.rootIds.indexOf(node.id),1,table.id);
    selection={...change.at,nodeId:table.id};
  }else if(change.kind==='block-metrics'){
    const {node}=resolve(def,change.at);
    if(node?.type!=='text-block'||!node.props?.textStyleId)return fail('เลือกกล่องข้อความ');
    if(![change.size,change.leading].every(n=>Number.isFinite(n)&&n>0))return fail('ขนาดและระยะบรรทัดต้องมากกว่า 0');
    const base=def.styles[node.props.textStyleId] as {font?:{kind:string;weight:number};fontSize:Length;lineHeightPt:number};
    const derived=structuredClone(base);derived.fontSize=pt(change.size);derived.lineHeightPt=change.leading;
    if(derived.font?.kind==='library'&&change.bold!==(derived.font.weight>=700))derived.font.weight=change.bold?700:400;
    const match=Object.keys(def.styles).find(k=>JSON.stringify(def.styles[k])===JSON.stringify(derived));
    const styleId=match??'text-'+uid();if(!match)def.styles={...def.styles,[styleId]:derived};
    node.props.textStyleId=styleId;selection=change.at;
  }else if(change.kind==='cell-outline'){
    const {fragment,node}=resolve(def,change.at);
    if(!change.at.band||!fragment||node?.type!=='text-block'||owner(fragment,node.id)?.type!=='table-cell')return fail('เลือกข้อความในเซลล์ของหัวหรือท้ายกระดาษ');
    if(change.enabled)(node.props??={}).outline=true;else delete node.props?.outline;
    selection=change.at;
  }else if(change.kind==='to-band'){
    selection=moveToPageBand(def,change);
  }else if(change.kind==='frame-geometry'){
    const {section,node,fragment}=resolve(def,change.at);
    const band=change.at.band&&section[change.at.band];
    if(!band||!fragment||node?.type!=='frame')return fail('เลือกกรอบในหัวหรือท้ายกระดาษก่อน');
    const {width,height,minHeight,padding,border}=change.geometry;
    if(node.childIds?.length?height!==undefined:!height||minHeight!==undefined)
      return fail('กรอบเปล่าใช้ความสูงคงที่ กรอบข้อความใช้ความสูงขั้นต่ำ');
    for(const length of [width,height,minHeight])if(length){
      layoutLength(length);
      if(length.value===0)return fail('กรอกขนาดมากกว่า 0 pt หรือเว้นช่องที่ไม่บังคับ');
    }
    for(const length of Object.values(padding??{}))layoutLength(length);
    const stroke=border?.width?lengthInPoints(border.width):.5;
    if(border?.width)layoutLength(border.width);
    if(stroke<.25||stroke>12||!Number.isInteger(stroke*8))return fail('ความหนาเส้นขอบตั้งแต่ 0.25 ถึง 12 pt เพิ่มทีละ 0.125 pt');
    if(border?.color!==undefined&&!/^[0-9a-f]{6}$/i.test(border.color))return fail('สีเส้นขอบต้องเป็นรหัสสี 6 หลัก');
    const available=frameAvailableWidth(def,section,band,fragment,node.id),extent=width?lengthInPoints(width):available;
    const inset=frameInsets(change.geometry);
    if(!Number.isFinite(available)||extent>available+1e-6)return fail('กรอบกว้างเกินพื้นที่คอลัมน์หรือเซลล์');
    if(extent<=inset.horizontal)return fail('ความกว้างต้องเหลือพื้นที่ให้เนื้อหาหลังหักขอบในและเส้นขอบ');
    if(extent-inset.horizontal+1e-6<frameContentWidth(def,change.at))return fail('พื้นที่ภายในกรอบแคบเกินไปสำหรับข้อความหรือตัวแปร');
    if(height&&lengthInPoints(height)<inset.vertical)return fail('ความสูงคงที่ต้องพอสำหรับขอบในและเส้นขอบ');
    node.props={...change.geometry};
    selection=change.at;
  }else if(change.kind==='rule-geometry'){
    const {node,fragment}=resolve(def,change.at);
    if(node?.type!=='line'||!fragment)return fail('เลือกเส้นก่อน');
    const width=lengthInPoints(change.width),thickness=lengthInPoints(change.thickness);
    if(!Number.isFinite(width)||width<=0||!Number.isFinite(thickness)||thickness<.25||thickness>12||!Number.isInteger(thickness*8))return fail('ความหนาตั้งแต่ 0.25 ถึง 12 pt เพิ่มทีละ 0.125 pt');
    const cell=owner(fragment,node.id);
    if(cell?.type==='table-cell'){
      const row=owner(fragment,cell.id),table=row&&owner(fragment,row.id);
      const start=cell.props?.columnIndex??row?.cellIds?.indexOf(cell.id)??0;
      const available=table?.columns?.slice(start,start+(cell.props?.colSpan??1)).reduce((w,c)=>w+(c.width?lengthInPoints(c.width):0),0)??0;
      const padding=cell.props?.padding;
      if(width>available-(padding?.left?lengthInPoints(padding.left):defaultCellPadding)-(padding?.right?lengthInPoints(padding.right):defaultCellPadding)+1e-6)return fail('เส้นกว้างเกินพื้นที่ภายในเซลล์');
    }
    Object.assign(node.props??={},{width:change.width,thickness:change.thickness,align:change.align});
    selection=change.at;
  }else if(change.kind==='horizontal-align'){
    const {node}=resolve(def,change.at);
    if(!node||!['text-block','image','line'].includes(node.type))return fail('เลือกข้อความ ภาพ หรือเส้น');
    (node.props??={})[node.type==='text-block'?'textAlign':'align']=change.align;
    selection=change.at;
  }else if(change.kind==='table-rule-end'){
    const {node}=resolve(def,change.at);
    const section=def.sections.find(s=>s.id===change.at.sectionId);
    if(!section||change.at.band||change.at.formatId||node?.type!=='table')
      return fail('เลือกตารางในเนื้อหาเอกสาร');
    const props=node.props??={};
    if(change.extend==='footer'&&!canReachFooter(def,section,node.id))
      return fail('ใช้เส้นแบ่งทึบและตารางที่ตรงกับส่วนท้ายก่อน');
    if(change.extend===true&&!hasTableEnding(section,node.id))
      return fail('เลือกตารางก่อนส่วนสรุปที่ชิดท้ายหน้า');
    delete props.extendVerticalBordersToBodyEnd;
    delete props.extendVerticalBordersToEnding;
    if(change.extend==='footer')props.extendVerticalBordersToBodyEnd=true;
    if(change.extend===true)props.extendVerticalBordersToEnding=true;
    selection=change.at;
  }else if(change.kind==='table-edges'){
    const {node}=resolve(def,change.at);
    if(node?.type!=='table')return fail('เลือกตารางก่อน');
    const props=node.props??={};
    for(const side of tableEdges){
      const width=change.widths?.[side];
      if(width===null){
        const stroke=props.borders?.[side];
        if(stroke){delete stroke.width;if(!Object.keys(stroke).length)delete props.borders![side];}
      }else if(width!==undefined){
        if(width<.25||width>12||!Number.isInteger(width*8))return fail('ใช้ความหนา 0.25–12 pt เพิ่มทีละ 0.125 pt');
        (props.borders??={})[side]={...props.borders?.[side],width:{unit:'pt',value:width}};
      }
      const style=change.styles[side];
      if(!style)continue;
      if(style==='inherit'){
        const stroke=props.borders?.[side];
        if(stroke){delete stroke.style;if(!Object.keys(stroke).length)delete props.borders![side];}
        continue;
      }
      (props.borders??={})[side]={...props.borders?.[side],style};
    }
    if(props.extendVerticalBordersToBodyEnd&&(props.borders?.insideVertical?.style??props.borderStyle??'single')!=='single')
      return fail('เปลี่ยนปลายเส้นให้จบที่แถวสุดท้ายก่อนเปลี่ยนเส้นแบ่งคอลัมน์จากเส้นทึบ');
    if(props.borders&&!Object.keys(props.borders).length)delete props.borders;
    selection=change.at;
  }else if(change.kind==='row-bottom-padding'){
    const {node,fragment}=resolve(def,change.at);
    if(node?.type!=='table-row'||!fragment||!node.cellIds?.length)return fail('เลือกแถวที่มีเซลล์ก่อน');
    layoutLength(change.bottom);
    for(const id of node.cellIds){
      const cell=fragment.nodes[id];
      if(cell?.type!=='table-cell')return fail('ไม่พบเซลล์ในแถว');
      const props=cell.props??={};
      props.padding={...props.padding,bottom:{...change.bottom}};
    }
    selection=change.at;
  }else if(change.kind==='cell-padding'){
    const {node,fragment}=resolve(def,change.at);
    if(node?.type!=='table-cell'||!fragment)return fail('เลือกเซลล์ในตาราง');
    const row=owner(fragment,node.id),table=row&&owner(fragment,row.id);
    if(table?.type!=='table')return fail('ไม่พบตารางของเซลล์');
    for(const value of Object.values(change.padding))layoutLength(value);
    const props=node.props??={};
    props.padding={...props.padding,...change.padding};
    ensureCellContentWidth(table,fragment);
    selection=change.at;
  }else if(change.kind==='tag-style'||change.kind==='remove-tag'){
    const {node}=resolve(def,change.at);
    const index=node?.children?.findIndex((part,i)=>'inline:'+(part.id??i)===change.at.part)??-1;
    const field=node?.children?.[index];
    if(!node?.children||field?.type!=='field-ref')return fail('เลือกแท็กตัวแปรก่อน');
    if(change.kind==='remove-tag'){
      node.children.splice(index,1);
      selection={...change.at,part:undefined};
    }else{
      if(field.textStyleId||change.at.band)return fail('แท็กนี้ใช้รูปแบบที่กำหนดไว้แล้ว');
      if(change.style.fontSizePt!==undefined&&(!Number.isFinite(change.style.fontSizePt)||change.style.fontSizePt<=0))return fail('ขนาดต้องมากกว่า 0');
      if(Object.keys(change.style).length)field.styleOverride={...change.style};
      else delete field.styleOverride;
      selection=change.at;
    }
  }else if(change.kind==='paragraph-style'){
    const {node}=resolve(def,change.at);
    if(node?.type!=='text-block'||!node.props||!Object.hasOwn(def.styles,change.styleId))return fail('เลือกกล่องข้อความและสไตล์ที่มีอยู่');
    node.props.textStyleId=change.styleId;
    selection=change.at;
  }else if(change.kind==='paragraph-parts'){
    const {node}=resolve(def,change.at);
    if(node?.type!=='text-block')return fail('เลือกย่อหน้าก่อน');
    node.children=change.parts;selection=change.at;
  }else if(change.kind==='inline-text'){
    const {node}=resolve(def,change.at);
    const index=node?.children?.findIndex((inline,i)=>'inline:'+(inline.id??i)===change.at.part)??-1;
    const inline=node?.children?.[index];
    if(inline?.type!=='text')return fail('เลือกข้อความคงที่ก่อนแก้');
    if(!change.text.trim())fail('กรอกข้อความก่อนยืนยัน');
    inline.text=change.text;
    selection=change.at;
  }else if(change.kind==='band-item-pages'){
    const {section,node}=resolve(def,change.at);
    const band=change.at.band&&section[change.at.band];
    if(!band||!node||change.at.part||change.at.formatId)return fail('เลือกชิ้นงานในหัวหรือท้ายกระดาษ');
    setBandFirstPageItems(band,band.firstPageOnly?.filter(id=>id!==node.id)??[]);
    for(const field of ['firstNodeIds','lastNodeIds','finalImageIds'] as const){
      const remaining=band[field]?.filter(id=>id!==node.id);
      if(remaining?.length)band[field]=remaining;else delete band[field];
    }
    if(change.mode==='first')(band.firstNodeIds??=[]).push(node.id);
    if(change.mode==='last'){
      if(change.at.band==='footer'&&node.type==='image')(band.finalImageIds??=[]).push(node.id);
      else (band.lastNodeIds??=[]).push(node.id);
    }
    selection=change.at;
  }else if(change.kind==='insert-tag'){
    const {node}=resolve(def,change.at);
    const parts=node?.children;
    const i=parts?.findIndex((part,index)=>'inline:'+(part.id??index)===change.at.part)??-1;
    if(!parts||i<0)return fail('เลือกตำแหน่งแทรกอีกครั้ง');
    const source=parts[i],text=source.text??'',offset=change.offset;
    const tag={id:uid(),type:'field-ref',scope:change.scope,key:change.key};
    if(source.type!=='text'||offset===text.length)parts.splice(i+1,0,tag);
    else if(offset===0)parts.splice(i,0,tag);
    else {
      if(![...new Intl.Segmenter('th',{granularity:'grapheme'}).segment(text)].some(g=>g.index===offset))return fail('เลือกตำแหน่งระหว่างอักษร');
      parts.splice(i,1,{...source,text:text.slice(0,offset)},tag,{...source,id:uid(),text:text.slice(offset)});
    }
    selection={...change.at,part:'inline:'+tag.id};
  }else if(change.kind==='binding'){
    const {node}=resolve(def,change.at);
    if(node?.type!=='text-block'||!node.children)return fail('เลือกข้อความที่จะผูกตัวแปร');
    const existing=change.at.part?node.children.find((inline,i)=>'inline:'+(inline.id??i)===change.at.part):undefined;
    if(change.at.part&&existing?.type!=='field-ref')return fail('เลือกตัวแปรที่ผูกอยู่');
    const inline:Inline=existing??{id:uid(),type:'field-ref'};
    inline.scope=change.scope;inline.key=change.key;
    if(change.numberDisplay && change.numberDisplay!=='digits')inline.numberDisplay=change.numberDisplay;
    else delete inline.numberDisplay;
    if(change.dateDisplay&&change.dateDisplay!=='iso')inline.dateDisplay=change.dateDisplay;
    else delete inline.dateDisplay;
    if(!existing)node.children.push(inline);
    selection={...change.at,part:change.at.part??'inline:'+inline.id};
  }else if(change.kind==='group'){
    selection=addGroup(def,change);
  }else if(change.kind==='merge'||change.kind==='merge-down'||change.kind==='split'){
    selection=changeCellSpan(def,change.at,change.kind,change.through);
    if(change.through!==undefined){
      const cell=resolve(def,change.at).node!;
      while(cell.props!.columnIndex!+(cell.props!.colSpan??1)<change.through)
        changeCellSpan(def,change.at,'merge');
    }
  }else if(change.kind==='delete'){
    selection=remove(def,change.at);
  }else if(change.kind==='move'){
    selection=move(def,change.at,change.to,change.bindings);
  }else if(change.kind==='reorder'){
    const {section,host,fragment:f,node,format}=resolve(def,change.at);
    if(change.at.part||(!node&&(format||change.at.band)))fail('รายการนี้ไม่มีลำดับให้จัดใหม่');
    const ids=node&&f?nodeList(f,node.id):def.sections.map(s=>s.id);
    const distance=change.targetId===undefined?1:(ids.indexOf(change.targetId)-ids.indexOf(node?.id??section.id))*change.delta;
    if(change.targetId!==undefined&&(!ids.includes(change.targetId)||distance<=0))fail('ปลายทางต้องอยู่ในกลุ่มเดียวกัน');
    const table=node?.type==='table-row'&&f?owner(f,node.id):undefined;
    if(node&&f&&ids===f.rootIds&&change.targetId!==undefined&&!change.at.band&&!change.at.formatId&&
      !ids.slice(0,-1).some(id=>nodeAt(f,id).props?.verticalAlign==='bottom')){
      canDetach(host,f,node);
      const index=ids.indexOf(change.targetId);
      ids.splice(ids.indexOf(node.id),1);
      ids.splice(index,0,node.id);
      if(ids.slice(0,-1).some(id=>nodeAt(f,id).props?.verticalAlign==='bottom'))
        fail('Area ท้ายหน้าต้องอยู่ท้าย Section');
    }else if(node&&f&&table?.type==='table'&&table.rowIds===ids&&change.targetId!==undefined){
      // Same row protection as a single step. An insertion inside the body
      // preserves every other row's relative order and cannot cross a header.
      canDetach(host,f,node);
      const index=ids.indexOf(change.targetId);
      if(index<(table.props?.headerRowCount??0))fail('ถึงขอบเขตที่ย้ายได้แล้ว');
      ids.splice(ids.indexOf(node.id),1);
      ids.splice(index,0,node.id);
    }else for(let step=0;step<distance;step++){
      if(node&&f)nodeReorder(host,f,node,ids,change.delta);
      else reorder(def.sections,section,change.delta);
    }
    selection=change.at;
  }
  else return fail('คำสั่งจัดโครงไม่รองรับ');
  return {definition:def,selection};
}
