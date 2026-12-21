// Only the direct container owns whitespace. A paragraph inside a table
// must never fall through to the outer layout column.
export function paperContainer(block:HTMLElement){
  const parent=block.parentElement;
  return parent?.matches('td[data-build-cell],[data-body-column]')?parent:undefined;
}

export function inTextRun(hit:Element){
  return !!hit.closest('[data-author-inline],[data-field-id],button,a,[contenteditable=true]');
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
