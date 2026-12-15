import {paperTableMetrics,type Change,type Definition,type Ref} from './editor-structure';
import './editor-table-controls.css';

type Action=Extract<Change,{kind:'paper-table'}>;
type Metrics=NonNullable<ReturnType<typeof paperTableMetrics>>;
type Commit=(change:Action)=>void;
const percentOf=(m:Metrics)=>100*m.total/m.available;
const compact=(n:number)=>Number(n.toFixed(1));
const dimensions=(width:number,available:number)=>compact(100*width/available)+'% · '+compact(width*25.4/72)+' มม.';

function command(label:string,run:()=>void){
  const el=document.createElement('button');
  el.type='button';el.textContent=label;
  el.onclick=run;
  return el;
}

export function widthMenu(at:Ref,m:Metrics,commit:Commit){
  const panel=document.createElement('div');
  panel.className='paper-table-widths';
  const label=document.createElement('strong');
  label.textContent='กว้าง '+dimensions(m.total,m.available);
  const presets=document.createElement('div');
  const minimum=Math.ceil((m.minTotal/m.available*100-1e-7)*10)/10;
  const hint=document.createElement('small');
  hint.textContent='ยึดขอบซ้าย · ต่ำสุด '+minimum+'%';
  hint.setAttribute('role','status');
  const resize=(percent:number)=>{
    if(percent<m.minTotal/m.available*100-1e-7){
      hint.textContent='เนื้อหาต้องการความกว้างอย่างน้อย '+minimum+'%';
      hint.dataset.invalid='';
      field.focus();field.select();
      return;
    }
    commit({kind:'paper-table',at,action:'resize',percent});
  };
  for(const percent of [25,50,75,100]){
    const choice=command(percent+'%',()=>resize(percent));
    choice.setAttribute('aria-pressed',String(Math.abs(percentOf(m)-percent)<.01));
    if(percent===100)choice.title='เต็มพื้นที่เนื้อหา';
    presets.append(choice);
  }
  const form=document.createElement('form'),field=document.createElement('input');
  field.type='number';field.step='any';field.min='0.01';field.max='100';field.required=true;
  field.value=String(compact(percentOf(m)));field.setAttribute('aria-label','ความกว้างตารางเป็นเปอร์เซ็นต์');
  const apply=document.createElement('button');
  apply.type='submit';apply.textContent='ใช้ขนาด';
  form.onsubmit=e=>{e.preventDefault();resize(field.valueAsNumber);};
  form.append(field,'%',apply);
  field.oninput=()=>{
    delete hint.dataset.invalid;
    hint.textContent='ยึดขอบซ้าย · ต่ำสุด '+minimum+'%';
  };
  panel.append(label,presets,form,hint,
    command('กระจายคอลัมน์เท่ากัน',()=>commit({kind:'paper-table',at,action:'equal'})),
    command('ปรับให้พอดีเนื้อหา',()=>commit({kind:'paper-table',at,action:'fit'})));
  return panel;
}

// Sibling of the table so the handles never become cell content or participate
// in page layout. Read metrics on demand, including any edits since first paint.
export function tableEdgesOnPaper(table:HTMLTableElement,at:Ref,initialPercent:number,definition:()=>Definition|undefined,commit:Commit){
  const layer=document.createElement('div');
  layer.className='paper-table-edges';layer.style.width=table.style.width;
  const add=(action:'append-column'|'append-row',label:string)=>{
    const button=command('+',()=>commit({kind:'paper-table',at,action}));
    button.className=action;button.title=label;button.setAttribute('aria-label',label);
    button.onpointerdown=e=>e.preventDefault();
    layer.append(button);
  };
  add('append-row','เพิ่มแถวที่ขอบล่าง');
  add('append-column','เพิ่มคอลัมน์ที่ขอบขวา');
  const edge=document.createElement('button'),tip=document.createElement('output');
  edge.type='button';edge.className='paper-table-resize';
  edge.title='ลากขอบขวาเพื่อปรับความกว้างตาราง';
  edge.setAttribute('aria-label',edge.title);
  edge.setAttribute('role','separator');edge.setAttribute('aria-orientation','vertical');
  edge.setAttribute('aria-valuemax','100');
  edge.setAttribute('aria-valuenow',String(compact(Math.min(initialPercent,100))));
  const initial=table.style.width;
  const metrics=()=>{
    const def=definition(),m=def&&paperTableMetrics(def,at);
    if(!m||m.minTotal>m.available+1e-7)return;
    edge.setAttribute('aria-valuemin',String(compact(m.minTotal/m.available*100)));
    edge.setAttribute('aria-valuenow',String(compact(percentOf(m))));
    return m;
  };
  let drag:{id:number;x:number;px:number;m:Metrics;width:number}|undefined;
  const reset=()=>{
    if(!drag)return;
    edge.setAttribute('aria-valuenow',String(compact(percentOf(drag.m))));
    drag=undefined;layer.removeAttribute('data-sizing');tip.hidden=true;
    table.style.width=layer.style.width=initial;
  };
  const apply=(m:Metrics,width:number)=>{
    if(Math.abs(m.total-width)>1e-7)commit({kind:'paper-table',at,action:'resize',percent:100*width/m.available});
  };
  const paint=(delta:number)=>{
    if(!drag)return;
    const {m,px}=drag;
    const target=Math.min(m.available,m.total)+delta*m.available/px;
    const width=drag.width=target>=m.available*(1-7/px)?m.available:Math.max(m.minTotal,target);
    const percent=100*width/m.available;
    table.style.width=layer.style.width=percent+'%';
    layer.toggleAttribute('data-space-right',px*(1-percent/100)>190);
    layer.dataset.sizing=width===m.available?'full':width===m.minTotal?'min':'free';
    tip.textContent=dimensions(width,m.available)+(width===m.available?' · เต็มพื้นที่':width===m.minTotal?' · ต่ำสุด':'');
    edge.setAttribute('aria-valuenow',String(compact(percent)));tip.hidden=false;
  };
  edge.onfocus=()=>{metrics();};
  edge.onpointerdown=e=>{
    if(drag||e.button!==0)return;
    e.preventDefault();e.stopPropagation();
    const m=metrics(),px=table.parentElement!.getBoundingClientRect().width;
    if(!m||!px)return;
    edge.focus({preventScroll:true});edge.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,px,m,width:m.total};
    layer.dataset.sizing='free';
  };
  edge.onpointermove=e=>{if(drag?.id===e.pointerId)paint(e.clientX-drag.x);};
  edge.onpointerup=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const {m,width,x}=drag;
    reset();
    if(Math.abs(e.clientX-x)>1)apply(m,width);
  };
  edge.onlostpointercapture=edge.onpointercancel=reset;
  edge.onkeydown=e=>{
    if(e.key==='Escape'&&drag){e.stopPropagation();e.preventDefault();reset();return;}
    if(drag||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    e.stopPropagation();e.preventDefault();
    const m=metrics();
    if(!m)return;
    const next=e.key==='End'?m.available:e.key==='Home'?m.minTotal:m.total+(e.key==='ArrowLeft'?-1:1)*m.available/100;
    apply(m,Math.min(m.available,Math.max(m.minTotal,next)));
    document.querySelector<HTMLElement>('.node-selected-frame .paper-table-resize')?.focus({preventScroll:true});
  };
  tip.hidden=true;layer.append(edge,tip);
  return layer;
}
