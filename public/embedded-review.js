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
function error(code){
 if(code===409)return finish('ร่างหรือขั้นตอนเปลี่ยนแล้ว กรุณาเปิดฉบับล่าสุดจากเว็บต้นทาง');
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
 if(!ready)return finish(state==='reviewed'&&stage==='approve'?'ต้องผ่านผู้ตรวจของงานนี้ก่อนอนุมัติ':status[state]);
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
