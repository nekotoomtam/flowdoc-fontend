const el=id=>document.getElementById(id);
const form=document.querySelector('form'),main=document.querySelector('main');
const current=el('current'),other=el('other'),notice=el('notice');
const tools=['search','compare','print','download'];
const stop=new AbortController();
let token,timer,allowed=[],hits=[],position=0;
function clear(section){
  for(const image of section.querySelectorAll('img'))URL.revokeObjectURL(image.src);
  section.replaceChildren();
}
function resetSearch(){
  form.reset();hits=[];el('next').hidden=true;
  current.querySelector('.match')?.classList.remove('match');
}
function hideComparison(){
  clear(other);other.hidden=true;main.classList.remove('pair');
  el('compare').setAttribute('aria-pressed','false');
}
function controls(actions){
  allowed=actions;
  for(const id of tools)el(id).hidden=!actions.includes(id);
  if(!actions.includes('compare'))hideComparison();
  if(!actions.includes('search')){
    resetSearch();form.hidden=true;el('search').setAttribute('aria-expanded','false');
  }
}
function closePreview(){
  stop.abort();clearInterval(timer);token=undefined;
  controls([]);clear(current);document.body.classList.remove('printing');
  el('title').textContent='ตัวอย่างเอกสาร';
  notice.textContent='เปิดตัวอย่างไม่ได้หรือสิทธิ์สิ้นสุดแล้ว กรุณาขอลิงก์ใหม่จากเว็บไซต์ต้นทาง';
}
async function call(action,body={}){
  const res=await fetch('/api/preview/embed/'+action,{method:'POST',body:JSON.stringify(body),
    headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
    redirect:'error',credentials:'omit',cache:'no-store',signal:AbortSignal.any([stop.signal,AbortSignal.timeout(action==='search'?65000:20000)])});
  if(res.status===401||res.status===403&&action==='view')closePreview();
  if(!res.ok)throw Error();
  return res;
}
async function refresh(){
  if(!token||document.hidden)return;
  try{
    const {actions}=await (await call('view')).json();
    if(token){
      const keep=allowed.filter(a=>actions.includes(a));
      if(keep.length!==allowed.length)notice.textContent='สิทธิ์ของคุณเปลี่ยนแล้ว';
      controls(keep);
    }
  }catch{closePreview();}
}
async function showPages(action,section){
  let count=1;
  for(let page=1;page<=count;page++){
    const res=await call(action,{page});
    count=Number(res.headers.get('X-Page-Count'));
    const blob=await res.blob();
    if(!token||!allowed.includes(action))throw Error();
    const figure=document.createElement('figure'),label=document.createElement('figcaption');
    label.textContent='รุ่น '+res.headers.get('X-Version')+' · หน้า '+page+' / '+count;
    const img=new Image();img.alt=label.textContent;img.src=URL.createObjectURL(blob);
    figure.append(label,img);section.append(figure);
    await img.decode();
  }
}
function run(id,fn){
  return async event=>{
    event.preventDefault();
    if(!token||!allowed.includes(id))return;
    const button=el(id);
    button.disabled=true;notice.textContent='';
    try{await fn();}
    catch{
      if(id==='compare')hideComparison();
      if(token){notice.textContent='ทำรายการไม่ได้ กรุณาตรวจสิทธิ์หรือลองอีกครั้ง';await refresh();}
    }finally{button.disabled=false;}
  };
}
el('compare').onclick=run('compare',async()=>{
  if(!other.hidden)return hideComparison();
  main.classList.add('pair');other.hidden=false;
  el('compare').setAttribute('aria-pressed','true');
  await showPages('compare',other);
});
el('search').onclick=run('search',()=>{
  form.hidden=!form.hidden;el('search').setAttribute('aria-expanded',String(!form.hidden));
  if(form.hidden)resetSearch();else form.querySelector('input').focus();
});
function showHit(){
  current.querySelector('.match')?.classList.remove('match');
  if(!hits.length){notice.textContent='ไม่พบคำนี้ในภาพเอกสาร';return;}
  const figure=current.children[hits[position]-1];
  figure.classList.add('match');figure.scrollIntoView();
  notice.textContent='พบใน '+hits.length+' หน้า · หน้า '+hits[position];
  position=(position+1)%hits.length;
}
el('next').onclick=showHit;
form.onsubmit=run('search',async()=>{
  const submit=form.querySelector('button');
  submit.disabled=true;
  try{
    notice.textContent='กำลังค้นหาในภาพเอกสาร…';
    const result=await (await call('search',{query:form.querySelector('input').value})).json();
    if(!allowed.includes('search'))return;
    hits=result.pages;position=0;el('next').hidden=hits.length<2;showHit();
  }finally{submit.disabled=false;}
});
el('print').onclick=run('print',async()=>{
  await call('print');
  if(!allowed.includes('print'))return;
  document.body.classList.add('printing');
  try{window.print();}finally{document.body.classList.remove('printing');}
});
el('download').onclick=run('download',async()=>{
  const file=await (await call('download')).blob();
  if(!allowed.includes('download'))return;
  const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download='preview.pdf';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
});
async function open(){
  const id=location.pathname.split('/').pop(),ticket=new URLSearchParams(location.hash.slice(1)).get('ticket');
  history.replaceState(null,'',location.pathname);
  if(window.parent===window)throw Error();
  const session=await (await call('redeem',{id,ticket})).json();
  token=session.token;allowed=session.actions;
  timer=setInterval(refresh,5000);
  window.addEventListener('focus',refresh);
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('pagehide',closePreview);
  await showPages('view',current);
  if(!token)return;
  el('title').textContent='ตัวอย่างเอกสาร · รุ่น '+session.version;
  controls(allowed);notice.textContent='';
}
open().catch(closePreview);
