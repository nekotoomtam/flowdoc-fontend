const $=id=>document.getElementById(id);
const words={May:'เมย์',Nid:'นิด',reviewer:'ผู้ตรวจ',backup:'ผู้ตรวจสำรอง (backup)'};
let version,sequence=0,people=[];
function showPerson(){
  const row=people[$('person').selectedIndex];
  $('screen').hidden=!row;
  $('reviewPane').hidden=true;
  $('trialResult').textContent='';
  $('source').textContent='';
  if(!row)return;
  const sources=$('review').checked?row.before:row.after;
  $('scope').textContent='บริษัท '+row.customer+' · '+(words[row.actor]??row.actor);
  $('openReview').hidden=!sources.length;
  $('source').textContent=sources.length?'ตรวจร่างได้จาก '+sources.map(s=>words[s]??s).join(' และ '):'ดูเอกสารได้ · ไม่มีสิทธิตรวจร่าง';
}
$('person').onchange=showPerson;
$('openReview').onclick=()=>{$('reviewPane').hidden=false;$('trialResult').textContent='';};
function finishTrial(result){$('trialResult').textContent='ผลทดลอง · '+result;$('reviewPane').hidden=true;}
$('pass').onclick=()=>finishTrial('ผ่าน');
$('revise').onclick=()=>finishTrial('ขอแก้ไข');
async function request(mode,data){
  const r=await fetch('/impact/reviewer/review/'+mode,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data??{})});
  if(r.status===401){location.replace('/');throw Error('กรุณาเข้าสู่ระบบ');}
  return r;
}
async function preview(initial=false){
  const current=++sequence;
  $('save').disabled=true;version=null;
  try{
    const r=await request('preview');
    if(current!==sequence)return;
    if(!r.ok)throw Error(r.status===409?'แท็กนี้ไม่มีสิทธิตรวจร่างแล้ว':'เปิดตัวอย่างไม่ได้');
    const data=await r.json();
    if(current!==sequence)return;
    if(initial)$('review').checked=true;
    const change=!$('review').checked;
    $('review').disabled=false;
    const previous=people[$('person').selectedIndex];
    people=data.impact;
    $('person').replaceChildren(...people.map((r,i)=>new Option((words[r.actor]??r.actor)+' · บริษัท '+r.customer,String(i))));
    const index=previous?people.findIndex(r=>r.actor===previous.actor&&r.customer===previous.customer):people.findIndex(r=>r.before.length&&!r.after.length);
    $('person').selectedIndex=Math.max(0,index);
    showPerson();
    version=data.version;
    $('save').disabled=!change||!data.canApply;
    $('status').textContent=!data.canApply?'ดูตัวอย่างได้เฉพาะขอบเขตของคุณ':change?'ยังไม่ได้บันทึก':'';
  }catch(e){if(current===sequence){people=[];$('person').replaceChildren();showPerson();$('review').disabled=true;$('status').textContent=e.message;}}
}
$('review').onchange=()=>preview();
$('save').onclick=async()=>{
  $('save').disabled=true;$('review').disabled=true;
  try{
    const r=await request('apply',{version});
    if(!r.ok){await preview();$('status').textContent='ยังไม่ได้บันทึก กรุณาตรวจผลล่าสุดอีกครั้ง';return;}
    $('status').textContent='บันทึกการถอนสิทธิตรวจร่างจากแท็กกลางแล้ว';
  }catch{await preview();$('status').textContent='กรุณาตรวจสถานะล่าสุด';}
};
preview(true);
