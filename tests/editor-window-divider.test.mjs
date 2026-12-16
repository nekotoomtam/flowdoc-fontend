import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';
const result=await build({stdin:{contents:"export * from './src/editor-window-divider.ts';export * from './src/editor-structure.ts';export * from './src/editor-fragment-update.ts';",
  resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm'});
const {reorderWindowRow,windowRowOrder,copyableRowContent,transferRootOrder,replaceWindowNode,nodeAt,applyStructureChange,tableDividerLimits,invalidateTextWidths,registerWindowTable,windowGrid,windowTextIndex,warmWindowFonts,
  measureWindowPair,readyWindowLimits,editedWindowCell,resizeWindowPair,windowCellMinimum,windowWidthContext}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));

const at={sectionId:'s',nodeId:'t'},pt=value=>({unit:'pt',value});
function sample(count=65){
  const table={type:'table',id:'t',columns:[180,180,120].map(value=>({width:pt(value)})),rowIds:[]};
  const nodes={t:table};
  for(let i=0;i<count;i++){
    const id='r'+i;
    table.rowIds.push(id);
    nodes[id]={id,type:'table-row',cellIds:['a'+i,'b'+i,'c'+i]};
    for(const cell of nodes[id].cellIds){
      nodes[cell]={id:cell,type:'table-cell',childIds:['p'+cell]};
      nodes['p'+cell]={id:'p'+cell,type:'text-block',props:{textStyleId:'body'},children:[{type:'text',text:'one'}]};
    }
  }
  const fragment={nodes,rootIds:['t']};
  const def={styles:{body:{fontSize:pt(8)}},globalSchema:{fields:{}},sections:[{id:'s',source:{fragment}}]};
  return {def,nodes,table};
}
function edit(def,row,key,text,record=editedWindowCell){
  const id='p'+key+row,s=def.sections[0],f=s.source.fragment;
  const nodes={...f.nodes,[id]:{...f.nodes[id],children:[{type:'text',text}]}};
  const next={...def,sections:[{...s,source:{...s.source,fragment:{...f,nodes}}}]};
  record(def,next,at,row,key+row,id);
  return next;
}
function compare(def,left=0){
  const f=def.sections[0].source.fragment;
  const full=tableDividerLimits(f.nodes.t,f,left,{definition:def,at});
  const scan=measureWindowPair(def,at,left);
  let count=0,part=scan.next();
  while(!part.done){count++;part=scan.next();}
  const expected=full&&{min:full.min,max:full.max};
  assert.deepEqual(part.value,expected);
  assert.deepEqual(readyWindowLimits(def,at,left),expected);
  return count;
}
const move=fraction=>({kind:'table-divider',at,cell:at,left:0,fraction,frameOwner:true});

const reorderBlock=(def,targetId,delta=-1)=>applyStructureChange(def,{kind:'reorder',at,targetId,delta}).definition;
function blocks(){
  const {def,nodes,table}=sample(),f=def.sections[0].source.fragment;
  for(const id of ['title','line'])nodes[id]={id,type:'line'};
  f.rootIds=['title','line','t'];
  return {def,nodes,table,f};
}

test('root drag transfers active measurements but leaves frozen undo order and descendants intact',()=>{
  const {def,nodes,table,f}=blocks();
  Object.freeze(f.rootIds);Object.freeze(f);Object.freeze(nodes);
  registerWindowTable(def,at,table);
  compare(def);
  const measured=windowGrid(def,at).entry;
  const next=reorderBlock(def,'title'),moved=next.sections[0].source.fragment;
  assert.deepEqual(moved.rootIds,['t','title','line']);
  assert.equal(moved.nodes,nodes);
  assert.deepEqual(f.rootIds,['title','line','t']);
  assert.equal(transferRootOrder(def,next,at),true);
  assert.equal(windowGrid(def,at),undefined);
  assert.equal(windowGrid(next,at).entry,measured);
  assert.deepEqual(reorderBlock(next,'line',1),def);
  const resized=resizeWindowPair(next,move(.45));
  assert.ok(resized);
  assert.notEqual(resized.definition.sections[0].source.fragment.nodes.t,table);
  assert.equal(table.columns[0].width.value,180);
  registerWindowTable(def,at,table);
  compare(def);
  assert.deepEqual(reorderBlock(def,'line').sections[0].source.fragment.rootIds,['title','t','line']);
});

test('pending text stays lazy while moving roots and independent on the next edit',()=>{
  const {def,nodes,f}=blocks();
  Object.defineProperty(nodes,'offscreen',{enumerable:true,configurable:true,get(){throw Error('full scan');}});
  const written=text=>({...nodes.pa0,children:[{type:'text',text}]});
  const prior=def.sections[0].source.fragment=replaceWindowNode(f,written('ก่อน'));
  const moved=reorderBlock(def,'title').sections[0].source.fragment;
  const after=replaceWindowNode(moved,written('หลัง'));
  assert.equal(nodeAt(moved,'pa0').children[0].text,'ก่อน');
  delete nodes.offscreen;
  assert.equal(structuredClone(after).nodes.pa0.children[0].text,'หลัง');
  assert.equal(structuredClone(prior).nodes.pa0.children[0].text,'ก่อน');
  assert.equal(moved.nodes,prior.nodes);
  assert.equal(f.nodes.pa0.children[0].text,'one');
});

test('invalid roots keep the same constraints and row reorders isolate their lists',()=>{
  const {def,nodes,table,f}=blocks();
  for(const id of ['t','a1','missing'])assert.throws(()=>reorderBlock(def,id));
  nodes.t.props={anchorId:'fixed'};
  assert.throws(()=>reorderBlock(def,'title'));
  nodes.t.props={verticalAlign:'bottom'};
  assert.throws(()=>reorderBlock(def,'title'));
  assert.deepEqual(f.rootIds,['title','line','t']);
  const rows=applyStructureChange(def,{kind:'reorder',at:{...at,nodeId:'r1'},targetId:'r0',delta:-1}).definition;
  assert.equal(transferRootOrder(def,rows,at),false);
  assert.equal(rows.sections[0].source.fragment.nodes.t.rowIds[0],'r1');
  assert.equal(table.rowIds[0],'r0');
});

test('label reuse matches an independent full scan including mixed styles, bindings and ambiguous numbers',()=>{
  const values=['สินค้า 1','สินค้า 009','สินค้า 00007','สินค้า 98','AB cd 23','สินค้า  23',
    'ราคา ๑๒๓','รหัส001','A12B','1 000','สินค้า -120','สินค้า 1.20','ส่ง\u00a0009','กล่อง/ลัง 19',
    '   ','','ชิ้น 2\nชิ้น 3','ทดสอบคำไทยต่อเนื่อง 4','a\u0301 9','🧰 17','สินค้า 99999999999'];
  const {def,table,nodes}=sample(values.length+4);
  def.styles.large={fontSize:pt(14),fontWeight:'bold'};
  def.globalSchema.fields.code={type:'string',default:'defaultCode'};
  for(let i=0;i<values.length;i++){
    nodes['pa'+i].children[0].text=values[i];
    nodes['pb'+i].children[0].text='ชื่อสินค้า '+i;
  }
  nodes.pb3.children[0].textStyleId='large';
  nodes.pa2.children[0].styleOverride={bold:true,fontSizePt:12};
  nodes.pa21.children=[{type:'field-ref',scope:'global',key:'code'}];
  nodes.pa22.children=[{type:'text',text:'multi'},{type:'line-break'},{type:'text',text:'line'}];
  nodes.pb23.children[0].styleOverride={italic:true,fontSizePt:11};
  // Never let the full scan pre-populate the optimized path's per-node cache.
  const copy=structuredClone(def),f=copy.sections[0].source.fragment;
  const expected=tableDividerLimits(f.nodes.t,f,0,{definition:copy,at});
  const probe=structuredClone(def),pf=probe.sections[0].source.fragment,ctx=windowWidthContext(probe,at);
  for(const row of table.rowIds)for(const id of nodes[row].cellIds){
    assert.deepEqual(windowCellMinimum(pf,pf.nodes[id],ctx),windowCellMinimum(f,f.nodes[id],{definition:copy,at}),id);
  }
  registerWindowTable(def,at,table);
  const bounds=direction(def,0);
  assert.equal(bounds.min,expected.min);
  assert.equal(direction(def,1).max,expected.max);
  const next=edit(def,0,'a','สินค้า 0000000000000000');
  const snapshot=structuredClone(next),fragment=snapshot.sections[0].source.fragment;
  assert.equal(direction(next,0).min,tableDividerLimits(fragment.nodes.t,fragment,0,{definition:snapshot,at}).min);
});

test('repeated labels segment once, each distinct numeric token keeps its actual ink width, and font changes reset reuse',async()=>{
  // Isolate the private canvas so the other tests keep their document-only fallback.
  const lib=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64')+'#canvas');
  const {def,table,nodes}=sample(500);
  for(let i=0;i<500;i++)nodes['pa'+i].children[0].text='สินค้า '+(i%2?'0011':'1111');
  nodes.pa499.children[0].text='สินค้า 8888';
  const seen=[],calls=[],fonts=[];
  let ready,ink=800;
  const canvas={
    set font(v){fonts.push(v);},
    measureText(text){
      calls.push(text);
      return {width:100,actualBoundingBoxLeft:5,actualBoundingBoxRight:text==='8888'?ink:200};
    }
  };
  const original=globalThis.document,segment=Intl.Segmenter.prototype.segment;
  try{
    globalThis.document={createElement:()=>({getContext:()=>canvas}),fonts:{addEventListener:(_,f)=>{ready=f;}}};
    Intl.Segmenter.prototype.segment=function(text){seen.push(text);return segment.call(this,text);};
    lib.registerWindowTable(def,at,table);
    const measure=()=>{
      const gen=lib.measureWindowPair(def,at,0,0);
      let r=gen.next();while(!r.done)r=gen.next();
      return r.value.min;
    };
    const min=measure();
    assert.deepEqual(seen,['สินค้า']);
    assert.deepEqual(calls,['สินค้า','1111','0011','8888']);
    assert.equal(fonts.length,1);
    assert.equal(measure(),min);
    assert.equal(calls.length,4);
    ink=1100;ready();
    assert.ok(measure()>min);
    assert.equal(fonts.length,2);
    assert.equal(calls.length,8);
  }finally{
    Intl.Segmenter.prototype.segment=segment;
    if(original===undefined)delete globalThis.document;else globalThis.document=original;
  }
});

test('table interaction requests only eligible digit faces once per weight without measuring or awaiting the network',async()=>{
  const {def}=sample(),calls=[],original=globalThis.document;
  def.styles.light={fontSize:pt(9),fontWeight:300};
  def.styles.italic={fontSize:pt(9),fontStyle:'italic'};
  const col=(style,length=128)=>({style,runs:{length}});
  try{
    globalThis.document={fonts:{load:async(font,text)=>{calls.push([font,text]);throw Error('offline');}}};
    warmWindowFonts(def,[undefined,col('body',127),col('italic'),col('missing')]);
    assert.deepEqual(calls,[]);
    warmWindowFonts(def,[col('body'),col('light',5000),col('body')]);
    assert.deepEqual(calls,[['400 100px FlowDocLab','0123456789'],['300 100px FlowDocLab','0123456789']]);
    await Promise.resolve();
  }finally{
    if(original===undefined)delete globalThis.document;else globalThis.document=original;
  }
});

function direction(def,shrink,left=0){
  const scan=measureWindowPair(def,at,left,shrink);
  let step=scan.next();
  while(!step.done)step=scan.next();
  return step.value;
}

function outlines({nodes,table}){
  return table.rowIds.map(id=>({children:nodes[id].cellIds.map(key=>({
    node:nodes[key],children:nodes[key].childIds.map(k=>({node:nodes[k],type:nodes[k].type}))
  }))}));
}

test('digit advances are specific to the inspected upright FlowDocLab assets',()=>{
  const css=readFileSync('src/phase1-editor.css','utf8');
  for(const [weight,hash] of [
    [300,'d6b2e60fb81aa933aaf61564e41732a5ab2cdcaafffac5242ea72cbc1f9e2722'],
    [400,'b8150084e25734e6f31696c57ff009f5564efa09d295848b717d9e2328c0311d']
  ]){
    const file='/font-'+weight+'.ttf';
    assert.ok(css.includes("@font-face{font-family:FlowDocLab;src:url('"+file+"') format('truetype');font-weight:"+weight+"}"));
    assert.equal(createHash('sha256').update(readFileSync('public'+file)).digest('hex'),hash);
  }
});

test('large literal tracks reuse only certified digit widths, retaining exact bounds and per-cell maxima',async()=>{
  const lib=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64')+'#digits');
  const before=globalThis.document,css=globalThis.CSS;
  let family='"Sarabun"',fallback=true,advance=55;
  const calls=[],face={family:'FlowDocLab',weight:'400',style:'normal',status:'loaded'};
  const fonts=[face];fonts.status='loaded';fonts.addEventListener=()=>{};
  const assignments=[];
  const canvas={set font(v){this.family=v;assignments.push(v);},get font(){return this.family;},measureText(t){
    calls.push(t);
    const width=t.length*(fallback&&this.font.endsWith('monospace')?60:advance);
    return {width,actualBoundingBoxLeft:0,actualBoundingBoxRight:!fallback&&t==='8888'?1200:width};
  }};
  try{
    globalThis.CSS={escape:s=>s};
    globalThis.document={fonts,createElement:()=>({getContext:()=>canvas}),documentElement:{style:{getPropertyValue:()=>family}}};
    for(const weight of [300,400]){
      face.weight=String(weight);advance=weight===400?55:54.5;
      const fixture=sample(5000),{def,nodes,table}=fixture;
      def.styles.body.font={releaseId:'release',weight};
      for(let i=0;i<5000;i++){
        nodes['pa'+i].children[0].text='สินค้า '+i;
        nodes['pb'+i].children[0].text=String(2*i);
      }
      nodes.pa4999.children[0].text='สินค้า 000009';
      nodes.pb4999.children[0].text='000007';
      calls.length=assignments.length=0;
      lib.registerWindowTable(def,at,table,lib.windowTextIndex(table,outlines(fixture)));
      const scan=lib.measureWindowPair(def,at,0);
      let step=scan.next();while(!step.done)step=scan.next();
      assert.ok(calls.length<35,calls.length);
      assert.ok(assignments.length<=3,assignments.length);
      const copy=structuredClone(def),frag=copy.sections[0].source.fragment;
      const expected=lib.tableDividerLimits(frag.nodes.t,frag,0,{definition:copy,at});
      assert.deepEqual(step.value,{min:expected.min,max:expected.max});
      fallback=false;lib.invalidateTextWidths();
      const rescan=lib.measureWindowPair(def,at,0,1);
      let result=rescan.next();while(!result.done)result=rescan.next();
      assert.equal(result.value.max,1-104/360);
      fallback=true;lib.invalidateTextWidths();
    }
    // A local face can match the bundled width on a single digit yet shape
    // longer sequences differently. Unknown and loading faces also fail closed.
    for(const mode of ['local','other','loading','duplicate','italic','different','short']){
      fallback=false;family=mode==='other'?'"Other"':'"Sarabun"';
      face.status=mode==='loading'?'loading':'loaded';
      if(mode==='duplicate')fonts.push(face);
      const {def}=sample();def.styles.body.font={weight:400,releaseId:'release',style:mode==='italic'?'italic':'normal'};
      if(mode==='different'){family='';advance=52;}
      else advance=55;
      const width=lib.windowLiteralMinimum(def,'body',mode==='short'?64:500);
      width('1111');assert.equal(width('8888'),104,mode);
      if(mode==='duplicate')fonts.pop();
    }
  }finally{
    if(before===undefined)delete globalThis.document;else globalThis.document=before;
    if(css===undefined)delete globalThis.CSS;else globalThis.CSS=css;
  }
});

test('both cold directions use the eligibility index without fetching rows, including a wider offscreen number',async()=>{
  const lib=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64')+'#indexed');
  const original=globalThis.document;
  const calls=[];
  let ink=900;
  const canvas={measureText(text){
    calls.push(text);
    return {width:100,actualBoundingBoxLeft:0,actualBoundingBoxRight:text==='8888'?ink:100};
  }};
  try{
    globalThis.document={createElement:()=>({getContext:()=>canvas}),fonts:{addEventListener:()=>{}}};
    for(const shrink of [0,1]){
      const fixture=sample(5000),{def,table,nodes}=fixture;
      for(let i=0;i<5000;i++){
        nodes['pa'+i].children[0].text='สินค้า '+(i===4517?'8888':'1111');
        nodes['pb'+i].children[0].text=i===4517?'8888':'0001';
      }
      calls.length=0;ink=900;
      const index=lib.windowTextIndex(table,outlines(fixture));
      assert.equal(index.columns[shrink].runs.length,3);
      lib.registerWindowTable(def,at,table,index);
      assert.deepEqual(calls,[]);
      const fragment=def.sections[0].source.fragment;
      fragment.nodes=new Proxy(nodes,{get(target,key){assert.equal(key,'t');return target[key];}});
      function measure(){
        const scan=lib.measureWindowPair(def,at,0,shrink);
        let step=scan.next();
        assert.equal(step.done,false);
        assert.equal(lib.readyWindowLimits(def,at,0,shrink),undefined);
        while(!step.done)step=scan.next();
        return step.value;
      }
      assert.deepEqual(measure(),shrink?{min:.5,max:1-80/360}:{min:80/360,max:.5});
      assert.deepEqual(calls,shrink?['0001','8888']:['สินค้า','1111','8888']);
      ink=1100;lib.invalidateTextWidths();
      assert.deepEqual(measure(),shrink?{min:.5,max:1-96/360}:{min:96/360,max:.5});
      assert.equal(lib.resizeWindowPair(def,move(shrink?.49:.51)),undefined);
    }
  }finally{
    if(original===undefined)delete globalThis.document;else globalThis.document=original;
  }
});

test('one edit before or after measuring uses just that cell and compact groups, even across font changes',async()=>{
  const lib=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64')+'#overlays');
  const before=globalThis.document;
  const fonts=[{family:'FlowDocLab',weight:'400',style:'normal',status:'loaded'}];
  fonts.status='loaded';fonts.addEventListener=()=>{};
  let uniform=true;
  const canvas={measureText(t){
    const width=!uniform&&t==='8'?90:t.length*55;
    return {width,actualBoundingBoxLeft:0,actualBoundingBoxRight:width};
  }};
  try{
    globalThis.document={fonts,createElement:()=>({getContext:()=>canvas})};
    for(const [col,key] of [[0,'a'],[1,'b']]){
      const fixture=sample(513),{def,table,nodes}=fixture;
      for(let i=0;i<513;i++)nodes['p'+key+i].children[0].text=String(i);
      for(const i of [511,512])nodes['p'+key+i].children[0].text='00000'+(i-510);
      const index=lib.windowTextIndex(table,outlines(fixture));
      const column=index.columns[col],runs=column.runs;
      assert.ok(column.groups.length<=5);
      lib.registerWindowTable(def,at,table,index);
      let doc=def;
      function replace(i,text){doc=edit(doc,i,key,text,lib.editedWindowCell);}
      function check(rows){
        const f=doc.sections[0].source.fragment,nodes=f.nodes,seen=new Set();
        const clean=structuredClone(doc),fragment=clean.sections[0].source.fragment;
        f.nodes=new Proxy(nodes,{get(target,k){if(/^[ab]\d+$/.test(k))seen.add(k);return target[k];}});
        const scan=lib.measureWindowPair(doc,at,0,col);
        let step=scan.next();while(!step.done)step=scan.next();
        f.nodes=nodes;
        const full=lib.tableDividerLimits(fragment.nodes.t,fragment,0,{definition:clean,at});
        assert.equal(col?step.value.max:step.value.min,col?full.max:full.min);
        assert.deepEqual(seen,new Set(rows.map(i=>key+i)));
      }
      // Touching the original run array on the compact path would be O(rows).
      column.runs=new Proxy(runs,{get(target,k){assert.equal(k,'length');return target.length;}});
      replace(511,'1');check([511]);check([]);
      replace(511,'22');check([511]);
      replace(512,'1');check([512]);
      replace(250,'WWWWWWWWWW');check([250]);
      replace(250,'');check([250]);
      lib.invalidateTextWidths();check([511,512,250]);
      column.runs=runs;uniform=false;lib.invalidateTextWidths();check([511,512,250]);
      uniform=true;lib.invalidateTextWidths();
    }
  }finally{
    if(before===undefined)delete globalThis.document;else globalThis.document=before;
  }
});

test('dense fallback keeps repeated runs, applies early edits once and rejects interrupted scans',()=>{
  const fixture=sample(513),{def,table,nodes}=fixture;
  for(let i=0;i<512;i++)nodes['pa'+i].children[0].text=i<240?'same':('item-'+i);
  const index=windowTextIndex(table,outlines(fixture));
  assert.equal(index.columns[0].groups,undefined);
  registerWindowTable(def,at,table,index);
  const pending=measureWindowPair(def,at,0,0);
  assert.equal(pending.next().done,false);
  const next=edit(def,131,'a','W'.repeat(18));
  assert.equal(pending.next().value,undefined);
  assert.equal(readyWindowLimits(next,at,0,0),undefined);
  assert.equal(windowGrid(next,at).entry.columns[0].edits.size,1);
  compare(next);
  const again=edit(next,131,'a','x');
  assert.equal(compare(again),0);
  invalidateTextWidths();compare(again);
});

test('indexed widths agree with a full scan after early edits, tied maxima, shrinking and font changes',()=>{
  const fixture=sample(513),{def,table,nodes}=fixture;
  for(let i=0;i<513;i++)nodes['pa'+i].children[0].text='สินค้า '+i;
  nodes.pb510.children[0].text=nodes.pb511.children[0].text='W'.repeat(15);
  registerWindowTable(def,at,table,windowTextIndex(table,outlines(fixture)));
  const early=edit(def,512,'a','W'.repeat(16));
  compare(early);
  const first=edit(early,510,'b','n');
  assert.equal(compare(first),0);
  const second=edit(first,511,'b','n');
  assert.equal(compare(second),0);
  const moved=resizeWindowPair(second,move(.55));
  assert.deepEqual(moved,applyStructureChange(second,move(.55)));
  invalidateTextWidths();compare(moved.definition);
});

test('mixed styles, bindings, outlines and padding retain exact bounds and non-text rows stay unwindowed',()=>{
  const fixture=sample(),{def,table,nodes}=fixture;
  def.styles.large={fontSize:pt(18)};
  nodes.pa63.children[0].textStyleId='large';
  nodes.pa64.children=[{type:'field-ref',key:'ref',scope:'global'}];
  nodes.pc5.children[0].styleOverride={bold:true};
  const index=windowTextIndex(table,outlines(fixture));
  assert.equal(index.columns[0],undefined);
  assert.equal(index.columns[1].runs.length,1);
  assert.equal(index.columns[2],undefined);
  registerWindowTable(def,at,table,index);
  compare(def);compare(def,1);
  nodes.pb52.props.outline=true;
  assert.equal(windowTextIndex(table,outlines(fixture)).columns,undefined);
  delete nodes.pb52.props.outline;
  nodes.c62.props={padding:{left:pt(130)}};
  registerWindowTable(def,at,table,windowTextIndex(table,outlines(fixture)));
  assert.equal(direction(def,0),undefined);
  nodes.pc64.type='image';
  assert.equal(windowTextIndex(table,outlines(fixture)),undefined);
});

test('cold drags read text only on the shrinking side and cannot commit in reverse',()=>{
  for(const shrink of [0,1]){
    const {def,table,nodes}=sample(513);
    nodes.pa512.children[0].text='W'.repeat(13);
    nodes.pb512.children[0].text='12345678901';
    nodes.b512.props={padding:{left:pt(8),right:pt(12)}};
    const full=tableDividerLimits(table,def.sections[0].source.fragment,0,{definition:def,at});
    const reads=[0,0];
    for(let i=0;i<513;i++)for(const [col,key] of ['a','b'].entries()){
      const p=nodes['p'+key+i],parts=p.children;
      Object.defineProperty(p,'children',{get(){reads[col]++;return parts;}});
    }
    registerWindowTable(def,at,table);
    const bounds=direction(def,shrink);
    assert.deepEqual(bounds,shrink===0?{min:full.min,max:.5}:{min:.5,max:full.max});
    assert.equal(reads[1-shrink],0);
    assert.ok(reads[shrink]>=513);
    assert.equal(readyWindowLimits(def,at,0),undefined);
    assert.equal(resizeWindowPair(def,move(shrink===0?.51:.49)),undefined);
    assert.equal(resizeWindowPair(def,move(shrink===0?full.min-.001:full.max+.001)),undefined);
    const before=reads[shrink];
    assert.deepEqual(direction(def,1-shrink),{min:full.min,max:full.max});
    assert.equal(reads[shrink],before);
    assert.ok(reads[1-shrink]>=513);
  }
});

test('a growing side keeps its outline floor, dirty text waits for reversal, and font changes invalidate bounds',()=>{
  const {def,table,nodes}=sample();
  nodes.a64.props={padding:{left:pt(174),right:pt(5.999)}};
  registerWindowTable(def,at,table);
  assert.equal(direction(def,1),undefined);
  assert.equal(resizeWindowPair(def,move(.55)),undefined);
  nodes.a64.props.padding.left=pt(173);
  nodes.pa64.props.outline=true;
  registerWindowTable(def,at,table);
  assert.equal(direction(def,1),undefined);
  delete nodes.a64.props;delete nodes.pa64.props.outline;
  registerWindowTable(def,at,table);
  compare(def);
  const next=edit(def,64,'a','W'.repeat(30));
  assert.equal(readyWindowLimits(next,at,0,0),undefined);
  assert.ok(readyWindowLimits(next,at,0,1).max>.55);
  const moved=resizeWindowPair(next,move(.55)).definition;
  assert.equal(resizeWindowPair(moved,move(.52)),undefined);
  assert.equal(direction(moved,0).min,.55);
  invalidateTextWidths();
  assert.equal(readyWindowLimits(moved,at,0,1),undefined);
  assert.equal(resizeWindowPair(moved,move(.56)),undefined);
});

test('an offscreen locked side allows reversal unless both sides are locked',()=>{
  const {def,table,nodes}=sample();
  nodes.pb64.children[0].text='W'.repeat(35);
  registerWindowTable(def,at,table);
  const right=direction(def,1);
  assert.equal(right.max,.5);
  assert.ok(right.min<.5);
  const locked=edit(def,0,'a','W'.repeat(40));
  assert.equal(direction(locked,0),undefined);
  assert.equal(resizeWindowPair(locked,move(.51)),undefined);
});

test('legacy blank outlines recheck their structural floor even on a growing track',()=>{
  const {def,table,nodes}=sample();
  nodes.pa64.props.outline=true;
  nodes.pa64.children[0].text='\u00a0';
  nodes.a64.props={padding:{left:pt(173),right:pt(5)}};
  registerWindowTable(def,at,table);
  assert.ok(direction(def,1).max>.51);
  const filled=edit(def,64,'a','content');
  assert.equal(resizeWindowPair(filled,move(.51)),undefined);
  assert.equal(direction(filled,1),undefined);
  const empty=edit(filled,64,'a','\u00a0');
  assert.ok(direction(empty,1).max>.51);
  assert.deepEqual(resizeWindowPair(empty,move(.51)),applyStructureChange(empty,move(.51)));
});

test('maxima survive ties, shrink, neighbouring tracks, repeated edits and font changes',()=>{
  const {def,nodes,table}=sample();
  nodes.pa64.children[0].text=nodes.pa12.children[0].text='W'.repeat(13);
  nodes.pb32.props.outline=true;
  nodes.b32.props={padding:{left:pt(16),right:pt(2)}};
  registerWindowTable(def,at,table);
  assert.ok(compare(def)>1);assert.ok(compare(def,1)>1);
  const min=readyWindowLimits(def,at,0).min;
  const first=edit(def,64,'a','short');
  assert.equal(readyWindowLimits(first,at,0),undefined);
  assert.equal(compare(first),0);
  assert.equal(readyWindowLimits(first,at,0).min,min);
  const second=edit(first,12,'a','A');
  assert.equal(compare(second),0);
  assert.ok(readyWindowLimits(second,at,0).min<min);
  const third=edit(edit(second,32,'b','short'),32,'b','unbreakable');
  assert.equal(readyWindowLimits(third,at,1),undefined);
  assert.equal(compare(third),0);assert.equal(compare(third,1),0);
  invalidateTextWidths();
  assert.equal(readyWindowLimits(third,at,0),undefined);
  assert.ok(compare(third)>1);
});
test('a single edit reads only its cell and a repeat resize keeps all old snapshots intact',()=>{
  const {def,table}=sample(5000);
  registerWindowTable(def,at,table);
  assert.ok(compare(def)>500);
  const next=edit(def,2499,'a','replacement');
  const f=next.sections[0].source.fragment,seen=[];
  f.nodes=new Proxy(f.nodes,{get(target,k){if(/^[abc]\d+$/.test(k))seen.push(k);return target[k];}});
  const changed=measureWindowPair(next,at,0).next();
  assert.ok(changed.done&&changed.value);
  assert.deepEqual(seen,['a2499']);
  f.nodes={...f.nodes};
  const before=structuredClone(next),cmd=move(.56);
  const resized=resizeWindowPair(next,cmd);
  assert.deepEqual(resized,applyStructureChange(next,cmd));
  assert.deepEqual(next,before);
  assert.equal(windowGrid(next,at),undefined);
  assert.equal(resized.definition.sections[0].source.fragment.nodes.r16,f.nodes.r16);
  assert.equal(compare(resized.definition),0);
  assert.ok(resizeWindowPair(resized.definition,move(.5)));
});
test('oversized words keep their natural width after growing a narrow column',()=>{
  const {def,table,nodes}=sample();
  nodes.pa64.children[0].text='W'.repeat(30);
  registerWindowTable(def,at,table);
  compare(def);
  assert.equal(resizeWindowPair(def,move(.49)),undefined);
  const {definition}=resizeWindowPair(def,move(.6));
  assert.equal(compare(definition),0);
  assert.equal(readyWindowLimits(definition,at,0).min,.6);
  const locked=edit(definition,0,'b','W'.repeat(65));
  compare(locked);
  assert.equal(resizeWindowPair(locked,move(.5)),undefined);
});
test('partial scans, bad owner hints, invalid padding or an unregistered document cannot authorize a resize',()=>{
  const {def,table,nodes}=sample();
  assert.equal(resizeWindowPair(def,move(.55)),undefined);
  registerWindowTable(def,at,table);
  const pending=measureWindowPair(def,at,0);
  assert.ok(!pending.next().done);
  assert.equal(resizeWindowPair(def,move(.55)),undefined);
  invalidateTextWidths();
  assert.equal(pending.next().value,undefined);
  compare(def);
  const changed=structuredClone(def);
  editedWindowCell(def,changed,at,1,'a2','pa2');
  assert.equal(windowGrid(changed,at),undefined);
  nodes.c64.props={padding:{right:pt(150)}};
  registerWindowTable(def,at,table);
  const scan=measureWindowPair(def,at,0);
  let r=scan.next();while(!r.done)r=scan.next();
  assert.equal(r.value,undefined);
});

test('windowed row moves share immutable cells, preserve pending edits and match the full reorder',()=>{
  const fixture=sample(),{def,nodes,table}=fixture;
  const f=def.sections[0].source.fragment;
  const row={sectionId:'s',nodeId:'r15'};
  const change={kind:'reorder',at:row,targetId:'r24',delta:1};
  const literal={...nodes.pa15,children:[{type:'text',text:'แก้ก่อนย้าย'}]};
  const source=def.sections[0].source.fragment=replaceWindowNode(f,literal);
  Object.freeze(table.rowIds);
  Object.defineProperty(nodes,'sentinel',{enumerable:true,configurable:true,get(){throw Error('read unrelated node');}});
  assert.equal(reorderWindowRow(def,at,row,15,'r24',1),undefined);
  registerWindowTable(def,at,table);
  const result=reorderWindowRow(def,at,row,15,'r24',1);
  const next=result.definition.sections[0].source.fragment;
  assert.equal(nodeAt(next,'pa15'),literal);
  assert.equal(nodeAt(next,'r15'),nodes.r15);
  assert.ok(copyableRowContent(next,nodes.r15));
  assert.equal(nodeAt(source,'t').rowIds[15],'r15');
  assert.equal(nodeAt(next,'t').rowIds[24],'r15');
  assert.ok(windowGrid(def,at));
  result.transfer();
  assert.equal(windowGrid(def,at),undefined);
  assert.equal(windowRowOrder(result.definition,at,'r15',15),undefined);
  assert.equal(windowRowOrder(result.definition,at,'r15',24).index,24);
  delete nodes.sentinel;
  assert.deepEqual(structuredClone(result.definition),applyStructureChange(def,change).definition);
  assert.equal(nodeAt(source,'t'),table);
});

test('windowed row eligibility checks identities, bounds, headers, anchors and template restrictions',()=>{
  const {def,table,nodes}=sample();
  const row={sectionId:'s',nodeId:'r1'};
  registerWindowTable(def,at,table);
  for(const args of [[row,0,'r3',1],[row,1,'r3',-1],[row,1,'r1',1],[row,1,'missing',1],
    [{...row,sectionId:'other'},1,'r3',1],[{...row,band:'header'},1,'r3',1]]){
    assert.equal(reorderWindowRow(def,at,...args),undefined);
  }
  assert.ok(windowRowOrder(def,at,'r0',0).up);
  assert.ok(windowRowOrder(def,at,'r64',64).down);
  table.props={headerRowCount:1};
  assert.equal(reorderWindowRow(def,at,row,1,'r2',1),undefined);
  delete table.props;
  nodes.r1.props={anchorId:'a'};
  assert.equal(reorderWindowRow(def,at,row,1,'r2',1),undefined);
  delete nodes.r1.props;
  def.sections[0].source.cellRepeats=[{childTemplateIds:['r1']}];
  assert.equal(reorderWindowRow(def,at,row,1,'r2',1),undefined);
});

test('width slots follow row identity across moves, resizes, edits and font changes',()=>{
  for(const indexed of [true,false]){
    const fixture=sample(513),{def,table,nodes}=fixture;
    nodes.pa5.children[0].text='wide'.repeat(4);
    registerWindowTable(def,at,table,indexed?windowTextIndex(table,outlines(fixture)):undefined);
    let current=edit(def,17,'a','W'.repeat(17));
    const reorder=(from,to)=>{
      const ids=windowGrid(current,at).table.rowIds;
      const result=reorderWindowRow(current,at,{sectionId:'s',nodeId:ids[from]},from,ids[to],to>from?1:-1);
      result.transfer();current=result.definition;
    };
    const rewrite=(i,text)=>{
      const s=current.sections[0],f=s.source.fragment;
      const row=nodeAt(f,nodeAt(f,'t').rowIds[i]);
      const cell=row.cellIds[0],p=nodeAt(f,cell).childIds[0];
      const next=replaceWindowNode(f,{...nodeAt(f,p),children:[{type:'text',text}]});
      const changed={...current,sections:[{...s,source:{...s.source,fragment:next}}]};
      editedWindowCell(current,changed,at,i,cell,p);
      current=changed;
    };
    reorder(17,510);compare(current);
    current=resizeWindowPair(current,move(.55)).definition;
    rewrite(510,'x');compare(current);
    reorder(5,9);reorder(510,3);rewrite(10,'y');compare(current);
    rewrite(3,'Z'.repeat(21));reorder(3,510);reorder(510,3);
    compare(current);invalidateTextWidths();compare(current);
    rewrite(3,'z');compare(current);
    assert.equal(table.rowIds[17],'r17');
  }
});
