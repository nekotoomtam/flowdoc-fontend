import {refKey,type Definition,type Ref} from './editor-structure';

type TableBox={ref:Ref; name:string; rect:[number,number,number,number]};
type Sheet={width:number;height:number;image:string;tables:TableBox[]};
export function installMeasuredPaper(paper:HTMLElement,choose:(ref:Ref)=>void){
  const switcher=document.createElement('button');
  switcher.type='button';switcher.textContent='ดูขนาดตาราง';switcher.hidden=true;
  document.querySelector('.paper-controls')!.prepend(switcher);
  const surface=document.createElement('div');
  surface.className='measured-paper';surface.hidden=true;paper.after(surface);
  let revision=0;
  let current:Definition|undefined, endpoint='', active=false, pending:AbortController|undefined;
  let visible:Sheet[]|undefined,selected='';
  let timer:number|undefined,failed=false;
  const heights=new Map<string,string[]>();
  const inspector=document.querySelector<HTMLElement>('#selected-table-size')!;
  let inspected='';
  function drawSize(){
    inspector.replaceChildren();inspector.hidden=!inspected||!endpoint;
    if(inspector.hidden)return;
    const title=document.createElement('strong');title.textContent='ความสูงตารางเมื่อพิมพ์';inspector.append(title);
    const parts=heights.get(inspected);
    if(!parts){inspector.append(document.createTextNode(failed?'วัดไม่ได้':visible?'ไม่มีในหน้าตัวอย่าง':'กำลังวัด…'));return;}
    for(const [i,sheet] of (visible??[]).entries()){
      for(const table of sheet.tables.filter(box=>refKey(box.ref)===inspected)){
        const [x,y,r,b]=table.rect;
        const caption=document.createElement('div');
        caption.textContent=((b-y)*25.4/72).toFixed(1)+' มม. · ข้อมูลตัวอย่าง หน้า '+(i+1);
        const crop=document.createElement('div');crop.className='table-size-crop';
        crop.style.aspectRatio=(r-x+18)+' / '+(b-y+12);
        const image=document.createElement('img');image.src=sheet.image;image.alt='';
        image.style.width=sheet.width/(r-x+18)*100+'%';image.style.left=(14-x)/(r-x+18)*100+'%';image.style.top=(6-y)/(b-y+12)*100+'%';
        const ruler=document.createElement('span');ruler.className='table-size-ruler';
        ruler.style.top=6/(b-y+12)*100+'%';ruler.style.height=(b-y)/(b-y+12)*100+'%';
        crop.append(image,ruler);inspector.append(caption,crop);
      }
    }
  }
  function updateLabels(){
    for(const label of document.querySelectorAll<HTMLElement>('[data-table-height-ref]')){
      const parts=heights.get(label.dataset.tableHeightRef!);
      const table=label.classList.contains('format-table-height')?'ตารางเมื่อพิมพ์':'';
      label.textContent=parts?table+'สูง '+parts.join(' · ')+(label.closest('#tree')?'':' (ข้อมูลตัวอย่าง)'):
        failed?'วัดความสูงไม่สำเร็จ':visible?'ไม่พบตารางนี้บนหน้าตัวอย่าง':'กำลังวัดความสูง…';
    }
  }
  function paint(){
    surface.replaceChildren();
    for(const [index,sheet] of (visible??[]).entries()){
      const page=document.createElement('div');page.className='measured-sheet';
      page.style.width='calc(var(--measured-point) * '+sheet.width+')';
      const image=document.createElement('img');image.src=sheet.image;image.alt='หน้าที่ '+(index+1)+' จากข้อมูลตัวอย่าง';
      page.append(image);
      for(const table of sheet.tables){
        const [x,y,right,bottom]=table.rect;
        const key=JSON.stringify(table.ref),button=document.createElement('button');
        button.type='button';button.className='measured-box';
        button.style.left=x/sheet.width*100+'%';button.style.top=y/sheet.height*100+'%';
        button.style.width=(right-x)/sheet.width*100+'%';button.style.height=(bottom-y)/sheet.height*100+'%';
        const label=document.createElement('span');
        label.textContent=((bottom-y)*25.4/72).toFixed(1)+' มม.';
        button.setAttribute('aria-label',table.name+' หน้า '+(index+1)+' สูง '+label.textContent);
        button.setAttribute('aria-pressed',String(key===selected));button.append(label);
        button.onclick=()=>{selected=key;choose(table.ref);for(const b of surface.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b===button));};
        page.append(button);
      }
      surface.append(page);
    }
  }
  async function load(){
    if(!endpoint||!current||pending||visible)return;
    const request=new AbortController();pending=request;surface.textContent='กำลังจัดหน้าด้วยข้อมูลตัวอย่าง…';
    try{
      const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({definition:current,revision}),signal:request.signal});
      if(!response.ok)throw Error();
      const result=await response.json();if(request.signal.aborted)return;
      if(!Array.isArray(result.pages)||!result.pages.length)throw Error();
      const sheets:Sheet[]=result.pages;
      for(const [index,page] of sheets.entries()){
        for(const {ref,rect} of page.tables){
          const key=refKey(ref),parts=heights.get(key)??[];
          const mm=((rect[3]-rect[1])*25.4/72).toFixed(1);
          parts.push(mm+' มม.'+(sheets.length>1?' หน้า '+(index+1):''));
          heights.set(key,parts);
        }
      }
      visible=sheets;updateLabels();drawSize();if(active)paint();
    }catch{if(!request.signal.aborted){failed=true;updateLabels();drawSize();surface.textContent='จัดหน้าตัวอย่างไม่สำเร็จ · กลับไปแก้โครงแล้วลองอีกครั้ง';}}
    finally{if(pending===request)pending=undefined;}
  }
  function mode(){
    surface.hidden=!active;paper.hidden=active;switcher.setAttribute('aria-pressed',String(active));
    switcher.textContent=active?'กลับไปแก้โครง':'ดูขนาดตาราง';if(active){if(visible)paint();else void load();}
  }
  switcher.onclick=()=>{active=!active;mode();};
  return {
    inspect(ref?:Ref){inspected=ref?refKey(ref):'';drawSize();},
    refreshLabels:updateLabels,
    showStructure(){if(active){active=false;mode();}},
    zoom(unit:string){surface.style.setProperty('--measured-point',unit);},
    update(definition:Definition,url:string,savedRevision:number){
      if(current===definition&&endpoint===url&&revision===savedRevision){updateLabels();return;}
      clearTimeout(timer);pending?.abort();pending=undefined;failed=false;heights.clear();
      current=definition;endpoint=url;revision=savedRevision;visible=undefined;
      switcher.hidden=!url;if(!url)active=false;mode();updateLabels();drawSize();
      if(url)timer=window.setTimeout(load,350);
    }
  };
}
