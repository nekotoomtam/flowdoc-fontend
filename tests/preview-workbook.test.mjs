import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {transform} from 'esbuild';
import {readFile} from 'node:fs/promises';

const {code}=await transform(await readFile(new URL('../src/preview-workbook.ts',import.meta.url),'utf8'),{loader:'ts',format:'cjs'});
const compiled={exports:{}};
new Function('module','exports','require',code)(compiled,compiled.exports,createRequire(import.meta.url));
const {exportData,importData}=compiled.exports;

test('preview workbook keeps records, Thai text, numeric and blank values, nested lists and images',async()=>{
  const sample={data:{title:'ใบส่งของ'},sections:[1,9].map(n=>({sectionKey:'S0001',instanceKey:'I'+n,data:{amount:n,empty:'',rows:[{label:'กี่',qty:0}],flags:[false,true]}}))};
  const images={logo:'YWJj'};
  const blob=await exportData('company-delivery',sample,images);
  const file=new File([blob],'delivery.xlsx');
  assert.deepEqual(JSON.parse(JSON.stringify(await importData('company-delivery',file))),{sample,images});
  await assert.rejects(importData('other',file),/แม่แบบนี้/);
});
