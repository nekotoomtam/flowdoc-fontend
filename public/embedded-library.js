const get=id=>document.getElementById(id),form=document.querySelector('form'),input=form.querySelector('input');
const info=get('info'),statusLine=get('status'),items=get('items');
let token,timer,busy=false,closed=false,search;
function closePicker(){
  search?.abort();closed=true;token=undefined;clearInterval(timer);
  document.querySelector('main').replaceChildren(node('p','สิทธิ์เปลี่ยนหรือหมดเวลา กรุณาเปิดคลังใหม่จากเว็บไซต์ต้นทาง'));
}
function node(tag,text){
  const el=document.createElement(tag);el.textContent=text;return el;
}
async function request(action,body={},signal){
  const response=await fetch('/api/library/embed/'+action,{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',
    headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
    body:JSON.stringify(body),signal:signal?AbortSignal.any([signal,AbortSignal.timeout(12000)]):AbortSignal.timeout(12000)});
  if(!response.ok||closed)throw Error();
  return response.json();
}
async function run(operation){
  if(busy||closed)return;
  busy=true;
  try{await operation();}catch{closePicker();}finally{busy=false;}
}
function show(data){
  info.hidden=true;info.replaceChildren();items.replaceChildren();
  get('count').textContent=data.total+' รายการ';
  statusLine.textContent=data.total?'':'ไม่พบโครงเอกสารที่ตรงกับคำค้น';
  for(const row of data.items){
    const card=document.createElement('article'),heading=document.createElement('div'),buttons=document.createElement('div');
    heading.append(node('h2',row.name),node('small','รุ่น '+row.version));
    buttons.className='actions';
    for(const [action,label] of [['detail','รายละเอียด'],['schema','ดู Schema'],['select','เลือกโครง']]){
      if(!row.actions.includes(action))continue;
      const button=node('button',label);
      if(action==='select')button.className='primary';
      button.onclick=()=>run(async()=>{
        const data=await request(action,{id:row.id});
        if(closed||!card.isConnected)return;
        if(action==='select'){
          const {parentOrigin,templateId,sourceVersion}=data;
          window.parent.postMessage({type:'flowdoc.template.selected',templateId,sourceVersion},parentOrigin);
          statusLine.textContent='ส่งโครงที่เลือกกลับไปยังเว็บไซต์แล้ว';return;
        }
        info.hidden=false;info.replaceChildren(node('h2',row.name+' · รุ่น '+row.version));
        if(action==='detail')info.append(node('p','รหัสโครง '+data.templateId));
        else{
          info.append(node('p','ช่องกรอกระดับเอกสารและส่วนเอกสาร'));
          for(const f of data.fields)info.append(node('p',f.scope+' · '+f.name+' · '+f.type+(f.required?' · จำเป็น':'')));
          if(!data.fields.length)info.append(node('p','ไม่มีช่องกรอก'));
        }
        card.after(info);info.focus();
      });
      buttons.append(button);
    }
    card.append(heading,buttons);items.append(card);
  }
}
async function findTemplates(query){
  if(closed||!token)return;
  search?.abort();
  const active=new AbortController();
  search=active;
  items.replaceChildren();info.hidden=true;
  get('count').textContent='';
  statusLine.textContent='กำลังค้นหา…';
  try{
    const result=await request(query?'search':'list',query?{query}:{},active.signal);
    if(!closed&&search===active)show(result);
  }catch{
    if(!closed&&search===active)closePicker();
  }finally{
    if(search===active)search=undefined;
  }
}
form.onsubmit=e=>{
  e.preventDefault();
  void findTemplates(input.value.trim());
};
form.onreset=()=>{void findTemplates('');};
async function refresh(){
  if(!token||document.hidden)return;
  try{await request('access');}catch{closePicker();}
}
run(async()=>{
  const id=location.pathname.split('/').pop(),ticket=new URLSearchParams(location.hash.slice(1)).get('ticket');
  history.replaceState(null,'',location.pathname);
  if(window.parent===window)throw Error();
  const data=await request('redeem',{id,ticket});
  token=data.token;
  form.hidden=!data.items.some(r=>r.actions.includes('search'));
  show(data);timer=setInterval(refresh,5000);
  window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);
  window.addEventListener('pagehide',closePicker);
});