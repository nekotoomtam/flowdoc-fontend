import {edgeLimit,paperTableMetrics,type Change,type Definition,type Ref} from './editor-structure';
import './editor-table-controls.css';
import {registerTableInsert} from './editor-table-insert';
import {addDividerTargets} from './editor-table-dividers';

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

export function widthMenu(at:Ref,m:Metrics,enabled:boolean,commit:Commit){
  const panel=document.createElement('div');
  panel.className='paper-table-widths';
  const label=document.createElement('strong');
  label.textContent='กว้าง '+dimensions(m.total,m.available);
  const presets=document.createElement('div');
  const minimum=Math.ceil((m.minTotal/m.available*100-1e-7)*10)/10;
  const hint=document.createElement('small');
  const align=document.createElement('div');
  align.className='paper-table-align';
  align.setAttribute('role','group');align.setAttribute('aria-label','จัดแนวตาราง');
  for(const [side,caption,ratio] of [['left','ชิดซ้าย',0],['center','กึ่งกลาง',.5],['right','ชิดขวา',1]] as const){
    const choice=command(caption,()=>commit({kind:'paper-table',at,action:'align',align:side}));
    choice.setAttribute('aria-pressed',String(m.ratio===ratio));
    choice.setAttribute('aria-label','จัดตาราง'+caption);
    align.append(choice);
  }
  const placement=m.ratio===0?'ชิดซ้าย':m.ratio===1?'ชิดขวา':m.ratio===.5?'กึ่งกลาง':'เยื้อง '+compact(m.left*25.4/72)+' มม.';
  const note=placement+' · ต่ำสุด '+minimum+'%';
  hint.textContent=note;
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
    hint.textContent=note;
  };
  panel.append(label,presets,form,hint);
  if(enabled&&m.movable){
    const heading=document.createElement('strong');
    heading.textContent='จัดแนวตาราง';
    panel.append(heading,align);
  }
  panel.append(
    command('กระจายคอลัมน์เท่ากัน',()=>commit({kind:'paper-table',at,action:'equal'})),
    command('ปรับให้พอดีเนื้อหา',()=>commit({kind:'paper-table',at,action:'fit'})));
  return panel;
}

// Sibling of the table so the handles never become cell content or participate
// in page layout. Read metrics on demand, including any edits since first paint.
export function tableEdgesOnPaper(table:HTMLTableElement,at:Ref,widths:number[],initialPercent:number,movable:boolean,
  definition:()=>Definition|undefined,commit:(change:Action|Extract<Change,{kind:'table-divider'}>)=>void,headers=0){
  const layer=document.createElement('div');
  layer.className='paper-table-edges';layer.style.width=table.style.width;
  const add=(action:'append-column'|'append-row',label:string)=>{
    const button=command('+',()=>commit({kind:'paper-table',at,action}));
    button.className=action;button.title=label;button.setAttribute('aria-label',label);
    button.onpointerdown=e=>e.preventDefault();
    layer.append(button);
  };
  registerTableInsert(table,{layer,headers,columns:widths.length,insert(axis,index){
    if(definition())commit({kind:'paper-table',at,action:axis==='row'?'append-row':'append-column',index});
  }});
  addDividerTargets(layer,at,widths,definition,commit,table.hasAttribute('data-windowed'));
  add('append-row','เพิ่มแถวที่ขอบล่าง');
  add('append-column','เพิ่มคอลัมน์ที่ขอบขวา');
  const tip=document.createElement('output'),wrapper=table.parentElement!;
  const sizeLabel=document.createTextNode('');
  tip.append(sizeLabel);
  const initial=table.style.width,start=wrapper.style.getPropertyValue('--table-start');
  let drag:{id:number;x:number;px:number;m:Metrics;width:number;edge:HTMLButtonElement}|undefined;
  function mount(side:'left'|'right'){
    const left=side==='left',edge=document.createElement('button');
    edge.type='button';edge.className=left?'paper-table-left':'paper-table-resize';
    edge.dataset.resizeEdge=side;
    edge.title='ลากขอบ'+(left?'ซ้าย':'ขวา')+'เพื่อปรับความกว้างตาราง';
    edge.setAttribute('aria-label',edge.title);
    edge.setAttribute('role','separator');edge.setAttribute('aria-orientation','vertical');
    edge.setAttribute('aria-valuenow',String(compact(Math.min(initialPercent,100))));
    const metrics=()=>{
      const def=definition(),m=def&&paperTableMetrics(def,at);
      if(!m||m.minTotal>edgeLimit(m,side)+1e-7)return;
      edge.setAttribute('aria-valuemin',String(compact(m.minTotal/m.available*100)));
      edge.setAttribute('aria-valuemax',String(compact(edgeLimit(m,side)/m.available*100)));
      edge.setAttribute('aria-valuenow',String(compact(percentOf(m))));
      return m;
    };
    const reset=()=>{
      if(!drag||drag.edge!==edge)return;
      edge.setAttribute('aria-valuenow',String(compact(percentOf(drag.m))));
      drag=undefined;layer.removeAttribute('data-sizing');tip.hidden=true;
      delete layer.dataset.activeEdge;
      wrapper.style.setProperty('--table-start',start);
      table.style.width=layer.style.width=initial;
    };
    const apply=(m:Metrics,width:number)=>{
      if(Math.abs(m.total-width)>1e-7)commit({kind:'paper-table',at,action:'resize',edge:side,percent:100*width/m.available});
    };
    const paint=(delta:number)=>{
      if(!drag)return;
      const {m,px}=drag,limit=edgeLimit(m,side);
      const target=Math.min(m.available,m.total)+(left?-delta:delta)*m.available/px;
      const width=drag.width=target>=limit-7*m.available/px?limit:Math.max(m.minTotal,target);
      const offset=left?limit-width:m.left;
      table.style.width=layer.style.width=100*width/m.available+'%';
      wrapper.style.setProperty('--table-start',100*offset/m.available+'%');
      layer.toggleAttribute('data-space-right',px*(m.available-width-offset)/m.available>190);
      layer.toggleAttribute('data-space-left',px*offset/m.available>190);
      layer.dataset.sizing=width===limit?'full':width===m.minTotal?'min':'free';
      sizeLabel.data=dimensions(width,m.available)+(width===limit?' · สุดขอบ':width===m.minTotal?' · ต่ำสุด':'');
      edge.setAttribute('aria-valuenow',String(compact(100*width/m.available)));if(tip.hidden)tip.hidden=false;
    };
    edge.onfocus=()=>{if(edge.matches(':focus-visible'))metrics();};
    edge.onpointerdown=e=>{
      if(drag||e.button!==0||!e.isPrimary||layer.hasAttribute('data-dividing'))return;
      e.preventDefault();e.stopPropagation();
      edge.focus({preventScroll:true});
      const m=metrics(),rect=wrapper.getBoundingClientRect(),px=rect.width;
      if(!m||!px)return;
      tip.style.top=Math.max(0,e.clientY-rect.top-40)+'px';
      edge.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,x:e.clientX,px,m,width:m.total,edge};
      layer.dataset.sizing='free';layer.dataset.activeEdge=side;
    };
    edge.onpointermove=e=>{
      if(drag?.id!==e.pointerId||drag.edge!==edge)return;
      e.stopPropagation();paint(e.clientX-drag.x);
    };
    edge.onpointerup=e=>{
      if(!drag||drag.edge!==edge||drag.id!==e.pointerId)return;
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
      const limit=edgeLimit(m,side);
      const expand=(e.key==='ArrowLeft')===left;
      const next=e.key==='End'?limit:e.key==='Home'?m.minTotal:m.total+(expand?1:-1)*m.available/100;
      apply(m,Math.min(limit,Math.max(m.minTotal,next)));
      document.querySelector<HTMLElement>('.node-selected-frame [data-resize-edge="'+side+'"]')?.focus({preventScroll:true});
    };
    layer.append(edge);
  }
  tip.hidden=true;layer.append(tip);
  if(movable)mount('left');
  mount('right');
  return layer;
}
