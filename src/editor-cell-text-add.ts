import type { Change, Ref } from './editor-structure';

type Target = { ref: Ref; childIds: readonly string[] };
type Placement = { cell: HTMLTableCellElement; change: Change; top: number };
type Hooks = {
  enabled: () => boolean;
  start: () => boolean;
  target: (key: string) => Target | undefined;
  place: (change: Change) => void;
};

export function mountCellTextAdd(paper: HTMLElement, panel: HTMLElement, tile: HTMLButtonElement, hooks: Hooks) {
  const viewport = paper.parentElement!;
  const guide = document.createElement('span');
  guide.id = 'cell-text-drop-guide';
  guide.className = 'cell-text-drop-guide';
  guide.setAttribute('aria-hidden', 'true');
  let mode: 'drag' | 'pick' | undefined;
  let point: { x: number; y: number } | undefined;

  function setMode(next?: typeof mode) {
    mode = next;
    point = undefined;
    guide.remove();
    tile.setAttribute('aria-pressed', String(Boolean(mode)));
    paper.toggleAttribute('data-placing-cell-text', Boolean(mode));
  }

  function placement(hit: Element | null, y: number): Placement | undefined {
    if (!mode || !hooks.enabled()) return;
    const cell = hit?.closest<HTMLTableCellElement>('td[data-build-cell]');
    if (!cell || !paper.contains(cell)) return;
    const target = hooks.target(cell.dataset.buildCell!);
    if (!target) return;
    const content = [...cell.querySelectorAll<HTMLElement>(':scope > [data-build-node]')];
    if (content.length !== target.childIds.length ||
        content.some((block, index) => block.dataset.buildNode !== target.childIds[index])) return;

    const cellBox = cell.getBoundingClientRect();
    const style = getComputedStyle(cell);
    let top = cellBox.top + cell.clientTop + parseFloat(style.paddingTop);
    const change: Change = { kind: 'node', at: target.ref, type: 'text-block' };
    if (content.length) {
      const blocks = content.map(block => ({ id: block.dataset.buildNode!, box: block.getBoundingClientRect() }));
      const next = blocks.find(({ box }) => y < (box.top + box.bottom) / 2);
      const anchor = next ?? blocks[blocks.length - 1];
      change.position = { anchor: anchor.id, side: next ? 'before' : 'after' };
      top = next ? anchor.box.top : anchor.box.bottom;
    }
    return { cell, change, top: top - cellBox.top - cell.clientTop };
  }

  function draw(target?: Placement) {
    if (!target) {
      guide.remove();
      return;
    }
    guide.style.insetInline = target.cell.style.paddingLeft + ' ' + target.cell.style.paddingRight;
    guide.style.top = target.top + 'px';
    if (guide.parentElement !== target.cell) target.cell.append(guide);
  }

  function update(event: MouseEvent) {
    point = { x: event.clientX, y: event.clientY };
    const target = placement(document.elementFromPoint(point.x, point.y), point.y);
    draw(target);
    return target;
  }

  function refreshGuide() {
    if (point) draw(placement(document.elementFromPoint(point.x, point.y), point.y));
  }

  function place(target: Placement) {
    setMode();
    hooks.place(target.change);
  }

  tile.addEventListener('dragstart', event => {
    if (!hooks.enabled() || !event.dataTransfer || !hooks.start()) {
      event.preventDefault();
      return;
    }
    setMode('drag');
    event.dataTransfer.effectAllowed = 'copy';
    event.dataTransfer.setData('application/x-flowdoc-cell-text', 'text-block');
  });
  tile.addEventListener('dragend', () => setMode());
  paper.addEventListener('dragover', event => {
    if (mode !== 'drag') return;
    const target = update(event);
    if (target && event.dataTransfer) {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    }
  });
  paper.addEventListener('dragleave', event => {
    if (mode === 'drag' && !(event.relatedTarget instanceof Node && paper.contains(event.relatedTarget))) {
      point = undefined;
      draw();
    }
  });
  paper.addEventListener('drop', event => {
    if (mode !== 'drag') return;
    event.preventDefault();
    const target = update(event);
    if (target) place(target);
    else setMode();
  });

  tile.addEventListener('click', () => {
    if (mode) setMode();
    else if (hooks.enabled() && hooks.start()) {
      setMode('pick');
      viewport.focus({ preventScroll: true });
    }
  });
  paper.addEventListener('pointermove', event => { if (mode === 'pick') update(event); });
  paper.addEventListener('pointerleave', () => {
    if (mode === 'pick') { point = undefined; draw(); }
  });
  paper.addEventListener('focusin', event => {
    if (mode !== 'pick' || !(event.target instanceof Element)) return;
    point = undefined;
    draw(placement(event.target, Infinity));
  });
  paper.addEventListener('mousedown', event => {
    if (mode === 'pick' && event.button === 0) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, true);
  paper.addEventListener('click', event => {
    if (mode !== 'pick' || !(event.target instanceof Element)) return;
    const target = event.detail ? update(event) : placement(event.target, Infinity);
    event.preventDefault();
    event.stopPropagation();
    if (target) place(target);
  }, true);
  document.addEventListener('keydown', event => {
    if (!mode || event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    setMode();
    tile.focus({ preventScroll: true });
  }, true);
  document.addEventListener('pointerdown', event => {
    if (mode === 'pick' && event.target instanceof Node && !paper.contains(event.target) && !tile.contains(event.target)) setMode();
  });
  viewport.addEventListener('scroll', refreshGuide, { passive: true });
  window.addEventListener('resize', refreshGuide, { passive: true });
  window.addEventListener('blur', () => setMode());
  const visibility = new MutationObserver(() => { if (mode && !hooks.enabled()) setMode(); });
  visibility.observe(paper, { attributeFilter: ['hidden'] });
  visibility.observe(panel, { attributeFilter: ['inert', 'hidden'] });
  return { cancel: () => setMode(), refreshGuide };
}
