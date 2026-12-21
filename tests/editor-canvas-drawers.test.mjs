import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';

const built=await build({entryPoints:['src/editor-canvas-drawers.ts'],bundle:true,loader:{'.css':'empty'},format:'esm',platform:'node',write:false});
const {mountCanvasDrawers}=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'));

function mount(t,narrow=false,preferenceKey){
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
    preferenceKey,paper:el(),capturePosition:()=>()=>{},focusPaper(){},
    treeVisibilityChanged(open){
      assert.equal(panels.tree.inert,!open);
      changes.push(open);
    }
  });
  return {dock,changes,fold,reopen,tabs,tree,add,media,props,panels};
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

test('first save carries folded panels and the last left tab into this draft only',t=>{
  const original=globalThis.sessionStorage;
  const values=new Map();
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{
    getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)
  }});
  t.after(()=>Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:original}));
  const first=mount(t);
  first.add.onclick({detail:1});first.fold.onclick();
  assert.equal(values.size,0);
  first.dock.bindDraft('draft-a');
  const again=mount(t,false,'draft-a');
  assert.equal(again.reopen.hidden,false);
  assert.equal(again.panels.properties.inert,true);
  assert.equal(mount(t,false,'draft-b').dock.treeOpen,true);
  again.reopen.onclick();
  assert.equal(again.panels.add.inert,false);
  again.props.onclick({detail:1});
  const narrow=mount(t,true,'draft-a');
  assert.equal(narrow.reopen.hidden,false);
  assert.equal(narrow.panels.properties.inert,true);
  narrow.fold.onclick();
  const wide=mount(t,false,'draft-a');
  assert.equal(wide.panels.add.inert,false);
  assert.equal(wide.panels.properties.inert,false);
  wide.dock.closeAll();
  assert.equal(mount(t,false,'draft-a').panels.properties.inert,false);
});
