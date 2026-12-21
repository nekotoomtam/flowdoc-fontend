import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';

const result=await build({entryPoints:['src/editor-insert-points.ts'],bundle:true,platform:'node',format:'esm',loader:{'.css':'empty'},write:false});
const {gapPosition,popupPosition,nearestGap,localTarget,insideLocal,localTools,reconcileSlots}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));

test('a divider preserves existing triggers and tab order when a cell returns or scrolls out',()=>{
  const nodes=[],writes=[];
  const make=id=>({id,get nextElementSibling(){return nodes[nodes.indexOf(this)+1]??null;},
    remove(){nodes.splice(nodes.indexOf(this),1);writes.push('-'+id);}});
  const [menu,a,b,c,d]=['menu','a','b','c','d'].map(make);
  const layer={insertBefore(node,next){
    assert.ok(!nodes.includes(node),'surviving triggers must stay mounted');
    nodes.splice(next===null?nodes.length:nodes.indexOf(next),0,node);
    writes.push('+'+node.id);
  }};
  nodes.push(menu,a,c);
  reconcileSlots(layer,menu,[a,c]);
  assert.deepEqual(writes,[]);
  reconcileSlots(layer,menu,[a,b,c]);
  assert.deepEqual(nodes,[menu,a,b,c]);
  reconcileSlots(layer,menu,[b,c,d]);
  assert.deepEqual(nodes,[menu,b,c,d]);
  assert.deepEqual(writes,['+b','-a','+d']);
  reconcileSlots(layer,menu,[]);
  assert.deepEqual(nodes,[menu]);
});

test('empty, before, between and after slots use one stable anchor per boundary',()=>{
  assert.equal(gapPosition([],0),undefined);
  const ids=['columns','table'];
  assert.deepEqual([0,1,2].map(i=>gapPosition(ids,i)),[
    {anchor:'columns',side:'before'},{anchor:'table',side:'before'},{anchor:'table',side:'after'}
  ]);
});
test('the insert chooser stays within the paper viewport at both ends',()=>{
  assert.deepEqual(popupPosition({left:60,top:30,bottom:54},300,160,650,400),{left:60,top:58});
  assert.deepEqual(popupPosition({left:570,top:330,bottom:354},300,160,650,400),{left:344,top:166});
});

test('empty lanes use the existing center, filled cells keep the upper text area clear',()=>{
  assert.deepEqual(localTarget(100,132,300,true),{y:116,size:28,caption:true});
  assert.deepEqual(localTarget(100,142,100,false),{y:130,size:24,caption:false});
  assert.equal(localTarget(100,132,65,true).caption,false);
  assert.equal(localTarget(100,132,16,false),undefined);
});
test('close paper gaps choose the nearest visible boundary, including the rim of a 28px button',()=>{
  const gaps=[{top:100},{top:122}];
  assert.equal(nearestGap(gaps,86),gaps[0]);
  assert.equal(nearestGap(gaps,113),gaps[1]);
  assert.equal(nearestGap(gaps,136),gaps[1]);
  assert.equal(nearestGap(gaps,140),undefined);
  assert.equal(nearestGap([],112),undefined);
});
test('a shared edge targets just one cell even on adjacent rows',()=>{
  const cell={left:10,top:20,right:130,bottom:50};
  assert.equal(insideLocal(10,20,cell),true);
  assert.equal(insideLocal(130,25,cell),false);
  assert.equal(insideLocal(50,50,cell),false);
  assert.equal(insideLocal(130,25,{...cell,left:130,right:250}),true);
});
test('inside menus cannot create page layouts while the page still can',()=>{
  for(const scope of ['คอลัมน์ 1','แถว 1 เซลล์ 2'])assert.deepEqual(localTools(scope),['text','image','line']);
  assert.deepEqual(localTools('คอลัมน์ 2',true),['text','image','line','table']);
  assert.deepEqual(localTools(''),['text','image','line','two-columns','table','page-break']);
});

test('the route to + tolerates crossing dividers but releases when aiming for another gap',async()=>{
  const bundle=await build({entryPoints:['src/editor-table-insert.ts'],bundle:true,platform:'node',format:'esm',write:false});
  const {approaching,rowInsertX}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
  const cell={left:100,right:160};
  assert.equal(rowInsertX(cell,158),126);
  assert.equal(rowInsertX(cell,130),undefined);
  assert.equal(rowInsertX(cell,101),133);
  assert.equal(rowInsertX({left:100,right:141},115),undefined);
  const start={x:100,y:300},right={x:740,y:302},above={x:105,y:60};
  assert.ok(approaching({x:450,y:292},start,right));
  assert.ok(approaching({x:738,y:314},start,right));
  assert.ok(approaching({x:94,y:140},start,above));
  assert.ok(!approaching({x:450,y:334},start,right));
  assert.ok(!approaching({x:60,y:300},start,right));
  assert.ok(!approaching({x:105,y:30},start,above));
});
