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
    assert.deepEqual(nodes[start.selection.nodeId].children,[]);
    const node=nodes[rootIds[0]];
    assert.deepEqual(node.columns.map(c=>c.width),Array(columns).fill(pt(540/columns)));
    assert.equal(node.rowIds.length,rows);
    const cells=node.rowIds.flatMap(id=>nodes[id].cellIds);
    assert.equal(new Set(cells).size,columns*rows);
    assert.equal(new Set(cells.map(id=>nodes[id].childIds[0])).size,columns*rows);
    cells.forEach((id,i)=>{
      assert.equal(nodes[id].props.columnIndex,i%columns);
      assert.deepEqual(nodes[nodes[id].childIds[0]].children,[]);
    });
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

test('new paragraphs contain no hint and user literals survive further insertions',()=>{
  const layout=applyStructureChange(blank(),{kind:'node',type:'columns',at,layoutWeights:[60,40]});
  const left=layout.selection,right={...left,part:'column:1'};
  const title=applyStructureChange(layout.definition,{kind:'column-content',at:left,type:'text-block',text:'ข้อความใหม่'});
  const grid=applyStructureChange(title.definition,{...table(2,2),at:right});
  const more=applyStructureChange(grid.definition,{kind:'node',at:grid.selection,type:'table-row'});
  const {nodes}=more.definition.sections[0].source.fragment;
  assert.equal(nodes[title.selection.nodeId].children[0].text,'ข้อความใหม่');
  const lines=Object.values(nodes).filter(n=>n.type==='text-block'&&n.id!==title.selection.nodeId);
  assert.equal(lines.length,6);
  for(const p of lines)assert.deepEqual(p.children,[]);
  const location={...at,nodeId:lines[0].id};
  const parts=[{type:'text',id:'user-text',text:'พิมพ์ข้อความ'}];
  const typed=applyStructureChange(more.definition,{kind:'paragraph-parts',at:location,parts});
  const cleared=applyStructureChange(typed.definition,{kind:'paragraph-parts',at:location,parts:[]});
  assert.deepEqual(typed.definition.sections[0].source.fragment.nodes[location.nodeId].children,parts);
  assert.deepEqual(cleared.definition.sections[0].source.fragment.nodes[location.nodeId].children,[]);
});
