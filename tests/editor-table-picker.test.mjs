import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';

const bundle=await build({stdin:{contents:`export * from './src/editor-structure.ts';export {gridSize} from './src/editor-table-picker.ts';`,resolveDir:process.cwd()},bundle:true,platform:'node',format:'esm',loader:{'.css':'empty'},write:false});
const {applyStructureChange,gridSize,newTableWidth,tableSizeIssue}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const at={sectionId:'s'},pt=value=>({value,unit:'pt'});
const blank=()=>({
  book:{defaultPageLayoutId:'p'},pageLayouts:{p:{page:{size:'Letter',orientation:'portrait',margin:{left:pt(48),right:pt(24)}}}},
  styles:{body:{font:{kind:'library',weight:400},fontSize:pt(9),lineHeightPt:12}},
  globalSchema:{type:'object',fields:{}},sections:[{id:'s',inputSchema:{type:'object',fields:{}},source:{kind:'blank'}}],
});
const table=(columns,rows)=>({kind:'node',type:'table',at,tableSize:{columns,rows}});

test('5 by 5 grid keeps each dimension at least two, maps columns first and cancels outside',()=>{
  const rect={left:10,top:25,width:160,height:160};
  for(let x=0;x<5;x++)for(let y=0;y<5;y++){
    assert.deepEqual(gridSize(26+32*x,41+32*y,rect),{columns:Math.max(2,x+1),rows:Math.max(2,y+1)});
  }
  for(const [x,y] of [[9,28],[12,24],[170,40],[50,185]])assert.equal(gridSize(x,y,rect),undefined);
});

test('insertion is one immutable change with complete rows, equal widths and distinct cells',()=>{
  for(const [columns,rows] of [[2,2],[4,3],[3,4],[5,5],[6,3],[4,8]]){
    const start=applyStructureChange(blank(),{kind:'node',type:'text-block',at});
    const snapshot=structuredClone(start.definition);
    const result=applyStructureChange(start.definition,{...table(columns,rows),position:{anchor:start.selection.nodeId,side:'before'}});
    assert.deepEqual(start.definition,snapshot);
    const {nodes,rootIds}=result.definition.sections[0].source.fragment;
    assert.deepEqual(rootIds,[result.selection.nodeId,start.selection.nodeId]);
    const node=nodes[rootIds[0]];
    assert.deepEqual(node.columns.map(c=>c.width),Array(columns).fill(pt(540/columns)));
    assert.equal(node.rowIds.length,rows);
    const cells=node.rowIds.flatMap(id=>nodes[id].cellIds);
    assert.equal(new Set(cells).size,columns*rows);
    assert.equal(new Set(cells.map(id=>nodes[id].childIds[0])).size,columns*rows);
    cells.forEach((id,i)=>assert.equal(nodes[id].props.columnIndex,i%columns));
  }
});
test('effective page layout, landscape and band offsets determine the available space',()=>{
  const doc=blank(),s=doc.sections[0];
  doc.pageLayouts.wide={page:{...doc.pageLayouts.p.page,orientation:'landscape'}};
  s.pageLayoutId='wide';
  assert.equal(newTableWidth(doc,at),720);
  s.header={placement:{left:pt(20),right:pt(30)}};
  assert.equal(newTableWidth(doc,{...at,band:'header'}),742);
});
test('reject invalid, too narrow or excessive dimensions before constructing any rows',()=>{
  const doc=blank();
  for(const [w,h] of [[1,3],[3,1],[2.5,4],[3,NaN],[2,Infinity],[0,4],[28,2],[5,101]]){
    assert.ok(tableSizeIssue({columns:w,rows:h},540));
    assert.throws(()=>applyStructureChange(doc,table(w,h)));
    assert.deepEqual(doc,blank());
  }
  assert.equal(tableSizeIssue({columns:5,rows:100},540),undefined);
  assert.ok(tableSizeIssue({columns:2,rows:2},16));
});
