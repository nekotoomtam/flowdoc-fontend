import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';

const result=await build({entryPoints:['src/editor-column-choices.ts'],bundle:true,platform:'node',format:'esm',write:false});
const {columnChoices}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));

test('a column preview matches the weights placed and leaves the panel preset alone',t=>{
  const options=['1','1,1','60,40','40,60','1,1,1'].map(value=>({
    value,text:value,selected:value==='1,1',dataset:{caption:value}
  }));
  const placements=[];
  const original=globalThis.document;
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document;});
  globalThis.document={createElement:()=>({
    children:[],style:{},attributes:{},
    setAttribute(k,v){this.attributes[k]=v;},removeAttribute(k){delete this.attributes[k];},
    append(...args){this.children.push(...args);},replaceChildren(...args){this.children=args;}
  })};
  const [heading,row]=columnChoices({options},weights=>placements.push(weights)).children;
  const bar=()=>heading.children[1];
  assert.equal(bar().style.gridTemplateColumns,'1fr 1fr');
  assert.equal(row.children.length,5);
  for(const [i,weights] of [[1],[1,1],[60,40],[40,60],[1,1,1]].entries()){
    const button=row.children[i];
    const grid=weights.map(w=>w+'fr').join(' ');
    assert.equal(button.children[0].style.gridTemplateColumns,grid);
    button.onpointerenter();
    assert.equal(bar().style.gridTemplateColumns,grid);
    row.children[(i+1)%5].onpointerenter();
    button.onfocus();
    assert.equal(bar().style.gridTemplateColumns,grid);
    if(i===2||i===3)assert.deepEqual(bar().children.map(c=>c.textContent),['ซ้าย '+weights[0]+'%','ขวา '+weights[1]+'%']);
    assert.deepEqual(placements,[]);
    button.onclick();
    assert.deepEqual(placements.splice(0),[weights]);
    assert.deepEqual(options.filter(o=>o.selected).map(o=>o.value),['1,1']);
  }
});
