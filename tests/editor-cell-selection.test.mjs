import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';
const bundle=await build({stdin:{contents:[
  "export {windowedCellKeys,adjacentCell} from './src/editor-cell-selection.ts';",
  "export {Schema} from 'prosemirror-model';",
  "export {EditorState,TextSelection} from 'prosemirror-state';"
].join('\n'),resolveDir:process.cwd()},bundle:true,platform:'node',format:'esm',write:false});
const {Schema,EditorState,TextSelection,windowedCellKeys,adjacentCell}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const schema=new Schema({nodes:{doc:{content:'p'},p:{content:'inline*'},text:{group:'inline'},field:{inline:true,group:'inline'}},marks:{run:{attrs:{id:{}}}}});
const text=schema.text('498',[schema.mark('run',{id:'price'})]);
function viewFor(content){
  const doc=schema.node('doc',null,[schema.node('p',null,content)]);
  const view={state:EditorState.create({doc}),editable:true};
  view.dispatch=tr=>{view.state=view.state.apply(tr);};
  return view;
}
function select(view,key){
  return windowedCellKeys.props.handleKeyDown(view,{key,keyCode:65,ctrlKey:true});
}
test('Ctrl+A on English and Thai layouts replaces just the cell text and keeps the original run',()=>{
  for(const key of ['a','ฟ']){
    const view=viewFor([text]);
    assert.equal(select(view,key),true);
    const {selection,tr}=view.state;
    assert.ok(selection instanceof TextSelection);
    assert.deepEqual([selection.from,selection.to],[1,4]);
    const result=tr.insertText('ส่งของ').doc.firstChild;
    assert.equal(result.textContent,'ส่งของ');
    assert.equal(result.firstChild.marks[0].attrs.id,'price');
  }
});
test('leave composition, empty, read-only, field and mixed cells to the default keymap',()=>{
  for(const view of [viewFor([]),viewFor([schema.node('field')]),viewFor([text,schema.text('x')]),
    Object.assign(viewFor([text]),{composing:true}),Object.assign(viewFor([text]),{editable:false})]){
    const before=view.state;
    assert.equal(select(view,'a'),false);
    assert.equal(view.state,before);
  }
});

test('cell traversal wraps in both directions and stops at table boundaries',()=>{
  const table={type:'table',children:[]};
  const rows=[0,1].map(rowIndex=>({type:'table-row',parent:table,rowIndex,children:[]}));
  table.children.push(...rows,{type:'repeat'});
  for(const row of rows)row.children=[0,1].map(()=>({type:'table-cell',parent:row,children:[]}));
  const [a,b,c,d]=rows.flatMap(r=>r.children);
  assert.equal(adjacentCell(a,true),undefined);
  assert.equal(adjacentCell(a,false),b);
  assert.equal(adjacentCell(b,false),c);
  assert.equal(adjacentCell(c,true),b);
  assert.equal(adjacentCell(d,false),undefined);
  table.children.reverse();
  assert.equal(adjacentCell(d,false),a);
});
