const $=id=>document.getElementById(id);
const words={May:'เมย์',Nid:'นิด',reviewer:'ผู้ตรวจ',backup:'ผู้ตรวจสำรอง (backup)'};
let version,sequence=0;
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
    $('heading').textContent=change?'ผลก่อนบันทึก':'สิทธิปัจจุบัน';
    $('rows').replaceChildren();
    for(const row of data.impact){
      const article=document.createElement('article'),title=document.createElement('strong'),detail=document.createElement('p');
      title.textContent=(words[row.actor]??row.actor)+' · บริษัท '+row.customer;
      const sources=change?row.after:row.before;
      detail.textContent=sources.length?(change?'ยังตรวจร่างได้จาก ':'ตรวจร่างได้จาก ')+sources.map(s=>words[s]??s).join(' และ '):row.before.length?'จะเสียสิทธิตรวจร่าง':'ยังไม่มีสิทธิตรวจร่าง';
      article.append(title,detail);$('rows').append(article);
    }
    version=data.version;
    $('save').disabled=!change||!data.canApply;
    $('status').textContent=!data.canApply?'ดูตัวอย่างได้เฉพาะขอบเขตของคุณ':change?'ยังไม่ได้บันทึก':'';
  }catch(e){if(current===sequence){$('rows').replaceChildren();$('review').disabled=true;$('status').textContent=e.message;}}
}
$('review').onchange=()=>preview();
$('save').onclick=async()=>{
  $('save').disabled=true;$('review').disabled=true;
  try{
    const r=await request('apply',{version});
    if(!r.ok){await preview();$('status').textContent='ยังไม่ได้บันทึก กรุณาตรวจผลล่าสุดอีกครั้ง';return;}
    $('heading').textContent='ผลที่บันทึกแล้ว';
    for(const p of $('rows').querySelectorAll('p'))p.textContent=p.textContent.replace('จะเสียสิทธิ','เสียสิทธิ');
    $('status').textContent='บันทึกการถอนสิทธิตรวจร่างจากแท็กกลางแล้ว';
  }catch{await preview();$('status').textContent='กรุณาตรวจสถานะล่าสุด';}
};
preview(true);
