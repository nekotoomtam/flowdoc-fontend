import {previewDatePlaceholder,visitDateFields} from './trial-date-fields.mjs';

const blankLabel=key=>'‹'+key+'›';

export function previewInput(sample,paths=[],definition){
  if(!Array.isArray(paths)||paths.length>50000)throw Error('invalid_blank_fields');
  const marks=new Map();
  if(!paths.length)return {input:sample,marks};
  const input=structuredClone(sample),prefix='trial-'+crypto.randomUUID()+'-';
  for(const path of paths){
    if(!Array.isArray(path)||!path.length||path.length>32||!['data','sections'].includes(path[0]))throw Error('invalid_blank_path');
    let parent=input;
    for(const key of path.slice(0,-1)){
      if(!parent||!Object.hasOwn(parent,key))throw Error('invalid_blank_path');
      parent=parent[key];
    }
    const key=path.at(-1);
    if(!parent||!Object.hasOwn(parent,key)||parent[key]!=='')throw Error('invalid_blank_value');
    if(path.length===4&&path[0]==='sections'&&path[2]==='data'){
      const fields=definition?.sections.find(section=>section.sectionKey===input.sections[path[1]].sectionKey)?.inputSchema.fields;
      if(Object.values(fields??{}).some(field=>field.computed&&Object.values(field.computed.inputs).includes(key)))continue;
    }
    const marker=prefix+marks.size;
    marks.set(marker,blankLabel(key));parent[key]=marker;
  }
  return {input,marks};
}
export function markBlankRuns(resolved,marks){
  if(!marks.size)return;
  const omittedAnchors=new Set();
  const hosts=[resolved.nodes,...resolved.sections.flatMap(section=>[section.header?.nodes,section.footer?.nodes])];
  for(const host of hosts){
    for(const node of Object.values(host??{})){
      if(node.type!=='text-block')continue;
      let changed=false;
      for(const child of node.children)if(child.type==='text'&&marks.has(child.text)){child.text=marks.get(child.text);changed=true;}
      if(changed&&node.children.length===1){
        delete node.props.toc;
        if(node.props.anchorId!==undefined){omittedAnchors.add(node.props.anchorId);delete node.props.anchorId;}
      }
    }
  }
  unbindBlankAnchors(hosts,omittedAnchors);
}
function unbindBlankAnchors(hosts,omittedAnchors){
  if(omittedAnchors.size)for(const host of hosts)for(const node of Object.values(host??{})){
    if(node.type==='text-block')node.children=node.children.map(child=>child.type==='reference'&&omittedAnchors.has(child.target)
      ?{id:child.id,type:'text',text:child.text}:child);
  }
}

// Project whole-field text blocks back to the input occurrence the Engine expanded.
function sourceFields(definition,resolved){
  const hosts=new Map(), sections=new Map();
  const scopePath=(scope,index,local)=>scope==='global'?['data']:scope==='section'?['sections',index,'data']:
    scope==='header'||scope==='footer'?['sections',index,scope]:scope==='local'?local:undefined;
  function host(fragment,structure){
    if(!fragment)return;
    const parents=new Map();
    for(const node of Object.values(fragment.nodes))
      for(const id of node.rowIds??node.cellIds??node.childIds??[])parents.set(id,node.id);
    return {fragment,structure,parents};
  }
  for(const [index,section] of resolved.sections.entries()){
    const authored=definition.sections.find(s=>s.id===section.definitionId);
    sections.set(section.sectionId,{index,authored,body:host(authored.source.fragment,authored.source)});
    for(const band of ['header','footer']){
      const fragment=section[band];
      if(!fragment)continue;
      const bandHost=host(authored[band].fragment,authored[band]);
      for(const id of Object.keys(fragment.nodes))hosts.set(id,{fragment,host:bandHost,band});
    }
  }
  const formats=new Map(Object.entries(definition.areaFormats??{}).map(([id,f])=>[id,host(f.fragment,f)]));
  function sourceFor(id){
    const band=hosts.get(id),composed=band?.fragment??resolved;
    const source=composed.sourceMap[id],section=sections.get(source?.sectionId);
    if(!section)return;
    const {index,authored}=section;
    let owner=band?.host??section.body,local;
    if(source.areaId!==undefined){
      owner=formats.get(source.areaFormatId);
      const field=Object.entries(authored.inputSchema.fields).find(([,value])=>value.areaId===source.areaId);
      const global=Object.entries(definition.globalSchema.fields).find(([,value])=>value.areaId===source.areaId);
      if(!field&&!global)return;
      local=[...scopePath(field?'section':'global',index), (field??global)[0],source.areaEntryIndex,'data'];
    }
    const block=owner?.fragment.nodes[source.sourceId];
    return block&&{block,composed,owner,source,index,local,sectionId:authored.id,band:band?.band,repeatedBand:Boolean(band)};
  }
  function inputPath(context,field){
    const {owner,source,index,local}=context;
    let path=scopePath(field.scope,index,local);
    if(field.scope==='group'||field.scope==='item'){
      const group=owner.structure.rowGroups?.find(g=>g.id===source.groupId);
      if(group){
        const base=scopePath(group.source.scope,index,local);
        if(base&&Number.isInteger(source.groupIndex)){
          path=[...base,group.source.key,source.groupIndex];
          if(field.scope==='item')path=Number.isInteger(source.itemIndex)?[...path,group.memberRepeat.source.key,source.itemIndex]:undefined;
        }
      }else if(field.scope==='item'&&Number.isInteger(source.itemIndex)){
        const repeat=source.repeatId!==undefined?owner.structure.cellRepeats?.find(r=>r.id===source.repeatId):
          owner.structure.repeats?.find(r=>r.rowTemplateId===owner.parents.get(owner.parents.get(source.sourceId)));
        const base=repeat&&scopePath(repeat.source.scope,index,local);
        if(base)path=[...base,repeat.source.key,source.itemIndex];
      }
    }
    return path&&[...path,field.key];
  }
  return {sourceFor,inputPath};
}

// Preview occurrences are composed node IDs, with an inline suffix only
// when a paragraph has more than one field reference.
export function authoredTrialField(definition,resolved,sample,key,occurrence){
  const {sourceFor,inputPath}=sourceFields(definition,resolved);
  let context=sourceFor(occurrence), inline;
  if(!context){
    const split=occurrence.lastIndexOf('::inline:');
    if(split<0)return;
    context=sourceFor(occurrence.slice(0,split));
    inline=occurrence.slice(split+'::inline:'.length);
  }
  if(context?.block.type!=='text-block')return;
  const fields=context.block.children.map((child,index)=>({child,index})).filter(({child})=>child.type==='field-ref');
  const matching=fields.filter(({child})=>(inline===undefined?fields.length===1:child.id===inline)&&
    JSON.stringify(inputPath(context,child))===key);
  if(matching.length!==1)return;
  const {child,index}=matching[0],path=inputPath(context,child);
  const itemIndex=path.at(-2);
  const collection=Number.isInteger(itemIndex)
    ?path.slice(0,-2).reduce((current,part)=>current?.[part],sample):undefined;
  return {
    ref:{sectionId:context.sectionId,formatId:context.source.areaFormatId,band:context.band,
      nodeId:context.source.sourceId,part:'inline:'+(child.id??index)},
    repeat:Array.isArray(collection)?{number:itemIndex+1,count:collection.length}:undefined,
  };
}

// Numeric inputs must stay numeric while Core binds and evaluates formulas.
// Add display labels only in the ephemeral, composed Preview.
export function markBlankNumbers(definition,resolved,paths=[]){
  if(!paths.length)return;
  const empty=new Set(paths.map(path=>JSON.stringify(path)));
  const {sourceFor,inputPath}=sourceFields(definition,resolved);
  for(const host of [resolved.nodes,...resolved.sections.flatMap(s=>[s.header?.nodes,s.footer?.nodes])]){
    for(const node of Object.values(host??{})){
      if(node.type!=='text-block')continue;
      const context=sourceFor(node.id);
      if(!context)continue;
      const authored=context.block.children??[];
      if(authored.length!==node.children.length)continue;
      for(let i=authored.length-1;i>=0;i--){
        const field=authored[i];
        if(field.type==='field-ref'&&node.children[i].type==='text'&&empty.has(JSON.stringify(inputPath(context,field)))){
          node.children[i].text=blankLabel(field.key);
        }
      }
    }
  }
}

// Core still validates real date values. Replace only the composed runs that
// originated from a field explicitly marked blank in this Preview request.
export function markBlankDates(definition,resolved,sample,paths=[],omit=false){
  if(!Array.isArray(paths)||paths.length>50000)throw Error('invalid_blank_dates');
  if(!paths.length)return;
  const allowed=new Set();
  visitDateFields(definition,sample,(values,key,path)=>{
    if(values[key]===previewDatePlaceholder)allowed.add(JSON.stringify(path));
  });
  const empty=new Set(paths.map(path=>{
    const key=JSON.stringify(path);
    if(!allowed.has(key))throw Error('invalid_blank_date_path');
    return key;
  }));
  const {sourceFor,inputPath}=sourceFields(definition,resolved);
  const hosts=[resolved.nodes,...resolved.sections.flatMap(s=>[s.header?.nodes,s.footer?.nodes])];
  const omittedAnchors=new Set();
  for(const host of hosts)for(const node of Object.values(host??{})){
    if(node.type!=='text-block')continue;
    const context=sourceFor(node.id);
    if(!context)continue;
    const refs=new Map(context.block.children.filter(ref=>ref.type==='field-ref'&&
      empty.has(JSON.stringify(inputPath(context,ref)))).map(ref=>[ref.id,ref]));
    if(!refs.size)continue;
    let marked=0;
    const count=node.children.length;
    node.children=node.children.filter(child=>{
      const ref=child.type==='text'&&refs.get(context.composed.sourceMap[child.id]?.sourceId);
      if(!ref)return true;
      marked++;
      if(omit){
        delete context.composed.sourceMap[child.id];
        return false;
      }
      child.text=blankLabel(ref.key);
      return true;
    });
    if(marked>0&&marked===count){
      delete node.props.toc;
      if(node.props.anchorId!==undefined){omittedAnchors.add(node.props.anchorId);delete node.props.anchorId;}
    }
  }
  unbindBlankAnchors(hosts,omittedAnchors);
}

const normalizeText=value=>value.replace(/\r\n?/g,'\n').replace(/\t/g,' ');

function mixedTextBinding(context,inputPath,sample,id,dateFields){
  const children=context?.block.type==='text-block'?context.block.children:[];
  if(children.length<2||!children.some(child=>child.type==='field-ref'))return;
  const fields=[];
  let text='';
  for(const child of children){
    if(child.type==='text'||child.type==='line-break'){
      text+=child.type==='text'?normalizeText(child.text):'\n';
      continue;
    }
    if(child.type!=='field-ref')return;
    const path=inputPath(context,child);
    const key=JSON.stringify(path),from=text.length;
    if(dateFields.has(key)){
      const bound=context.composed.nodes[id]?.children??[];
      for(const leaf of bound)if(leaf.type==='text'&&context.composed.sourceMap[leaf.id]?.sourceId===child.id)
        text+=normalizeText(leaf.text);
      fields.push({from,to:text.length,key,id:child.id,readOnly:true});
      continue;
    }
    const value=path?.reduce((current,key)=>current&&Object.hasOwn(current,key)?current[key]:undefined,sample);
    if(typeof value!=='string')return;
    text+=value===''?blankLabel(child.key):normalizeText(value);
    fields.push({from,to:text.length,key,id:child.id,blank:value===''});
  }
  for(const field of fields)field.occurrence=fields.length===1?id:id+'::inline:'+field.id;
  return {text,fields,end:0,commands:[],valid:true};
}

function mixedGlyphParts(line,ranges){
  if(!ranges.length||!line.glyphs?.length)return;
  const edges=new Map();
  let x=0,last=-1;
  for(const [index,glyph] of line.glyphs.entries()){
    const start=glyph.clusterStartOffset;
    if(!Number.isInteger(start)||start<last||start>=line.text.length)return;
    if(start!==last){edges.set(start,{index,x});last=start;}
    x+=glyph.advancePt;
  }
  edges.set(line.text.length,{index:line.glyphs.length,x});
  const cuts=[...new Set([0,line.text.length,...ranges.flatMap(({from,to})=>[from,to])])].sort((a,b)=>a-b);
  if(cuts.some(offset=>!edges.has(offset)))return;
  return cuts.slice(0,-1).map((from,i)=>{
    const to=cuts[i+1],start=edges.get(from),end=edges.get(to);
    const range=ranges.find(edit=>edit.from===from&&edit.to===to);
    // Never put a click target over a neighboring static glyph or field.
    const widthPt=end.x-start.x;
    const edit=range?.edit&&widthPt>0?{...range.edit,contentWidth:widthPt}:undefined;
    return {from,to,glyphStart:start.index,glyphEnd:end.index,xPt:start.x,widthPt,edit,locate:range?.locate};
  });
}

function frameInputZones(resolved,draw,sourceFor,lines,mixedLines){
  const insideFrame=new Map(),outlineOwners=new Set();
  for(const section of resolved.sections)for(const band of [section.header,section.footer]){
    for(const frame of Object.values(band?.nodes??{})){
      if(frame.type==='text-block'&&frame.props?.outline){
        const fields=sourceFor(frame.id)?.block.children?.filter(child=>child.type==='field-ref');
        if(fields?.length===1)outlineOwners.add(frame.id);
        continue;
      }
      if(frame.type!=='frame')continue;
      const containing=frame.childIds.flatMap(id=>(sourceFor(id)?.block.children??[])
        .filter(child=>child.type==='field-ref').map(()=>id));
      if(containing.length===1)insideFrame.set(containing[0],frame.id);
    }
  }
  if(!insideFrame.size&&!outlineOwners.size)return [];
  return draw.pages.map(page=>{
    const targets=new Map(),edges=new Map();
    for(const command of page.commands){
      const id=insideFrame.get(command.nodeId),outline=outlineOwners.has(command.nodeId);
      if(id===undefined&&!outline)continue;
      const edit=lines.get(command)??mixedLines.get(command)?.find(piece=>piece.edit)?.edit;
      if(!edit)continue;
      const field={key:edit.key,occurrence:edit.occurrence};
      if(id!==undefined&&!targets.has(id))targets.set(id,field);
      if(outline&&!targets.has(command.nodeId))targets.set(command.nodeId,{...field,outline:true});
    }
    for(const edge of page.borders??[]){
      if(!targets.has(edge.nodeId))continue;
      if(!edges.has(edge.nodeId))edges.set(edge.nodeId,[]);
      edges.get(edge.nodeId).push(edge);
    }
    const hits=[];
    for(const [id,bounds] of edges){
      if(bounds.length!==4)continue;
      const horizontal=bounds.filter(edge=>edge.y1Pt===edge.y2Pt&&edge.x1Pt!==edge.x2Pt);
      const vertical=bounds.filter(edge=>edge.x1Pt===edge.x2Pt&&edge.y1Pt!==edge.y2Pt);
      if(horizontal.length!==2||vertical.length!==2)continue;
      const xPt=Math.min(...vertical.map(edge=>edge.x1Pt)),yPt=Math.min(...horizontal.map(edge=>edge.y1Pt));
      const widthPt=Math.max(...vertical.map(edge=>edge.x1Pt))-xPt,heightPt=Math.max(...horizontal.map(edge=>edge.y1Pt))-yPt;
      if([xPt,yPt,widthPt,heightPt].every(Number.isFinite)&&widthPt>0&&heightPt>0)
        hits.push({...targets.get(id),xPt,yPt,widthPt,heightPt});
    }
    return hits;
  });
}

export function trialBindings(definition,resolved,sample,draw,openOccurrence){
  const {sourceFor,inputPath}=sourceFields(definition,resolved);
  const contexts=new Map(),cache=new Map(),mixedCache=new Map(),lines=new Map(),mixedLines=new Map(),locations=new Map();
  const dateFields=new Set();
  visitDateFields(definition,sample,(_values,_key,path)=>dateFields.add(JSON.stringify(path)));
  function lookup(id,context){
    const block=context?.block;
    const field=block?.type==='text-block'&&block.children.length===1?block.children[0]:undefined;
    if(field?.type!=='field-ref')return;
    const {owner,source}=context;
    const path=inputPath(context,field);
    if(!path||dateFields.has(JSON.stringify(path)))return;
    const value=path.reduce((current,key)=>current&&Object.hasOwn(current,key)?current[key]:undefined,sample);
    if(typeof value!=='string')return;
    const cell=owner.fragment.nodes[owner.parents.get(source.sourceId)];
    const row=cell&&owner.fragment.nodes[owner.parents.get(cell.id)];
    const table=row&&owner.fragment.nodes[owner.parents.get(row.id)];
    let contentWidth;
    if(cell?.type==='table-cell'&&row?.type==='table-row'&&table?.type==='table'){
      const point=value=>value.unit==='mm'?value.value*72/25.4:value.value;
      const column=cell.props.columnIndex??row.cellIds.indexOf(cell.id);
      contentWidth=table.columns.slice(column,column+(cell.props.colSpan??1)).reduce((sum,col)=>sum+point(col.width),0)
        -(cell.props.padding?.left?point(cell.props.padding.left):4)-(cell.props.padding?.right?point(cell.props.padding.right):4);
    }
    return {occurrence:id,key:JSON.stringify(path),value:normalizeText(value),end:0,commands:[],valid:true,
      blank:value==='',contentWidth,align:block.props.textAlign??'left'};
  }
  for(const [pageIndex,page] of draw.pages.entries()){
    for(const line of page.commands){
      const id=line.nodeId;
      if(!contexts.has(id))contexts.set(id,sourceFor(id));
      const context=contexts.get(id);
      // Page bands repeat from offset zero. Flowing body blocks keep one cursor.
      const binding=context?.repeatedBand?`${pageIndex}\0${id}`:id;
      if(!cache.has(binding))cache.set(binding,lookup(id,context));
      const edit=cache.get(binding);
      if(!edit){
        if(!mixedCache.has(binding))mixedCache.set(binding,mixedTextBinding(context,inputPath,sample,id,dateFields));
        const mixed=mixedCache.get(binding);
        if(!mixed?.valid)continue;
        let start=mixed.end;
        while(mixed.text[start]==='\n')start++;
        if(!mixed.text.startsWith(line.text,start)){mixed.valid=false;continue;}
        mixed.end=start+line.text.length;
        mixed.commands.push({line,start,pageIndex});
        continue;
      }
      if(!edit.valid)continue;
      // A split line must occur at this exact source position. Fail closed on synthetic text.
      if(edit.blank){
        if(line.text&&blankLabel(JSON.parse(edit.key).at(-1)).includes(line.text))edit.commands.push({line,start:0,pageIndex});
        else edit.valid=false;
        continue;
      }
      let start=edit.end;
      while(edit.value[start]==='\n')start++;
      if(!edit.value.startsWith(line.text,start)){edit.valid=false;continue;}
      edit.end=start+line.text.length;
      edit.commands.push({line,start,pageIndex});
    }
  }
  for(const edit of cache.values()){
    if(!edit?.valid||edit.occurrence!==openOccurrence&&edit.value.slice(edit.end).replace(/\n/g,'')!=='')continue;
    const {occurrence}=edit;
    let positions=locations.get(edit.key);
    if(!positions){positions=[];locations.set(edit.key,positions);}
    for(const {line,start,pageIndex} of edit.commands){
      const end=edit.blank?0:start+line.text.length;
      lines.set(line,{key:edit.key,occurrence,start,end,blank:edit.blank,contentWidth:edit.contentWidth,align:edit.align});
      positions.push({pageIndex,start,end,occurrence});
    }
  }
  for(const mixed of mixedCache.values()){
    if(!mixed?.valid||!mixed.fields.some(field=>field.occurrence===openOccurrence)&&mixed.text.slice(mixed.end).replace(/\n/g,'')!=='')continue;
    for(const {line,start,pageIndex} of mixed.commands){
      const ranges=[];
      for(const field of mixed.fields){
        const from=Math.max(field.from,start),to=Math.min(field.to,start+line.text.length);
        if(from>=to)continue;
        const bounds={from:from-start,to:to-start};
        if(field.readOnly)ranges.push({...bounds,locate:field.key});
        else ranges.push({...bounds,edit:{key:field.key,occurrence:field.occurrence,
          start:field.blank?0:from-field.from,end:field.blank?0:to-field.from,blank:field.blank,align:'left'}});
      }
      const parts=mixedGlyphParts(line,ranges);
      if(!parts?.some(part=>part.edit||part.locate))continue;
      mixedLines.set(line,parts);
      for(const {edit} of parts){
        if(!edit)continue;
        if(!locations.has(edit.key))locations.set(edit.key,[]);
        locations.get(edit.key).push({pageIndex,start:edit.start,end:edit.end,occurrence:edit.occurrence});
      }
    }
  }
  const ordered=new Map();
  for(const [pageIndex,page] of draw.pages.entries())for(const line of page.commands){
    const edits=mixedLines.get(line)?.map(part=>part.edit)??[lines.get(line)];
    for(const binding of edits)if(binding&&!ordered.has(binding.occurrence))ordered.set(binding.occurrence,{occurrence:binding.occurrence,pageIndex});
  }
  const stops=[...ordered.values()],tab=new Map();
  for(const [index,stop] of stops.entries())tab.set(stop.occurrence,{previous:stops[index-1],next:stops[index+1]});
  // Read-only form locators also cover mixed runs and images. Editable caret
  // ranges above remain restricted to exact whole-field text.
  const fieldPages=Object.create(null),formMarks=[],keysByNode=new Map();
  function keysFor(id){
    if(keysByNode.has(id))return keysByNode.get(id);
    const ctx=sourceFor(id);
    const refs=ctx?.block.type==='image'?[ctx.block.props.source]:
      (ctx?.block.children??[]).filter(i=>i.type==='field-ref');
    const keys=[...new Set(refs.filter(f=>f?.key).map(f=>inputPath(ctx,f)).filter(Boolean).map(path=>JSON.stringify(path)))];
    keysByNode.set(id,keys);
    return keys;
  }
  for(const [index,page] of draw.pages.entries()){
    const marks=[];
    for(const part of [...page.commands,...(page.images??[])]){
      const inline=mixedLines.get(part);
      if(inline){
        for(const span of inline){
          const key=span.edit?.key??span.locate;
          if(!key)continue;
          const {xPt,yPt,heightPt}=part.bounds;
          marks.push({keys:[key],xPt:xPt+span.xPt,yPt,widthPt:span.widthPt,heightPt});
          fieldPages[key]??=index;
        }
        continue;
      }
      const keys=keysFor(part.nodeId);
      if(!keys.length)continue;
      const {xPt,yPt,widthPt,heightPt}=part.bounds??part;
      if(![xPt,yPt,widthPt,heightPt].every(Number.isFinite))continue;
      marks.push({keys,xPt,yPt,widthPt,heightPt});
      for(const key of keys)fieldPages[key]??=index;
    }
    formMarks.push(marks);
  }
  return {lines,mixedLines,locations,tab,fieldPages,formMarks,frameHits:frameInputZones(resolved,draw,sourceFor,lines,mixedLines)};
}
