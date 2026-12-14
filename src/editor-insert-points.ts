import './editor-insert-points.css';

export type Position={anchor:string;side:'before'|'after'};
export type InsertTool='text'|'image'|'line'|'two-columns'|'table'|'page-break'|'column';
type Spot={owner:HTMLElement;key:string;position?:Position;edge?:'before'|'after'};
type Mode={tool:InsertTool;method:'pick'|'drag'};
type Hooks={
  enabled:()=>boolean;
  allowed:(spot:Spot,tool:InsertTool)=>boolean;
  commit:(spot:Spot,tool:InsertTool,fromMenu:boolean)=>void;
  label:(tool:InsertTool)=>string;
};
const choices:InsertTool[]=['text','image','line','two-columns','table','page-break'];
const kinds:Record<string,string>={'text-block':'ข้อความ',columns:'ชุดคอลัมน์',table:'ตาราง',line:'เส้น',image:'รูปภาพ','page-break':'ตัวแบ่งหน้า',area:'พื้นที่'};
const icons:Record<InsertTool,string>={text:'T',image:'▧',line:'─',table:'⊞','two-columns':'◫','page-break':'↵',column:'▥'};

// A gap between two siblings belongs to the next sibling. Only the last
// boundary uses "after", which also works for split authoring pages.
export function gapPosition(ids:string[],index:number):Position|undefined{
  if(!ids.length)return;
  return index<ids.length?{anchor:ids[index],side:'before'}:{anchor:ids[ids.length-1],side:'after'};
}
export function popupPosition(point:{left:number;bottom:number;top:number},width:number,height:number,available:number,limit:number){
  return {left:Math.max(6,Math.min(point.left,available-width-6)),
    top:Math.max(6,Math.min(limit-height-6,point.bottom+height+6<=limit?point.bottom+4:point.top-height-4))};
}

export function mountInsertPoints(paper:HTMLElement,hooks:Hooks){
  const viewport=paper.parentElement!;
  const layer=document.createElement('div');
  layer.className='paper-insert-points';
  viewport.append(layer);
  const menu=document.createElement('div');
  menu.className='paper-insert-menu';menu.hidden=true;
  menu.setAttribute('role','group');menu.setAttribute('aria-label','เพิ่มที่ตำแหน่งนี้');
  layer.append(menu);
  let mode:Mode|undefined,trigger:HTMLButtonElement|undefined,frame=0;
  const inside=(node:EventTarget|null)=>node instanceof Node&&layer.contains(node);
  function close(restore=false){
    const prior=trigger;trigger=undefined;
    prior?.setAttribute('aria-expanded','false');
    menu.hidden=true;menu.replaceChildren();
    if(restore&&prior?.isConnected)prior.focus({preventScroll:true});
  }
  function open(button:HTMLButtonElement,spot:Spot,where:string){
    if(trigger===button){close(true);return;}
    close();
    if(!spot.owner.isConnected||!hooks.enabled())return;
    const options=choices.filter(k=>hooks.allowed(spot,k));
    if(!options.length)return;
    trigger=button;button.setAttribute('aria-expanded','true');
    const title=document.createElement('strong');title.textContent='เพิ่ม'+where;
    menu.append(title);
    for(const tool of options){
      const entry=document.createElement('button');entry.type='button';
      const icon=document.createElement('span');icon.setAttribute('aria-hidden','true');icon.textContent=icons[tool];
      entry.append(icon,hooks.label(tool));
      entry.onclick=()=>{close();hooks.commit(spot,tool,true);};
      menu.append(entry);
    }
    menu.hidden=false;
    const rect=button.getBoundingClientRect(),base=layer.getBoundingClientRect();
    const pos=popupPosition({left:rect.left-base.left,top:rect.top-base.top,bottom:rect.bottom-base.top},
      menu.offsetWidth,menu.offsetHeight,base.width,base.height);
    menu.style.left=pos.left+'px';menu.style.top=pos.top+'px';
    menu.querySelector('button')?.focus({preventScroll:true});
  }
  menu.addEventListener('keydown',event=>{
    if(event.isComposing)return;
    const entries=Array.from(menu.querySelectorAll('button')),index=entries.indexOf(event.target as HTMLButtonElement);
    const step=event.key==='ArrowDown'?2:event.key==='ArrowUp'?-2:event.key==='ArrowRight'?1:event.key==='ArrowLeft'?-1:0;
    if(!step)return;
    event.preventDefault();event.stopPropagation();
    entries[(index+entries.length+step)%entries.length]?.focus({preventScroll:true});
  });
  document.addEventListener('keydown',event=>{
    if(!trigger||event.key!=='Escape'||event.isComposing)return;
    event.stopImmediatePropagation();event.preventDefault();close(true);
  },true);
  document.addEventListener('pointerdown',event=>{if(trigger&&!inside(event.target))close();},true);
  document.addEventListener('focusin',event=>{if(trigger&&!inside(event.target))close();});
  function rebuild(){
    frame=0;close();
    const focus=layer.contains(document.activeElement)?(document.activeElement as HTMLElement).dataset.slot:undefined;
    layer.replaceChildren(menu);
    if(!hooks.enabled()||!paper.getClientRects().length||paper.hasAttribute('data-moving-node'))return;
    const view=viewport.getBoundingClientRect();
    Object.assign(layer.style,{left:view.left+'px',top:view.top+'px',width:viewport.clientWidth+'px',height:viewport.clientHeight+'px'});
    layer.dataset.mode=mode?.method??'idle';
    const fragment=document.createDocumentFragment();
    let first:HTMLButtonElement|undefined,restore:HTMLButtonElement|undefined;
    const active=mode;
    const filter=active?.tool==='column'?'td[data-build-cell]':
      active?'[data-add-owner],td[data-build-cell]':'[data-add-owner]:not([data-body-column])';
    const parents=paper.querySelectorAll<HTMLElement>(filter);
    for(const owner of parents){
      const box=owner.getBoundingClientRect();
      if(!box.width||box.bottom<view.top-1||box.top>view.bottom+1||box.right<=view.left||box.left>=view.right)continue;
      const key=owner.dataset.addOwner??owner.dataset.buildCell!;
      const children=[...owner.querySelectorAll<HTMLElement>(':scope > [data-build-node]')];
      const ids=children.map(node=>node.dataset.buildNode!);
      const styles=getComputedStyle(owner),inset=(n:string)=>parseFloat(n)||0;
      const left=Math.max(2,box.left-view.left+owner.clientLeft+inset(styles.paddingLeft));
      const right=Math.min(viewport.clientWidth-2,box.right-view.left-inset(styles.paddingRight));
      const nested=owner.matches('td,[data-body-column]');
      const vertical=active?.tool==='column';
      const scope=owner.hasAttribute('data-body-column')?'คอลัมน์ '+(Array.from(owner.parentElement!.children).filter(n=>n.hasAttribute('data-body-column')).indexOf(owner)+1):
        owner instanceof HTMLTableCellElement?'แถว '+((owner.parentElement as HTMLTableRowElement).rowIndex+1)+' เซลล์ '+owner.dataset.authoredColumn:'';
      if(right<=left)continue;
      for(let i=0;i<=(vertical?1:ids.length);i++){
        const edge=vertical?(i===0?'before':'after'):undefined;
        const position=vertical?undefined:gapPosition(ids,i);
        const spot:Spot={owner,key,position,edge};
        const anchor=children[i]??children.at(-1),bounds=anchor?.getBoundingClientRect();
        const y=(vertical?box.top:bounds?(children[i]?bounds.top:bounds.bottom):box.top+owner.clientTop+inset(styles.paddingTop))-view.top;
        if(!vertical&&(y<0||y>viewport.clientHeight))continue;
        if(active?!hooks.allowed(spot,active.tool):!choices.some(k=>hooks.allowed(spot,k)))continue;
        const name=kinds[anchor?.dataset.kind??'']??'ชิ้นงาน';
        const where=edge?(i?'ทางขวาของเซลล์':'ทางซ้ายของเซลล์'):position?(position.side==='before'?'ก่อน':'หลัง')+name:'ที่นี่';
        const row=document.createElement('div');row.className='paper-insert-slot';
        row.dataset.nested=String(nested);row.dataset.last=String(i===ids.length);
        if(vertical){
          row.classList.add('vertical');
          Object.assign(row.style,{left:(i?box.right:box.left)-view.left+'px',top:y+'px',height:box.height+'px'});
        }else Object.assign(row.style,{left:left+'px',top:y+'px',width:right-left+'px'});
        const button=document.createElement('button');button.type='button';
        button.dataset.slot=key+'-'+(position?.anchor??'')+'-'+(position?.side??edge??'empty');
        button.textContent='+';button.className='paper-insert-trigger';
        const label=active?'วาง'+hooks.label(active.tool)+where+(scope?' · '+scope:''):'เพิ่ม'+where;
        button.setAttribute('aria-label',label);button.title=label;
        if(!active){
          button.setAttribute('aria-expanded','false');
          button.onclick=()=>open(button,spot,where);
        }else{
          button.tabIndex=active.method==='pick'?0:-1;
          button.onclick=()=>{if(mode===active)hooks.commit(spot,active.tool,false);};
          row.onclick=event=>{if(event.target===row)button.click();};
        }
        if(!vertical&&!nested&&left<31)row.classList.add('inset');
        if(active?.tool==='table'){
          const sheet=owner.closest<HTMLElement>('.definition-sheet');
          const ghost=document.createElement('span');ghost.className='paper-insert-table';
          ghost.setAttribute('aria-hidden','true');
          if(sheet)ghost.style.width=Math.min(right-left,180*sheet.getBoundingClientRect().width/Number(sheet.dataset.widthPt))+'px';
          row.append(ghost);
        }
        if(button.dataset.slot===focus)restore=button;
        first??=button;
        row.append(button);fragment.append(row);
      }
    }
    layer.append(fragment);
    restore?.focus({preventScroll:true});
    return first;
  }
  function schedule(){
    if(!frame)frame=requestAnimationFrame(rebuild);
  }
  function sync(next?:Mode,keyboard=false){
    mode=next;
    if(frame)cancelAnimationFrame(frame);
    const first=rebuild();
    if(keyboard)first?.focus({preventScroll:true});
  }
  viewport.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',schedule);
  const size=new ResizeObserver(schedule);
  size.observe(viewport);size.observe(paper);
  const change=new MutationObserver(schedule);
  change.observe(paper,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','data-moving-node']});
  function clear(){
    mode=undefined;close();layer.replaceChildren(menu);schedule();
  }
  function highlight(top?:number){
    const y=top===undefined?NaN:top-layer.getBoundingClientRect().top;
    for(const row of layer.querySelectorAll<HTMLElement>('.paper-insert-slot:not(.vertical)')){
      row.toggleAttribute('data-near',Math.abs(parseFloat(row.style.top)-y)<1);
    }
  }
  viewport.addEventListener('pointermove',event=>{
    if(mode||trigger)return;
    const y=event.clientY-layer.getBoundingClientRect().top;
    for(const row of layer.querySelectorAll<HTMLElement>('.paper-insert-slot')){
      row.toggleAttribute('data-near',Math.abs(parseFloat(row.style.top)-y)<10);
    }
  },{passive:true});
  viewport.addEventListener('pointerleave',()=>highlight());
  return {inside,sync,schedule,clear,highlight};
}
