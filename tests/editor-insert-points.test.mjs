import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';

const result=await build({entryPoints:['src/editor-insert-points.ts'],bundle:true,platform:'node',format:'esm',loader:{'.css':'empty'},write:false});
const {gapPosition,popupPosition}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));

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
