const el=id=>document.getElementById(id);
async function call(op,body,token){
  const res=await fetch('/api/history/embed/'+op,{method:'POST',credentials:'omit',
    headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
    body:JSON.stringify(body)});
  if(!res.ok)throw res.status;
  return res.json();
}
const urls=[];
function clear(){
  el('images').replaceChildren();
  urls.splice(0).forEach(url=>URL.revokeObjectURL(url));
}
window.addEventListener('pagehide',clear);
async function start(){
  const id=location.pathname.split('/').pop(),ticket=new URLSearchParams(location.hash.slice(1)).get('ticket');
  history.replaceState(null,'',location.pathname);
  const {token,revisions}=await call('redeem',{id,ticket});
  const pair=revisions.length===2;
  el('message').textContent='กำลังเตรียมหน้ากระดาษ…';
  const {papers}=await call('paper',{},token);
  const total=Math.max(...papers.map(p=>p.length));
  const changed=Array.from({length:total},(_,i)=>i).filter(i=>pair&&papers[0][i]?.jpeg!==papers[1][i]?.jpeg);
  el('title').textContent=pair?'เปรียบเทียบฉบับส่งตรวจ':'ฉบับส่งตรวจ';
  el('message').textContent=(pair?'ภาพต่างกัน '+changed.length+' จาก '+total+' หน้า · ':'')+'แสดงด้วยข้อมูลตัวอย่าง';
  revisions.forEach(({revision,submittedAt},i)=>{
    const head=document.createElement('article'),label=document.createElement('strong'),date=document.createElement('small');
    label.textContent=(pair?(i?'หลังแก้ · ':'ก่อนแก้ · '):'')+'ร่างรุ่น '+revision;
    date.textContent=new Date(submittedAt).toLocaleString('th-TH');
    head.append(label,date);el('heads').append(head);
  });
  let current=0;
  function show(i){
    clear();current=i;
    el('count').textContent='หน้า '+(i+1)+' / '+total;
    el('state').textContent=pair?(changed.includes(i)?'ภาพหน้านี้ต่างกัน':'ภาพหน้านี้เหมือนกัน'):'';
    el('prev').disabled=i===0;el('next').disabled=i===total-1;
    for(const [index,paper] of papers.entries()){
      if(!paper[i]){
        const empty=document.createElement('p');empty.textContent='ฉบับนี้ไม่มีหน้านี้';
        el('images').append(empty);continue;
      }
      const bytes=Uint8Array.from(atob(paper[i].jpeg),c=>c.charCodeAt(0));
      const img=new Image();img.alt='รุ่น '+revisions[index].revision+' หน้า '+(i+1);
      img.src=URL.createObjectURL(new Blob([bytes],{type:'image/jpeg'}));
      urls.push(img.src);el('images').append(img);
    }
    el('papers').scrollTop=0;
  }
  el('zoom').onclick=()=>{el('zoom').textContent=el('papers').classList.toggle('zoom')?'พอดีกว้าง':'ขยาย';};
  el('prev').onclick=()=>show(current-1);
  el('next').onclick=()=>show(current+1);
  show(changed[0]??0);
  el('controls').hidden=false;
}
start().catch(code=>{
  clear();el('heads').replaceChildren();
  el('message').textContent=[401,403,410].includes(code)?'เปิดฉบับที่ขอไม่ได้ โปรดตรวจสิทธิ์แล้วเปิดใหม่จากเว็บต้นทาง':'เตรียมหน้ากระดาษไม่ได้ กรุณาลองใหม่';
});
