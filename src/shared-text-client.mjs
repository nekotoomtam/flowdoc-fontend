import {browserFont} from '../scripts/preview-worker-fonts.mjs';

// This page already has a verified read-only slice. Only the literal is
// measured. A field's name or placeholder is never a sample value.
export function literalFont(block,styles,font){
  const child=block?.children?.[0];
  if(block?.type!=='text-block'||block.children?.length!==1||block.props?.pageFieldLayout||
     child?.type!=='text'||child.textStyleId||child.styleOverride)return;
  const style=styles[block.props.textStyleId],key=style?.font;
  if(!key||key.weight!==400||key.style!=='normal'||style.fontSize?.unit!=='pt')return;
  if(font.releaseId===key.releaseId&&font.weight===key.weight&&font.style===key.style&&browserFont(font))return {font,style};
}

async function digest(clip){
  const bytes=new TextEncoder().encode(JSON.stringify(clip));
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
}

// A lease has Worker-style handlers, but terminate() only releases the
// opening. Mode changes must not retain callbacks into the previous UI.
export class DraftText {
  serial=0;
  constructor(factory,idle=60000){
    this.factory=factory;
    this.idle=idle;
  }
  close(){
    clearTimeout(this.timer);
    this.port?.terminate();
    this.port=this.pending=this.base=this.change=this.owner=undefined;
  }
  saved(previous,edits){
    const base=this.owner;
    this.change=base&&base.revision===previous.revision&&base.fingerprint===previous.fingerprint&&
      edits.size===1?edits.values().next().value:undefined;
  }
  bind(draft,font){
    const binding=browserFont(font);
    if(!binding||binding.key!=='400'||!binding.selection)throw Error('Unsupported font');
    const {templateId,revision,fingerprint}=draft;
    const owner=this.owner;
    if(owner&&(owner.templateId!==templateId||owner.id!==binding.id||
      !(revision===owner.revision&&fingerprint===owner.fingerprint||revision===owner.revision+1&&this.change)))this.close();
    if(!this.port){
      const port=this.port=this.factory();
      port.onmessage=({data})=>{
        if(this.port!==port||this.pending?.ticket!==data.ticket)return;
        const {lease}=this.pending;
        if(data.kind==='unavailable')this.close();
        if(data.kind==='visible-range'&&data.index===0){
          this.base={revision:data.revision,fingerprint:data.sourceFingerprint};
          this.change=undefined;
        }
        lease.onmessage?.({data});
      };
      port.onerror=event=>{
        event.preventDefault();
        if(this.port!==port)return;
        const lease=this.pending?.lease;
        this.close();
        lease?.onerror?.(event);
      };
    }
    this.owner={templateId,revision,fingerprint,id:binding.id};
    clearTimeout(this.timer);
    this.timer=setTimeout(()=>this.close(),this.idle);
    const ticket=++this.serial;
    const lease={onmessage:null,onerror:null,
      terminate:()=>{if(this.pending?.ticket===ticket)this.pending=undefined;},
      postMessage:message=>{
        if(this.pending?.ticket!==ticket)return;
        const send=body=>this.port.postMessage({...body,ticket,templateId,revision,fingerprint,fonts:[font]});
        if(message.kind==='measure')return send(message);
        const {clip,trial}=message;
        const {base,change}=this;
        const same=base&&base.revision===revision&&base.fingerprint===fingerprint;
        const delta=base&&base.revision+1===revision?change:undefined;
        const full=()=>send({kind:'shared-opening',clip,trial});
        if(!same&&!delta)return full();
        // The Service reauthorizes the prefix every time. Verify all of it,
        // including column widths and styles, before accepting a patch.
        void digest(clip).then(expected=>{
          if(this.pending?.ticket===ticket)send({kind:'shared-opening',trial,base,delta,expected});
        }).catch(()=>{if(this.pending?.ticket===ticket)full();});
      },
    };
    this.pending={ticket,lease};
    return lease;
  }
  measure(draft,binding,text,receive){
    try{
      const lease=this.bind(draft,binding.font);
      lease.onmessage=({data})=>{
        lease.terminate();
        if(data.kind==='width'&&data.revision===draft.revision&&Number.isFinite(data.widthPt))receive(data.widthPt);
      };
      lease.postMessage({kind:'measure',text,style:binding.style});
    }catch{this.close();}
  }
}
