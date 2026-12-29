const form=document.querySelector('form'),fields=document.getElementById('fields');
const notice=document.getElementById('status'),badge=document.getElementById('revision');
const save=form.querySelector('button');
const abort=new AbortController();
let token,timer,revision,controls=[],pending=false;
function closeForm(){
  abort.abort();clearInterval(timer);token=undefined;controls=[];
  fields.replaceChildren();badge.textContent='';save.hidden=save.disabled=true;
  notice.textContent='สิทธิ์เปลี่ยนหรือแบบกรอกหมดอายุ กรุณาเปิดใหม่จากเว็บไซต์ต้นทาง';
}
async function call(action,body={}){
  const res=await fetch('/api/filler/embed/'+action,{
    method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
    credentials:'omit',cache:'no-store',redirect:'error',body:JSON.stringify(body),
    signal:AbortSignal.any([abort.signal,AbortSignal.timeout(15000)])
  });
  if(res.status===401||res.status===403)closeForm();
  if(!res.ok)throw res.status;
  return res.json();
}
function changes(){
  return controls.filter(c=>c.input.value!==c.initial).map(({input,field})=>({
    id:field.id,value:field.type==='boolean'?input.value==='true':field.type==='number'?input.valueAsNumber:input.value
  }));
}
function update(){
  const dirty=changes().length>0;
  save.disabled=pending||!dirty;
  notice.textContent=pending?'กำลังบันทึก…':dirty?'มีข้อมูลที่ยังไม่ได้บันทึก':save.hidden?'ดูข้อมูลได้อย่างเดียว':'แก้ไขได้เฉพาะช่องที่เปิดให้กรอก';
}
function node(tag,text){
  const el=document.createElement(tag);
  if(text!==undefined)el.textContent=text;
  return el;
}
function draw(data){
  revision=data.revision;
  badge.textContent=revision?'บันทึกแล้ว · ฉบับ '+revision:'ยังไม่มีการบันทึก';
  fields.replaceChildren();controls=[];
  const groups=new Map();
  for(const field of data.fields){
    if(!groups.has(field.group)){
      const group=node('section');group.append(node('h2',field.group));fields.append(group);groups.set(field.group,group);
    }
    const label=node('label'),head=node('span');head.className='head';head.append(node('b',field.label));
    label.append(head);groups.get(field.group).append(label);
    if(!field.editable){
      head.append(node('small','ดูอย่างเดียว'));
      label.append(node('output',field.value===null?'—':typeof field.value==='boolean'?(field.value?'ใช่':'ไม่ใช่'):String(field.value)));
      continue;
    }
    const input=node(field.type==='boolean'?'select':'input');
    if(field.type==='boolean'){
      input.add(new Option('เลือกคำตอบ',''));input.add(new Option('ใช่','true'));input.add(new Option('ไม่ใช่','false'));
      input.required=true;
    }else if(field.type==='number'){input.type='number';input.step='any';input.required=true;}
    else input.maxLength=16000;
    input.value=field.value??'';
    label.append(input);controls.push({input,field,initial:input.value});
  }
  save.hidden=!controls.length;
  update();
}
form.oninput=update;
form.onsubmit=async event=>{
  event.preventDefault();
  if(pending||!token||!changes().length)return;
  pending=true;update();
  const patch={revision,changes:changes()};
  for(const c of controls)c.input.disabled=true;
  try{
    const data=await call('save',patch);
    if(!token)return;
    pending=false;draw(data);notice.textContent='บันทึกข้อมูลแล้ว';
  }catch(code){
    if(!token)return;
    pending=false;
    for(const c of controls)c.input.disabled=false;
    update();
    notice.textContent=code===409?'มีฉบับใหม่กว่า กรุณาเปิดใหม่ก่อนบันทึก':code===422?'ตรวจสอบข้อมูลที่กรอกแล้วลองอีกครั้ง':'บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง';
  }
};
async function refresh(){
  if(!token||document.hidden)return;
  try{await call('access');}catch{closeForm();}
}
async function open(){
  const id=location.pathname.split('/').pop(),ticket=new URLSearchParams(location.hash.slice(1)).get('ticket');
  history.replaceState(null,'',location.pathname);
  if(window.parent===window)throw Error();
  const result=await call('redeem',{id,ticket});
  token=result.token;
  draw(result);
  timer=setInterval(refresh,5000);
  window.addEventListener('focus',refresh);
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('pagehide',closeForm);
}
open().catch(closeForm);
