import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';
const bundle=await build({entryPoints:['src/editor-structure.ts'],bundle:true,format:'esm',platform:'node',write:false});
const {tableDividerSteps,tableDividerLimits,invalidateTextWidths,widthFontRevision}=await import(
  'data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));

function fixture(){
  const pt=value=>({unit:'pt',value});
  const table={id:'table',type:'table',columns:[{width:pt(180)},{width:pt(180)}],rowIds:[]};
  const nodes={table},fragment={rootIds:['table'],nodes};
  const definition={styles:{base:{fontSize:pt(8)}},sections:[{id:'s',source:{fragment}}]};
  for(let i=0;i<65;i++){
    const id='r'+i;
    table.rowIds.push(id);
    nodes[id]={id,type:'table-row',cellIds:['a'+i,'b'+i]};
    for(const k of nodes[id].cellIds){
      nodes[k]={id:k,type:'table-cell',childIds:['p'+k]};
      nodes['p'+k]={type:'text-block',id:'p'+k,props:{textStyleId:'base'},children:[{type:'text',text:'1'}]};
    }
  }
  const args=[table,fragment,0,{definition,at:{sectionId:'s',nodeId:'table'}}];
  return {args,nodes,definition};
}

test('a scan yields between batches and the final offscreen row constrains both directions',()=>{
  const {args,nodes}=fixture();
  const initial=tableDividerLimits(...args);
  nodes.pa64.children[0].text='123456789';
  nodes.pb64.children[0].text='unbreakable';
  const scan=tableDividerSteps(...args);
  let next=scan.next(),batches=0;
  while(!next.done){
    assert.equal(next.value,undefined);
    batches++;next=scan.next();
  }
  assert.ok(batches>1);
  assert.ok(next.value.min>initial.min&&next.value.max<initial.max);
  assert.match(next.value.minReason,/65$/);
  assert.deepEqual(next.value,tableDividerLimits(...args));
  nodes.b64.props={columnIndex:0};
  assert.equal(tableDividerLimits(...args),undefined);
});

test('literal widths track edits, resolved style, font changes and content too wide to resize',()=>{
  const {args,nodes,definition}=fixture();
  const text=nodes.pa64.children[0];
  text.text='ABCDE';
  const initial=tableDividerLimits(...args);
  definition.styles.base.fontSize.value=12;
  assert.ok(tableDividerLimits(...args).min>initial.min);
  const revision=widthFontRevision();
  invalidateTextWidths();
  assert.ok(widthFontRevision()>revision);
  text.text='A'.repeat(80);
  // An already oversized word blocks shrinking just that track.
  assert.equal(tableDividerLimits(...args).min,.5);
  nodes.pb64.children[0].text=text.text;
  assert.equal(tableDividerLimits(...args),undefined);
  text.text='7';
  assert.ok(tableDividerLimits(...args).min<initial.min);
});
