const form=document.querySelector('form'),fields=document.getElementById('fields');
const notice=document.getElementById('status'),badge=document.getElementById('revision');
const save=form.querySelector('button');
const abort=new AbortController();
let lines=[],delay,sequence=0;
const sums=new Map();
let token,timer,revision,controls=[],pending=false;
function closeForm(){
  abort.abort();clearInterval(timer);token=undefined;controls=[];
  clearTimeout(delay);sequence++;sums.clear();lines=[];fields.replaceChildren();badge.textContent='';save.hidden=save.disabled=true;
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
function collect(items,all=false){
  return items.filter(c=>all||c.input.value!==c.initial).map(({input,field})=>({
    id:field.id,value:field.type==='boolean'?input.value==='true':field.type==='number'?input.valueAsNumber:input.value
  }));
}
function patch(){
  const rows=[];
  for(const entry of lines){
    const {table,row,removed,inputs}=entry;
    if(removed){if(row)rows.push({op:'delete',table,row});continue;}
    const cells=collect(inputs,!row);
    if(cells.length)rows.push(row?{op:'update',table,row,cells}:{op:'add',table,cells});
  }
  return {revision,changes:collect(controls),rows};
}
function update(){
  const body=patch(),dirty=body.changes.length+body.rows.length>0;
  save.disabled=pending||!dirty;
  notice.textContent=pending?'กำลังบันทึก…':dirty?'มีข้อมูลที่ยังไม่ได้บันทึก':save.hidden?'ดูข้อมูลได้อย่างเดียว':'แก้ไขได้เฉพาะช่องที่เปิดให้กรอก';
  clearTimeout(delay);
  const seq=++sequence;
  if(!sums.size||pending)return;
  for(const {output,initial} of sums.values())output.textContent=dirty?'—':initial;
  if(!dirty||!form.checkValidity())return;
  delay=setTimeout(async()=>{
    try{
      const result=await call('calculate',body);
      if(seq!==sequence||!token)return;
      for(const field of result.fields)if(sums.has(field.id))sums.get(field.id).output.textContent=field.value??'—';
    }catch{if(token&&seq===sequence)notice.textContent='ยังคำนวณไม่ได้ กรุณาตรวจรายการก่อนบันทึก';}
  },300);
}
function drawTables(tables){
  for(const table of tables){
    const group=node('section'),list=node('div');
    group.append(node('h2',table.label),list);fields.append(group);
    function append(row){
      const line=node('div');line.className='line';list.append(line);
      const entry={table:table.id,row:row?.id,inputs:[]};lines.push(entry);
      table.columns.forEach((col,i)=>{
        const label=node('label');line.append(label);
        label.append(node('b',col.label));
        const value=row?.values[i];
        if(!col.editable){
          label.append(node('small',' · ดูอย่างเดียว'),node('output',value??'—'));
          return;
        }
        const input=makeInput({...col,value});label.append(input);
        entry.inputs.push({input,field:col,initial:input.value});
      });
      if(!row||row.canDelete){
        const remove=node('button','ลบแถว');remove.type='button';remove.className='remove';
        remove.onclick=()=>{entry.removed=true;line.remove();update();};
        line.append(remove);
      }else{
        const locked=node('span','ลบไม่ได้');locked.className='locked';line.append(locked);
      }
      if(!row){entry.inputs[0]?.input.focus();update();}
    }
    for(const row of table.rows)append(row);
    if(table.canAdd){
      const add=node('button','+ เพิ่มแถว');add.type='button';add.className='add';
      add.onclick=()=>append();group.append(add);
    }
  }
}
function node(tag,text){
  const el=document.createElement(tag);
  if(text!==undefined)el.textContent=text;
  return el;
}
function makeInput(field){
    const input=node(field.type==='boolean'?'select':'input');
    if(field.type==='boolean'){
      input.add(new Option('เลือกคำตอบ',''));input.add(new Option('ใช่','true'));input.add(new Option('ไม่ใช่','false'));
      input.required=true;
    }else if(field.type==='number'){input.type='number';input.step='any';input.required=true;}
    else input.maxLength=16000;
    input.value=field.value??'';
    return input;
}
function draw(data){
  revision=data.revision;
  badge.textContent=revision?'บันทึกแล้ว · ฉบับ '+revision:'ยังไม่มีการบันทึก';
  clearTimeout(delay);sequence++;sums.clear();lines=[];fields.replaceChildren();controls=[];
  const groups=new Map();
  for(const field of data.fields){
    if(!groups.has(field.group)){
      const group=node('section');group.append(node('h2',field.group));fields.append(group);groups.set(field.group,group);
    }
    const label=node('label'),head=node('span');head.className='head';head.append(node('b',field.label));
    label.append(head);groups.get(field.group).append(label);
    if(field.formula){
      head.append(node('small','คำนวณอัตโนมัติ'));
      const output=node('output',field.value??'—');output.className='sum';label.append(output);
      sums.set(field.id,{output,initial:output.textContent});
      continue;
    }
    if(!field.editable){
      head.append(node('small','ดูอย่างเดียว'));
      label.append(node('output',field.value===null?'—':typeof field.value==='boolean'?(field.value?'ใช่':'ไม่ใช่'):String(field.value)));
      continue;
    }
    const input=makeInput(field);
    label.append(input);controls.push({input,field,initial:input.value});
  }
  drawTables(data.tables??[]);
  save.hidden=!controls.length&&!lines.some(r=>r.inputs.length)&&!fields.querySelector('button');
  update();
}
form.oninput=update;
form.onsubmit=async event=>{
  event.preventDefault();
  if(pending||!token||save.disabled)return;
  pending=true;update();
  const body=patch();
  for(const c of fields.querySelectorAll('button,input,select'))c.disabled=true;
  try{
    const data=await call('save',body);
    if(!token)return;
    pending=false;draw(data);notice.textContent='บันทึกข้อมูลแล้ว';
  }catch(code){
    if(!token)return;
    pending=false;
    for(const c of fields.querySelectorAll('button,input,select'))c.disabled=false;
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
