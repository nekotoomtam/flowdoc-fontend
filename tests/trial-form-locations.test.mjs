import test from 'node:test';
import assert from 'node:assert/strict';
import {authoredTrialField,trialBindings} from '../scripts/trial-preview-bindings.mjs';

test('a repeat occurrence resolves only to its exact input row and inline source',()=>{
  const field={id:'goods-a',type:'field-ref',scope:'item',key:'goods'};
  const nodes={
    row:{id:'row',cellIds:['cell']},
    cell:{id:'cell',childIds:['text']},
    text:{id:'text',type:'text-block',children:[field,{...field,id:'goods-b'}]},
  };
  const definition={
    globalSchema:{fields:{}},
    sections:[{id:'doc',source:{fragment:{nodes:{}}},inputSchema:{fields:{cargo:{areaId:'cargo-area'}}}}],
    areaFormats:{cargo:{fragment:{nodes},repeats:[{rowTemplateId:'row',source:{scope:'local',key:'rows'}}]}},
  };
  const source={sectionId:'s',sourceId:'text',areaId:'cargo-area',areaFormatId:'cargo',areaEntryIndex:0,itemIndex:1};
  const resolved={sections:[{sectionId:'s',definitionId:'doc'}],
    sourceMap:{first:{...source,itemIndex:0},second:source}};
  const sample={data:{},sections:[{data:{cargo:[{data:{rows:[{goods:'SAME'},{goods:'SAME'}]}}]}}]};
  const key=i=>JSON.stringify(['sections',0,'data','cargo',0,'data','rows',i,'goods']);
  const expected={sectionId:'doc',nodeId:'text',formatId:'cargo',band:undefined,part:'inline:goods-b'};
  assert.deepEqual(authoredTrialField(definition,resolved,sample,key(1),'second::inline:goods-b'),
    {ref:expected,repeat:{number:2,count:2}});
  assert.equal(authoredTrialField(definition,resolved,sample,key(1),'first::inline:goods-b'),undefined);
  assert.equal(authoredTrialField(definition,resolved,sample,key(1),'second'),undefined);
  assert.equal(authoredTrialField(definition,resolved,sample,key(1),'second::inline:removed'),undefined);
  nodes.text.children=[field];
  assert.equal(authoredTrialField(definition,resolved,sample,key(1),'second').ref.part,'inline:goods-a');
});

test('mixed totals and images locate the correct bill without creating editable caret ranges',()=>{
  const ref=key=>({type:'field-ref',scope:'section',key});
  const nodes={
    total:{type:'text-block',children:[ref('quantity'),{type:'text',text:' '},ref('unit')]},
    logo:{type:'image',props:{source:{scope:'section',key:'logo'}}},
  };
  const definition={sections:[{id:'form',source:{fragment:{nodes}}}]};
  const resolved={sections:[{sectionId:'a',definitionId:'form'},{sectionId:'b',definitionId:'form'}],
    sourceMap:{totalB:{sourceId:'total',sectionId:'b'},logoA:{sourceId:'logo',sectionId:'a'}}};
  const box={xPt:15,yPt:25,widthPt:85,heightPt:10};
  const draw={pages:[{commands:[],images:[{nodeId:'logoA',...box}]},
    {commands:[{nodeId:'totalB',bounds:box,text:'4 containers'}]}]};
  const result=trialBindings(definition,resolved,{sections:[]},draw);
  const key=(i,name)=>JSON.stringify(['sections',i,'data',name]);
  assert.deepEqual({...result.fieldPages},{[key(0,'logo')]:0,[key(1,'quantity')]:1,[key(1,'unit')]:1});
  assert.deepEqual(result.formMarks[1],[{keys:[key(1,'quantity'),key(1,'unit')],...box}]);
  assert.equal(result.lines.size,0);
});
