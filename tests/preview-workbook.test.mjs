import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {transform} from 'esbuild';
import {readFile} from 'node:fs/promises';
import ExcelJS from 'exceljs';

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

test('declared date fields round-trip from ISO text and native Excel date cells without retyping legacy strings',async()=>{
  const definition={globalSchema:{fields:{issueDate:{type:'date'},legacyDate:{type:'string'}}},sections:[
    {sectionKey:'first',inputSchema:{fields:{rows:{type:'array',items:{fields:{day:{type:'date'}}}}}}},
  ]};
  const sample={data:{legacyDate:'02/12/2026'},sections:[
    {sectionKey:'first',instanceKey:'first',data:{rows:[{day:'2026-12-02'}]}},
  ]};
  const blob=await exportData('date',sample,{},definition);
  const workbook=new ExcelJS.Workbook();await workbook.xlsx.load(await blob.arrayBuffer());
  const root=workbook.worksheets.find(sheet=>sheet.state==='visible');
  const issue=root.getRow(1).values.indexOf('data.issueDate');
  const legacy=root.getRow(1).values.indexOf('data.legacyDate');
  assert(issue>0&&legacy>0,'A blank declared date has an editable Excel column');
  root.getCell(2,issue).value=new Date('2026-12-02T00:00:00Z');
  root.getCell(2,issue).numFmt='yyyy-mm-dd';
  const file=async()=>new File([await workbook.xlsx.writeBuffer()],'date.xlsx');
  const imported=await importData('date',await file(),definition);
  assert.deepEqual(JSON.parse(JSON.stringify(imported.sample)),{
    ...sample,data:{...sample.data,issueDate:'2026-12-02'},
  });
  root.getCell(2,legacy).value=new Date('2026-12-02T00:00:00Z');
  root.getCell(2,legacy).numFmt='yyyy-mm-dd';
  await assert.rejects(importData('date',await file(),definition),/ชนิดข้อมูลไม่ตรง/);
  root.getCell(2,legacy).value=sample.data.legacyDate;
  root.getCell(2,issue).value='2026-02-30';
  await assert.rejects(importData('date',await file(),definition),/YYYY-MM-DD/);
});
