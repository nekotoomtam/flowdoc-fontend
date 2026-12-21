import test from 'node:test';
import assert from 'node:assert/strict';
import {matchesOpening,openingDraft,stageOpening,visibleDraft,sealedPage,sameOpeningRows,rangeDraft,sealedRange} from '../src/preview-first-page.mjs';

function example(){
  const table={type:'table',props:{},columns:[{}],rowIds:[]};
  const nodes={t:table};
  for(let i=0;i<500;i++){
    table.rowIds.push('r'+i);
    nodes['r'+i]={type:'table-row',cellIds:['c'+i]};
    nodes['c'+i]={type:'table-cell',props:{columnIndex:0},childIds:['b'+i]};
    nodes['b'+i]={type:'text-block',props:{},children:[{type:'text',text:String(i)}]};
  }
  const source={kind:'authored',fragment:{rootIds:['t'],nodes}};
  const definition={sections:[{source,pageLayoutId:'p'}],book:{contentSlot:'body'},pageLayouts:{p:{page:{}}}};
  return {definition,trial:{sections:[{}]},nodes,source,table};
}
test('opening reads bounded rows without mutating the original or cloning its tail',()=>{
  const {definition,trial,nodes,table}=example();
  Object.defineProperty(nodes,'r144',{get(){throw Error('offscreen');}});
  const sample=visibleDraft(definition,trial);
  const copy=sample.definition.sections[0].source.fragment.nodes;
  assert.equal(copy.t.rowIds.length,48);
  assert.equal(Object.keys(copy).length,145);
  assert.equal(copy.b47,nodes.b47);
  assert.equal(table.rowIds.length,500);
  assert.equal(visibleDraft(definition,{...trial,pageIndex:2}).rows,144);
  assert.equal(visibleDraft(definition,{...trial,pageIndex:3}),undefined);
});
test('extend a bounded prefix on demand, preserving all rows above a split',()=>{
  const {definition,trial,nodes,table}=example();
  Object.defineProperty(nodes,'r384',{get(){throw Error('outside budget');}});
  const next=rangeDraft(definition,trial,1,48);
  assert.equal(next.rows,112);
  assert.equal(next.definition.sections[0].source.fragment.nodes.b0,nodes.b0);
  assert.equal(rangeDraft(definition,trial,3,112).rows,176);
  assert.equal(rangeDraft(definition,trial,9,368).rows,384);
  assert.equal(rangeDraft(definition,trial,11,384),undefined);
  assert.equal(rangeDraft(definition,trial,-1,48),undefined);
  table.rowIds.length=100;
  assert.equal(rangeDraft(definition,trial,1,48).rows,99);
  assert.equal(rangeDraft(definition,trial,2,99),undefined);
  assert.equal(rangeDraft(definition,{...trial,focus:{}},1,48),undefined);
  nodes.c57.props.rowSpan=2;
  assert.equal(rangeDraft(definition,trial,1,48),undefined);
});
test('publish up to two consecutive proven breaks, never skip a missing cut',()=>{
  const draw={pages:Array.from({length:5},()=>({commands:[]}))};
  const cuts=[27,56,87,105].map(requiredRows=>({requiredRows}));
  const cache={previous:()=>({cuts})};
  const next=()=>sealedRange(draw,cache,'t',{index:1,rows:112});
  assert.deepEqual(next(),[1,2]);
  cuts[2].requiredRows=113;
  assert.deepEqual(next(),[1]);
  draw.pages[1].commands=[{id:'system-page-1'}];
  assert.deepEqual(next(),[]);
  draw.pages[1].commands=[];
  delete cuts[1];
  assert.deepEqual(next(),[]);
});
test('only an exact first window can match the complete saved draft',()=>{
  const {definition,trial,nodes}=example();
  const prefix=structuredClone(visibleDraft(definition,trial).definition);
  assert.equal(visibleDraft(prefix,trial),undefined);
  assert.equal(visibleDraft(prefix,trial,500).rows,48);
  for(const total of [48,99,NaN,500.5])assert.equal(visibleDraft(prefix,trial,total),undefined);
  assert.equal(visibleDraft(prefix,{...trial,pageIndex:1},500),undefined);
  assert.equal(sameOpeningRows(prefix,definition,500),true);
  assert.equal(sameOpeningRows(prefix,definition,5000),false);
  nodes.b47.children[0].text='changed';
  assert.equal(sameOpeningRows(prefix,definition,500),false);
  prefix.sections[0].source.fragment.nodes.t.rowIds.pop();
  assert.equal(visibleDraft(prefix,trial,500),undefined);
});
test('complex layout, inputs and small documents stay on the complete path',()=>{
  for(const change of [x=>x.table.rowIds.length=80,x=>x.table.props.headerRowCount=1,
    x=>x.table.rowGroups=[{}],x=>x.nodes.c0.props.rowSpan=2,x=>x.source.repeats=[{}],
    x=>x.source.rowGroups=[{}],x=>x.definition.sections[0].header={},x=>x.definition.sections[0].footer={},
    x=>x.definition.pageLayouts.p.footer={},x=>x.trial.images=[{}],x=>x.trial.focus={},
    x=>x.nodes.b1.children=[{type:'page-field'}]]){
    const x=example();change(x);
    assert.equal(visibleDraft(x.definition,x.trial),undefined);
  }
});
test('never publish a sample end, an unproven cut or a system page total',()=>{
  const draw={pages:[{commands:[]}]},cut={requiredRows:34};
  const cache={previous:()=>({cuts:[cut]})};
  const sealed=()=>sealedPage(draw,cache,'t',{index:0,rows:48});
  assert.equal(sealed(),false);
  draw.pages.push({});
  assert.equal(sealed(),true);
  cut.requiredRows=49;assert.equal(sealed(),false);
  cut.requiredRows=48;draw.pages[0].commands=[{id:'system-page-0'}];
  assert.equal(sealed(),false);
});

test('only the same saved revision with the same ordered faces can resume an opening',()=>{
  const fonts=[{faceId:'A',sha256:'1'},{faceId:'B',sha256:'2'}];
  const draft={revision:3,fingerprint:'current'};
  const opening={...draft,fonts};
  const request={draft,fonts:structuredClone(fonts),resume:true};
  assert.equal(matchesOpening(opening,request),true);
  for(const patch of [{draft:{...draft,revision:4}},{draft:{...draft,fingerprint:'stale'}},
    {fonts:[...fonts].reverse()},{fonts:[fonts[0],{...fonts[1],sha256:'3'}]},{resume:false}]){
    assert.equal(matchesOpening(opening,{...request,...patch}),false);
  }
  assert.equal(matchesOpening(undefined,request),false);
});

test('only a resumable, exact 64-row opening can request two proved cuts',()=>{
  const {definition,trial,table}=example();
  table.rowIds.length=64;
  const prefix={draft:{definition},total:500,rows:64,resume:true};
  const clip=openingDraft(prefix,trial);
  assert.equal(clip.rows,64);
  assert.equal(openingDraft({...prefix,resume:false},trial),undefined);
  assert.equal(openingDraft({...prefix,rows:48},trial),undefined);
  assert.equal(openingDraft(prefix,{...trial,pageIndex:1}),undefined);
  const draw={pages:Array.from({length:3},()=>({commands:[]}))};
  const cuts=[{requiredRows:31},{requiredRows:65}];
  const cache={previous:()=>({cuts})};
  assert.deepEqual(sealedRange(draw,cache,'t',clip),[0]);
  cuts[1].requiredRows=64;
  assert.deepEqual(sealedRange(draw,cache,'t',clip),[0,1]);
  table.rowIds.length=48;
  assert.equal(openingDraft(prefix,trial),undefined);
  assert.equal(openingDraft({...prefix,rows:48,resume:false},trial).rows,48);
});

test('first sheet is published while the continuation is still pending',async()=>{
  const {definition,trial,table}=example();
  table.rowIds.length=64;
  const clip=openingDraft({draft:{definition},total:500,rows:64,resume:true},trial);
  const history=[];
  let finish;
  const second=new Promise(resolve=>{finish=resolve;});
  const result=stageOpening(clip,trial,async(part,skip)=>{
    history.push([part.rows,skip]);
    const nodes=part.definition.sections[0].source.fragment.nodes;
    if(skip){
      assert.equal(part,clip);
      return second;
    }
    assert.equal(nodes.t.rowIds.length,32);
    assert.equal(nodes.r32,undefined);
    return {index:0,pages:['one']};
  },page=>history.push(page));
  await Promise.resolve();
  assert.deepEqual(history,[[32,0],{index:0,pages:['one'],following:true},[64,1]]);
  finish({index:1,pages:['two']});
  assert.deepEqual(await result,{index:1,pages:['two']});
  assert.equal(table.rowIds.length,64);
});

test('unproven small opening retries all 64 rows without skipping the first sheet',async()=>{
  const {definition,trial,table}=example();
  table.rowIds.length=64;
  const clip=openingDraft({draft:{definition},total:5000,rows:64,resume:true},trial);
  const calls=[];
  const result=await stageOpening(clip,trial,(part,skip)=>{
    calls.push([part.rows,skip]);
    if(part===clip)return {index:0,pages:['one']};
  },assert.fail);
  assert.deepEqual(result,{index:0,pages:['one']});
  assert.deepEqual(calls,[[32,0],[64,0]]);
  assert.equal(await stageOpening({...clip,index:1},trial,assert.fail,assert.fail),undefined);
  assert.equal(await stageOpening({...clip,rows:48},trial,assert.fail,assert.fail),undefined);
  assert.equal(await stageOpening(clip,{...trial,focus:{}},assert.fail,assert.fail),undefined);
  assert.equal(visibleDraft(definition,trial,99),undefined);
});
