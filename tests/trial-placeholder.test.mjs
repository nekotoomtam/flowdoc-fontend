import test from 'node:test';
import assert from 'node:assert/strict';
import {previewInput,markBlankRuns,markBlankNumbers,markBlankDates,trialBindings} from '../scripts/trial-preview-bindings.mjs';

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

test('date placeholders follow authored leaf IDs and preserve a real 2000 date in another header',()=>{
  const field={id:'date',type:'field-ref',scope:'header',key:'shipmentDate'};
  const dateSchema={fields:{shipmentDate:{type:'date'}}};
  const heading={id:'title',type:'text-block',children:[{id:'intro',type:'text',text:'Shipment\nDate: '},field]};
  const definition={globalSchema:{fields:{}},sections:[{id:'definition',sectionKey:'shipment',inputSchema:{fields:{}},
    source:{fragment:{nodes:{}}},header:{fragment:{nodes:{title:heading}},inputSchema:dateSchema}}]};
  const sample={data:{},sections:[{sectionKey:'shipment',data:{},header:{shipmentDate:'2000-01-01'}},
    {sectionKey:'shipment',data:{},header:{shipmentDate:'2000-01-01'}}]};
  const blanks=[['sections',0,'header','shipmentDate']];
  function build(){
    return {nodes:{},sourceMap:{},sections:[0,1].map(i=>{
      const id='heading'+i,sectionId='section'+i;
      return {sectionId,definitionId:'definition',header:{sourceMap:{[id]:{sectionId,sourceId:heading.id},value:{sourceId:field.id}},
        nodes:{[id]:{id,type:'text-block',props:{},children:[{id:'prefix',type:'text',text:'Shipment'},
          {id:'newline',type:'line-break'},{id:'suffix',type:'text',text:'Date: '},{id:'value',type:'text',text:'01/01/2000'}]}}}};
    })};
  }
  const lines=doc=>doc.sections.map((s,i)=>s.header.nodes['heading'+i].children.map(c=>c.text??'\n').join(''));
  const marked=build();
  markBlankDates(definition,marked,sample,blanks);
  assert.deepEqual(lines(marked),['Shipment\nDate: ‹shipmentDate›','Shipment\nDate: 01/01/2000']);
  const fallback=build();
  markBlankDates(definition,fallback,sample,blanks,true);
  assert.deepEqual(lines(fallback),['Shipment\nDate: ','Shipment\nDate: 01/01/2000']);
  assert.equal(Object.hasOwn(fallback.sections[0].header.sourceMap,'value'),false);
  assert.equal(Object.hasOwn(fallback.sections[1].header.sourceMap,'value'),true);
  assert.throws(()=>markBlankDates(definition,build(),sample,[['data','shipmentDate']]),/invalid_blank_date_path/);
});
