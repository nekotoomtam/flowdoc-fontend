// Layout can authorize more faces than a page uses. Keep the original font
// order for glyph IDs, but read paths only for fonts that have draw commands.
export function createPreviewOutlines(fonts,load){
  const keys=new Map(fonts.map(font=>[font.id,font.key]));
  const paths=Object.fromEntries(fonts.map(font=>[font.id,undefined]));
  const requests=new Map();
  async function ensure(id){
    const key=keys.get(id);
    if(!key)throw Error('Unknown preview font');
    if(paths[id])return;
    let pending=requests.get(key);
    if(!pending){
      pending=load(key).catch(error=>{
        requests.delete(key);
        throw error;
      });
      requests.set(key,pending);
    }
    paths[id]=await pending;
  }
  return {paths,ensure:ids=>Promise.all(Array.from(ids,ensure))};
}

// Start only on the first real text measurement, never on the font list
// or on lookahead rows. Leave ambiguous openings to the sealed-page check.
export function openingOutlines(runtime,outlines,table,nodes){
  const row=nodes[table.rowIds[0]];
  const cell=nodes[row?.cellIds?.[0]];
  const block=nodes[cell?.childIds?.[0]];
  const text=block?.children?.[0];
  if(block?.type!=='text-block'||block.props.pageFieldLayout||
     text?.type!=='text'||block.children.length!==1||!text.text.trim()||text.styleOverride||text.textStyleId){
    return {runtime,ensure:outlines.ensure};
  }
  let first;
  return {
    runtime:{...runtime,shape(text,id,size){
      if(!first&&text.trim()){
        const ready=outlines.ensure([id]);
        // A failure may arrive before the cut. Surface it there without
        // retrying the request or rejecting an abandoned prefix.
        void ready.catch(()=>{});
        first={id,ready};
      }
      return runtime.shape(text,id,size);
    }},
    ensure(ids){
      if(!first||!ids.has(first.id))return outlines.ensure(ids);
      const {id,ready}=first;
      if(ids.size===1)return ready;
      return Promise.all([ready,outlines.ensure(Array.from(ids).filter(key=>key!==id))]);
    },
  };
}
