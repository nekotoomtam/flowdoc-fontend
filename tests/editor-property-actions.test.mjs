import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';

const result=await build({entryPoints:['src/editor-property-actions.ts'],bundle:true,platform:'node',format:'esm',write:false});
const {propertyOrder,columnShares}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));

test('the inspector prioritizes only the selected table scope',()=>{
  assert.deepEqual(propertyOrder('table'),['width','borders','add-row']);
  assert.ok(propertyOrder('table',true).includes('row-space'));
  assert.deepEqual(propertyOrder('table-row'),['row-space','row-break','copy-row']);
  assert.deepEqual(propertyOrder('table-cell'),['text']);
  assert.deepEqual(propertyOrder('text-block').filter(key=>['width','row-space','text','align','metrics'].includes(key)),['text','align','metrics']);
});

test('a column is distinct from the layout, with weights normalized to the whole group',()=>{
  assert.deepEqual(propertyOrder('column'),['resize-column','text']);
  assert.ok(propertyOrder('columns').includes('choose-column'));
  for(const [weights,labels] of [
    [[1],['100%']],[[1,1],['50%','50%']],[[2,3],['40%','60%']],
    [[60,40],['60%','40%']],[[1,1,1],['33.3%','33.3%','33.3%']]
  ])assert.deepEqual(columnShares(weights),labels);
});
