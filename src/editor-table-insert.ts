// One overlay for the visible paper. Only plain, editable body tables register
// a command. No definition traversal, row queries or per-cell listeners on move.
type Axis='row'|'column';
type Owner={layer:HTMLElement;columns:number;headers:number;insert:(axis:Axis,index:number)=>void};
const owners=new WeakMap<HTMLTableElement,Owner>();
export function registerTableInsert(table:HTMLTableElement,owner:Owner){owners.set(table,owner);}

type Point={x:number;y:number};
type Target={table:HTMLTableElement;owner:Owner;axis:Axis;index:number;from:Point;button:Point};

// The path to a button crosses resize strips and sometimes other rows. Allow
// a little more drift close to the button, without placing a hitbox on paper.
export function approaching(p:Point,from:Point,to:Point){
  const dx=to.x-from.x,dy=to.y-from.y;
  const t=((p.x-from.x)*dx+(p.y-from.y)*dy)/Math.max(1,dx*dx+dy*dy);
  if(t<0)return false;
  const along=Math.min(t,1);
  return Math.hypot(p.x-from.x-dx*along,p.y-from.y-dy*along)<=10+along*8;
}

// A row button normally sits outside the grid. If that space belongs to
// another column or a grip, use the pointed cell, clear of its resize strips.
export function rowInsertX(cell:{left:number;right:number},x:number){
  // Leave 7px for resizing, 14px for the radius and a 2px buffer.
  // Never pop up directly under the pointer that revealed the button.
  const left=cell.left+23,right=cell.right-23;
  if(left>right)return;
  if(right-x>=18)return Math.max(left,Math.min(right,x+32));
  if(x-left>=18)return Math.min(right,Math.max(left,x-32));
}

export function mountTableInsert(viewport:HTMLElement){
  const guide=document.createElement('div'),button=document.createElement('button');
  guide.className='paper-insert-guide';guide.hidden=true;
  button.type='button';button.textContent='+';button.className='paper-gap-add';
  button.hidden=true;
  viewport.append(guide,button);
  let active:Target|undefined;
  function clear(){
    if(!active)return;
    active=undefined;
    guide.hidden=button.hidden=true;
  }
  function current(t:Target){
    return t.table.isConnected&&owners.get(t.table)===t.owner&&t.owner.layer.isConnected&&
      !t.owner.layer.matches('[data-sizing],[data-dividing]')&&!t.table.matches('.paper-row-dragging')&&
      !t.table.closest('[data-moving-node],[data-placing-cell]');
  }
  button.onpointerdown=e=>e.preventDefault();
  button.onclick=()=>{
    const t=active;
    clear();
    if(t&&current(t))t.owner.insert(t.axis,t.index);
  };
  viewport.addEventListener('pointerdown',e=>{if(e.target!==button)clear();},true);
  viewport.addEventListener('pointercancel',clear);
  window.addEventListener('blur',clear);
  window.addEventListener('resize',clear);
  document.addEventListener('keydown',e=>{if(!e.isComposing&&e.key==='Escape')clear();});
  function move(e:PointerEvent){
    if(e.buttons||e.pointerType==='touch'||!(e.target instanceof Element)){clear();return false;}
    const p={x:e.clientX,y:e.clientY};
    if(active&&current(active)&&(e.target===button||approaching(p,active.from,active.button)))return true;
    const cell=e.target.closest<HTMLTableCellElement>('td[data-authored-column]');
    const strip=e.target.closest<HTMLElement>('[data-divider],[data-resize-edge]');
    const table=strip?strip.closest('.definition-table')?.querySelector<HTMLTableElement>(':scope > table'):cell?.closest('table');
    const owner=table&&owners.get(table);
    if(!owner||!table||!owner.layer.isConnected||table.closest('[data-moving-node],[data-placing-cell]')||
      owner.layer.matches('[data-sizing],[data-dividing]')||table.matches('.paper-row-dragging')){
      clear();return false;
    }
    let index:number,axis:Axis,line:number,cellBounds:DOMRect|undefined;
    if(strip){
      axis='column';
      index=strip.dataset.resizeEdge?(strip.dataset.resizeEdge==='left'?0:owner.columns):Number(strip.dataset.divider)+1;
      const r=strip.getBoundingClientRect();
      line=r.left+r.width/2;
    }else if(cell){
      const r=cellBounds=cell.getBoundingClientRect();
      const left=p.x-r.left<=r.right-p.x,top=p.y-r.top<=r.bottom-p.y;
      const x=left?r.left:r.right,y=top?r.top:r.bottom;
      const dx=Math.abs(x-p.x),dy=Math.abs(y-p.y);
      if(dx<=9&&dx<dy){
        axis='column';index=Number(cell.dataset.authoredColumn)-(left?1:0);line=x;
      }else if(dy<=Math.min(9,r.height*.28)){
        axis='row';index=Number(cell.parentElement?.dataset.authoredRow)-(top?1:0);line=y;
        if(index<owner.headers){clear();return false;}
      }else{clear();return false;}
    }else{clear();return false;}
    if(active&&active.table===table&&active.axis===axis&&active.index===index){
      active.from=p;
      return true;
    }
    const r=table.getBoundingClientRect(),v=viewport.getBoundingClientRect();
    const right=Math.min(v.left+viewport.clientWidth,r.right),bottom=Math.min(v.top+viewport.clientHeight,r.bottom);
    const left=Math.max(v.left,r.left),top=Math.max(v.top,r.top);
    const column=axis==='column',block=table.parentElement!;
    // Never cover the previous/next block. Long tables use the clear right
    // margin when the top and bottom of the table are both off screen.
    const tools=column?document.getElementById('tag-tools')?.getBoundingClientRect():undefined;
    const free=(y:number)=>!tools||!tools.width||line+16<tools.left||line-16>tools.right||
      y+16<tools.top||y-16>tools.bottom;
    const above=column&&r.top-v.top>=36&&free(r.top-20)&&!block.previousElementSibling?.matches('[data-build-node]');
    const below=column&&!above&&v.top+viewport.clientHeight-r.bottom>=36&&free(r.bottom+20)&&!block.nextElementSibling?.matches('[data-build-node]');
    const lane=block.parentElement;
    const neighbour=lane?.nextElementSibling?.hasAttribute('data-body-column');
    const gripsRight=block.hasAttribute('data-grips-right');
    const outside=r.right+(gripsRight?80:24);
    const limit=v.left+viewport.clientWidth-15;
    let x=above||below?line:outside;
    if(!column&&cellBounds&&(neighbour||gripsRight||outside>limit)){
      const inset=rowInsertX(cellBounds,p.x);
      if(inset===undefined&&neighbour){clear();return false;}
      x=inset??outside;
    }else if(column&&!above&&!below&&neighbour){
      // A long embedded table cannot borrow the neighbouring lane.
      x=r.right-30;
      if(Math.abs(x-p.x)<18)x=r.left+30;
      if(Math.abs(x-p.x)<18||x<r.left+23||x>r.right-23){clear();return false;}
    }
    const y=above?r.top-20:below?r.bottom+20:column?p.y:line;
    if(x<v.left+15||x>v.left+viewport.clientWidth-15||y<v.top+15||y>v.top+viewport.clientHeight-15){
      clear();return false;
    }
    active={table,owner,axis,index,from:p,button:{x,y}};
    const name=column?'คอลัมน์':'แถว';
    button.dataset.axis=axis;button.dataset.index=String(index);
    button.title='เพิ่ม'+name+(index?'หลัง'+name+'ที่ '+index:'ก่อน'+name+'แรก');
    button.setAttribute('aria-label',button.title);
    Object.assign(button.style,{left:x+'px',top:y+'px'});
    Object.assign(guide.style,{left:(column?line:left)+'px',top:(column?top:line)+'px',
      width:(column?2:right-left)+'px',height:(column?bottom-top:2)+'px'});
    guide.hidden=button.hidden=false;
    return true;
  }
  return {move,clear};
}
