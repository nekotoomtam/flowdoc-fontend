// Only the direct container owns whitespace. A paragraph inside a table
// must never fall through to the outer layout column.
export function paperContainer(block:HTMLElement){
  const parent=block.parentElement;
  return parent?.matches('td[data-build-cell],[data-body-column]')?parent:undefined;
}

export function inTextRun(hit:Element){
  return !!hit.closest('[data-author-inline],[data-field-id],button,a,[contenteditable=true]');
}

// Hover and mouse-down must agree. A new paragraph has no ink, but
// clicking anywhere on its line starts typing, even in a nested cell.
export function paragraphTargetsOwner(hit:Element,parts:readonly {inline?:{type:string;text?:string}}[],shift:boolean){
  return !shift&&!inTextRun(hit)&&parts.some(p=>p.inline?.text||p.inline?.type==='field-ref');
}

export function previewBox(frame:HTMLElement){
  // The wrapper reserves the whole lane for insertion and resizing.
  return frame.matches('.definition-table')?frame.querySelector<HTMLElement>(':scope > table')??frame:frame;
}

export function previewCaption(type:string,label:string,box:HTMLElement){
  if(type==='table-row')return 'แถว '+box.dataset.authoredRow;
  if(type==='table-cell'){
    const row=box.closest<HTMLElement>('tr')?.dataset.authoredRow;
    if(row&&box.dataset.authoredColumn)return 'แถว '+row+' · เซลล์ '+box.dataset.authoredColumn;
  }
  return label;
}

// Follow the selected path only, including when most rows are not rendered.
export function paperScopes<T extends {type:string;parent?:T}>(start:T){
  let cell:T|undefined,row:T|undefined,table:T|undefined,lane:T|undefined;
  for(let part:T|undefined=start;part;part=part.parent){
    if(part.type==='table-cell')cell??=part;
    if(part.type==='table-row')row??=part;
    if(part.type==='table')table??=part;
    if(part.type==='column'){lane=part;break;}
  }
  return {cell,row,table,lane};
}
