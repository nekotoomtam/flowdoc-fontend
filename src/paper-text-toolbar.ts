import './paper-text-toolbar.css';

/** Position the real controls without changing the paper's scroll or focus. */
export function mountPaperTextToolbar(
  bar: HTMLElement,
  viewport: HTMLElement,
  getAnchor: () => HTMLElement | undefined,
) {
  const gap = 6;
  const editor = viewport.closest<HTMLElement>('#editor')!;
  const drawers = [...editor.querySelectorAll<HTMLElement>('#editor-tree-panel, #editor-add-panel, #editor-properties-panel')];
  let frame = 0;
  bar.classList.add('paper-text-toolbar');

  function refresh() {
    const anchor = !bar.hidden && bar.hasAttribute('data-expanded') ? getAnchor() : undefined;
    if (!anchor || !viewport.contains(anchor) || !viewport.getClientRects().length) {
      bar.removeAttribute('data-toolbar-placed');
      return;
    }
    const stage = viewport.getBoundingClientRect();
    const screen = window.visualViewport;
    const screenLeft = screen?.offsetLeft ?? 0;
    const screenTop = screen?.offsetTop ?? 0;
    let left = Math.max(stage.left, screenLeft) + gap;
    let right = Math.min(stage.right, screenLeft + (screen?.width ?? innerWidth)) - gap;
    const top = Math.max(stage.top, screenTop) + gap;
    const bottom = Math.min(stage.bottom, screenTop + (screen?.height ?? innerHeight)) - gap;
    const marker = anchor.getBoundingClientRect();
    for (const drawer of drawers) {
      if (!drawer.hasAttribute('data-drawer-open')) continue;
      const rect = drawer.getBoundingClientRect();
      if (rect.top >= marker.bottom || rect.bottom <= marker.top) continue;
      if (drawer.dataset.drawerSide === 'start') left = Math.max(left, rect.right + gap);
      else right = Math.min(right, rect.left - gap);
    }
    if (right - left < 80 || marker.bottom <= top || marker.top >= bottom ||
        marker.right <= left || marker.left >= right) {
      bar.removeAttribute('data-toolbar-placed');
      return;
    }
    bar.style.maxWidth = (right - left) + 'px';
    const width = bar.offsetWidth;
    const height = bar.offsetHeight;
    const x = Math.max(left, Math.min(marker.left, right - width));
    const above = marker.top - height - gap;
    const below = marker.bottom + gap;
    // Preserve access to the controls around the row while its text tools are open.
    const row = anchor.closest('td')?.parentElement;
    const tableHandle = row?.closest('.definition-table')?.querySelector(':scope > .definition-table-handle');
    const controls = [...editor.querySelectorAll('.node-tools:not([hidden]), #build-panels button, .build-left-tabs button, .paper-literal-actions:not([hidden])')];
    if (tableHandle) controls.push(tableHandle);
    if (row) controls.push(...row.querySelectorAll(':scope > td > :is(.definition-row,.definition-cell-control)'));
    const obstacles = controls
      .filter(control => {
        const style = getComputedStyle(control);
        return style.visibility === 'visible' && style.opacity !== '0';
      })
      .map(control => control.getBoundingClientRect())
      .filter(rect => rect.width && rect.height && rect.left < x + width && rect.right > x);
    const placements = [above, below];
    // While switching cells, avoid covering the row or heading immediately
    // above the caret. Reuse the visible top margin without moving the sheet.
    const body = anchor.closest('.definition-body');
    if (body && (row || anchor.closest('[data-body-column]'))) {
      const padding = parseFloat(getComputedStyle(body).paddingTop);
      const margin = body.getBoundingClientRect().top + padding - height - gap;
      if (padding >= height + gap && margin >= top && margin + height <= marker.top) {
        placements.unshift(margin);
      }
    }
    for (const rect of obstacles) {
      if (rect.bottom <= marker.top + gap) placements.push(rect.top - height - gap);
      if (rect.top >= marker.bottom - gap) placements.push(rect.bottom + gap);
    }
    const fits = (y: number, rect: DOMRect) => y + height <= rect.top || y >= rect.bottom;
    // Prefer the clear side of the paragraph. Neighboring text may be separated by a rule or spacer.
    const block = anchor.closest('.definition-text');
    const nearby: DOMRect[] = [];
    for (const step of ['previousElementSibling', 'nextElementSibling'] as const) {
      let sibling = block?.[step];
      for (let i = 0; sibling && i < 3; i++, sibling = sibling[step]) {
        if (!sibling.matches('.definition-text')) continue;
        for (const inline of sibling.querySelectorAll('[data-author-inline]')) {
          for (const rect of inline.getClientRects()) {
            if (rect.left < x + width && rect.right > x) nearby.push(rect);
          }
        }
      }
    }
    for (const rect of nearby) {
      if (rect.bottom <= marker.top && marker.top - rect.top < height)
        placements.push(rect.top - height - gap);
      if (rect.top >= marker.bottom && rect.bottom - marker.bottom < height)
        placements.push(rect.bottom + gap);
    }
    const available = placements.filter(y => y >= top && y + height <= bottom &&
      obstacles.every(rect => fits(y, rect)));
    const y = available.find(value => nearby.every(rect => fits(value, rect))) ?? available[0];
    // Very tall selections (or an open on-screen keyboard) can fill the available stage.
    const availableAbove = marker.top - top;
    const dock = availableAbove >= bottom - marker.bottom ? top : bottom - height;
    bar.style.left = x + 'px';
    bar.style.top = Math.max(top, y ?? dock) + 'px';
    bar.setAttribute('data-toolbar-placed', '');
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; refresh(); });
  }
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
