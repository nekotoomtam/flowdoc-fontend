// The existing build check pins these files. Share their exact URLs between
// idle browser hints and the real module worker, including after a deploy.
const names=['core.mjs','flowdoc_text_engine.js','flowdoc_text_engine_bg.wasm','outlines.json'];
export const previewEngineFiles=names.map(name=>'/worker-engine/'+name+'?v='+__FLOWDOC_WORKER_FILES__[name]);
