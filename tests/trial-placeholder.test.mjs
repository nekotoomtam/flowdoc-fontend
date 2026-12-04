import test from 'node:test';
import assert from 'node:assert/strict';
import {previewInput,markBlankRuns,markBlankNumbers,trialBindings} from '../scripts/trial-preview-bindings.mjs';

test('empty trial fields become named runs only in preview, including mixed header content',()=>{
  const sample={data:{name:'',city:'Bangkok'}};
  const {input,marks}=previewInput(sample,[['data','name']]);
  const children=[{type:'text',text:'Name '},{type:'text',text:input.data.name},{type:'text',text:input.data.city}];
  markBlankRuns({nodes:{},sections:[{header:{nodes:{n:{type:'text-block',props:{},children}}}}]},marks);
  assert.deepEqual(children.map(child=>child.text),['Name ','‹name›','Bangkok']);
  assert.equal(sample.data.name,'');
  const typed={data:{...sample.data,name:'เอกสารตัวอย่าง'}};
  assert.equal(previewInput(typed,[]).input,typed);
});

test('compact blank labels retain their paper field and numeric values remain typed',()=>{
  const field=(key)=>({type:'field-ref',scope:'global',key});
  const block=(id,children)=>({id,type:'text-block',props:{},children});
  const definition={sections:[{
    id:'section',inputSchema:{fields:{}},source:{fragment:{nodes:{
      name:block('name',[field('name')]),
      count:block('count',[field('count')]),
    }}},
  }],globalSchema:{fields:{}}};
  const resolved={sections:[{sectionId:'instance',definitionId:'section'}],sourceMap:{
    'instance-name':{sectionId:'instance',sourceId:'name'},
    'instance-count':{sectionId:'instance',sourceId:'count'},
  },nodes:{
    'instance-name':block('instance-name',[{type:'text',text:'‹name›'}]),
    'instance-count':block('instance-count',[{type:'text',text:'0'}]),
  }};
  const sample={data:{name:'',count:0}};
  const nameLine={nodeId:'instance-name',text:'‹name›'};
  const {lines}=trialBindings(definition,resolved,sample,{pages:[{commands:[nameLine]}]});
  assert.equal(lines.get(nameLine)?.key,JSON.stringify(['data','name']));
  assert.equal(lines.get(nameLine)?.blank,true);

  markBlankNumbers(definition,resolved,[]);
  assert.equal(resolved.nodes['instance-count'].children[0].text,'0');
  markBlankNumbers(definition,resolved,[['data','count']]);
  assert.equal(resolved.nodes['instance-count'].children[0].text,'‹count›');
  assert.equal(sample.data.count,0);
});
