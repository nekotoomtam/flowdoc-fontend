import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';

const result=await build({entryPoints:['src/editor-insert-points.ts'],bundle:true,platform:'node',format:'esm',loader:{'.css':'empty'},write:false});
const {gapPosition,popupPosition,localTarget,insideLocal,localTools}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));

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
  assert.deepEqual(localTarget(100,132,300,true),{y:116,size:26,caption:true});
  assert.deepEqual(localTarget(100,142,100,false),{y:132,size:20,caption:false});
  assert.equal(localTarget(100,132,65,true).caption,false);
  assert.equal(localTarget(100,132,16,false),undefined);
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
  assert.deepEqual(localTools(''),['text','image','line','two-columns','table','page-break']);
});
