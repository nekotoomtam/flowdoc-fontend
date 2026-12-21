// The existing build check pins these files. Share their exact URLs between
// idle browser hints and the real module worker, including after a deploy.
const names=['core.mjs','flowdoc_text_engine.js','flowdoc_text_engine_bg.wasm'];
const assetUrl=name=>'/worker-engine/'+name+'?v='+__FLOWDOC_WORKER_FILES__[name];
export const previewEngineFiles=names.map(assetUrl);
export function previewOutlineFile(key){
  const name='outlines-'+key+'.json';
  if(!Object.hasOwn(__FLOWDOC_WORKER_FILES__,name))throw Error('Unknown preview outline file');
  return {url:assetUrl(name),sha256:__FLOWDOC_WORKER_FILES__[name]};
}
