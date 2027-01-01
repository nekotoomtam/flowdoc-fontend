const get=id=>document.getElementById(id),notice=get('status'),urls=new Set();
let token,timer,busy=false,closed=false;
function node(tag,text){
  const el=document.createElement(tag);
  if(text)el.textContent=text;
  return el;
}
function clearPrint(){
  get('print').replaceChildren();
  for(const url of urls)URL.revokeObjectURL(url);
  urls.clear();
}
function closeSession(){
  closed=true;token=undefined;clearInterval(timer);clearPrint();
  get('formats').replaceChildren();get('version').textContent='';
  notice.textContent='สิทธิ์เปลี่ยนหรือหมดเวลา กรุณาเปิดใหม่จากเว็บไซต์ต้นทาง';
}
async function call(op,body={}){
  const res=await fetch('/api/export/embed/'+op,{method:'POST',credentials:'omit',redirect:'error',cache:'no-store',
    headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
    body:JSON.stringify(body),signal:AbortSignal.timeout(120000)});
  if([401,403].includes(res.status))closeSession();
  if(res.status===422)throw (await res.json()).code;
  if(!res.ok||closed)throw res.status;
  return op==='download'?res.blob():res.json();
}
async function run(format,action){
  if(busy||closed)return;
  busy=true;
  for(const button of document.querySelectorAll('button'))button.disabled=true;
  notice.textContent='กำลังสร้างเอกสาร…';
  try{
    const {id}=await call('create',{format});
    if(closed)return;
    if(!action){notice.textContent='สร้างสำเร็จ สิทธิ์นี้ไม่รวมการรับไฟล์';return;}
    const result=await call(action,{id,format});
    if(closed)return;
    if(action==='download'){
      const a=node('a');
      const url=URL.createObjectURL(result);
      a.href=url;a.download='document.'+format;a.click();
      setTimeout(()=>URL.revokeObjectURL(url),3000);
      notice.textContent='เริ่มดาวน์โหลดแล้ว';
    }else{
      clearPrint();
      for(const page of result.pages){
        const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(page.jpeg),c=>c.charCodeAt(0))],{type:'image/jpeg'}));
        urls.add(url);
        const img=node('img');img.src=url;get('print').append(img);
      }
      await Promise.all([...get('print').children].map(img=>img.decode()));
      await call('access');
      if(!closed){notice.textContent='เปิดหน้าต่างพิมพ์แล้ว';window.print();}
    }
  }catch(code){
    const messages={
      WORD_HEADER_UNSUPPORTED:'Word ยังไม่รองรับรูปแบบหัวกระดาษนี้ กรุณาให้เจ้าของโครงตรวจหัวกระดาษ',
      WORD_FOOTER_UNSUPPORTED:'Word ยังไม่รองรับรูปแบบท้ายกระดาษนี้ กรุณาให้เจ้าของโครงตรวจท้ายกระดาษ',
      WORD_LAYOUT_UNSUPPORTED:'Word ยังไม่รองรับโครงนี้ กรุณาติดต่อเจ้าของโครง'
    };
    if(!closed)notice.textContent=messages[code]??(code===429?'ระบบกำลังสร้างไฟล์อื่น กรุณาลองอีกครั้ง':code===413?'ไฟล์เกินขนาดที่รองรับ':code===410?'ไฟล์หมดอายุ กรุณาสร้างใหม่':'สร้างไฟล์ไม่สำเร็จ กรุณาลองอีกครั้ง');
  }finally{
    busy=false;
    for(const button of document.querySelectorAll('button'))button.disabled=false;
  }
}
async function refresh(){
  if(!token||document.hidden)return;
  try{await call('access');}catch{closeSession();}
}
async function start(){
  const id=location.pathname.split('/').pop(),ticket=new URLSearchParams(location.hash.slice(1)).get('ticket');
  history.replaceState(null,'',location.pathname);
  if(window.parent===window)throw Error();
  const data=await call('redeem',{id,ticket});
  token=data.token;get('version').textContent='รุ่น '+data.version;
  for(const {format,download,print} of data.formats){
    const card=node('article'),desc=node('div'),buttons=node('section'),pdf=format==='pdf';
    const badge=node('b',pdf?'PDF':'DOCX');badge.className=format;
    desc.append(node('h2',pdf?'PDF':'Microsoft Word'),node('small',pdf?'คงหน้าตาเอกสาร':'แก้ไขต่อใน Word ได้'));
    function add(text,action){
      const button=node('button',text);button.id=(action||'create')+'-'+format;
      button.onclick=()=>run(format,action);
      if(!buttons.children.length)button.className='primary';
      buttons.append(button);
    }
    if(download)add('ดาวน์โหลด '+(pdf?'PDF':'Word'),'download');
    if(print)add('พิมพ์','print');
    if(!download&&!print)add('สร้างไฟล์');
    card.append(badge,desc,buttons);get('formats').append(card);
  }
  notice.textContent='';
  timer=setInterval(refresh,5000);
  window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);
  window.addEventListener('pagehide',closeSession);window.addEventListener('afterprint',clearPrint);
}
start().catch(closeSession);