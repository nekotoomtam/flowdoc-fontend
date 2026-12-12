import type { Change, Ref } from './editor-structure';

type Tool = 'text' | 'column';
type Side = 'before' | 'after';
type Placement = { cell: HTMLTableCellElement } & (
  { tool: 'text'; change: Change; top: number } |
  { tool: 'column'; change: Change; side: Side }
);
type Hooks = {
  enabled: () => boolean;
  start: () => boolean;
  textTarget: (key: string) => { ref: Ref; childIds: readonly string[] } | undefined;
  columnTarget: (key: string) => Ref | undefined;
  place: (change: Change) => void;
};

function makeGuide(id: string) {
  const guide = document.createElement('span');
  guide.id = guide.className = id;
  guide.setAttribute('aria-hidden', 'true');
  return guide;
}

export function mountCellAdd(paper: HTMLElement, panel: HTMLElement, tiles: Record<Tool, HTMLButtonElement>, hooks: Hooks) {
  const viewport = paper.parentElement!;
  const guides = { text: makeGuide('cell-text-drop-guide'), column: makeGuide('table-column-drop-guide') };
  const tools = ['text', 'column'] as const;
  let mode: { tool: Tool; method: 'drag' | 'pick' } | undefined;
  let point: { x: number; y: number } | undefined;

  function setMode(next?: typeof mode) {
    mode = next;
    point = undefined;
    for (const tool of tools) {
      guides[tool].remove();
      tiles[tool].setAttribute('aria-pressed', String(tool === mode?.tool));
    }
    paper.toggleAttribute('data-placing-cell', Boolean(mode));
    paper.toggleAttribute('data-placing-cell-text', mode?.tool === 'text');
  }

  function placement(hit: Element | null, x: number, y: number): Placement | undefined {
    if (!mode || !hooks.enabled()) return;
    const cell = hit?.closest<HTMLTableCellElement>('td[data-build-cell]');
    if (!cell || !paper.contains(cell)) return;
    const key = cell.dataset.buildCell!;
    const bounds = cell.getBoundingClientRect();
    if (mode.tool === 'column') {
      if (!Number.isFinite(x)) return;
      const left = x - bounds.left, right = bounds.right - x;
      if (left < 0 || right < 0 || Math.min(left, right) > Math.min(18, bounds.width / 3)) return;
      const at = hooks.columnTarget(key);
      if (!at) return;
      const side = left <= right ? 'before' : 'after';
      return { cell, tool: 'column', side, change: { kind: 'table-insert-column', at, side } };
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

  function draw(target?: Placement) {
    if (!target) {
      if (mode) guides[mode.tool].remove();
      return;
    }
    const guide = guides[target.tool];
    if (target.tool === 'text') {
      guide.style.insetInline = target.cell.style.paddingLeft + ' ' + target.cell.style.paddingRight;
      guide.style.top = target.top + 'px';
    } else {
      guide.dataset.side = target.side;
    }
    if (guide.parentElement !== target.cell) target.cell.append(guide);
  }

  function refreshGuide() {
    if (!point) return;
    const target = placement(document.elementFromPoint(point.x, point.y), point.x, point.y);
    draw(target);
    return target;
  }

  function update(event: MouseEvent) {
    point = { x: event.clientX, y: event.clientY };
    return refreshGuide();
  }

  function place(target: Placement) {
    setMode();
    hooks.place(target.change);
  }

  for (const tool of tools) {
    const tile = tiles[tool];
    tile.addEventListener('dragstart', event => {
      if (!hooks.enabled() || !event.dataTransfer || !hooks.start()) {
        event.preventDefault();
        return;
      }
      setMode({tool, method:'drag'});
      event.dataTransfer.effectAllowed = 'copy';
      event.dataTransfer.setData('application/x-flowdoc-cell-' + tool, tool === 'text' ? 'text-block' : 'column');
    });
    tile.addEventListener('dragend', () => setMode());
    tile.addEventListener('click', () => {
      if (mode?.tool === tool) setMode();
      else if (hooks.enabled() && hooks.start()) {
        setMode({tool, method:'pick'});
        if (tool === 'text') viewport.focus({ preventScroll: true });
      }
    });
  }
  paper.addEventListener('dragover', event => {
    if (mode?.method !== 'drag') return;
    const target = update(event);
    if (target && event.dataTransfer) {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    }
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
    else setMode();
  });

  paper.addEventListener('pointermove', event => { if (mode?.method === 'pick') update(event); });
  paper.addEventListener('pointerleave', () => { if (mode?.method === 'pick') clearPoint(); });
  paper.addEventListener('focusin', event => {
    if (mode?.method !== 'pick' || mode.tool !== 'text' || !(event.target instanceof Element)) return;
    point = undefined;
    draw(placement(event.target, Infinity, Infinity));
  });
  paper.addEventListener('mousedown', event => {
    if (mode?.method === 'pick' && event.button === 0) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, true);
  paper.addEventListener('click', event => {
    if (mode?.method !== 'pick' || !(event.target instanceof Element)) return;
    const target = event.detail ? update(event) : placement(event.target, Infinity, Infinity);
    event.preventDefault();
    event.stopImmediatePropagation();
    if (target) place(target);
    else setMode();
  }, true);
  document.addEventListener('keydown', event => {
    if (!mode || event.key !== 'Escape') return;
    const tile = tiles[mode.tool];
    event.preventDefault();
    event.stopPropagation();
    setMode();
    tile.focus({ preventScroll: true });
  }, true);
  document.addEventListener('pointerdown', event => {
    if (mode?.method === 'pick' && event.target instanceof Node && !paper.contains(event.target) && !panel.contains(event.target)) setMode();
  });
  viewport.addEventListener('scroll', refreshGuide, { passive: true });
  window.addEventListener('resize', refreshGuide, { passive: true });
  window.addEventListener('blur', () => setMode());
  const visibility = new MutationObserver(() => { if (mode && !hooks.enabled()) setMode(); });
  visibility.observe(paper, { attributeFilter: ['hidden'] });
  visibility.observe(panel, { attributeFilter: ['inert', 'hidden'] });
  return { cancel: () => setMode(), refreshGuide };
}
