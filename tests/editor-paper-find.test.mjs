import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';
const bundle=await build({entryPoints:['src/editor-paper-find.ts'],bundle:true,platform:'node',format:'esm',write:false});
const {findPaperText}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const word=text=>({inline:{type:'text',text},children:[]});
const paragraph=(...children)=>({type:'text-block',children});
const cell=(...children)=>({type:'table-cell',children});

test('locates Thai across formatting and counts field and break atoms in editor positions',()=>{
  const block=paragraph(word('ต้น'),{inline:{type:'field-ref',key:'ลูกค้า'}},{inline:{type:'line-break'}},
    word('📦ลูก'),{inline:{type:'text',text:'ค้า',styleOverride:{bold:true}}});
  const result=findPaperText([cell(block)],'ลูกค้า');
  assert.equal(result.count,1);
  assert.deepEqual(result.next,{ordinal:1,block,from:8,to:14});
  assert.deepEqual(result.next,result.previous);
});

test('never joins cells, paragraphs, line breaks or field labels',()=>{
  const root=cell(paragraph(word('ลูก')),paragraph(word('ค้า')),paragraph(word('ลูก'),{inline:{type:'line-break'}},word('ค้า')),
    paragraph(word('ลูก'),{inline:{type:'field-ref',key:'ลูกค้า'}},word('ค้า')));
  assert.equal(findPaperText([root,cell(paragraph(word('ลูก'))),cell(paragraph(word('ค้า')))],'ลูกค้า').count,0);
  assert.equal(findPaperText([root],'   ').count,0);
});

test('literal punctuation, case, duplicate hits and wrap in document order',()=>{
  const a=paragraph(word('a.[1] A.[1]')),b=paragraph(word('a.[1]'));
  const find=i=>findPaperText([cell(a),cell(b)],'A.[1]',i);
  assert.equal(find().count,3);
  assert.equal(find().previous.block,b);
  assert.equal(find(1).next.from,7);
  assert.equal(find(1).previous.ordinal,3);
  assert.equal(find(2).next.block,b);
  assert.equal(find(3).next.ordinal,1);
  assert.equal(find(3).previous.from,7);
  assert.equal(findPaperText([a],'a.*').count,0);
});

test('reads current draft text, including a late row and edited literals',()=>{
  const roots=Array.from({length:5000},()=>cell(paragraph(word('กล่อง'))));
  const last=roots.at(-1).children[0];
  assert.equal(findPaperText(roots,'กล่อง',4999).next.block,last);
  last.children[0].inline.text='บรรจุ';
  assert.equal(findPaperText(roots,'กล่อง').count,4999);
  assert.equal(findPaperText(roots,'บรรจุ').next.block,last);
});
