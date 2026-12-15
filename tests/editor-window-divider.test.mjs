import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';
const result=await build({stdin:{contents:"export * from './src/editor-window-divider.ts';export * from './src/editor-structure.ts';",
  resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm'});
const {applyStructureChange,tableDividerLimits,invalidateTextWidths,registerWindowTable,windowGrid,
  measureWindowPair,readyWindowLimits,editedWindowCell,resizeWindowPair}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));

const at={sectionId:'s',nodeId:'t'},pt=value=>({unit:'pt',value});
function sample(count=65){
  const table={type:'table',id:'t',columns:[180,180,120].map(value=>({width:pt(value)})),rowIds:[]};
  const nodes={t:table};
  for(let i=0;i<count;i++){
    const id='r'+i;
    table.rowIds.push(id);
    nodes[id]={id,type:'table-row',cellIds:['a'+i,'b'+i,'c'+i]};
    for(const cell of nodes[id].cellIds){
      nodes[cell]={id:cell,type:'table-cell',childIds:['p'+cell]};
      nodes['p'+cell]={id:'p'+cell,type:'text-block',props:{textStyleId:'body'},children:[{type:'text',text:'one'}]};
    }
  }
  const fragment={nodes,rootIds:['t']};
  const def={styles:{body:{fontSize:pt(8)}},globalSchema:{fields:{}},sections:[{id:'s',source:{fragment}}]};
  return {def,nodes,table};
}
function edit(def,row,key,text){
  const id='p'+key+row,s=def.sections[0],f=s.source.fragment;
  const nodes={...f.nodes,[id]:{...f.nodes[id],children:[{type:'text',text}]}};
  const next={...def,sections:[{...s,source:{...s.source,fragment:{...f,nodes}}}]};
  editedWindowCell(def,next,at,row,key+row,id);
  return next;
}
function compare(def,left=0){
  const f=def.sections[0].source.fragment;
  const full=tableDividerLimits(f.nodes.t,f,left,{definition:def,at});
  const scan=measureWindowPair(def,at,left);
  let count=0,part=scan.next();
  while(!part.done){count++;part=scan.next();}
  const expected=full&&{min:full.min,max:full.max};
  assert.deepEqual(part.value,expected);
  assert.deepEqual(readyWindowLimits(def,at,left),expected);
  return count;
}
const move=fraction=>({kind:'table-divider',at,cell:at,left:0,fraction,frameOwner:true});

test('maxima survive ties, shrink, neighbouring tracks, repeated edits and font changes',()=>{
  const {def,nodes,table}=sample();
  nodes.pa64.children[0].text=nodes.pa12.children[0].text='W'.repeat(13);
  nodes.pb32.props.outline=true;
  nodes.b32.props={padding:{left:pt(16),right:pt(2)}};
  registerWindowTable(def,at,table);
  assert.ok(compare(def)>1);assert.ok(compare(def,1)>1);
  const min=readyWindowLimits(def,at,0).min;
  const first=edit(def,64,'a','short');
  assert.equal(readyWindowLimits(first,at,0),undefined);
  assert.equal(compare(first),0);
  assert.equal(readyWindowLimits(first,at,0).min,min);
  const second=edit(first,12,'a','A');
  assert.equal(compare(second),0);
  assert.ok(readyWindowLimits(second,at,0).min<min);
  const third=edit(edit(second,32,'b','short'),32,'b','unbreakable');
  assert.equal(readyWindowLimits(third,at,1),undefined);
  assert.equal(compare(third),0);assert.equal(compare(third,1),0);
  invalidateTextWidths();
  assert.equal(readyWindowLimits(third,at,0),undefined);
  assert.ok(compare(third)>1);
});
test('a single edit reads only its cell and a repeat resize keeps all old snapshots intact',()=>{
  const {def,table}=sample(5000);
  registerWindowTable(def,at,table);
  assert.ok(compare(def)>500);
  const next=edit(def,2499,'a','replacement');
  const f=next.sections[0].source.fragment,seen=[];
  f.nodes=new Proxy(f.nodes,{get(target,k){if(/^[abc]\d+$/.test(k))seen.push(k);return target[k];}});
  const changed=measureWindowPair(next,at,0).next();
  assert.ok(changed.done&&changed.value);
  assert.deepEqual(seen,['a2499']);
  f.nodes={...f.nodes};
  const before=structuredClone(next),cmd=move(.56);
  const resized=resizeWindowPair(next,cmd);
  assert.deepEqual(resized,applyStructureChange(next,cmd));
  assert.deepEqual(next,before);
  assert.equal(windowGrid(next,at),undefined);
  assert.equal(resized.definition.sections[0].source.fragment.nodes.r16,f.nodes.r16);
  assert.equal(compare(resized.definition),0);
  assert.ok(resizeWindowPair(resized.definition,move(.5)));
});
test('oversized words keep their natural width after growing a narrow column',()=>{
  const {def,table,nodes}=sample();
  nodes.pa64.children[0].text='W'.repeat(30);
  registerWindowTable(def,at,table);
  compare(def);
  assert.equal(resizeWindowPair(def,move(.49)),undefined);
  const {definition}=resizeWindowPair(def,move(.6));
  assert.equal(compare(definition),0);
  assert.equal(readyWindowLimits(definition,at,0).min,.6);
  const locked=edit(definition,0,'b','W'.repeat(65));
  compare(locked);
  assert.equal(resizeWindowPair(locked,move(.5)),undefined);
});
test('partial scans, bad owner hints, invalid padding or an unregistered document cannot authorize a resize',()=>{
  const {def,table,nodes}=sample();
  assert.equal(resizeWindowPair(def,move(.55)),undefined);
  registerWindowTable(def,at,table);
  const pending=measureWindowPair(def,at,0);
  assert.ok(!pending.next().done);
  assert.equal(resizeWindowPair(def,move(.55)),undefined);
  invalidateTextWidths();
  assert.equal(pending.next().value,undefined);
  compare(def);
  const changed=structuredClone(def);
  editedWindowCell(def,changed,at,1,'a2','pa2');
  assert.equal(windowGrid(changed,at),undefined);
  nodes.c64.props={padding:{right:pt(150)}};
  registerWindowTable(def,at,table);
  const scan=measureWindowPair(def,at,0);
  let r=scan.next();while(!r.done)r=scan.next();
  assert.equal(r.value,undefined);
});
