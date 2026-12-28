import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';

const bundle=await build({entryPoints:['src/editor-trial.ts'],bundle:true,platform:'node',format:'esm',write:false});
const {trialInputs,packageIssue}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));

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

test('checks the exact total inputs and row before preview without changing values',()=>{
  const spec={calculation:'packageTotalInWords',inputs:{quantity:'q',unit:'u'}};
  const good={q:'1,500',u:'box'};
  const check=(row,format)=>packageIssue([row],{...spec,format});
  assert.equal(packageIssue([good,{q:'0',u:' BOX '}],spec),undefined);
  for(const q of ['', '  ', '-1','0.5','3,00','1000000000000000']){
    assert.equal(check({q,u:'box'}).key,'q');
  }
  const wrong=packageIssue([good,{q:'2',u:'bag'}],spec);
  assert.equal(wrong.index,1);
  assert.equal(wrong.key,'u');
  assert.equal(check({q:'1',u:''}).key,'u');
  assert.equal(packageIssue([{q:'999999999999999',u:'box'},good],spec).index,1);
  assert.deepEqual(good,{q:'1,500',u:'box'});
  for(const [format,u] of [['rectangularTank','TK'],['cylindricalTank','ISO TANK']]){
    assert.equal(check({q:'3',u},format),undefined);
    assert.equal(check(good,format).key,'u');
  }
});
