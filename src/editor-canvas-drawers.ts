import './editor-canvas-drawers.css';

type DrawerKey = 'tree'|'add'|'properties';
type Drawer = {key:DrawerKey; panel:HTMLElement; toggle:HTMLButtonElement};
type Dock = {paper:HTMLElement; capturePosition:()=>()=>void; focusPaper:()=>void};

/** Keep the editing surface mounted when opening or closing its tools. */
export function mountCanvasDrawers(stage:HTMLElement, nav:HTMLElement, ruler:HTMLElement, dock:Dock) {
  const fold = nav.querySelector<HTMLButtonElement>('[data-panel="paper"]')!;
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
    return {key,panel,toggle};
  });
  const order:DrawerKey[] = narrow.matches ? [] : ['tree'];
  stage.classList.add('canvas-drawer-stage','canvas-docked-stage');
  nav.classList.add('canvas-drawer-controls');
  stage.prepend(ruler);
  ruler.prepend(nav);
  fold.setAttribute('aria-controls',drawers.map(d => d.panel.id).join(' '));

  function paint(initial=false) {
    const restore=initial ? undefined : dock.capturePosition();
    const last = order.at(-1);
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
      }
      toggle.setAttribute('aria-pressed',String(open));
      toggle.setAttribute('aria-expanded',String(open));
    }
    const closeLabel = narrow.matches ? 'กลับกระดาษ' : 'เต็มพื้นที่กระดาษ';
    fold.textContent = narrow.matches ? 'กลับกระดาษ' : 'เต็มพื้นที่';
    nav.toggleAttribute('data-has-open',Boolean(last));
    nav.dataset.closeSide = (last === 'properties' && order.length === 1) ? 'end' : 'start';
    fold.setAttribute('aria-label',closeLabel);
    fold.setAttribute('title',closeLabel);
    fold.setAttribute('aria-pressed',String(!last));
    restore?.();
  }
  function close(key:DrawerKey, restore=false) {
    const entry = drawers.find(d=>d.key===key);
    const i = order.indexOf(key);
    if(!entry || i<0) return;
    const focusInside = entry.panel.contains(document.activeElement);
    order.splice(i,1);
    paint();
    if(restore || focusInside) entry.toggle.focus({preventScroll:true});
  }
  function open(key:DrawerKey, keyboard=false) {
    const entry = drawers.find(d=>d.key===key);
    if(!entry || entry.panel.hidden || entry.toggle.hidden || key==='add'&&narrow.matches) return;
    if(narrow.matches) order.splice(0);
    else for(const other of drawers){
      if(other.panel.dataset.drawerSide!==entry.panel.dataset.drawerSide)continue;
      const i=order.indexOf(other.key);
      if(i>=0)order.splice(i,1);
    }
    order.push(key);paint();
    if(keyboard) entry.panel.focus({preventScroll:true});
  }
  function closeAll(restore=false) {
    const last=order.at(-1);
    const focusInDrawer=drawers.some(d=>d.panel.contains(document.activeElement));
    order.splice(0);paint();
    if(restore && narrow.matches) dock.focusPaper();
    else if(last && (restore || focusInDrawer)) drawers.find(d=>d.key===last)?.toggle.focus({preventScroll:true});
  }
  for(const {key,toggle} of drawers) {
    toggle.onclick = event => {
      if(order.includes(key)){
        if(key==='properties')close(key);
        else if(event.detail===0)drawers.find(d=>d.key===key)?.panel.focus({preventScroll:true});
      }else open(key,event.detail===0);
    };
  }
  fold.onclick = () => {if(order.length)closeAll();dock.focusPaper();};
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
      document.querySelector('dialog[open],[data-paper-context]:not([hidden]),.paper-literal-actions:not([hidden]),.node-layer-menu:not([hidden]),.node-tools.moving'))return;
    if(narrow.matches) closeAll(true);
    else {
      const active=drawers.find(d=>d.panel.contains(target)||d.toggle===target);
      close(active&&order.includes(active.key)?active.key:order[order.length-1],true);
    }
    event.preventDefault();
  });
  paint(true);
  return {open,close,closeAll};
}
