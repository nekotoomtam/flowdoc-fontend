import {browserFont} from '../scripts/preview-worker-fonts.mjs';

// One authorized prefix and at most one pair of sealed pages. Shape
// results are independent of layout. A line or page is not.
export function sharedOpening({load,layout,hash,send}){
  let state,source,last,layouts=0,tail=Promise.resolve();
  const instance=crypto.randomUUID();
  async function handle(m){
    const {ticket,templateId,revision,fingerprint,fonts,trial}=m;
    if(!state)state={templateId,asset:await load(fonts)};
    const {asset}=state;
    if(templateId!==state.templateId||revision<state.revision||
        revision===state.revision&&fingerprint!==state.fingerprint||
        fonts.length!==1||asset.fonts[0].id!==browserFont(fonts[0])?.id)throw Error('Stale text session');
    Object.assign(state,{revision,fingerprint});
    const {runtime}=asset;
    const publish=data=>send({...data,ticket,revision,sourceFingerprint:fingerprint,
      sharedStats:{instance,layouts,...runtime.stats()}});
    if(m.kind==='measure'){
      const shape=await runtime.shape(m.text,runtime.fontId(m.style),m.style.fontSize.value);
      const advance=shape.glyphs.reduce((sum,g)=>sum+g.advancePt,0);
      return publish({kind:'width',widthPt:Math.max(advance,shape.inkRightPt)-Math.min(0,shape.inkLeftPt)});
    }
    let clip=m.clip;
    if(!clip){
      if(!source||source.revision!==m.base.revision||source.fingerprint!==m.base.fingerprint)throw Error('Wrong base');
      clip=source.clip;
      if(m.delta){
        const {ref,before,text}=m.delta;
        const nodes=clip.definition.sections[0].source.fragment.nodes;
        const block=Object.hasOwn(nodes,ref.nodeId)&&nodes[ref.nodeId];
        const part=block?.children?.find((p,i)=>'inline:'+(p.id??i)===ref.part);
        if(revision!==source.revision+1||part?.type!=='text'||part.text!==before)throw Error('Wrong literal');
        part.text=text;
      }else if(revision!==source.revision||fingerprint!==source.fingerprint)throw Error('Changed draft');
      if(await hash(JSON.stringify(clip))!==m.expected)throw Error('Changed prefix');
    }
    if(clip.index!==0||clip.rows!==64)throw Error('Unverified window');
    source={clip,revision,fingerprint};
    const key=await hash(JSON.stringify(trial));
    if(!m.clip&&!m.delta&&last?.key===key){
      for(const page of last.pages)publish(page);
      return;
    }
    last=undefined;
    layouts++;
    const pages=[];
    const count=await layout({clip,asset,trial,revision,signal:new AbortController().signal,
      publish:page=>{pages.push(page);publish(page);}});
    if(count!==2||pages.length!==2)throw Error('Unsealed pair');
    last={key,pages};
  }
  return message=>{
    tail=tail.then(()=>handle(message)).catch(()=>{
      state?.asset.runtime.dispose();
      state=source=last=undefined;
      send({ticket:message.ticket,kind:'unavailable'});
    });
    return tail;
  };
}
