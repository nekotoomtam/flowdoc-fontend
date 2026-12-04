export function mountPreviewWorkspace(panel: HTMLElement, paper: HTMLElement, currentPage: () => HTMLElement | null,
  paperInput: HTMLTextAreaElement, updatePaper: () => void,
  sharedZoom?:{get:()=>number;set:(percent:number)=>void;fit:()=>void}) {
  const zoomOut = panel.querySelector<HTMLButtonElement>('#preview-zoom-out')!;
  const zoomIn = panel.querySelector<HTMLButtonElement>('#preview-zoom-in')!;
  const fit = panel.querySelector<HTMLButtonElement>('#preview-zoom-fit')!;
  const zoomLabel = panel.querySelector<HTMLOutputElement>('#preview-zoom-level')!;
  const dataToggle = panel.querySelector<HTMLButtonElement>('#preview-data-toggle')!;
  let zoom = 1;

  function updateViewport(change: () => void) {
    const page = currentPage();
    const previous = page?.getBoundingClientRect();
    const viewport = paper.getBoundingClientRect();
    const x = viewport.left + paper.clientWidth / 2;
    const y = viewport.top + paper.clientHeight / 2;
    change();
    if (page && previous?.width && previous.height) {
      const next = page.getBoundingClientRect();
      const fraction = (position: number, start: number, size: number) => Math.max(0, Math.min(1, (position - start) / size));
      const nextViewport = paper.getBoundingClientRect();
      paper.scrollLeft += next.left + next.width * fraction(x, previous.left, previous.width) - nextViewport.left - paper.clientWidth / 2;
      paper.scrollTop += next.top + next.height * fraction(y, previous.top, previous.height) - nextViewport.top - paper.clientHeight / 2;
    }
    updatePaper();
  }

  function setZoom(value: number) {
    updateViewport(() => {
      zoom = Math.max(.5, Math.min(3, value));
      panel.style.setProperty('--preview-zoom', String(zoom));
      zoomLabel.value = Math.round(zoom * 100) + '%';
      zoomOut.disabled = zoom === .5;
      zoomIn.disabled = zoom === 3;
    });
  }

  for (const button of [zoomOut, zoomIn, fit]) {
    button.addEventListener('mousedown', event => {
      if (document.activeElement === paperInput) event.preventDefault();
    });
  }
  zoomOut.onclick = () => sharedZoom?updateViewport(()=>sharedZoom.set((Math.ceil(sharedZoom.get()/25)-1)*25)):setZoom(zoom - .25);
  zoomIn.onclick = () => sharedZoom?updateViewport(()=>sharedZoom.set((Math.floor(sharedZoom.get()/25)+1)*25)):setZoom(zoom + .25);
  fit.onclick = () => sharedZoom?updateViewport(sharedZoom.fit):setZoom(1);
  if(sharedZoom)zoomLabel.setAttribute('aria-label','ซูมกระดาษ');

  dataToggle.onclick = () => updateViewport(() => {
    const collapsed = panel.toggleAttribute('data-data-collapsed');
    dataToggle.textContent = collapsed ? 'แสดงข้อมูล' : 'ซ่อนข้อมูล';
    dataToggle.setAttribute('aria-expanded', String(!collapsed));
  });
}
