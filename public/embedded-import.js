const el=id=>document.getElementById(id),say=text=>el('status').textContent=text;
let token,scope,upload,pages;
async function call(op,body){
 const response=await fetch('/api/import/embed/'+op,{method:'POST',credentials:'omit',
  headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
 const data=await response.json();
 if(!response.ok)throw {status:response.status,sent:data.sent};
 return data;
}
function error(e){
 if([401,403,410].includes(e.status)){el('panel').hidden=true;say('สิทธิ์เปลี่ยนหรือหมดเวลา กรุณาเปิดใหม่จากเว็บต้นทาง');return;}
 say(e.status===409?'ร่างหรือไฟล์เปลี่ยนแล้ว กรุณาเปิดใหม่เพื่อตรวจรุ่นล่าสุด':
 e.status===429?'ระบบกำลังรับงานอื่น กรุณาเลือกไฟล์ใหม่อีกครั้ง':
 e.status===422?(e.sent?'ส่งหน้าที่เลือกไปวิเคราะห์แล้ว · ':'')+'อ่านโครงไม่สำเร็จ กรุณาตรวจรูปแบบและเลือกไฟล์ใหม่':
 'ตรวจสอบผลไม่ได้ กรุณาเปิดร่างจากเว็บต้นทางก่อนลองอีกครั้ง');
}
function review(){
 el('ok').checked=false;el('apply').disabled=true;
 const ai=el('ai').checked;
 pages=el('pages').value.split(',').map(x=>/^[1-9]\d*$/.test(x.trim())?Number(x):0);
 const valid=pages.every(n=>n&&n<=upload.count)&&pages.length<=30&&new Set(pages).size===pages.length&&(!ai||pages.length===1);
 el('ok').disabled=!valid;
 el('summary').textContent=valid?[
 ai?'ส่งภาพและข้อความหน้า '+pages.join(', ')+' ให้ OpenAI วิเคราะห์ อาจมีค่าใช้จ่าย':'อ่านหน้า '+pages.join(', ')+' ใน FlowDoc เท่านั้น ไม่ส่งไป AI',
 el('images').checked?'เก็บรูปในร่าง':'ไม่เก็บรูปในร่าง',el('apply').textContent].join(' · '):
 ai?'เลือกเพียง 1 หน้าเพื่อส่งให้ OpenAI':'ระบุเลขหน้าที่มีอยู่ ไม่ซ้ำกัน สูงสุด 30 หน้า';
}
el('file').onchange=async()=>{
 const file=el('file').files[0];
 el('options').hidden=true;
 if(!file||file.size>5242880)return say('เลือกไฟล์ PDF ไม่เกิน 5 MB');
 el('file').disabled=true;say('กำลังตรวจจำนวนหน้า…');
 try{
  const reader=new FileReader();
  const pdf=await new Promise((resolve,reject)=>{reader.onerror=reject;reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(file);});
  upload=await call('inspect',{pdf});
  say('อ่านได้ '+upload.count+' หน้า'+(scope.write?'':' · มีสิทธิ์ตรวจไฟล์เท่านั้น'));
  if(!scope.write)return;
  el('pagelabel').textContent='หน้าที่นำเข้า (1–'+upload.count+')';
  el('pages').value='1';el('ai').checked=el('images').checked=false;
  el('options').hidden=false;review();
 }catch(e){error(e);}finally{el('file').disabled=false;el('file').value='';}
};
for(const id of ['pages','ai','images'])el(id).oninput=review;
el('ok').onchange=()=>el('apply').disabled=!el('ok').checked;
el('apply').onclick=async()=>{
 if(!el('ok').checked)return;
 el('options').hidden=true;el('file').disabled=true;say('กำลังสร้างและตรวจโครงเอกสาร…');
 try{
  const result=await call('confirm',{receipt:upload.receipt,pages,sendToOpenAI:el('ai').checked,
   images:el('images').checked,destination:scope.destination,revision:scope.revision});
  el('panel').hidden=true;say('บันทึกร่างรุ่น '+result.revision+' แล้ว · '+result.imageCount+' รูป');
 }catch(e){error(e);}finally{el('file').disabled=false;}
};
async function start(){
 const id=location.pathname.split('/').pop(),ticket=new URLSearchParams(location.hash.slice(1)).get('ticket');
 history.replaceState(null,'',location.pathname);
 scope=await call('redeem',{id,ticket});token=scope.token;
 el('job').textContent='งาน '+scope.job+' · ต้นฉบับรุ่น '+scope.version;
 el('aiRow').hidden=!scope.ai;el('imageRow').hidden=!scope.images;
 if(scope.destination==='replace')el('apply').textContent='แทนที่ร่างรุ่น '+scope.revision;
 el('panel').hidden=false;say(scope.write?'':'มีสิทธิ์ตรวจไฟล์เท่านั้น');
}
start().catch(error);
