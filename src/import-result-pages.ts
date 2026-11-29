import {paperView,type Paper} from './baseline-compare';

type PreviewPage=Paper['page'] & {sampleImages?:{xPt:number;yPt:number;widthPt:number;heightPt:number;resourceId?:string}[]};
export async function loadImportPages(id:string,signal:AbortSignal,draftBase:string,temporary:boolean) {
  const url=draftBase+'/'+encodeURIComponent(id);
  const draft=await fetch(url,{signal});
  if(!draft.ok) throw Error('เปิดโครงไม่ได้');
  const {value}=await draft.json();
  if(temporary){
    const response=await fetch(url+'/temporary-data',{signal});
    if(!response.ok)throw Error('เปิดข้อมูลชั่วคราวไม่ได้');
    Object.assign(value,await response.json());
  }
  if(!value.importSample)throw Error('ข้อมูลชั่วคราวหมดอายุแล้ว เปิด Editor แล้วนำเข้า Excel เพื่อ Preview');
  const {data,sections}=value.importSample;
  const images=Object.entries(value.importImages).map(([id,bytes])=>({id,bytes}));
  const response=await fetch(url+'/preview',{method:'POST',headers:{'Content-Type':'application/json'},signal,
    body:JSON.stringify({expectedRevision:value.revision,fingerprint:value.fingerprint,trial:{data,sections,images,blanks:[]}})});
  if(!response.ok) throw Error('เปิดภาพโครงไม่ได้');
  const result=await response.json();
  return (result.pages as PreviewPage[]).map((page,i)=>{
    const el=paperView({version:value.revision,pageCount:result.pages.length,pageIndex:i,editable:[],page},i+10,()=>{});
    const svg=el.querySelector('svg')!;
    svg.setAttribute('aria-label','โครงหน้า '+(i+1));
    const ink=svg.querySelector('g');
    for(const image of page.sampleImages??[]){
      if(!image.resourceId)continue;
      const img=document.createElementNS('http://www.w3.org/2000/svg','image');
      img.setAttribute('href',url+'/preview-assets/'+encodeURIComponent(image.resourceId));
      for(const [key,n] of Object.entries({x:image.xPt,y:image.yPt,width:image.widthPt,height:image.heightPt})) img.setAttribute(key,String(n));
      svg.insertBefore(img,ink);
    }
    return svg;
  });
}
