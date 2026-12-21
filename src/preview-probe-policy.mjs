// The Service already owns the complete result. A browser proof is useful
// only for subsequent edits and has to finish within the existing timeout.
export const probeTimeoutMs=4500;
// 04.8 cold checks took up to ~1.2 ms/cell on the trial machine. This is
// a scheduling estimate, never a document size limit or a proof of parity.
const estimatedMsPerCell=1.25;

export function tableProbeMode(definition,trial){
  if(definition.sections?.length!==1||trial.sections?.length!==1)return 'eager';
  const source=definition.sections[0].source;
  if(source?.kind!=='authored'||source.repeats?.length||source.cellRepeats?.length)return 'eager';
  const fragment=source.fragment,ids=fragment?.rootIds;
  if(!ids?.length||ids.length>24)return 'eager';
  let table;
  for(const id of ids){
    const node=fragment.nodes[id];
    if(node?.type==='text-block')continue;
    if(node?.type!=='table'||table)return 'eager';
    table=node;
  }
  // Inspect only root metadata, even on a follow-up after typing. There
  // is no prefix available on that path and no reason to walk row nodes.
  if(!table||table.rowIds.length<100)return 'eager';
  return table.rowIds.length*table.columns.length*estimatedMsPerCell>probeTimeoutMs?'service':'focus';
}
