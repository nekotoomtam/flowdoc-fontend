import type {DividerLimits} from './editor-structure';
import './editor-column-feedback.css';

type EdgeOptions={
  colSpan?:number;
  rightOnly?:boolean;
  selectGroup?:()=>void;
  deferLimits?:boolean;
  limits?:(left:number)=>DividerLimits|undefined;
  pairPoints?:(left:number)=>number;
};
const formatPt=(value:number)=>Number(value.toFixed(2))+' pt';

/** Resize a shared boundary in screen pixels, preserving the pair's total layout weight. */
export function mountColumnEdges(frame:HTMLElement,weights:number[],selected:number,commit:(left:number,fraction:number)=>void,
  table?:{columns:HTMLTableColElement[][];linked:boolean}&EdgeOptions,options:EdgeOptions=table??{}){
  const tableTotal=weights.reduce((sum,value)=>sum+value,0);
  const siblings=Array.from(frame.parentElement!.children) as HTMLElement[];
  const cleanups:(()=>void)[]=[];
  const span=options.colSpan??1;
  if(!Number.isInteger(span)||span<1||selected<0||selected+span>weights.length)return ()=>{};
  for(const left of options.rightOnly?[selected+span-1]:[selected-1,selected+span-1]){
    if(left<0||left+1>=weights.length)continue;
    const deferred=options.deferLimits&&options.limits;
    let bounds=deferred?undefined:options.limits?.(left);
    if(options.limits&&!deferred&&!bounds)continue;
    if(table&&(!table.columns.length||table.columns.some(cols=>!cols[left]||!cols[left+1])))continue;
    const first=siblings[left],second=siblings[left+1],total=weights[left]+weights[left+1];
    const initial=weights[left]/total;
    const pairPt=options.pairPoints?.(left)??(table?total:undefined);
    const edge=document.createElement('button');
    edge.type='button';edge.className='column-resize-edge';
    edge.dataset.edge=left===selected-1?'left':'right';
    if(options.selectGroup)edge.dataset.bodyDivider=String(left);
    edge.title='ลากเพื่อปรับความกว้างระหว่างคอลัมน์ '+(left+1)+' และ '+(left+2);
    if(options.selectGroup)edge.title+=' · คลิกเลือกชุดคอลัมน์';
    if(table?.linked)edge.title+=' · ขยับหัวตารางพร้อมข้อมูล';
    if(bounds||deferred){
      edge.dataset.frameOwner='true';
      edge.title+=' · ปรับสองคอลัมน์พร้อมกัน';
    }
    function publishRange(){
      if(!bounds)return;
      edge.setAttribute('aria-valuemin',String(bounds.min*100));
      edge.setAttribute('aria-valuemax',String(bounds.max*100));
    }
    function ready(){
      if(!deferred)return true;
      bounds=deferred(left);
      edge.setAttribute('aria-disabled',String(!bounds));
      if(!bounds){
        edge.removeAttribute('aria-valuemin');edge.removeAttribute('aria-valuemax');
        hideFeedback();return false;
      }
      publishRange();update();return true;
    }
    publishRange();
    edge.setAttribute('role','separator');edge.setAttribute('aria-orientation','vertical');edge.setAttribute('aria-label',edge.title);
    let start:{x:number;width:number;id:number}|undefined,fraction=initial;
    const update=()=>edge.setAttribute('aria-valuenow',String(bounds?fraction*100:Math.round(fraction*100)));
    const limit=(v:number,width:number)=>{
      if(bounds)return Math.max(bounds.min,Math.min(bounds.max,v));
      const min=Math.min(initial,1-initial,8/width);
      return Math.max(min,Math.min(1-min,v));
    };
    let feedback:HTMLDivElement|undefined,travel:HTMLDivElement|undefined,observer:ResizeObserver|undefined;
    const doc=frame.ownerDocument;
    function hideFeedback(){
      doc.removeEventListener('scroll',hideFeedback,true);
      doc.defaultView?.removeEventListener('resize',hideFeedback);
      observer?.disconnect();observer=undefined;
      feedback?.remove();travel?.remove();feedback=undefined;travel=undefined;
      edge.removeAttribute('data-at-limit');
    }
    function showFeedback(){
      if(!bounds)return;
      if(!feedback){
        feedback=document.createElement('div');feedback.className='column-resize-feedback';
        feedback.setAttribute('role','status');
        travel=document.createElement('div');travel.className='column-resize-travel';travel.setAttribute('aria-hidden','true');
        doc.body.append(feedback,travel);
        doc.addEventListener('scroll',hideFeedback,true);
        doc.defaultView?.addEventListener('resize',hideFeedback);
        observer=new ResizeObserver(()=>{if(!edge.getClientRects().length)hideFeedback();});
        observer.observe(edge);
      }
      const display=(f:number)=>pairPt&&Number.isFinite(pairPt)?formatPt(pairPt*f):Number((f*100).toFixed(2))+'%';
      const atMin=fraction<=bounds.min+1e-8,atMax=fraction>=bounds.max-1e-8;
      const reason=atMin?bounds.minReason:atMax?bounds.maxReason:'';
      const report='คอลัมน์ '+(left+1)+' '+display(fraction)+' · คอลัมน์ '+(left+2)+' '+display(1-fraction);
      const range='ช่วงคอลัมน์ '+(left+1)+' '+display(bounds.min)+'–'+display(bounds.max);
      const message=report+'\n'+(atMin||atMax?'ถึงขีดจำกัด · '+(reason??range):range);
      if(feedback.textContent!==message)feedback.textContent=message;
      edge.setAttribute('aria-valuetext',message.replace('\n',' · '));
      edge.toggleAttribute('data-at-limit',atMin||atMax);
      feedback.toggleAttribute('data-at-limit',atMin||atMax);
      const rect=edge.getBoundingClientRect(),center=rect.x+rect.width/2,pairPx=start?.width??width();
      travel!.style.left=(center+(bounds.min-fraction)*pairPx)+'px';
      travel!.style.width=((bounds.max-bounds.min)*pairPx)+'px';
      travel!.style.top=Math.max(4,rect.top+2)+'px';
      const viewport=frame.ownerDocument.documentElement;
      feedback.style.left=Math.max(6,Math.min(center-feedback.offsetWidth/2,viewport.clientWidth-feedback.offsetWidth-6))+'px';
      const above=rect.top-feedback.offsetHeight-6;
      feedback.style.top=(above>=4?above:Math.min(viewport.clientHeight-feedback.offsetHeight-4,rect.bottom+6))+'px';
    }
    function paint(value:number){
      const a=total*value,b=total-a;
      if(table){
        for(const cols of table.columns){
          cols[left].style.width=(a/tableTotal*100)+'%';
          cols[left+1].style.width=(b/tableTotal*100)+'%';
        }
      }else{
        first.style.flex=String(a);second.style.flex=String(b);
      }
    }
    function reset(){
      start=undefined;fraction=initial;
      paint(initial);
      edge.classList.remove('resizing');update();hideFeedback();
    }
    const width=()=>table?(table.columns[0][left].getBoundingClientRect().width+table.columns[0][left+1].getBoundingClientRect().width)
      :first.getBoundingClientRect().width+second.getBoundingClientRect().width;
    edge.onpointerdown=e=>{
      if(e.button!==0||start)return;
      e.preventDefault();
      if(options.selectGroup&&doc.activeElement===edge&&!ready())return;
      edge.focus({preventScroll:true});
      if(deferred&&!bounds)return;
      edge.setPointerCapture(e.pointerId);
      start={x:e.clientX,width:width(),id:e.pointerId};edge.classList.add('resizing');showFeedback();
    };
    edge.onpointermove=e=>{
      if(!start||start.id!==e.pointerId||!start.width)return;
      fraction=limit(initial+(e.clientX-start.x)/start.width,start.width);
      paint(fraction);update();showFeedback();
    };
    edge.onpointerup=e=>{
      if(!start||e.pointerId!==start.id)return;
      const click=options.selectGroup&&Math.abs(e.clientX-start.x)<3;
      const next=fraction;reset();
      if(click){options.selectGroup?.();return;}
      if(bounds?Math.abs(next-initial)>1e-10:next!==initial)commit(left,next);
    };
    edge.onlostpointercapture=edge.onpointercancel=()=>{if(start)reset();};
    edge.onkeydown=e=>{
      if(e.key==='Escape'&&(start||feedback)){e.preventDefault();e.stopPropagation();if(start)reset();else hideFeedback();return;}
      if(options.selectGroup&&!start&&(e.key==='Enter'||e.key===' ')){
        e.preventDefault();e.stopPropagation();options.selectGroup();return;
      }
      if(start||!['ArrowLeft','ArrowRight'].includes(e.key))return;
      e.preventDefault();e.stopPropagation();
      if(!ready())return;
      const next=limit(initial+(e.key==='ArrowLeft'?-.01:.01),width());
      if(bounds?Math.abs(next-initial)>1e-10:next!==initial){
        commit(left,next);
        if(options.selectGroup){
          frame.ownerDocument.querySelector<HTMLElement>('.node-selected-frame>.column-resize-edge[data-body-divider="'+left+'"]')?.focus({preventScroll:true});
          return;
        }
        const selector=options.rightOnly?'.node-selected-frame>table>tbody>tr:first-child>td:nth-child('+(left+1)+')>.column-resize-edge'
          :'.node-selected-frame>.column-resize-edge[data-edge="'+edge.dataset.edge+'"]';
        frame.ownerDocument.querySelector<HTMLElement>(selector)?.focus({preventScroll:true});
      }else showFeedback();
    };
    edge.onfocus=()=>{if(ready())showFeedback();};
    edge.onblur=()=>{if(!start)hideFeedback();};
    edge.onclick=e=>e.stopPropagation();
    update();frame.append(edge);cleanups.push(()=>{if(start)reset();hideFeedback();edge.remove();});
  }
  return ()=>cleanups.forEach(fn=>fn());
}
