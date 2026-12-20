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
