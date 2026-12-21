const utf8=new TextEncoder();
function inputs(e,bytes){
  const ptr=e.input(bytes.length);
  if(!ptr)throw Error('oversize');
  new Uint8Array(e.memory.buffer,ptr,bytes.length).set(bytes);
}
function putText(e,text){
  if(!text.isWellFormed()||text.length>8192)throw Error('invalid text');
  inputs(e,utf8.encode(text));
}
function run(e,text,size){
  putText(e,text);
  const n=e.shape(size);
  if(!n)throw Error('unsupported shape');
  const a=new Float64Array(e.memory.buffer,e.output(),n);
  const glyphs=[],glyphInkBoundsPt=[];
  for(let i=5;i<n;i+=9){
    glyphs.push({glyphId:a[i],advancePt:a[i+1],offsetXPt:a[i+2],offsetYPt:a[i+3],
      clusterStartOffset:a[i+4],clusterEndOffset:a[i+5]});
    glyphInkBoundsPt.push(a[i+6]?{left:a[i+7],right:a[i+8]}:null);
  }
  return {glyphs,ascentPt:a[0],descentPt:a[1],inkLeftPt:a[2],inkRightPt:a[3],glyphInkBoundsPt};
}
export function sharedRuntime(core,e,fonts){
  inputs(e,fonts[0].bytes);
  if(!e.install())throw Error('Unsupported text font');
  return {
    fontId:style=>core.selectFont(style,fonts).id,
    async breaks(text){
      putText(e,text);
      const n=e.segment();
      if(!n)throw Error('unsupported breaks');
      return Array.from(new Uint32Array(e.memory.buffer,e.boundaries(),n));
    },
    width(text,id,size){
      if(id!==fonts[0].id)throw Error('unsupported font');
      // Stay synchronous across script spans. Rust reuses the same shapes
      // as Preview without constructing JS glyph arrays on each keystroke.
      let first=true,width=NaN;
      for(const part of core.scriptSpans(text)){
        putText(e,part.text);
        width=e.width(size,first);
        if(!Number.isFinite(width))throw Error('unsupported shape');
        first=false;
      }
      if(first)throw Error('missing text');
      return width;
    },
    async shape(text,id,size){
      if(id!==fonts[0].id)throw Error('unsupported font');
      const spans=core.scriptSpans(text);
      const shapes=spans.map(part=>run(e,part.text,size));
      return combine(spans,shapes);
    },
    stats:()=>({computed:e.computed(),hits:e.hits(),entries:e.entries(),segmented:e.segmented(),
      retained:e.retained(),linearMemory:e.memory.buffer.byteLength}),
    dispose(){e.clear();}
  }
}
export function combine(spans,shapes){
  if(shapes.length===1)return shapes[0];
  const combined={glyphs:[],ascentPt:0,descentPt:0,inkLeftPt:0,inkRightPt:0,glyphInkBoundsPt:[]};
  let cursor=0;
  for(const [index,shape] of shapes.entries()){
    const start=spans[index].start;
    combined.ascentPt=Math.max(combined.ascentPt,shape.ascentPt);
    combined.descentPt=Math.max(combined.descentPt,shape.descentPt);
    combined.inkLeftPt=Math.min(combined.inkLeftPt,cursor+shape.inkLeftPt);
    combined.inkRightPt=Math.max(combined.inkRightPt,cursor+shape.inkRightPt);
    for(const glyph of shape.glyphs)combined.glyphs.push({...glyph,
      clusterStartOffset:glyph.clusterStartOffset+start,clusterEndOffset:glyph.clusterEndOffset+start});
    combined.glyphInkBoundsPt.push(...shape.glyphInkBoundsPt);
    cursor+=shape.glyphs.reduce((total,glyph)=>total+glyph.advancePt,0);
  }
  return combined;
}
