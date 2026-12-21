import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';

async function load(file){
  const bundle=await build({entryPoints:['src/'+file+'.ts'],bundle:true,platform:'node',format:'esm',write:false});
  return import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
}
const {blockDestination}=await load('editor-block-grips');
const {applyStructureChange,reorderTargets}=await load('editor-structure');

function fixture(){
  const nodes={
    title:{type:'text-block',children:[{type:'text',text:'ใบเสนอราคา'}]},
    logo:{type:'image',props:{source:{scope:'section',key:'logo'}}},
    grid:{type:'table',rowIds:['r'],columns:[{width:{unit:'pt',value:60}}],props:{tableOffsetRatio:.25}},
    r:{type:'table-row',cellIds:['c']},c:{type:'table-cell',childIds:['price']},
    price:{type:'text-block',children:[{type:'text',text:'100'}]},
    pair:{type:'columns',columns:[{weight:1,childIds:['left']},{weight:2,childIds:['right']}]},
    left:{type:'text-block'},right:{type:'text-block'},
    bottom:{type:'area',props:{verticalAlign:'bottom'}}
  };
  for(const [id,node] of Object.entries(nodes))node.id=id;
  const fragment={nodes,rootIds:['title','logo','grid','pair','bottom']};
  const section={id:'s',source:{fragment},inputSchema:{fields:{logo:{type:'image'}}}};
  return {globalSchema:{fields:{}},sections:[section]};
}
const ref=nodeId=>({sectionId:'s',nodeId});
const move=(def,id,targetId,delta)=>applyStructureChange(def,{kind:'reorder',at:ref(id),targetId,delta});

test('block drop uses sibling midpoints and rejects adjacent gaps and forbidden targets',()=>{
  const def=fixture(),ids=def.sections[0].source.fragment.rootIds;
  const at=(i,y)=>blockDestination(ids,[20,74,310,575,660],i,y,reorderTargets(def,ref(ids[i])));
  assert.deepEqual(at(0,330),{index:2,gap:3,target:'grid',delta:1});
  assert.deepEqual(at(3,240),{index:2,gap:2,target:'grid',delta:-1});
  assert.equal(at(2,190),undefined);
  assert.equal(at(2,513),undefined);
  assert.equal(at(1,680),undefined);
});

test('each direct block move preserves nested rows, images and column content and matches repeated single steps',()=>{
  const def=fixture(),before=structuredClone(def);
  const ids=def.sections[0].source.fragment.rootIds;
  for(const nodeId of ids.slice(0,4)){
    const plan=reorderTargets(def,ref(nodeId));
    assert.equal(plan.size,3);
    for(const [targetId,delta] of plan){
      const result=move(def,nodeId,targetId,delta);
      let steps=def;
      for(let n=Math.abs(ids.indexOf(nodeId)-ids.indexOf(targetId));n;n--)
        steps=move(steps,nodeId,undefined,delta).definition;
      assert.deepEqual(result.definition,steps);
      assert.deepEqual(result.selection,ref(nodeId));
      assert.deepEqual(result.definition.sections[0].source.fragment.nodes,before.sections[0].source.fragment.nodes);
    }
  }
  assert.deepEqual(def,before);
});

test('root moves cannot enter a cell or a lane, leave the section, detach anchors, or displace a pinned Area',()=>{
  const def=fixture();
  assert.equal(reorderTargets(def,ref('bottom')).size,0);
  for(const target of ['left','price','c','outside','bottom'])assert.throws(()=>move(def,'title',target,1));
  assert.throws(()=>move(def,'bottom','title',-1));
  def.sections[0].source.fragment.nodes.logo.props.anchorId='ref';
  assert.equal(reorderTargets(def,ref('logo')).size,0);
  assert.throws(()=>move(def,'logo','pair',1));
});
