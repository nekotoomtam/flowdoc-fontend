import './editor-insert-points.css';
import {columnChoices} from './editor-column-choices';
import {mountTableInsert} from './editor-table-insert';

export type Position={anchor:string;side:'before'|'after'};
export type InsertTool='text'|'image'|'line'|'two-columns'|'table'|'page-break'|'column';
type Spot={owner:HTMLElement;key:string;position?:Position;edge?:'before'|'after'};
type Mode={tool:InsertTool;method:'pick'|'drag'};
type Hooks={
  enabled:()=>boolean;
  allowed:(spot:Spot,tool:InsertTool)=>boolean;
  commit:(spot:Spot,tool:InsertTool,fromMenu:boolean,weights?:number[])=>void;
  layoutPresets:()=>HTMLSelectElement|undefined;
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

// Local buttons append inside the lane or cell. Keep the hit target inside
// its owner so adjacent rows never share a click and dividers stay usable.
export function localTarget(top:number,bottom:number,width:number,empty:boolean){
  if(width<24||bottom-top<16)return;
  const size=Math.min(empty?28:24,bottom-top,width);
  return {y:empty?(top+bottom)/2:bottom-size/2,size,caption:empty&&width>=146};
}
export function insideLocal(x:number,y:number,box:{left:number;top:number;right:number;bottom:number}){
  return x>=box.left&&x<box.right&&y>=box.top&&y<box.bottom;
}
// Paper gaps are in reading order. Ignore local cell slots on this path.
export function nearestGap<T extends {top:number}>(gaps:T[],y:number){
  let best:T|undefined,distance=16;
  for(const gap of gaps){
    const delta=Math.abs(gap.top-y);
    if(delta<distance){best=gap;distance=delta;}
  }
  return best;
}
const content:InsertTool[]=['text','image','line'];
const laneContent:InsertTool[]=[...content,'table'];
export function localTools(scope:string,bodyColumn=false){
  return bodyColumn?laneContent:scope?content:choices;
}

// Remove stale siblings first so a missing target never moves the other
// buttons. Keep the menu mounted and preserve the paper's tab order.
export function reconcileSlots(layer:HTMLElement,menu:HTMLElement,rows:HTMLElement[]){
  const keep=new Set<Element>(rows);
  for(let row=menu.nextElementSibling;row;){
    const next:Element|null=row.nextElementSibling;
    if(!keep.has(row))row.remove();
    row=next;
  }
  let cursor=menu.nextElementSibling;
  for(const row of rows){
    if(row===cursor)cursor=row.nextElementSibling;
    else layer.insertBefore(row,cursor);
  }
}

type SlotBox={left:number;top:number;width:number;size?:number;ownerTop?:number;ownerHeight?:number};
type Slot={row:HTMLElement;button:HTMLButtonElement;spot:Spot;box:SlotBox};
function placeSlot(slot:Slot,box:SlotBox){
  const old=slot.box,style=slot.row.style;
  slot.row.removeAttribute('data-near');
  if(old.left!==box.left)style.left=box.left+'px';
  if(old.top!==box.top)style.top=box.top+'px';
  if(old.width!==box.width)style.width=box.width+'px';
  if(old.size!==box.size)style.setProperty('--target-size',box.size+'px');
  if(old.ownerTop!==box.ownerTop)style.setProperty('--owner-top',box.ownerTop+'px');
  if(old.ownerHeight!==box.ownerHeight)style.setProperty('--owner-height',box.ownerHeight+'px');
  slot.box=box;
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
  const tableInsert=mountTableInsert(viewport);
  const localRows=new Map<Element,HTMLElement>();
  let near:HTMLElement|undefined;
  const paperGaps:{top:number;row:HTMLElement}[]=[];
  const showNear=(row?:HTMLElement)=>{
    if(near===row)return;
    near?.removeAttribute('data-near');
    near=row;
    row?.setAttribute('data-near','');
  };
  let slots=new Map<string,Slot>(),resized:HTMLTableElement|undefined;
  let menuOwner:HTMLElement|undefined,deferred=false;
  const inside=(node:EventTarget|null)=>node instanceof Node&&(layer.contains(node)||trigger?.contains(node));
  function close(restore=false){
    const prior=trigger;trigger=undefined;
    menuOwner=undefined;
    if(deferred){deferred=false;schedule();}
    prior?.setAttribute('aria-expanded','false');
    if(!menu.hidden)menu.hidden=true;
    if(menu.firstChild)menu.replaceChildren();
    if(restore&&prior?.isConnected)prior.focus({preventScroll:true});
  }
  function openLayouts(button:HTMLButtonElement,owner:HTMLElement){
    if(owner.dataset.addOwner)open(button,{owner,key:owner.dataset.addOwner},'ที่นี่','',true);
  }
  function open(button:HTMLButtonElement,spot:Spot,where:string,scope:string,layoutsOnly=false){
    if(trigger===button){close(true);return;}
    close();
    if(!spot.owner.isConnected||!hooks.enabled())return;
    const tools:InsertTool[]=layoutsOnly?['two-columns']:localTools(scope,spot.owner.hasAttribute('data-body-column'));
    const options=tools.filter(k=>hooks.allowed(spot,k));
    if(!options.length)return;
    trigger=button;menuOwner=spot.owner;button.setAttribute('aria-expanded','true');
    if(!layoutsOnly){
      const title=document.createElement('strong');title.textContent='เพิ่ม'+where;
      menu.append(title);
    }
    const presets=options.includes('two-columns')&&hooks.layoutPresets();
    const actions=presets&&!layoutsOnly?document.createElement('div'):menu;
    if(actions!==menu){
      actions.className='paper-choice-row';
      menu.append(actions);
    }
    for(const tool of options){
      if(presets&&tool==='two-columns')continue;
      const entry=document.createElement('button');entry.type='button';
      const icon=document.createElement('span');icon.setAttribute('aria-hidden','true');icon.textContent=icons[tool];
      entry.append(icon,hooks.label(tool));
      entry.onclick=()=>{close();hooks.commit(spot,tool,true);};
      actions.append(entry);
    }
    if(presets)menu.append(columnChoices(presets,weights=>{
      close();hooks.commit(spot,'two-columns',true,weights);
    }));
    menu.hidden=false;
    const rect=button.getBoundingClientRect(),base=layer.getBoundingClientRect();
    const pos=popupPosition({left:rect.left-base.left,top:rect.top-base.top,bottom:rect.bottom-base.top},
      menu.offsetWidth,menu.offsetHeight,base.width,base.height);
    menu.style.left=pos.left+'px';menu.style.top=pos.top+'px';
    menu.querySelector<HTMLButtonElement>(layoutsOnly?'button[data-preview]':'button')?.focus({preventScroll:true});
  }
  menu.addEventListener('keydown',event=>{
    if(event.isComposing)return;
    const entries=Array.from(menu.querySelectorAll('button')),index=entries.indexOf(event.target as HTMLButtonElement);
    if(index<0||!['ArrowDown','ArrowUp','ArrowRight','ArrowLeft'].includes(event.key))return;
    event.preventDefault();event.stopPropagation();
    const forward=event.key==='ArrowDown'||event.key==='ArrowRight';
    let step=forward?1:-1;
    if(event.key==='ArrowDown'||event.key==='ArrowUp'){
      // Use the rendered track count so wrapping and compact nested menus work too.
      const row=entries[index].parentElement!;
      step*=getComputedStyle(row).gridTemplateColumns.split(' ').length;
    }
    const next=entries[(index+entries.length+step)%entries.length];
    next.focus({preventScroll:true});
    if(menu.scrollHeight>menu.clientHeight)next.scrollIntoView({block:'nearest'});
  });
  document.addEventListener('keydown',event=>{
    if(!trigger||event.key!=='Escape'||event.isComposing)return;
    event.stopImmediatePropagation();event.preventDefault();close(true);
  },true);
  document.addEventListener('pointerdown',event=>{if(trigger&&!inside(event.target))close();},true);
  document.addEventListener('focusin',event=>{if(trigger&&!inside(event.target))close();});
  function rebuild(){
    frame=0;
    const table=resized;
    resized=undefined;
    // Moving focus from a paragraph to the menu can repaint its text. Keep
    // the open chooser until dismissal, unless its actual owner was removed.
    if(trigger&&!mode&&menuOwner&&paper.contains(menuOwner)&&hooks.enabled()&&
      !paper.hasAttribute('data-moving-node')&&paper.getClientRects().length){
      deferred=true;
      return;
    }
    deferred=false;close();showNear();tableInsert.clear();localRows.clear();paperGaps.length=0;
    const focus=layer.contains(document.activeElement)?(document.activeElement as HTMLElement).dataset.slot:undefined;
    if(!hooks.enabled()||!paper.getClientRects().length||paper.hasAttribute('data-moving-node')){
      slots.clear();
      layer.replaceChildren(menu);
      return;
    }
    // Leave the old, out-of-flow slots mounted until the new geometry is
    // ready. Removing them before reading cell boxes forces a style flush.
    const view=viewport.getBoundingClientRect();
    const width=viewport.clientWidth,height=viewport.clientHeight;
    const insets:[HTMLElement,boolean][]=[];
    const fragment=document.createDocumentFragment();
    const nextSlots=new Map<string,Slot>();
    const rows:HTMLElement[]=[],updates:[Slot,SlotBox][]=[];
    // Wrapping can schedule a second pass via ResizeObserver. Reconcile
    // idle slots on that pass too, but recheck eligibility outside the
    // width-only commit. Placement modes have their own event handlers.
    const reuse=!mode&&slots.size>0&&layer.dataset.mode==='idle';
    let first:HTMLButtonElement|undefined,restore:HTMLButtonElement|undefined;
    const active=mode;
    const filter=active?.tool==='column'?'td[data-build-cell]':'[data-add-owner],td[data-build-cell]';
    const parents=paper.querySelectorAll<HTMLElement>(filter);
    for(const owner of parents){
      const box=owner.getBoundingClientRect();
      if(!box.width||box.bottom<view.top-1||box.top>view.bottom+1||box.right<=view.left||box.left>=view.right)continue;
      const key=owner.dataset.addOwner??owner.dataset.buildCell!;
      const children=[...owner.querySelectorAll<HTMLElement>(':scope > [data-build-node]')];
      const ids=children.map(node=>node.dataset.buildNode!);
      const styles=getComputedStyle(owner),inset=(n:string)=>parseFloat(n)||0;
      const left=Math.max(2,box.left-view.left+owner.clientLeft+inset(styles.paddingLeft));
      const right=Math.min(width-2,box.right-view.left-inset(styles.paddingRight));
      const nested=owner.matches('td,[data-body-column]');
      const vertical=active?.tool==='column';
      const scope=owner.hasAttribute('data-body-column')?'คอลัมน์ '+(Array.from(owner.parentElement!.children).filter(n=>n.hasAttribute('data-body-column')).indexOf(owner)+1):
        owner instanceof HTMLTableCellElement?'แถว '+owner.parentElement!.dataset.authoredRow+' เซลล์ '+owner.dataset.authoredColumn:'';
      if(right<=left)continue;
      const local=!active&&nested,empty=!ids.length;
      if(local&&owner.querySelector('[data-paper-literal-edit],.ProseMirror:focus-within'))continue;
      const target=local?localTarget(box.top-view.top,box.bottom-view.top,right-left,empty):undefined;
      if(local&&!target)continue;
      for(let i=local?ids.length:0;i<=(vertical?1:ids.length);i++){
        const edge=vertical?(i===0?'before':'after'):undefined;
        const position=vertical?undefined:gapPosition(ids,i);
        const spot:Spot={owner,key,position,edge};
        const anchor=children[i]??children.at(-1),bounds=target?undefined:anchor?.getBoundingClientRect();
        const y=target?.y??((vertical?box.top:bounds?(children[i]?bounds.top:bounds.bottom):box.top+owner.clientTop+inset(styles.paddingTop))-view.top);
        if(!vertical&&(y<0||y>height))continue;
        const geometry={left,top:y,width:right-left,size:target?.size,
          ownerTop:target?box.top-view.top-y:undefined,ownerHeight:target?box.height:undefined};
        const id=key+'-'+(position?.anchor??'')+'-'+(position?.side??edge??'empty');
        const name=kinds[anchor?.dataset.kind??'']??'ชิ้นงาน';
        const where=local?'ใน'+scope:edge?(i?'ทางขวาของเซลล์':'ทางซ้ายของเซลล์'):position?(position.side==='before'?'ก่อน':'หลัง')+name:'ที่นี่';
        const label=active?'วาง'+hooks.label(active.tool)+where+(scope?' · '+scope:''):'เพิ่ม'+where;
        const beforeTable=!nested&&!!children[i]?.classList.contains('definition-table');
        const insetSlot=!vertical&&!nested&&left<96;
        // A divider commit keeps the cell content and insertion rules.
        // Never transfer a captured spot to a recycled owner or new anchor.
        const old=reuse?slots.get(id):undefined;
        const same=old&&old.spot.owner===owner&&old.spot.key===key&&old.button.title===label&&
          old.spot.position?.anchor===position?.anchor&&old.spot.position?.side===position?.side&&
          old.row.classList.contains('local')===local&&
          old.row.classList.contains('inset')===insetSlot&&old.button.classList.contains('with-caption')===!!target?.caption;
        const unchangedCell=same&&local&&table?.contains(owner);
        if(!unchangedCell){
          const allowed=active?hooks.allowed(spot,active.tool):localTools(scope,owner.hasAttribute('data-body-column')).some(k=>hooks.allowed(spot,k));
          if(!allowed)continue;
        }
        if(beforeTable)insets.push([children[i],left<63]);
        if(same){
          nextSlots.set(id,old);rows.push(old.row);updates.push([old,geometry]);
          if(local)localRows.set(owner,old.row);
          if(!nested)paperGaps.push({top:y,row:old.row});
          first??=old.button;
          continue;
        }
        const row=document.createElement('div');row.className='paper-insert-slot';
        row.dataset.nested=String(nested);row.dataset.last=String(i===ids.length);
        if(vertical){
          row.classList.add('vertical');
          Object.assign(row.style,{left:(i?box.right:box.left)-view.left+'px',top:y+'px',height:box.height+'px'});
        }else Object.assign(row.style,{left:left+'px',top:y+'px',width:right-left+'px'});
        const button=document.createElement('button');button.type='button';
        button.dataset.slot=id;
        button.textContent='+';button.className='paper-insert-trigger';
        button.setAttribute('aria-label',label);button.title=label;
        if(!active){
          nextSlots.set(id,{row,button,spot,box:geometry});
          button.setAttribute('aria-expanded','false');
          button.onmousedown=event=>event.preventDefault();
          button.onclick=()=>open(button,spot,where,scope);
          if(target){
            row.classList.add('local');
            row.style.setProperty('--target-size',target.size+'px');
            row.style.setProperty('--owner-top',(box.top-view.top-y)+'px');
            row.style.setProperty('--owner-height',box.height+'px');
            row.toggleAttribute('data-empty',empty);
            if(target.caption){
              button.classList.add('with-caption');
              button.textContent='+ '+label;
            }
            localRows.set(owner,row);
          }
        }else{
          button.tabIndex=active.method==='pick'?0:-1;
          button.onclick=()=>{if(mode===active)hooks.commit(spot,active.tool,false);};
          row.onclick=event=>{if(event.target===row)button.click();};
        }
        if(!nested&&!active)paperGaps.push({top:y,row});
        if(insetSlot)row.classList.add('inset');
        if(active?.tool==='table'){
          const ghost=document.createElement('span');ghost.className='paper-insert-table';
          ghost.setAttribute('aria-hidden','true');
          ghost.style.width='100%';
          row.append(ghost);
        }
        if(button.dataset.slot===focus)restore=button;
        first??=button;
        row.append(button);
        if(reuse)rows.push(row);
        else fragment.append(row);
      }
    }
    for(const [table,inset] of insets)table.toggleAttribute('data-inset-trigger',inset);
    Object.assign(layer.style,{left:view.left+'px',top:view.top+'px',width:width+'px',height:height+'px'});
    slots=nextSlots;
    if(reuse){
      for(const [slot,box] of updates)placeSlot(slot,box);
      reconcileSlots(layer,menu,rows);
    }else{
      layer.dataset.mode=mode?.method??'idle';
      layer.replaceChildren(menu,fragment);
    }
    restore?.focus({preventScroll:true});
    return first;
  }
  function schedule(){
    if(!frame)frame=requestAnimationFrame(rebuild);
  }
  function refreshColumns(table:HTMLTableElement){
    if(!mode&&!trigger)resized=table;
    schedule();
  }
  function sync(next?:Mode,keyboard=false){
    mode=next;
    if(frame)cancelAnimationFrame(frame);
    const first=rebuild();
    if(keyboard)first?.focus({preventScroll:true});
  }
  function reposition(){showNear();tableInsert.clear();close();schedule();}
  viewport.addEventListener('scroll',reposition,{passive:true});
  window.addEventListener('resize',reposition);
  const size=new ResizeObserver(reposition);
  size.observe(viewport);size.observe(paper);
  const change=new MutationObserver(schedule);
  change.observe(paper,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','data-moving-node','data-paper-literal-edit']});
  for(const event of ['focusin','focusout']){
    paper.addEventListener(event,e=>{
      if(e.target instanceof Element&&e.target.closest('.ProseMirror'))schedule();
    });
  }
  function clear(){
    slots.clear();resized=undefined;showNear();tableInsert.clear();
    mode=undefined;close();localRows.clear();paperGaps.length=0;layer.replaceChildren(menu);schedule();
  }
  function highlight(top?:number){
    const y=top===undefined?NaN:top-layer.getBoundingClientRect().top;
    for(const row of layer.querySelectorAll<HTMLElement>('.paper-insert-slot:not(.vertical)')){
      row.toggleAttribute('data-near',Math.abs(parseFloat(row.style.top)-y)<1);
    }
  }
  viewport.addEventListener('pointermove',event=>{
    if(mode||trigger||!hooks.enabled())return;
    const target=event.target;
    if(!(target instanceof Element))return;
    if(event.buttons){tableInsert.clear();showNear();return;}
    if(target.closest('[data-row-grip],[data-block-grip],.definition-table-handle,[data-body-divider],.definition-cell-control')){
      tableInsert.clear();
      // Crossing a grip on the way to the outer + must not hide it.
      if(near&&(near.classList.contains('local')||nearestGap(paperGaps,event.clientY-layer.getBoundingClientRect().top)?.row!==near))showNear();
      return;
    }
    if(tableInsert.move(event)){showNear();return;}
    const self=target.closest<HTMLElement>('.paper-insert-slot');
    if(self){showNear(self);return;}
    const owner=target.closest('td[data-build-cell],[data-body-column]');
    if(owner){showNear(localRows.get(owner));return;}
    showNear(nearestGap(paperGaps,event.clientY-layer.getBoundingClientRect().top)?.row);
  },{passive:true});
  viewport.addEventListener('pointerdown',event=>{
    if(mode||!(event.target instanceof Element))return;
    if(!event.target.closest('.paper-insert-trigger'))showNear();
    if(event.target.closest('[data-divider],[data-resize-edge],[data-body-divider],[data-row-grip],[data-block-grip]')){
      // Include keyboard-focused and empty-cell buttons during pointer capture.
      layer.hidden=true;
      const restore=()=>{
        layer.hidden=false;
        window.removeEventListener('pointerup',restore,true);
        window.removeEventListener('pointercancel',restore,true);
        window.removeEventListener('blur',restore);
      };
      window.addEventListener('pointerup',restore,true);
      window.addEventListener('pointercancel',restore,true);
      window.addEventListener('blur',restore);
    }
  },true);
  viewport.addEventListener('pointerleave',()=>{showNear();tableInsert.clear();if(mode)highlight();});
  return {inside,sync,schedule,clear,highlight,refreshColumns,openLayouts};
}
