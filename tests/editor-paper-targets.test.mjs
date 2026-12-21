import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';

const result=await build({entryPoints:['src/editor-paper-targets.ts'],bundle:true,platform:'node',format:'esm',write:false});
const {paperContainer,inTextRun,paperScopes,paragraphTargetsOwner,previewBox,previewCaption}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));

test('a table inside a body column exposes both owners without visiting siblings or rows',()=>{
  const group={type:'columns'};
  const lane={type:'column',parent:group};
  const table={type:'table',parent:lane,get children(){throw Error('no scan');}};
  const row={type:'table-row',parent:table},cell={type:'table-cell',parent:row};
  const text={type:'text-block',parent:cell};
  assert.deepEqual(paperScopes(text),{cell,row,table,lane});
  assert.deepEqual(paperScopes(table),{cell:undefined,row:undefined,table,lane});
  assert.deepEqual(paperScopes(group),{cell:undefined,row:undefined,table:undefined,lane:undefined});
});
test('only a direct cell or column owns the blank part of a paragraph',()=>{
  for(const kind of ['td[data-build-cell]','[data-body-column]','.definition-body','.definition-frame']){
    const parentElement={matches:s=>s.split(',').includes(kind)};
    assert.equal(paperContainer({parentElement}),kind.startsWith('.')?undefined:parentElement);
  }
  for(const kind of ['[data-author-inline]','[data-field-id]','button','[contenteditable=true]','p']){
    assert.equal(inTextRun({closest:s=>s.split(',').includes(kind)}),kind!=='p');
  }
});

test('preview matches click on the empty line, the ink and the tail of a filled cell',()=>{
  const tail={closest:()=>null},ink={closest:()=>({})};
  const text=[{inline:{type:'text',text:'สินค้า'}}];
  assert.equal(paragraphTargetsOwner(tail,[],false),false);
  assert.equal(paragraphTargetsOwner(tail,text,false),true);
  assert.equal(paragraphTargetsOwner(ink,text,false),false);
  assert.equal(paragraphTargetsOwner(tail,[{inline:{type:'field-ref'}}],false),true);
  assert.equal(paragraphTargetsOwner(tail,text,true),false);
});

test('the table preview uses the actual grid, and cell captions use the rendered coordinates',()=>{
  const grid={},row={dataset:{authoredRow:'4975'}};
  const wrapper={matches:s=>s==='.definition-table',querySelector:s=>s===':scope > table'?grid:null};
  const td={matches:()=>false,dataset:{authoredColumn:'3'},closest:()=>row};
  assert.equal(previewBox(wrapper),grid);
  assert.equal(previewBox(td),td);
  assert.equal(previewCaption('table-cell','เซลล์',td),'แถว 4975 · เซลล์ 3');
  assert.equal(previewCaption('table-row','แถว',row),'แถว 4975');
  assert.equal(previewCaption('column','คอลัมน์ 2',{}),'คอลัมน์ 2');
});
