import './editor-canvas-drawers.css';

type DrawerKey = 'tree'|'add'|'properties';
type Drawer = {key:DrawerKey; panel:HTMLElement; toggle:HTMLButtonElement};
type Dock = {preferenceKey?:string; paper:HTMLElement; capturePosition:()=>()=>void; focusPaper:()=>void; treeVisibilityChanged:(open:boolean)=>void};

function readPreference(key?:string){
  if(!key)return;
  try{
    const value=JSON.parse(sessionStorage.getItem(key)??'null');
    if((value?.tab==='tree'||value?.tab==='add')&&typeof value.left==='boolean'&&typeof value.right==='boolean'){
      return {tab:value.tab as 'tree'|'add',left:value.left,right:value.right};
    }
  }catch{/* Storage may be disabled, or an older value may not be readable. */}
}

/** Keep the editing surface mounted when opening or closing its tools. */
export function mountCanvasDrawers(stage:HTMLElement, nav:HTMLElement, ruler:HTMLElement, dock:Dock) {
  const fold = nav.querySelector<HTMLButtonElement>('[data-panel="paper"]')!;
  const leftTabs = nav.querySelector<HTMLElement>('#build-left-tabs')!;
  const reopenLeft = nav.querySelector<HTMLButtonElement>('#open-build-left')!;
  const narrow = matchMedia('(max-width:800px)');
  const drawers:Drawer[] = Array.from(nav.querySelectorAll<HTMLButtonElement>('button[data-panel]:not([data-panel="paper"])'), toggle => {
    const key = toggle.dataset.panel as DrawerKey;
    const panel = document.getElementById(toggle.getAttribute('aria-controls')!)!;
    panel.dataset.drawerSide = key === 'properties' ? 'end' : 'start';
    panel.classList.add('canvas-tool-drawer');
    panel.tabIndex = -1;
    toggle.dataset.label = toggle.textContent!.trim();
    const icon = document.createElement('span');
    icon.className = 'drawer-glyph'; icon.setAttribute('aria-hidden','true');
    toggle.prepend(icon);
    if(key!=='properties'){
      toggle.setAttribute('role','tab');
      toggle.removeAttribute('aria-pressed');
      panel.setAttribute('role','tabpanel');
      panel.setAttribute('aria-labelledby',toggle.id);
      panel.removeAttribute('aria-label');
    }
    return {key,panel,toggle};
  });
  const sideTabs=drawers.filter(({key})=>key!=='properties');
  let preferenceKey=dock.preferenceKey;
  const saved=readPreference(preferenceKey);
  let lastLeft:'tree'|'add'=saved?.tab??'tree';
  const order:DrawerKey[]=[];
  if(!narrow.matches){
    if(saved?.left??true)order.push(lastLeft);
    if(saved?.right)order.push('properties');
  }
  let treeOpen=order.includes('tree');

  // Persist explicit choices only. Layout adaptations and programmatic
  // reveals must not change what a reload will restore.
  function remember(){
    if(!preferenceKey||narrow.matches)return;
    try{
      sessionStorage.setItem(preferenceKey,JSON.stringify({
        tab:lastLeft,left:order.includes(lastLeft),right:order.includes('properties')
      }));
    }catch{/* Editing still works without storage. */}
  }
  function bindDraft(key:string){
    preferenceKey=key;
    remember();
  }
  stage.classList.add('canvas-drawer-stage','canvas-docked-stage');
  nav.classList.add('canvas-drawer-controls');
  leftTabs.setAttribute('role','tablist');
  stage.prepend(leftTabs);
  stage.prepend(ruler);
  ruler.prepend(nav);
  fold.setAttribute('aria-controls',drawers.map(d => d.panel.id).join(' '));

  function paint(keepPaperPosition=false) {
    const restore=keepPaperPosition ? undefined : dock.capturePosition();
    const last = order.at(-1);
    const leftOpen=order.some(key=>key!=='properties');
    leftTabs.hidden=!leftOpen;
    reopenLeft.hidden=leftOpen;
    stage.dataset.panel = last ?? 'paper';
    dock.paper.inert=Boolean(last)&&narrow.matches;
    for(const {key,panel,toggle} of drawers) {
      const open = order.includes(key);
      panel.inert = !open;
      panel.toggleAttribute('data-drawer-open',open);
      if(key==='properties'){
        const label=(open?'พับ':'เปิด')+'แผง'+toggle.dataset.label;
        toggle.setAttribute('aria-label',label);
        toggle.title=label;
        toggle.setAttribute('aria-pressed',String(open));
        toggle.setAttribute('aria-expanded',String(open));
      }else{
        toggle.setAttribute('aria-selected',String(open));
        toggle.tabIndex=open?0:-1;
      }
    }
    const closeLabel = narrow.matches ? 'กลับกระดาษ' : 'เต็มพื้นที่กระดาษ';
    fold.textContent = narrow.matches ? 'กลับกระดาษ' : 'เต็มพื้นที่';
    nav.toggleAttribute('data-has-open',Boolean(last));
    nav.dataset.closeSide = (last === 'properties' && order.length === 1) ? 'end' : 'start';
    fold.setAttribute('aria-label',closeLabel);
    fold.setAttribute('title',closeLabel);
    fold.setAttribute('aria-pressed',String(!last));
    const wasOpen=treeOpen;
    treeOpen=order.includes('tree');
    restore?.();
    if(wasOpen!==treeOpen)dock.treeVisibilityChanged(treeOpen);
  }
  function close(key:DrawerKey, restore=false) {
    const entry = drawers.find(d=>d.key===key);
    const i = order.indexOf(key);
    if(!entry || i<0) return;
    const focusInside=entry.panel.contains(document.activeElement)||entry.toggle===document.activeElement;
    order.splice(i,1);
    paint();
    if(restore||focusInside)(key==='properties'?entry.toggle:reopenLeft).focus({preventScroll:true});
  }
  function open(key:DrawerKey, keyboard=false) {
    const entry = drawers.find(d=>d.key===key);
    if(!entry || entry.panel.hidden || entry.toggle.hidden || key==='add'&&narrow.matches) return;
    const swappingLeftTab=!narrow.matches&&key!=='properties'&&order.some(open=>open!=='properties'&&open!==key);
    if(narrow.matches) order.splice(0);
    else for(const other of drawers){
      if(other.panel.dataset.drawerSide!==entry.panel.dataset.drawerSide)continue;
      const i=order.indexOf(other.key);
      if(i>=0)order.splice(i,1);
    }
    if(key!=='properties')lastLeft=key;
    order.push(key);paint(swappingLeftTab);
    if(keyboard)entry.panel.focus({preventScroll:true});
  }
  function closeAll(restore=false) {
    const last=order.at(-1);
    const active=document.activeElement;
    const focusInLeft=leftTabs.contains(active)||sideTabs.some(tab=>tab.panel.contains(active));
    const focusInProperties=drawers.some(d=>d.key==='properties'&&d.panel.contains(active));
    order.splice(0);paint();
    if(restore&&narrow.matches)dock.focusPaper();
    else if(focusInLeft||restore&&last&&last!=='properties')reopenLeft.focus({preventScroll:true});
    else if(focusInProperties||restore&&last==='properties'){
      drawers.find(d=>d.key==='properties')?.toggle.focus({preventScroll:true});
    }
  }
  const editing=()=>dock.paper.contains(document.activeElement)&&(document.activeElement as HTMLElement)?.isContentEditable;
  for(const control of [fold,reopenLeft,...drawers.map(d=>d.toggle)]){
    control.addEventListener('mousedown',event=>{
      if(event.button===0&&!narrow.matches&&editing())event.preventDefault();
    });
  }
  for(const {key,toggle} of drawers){
    toggle.onclick=event=>{
      if(order.includes(key)){
        if(key==='properties')close(key);
      }else open(key,key==='properties'&&event.detail===0);
      remember();
    };
  }
  leftTabs.addEventListener('keydown',event=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
    const visible=sideTabs.filter(tab=>!tab.toggle.hidden&&!tab.panel.hidden);
    const index=visible.findIndex(tab=>tab.toggle===event.target);
    if(index<0)return;
    let next=0;
    if(event.key==='End')next=visible.length-1;
    else if(event.key!=='Home'){
      next=(index+(event.key==='ArrowRight'?1:-1)+visible.length)%visible.length;
    }
    event.preventDefault();
    const target=visible[next];
    if(target!==visible[index]){open(target.key);remember();}
    target.toggle.focus({preventScroll:true});
  });
  reopenLeft.onclick=()=>{
    const target=sideTabs.find(tab=>tab.key===lastLeft&&!tab.toggle.hidden&&!tab.panel.hidden)
      ??sideTabs.find(tab=>tab.key==='tree')!;
    open(target.key);remember();
    if(!editing())target.toggle.focus({preventScroll:true});
  };
  fold.onclick = () => {if(order.length)closeAll();remember();if(!editing())dock.focusPaper();};
  narrow.addEventListener('change',() => {
    if(narrow.matches && order.includes('add')){
      closeAll(true);
      return;
    }
    if(!narrow.matches || order.length<2){paint();return;}
    const active=drawers.find(d=>d.panel.contains(document.activeElement));
    open(active?.key ?? order[order.length-1]);
  });
  document.addEventListener('keydown',event => {
    if(event.key!=='Escape'||event.defaultPrevented||event.isComposing||!order.length||!stage.getClientRects().length)return;
    const target=event.target instanceof Element?event.target:null;
    if(target?.closest('input,textarea,select,[contenteditable=true],dialog,[role=menu],details[open] > summary') ||
      document.querySelector('dialog[open],:popover-open,[data-paper-context]:not([hidden]),.paper-literal-actions:not([hidden]),.node-layer-menu:not([hidden]),.node-tools.moving'))return;
    if(narrow.matches) closeAll(true);
    else {
      const active=drawers.find(d=>d.panel.contains(target)||d.toggle===target);
      close(active&&order.includes(active.key)?active.key:order[order.length-1],true);
    }
    remember();
    event.preventDefault();
  });
  paint(true);
  return {open,close,closeAll,bindDraft,get treeOpen(){return treeOpen;}};
}
