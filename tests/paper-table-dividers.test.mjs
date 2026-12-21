import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';
const bundled=await build({entryPoints:['src/editor-table-dividers.ts'],bundle:true,format:'esm',platform:'node',write:false});
const {addDividerTargets}=await import('data:text/javascript;base64,'+Buffer.from(bundled.outputFiles[0].text).toString('base64'));

test('plain tables expose one pointer target per shared boundary without scanning rows on hover',()=>{
  const previous=globalThis.document;
  try{
    const strips=[],events=[];
    globalThis.document={
      createElement:tag=>({tag,dataset:{},style:{},setAttribute(){},append(child){this.child=child;}}),
      createTextNode:data=>({data})
    };
    const layer={append:s=>strips.push(s),addEventListener:name=>events.push(name)};
    addDividerTargets(layer,{},[40,60,100],()=>assert.fail('no eager lookup'),()=>assert.fail('no eager commit'));
    assert.deepEqual(strips.map(s=>[s.dataset.divider,s.style.left]),[['0','20%'],['1','50%']]);
    for(const edge of strips){
      assert.equal(edge.child.tag,'output');
      assert.equal(edge.child.style.display,'none');
      assert.equal(edge.child.child.data,'');
    }
    assert.notEqual(strips[0].child,strips[1].child);
    assert.ok(!events.includes('pointermove'));
  }finally{
    if(previous===undefined)delete globalThis.document;
    else globalThis.document=previous;
  }
});
test('single or unresolved tracks have no direct divider',()=>{
  for(const widths of [[],[40],[0,40],[40,NaN]]){
    addDividerTargets({append:()=>assert.fail('invalid target')},{},widths,()=>undefined,()=>{});
  }
});
