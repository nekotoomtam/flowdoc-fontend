import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';

const built=await build({entryPoints:['src/editor-canvas-drawers.ts'],bundle:true,loader:{'.css':'empty'},format:'esm',platform:'node',write:false});
const {mountCanvasDrawers}=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'));

function mount(t,narrow=false){
  const el=(key='')=>({
    dataset:{panel:key},textContent:key,classList:{add(){}},contains:()=>false,
    getAttribute:()=>key,setAttribute(){},removeAttribute(){},toggleAttribute(){},prepend(){},
    addEventListener(name,fn){this[name]=fn;},focus(){}
  });
  const tabs=el(),reopen=el(),fold=el(),nav=el(),tree=el('tree'),add=el('add'),props=el('properties');
  nav.querySelector=key=>key==='#build-left-tabs'?tabs:key==='#open-build-left'?reopen:fold;
  nav.querySelectorAll=()=>[add,tree,props];
  const panels={tree:el(),properties:el(),add:el()};
  const media={matches:narrow,addEventListener(name,fn){this[name]=fn;}};
  const previous={document:globalThis.document,matchMedia:globalThis.matchMedia};
  t.after(()=>Object.assign(globalThis,previous));
  globalThis.document={createElement:el,getElementById:id=>panels[id],addEventListener(){}};
  globalThis.matchMedia=()=>media;
  const changes=[];
  const dock=mountCanvasDrawers(el(),nav,el(),{
    paper:el(),capturePosition:()=>()=>{},focusPaper(){},
    treeVisibilityChanged(open){
      assert.equal(panels.tree.inert,!open);
      changes.push(open);
    }
  });
  return {dock,changes,fold,reopen,tabs,tree,add,media};
}

test('folding, reopening and switching tabs publish actual tree transitions only',t=>{
  const {dock,changes,fold,reopen,tabs,add}=mount(t);
  assert.equal(dock.treeOpen,true);
  dock.open('properties');dock.close('properties');
  assert.deepEqual(changes,[]);
  fold.onclick();dock.closeAll();
  assert.equal(dock.treeOpen,false);
  reopen.onclick();
  add.onclick({detail:1});
  fold.onclick();reopen.onclick(); // last left tab was Add
  assert.equal(dock.treeOpen,false);
  assert.deepEqual(changes,[false,true,false]);
  tabs.keydown({target:add,key:'ArrowRight',preventDefault(){}});
  assert.equal(dock.treeOpen,true);
  assert.deepEqual(changes,[false,true,false,true]);
});

test('narrow mode starts folded and follows the single active drawer',t=>{
  const {dock,changes,reopen}=mount(t,true);
  assert.equal(dock.treeOpen,false);
  assert.deepEqual(changes,[]);
  reopen.onclick();dock.open('properties');dock.open('add');
  assert.deepEqual(changes,[true,false]);
  assert.equal(dock.treeOpen,false);
});
