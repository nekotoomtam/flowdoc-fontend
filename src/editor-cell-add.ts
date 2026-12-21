import type { Change, Ref } from './editor-structure';
import { mountInsertPoints, type Position } from './editor-insert-points';

const blockTools = ['image', 'table', 'two-columns', 'page-break', 'line'] as const;
type BlockTool = typeof blockTools[number];
type Tool = 'text' | 'column' | BlockTool;
type Side = 'before' | 'after';
type Placement = { tool: BlockTool|'text'; at: Ref; position?: Position; line: { left: number; right: number; top: number } } | ({ cell: HTMLElement } & (
  { tool: 'text'; change: Change; top: number } |
  { tool: 'column'; change: Change; side: Side }
));
type ColumnTarget = { at: Ref; label: string } | { reason: string };
type ColumnCandidate = { cell: HTMLTableCellElement; target: ColumnTarget };
type PlacementNotice = {
  group: HTMLElement;
  label: HTMLElement;
  result: HTMLElement;
  hint: HTMLElement;
  cancel: HTMLButtonElement;
  dismiss: HTMLButtonElement;
};
type Hooks = {
  paperEnabled: () => boolean;
  layoutLabel?: () => string;
  layoutPresets: () => HTMLSelectElement | undefined;
  enabled: () => boolean;
  start: () => boolean;
  textTarget: (key: string) => { ref: Ref; childIds: readonly string[] } | undefined;
  columnTarget: (key: string) => ColumnTarget;
  blockTarget: (key: string, tool: BlockTool|'text-block', position?: Position) => Ref | undefined;
  placeBlock: (tool: BlockTool|'text-block', at: Ref, position?: Position, weights?: number[]) => void;
  place: (change: Change) => void;
  feedback?: (tool?: Tool, at?: Ref, position?: Position['side'], anchor?: string, ownerKey?: string) => void;
};

function makeGuide(id: string) {
  const guide = document.createElement('span');
  guide.id = guide.className = id;
  guide.setAttribute('aria-hidden', 'true');
  return guide;
}

export function mountCellAdd(paper: HTMLElement, panel: HTMLElement, tiles: Record<Tool, HTMLButtonElement>,
    notice: PlacementNotice, hooks: Hooks) {
  const viewport = paper.parentElement!;
  const guides = { text: makeGuide('cell-text-drop-guide'), column: makeGuide('table-column-drop-guide') };
  const blockGuide = makeGuide('block-add-guide');
  const tools = ['text', 'column', ...blockTools] as const;
  const labels: Record<Tool, string> = {
    text: 'ข้อความ', column: 'คอลัมน์', image: 'รูปภาพ', table: 'ตาราง',
    'two-columns': 'ตารางไร้เส้น 50/50', 'page-break': 'ตัวแบ่งหน้า', line: 'เส้น',
  };
  let mode: { tool: Tool; method: 'drag' | 'pick' } | undefined;
  let point: { x: number; y: number } | undefined;
  const points=mountInsertPoints(paper,{
    enabled:hooks.paperEnabled,
    layoutPresets:hooks.layoutPresets,
    label:tool=>tool==='two-columns'&&hooks.layoutLabel?hooks.layoutLabel():labels[tool],
    allowed({key,owner,position},tool){
      if(tool==='column')return 'at' in hooks.columnTarget(key);
      if(tool==='text'&&owner.matches('td,[data-body-column]')){
        const target=hooks.textTarget(key);
        if(!target)return false;
        const nodes=owner.querySelectorAll<HTMLElement>(':scope > [data-build-node]');
        if(nodes.length!==target.childIds.length||target.childIds.some((id,i)=>nodes[i].dataset.buildNode!==id))return false;
      }
      return !!hooks.blockTarget(key,tool==='text'?'text-block':tool,position);
    },
    commit({owner,key,position,edge},tool,menu,weights){
      if(!hooks.paperEnabled()||!paper.contains(owner))return;
      if(menu&&!hooks.start())return;
      if(!menu&&(!hooks.enabled()||mode?.tool!==tool))return;
      if(tool==='column'){
        const target=hooks.columnTarget(key);
        if(edge&&'at' in target){setMode();hooks.place({kind:'table-insert-column',at:target.at,side:edge});}
        return;
      }
      const type=tool==='text'?'text-block':tool;
      const at=hooks.blockTarget(key,type,position);
      if(!at)return;
      setMode();
      viewport.focus({preventScroll:true});
      hooks.placeBlock(type,at,position,weights);
    }
  });

  function setNotice(text = '', cell?: HTMLTableCellElement, blocked = false) {
    if (notice.result.textContent !== text) notice.result.textContent = text;
    notice.group.hidden = !mode && !text;
    notice.dismiss.hidden = Boolean(mode) || !text;
    notice.cancel.hidden = !mode;
    notice.hint.hidden = !cell || !text;
    if (!cell || !text) return;
    if (notice.hint.textContent !== text) notice.hint.textContent = text;
    notice.hint.toggleAttribute('data-blocked', blocked);
    const rect = cell.getBoundingClientRect(), view = viewport.getBoundingClientRect();
    const left = Math.min(Math.max(view.left + 4, rect.left), view.right - notice.hint.offsetWidth - 4);
    const below = rect.bottom + 4;
    notice.hint.style.left = Math.max(4, left) + 'px';
    notice.hint.style.top = Math.max(view.top + 4,
      below + notice.hint.offsetHeight <= view.bottom ? below : rect.top - notice.hint.offsetHeight - 4) + 'px';
  }

  function setMode(next?: typeof mode, result = '', keyboard=false) {
    mode = next;
    point = undefined;
    blockGuide.remove();
    guides.text.remove();
    guides.column.remove();
    for (const tool of tools) {
      tiles[tool].setAttribute('aria-pressed', String(tool === mode?.tool));
    }
    paper.toggleAttribute('data-placing-cell', Boolean(mode));
    paper.toggleAttribute('data-placing-cell-text', mode?.tool === 'text');
    hooks.feedback?.(mode?.tool);
    notice.label.textContent = mode ? 'กำลังวาง · ' + (mode.tool==='two-columns'&&hooks.layoutLabel?hooks.layoutLabel():labels[mode.tool]) : '';
    setNotice(result);
    if(mode)points.sync(mode,keyboard);
    else points.clear();
  }

  function columnCandidate(hit: Element | null): ColumnCandidate | undefined {
    if (mode?.tool !== 'column' || !hooks.enabled()) return;
    const cell = hit?.closest<HTMLTableCellElement>('td[data-build-cell]');
    if (cell && paper.contains(cell)) return {cell, target: hooks.columnTarget(cell.dataset.buildCell!)};
  }

  function placement(hit: Element | null, x: number, y: number, candidate?: ColumnCandidate): Placement | undefined {
    if (!mode || !hooks.enabled()) return;
    const inCell = hit?.closest('td[data-build-cell],[data-body-column]');
    if (mode.tool !== 'column' && !(mode.tool === 'text' && inCell)) {
      const owner = hit?.closest<HTMLElement>('[data-add-owner],td[data-build-cell]');
      const key = owner?.dataset.addOwner ?? owner?.dataset.buildCell;
      if (!owner || !key || !paper.contains(owner)) return;
      const box = owner.getBoundingClientRect();
      const style = getComputedStyle(owner);
      const inset = (value: string) => Number.parseFloat(value) || 0;
      const children = [...owner.querySelectorAll<HTMLElement>(':scope > [data-build-node]')];
      const next = children.find(child => {
        const bounds = child.getBoundingClientRect();
        return y < (bounds.top + bounds.bottom) / 2;
      });
      const anchor = next ?? children.at(-1);
      const position = anchor ? { anchor: anchor.dataset.buildNode!, side: next ? 'before' as const : 'after' as const } : undefined;
      const at = hooks.blockTarget(key, mode.tool === 'text' ? 'text-block' : mode.tool, position);
      if (!at) return;
      const bounds = anchor?.getBoundingClientRect();
      const view = viewport.getBoundingClientRect();
      const left = Math.max(view.left, box.left + inset(style.borderLeftWidth) + inset(style.paddingLeft));
      const right = Math.min(view.right, box.right - inset(style.borderRightWidth) - inset(style.paddingRight));
      const top = bounds ? (next ? bounds.top : bounds.bottom) : box.top + inset(style.paddingTop);
      if (right <= left || top < view.top || top > view.bottom) return;
      return {tool: mode.tool, at, position, line: {left, right, top}};
    }
    const cell = hit?.closest<HTMLElement>(mode.tool==='text'?'td[data-build-cell],[data-body-column]':'td[data-build-cell]');
    if (!cell || !paper.contains(cell)) return;
    const key = cell.dataset.bodyColumn ?? cell.dataset.buildCell!;
    const bounds = cell.getBoundingClientRect();
    if (mode.tool === 'column') {
      if (!candidate || !('at' in candidate.target) || !Number.isFinite(x)) return;
      const left = x - bounds.left, right = bounds.right - x;
      if (left < 0 || right < 0 || Math.min(left, right) > Math.min(18, bounds.width / 3)) return;
      const side = left <= right ? 'before' : 'after';
      return { cell, tool: 'column', side, change: { kind: 'table-insert-column', at: candidate.target.at, side } };
    }

    const target = hooks.textTarget(key);
    if (!target) return;
    const content = [...cell.querySelectorAll<HTMLElement>(':scope > [data-build-node]')];
    if (content.length !== target.childIds.length ||
        content.some((block, index) => block.dataset.buildNode !== target.childIds[index])) return;
    let top = bounds.top + cell.clientTop + parseFloat(getComputedStyle(cell).paddingTop);
    const change: Change = { kind: 'node', at: target.ref, type: 'text-block' };
    if (content.length) {
      const blocks = content.map(block => ({ id: block.dataset.buildNode!, box: block.getBoundingClientRect() }));
      const next = blocks.find(({ box }) => y < (box.top + box.bottom) / 2);
      const anchor = next ?? blocks[blocks.length - 1];
      change.position = { anchor: anchor.id, side: next ? 'before' : 'after' };
      top = next ? anchor.box.top : anchor.box.bottom;
    }
    return { cell, tool: 'text', change, top: top - bounds.top - cell.clientTop };
  }

  function draw(target?: Placement, hit?: Element|null, candidate?: ColumnCandidate) {
    points.highlight(target&&'line' in target?target.line.top:undefined);
    if(target){
      if('line' in target)hooks.feedback?.(target.tool,target.at,target.position?.side,target.position?.anchor);
      else if(target.change.kind==='node')hooks.feedback?.(target.tool,target.change.at,
        target.change.position?.side,target.change.position?.anchor);
      else if(target.change.kind==='table-insert-column')hooks.feedback?.(target.tool,target.change.at,target.change.side);
    }else if(mode){
      const owner=hit?.closest<HTMLElement>('[data-add-owner],td[data-build-cell]');
      hooks.feedback?.(mode.tool,undefined,undefined,undefined,owner?.dataset.addOwner??owner?.dataset.buildCell);
    }
    if (candidate && !target) {
      const reason = 'reason' in candidate.target ? candidate.target.reason : undefined;
      setNotice(reason ?? 'ชี้ขอบซ้ายหรือขวาของเซลล์', candidate.cell, Boolean(reason));
    } else if (target?.tool === 'column' && candidate && 'label' in candidate.target) {
      setNotice('แทรก' + (target.side === 'before' ? 'ก่อน' : 'หลัง') + candidate.target.label);
    } else setNotice();
    if (!target) {
      blockGuide.remove();
      guides.text.remove();
      guides.column.remove();
      return;
    }
    if ('line' in target) {
      const {left, right, top} = target.line;
      guides.text.remove();
      Object.assign(blockGuide.style, {left: left + 'px', width: (right - left) + 'px', top: top + 'px'});
      if (!blockGuide.isConnected) document.body.append(blockGuide);
      return;
    }
    blockGuide.remove();
    const guide = guides[target.tool];
    if (target.tool === 'text') {
      guide.style.insetInline = (target.cell.style.paddingLeft || '0') + ' ' + (target.cell.style.paddingRight || '0');
      guide.style.top = target.top + 'px';
    } else {
      guide.dataset.side = target.side;
    }
    if (guide.parentElement !== target.cell) target.cell.append(guide);
  }

  function refreshGuide() {
    if (!point) return;
    const hit = document.elementFromPoint(point.x, point.y);
    const candidate = columnCandidate(hit);
    const target = placement(hit, point.x, point.y, candidate);
    draw(target, hit, candidate);
    return target;
  }

  function update(event: MouseEvent) {
    point = { x: event.clientX, y: event.clientY };
    return refreshGuide();
  }

  function place(target: Placement) {
    setMode();
    if ('line' in target) hooks.placeBlock(target.tool === 'text' ? 'text-block' : target.tool, target.at, target.position);
    else hooks.place(target.change);
  }

  for (const tool of tools) {
    const tile = tiles[tool];
    // The compact table handle and body layout tools share pointer capture.
    // Other tiles keep their native drag events. Both paths use placement().
    let press: {id:number; x:number; y:number} | undefined;
    let dragged = false;
    tile.addEventListener('pointerdown', event => {
      if (tile.draggable || !event.isPrimary || event.button !== 0 || !hooks.enabled()) return;
      press = {id:event.pointerId, x:event.clientX, y:event.clientY};
      dragged = false;
      tile.setPointerCapture(event.pointerId);
    });
    tile.addEventListener('pointermove', event => {
      if (press?.id !== event.pointerId) return;
      if (!dragged) {
        if (Math.hypot(event.clientX-press.x,event.clientY-press.y)<5) return;
        dragged = true;
        if (!hooks.enabled() || !hooks.start()) return;
        setMode({tool, method:'drag'});
      }
      if (mode?.method==='drag') update(event);
    });
    tile.addEventListener('pointerup', event => {
      if (press?.id !== event.pointerId) return;
      press = undefined;
      if (!dragged || mode?.method!=='drag') return;
      const target = update(event);
      if (target) place(target);
      else setMode(undefined,notice.result.textContent??'');
    });
    tile.addEventListener('lostpointercapture', event => {
      if (press?.id !== event.pointerId) return;
      press = undefined;
      if (dragged && mode?.method==='drag') setMode();
    });
    tile.addEventListener('dragstart', event => {
      if (!hooks.enabled() || !event.dataTransfer || !hooks.start()) {
        event.preventDefault();
        return;
      }
      setMode({tool, method:'drag'});
      event.dataTransfer.effectAllowed = 'copy';
      event.dataTransfer.setData('application/x-flowdoc-cell-' + tool, tool === 'text' ? 'text-block' : tool);
    });
    tile.addEventListener('dragend', event => {
      if (mode?.method !== 'drag') return;
      const hit = document.elementFromPoint(event.clientX, event.clientY);
      const candidate = columnCandidate(hit);
      const reason = candidate && 'reason' in candidate.target ? candidate.target.reason : '';
      setMode(undefined, reason);
    });
    tile.addEventListener('click', event => {
      if (dragged && event.detail) return;
      if (mode?.tool === tool) setMode();
      else if (hooks.enabled() && hooks.start()) {
        if (tool !== 'column') viewport.focus({ preventScroll: true });
        setMode({tool, method:'pick'},'',!event.detail);
      }
    });
  }
  paper.addEventListener('dragover', event => {
    if (mode?.method !== 'drag') return;
    const target = update(event);
    if (target && event.dataTransfer) {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    } else if (event.dataTransfer) event.dataTransfer.dropEffect = 'none';
  });
  function clearPoint() {
    point = undefined;
    draw();
  }
  paper.addEventListener('dragleave', event => {
    if (mode?.method === 'drag' && !(event.relatedTarget instanceof Node && paper.contains(event.relatedTarget))) clearPoint();
  });
  paper.addEventListener('drop', event => {
    if (mode?.method !== 'drag') return;
    event.preventDefault();
    const target = update(event);
    if (target) place(target);
    else setMode(undefined, mode.tool === 'column' ? notice.result.textContent ?? '' : '');
  });

  paper.addEventListener('pointermove', event => { if (mode?.method === 'pick') update(event); });
  paper.addEventListener('pointerleave', () => { if (mode?.method === 'pick') clearPoint(); });
  paper.addEventListener('pointercancel', () => { if (mode?.method === 'pick') cancelAndFocus(); });
  paper.addEventListener('focusin', event => {
    if (mode?.method !== 'pick' || mode.tool === 'column' || !(event.target instanceof Element)) return;
    point = undefined;
    draw(placement(event.target, Infinity, Infinity), event.target);
  });
  paper.addEventListener('mousedown', event => {
    if (mode?.method === 'pick' && event.button === 0) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, true);
  paper.addEventListener('click', event => {
    if (mode?.method !== 'pick' || !(event.target instanceof Element)) return;
    const candidate = event.detail ? undefined : columnCandidate(event.target);
    const target = event.detail ? update(event) : placement(event.target, Infinity, Infinity, candidate);
    event.preventDefault();
    event.stopImmediatePropagation();
    if (target) place(target);
    else if (mode.tool === 'column') {
      if (!event.detail) draw(undefined, event.target, candidate);
      if (!notice.result.textContent) setNotice('เลือกขอบเซลล์เพื่อวางคอลัมน์');
    } else {
      setNotice('วางตรงนี้ไม่ได้ · เลือกจุด + ที่แสดงบนกระดาษ');
    }
  }, true);
  function cancelAndFocus() {
    const tile = mode && tiles[mode.tool];
    setMode();
    tile?.focus({ preventScroll: true });
  }
  notice.cancel.addEventListener('click', cancelAndFocus);
  notice.dismiss.addEventListener('click', () => setMode());
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || (!mode && notice.group.hidden)) return;
    event.preventDefault();
    event.stopPropagation();
    cancelAndFocus();
  }, true);
  document.addEventListener('pointerdown', event => {
    if (!(event.target instanceof Node) || notice.group.contains(event.target) || points.inside(event.target)) return;
    if (!mode && !notice.group.hidden) setMode();
    else if (mode?.method === 'pick' && !paper.contains(event.target) && !panel.contains(event.target)) setMode();
  });
  viewport.addEventListener('scroll', refreshGuide, { passive: true });
  window.addEventListener('scroll', refreshGuide, { passive: true });
  window.addEventListener('resize', refreshGuide, { passive: true });
  window.addEventListener('blur', () => setMode());
  const visibility = new MutationObserver(() => { if (mode && !hooks.enabled()) setMode(); else points.schedule(); });
  visibility.observe(paper, { attributeFilter: ['hidden'] });
  visibility.observe(panel, { attributeFilter: ['inert', 'hidden'] });
  return { cancel: () => setMode(), refreshGuide, openLayouts:points.openLayouts, refreshPoints:points.schedule, refreshColumns:points.refreshColumns };
}
