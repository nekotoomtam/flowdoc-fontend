import {Workbook, type Worksheet} from 'exceljs';
import type {ImportedSample,ImportImages} from './editor-trial';

type Key = string|number;
type Node = {sheet:string;path:Key[];list:boolean};
type Column = {path:string[];kind:string};
const plain=(x:unknown):x is Record<string,unknown>=>!!x && typeof x==='object' && !Array.isArray(x);
const safe=(k:unknown)=>typeof k==='string' && !['constructor','__proto__','prototype'].includes(k);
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
export async function exportData(id:string,sample:ImportedSample,images:ImportImages={}){
  const book=new Workbook(),meta=book.addWorksheet('_FlowDoc');
  meta.state='veryHidden';meta.addRow(['FlowDoc Preview 1',id]);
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
      function flatten(value:unknown,keys:string[]){
        if(Array.isArray(value)){children.push({path:[...path,...(list?[row]:[]),...keys],items:value});return;}
        if(plain(value)&&Object.keys(value).length){for(const [k,v] of Object.entries(value))flatten(v,[...keys,k]);return;}
        const kind=value===null?'null':plain(value)?'object':typeof value;
        const key=JSON.stringify([keys,kind]);let col=ids.get(key);
        if(col===undefined){col=columns.length+2;columns.push({path:keys,kind});ids.set(key,col);sheet.getCell(1,col).value=keys.join('.')||'ค่า';}
        // An explicit empty string is distinct from an absent optional field.
        values[col-1]=value===null?'null':kind==='object'?'{}':value;
      }
      flatten(item,[]);sheet.addRow(values);
    });
    meta.addRow(['columns',sheet.name,JSON.stringify(columns)]);
    sheet.views=[{state:'frozen',ySplit:1,xSplit:1}];
    sheet.columns.forEach((c,i)=>{c.width=i?32:10;});
    sheet.getRow(1).font={bold:true,color:{argb:'FF126555'}};
    for(const child of children)table(child.path,child.items,true);
  }
  table([], [sample],false);
  const assets=book.addWorksheet('_images');assets.state='veryHidden';
  for(const [key,bytes] of Object.entries(images))for(let i=0;i<bytes.length;i+=24000)assets.addRow([key,bytes.slice(i,i+24000)]);
  return new Blob([new Uint8Array(await book.xlsx.writeBuffer())],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
export async function importData(id:string,file:File){
  if(file.size>20*1024*1024)throw Error('ไฟล์ Excel ใหญ่เกิน 20 MB');
  const book=new Workbook();await book.xlsx.load(await file.arrayBuffer());
  const meta=book.getWorksheet('_FlowDoc');
  if(meta?.getCell('A1').value!=='FlowDoc Preview 1'||meta.getCell('B1').value!==id)throw Error('กรุณาเลือก Excel ที่ส่งออกจากแม่แบบนี้');
  let sample:any={};const images:ImportImages=Object.create(null);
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
        if(v===null)return;
        if(kind==='object'&&v==='{}')item=assign(item,path,{});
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
  return {sample:sample as ImportedSample,images};
}
