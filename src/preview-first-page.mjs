// Only a prefix of a plain, independently flowing table can be certified.
// Do not enumerate or clone the unobserved rows on the UI thread.
export function visibleDraft(definition,trial,prefixTotal){
  const index=trial?.pageIndex??0;
  if(!Number.isInteger(index)||index<0||index>2)return;
  if(prefixTotal!==undefined&&(!Number.isSafeInteger(prefixTotal)||prefixTotal<100||index!==0))return;
  return clipTable(definition,trial,index,48*(index+1),prefixTotal===undefined?undefined:48);
}

// Only an explicitly negotiated resumable opening can supply a longer
// prefix. The Worker still has to prove each break independently.
export function openingDraft(prefix,trial){
  const {draft,total,rows,resume}=prefix;
  if(rows===48)return visibleDraft(draft.definition,trial,total);
  if(rows!==64||resume!==true||(trial?.pageIndex??0)!==0||!Number.isSafeInteger(total)||total<100)return;
  return clipTable(draft.definition,trial,0,64,64);
}

// Inside the dedicated Worker, try the first half of the authorized
// prefix. A short sample with no proven cut is never shown on its own.
export async function stageOpening(clip,trial,layout,send){
  if(clip.index!==0||clip.rows!==64)return;
  const head=clipTable(clip.definition,trial,0,32,64);
  if(!head)return;
  const first=await layout(head,0);
  if(!first)return layout(clip,0);
  send({...first,following:true});
  // Reuse the same font runtime and table cache. Include the first cut
  // in the proof again, but only project and send the next page.
  return layout(clip,1);
}

// A page number is never a row offset. Extend the same prefix so a split
// cell, the previous cut and all field occurrence IDs keep their context.
// Leave the tail to the canonical run, even when the user keeps scrolling.
export function rangeDraft(definition,trial,index,priorRows){
  if(!Number.isSafeInteger(index)||index<1||!Number.isSafeInteger(priorRows)||priorRows<48)return;
  const fragment=definition.sections?.[0]?.source?.fragment;
  const total=fragment?.nodes?.[fragment.rootIds?.[0]]?.rowIds?.length;
  if(!Number.isSafeInteger(total))return;
  const rows=Math.min(384,total-1,priorRows+64);
  if(rows<=priorRows)return;
  return clipTable(definition,trial,index,rows);
}

function clipTable(definition,trial,index,rows,prefixRows){
  if(trial?.focus||trial?.images?.length||
    trial?.dateBlanks?.length||trial?.numberBlanks?.length||trial?.sections?.length!==1||
    definition.sections?.length!==1||definition.book?.contentSlot!=='body')return;
  const section=definition.sections[0],source=section.source;
  const layout=definition.pageLayouts?.[section.pageLayoutId];
  if(source?.kind!=='authored'||source.repeats?.length||source.cellRepeats?.length||
    source.rowGroups?.length||source.groups?.length||section.header||section.footer||!layout||Object.keys(layout).some(k=>k!=='page'))return;
  const fragment=source.fragment,roots=fragment?.rootIds;
  if(!roots?.length||roots.length>24)return;
  const nodes=Object.create(null);
  function text(id){
    const block=fragment.nodes[id];
    if(block?.type!=='text-block'||block.props.keepTogether||block.props.keepWithNext||
       !block.children.every(item=>['text','line-break','field-ref'].includes(item.type)))return false;
    nodes[id]=block;
    return true;
  }
  let table;
  for(const id of roots){
    const node=fragment.nodes[id];
    if(node?.type==='table'){
      const prefix=prefixRows!==undefined;
      if(prefix&&(index!==0||node.rowIds.length!==prefixRows||rows>prefixRows))return;
      if(table||!prefix&&(node.rowIds.length<100||node.rowIds.length<=rows)||node.columns.length>12||
         node.props.headerRowCount||node.props.repeatHeaderRows||node.props.extendVerticalBordersToBodyEnd||
         node.rowGroups?.length||node.cellRepeats?.length)return;
      table={...node,rowIds:node.rowIds.slice(0,rows)};
      nodes[id]=table;
    }else if(!text(id))return;
  }
  if(!table)return;
  for(const rowId of table.rowIds){
    const row=fragment.nodes[rowId];
    if(row?.type!=='table-row'||row.cellIds.length!==table.columns.length)return;
    nodes[rowId]=row;
    for(const [column,cellId] of row.cellIds.entries()){
      const cell=fragment.nodes[cellId];
      if(cell?.type!=='table-cell'||cell.props.columnIndex!==column||(cell.props.rowSpan??1)!==1||
        (cell.props.colSpan??1)!==1||cell.childIds.length!==1||!text(cell.childIds[0]))return;
      nodes[cellId]=cell;
    }
  }
  return {index,rows,definition:{...definition,examples:[],sections:[{...section,
    source:{...source,fragment:{rootIds:roots,nodes}}}]}};
}

// Compare only what was sent to the short-lived Worker. The complete
// definition and the JSONB prefix need not enumerate keys in the same order.
export function sameOpeningRows(prefix,definition,total){
  const host=definition.sections?.[0]?.source?.fragment;
  if(!host||host.nodes[host.rootIds[0]]?.rowIds?.length!==total)return false;
  const trial={sections:[{}]};
  const left=visibleDraft(prefix,trial,total),right=visibleDraft(definition,trial);
  if(!left||!right)return false;
  const stable=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
    ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
  return stable(left)===stable(right);
}

export function sealedPage(draw,cache,tableId,{index,rows}){
  // A final page in the sample is never evidence of a stable break. Core
  // records a cut only when it has also found ink beyond the capacity.
  const cut=cache.previous(tableId)?.cuts[index];
  return Boolean(cut&&cut.requiredRows<=rows&&draw.pages[index+1]&&
    !draw.pages[index].commands.some(c=>c.id.startsWith('system-page-')));
}

// Only publish a contiguous pair. A short or ambiguous result is a reason
// to wait for the complete layout, never to infer an extra sheet.
export function sealedRange(draw,cache,tableId,clip){
  const indexes=[];
  for(let index=clip.index;index<clip.index+2;index++){
    if(!sealedPage(draw,cache,tableId,{index,rows:clip.rows}))break;
    indexes.push(index);
  }
  return indexes;
}

// This handoff is local to a single dedicated Worker. Even an exact match
// only transfers native assets and keyed measurements, never a page or proof.
export function matchesOpening(opening,{draft,fonts,resume}){
  return Boolean(resume&&opening&&draft.fingerprint&&opening.fingerprint===draft.fingerprint&&
    opening.revision===draft.revision&&JSON.stringify(opening.fonts)===JSON.stringify(fonts));
}
