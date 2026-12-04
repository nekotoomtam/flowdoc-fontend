export function projectTrialPage(cache,index,bindingIndex=index){
  const {commands,images,...page}=cache.draw.pages[index];
  const glyphs=Object.create(null);
  const lines=commands.flatMap(command=>{
    const {text,bounds,fontId,fontSizePt,baselineOffsetPt,color,glyphs:run}=command;
    const [units,paths]=cache.paths[fontId];
    const font=cache.fonts.indexOf(fontId), scale=fontSizePt/units;
    const pieces=cache.bindings?.mixedLines?.get(command)??[{
      from:0,to:text.length,glyphStart:0,glyphEnd:run.length,xPt:0,widthPt:bounds.widthPt,
      edit:cache.bindings?.lines.get(command),
    }];
    return pieces.map(piece=>{
      const owner=piece.edit;
      const glyphUses=[],clusters=[];
      const xPt=bounds.xPt+piece.xPt;
      let advance=0;
      for(let i=piece.glyphStart;i<piece.glyphEnd;i++){
        const g=run[i],d=paths[g.glyphId],key='g'+font+'-'+g.glyphId;
        if(d){glyphs[key]=d;glyphUses.push([key,xPt+advance+g.offsetXPt,bounds.yPt+baselineOffsetPt-g.offsetYPt]);}
        if(owner)clusters.push([advance,owner.blank?0:owner.start+g.clusterStartOffset-piece.from,
          owner.blank?0:owner.start+g.clusterEndOffset-piece.from]);
        advance+=g.advancePt;
      }
      const edit=owner?{...owner,clusters,...cache.bindings.tab.get(owner.occurrence)}:undefined;
      return {text:text.slice(piece.from,piece.to),...bounds,xPt,widthPt:piece.widthPt,fontSizePt,baselineOffsetPt,color,scale,glyphUses,
        ...(cache.sources?{sourceId:cache.sources[command.nodeId]?.sourceId}:{}),...(edit?{edit}:{})};
    });
  });
  const frameHits=cache.bindings?.frameHits?.[bindingIndex];
  return {...page,sampleImages:images??[],glyphs,lines,formMarks:cache.bindings?.formMarks[bindingIndex],...(frameHits?.length?{frameHits}:{})};
}

export function previewCommandBindingIdentity(bindings,command){
  const owner=bindings.lines.get(command);
  if(owner)return [owner,bindings.tab.get(owner.occurrence)];
  const parts=bindings.mixedLines?.get(command);
  return parts?.map(part=>[part,part.edit&&bindings.tab.get(part.edit.occurrence)]);
}

export function trialFocusPage(trial,draw,bindings){
  const focus=trial?.focus;
  const candidates=typeof focus?.key==='string'?bindings?.locations.get(focus.key):undefined;
  const matching=candidates?.filter(position=>position.occurrence===focus.occurrence);
  const positions=matching?.length?matching:candidates;
  const requestedPage=focus?.pageIndex??trial?.pageIndex;
  const preferred=Number.isSafeInteger(requestedPage)?Math.min(Math.max(0,requestedPage),draw.pages.length-1):0;
  const caret=Number.isSafeInteger(focus?.offset)?focus.offset:0;
  const position=positions?.find(p=>p.pageIndex===preferred&&p.start<=caret&&caret<=p.end)
    ??positions?.find(p=>p.start<=caret&&caret<=p.end)
    ??positions?.find(p=>p.pageIndex===preferred);
  return position?.pageIndex??preferred;
}
