import {tableSizeIssue, type TableSize} from './editor-structure';
import type {Position} from './editor-insert-points';
import './editor-table-picker.css';

export function gridSize(x:number,y:number,rect:{left:number;top:number;width:number;height:number}){
  const col=(x-rect.left)/rect.width,row=(y-rect.top)/rect.height;
  if(!(col>=0&&col<1&&row>=0&&row<1))return;
  return {columns:Math.max(2,Math.floor(col*5)+1),rows:Math.max(2,Math.floor(row*5)+1)};
}

type Options={
  paper:HTMLElement;key:string;position?:Position;available:number;
  commit:(size:TableSize)=>void;
};

// Resolve against the same printed siblings as the insert buttons. A section
// can have several sheets, so look up the actual boundary, not just the first page.
export function pickTableSize({paper,key,position,available,commit}:Options){
  const viewport=paper.parentElement!;
  const owners=Array.from(paper.querySelectorAll<HTMLElement>('[data-add-owner]'))
    .filter(el=>el.dataset.addOwner===key&&el.getClientRects().length);
  const children=(el:HTMLElement)=>Array.from(el.querySelectorAll<HTMLElement>(':scope > [data-build-node]'));
  const anchor=position?owners.flatMap(children).find(el=>el.dataset.buildNode===position.anchor):undefined;
  const owner=anchor?.parentElement??owners.at(-1);
  if(!owner||(position&&!anchor))throw Error('ไม่พบจุดวางตารางบนกระดาษ · เลือกตำแหน่งอีกครั้ง');
  const after=anchor??children(owner).at(-1);
  const side=position?.side??'after';
  const slot=key+'-'+(after?.dataset.buildNode??'')+'-'+(after?side:'empty');
  const prior=document.activeElement;
  const dialog=document.createElement('dialog');
  dialog.className='paper-table-picker';
  dialog.setAttribute('aria-label','แทรกตาราง');
  dialog.innerHTML=`
    <div class="table-shadow" aria-hidden="true"></div>
    <form novalidate>
      <div class="picker-head"><strong>แทรกตาราง</strong><button type="button" class="dismiss" aria-label="ยกเลิกการแทรกตาราง">×</button></div>
      <div class="picker-grid" tabindex="0" role="group" autofocus aria-label="เลือกขนาดตารางด้วยปุ่มลูกศร แล้วกด Enter" aria-describedby="picker-size"></div>
      <div class="picker-fields" hidden>
        <label>คอลัมน์<input name="columns" type="number" min="2" step="1" required></label>
        <label>แถว<input name="rows" type="number" min="2" step="1" required></label>
      </div>
      <output id="picker-size" aria-live="polite"></output>
      <small>อย่างน้อย 2 คอลัมน์ × 2 แถว</small>
      <div class="picker-error" role="alert"></div>
      <button type="submit" hidden>แทรกตาราง</button>
      <button type="button" class="switch-size">กำหนดขนาดเอง</button>
    </form>`;
  const form=dialog.querySelector('form')!;
  const grid=form.querySelector<HTMLElement>('.picker-grid')!;
  const fields=form.querySelector<HTMLElement>('.picker-fields')!;
  const [cols,rows]=Array.from(fields.querySelectorAll('input'));
  const label=form.querySelector('output')!,error=form.querySelector<HTMLElement>('.picker-error')!;
  const submit=form.querySelector<HTMLButtonElement>('[type=submit]')!,toggle=form.querySelector<HTMLButtonElement>('.switch-size')!;
  const ghost=dialog.querySelector<HTMLElement>('.table-shadow')!;
  const squares=Array.from({length:25},()=>grid.appendChild(document.createElement('span')));
  let size:TableSize={columns:2,rows:2},pointer:number|undefined,closed=false;
  const events=new AbortController();
  const {signal}=events;
  function close(restore=true){
    if(closed)return;
    closed=true;events.abort();dialog.close();dialog.remove();
    if(!restore)return;
    const origin=Array.from(viewport.querySelectorAll<HTMLElement>('.paper-insert-trigger')).find(b=>b.dataset.slot===slot);
    (origin??(prior instanceof HTMLElement&&prior.isConnected?prior:viewport)).focus({preventScroll:true});
  }
  const gap=()=>{
    const rect=owner.getBoundingClientRect(),css=getComputedStyle(owner);
    const px=(v:string)=>parseFloat(v)||0;
    const left=rect.left+owner.clientLeft+px(css.paddingLeft);
    const width=owner.clientWidth-px(css.paddingLeft)-px(css.paddingRight);
    const top=after?after.getBoundingClientRect()[side==='before'?'top':'bottom']:rect.top+owner.clientTop+px(css.paddingTop);
    return {left,top,width};
  };
  function positionMenu(){
    if(closed||!dialog.open)return;
    const view=viewport.getBoundingClientRect(),point=gap();
    const left=Math.max(0,view.left),top=Math.max(0,view.top);
    const screen=dialog.getBoundingClientRect();
    const right=Math.min(screen.right,view.left+viewport.clientWidth);
    const bottom=Math.min(screen.bottom,view.top+viewport.clientHeight);
    // A transient hidden viewport during a tab/size change is not a usable
    // layout. Keep the last measurements until both surfaces settle.
    if(right-left<=12||bottom-top<=12||point.width<=0)return;
    form.style.maxHeight=(bottom-top-12)+'px';
    form.style.maxWidth=(right-left-12)+'px';
    const {height,width}=form.getBoundingClientRect();
    const above=point.top-top>=height+12;
    const y=above?point.top-height-6:Math.min(bottom-height-6,point.top+6);
    form.style.top=Math.max(top+6,y)+'px';
    form.style.left=Math.max(left+6,Math.min(right-width-6,point.left-width-8))+'px';
    const inset=Math.max(0,left-point.left),clip=Math.max(0,point.left+point.width-right);
    const rowHeight=Math.max(12,Math.round(26.5*point.width/available));
    // One grid background, clipped at the viewport, even for custom tall tables.
    Object.assign(ghost.style,{left:point.left+'px',top:point.top+'px',width:point.width+'px',
      height:Math.min(rowHeight*size.rows,Math.max(0,bottom-point.top))+'px',
      clipPath:'inset(0 '+clip+'px 0 '+inset+'px)',backgroundSize:(100/size.columns)+'% '+rowHeight+'px'});
  }
  function paint(next:TableSize){
    size=next;
    const issue=tableSizeIssue(size,available),{columns,rows}=size;
    squares.forEach((s,i)=>{
      const x=i%5+1,y=Math.floor(i/5)+1;
      s.className=x===columns&&y===rows?'tip':x<=columns&&y<=rows?'tint':'';
    });
    label.textContent=Number.isSafeInteger(columns)&&Number.isSafeInteger(rows)?columns+' คอลัมน์ × '+rows+' แถว':'';
    error.textContent=issue??'';
    submit.disabled=ghost.hidden=!!issue;
    positionMenu();
  }
  function accept(){
    if(closed||!owner?.isConnected||tableSizeIssue(size,available))return;
    close(false);commit(size);
  }
  function point(e:PointerEvent){
    const next=gridSize(e.clientX,e.clientY,grid.getBoundingClientRect());
    if(next&&(ghost.hidden||size.columns!==next.columns||size.rows!==next.rows))paint(next);
    return Boolean(next);
  }
  grid.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0||pointer!==undefined)return;
    e.preventDefault();grid.focus({preventScroll:true});pointer=e.pointerId;
    grid.setPointerCapture(pointer);point(e);
  };
  grid.onpointermove=e=>{
    if(!e.isPrimary||pointer!==undefined&&pointer!==e.pointerId)return;
    if(!point(e)&&pointer!==undefined)ghost.hidden=true;
  };
  grid.onpointerup=e=>{
    if(pointer!==e.pointerId)return;
    pointer=undefined;
    if(point(e))accept();else close();
  };
  grid.onpointercancel=grid.onlostpointercapture=e=>{if(e.pointerId===pointer)close();};
  grid.onkeydown=e=>{
    if(e.isComposing)return;
    const {columns,rows}=size;
    const clamp=(n:number)=>Math.min(5,Math.max(2,n));
    if(e.key==='Enter'||e.key===' '){e.preventDefault();accept();return;}
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();
    paint({columns:clamp(columns+Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft')),
      rows:clamp(rows+Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp'))});
  };
  const custom=()=>paint({columns:cols.valueAsNumber,rows:rows.valueAsNumber});
  fields.oninput=custom;
  toggle.onclick=()=>{
    const expanding=fields.hidden;
    grid.hidden=expanding;fields.hidden=submit.hidden=!expanding;
    toggle.textContent=expanding?'เลือกจากช่อง':'กำหนดขนาดเอง';
    if(expanding){
      cols.value=String(size.columns);rows.value=String(size.rows);custom();cols.focus();cols.select();
    }else{paint({columns:2,rows:2});grid.focus();}
  };
  form.onsubmit=e=>{e.preventDefault();if(grid.hidden)custom();accept();};
  form.querySelector<HTMLButtonElement>('.dismiss')!.onclick=()=>close();
  dialog.onclick=e=>{if(e.target===dialog)close();};
  dialog.oncancel=e=>{e.preventDefault();close();};
  window.addEventListener('keydown',e=>{
    if(e.isComposing)return;
    if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close();}
  },{capture:true,signal});
  const resize=new ResizeObserver(positionMenu);
  resize.observe(viewport);resize.observe(dialog);resize.observe(owner);
  signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
  window.addEventListener('resize',positionMenu,{signal});
  window.addEventListener('focus',positionMenu,{signal});
  window.addEventListener('blur',()=>{if(pointer!==undefined)close();},{signal});
  // A visible insertion point must stay stationary, even near the bottom.
  // Only reveal off-screen targets requested from outside the page.
  const view=viewport.getBoundingClientRect(),y=gap().top;
  if(y<view.top||y>view.top+viewport.clientHeight)viewport.scrollTop+=y-view.top-viewport.clientHeight/3;
  viewport.addEventListener('scroll',positionMenu,{signal});
  viewport.append(dialog);dialog.showModal();
  paint(size);
  return ()=>close(false);
}
