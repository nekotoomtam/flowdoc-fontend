import test from 'node:test';
import assert from 'node:assert/strict';
import {previewInput,markBlankRuns} from '../scripts/trial-preview-bindings.mjs';

test('empty trial fields become named runs only in preview, including mixed header content',()=>{
  const sample={data:{name:'',city:'Bangkok'}};
  const {input,marks}=previewInput(sample,[['data','name']]);
  const children=[{type:'text',text:'Name '},{type:'text',text:input.data.name},{type:'text',text:input.data.city}];
  markBlankRuns({nodes:{},sections:[{header:{nodes:{n:{type:'text-block',props:{},children}}}}]},marks);
  assert.deepEqual(children.map(child=>child.text),['Name ','{{name}}','Bangkok']);
  assert.equal(sample.data.name,'');
  assert.equal(previewInput(sample,[]).input,sample);
});
