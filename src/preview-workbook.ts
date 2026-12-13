import {Workbook, type Worksheet} from 'exceljs';
import type {ImportedSample,ImportImages} from './editor-trial';
import type {Definition} from './editor-structure';
import {visitDateFields} from '../scripts/trial-date-fields.mjs';

type Key = string|number;
type Node = {sheet:string;path:Key[];list:boolean};
type Column = {path:string[];kind:string};
type Picture = {extension:'png'|'jpeg';width:number;height:number};
const plain=(x:unknown):x is Record<string,unknown>=>!!x && typeof x==='object' && !Array.isArray(x);
const safe=(k:unknown)=>typeof k==='string' && !['constructor','__proto__','prototype'].includes(k);
const blankCellKey=(sheet:string,row:number,column:number)=>sheet+'/'+row+'/'+column;
const dateText=(value:string):boolean=>
  /^\d{4}-\d{2}-\d{2}$/.test(value)&&!value.startsWith('0000')&&
  Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
function assign(root:any,path:Key[],value:unknown){
  if(!Array.isArray(path)||path.some(key=>typeof key!=='string'&&typeof key!=='number'))throw Error('ตำแหน่งข้อมูลใน Excel ไม่ถูกต้อง');
  if(!path.length)return value;
  let target=root;
  for(const [i,key] of path.entries()){
    if(typeof key==='string'&&!safe(key))throw Error('ชื่อช่องไม่ถูกต้อง');
    if(typeof key==='number'&&(!Number.isSafeInteger(key)||key<0||key>50000))throw Error('เลขรายการไม่ถูกต้อง');
    if(i===path.length-1)target[key]=value;
    else {target[key]??=typeof path[i+1]==='number'?[]:{};target=target[key];}
  }
  return root;
}
function pictureInfo(base64:string):Picture|undefined{
  let bytes:string;
  try{bytes=atob(base64);}catch{return;}
  const word=(offset:number)=>bytes.charCodeAt(offset)*256+bytes.charCodeAt(offset+1);
  if(bytes.startsWith('\x89PNG\r\n\x1a\n')&&bytes.slice(12,16)==='IHDR'){
    const width=word(16)*65536+word(18),height=word(20)*65536+word(22);
    if(width>0&&height>0)return {extension:'png',width,height};
  }
  if(!bytes.startsWith('\xff\xd8\xff'))return;
  for(let offset=2;offset+4<=bytes.length;){
    if(bytes.charCodeAt(offset++)!==0xff)return;
    while(bytes.charCodeAt(offset)===0xff)offset++;
    const marker=bytes.charCodeAt(offset++);
    if(marker===0xda||marker===0xd9)return;
    const length=word(offset);
    if(length<2||offset+length>bytes.length)return;
    if(marker>=0xc0&&marker<=0xcf&&marker!==0xc4&&marker!==0xc8&&marker!==0xcc&&length>=8){
      const height=word(offset+3),width=word(offset+5);
      if(width>0&&height>0)return {extension:'jpeg',width,height};
    }
    offset+=length;
  }
}
function addImageSheet(book:Workbook,images:ImportImages,links:Map<string,string[]>){
  if(!Object.keys(images).length)return;
  const sheet=book.addWorksheet('Images');
  sheet.columns=[{width:40},{width:49},{width:32}];
  sheet.views=[{state:'frozen',ySplit:1}];
  sheet.addRow(['รหัสรูป','เซลล์ที่อ้างถึงรหัสรูป','รูป']).font={bold:true,color:{argb:'FF126555'}};
  for(const [key,base64] of Object.entries(images)){
    const references=links.get(key)??[];
    const cells=references.slice(0,6);
    if(references.length>cells.length)cells.push('+'+(references.length-cells.length));
    const row=sheet.addRow([key,cells.join('\n')]);
    row.getCell(2).alignment={vertical:'middle',wrapText:true};
    row.getCell(1).alignment={vertical:'middle'};
    const size=pictureInfo(base64);
    if(!size){
      row.getCell(3).value='ไม่มีตัวอย่างรูป';
      continue;
    }
    const scale=Math.min(200/size.width,112/size.height,1);
    const width=Math.max(1,Math.round(size.width*scale)),height=Math.max(1,Math.round(size.height*scale));
    row.height=96;
    const imageId=book.addImage({base64:'data:image/'+size.extension+';base64,'+base64,extension:size.extension});
    sheet.addImage(imageId,{tl:{col:2.03,row:row.number-1+.04},ext:{width,height}});
  }
}
export async function exportData(id:string,sample:ImportedSample,images:ImportImages={},definition?:Definition){
  const book=new Workbook(),meta=book.addWorksheet('_FlowDoc');
  meta.state='veryHidden';meta.addRow(['FlowDoc Preview 1',id]);
  const links=new Map<string,string[]>();
  let blankCells:Worksheet|undefined;
  const exportSample=definition?structuredClone(sample):sample;
  const dates=new Set<string>();
  visitDateFields(definition,exportSample,(values:Record<string,unknown>,key:string,path:Key[])=>{
    dates.add(JSON.stringify(path));
    if(!Object.hasOwn(values,key))values[key]=null;
  });
  let seq=0;
  function table(path:Key[],items:unknown[],list:boolean){
    const name=path.filter(k=>typeof k==='string').at(-1)||'เอกสาร';
    const sheet=book.addWorksheet((++seq+' '+String(name).replace(/[\\/:?*\[\]]/g,'_')).slice(0,31));
    const node:Node={sheet:sheet.name,path,list};meta.addRow(['sheet',JSON.stringify(node)]);
    const columns:Column[]=[],ids=new Map<string,number>();
    const children:{path:Key[];items:unknown[]}[]=[];
    sheet.addRow(['ลำดับ']);
    items.forEach((item,row)=>{
      const values:any[]=[row+1];
      const imageReferences:{key:string;column:number}[]=[];
      const emptyColumns:number[]=[];
      function flatten(value:unknown,keys:string[]){
        if(Array.isArray(value)){children.push({path:[...path,...(list?[row]:[]),...keys],items:value});return;}
        if(plain(value)&&Object.keys(value).length){for(const [k,v] of Object.entries(value))flatten(v,[...keys,k]);return;}
        const fullPath=[...path,...(list?[row]:[]),...keys];
        const kind=dates.has(JSON.stringify(fullPath))?'date':value===null?'null':plain(value)?'object':typeof value;
        const key=JSON.stringify([keys,kind]);let col=ids.get(key);
        if(col===undefined){col=columns.length+2;columns.push({path:keys,kind});ids.set(key,col);sheet.getCell(1,col).value=keys.join('.')||'ค่า';}
        // An explicit empty string is distinct from an absent optional field.
        values[col-1]=kind==='date'?value:value===null?'null':kind==='object'?'{}':value;
        if(value==='')emptyColumns.push(col);
        if(typeof value==='string'&&Object.hasOwn(images,value)){
          imageReferences.push({key:value,column:col});
        }
      }
      flatten(item,[]);
      const record=sheet.addRow(values);
      if(emptyColumns.length){
        blankCells??=book.addWorksheet('_emptyStrings');
        blankCells.state='veryHidden';
        for(const column of emptyColumns)blankCells.addRow([sheet.name,record.number,column]);
      }
      for(const {key,column} of imageReferences){
        const references=links.get(key)??[];
        references.push(sheet.name+'!'+record.getCell(column).address);
        links.set(key,references);
      }
    });
    meta.addRow(['columns',sheet.name,JSON.stringify(columns)]);
    sheet.views=[{state:'frozen',ySplit:1,xSplit:1}];
    sheet.columns.forEach((c,i)=>{c.width=i?32:10;});
    sheet.getRow(1).font={bold:true,color:{argb:'FF126555'}};
    for(const child of children)table(child.path,child.items,true);
  }
  table([], [exportSample],false);
  const assets=book.addWorksheet('_images');assets.state='veryHidden';
  for(const [key,bytes] of Object.entries(images))for(let i=0;i<bytes.length;i+=24000)assets.addRow([key,bytes.slice(i,i+24000)]);
  addImageSheet(book,images,links);
  return new Blob([new Uint8Array(await book.xlsx.writeBuffer())],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
export async function importData(id:string,file:File,definition?:Definition){
  if(file.size>20*1024*1024)throw Error('ไฟล์ Excel ใหญ่เกิน 20 MB');
  const book=new Workbook();await book.xlsx.load(await file.arrayBuffer());
  const meta=book.getWorksheet('_FlowDoc');
  if(meta?.getCell('A1').value!=='FlowDoc Preview 1'||meta.getCell('B1').value!==id)throw Error('กรุณาเลือก Excel ที่ส่งออกจากแม่แบบนี้');
  let sample:any={};const images:ImportImages=Object.create(null);
  const blanks=new Set<string>();
  book.getWorksheet('_emptyStrings')?.eachRow(row=>{
    const sheetName=row.getCell(1).value,rowNumber=row.getCell(2).value,column=row.getCell(3).value;
    if(typeof sheetName!=='string'||typeof rowNumber!=='number'||typeof column!=='number'||
       !Number.isSafeInteger(rowNumber)||!Number.isSafeInteger(column)||rowNumber<2||column<2){
      throw Error('ตำแหน่งช่องว่างใน Excel ไม่ถูกต้อง');
    }
    blanks.add(blankCellKey(sheetName,rowNumber,column));
  });
  const dateCells=new Map<string,{value:Date|string;location:string}>();
  let sheet:Worksheet|undefined,node:Node|undefined;
  meta.eachRow((row,i)=>{
    if(i===1)return;
    if(row.getCell(1).value==='sheet'){node=JSON.parse(row.getCell(2).text);sheet=book.getWorksheet(node!.sheet);return;}
    if(!node||!sheet||sheet.name!==row.getCell(2).value)throw Error('ไม่พบชีตข้อมูลตามโครง');
    const cols:Column[]=JSON.parse(row.getCell(3).text);
    const items:unknown[]=[];
    sheet.eachRow((record,n)=>{
      if(n===1)return;
      let item:any={};
      if(record.getCell(1).value!==items.length+1)throw Error(sheet!.name+' แถว '+n+' · ตรวจลำดับรายการ');
      cols.forEach(({path,kind},i)=>{
        const cell=record.getCell(i+2),v=cell.value;
        if(v===null){
          if(kind==='string'&&blanks.has(blankCellKey(sheet!.name,n,i+2)))item=assign(item,path,'');
          return;
        }
        if((kind==='date'||kind==='string')&&(v instanceof Date||kind==='date'&&typeof v==='string')){
          const fullPath=[...node!.path,...(node!.list?[items.length]:[]),...path];
          dateCells.set(JSON.stringify(fullPath),{value:v,location:sheet!.name+' '+cell.address});
          item=assign(item,path,v);
        }else if(kind==='object'&&v==='{}')item=assign(item,path,{});
        else if(kind==='null'&&v==='null')item=assign(item,path,null);
        else if(typeof v===kind&&['string','number','boolean'].includes(kind))item=assign(item,path,v);
        else throw Error(sheet!.name+' '+cell.address+' · ชนิดข้อมูลไม่ตรงกับแม่แบบ');
      });
      items.push(item);
    });
    sample=assign(sample,node.path,node.list?items:items[0]);
  });
  book.getWorksheet('_images')?.eachRow(row=>{
    const key=row.getCell(1).text;if(!safe(key))throw Error('รหัสภาพไม่ถูกต้อง');
    images[key]=(images[key]||'')+row.getCell(2).text;
  });
  if(!plain(sample)||!plain(sample.data)||!Array.isArray(sample.sections)||!sample.sections.every(r=>plain(r)&&typeof r.sectionKey==='string'&&plain(r.data)))throw Error('ข้อมูลชุดทดลองไม่ครบ');
  visitDateFields(definition,sample,(values:Record<string,unknown>,key:string,path:Key[])=>{
    const id=JSON.stringify(path),cell=dateCells.get(id),value=values[key];
    if(value===undefined)return;
    if(value instanceof Date&&!Number.isFinite(value.getTime()))throw Error(cell?.location+' · วันที่ไม่ถูกต้อง');
    const date=value instanceof Date?value.toISOString().slice(0,10):value;
    if(typeof date!=='string'||!dateText(date))throw Error((cell?.location??path.join('.'))+' · ใช้วันที่ YYYY-MM-DD หรือเซลล์ชนิดวันที่');
    values[key]=date;
    dateCells.delete(id);
  });
  const unexpected=dateCells.values().next().value;
  if(unexpected)throw Error(unexpected.location+' · ชนิดข้อมูลไม่ตรงกับแม่แบบ');
  return {sample:sample as ImportedSample,images};
}
