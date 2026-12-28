import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';

const built=await build({entryPoints:['src/editor-structure.ts'],bundle:true,format:'esm',platform:'node',write:false});
const {applyStructureChange,cellTextChildIds,newTableWidth,paperTableMetrics}=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'));
const empty=()=>({type:'object',fields:{}});
const section={sectionId:'s'};
function blank(){
  return {book:{defaultPageLayoutId:'p'},styles:{body:{font:{kind:'library',weight:400},fontSize:{value:9,unit:'pt'},lineHeightPt:12}},globalSchema:empty(),sections:[{id:'s',inputSchema:empty(),source:{kind:'blank'}}]};
}
test('inserts a two-column layout at the section anchor using its page width',()=>{
  const definition=blank();
  definition.pageLayouts={p:{page:{size:'Letter',orientation:'landscape',
    margin:{left:{value:48,unit:'pt'},right:{value:24,unit:'pt'}}}}};
  const heading=applyStructureChange(definition,{kind:'node',at:section,type:'text-block'});
  const originalTable=applyStructureChange(heading.definition,{kind:'node',at:section,type:'table'});
  const preset=applyStructureChange(originalTable.definition,{
    kind:'node',at:section,type:'table',tablePreset:'two-columns',
    position:{anchor:heading.selection.nodeId,side:'after'},
  });
  const graph=preset.definition.sections[0].source.fragment;
  assert.deepEqual(graph.rootIds,[heading.selection.nodeId,preset.selection.nodeId,originalTable.selection.nodeId]);
  const widths=id=>graph.nodes[id].columns.map(column=>column.width.value);
  assert.deepEqual(widths(preset.selection.nodeId),[360,360]);
  assert.deepEqual(widths(originalTable.selection.nodeId),[90,90]);
  assert.equal(graph.nodes[preset.selection.nodeId].props.borderStyle,'none');
});

test('placing Text in a static cell keeps the anchor within that cell',()=>{
  const table=applyStructureChange(blank(),{kind:'node',at:section,type:'table'});
  const source=table.definition.sections[0].source;
  const graph=source.fragment;
  const row=graph.nodes[graph.nodes[table.selection.nodeId].rowIds[0]];
  const [left,right]=row.cellIds.map(id=>graph.nodes[id]);
  const at={...section,nodeId:right.id};
  assert.deepEqual(cellTextChildIds(table.definition,at),right.childIds);
  const placed=applyStructureChange(table.definition,{kind:'node',at,type:'text-block',
    position:{anchor:right.childIds[0],side:'before'}});
  const updated=placed.definition.sections[0].source.fragment;
  assert.deepEqual(updated.nodes[right.id].childIds,[placed.selection.nodeId,...right.childIds]);
  assert.deepEqual(updated.nodes[left.id].childIds,left.childIds);
  assert.equal(cellTextChildIds(table.definition,{...at,band:'header'}),undefined);
  graph.nodes[table.selection.nodeId].props.headerRowCount=1;
  assert.equal(cellTextChildIds(table.definition,at),undefined);
  graph.nodes[table.selection.nodeId].props.headerRowCount=0;
  right.props.colSpan=2;
  assert.equal(cellTextChildIds(table.definition,at),undefined);
  right.props.colSpan=1;
  source.repeats=[{rowTemplateId:row.id}];
  assert.equal(cellTextChildIds(table.definition,at),undefined);
  source.repeats=[];
  source.cellRepeats=[{cellId:right.id}];
  assert.equal(cellTextChildIds(table.definition,at),undefined);
});

test('merged header cell keeps content and column placement when split again',()=>{
  let d=blank();
  d.sections[0].header={inputSchema:empty(),fragment:{rootIds:[],nodes:{}}};
  const first=applyStructureChange(d,{kind:'node',at:{...section,band:'header'},type:'table'});
  const table=first.selection;
  const next=applyStructureChange(first.definition,{kind:'node',at:table,type:'table-row'});
  const graph=x=>x.sections[0].header.fragment;
  const f=graph(next.definition),ids=f.nodes[table.nodeId].rowIds;
  const cells=ids.map(id=>f.nodes[id].cellIds[1]);
  const selected={...table,nodeId:cells[0]};
  const joined=applyStructureChange(next.definition,{kind:'merge-down',at:selected}).definition;
  assert.equal(graph(joined).nodes[cells[0]].props.rowSpan,2);
  assert.equal(graph(joined).nodes[ids[1]].cellIds.length,1);
  assert.equal(f.nodes[ids[1]].cellIds.length,2);
  const lowerContent=f.nodes[cells[1]].childIds[0];
  const divided=applyStructureChange(joined,{kind:'split-cell-at-content',at:{...table,nodeId:lowerContent}}).definition;
  const g=graph(divided),lowerCell=g.nodes[g.nodes[ids[1]].cellIds[1]];
  assert.deepEqual(lowerCell.childIds,[lowerContent]);
  assert.equal(lowerCell.props.columnIndex,1);
  assert.equal(g.nodes[cells[0]].props.rowSpan,undefined);
});
test('moving a static area to a page band gives its local image a distinct input and leaves the original definition intact',()=>{
  const area=applyStructureChange(blank(),{kind:'area',at:section,key:'panel',format:'panel'});
  const formatId=Object.keys(area.definition.areaFormats)[0];
  const first=applyStructureChange(area.definition,{kind:'node',at:{...section,formatId},type:'image',source:{scope:'local',key:'logo'},imageFrame:{width:72,height:66,declare:true}});
  const moved=applyStructureChange(first.definition,{kind:'to-band',at:area.selection,band:'header',prefix:'page'}).definition;
  const head=moved.sections[0].header;
  assert.equal(head.inputSchema.fields.pageLogo.type,'image');
  assert.deepEqual(head.fragment.nodes[first.selection.nodeId].props.source,{scope:'header',key:'pageLogo'});
  assert.equal(first.definition.areaFormats[formatId].inputSchema.fields.logo.type,'image');
  assert.equal(first.definition.sections[0].header,undefined);
});

for(const weights of [[1],[1,1],[60,40],[40,60],[1,1,1]]){
  test('native body columns round-trip '+weights.join('/'),()=>{
    const table=applyStructureChange(blank(),{kind:'node',at:section,type:'table'});
    const input=table.definition,prior=structuredClone(input);
    const layout=applyStructureChange(input,{kind:'node',at:section,type:'columns',layoutWeights:weights,
      position:{anchor:table.selection.nodeId,side:'before'}});
    const at=layout.selection,graph=layout.definition.sections[0].source.fragment,group=graph.nodes[at.nodeId];
    assert.deepEqual(input,prior);
    assert.equal(at.part,'column:0');
    assert.equal(group.type,'columns');
    assert.deepEqual(group.columns.map(c=>c.weight),weights);
    assert.deepEqual(group.columns.map(c=>c.childIds),weights.map(()=>[]));
    assert.deepEqual(graph.rootIds,[group.id,table.selection.nodeId]);
    const reload=JSON.parse(JSON.stringify(layout.definition));
    assert.deepEqual(reload.sections[0].source.fragment.nodes,graph.nodes);
    assert.deepEqual(graph.nodes[table.selection.nodeId],prior.sections[0].source.fragment.nodes[table.selection.nodeId]);
  });
}
test('places and reorders body content without leaking into the adjacent column',()=>{
  const layout=applyStructureChange(blank(),{kind:'node',at:section,type:'columns',layoutWeights:[60,40]});
  const a=layout.selection,b={...a,part:'column:1'};
  const text=applyStructureChange(layout.definition,{kind:'node',at:a,type:'text-block'});
  assert.equal(text.selection.part,undefined);
  const rule=applyStructureChange(text.definition,{kind:'node',at:a,type:'line',position:{anchor:text.selection.nodeId,side:'before'}});
  const picture=applyStructureChange(rule.definition,{kind:'node',at:b,type:'image',source:{scope:'section',key:'logo'},imageFrame:{width:48,height:24,declare:true}});
  const moved=applyStructureChange(picture.definition,{kind:'move',at:text.selection,to:b});
  const resized=applyStructureChange(moved.definition,{kind:'column-boundary',at:b,left:0,fraction:.45,frameOwner:true});
  const graph=resized.definition.sections[0].source.fragment;
  const lanes=graph.nodes[a.nodeId].columns;
  assert.deepEqual(lanes.map(c=>c.childIds),[[rule.selection.nodeId],[picture.selection.nodeId,text.selection.nodeId]]);
  assert.equal(lanes[0].weight,45);
  assert.equal(graph.nodes[picture.selection.nodeId].props.source.key,'logo');
  assert.deepEqual(graph.rootIds,[a.nodeId]);
  assert.throws(()=>applyStructureChange(resized.definition,{kind:'node',at:a,type:'table'}));
  assert.throws(()=>applyStructureChange(resized.definition,{kind:'node',at:b,type:'columns',layoutWeights:[1]}));
  assert.throws(()=>applyStructureChange(resized.definition,{kind:'node',at:a,type:'line',position:{anchor:text.selection.nodeId,side:'after'}}));
});
test('rejects native body columns in cover sections and invalid presets',()=>{
  const cover=blank();cover.sections[0].role='cover';
  assert.throws(()=>applyStructureChange(cover,{kind:'node',at:section,type:'columns',layoutWeights:[1]}));
  for(const weights of [[],[0,1],[Infinity,1],[-1,2],[1,1,1,1]]){
    assert.throws(()=>applyStructureChange(blank(),{kind:'node',at:section,type:'columns',layoutWeights:weights}));
  }
});

test('a grid inserted in the 40% lane follows its width and retains manual proportions',()=>{
  const split=applyStructureChange(blank(),{kind:'node',at:section,type:'columns',layoutWeights:[60,40]});
  const at={...split.selection,part:'column:1'},available=newTableWidth(split.definition,at);
  const close=(a,b)=>assert.ok(Math.abs(a-b)<.0001,a+' vs '+b);
  close(available,(newTableWidth(split.definition,section)-12)*.4);
  const grid=applyStructureChange(split.definition,{kind:'node',at,type:'table',tableSize:{rows:3,columns:2}});
  const tab=grid.selection,metrics=d=>paperTableMetrics(d,tab);
  const f=grid.definition.sections[0].source.fragment;
  assert.deepEqual(f.rootIds,[at.nodeId]);
  assert.deepEqual(f.nodes[at.nodeId].columns.map(c=>c.childIds),[[],[tab.nodeId]]);
  close(metrics(grid.definition).total,available);
  const before=structuredClone(grid.definition);
  const resize=(d,fraction)=>applyStructureChange(d,{kind:'column-boundary',at,left:0,fraction,frameOwner:true}).definition;
  const wider=resize(grid.definition,.5);
  close(metrics(wider).total,available*1.25);
  assert.deepEqual(grid.definition,before);
  const reduced=applyStructureChange(wider,{kind:'paper-table',action:'resize',at:tab,percent:80,edge:'right'}).definition;
  const narrow=resize(reduced,.65);
  close(metrics(narrow).total,available*.35/.4*.8);
  close(metrics(narrow).widths[0],metrics(narrow).widths[1]);
  assert.throws(()=>resize(narrow,.99));
  const cell=f.nodes[f.nodes[tab.nodeId].rowIds[0]].cellIds[0];
  assert.throws(()=>applyStructureChange(grid.definition,{kind:'node',at:{...section,nodeId:cell},type:'table',tableSize:{rows:2,columns:2}}));
});

test('group detail merges across 3–5 in one change, retaining fields, then splits and rejoins',()=>{
  const d=blank();
  d.sections[0].inputSchema.fields.cargo={type:'array',items:{fields:{details:{type:'array',items:empty()}}}};
  const table=applyStructureChange(d,{kind:'node',type:'table',at:section,tableSize:{columns:5,rows:2}});
  const grouped=applyStructureChange(table.definition,{kind:'group',at:table.selection,scope:'section',key:'cargo',member:'details'});
  const source=grouped.definition.sections[0].source;
  const nodes=source.fragment.nodes,row=nodes[grouped.selection.nodeId],cells=row.cellIds;
  const at={...section,nodeId:cells[2]};
  const content=i=>nodes[nodes[cells[i]].childIds[0]];
  content(2).children=[{type:'field-ref',scope:'item',key:'description'}];
  content(4).children=[{type:'text',text:'tail'}];
  const merge={kind:'merge',at,through:5};
  const joined=applyStructureChange(grouped.definition,merge).definition;
  const result=joined.sections[0].source.fragment.nodes;
  assert.deepEqual(result[cells[2]].childIds,[content(2).id,content(4).id]);
  assert.equal(result[cells[2]].props.colSpan,3);
  assert.equal(result[row.id].cellIds.length,3);
  assert.equal(cells.length,5);
  assert.deepEqual(joined.sections[0].source.rowGroups,source.rowGroups);
  const split=applyStructureChange(joined,{kind:'split',at}).definition;
  assert.equal(split.sections[0].source.fragment.nodes[row.id].cellIds.length,5);
  assert.deepEqual(applyStructureChange(split,merge).definition,joined);
  for(const cmd of [{kind:'merge-down',at},{...merge,through:6},{...merge,at:{...section,nodeId:nodes[source.rowGroups[0].rowTemplateIds[0]].cellIds[2]}}])
    assert.throws(()=>applyStructureChange(grouped.definition,cmd));
});

test('switches the final Area between item, row and automatic pagination',()=>{
  const grid=applyStructureChange(blank(),{kind:'node',at:section,type:'table'});
  const area=applyStructureChange(grid.definition,{kind:'area',at:section,key:'panel',format:'panel'});
  const fragment=area.definition.sections[0].source.fragment;
  const at={...section,nodeId:fragment.rootIds.at(-1)};
  const change=(def,count,unit)=>applyStructureChange(def,{kind:'area-rows',at,count,unit}).definition;
  const props=def=>def.sections[0].source.fragment.nodes[at.nodeId].props;
  const items=change(area.definition,2,'items');
  const rows=change(items,2,'rows');
  assert.equal(props(items).minPreviousItems,2);
  assert.equal(props(rows).minPreviousItems,undefined);
  assert.equal(props(rows).minPreviousRows,2);
  assert.equal(props(change(rows,0,'rows')).minPreviousRows,undefined);
  assert.throws(()=>change(items,1.5,'items'));
});
