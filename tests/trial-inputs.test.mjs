import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';

const bundle=await build({entryPoints:['src/editor-trial.ts'],bundle:true,platform:'node',format:'esm',write:false});
const {trialInputs}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));

test('a paused trial retains field matching data without document or format fragments',()=>{
  const schema=name=>({fields:{[name]:{type:'string'}}});
  const globalSchema=schema('total'),inputSchema=schema('number'),header=schema('title'),footer=schema('address');
  const fragment={nodes:{row:{type:'table'}}};
  const format={ownerAreaId:'a',key:'line',inputSchema:schema('item')};
  const inputs=trialInputs({globalSchema,book:{},sections:[{
    id:'s',sectionKey:'receipt',inputSchema,source:{fragment},
    header:{inputSchema:header,fragment},footer:{inputSchema:footer,fragment},
  }],areaFormats:{line:{...format,fragment}}});
  assert.deepEqual(inputs,{globalSchema,sections:[{id:'s',sectionKey:'receipt',inputSchema,header,footer}],formats:[format]});
  assert.equal(inputs.sections[0].inputSchema,inputSchema);
  assert.equal(inputs.formats[0].inputSchema,format.inputSchema);
});

test('sections without bands and formats still match by identity and key',()=>{
  const inputSchema={fields:{}};
  const inputs=trialInputs({globalSchema:inputSchema,sections:[{id:'s',sectionKey:'body',inputSchema}]});
  assert.deepEqual(inputs.sections,[{id:'s',sectionKey:'body',inputSchema,header:undefined,footer:undefined}]);
  assert.deepEqual(inputs.formats,[]);
});
