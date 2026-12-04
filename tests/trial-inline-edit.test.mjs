import test from 'node:test';
import assert from 'node:assert/strict';
import {trialBindings} from '../scripts/trial-preview-bindings.mjs';
import {projectTrialPage} from '../scripts/trial-preview-projection.mjs';

function fixture(values, lines, children, repeatedBand=false, frame=false) {
  const fragment = {nodes:{row:{id:'row',type:'text-block',props:{},children}}};
  const definition = {sections:[{id:'form',source:{fragment}}]};
  const sourceMap = {bound:{sourceId:'row',sectionId:'s'}};
  const bound = children.flatMap(child => {
    const value = child.type==='text'?child.text:values[child.key]||'‹'+child.key+'›';
    return String(value).split('\n').flatMap((text,index) => {
      const leaf={id:child.id+'-'+index,text,type:'text'};
      sourceMap[leaf.id]={sourceId:child.id,sectionId:'s'};
      const separator={id:child.id+'-break-'+index,type:'line-break'};
      sourceMap[separator.id]=sourceMap[leaf.id];
      return index?[separator,leaf]:[leaf];
    });
  });
  const resolved = {sections:[{sectionId:'s',definitionId:'form'}],sourceMap,
    nodes:{bound:{id:'bound',type:'text-block',children:bound}}};
  if(repeatedBand){
    definition.sections[0].header={fragment};
    resolved.sections[0].header={sourceMap,nodes:resolved.nodes};
    if(frame==='outline')resolved.nodes.bound.props={outline:true};
    else if(frame){
      fragment.nodes.frame={id:'frame',type:'frame',props:{},childIds:['row']};
      resolved.nodes.box={id:'box',type:'frame',props:{},childIds:['bound']};
      sourceMap.box={sourceId:'frame',sectionId:'s'};
    }
    resolved.sourceMap={};resolved.nodes={};
  }
  const sample = {sections:[{data:values}]};
  const draw = {pages:lines.map((text,index)=>({commands:[{
    nodeId:'bound',text,fontId:'font',fontSizePt:10,baselineOffsetPt:8,
    bounds:{xPt:10,yPt:20+index*12,widthPt:text.length*4,heightPt:12},
    glyphs:Array.from({length:text.length},(_,i)=>({glyphId:1,advancePt:4,offsetXPt:0,offsetYPt:0,clusterStartOffset:i,clusterEndOffset:i+1})),
  }]}))};
  if(frame)for(const page of draw.pages)page.borders=[
    [5,15,130,15],[130,15,130,85],[5,85,130,85],[5,15,5,85],
  ].map(([x1Pt,y1Pt,x2Pt,y2Pt])=>({nodeId:frame==='outline'?'bound':'box',x1Pt,y1Pt,x2Pt,y2Pt}));
  const bindings=trialBindings(definition,resolved,sample,draw);
  return draw.pages.map((_,index)=>projectTrialPage({draw,bindings,fonts:['font'],paths:{font:[1000,{1:'M0 0L1 1'}]}},index));
}

const text=(id,value)=>({id,type:'text',text:value});
const field=key=>({id:'ref-'+key,type:'field-ref',scope:'section',key});
const path=key=>JSON.stringify(['sections',0,'data',key]);

test('mixed text projects separately editable fields without shifting literal ink',()=>{
  const [page]=fixture({wharf:'',shed:'123'},['WHARF ‹wharf› / SHED 123'],[
    text('label-a','WHARF '),field('wharf'),text('label-b',' / SHED '),field('shed'),
  ]);
  assert.deepEqual(page.lines.map(line=>line.text),['WHARF ','‹wharf›',' / SHED ','123']);
  assert.equal(page.lines[0].edit,undefined);
  assert.equal(page.lines[1].edit.key,path('wharf'));
  assert.equal(page.lines[1].edit.blank,true);
  assert.equal(page.lines[1].xPt,34);
  assert.equal(page.lines[1].glyphUses[0][1],34);
  assert.equal(page.lines[3].edit.key,path('shed'));
  assert.deepEqual(page.lines[3].edit.clusters,[[0,0,1],[4,1,2],[8,2,3]]);
});

test('a frame with one editable field offers a separate hit zone on each rendered page',()=>{
  const pages=fixture({reference:''},['NO. ‹reference›','NO. ‹reference›'],[text('label','NO. '),field('reference')],true,true);
  for(const page of pages){
    assert.equal(page.lines[0].edit,undefined);
    assert.deepEqual(page.frameHits,[{key:path('reference'),occurrence:page.lines[1].edit.occurrence,xPt:5,yPt:15,widthPt:125,heightPt:70}]);
  }
});

test('an outlined header paragraph exposes its own measured rectangle for a single field',()=>{
  const [page]=fixture({reference:''},['TO: ‹reference›'],[text('label','TO: '),field('reference')],true,'outline');
  assert.deepEqual(page.frameHits,[{key:path('reference'),occurrence:'bound',outline:true,xPt:5,yPt:15,widthPt:125,heightPt:70}]);
  const [many]=fixture({a:'AA',b:'BB'},['AA BB'],[field('a'),text('space',' '),field('b')],true,'outline');
  assert.equal(many.frameHits,undefined);
});

test('frames with multiple source fields or no editable value have no supplemental hit',()=>{
  const [many]=fixture({a:'AA',b:'BB'},['AA BB'],[field('a'),text('space',' '),field('b')],true,true);
  assert.equal(many.frameHits,undefined);
  const [literal]=fixture({},['NO.'],[text('label','NO.')],true,true);
  assert.equal(literal.frameHits,undefined);
  const [unsupported]=fixture({reference:123},['NO. 123'],[text('label','NO. '),field('reference')],true,true);
  assert.equal(unsupported.frameHits,undefined);
});

test('wrapped parts of an inline field keep the same occurrence and field offsets',()=>{
  const pages=fixture({reference:'AB\nCD'},['NO. A','B','CD'],[text('label','NO. '),field('reference')]);
  const runs=pages.flatMap(page=>page.lines).filter(line=>line.edit);
  assert.deepEqual(runs.map(line=>[line.text,line.edit.start,line.edit.end]),[['A',0,1],['B',1,2],['CD',3,5]]);
  assert.equal(new Set(runs.map(line=>line.edit.occurrence)).size,1);
});

test('a repeated header binds the same field independently on every page',()=>{
  const pages=fixture({reference:'AB'},['NO. AB','NO. AB'],[text('label','NO. '),field('reference')],true);
  assert.deepEqual(pages.map(page=>page.lines.map(line=>[line.text,line.edit?.start])),[
    [['NO. ',undefined],['AB',0]],[['NO. ',undefined],['AB',0]],
  ]);
  assert.equal(pages[0].lines[1].edit.occurrence,pages[1].lines[1].edit.occurrence);
});
