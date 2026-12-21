import './paper-text-toolbar.css';

type Bounds = Pick<DOMRect, 'top' | 'bottom' | 'left' | 'right'>;
const gap = 8;

// All measurements are viewport coordinates. The open palette shares the
// toolbar's footprint and sits on the side furthest from the selected text.
export function textToolbarPlacement(
  area: Bounds, width: number, height: number, block: Bounds,
  selection: Bounds, caret: Bounds, table?: Bounds, obstacles: Bounds[] = [],
) {
  const x = Math.max(area.left, Math.min(block.left, area.right - width));
  const nearby = obstacles.filter(r => r.right > x && r.left < x + width && r.bottom > area.top && r.top < area.bottom);
  const inside = (y: number) => y >= area.top && y + height <= area.bottom;
  const clear = (y: number) => inside(y) && nearby.every(r => y + height <= r.top || y >= r.bottom);
  const above = (r: Bounds) => r.top - height - gap;
  const below = (r: Bounds) => r.bottom + gap;
  const pos = (y: number, before: boolean, left = x) => ({x: left, y, before});

  // Keep neighbouring cells readable when an empty edge of the table is
  // close. A distant page margin puts the tools too far from the pointer.
  const limit = height + 64;
  if (table) {
    const leading = block.top - table.top, trailing = table.bottom - block.bottom;
    const after = trailing <= limit && clear(below(table));
    if (trailing < leading && after) return pos(below(table), false);
    if (leading <= limit && clear(above(table))) return pos(above(table), true);
    if (after) return pos(below(table), false);
  }
  const candidates = [above(block), below(block)];
  for (const r of nearby) {
    if (r.bottom <= block.top && block.top - r.top <= limit) candidates.push(above(r));
    if (r.top >= block.bottom && r.bottom - block.bottom <= limit) candidates.push(below(r));
  }
  const y = candidates.find(clear);
  if (y !== undefined) return pos(y, y < block.top);

  // A tall paragraph, row or selection can occupy the entire viewport.
  // Protect the full range first and its moving end as the last resort.
  for (const rect of [block, selection, caret]) {
    const up = above(rect), down = below(rect);
    if (inside(up) || inside(down)) {
      if (rect === block) return inside(up) ? pos(up, true) : pos(down, false);
      // Leave a couple of lines available to extend a selection by mouse.
      // Prefer the same side as the selection grows until that side fills.
      const context = Math.min(88, Math.max(32, caret.bottom - caret.top) * 2.5);
      const roomAbove = up - area.top, roomBelow = area.bottom - down - height;
      if (roomAbove >= context || roomAbove >= roomBelow) return pos(Math.max(area.top, up - context), true);
      return pos(Math.min(area.bottom - height, down + context), false);
    }
    const side = Math.max(area.top, Math.min(caret.top, area.bottom - height));
    if (rect.right + gap + width <= area.right) return pos(side, false, rect.right + gap);
    if (rect.left - gap - width >= area.left) return pos(side, false, rect.left - gap - width);
  }
  const before = caret.top - area.top > area.bottom - caret.bottom;
  return pos(before ? area.top : Math.max(area.top, area.bottom - height), before);
}

function activeRange(anchor: HTMLElement, fallback: DOMRect) {
  const selection = document.getSelection();
  if (!selection?.rangeCount || !anchor.contains(selection.anchorNode) || !anchor.contains(selection.focusNode)) {
    return {range: fallback, caret: fallback};
  }
  const range = selection.getRangeAt(0);
  const active = range.getBoundingClientRect();
  if (!active.height) return {range: fallback, caret: fallback};
  if (range.collapsed) return {range: active, caret: active};
  const end = range.cloneRange();
  end.collapse(selection.focusNode === range.startContainer && selection.focusOffset === range.startOffset);
  const caret = end.getBoundingClientRect();
  return {range: active, caret: caret.height ? caret : active};
}

/** Position the real controls without changing the paper's scroll or focus. */
export function mountPaperTextToolbar(
  bar: HTMLElement,
  viewport: HTMLElement,
  getAnchor: () => HTMLElement | undefined,
) {
  const ink = bar.querySelector<HTMLButtonElement>('#tag-ink')!;
  const palette = bar.querySelector<HTMLElement>('#tag-palette')!;
  let trackSelection = false;
  let observed: HTMLElement | undefined;
  const editor = viewport.closest<HTMLElement>('#editor')!;
  const drawers = [...editor.querySelectorAll<HTMLElement>('#editor-tree-panel, #editor-add-panel, #editor-properties-panel')];
  let frame = 0;
  bar.classList.add('paper-text-toolbar');

  function hide() {
    trackSelection = false;
    bar.removeAttribute('data-toolbar-placed');
    if (palette.matches(':popover-open')) palette.hidePopover();
  }
  function refresh() {
    const anchor = !bar.hidden && bar.hasAttribute('data-expanded') ? getAnchor() : undefined;
    if (observed !== anchor) {
      if (observed) resize.unobserve(observed);
      observed = anchor;
      if (anchor) resize.observe(anchor);
    }
    if (!anchor || !viewport.contains(anchor) || !viewport.getClientRects().length) return hide();
    const stage = viewport.getBoundingClientRect();
    const screen = window.visualViewport;
    const screenLeft = screen?.offsetLeft ?? 0;
    const screenTop = screen?.offsetTop ?? 0;
    let left = Math.max(stage.left, screenLeft) + gap;
    let right = Math.min(stage.left + viewport.clientWidth, screenLeft + (screen?.width ?? innerWidth)) - gap;
    const top = Math.max(stage.top, screenTop) + gap;
    const bottom = Math.min(stage.top + viewport.clientHeight, screenTop + (screen?.height ?? innerHeight)) - gap;
    const marker = anchor.getBoundingClientRect();
    for (const drawer of drawers) {
      if (!drawer.hasAttribute('data-drawer-open')) continue;
      const rect = drawer.getBoundingClientRect();
      if (rect.top >= marker.bottom || rect.bottom <= marker.top) continue;
      if (drawer.dataset.drawerSide === 'start') left = Math.max(left, rect.right + gap);
      else right = Math.min(right, rect.left - gap);
    }
    if (right - left < 80 || marker.bottom <= top || marker.top >= bottom ||
        marker.right <= left || marker.left >= right) return hide();
    bar.style.maxWidth = (right - left) + 'px';
    const width = bar.offsetWidth;
    const height = bar.offsetHeight;
    const paletteOpen = palette.matches(':popover-open');
    const extra = paletteOpen ? palette.offsetHeight + 4 : 0;
    const cell = anchor.closest('td');
    const block = cell?.getBoundingClientRect() ?? marker;
    const table = cell?.closest('table');
    const {range, caret} = activeRange(anchor, marker);
    const controls = [...editor.querySelectorAll('.node-tools:not([hidden]), #build-panels button, .build-left-tabs button, .paper-literal-actions:not([hidden])')];
    const handle = table?.parentElement?.querySelector(':scope > .definition-table-handle');
    if (handle) controls.push(handle);
    if (cell) controls.push(...cell.parentElement!.querySelectorAll(':scope > td > :is(.definition-row,.definition-cell-control)'));
    const obstacles = controls.filter(control => {
      const style = getComputedStyle(control);
      return style.visibility === 'visible' && style.opacity !== '0';
    }).map(control => control.getBoundingClientRect()).filter(rect => rect.width && rect.height);

    // Bound the search to neighbouring blocks. Never enumerate table rows.
    const container = anchor.closest('.definition-table, .definition-text');
    const peer = table?.parentElement ?? container;
    for (const step of ['previousElementSibling', 'nextElementSibling'] as const) {
      let sibling = peer?.[step];
      for (let i = 0; sibling && i < 3; i++, sibling = sibling[step]) {
        if (sibling.matches('.definition-table,[data-kind=columns]')) {
          obstacles.push(sibling.getBoundingClientRect());
          break;
        }
        if (!sibling.matches('.definition-text')) continue;
        for (const inline of sibling.querySelectorAll('[data-author-inline]')) {
          obstacles.push(...inline.getClientRects());
        }
      }
    }
    const area = {left, right, top, bottom};
    const point = textToolbarPlacement(area, width, height + extra, block, range, caret, table?.getBoundingClientRect(), obstacles);
    bar.style.left = point.x + 'px';
    bar.style.top = (point.y + (point.before ? extra : 0)) + 'px';
    bar.setAttribute('data-toolbar-placed', '');
    if (paletteOpen) {
      const swatch = ink.getBoundingClientRect();
      palette.style.left = Math.max(left, Math.min(swatch.left, right - palette.offsetWidth)) + 'px';
      palette.style.top = (point.before ? point.y : point.y + height + 4) + 'px';
    }
    trackSelection = block.top - top < height + extra + gap && bottom - block.bottom < height + extra + gap;
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; refresh(); });
  }
  // Normal typing within a short line needs no layout work. Recheck the
  // caret only when the full block leaves no space above or below.
  document.addEventListener('selectionchange', () => {
    if (trackSelection && observed?.contains(document.getSelection()?.focusNode ?? null)) schedule();
  });
  palette.addEventListener('beforetoggle', schedule);
  const resize = new ResizeObserver(schedule);
  resize.observe(viewport);
  resize.observe(bar);
  const toggles = new MutationObserver(schedule);
  toggles.observe(bar, {attributes:true, attributeFilter:['hidden', 'data-expanded']});
  for (const drawer of drawers) {
    toggles.observe(drawer, {attributes:true, attributeFilter:['data-drawer-open']});
    drawer.addEventListener('transitionend', schedule);
  }
  document.addEventListener('scroll', schedule, {capture:true, passive:true});
  window.addEventListener('resize', schedule);
  window.visualViewport?.addEventListener('scroll', schedule);
  window.visualViewport?.addEventListener('resize', schedule);
  schedule();
  return {refresh};
}
