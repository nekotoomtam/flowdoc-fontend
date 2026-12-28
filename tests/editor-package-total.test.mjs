import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const bundle=await build({entryPoints:['src/editor-creation.ts'],bundle:true,platform:'node',format:'esm',write:false});
const {packageSources,setPackageTotal}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const array={type:'array',items:{fields:{qty:{type:'string'},unit:{type:'string'},n:{type:'number'},auto:{type:'string',computed:{}}}}};
const ref={sectionId:'s'},rule={source:{scope:'section',key:'lines'}};
const values={key:'result',arrayField:'lines',quantity:'qty',unit:'unit',format:'standard'};
const fixture=(kind='repeats')=>({sections:[{id:'s',source:{[kind]:[rule,rule,{source:{scope:'global',key:'other'}}]},
  inputSchema:{fields:{lines:array,other:array}}}]});
for(const kind of ['repeats','rowGroups'])test(kind+' selects only section text inputs and preserves metadata',()=>{
  const doc=fixture(kind);
  const lists=packageSources(doc.sections[0]);
  assert.deepEqual(lists.map(l=>l.columns.map(([k])=>k)),[['qty','unit']]);
  const created=setPackageTotal(doc,ref,values);
  assert.equal(doc.sections[0].inputSchema.fields.result,undefined);
  const field=created.sections[0].inputSchema.fields.result;
  assert.deepEqual(field.computed,{calculation:'packageTotalInWords',arrayField:'lines',inputs:{quantity:'qty',unit:'unit'}});
  field.label='original';
  for(const format of ['rectangularTank','cylindricalTank']){
    const changed=setPackageTotal(created,ref,{...values,format},'result').sections[0].inputSchema.fields.result;
    assert.equal(changed.label,'original');assert.equal(changed.computed.format,format);
  }
});
test('reject missing, unrelated, computed, duplicate and conflicting fields',()=>{
  for(const v of [{quantity:'unit'},{quantity:'n'},{unit:'auto'},{unit:'missing'},{arrayField:'other'},{key:'lines'},{key:'constructor'},{format:'invalid'}])
    assert.throws(()=>setPackageTotal(fixture(),ref,{...values,...v}));
  assert.throws(()=>setPackageTotal(fixture(),ref,values,'lines'));
});
