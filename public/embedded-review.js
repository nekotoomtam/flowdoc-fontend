const el=id=>document.getElementById(id);
const labels={check:'ตรวจผ่าน',approve:'อนุมัติ',publish:'เผยแพร่เป็นรุ่นของงานแยก'};
const status={pending_review:'รอผู้ตรวจ',reviewed:'ตรวจแล้ว',approved:'อนุมัติแล้ว',published:'เผยแพร่แล้ว',
 needs_resubmission:'มีการแก้ร่าง ต้องส่งตรวจใหม่',superseded:'มีฉบับใหม่ส่งแทนแล้ว'};
const button=el('decide');
function add(parent,tag,value){
 const child=document.createElement(tag);child.textContent=value;parent.append(child);return child;
}
async function call(op,body,token){
 const result=await fetch('/api/review/embed/'+op,{method:'POST',credentials:'omit',
  headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
 if(!result.ok)throw result.status;
 return result.json();
}
function finish(message){
 el('agreement').hidden=button.hidden=true;
 el('message').textContent=message;
}
let imageURL;
function clearPaper(){
 el('viewer').hidden=true;
 el('paper').removeAttribute('src');
 if(imageURL)URL.revokeObjectURL(imageURL);
 imageURL=undefined;
}
window.addEventListener('pagehide',clearPaper);
async function display(pages){
 let index=0;
 const sheet=el('sheet'),img=el('paper');
 async function show(i){
  index=i;
  el('prev').disabled=el('next').disabled=true;
  const bytes=Uint8Array.from(atob(pages[i].jpeg),c=>c.charCodeAt(0));
  if(imageURL)URL.revokeObjectURL(imageURL);
  imageURL=URL.createObjectURL(new Blob([bytes],{type:'image/jpeg'}));
  img.src=imageURL;
  await img.decode();
  sheet.scrollTo(0,0);
  el('counter').textContent=img.alt='หน้า '+(i+1)+' จาก '+pages.length;
  el('prev').disabled=i===0;
  el('next').disabled=i===pages.length-1;
 }
 el('prev').onclick=()=>show(index-1).catch(error);
 el('next').onclick=()=>show(index+1).catch(error);
 el('zoom').onclick=()=>{el('zoom').textContent=sheet.classList.toggle('zoom')?'พอดีกว้าง':'ขยาย';};
 await show(0);
 el('viewer').hidden=false;
}
function error(code){
 if(code===409)return finish('ร่างหรือขั้นตอนเปลี่ยนแล้ว กรุณาเปิดฉบับล่าสุดจากเว็บต้นทาง');
 clearPaper();el('notice').hidden=true;
 el('name').textContent='เปิดฉบับนี้ไม่ได้';for(const id of ['content','meta','trail'])el(id).replaceChildren();
 finish([401,403,410].includes(code)?'สิทธิ์เปลี่ยนหรือหมดเวลา กรุณาเปิดใหม่จากเว็บต้นทาง':'ตรวจสอบผลไม่ได้ กรุณาเปิดสถานะล่าสุดก่อนลองอีกครั้ง');
}
async function start(){
 const id=location.pathname.split('/').pop(),ticket=new URLSearchParams(location.hash.slice(1)).get('ticket');
 history.replaceState(null,'',location.pathname);
 const {token,stage,ready,revision,version,name,sections,submittedBy,history:trail,status:state}=await call('redeem',{id,ticket});
 el('name').textContent=name;
 el('meta').textContent='ต้นฉบับรุ่น '+version+' · ร่างที่ส่งรุ่น '+revision+' · '+status[state];
 el('trail').textContent=['ส่งโดย '+submittedBy,...trail.map(d=>labels[d.stage]+' โดย '+d.by)].join(' → ');
 sections.forEach((bands,i)=>{
  const card=add(el('content'),'article','');add(card,'h2','ส่วนที่ '+(i+1)+' · ข้อความและตารางในโครง');
  for(const [part,items] of Object.entries(bands)){
   const box=add(card,'section','');add(box,'strong',({header:'หัวกระดาษ',source:'เนื้อหา',footer:'ท้ายกระดาษ'})[part]);
   for(const line of items)add(box,'p',line.text??'ตาราง · '+line.table+' แถว');
  }
 });
 let paper;
 try{
  paper=await call('paper',{},token);
  if(paper.revision!==revision)throw 409;
  await display(paper.pages);
 }catch(code){
  if([401,403,409,410].includes(code))return error(code);
  el('notice').textContent=code===429?'ระบบกำลังจัดหน้าอื่น กรุณาเปิดใหม่อีกครั้ง':'จัดหน้าฉบับนี้ไม่ได้ กรุณาตรวจฟอนต์ ช่องข้อมูล และจำนวนหน้า';
  return finish('ยังยืนยันผลไม่ได้');
 }
 const current=paper.status;
 el('meta').textContent='ต้นฉบับรุ่น '+version+' · ร่างที่ส่งรุ่น '+revision+' · '+status[current];
 el('notice').hidden=!['needs_resubmission','superseded'].includes(current);
 el('notice').textContent='กำลังดูฉบับเดิม · '+status[current];
 if(!paper.ready)return finish(current==='reviewed'&&stage==='approve'?'ต้องผ่านผู้ตรวจของงานนี้ก่อนอนุมัติ':status[current]);
 el('confirm').textContent='ยืนยัน'+labels[stage]+' ร่างรุ่น '+revision;
 el('agreement').hidden=button.hidden=false;button.textContent=labels[stage];
 el('agree').onchange=()=>button.disabled=!el('agree').checked;
 button.onclick=async()=>{
  button.disabled=true;el('agree').disabled=true;
  try{
   const result=await call('decide',{revision,stage},token);
   el('meta').textContent='ร่างรุ่น '+revision+' · '+labels[stage]+'แล้ว';
   finish(result.version?'เผยแพร่งานแยกเป็นรุ่น '+result.version+' แล้ว':'บันทึกผลแล้ว');
  }catch(e){error(e);}
 };
}
start().catch(error);
