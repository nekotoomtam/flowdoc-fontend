import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';
const bundle=await build({entryPoints:['src/editor-paged-table.ts'],bundle:true,platform:'node',format:'esm',write:false});
const {PagedTable,checkSlice,nextRows}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));

const ref={sectionId:'s',nodeId:'p0',part:'inline:run0'};
function fixture(start=0,rows=2){
  const nodes={table:{id:'table',type:'table',rowIds:[]}};
  for(let n=start;n<start+rows;n++){
    nodes.table.rowIds.push('r'+n);
    nodes['r'+n]={type:'table-row',id:'r'+n,cellIds:['c'+n]};
    nodes['c'+n]={type:'table-cell',id:'c'+n,childIds:['p'+n]};
    nodes['p'+n]={type:'text-block',id:'p'+n,children:[{id:'run'+n,type:'text',text:'แถว '+n}]};
  }
  const schema={type:'object',fields:{}};
  const definition={nodeModelVersion:20,schemaVersion:2,globalSchema:schema,
    sections:[{id:'s',inputSchema:schema,source:{kind:'nodes',fragment:{rootIds:['table'],nodes}}}]};
  return {total:4,start,rows,draft:{definition,templateId:'test',fingerprint:'f'.repeat(64),revision:1,readOnly:rows!==4}};
}
const first=def=>def.sections[0].source.fragment.nodes.p0.children[0].text;
test('sparse jumps request one bounded range and stop within its overlap',()=>{
  const range=nextRows(2498*40,2510*40,40,{start:0,rows:16,total:5000});
  assert.deepEqual(range,{start:2492,count:24});
  assert.equal(nextRows(2498*40,2510*40,40,{start:2492,rows:24,total:5000}),undefined);
  const end=nextRows(4990*40,5004*40,40,{start:2492,rows:24,total:5000});
  assert.equal(end.start+end.count,5000);
});
test('returns to an edited row and saves only its text with the original revision',()=>{
  const state=new PagedTable(checkSlice(fixture(),'test',0,2));
  state.record(ref,'แถว 0','ลอง');
  state.record(ref,'ลอง','แก้แล้ว');
  state.replace(fixture(2));state.replace(fixture());
  assert.equal(first(state.page.draft.definition),'แก้แล้ว');
  const request=JSON.parse(state.saveRequest('/draft/structure').body);
  assert.deepEqual(request.edits,[{nodeId:'p0',part:'inline:run0',before:'แถว 0',text:'แก้แล้ว'}]);
  assert.equal(request.expectedRevision,1);
  assert.equal(request.definition,undefined);
  const full=fixture(0,4).draft;
  assert.equal(first(state.complete(full)),'แก้แล้ว');
  assert.equal(first(full.definition),'แถว 0');
  state.record(ref,'แก้แล้ว','แถว 0');
  assert.equal(state.edits.size,0);
});
test('rejects stale, incomplete, mismatched or wrongly addressed windows',()=>{
  const state=new PagedTable(fixture());
  assert.throws(()=>checkSlice(fixture(),'test',1,2));
  assert.throws(()=>checkSlice(fixture(),'other',0,2));
  const newer=fixture(2);newer.draft.revision++;
  assert.throws(()=>state.replace(newer));
  assert.throws(()=>state.complete(fixture().draft));
  const altered=fixture(0,4).draft;
  altered.fingerprint='1'.repeat(64);
  assert.throws(()=>state.complete(altered));
  state.record(ref,'different','แก้แล้ว');
  assert.throws(()=>state.complete(fixture(0,4).draft));
});

test('applies a matching receipt once, keeps the current slice and rejects stale acknowledgements',()=>{
  const state=new PagedTable(fixture());
  state.record(ref,'แถว 0','ใหม่');
  const ok={tableSaved:true,templateId:'test',revision:2,fingerprint:'a'.repeat(64),changedRows:1};
  for(const corrupt of [{revision:3},{templateId:'wrong'},{changedRows:0},{fingerprint:'short'},{tableSaved:false}]){
    assert.throws(()=>state.acknowledge({...ok,...corrupt}));
    assert.equal(state.edits.size,1);
    assert.equal(state.page.draft.revision,1);
  }
  state.acknowledge(ok);
  assert.equal(state.edits.size,0);
  assert.equal(state.page.draft.revision,2);
  assert.equal(state.page.draft.fingerprint,ok.fingerprint);
  assert.throws(()=>state.acknowledge(ok));
  assert.throws(()=>state.replace(fixture(2)));
  const next=fixture(2);
  Object.assign(next.draft,{revision:2,fingerprint:ok.fingerprint});
  state.replace(next);
  assert.equal(state.page.start,2);
});

test('row fingerprints bind a full handoff and keep absolute row hints across scroll',()=>{
  const tag='rows-v1:'+'a'.repeat(64);
  const slice=fixture(2);slice.draft.fingerprint=tag;
  const state=new PagedTable(checkSlice(slice,'test',2,2));
  state.record({...ref,nodeId:'p2',part:'inline:run2'},'แถว 2','ใหม่');
  const top=fixture();top.draft.fingerprint=tag;
  state.replace(top);
  assert.equal(JSON.parse(state.saveRequest('url').body).edits[0].row,2);
  const full=fixture(0,4).draft;
  assert.throws(()=>state.complete(full));
  assert.throws(()=>state.complete({...full,rowFingerprint:tag,fingerprint:tag}));
  assert.throws(()=>state.complete({...full,rowFingerprint:'rows-v1:'+'b'.repeat(64)}));
  assert.throws(()=>state.acknowledge({templateId:'test',tableSaved:true,revision:2,fingerprint:full.fingerprint,changedRows:1}));
  assert.equal(state.complete({...full,rowFingerprint:tag}).sections[0].source.fragment.nodes.p2.children[0].text,'ใหม่');
});
