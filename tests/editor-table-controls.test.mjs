import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';

const bundle=await build({stdin:{contents:`export * from './src/editor-structure.ts';`,resolveDir:process.cwd()},bundle:true,platform:'node',format:'esm',loader:{'.css':'empty'},write:false});
const {applyStructureChange,paperTableMetrics,lengthInPoints}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const at={sectionId:'s'},pt=value=>({value,unit:'pt'});
const blank=()=>({
  book:{defaultPageLayoutId:'p'},pageLayouts:{p:{page:{size:'Letter',orientation:'portrait',margin:{left:pt(48),right:pt(24)}}}},
  styles:{body:{font:{kind:'library',weight:400},fontSize:pt(9),lineHeightPt:12}},
  globalSchema:{type:'object',fields:{}},sections:[{id:'s',inputSchema:{type:'object',fields:{}},source:{kind:'blank'}}],
});
const table=(columns,rows)=>({kind:'node',type:'table',at,tableSize:{columns,rows}});

function grid(n=3){
  const {definition:def,selection:ref}=applyStructureChange(blank(),table(n,2));
  const {nodes}=def.sections[0].source.fragment,tab=nodes[ref.nodeId];
  const rows=tab.rowIds.map(id=>nodes[id].cellIds.map(cid=>nodes[cid]));
  for(const cell of rows.flat())nodes[cell.childIds[0]].children[0].text='A';
  const run=(action,percent)=>applyStructureChange(def,{kind:'paper-table',action,at:ref,percent});
  const widths=result=>result.definition.sections[0].source.fragment.nodes[tab.id].columns.map(c=>lengthInPoints(c.width));
  return {def,ref,nodes,tab,rows,run,widths};
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);

test('presets and custom resize preserve mixed-unit ratios, never mutate the source',()=>{
  const {tab,def,run,widths}=grid();
  tab.columns[0].width={unit:'mm',value:25.4};
  const before=structuredClone(def);
  for(const pct of [25,50,68.5,75,100]){
    const [a,b,c]=widths(run('resize',pct));
    near(a+b+c,540*pct/100);near(a/b,.4);near(b,c);
  }
  for(const pct of [0,-1,NaN,Infinity,101,5])assert.throws(()=>run('resize',pct));
  assert.deepEqual(def,before);
});

test('size to content follows whole lines and protects fixed images, padding and the paper boundary',()=>{
  const {def,ref,nodes,rows,run,widths}=grid();
  const cell=rows[1][0];
  nodes[cell.childIds[0]]={type:'image',props:{width:pt(130)}};
  cell.props.padding={right:pt(18)};
  const line=nodes[rows[0][1].childIds[0]].children[0];
  line.text='abc def';
  near(paperTableMetrics(def,ref).minimum[0],152);
  assert.throws(()=>run('resize',75));
  const [a,b,c]=widths(run('fit'));
  near(a,152);assert.ok(b>60&&b>c);
  line.text='abc def '.repeat(60);
  const wide=widths(run('fit'));
  near(wide[0],152);near(wide.reduce((a,b)=>a+b),540);
  assert.deepEqual(widths(run('equal')),[180,180,180]);
});

test('append edges keep total width, ids, mixed index conventions and table selection',()=>{
  const {ref,def,nodes,tab,rows,run,widths}=grid();
  for(const cell of rows[1])delete cell.props.columnIndex;
  const before=structuredClone(def),result=run('append-column');
  const next=result.definition.sections[0].source.fragment.nodes;
  assert.deepEqual(widths(result),[135,135,135,135]);
  assert.deepEqual(result.selection,ref);
  tab.rowIds.forEach((id,i)=>{
    const ids=next[id].cellIds;
    assert.deepEqual(ids.slice(0,3),nodes[id].cellIds);
    assert.equal(next[ids[3]].props.columnIndex,i===0?3:undefined);
    assert.ok(next[next[ids[3]].childIds[0]]);
  });
  const more=run('append-row');
  assert.equal(more.definition.sections[0].source.fragment.nodes[tab.id].rowIds.length,3);
  assert.deepEqual(widths(more),[180,180,180]);
  assert.deepEqual(def,before);
});

test('new columns redistribute spare space around fixed cells or refuse an impossible change',()=>{
  const {nodes,rows,run,widths,def}=grid();
  const lock=i=>nodes[rows[0][i].childIds[0]]={type:'image',props:{width:pt(170)}};
  lock(0);
  const tracks=widths(run('append-column'));
  near(tracks[0],178);near(tracks.reduce((a,b)=>a+b),540);
  lock(1);lock(2);
  const before=structuredClone(def);
  assert.throws(()=>run('append-column'),/พื้นที่ไม่พอ/);
  assert.deepEqual(before,def);
});

test('paper controls fail closed for repeat, merge and non-body grids',()=>{
  for(const kind of ['repeat','merge','band','group']){
    const {def,ref,tab,rows,run}=grid();
    const host=def.sections[0].source;
    if(kind==='repeat')host.repeats=[{tableId:tab.id,rowTemplateId:tab.rowIds[1]}];
    if(kind==='group')host.rowGroups=[{tableId:tab.id,rowTemplateIds:[tab.rowIds[1]]}];
    if(kind==='merge')rows[0][0].props.colSpan=2;
    if(kind==='band')ref.band='header';
    assert.equal(paperTableMetrics(def,ref),undefined);
    for(const action of ['resize','equal','fit','append-column','append-row'])assert.throws(()=>run(action,75));
  }
});
