import {applyStructureChange,refKey,type Definition,type Ref} from './editor-structure';
import {nodeAt} from './editor-fragment-update';

type Snapshot={templateId:string;definition:Definition;revision:number;fingerprint:string;readOnly?:boolean};
export type RowSlice<T extends Snapshot>={draft:T;total:number;rows:number;start:number};
function tableOf(snapshot:Snapshot){
  const fragment=snapshot.definition.sections[0]?.source.fragment;
  const table=fragment&&nodeAt(fragment,fragment.rootIds[0]);
  if(!fragment||table?.type!=='table'||!table.rowIds)throw Error('Missing table');
  return {table,fragment,ids:table.rowIds};
}

export function checkSlice<T extends Snapshot>(slice:RowSlice<T>,id:string,start:number,count:number){
  const {draft,total,rows}=slice;
  if(!Number.isSafeInteger(total)||total<=0||slice.start!==start||rows!==Math.min(count,total-start)||
     rows<1||rows>64||draft.readOnly!==true||draft.templateId!==id||!draft.revision||
     !/^[0-9a-f]{64}$/.test(draft.fingerprint)||draft.definition.nodeModelVersion!==20||
     draft.definition.sections.length!==1||tableOf(draft).ids.length!==rows)throw Error('Invalid row window');
  return slice;
}

// The projection stays read-only to all structure commands. Record only
// literal edits, never use a partial Definition as the basis for a PUT.
export class PagedTable<T extends Snapshot>{
  readonly edits=new Map<string,{ref:Ref;before:string;text:string}>();
  constructor(public page:RowSlice<T>){}
  acknowledge(value:{tableSaved?:boolean;templateId:string;revision:number;fingerprint:string;changedRows?:number}){
    const {draft}=this.page;
    if(value.tableSaved!==true||value.templateId!==draft.templateId||value.revision!==draft.revision+1||
      !/^[0-9a-f]{64}$/.test(value.fingerprint)||!Number.isSafeInteger(value.changedRows)||
      !value.changedRows||value.changedRows<1||value.changedRows>this.edits.size)throw Error('Invalid save receipt');
    draft.revision=value.revision;
    draft.fingerprint=value.fingerprint;
    this.edits.clear();
  }
  saveRequest(url:string){
    const {revision,fingerprint}=this.page.draft;
    const key=crypto.randomUUID();
    const edits=Array.from(this.edits.values(),({ref,before,text})=>({nodeId:ref.nodeId,part:ref.part,before,text}));
    return {method:'PUT' as const,url,revision,key,
      body:JSON.stringify({edits,fingerprint,expectedRevision:revision,idempotencyKey:key})};
  }
  record(ref:Ref,original:string,text:string){
    const key=refKey(ref),before=this.edits.get(key)?.before??original;
    if(before===text)this.edits.delete(key);
    else this.edits.set(key,{ref,before,text});
  }
  private verify(next:T){
    const prev=this.page.draft;
    if(next.templateId!==prev.templateId||next.revision!==prev.revision||
       next.fingerprint!==prev.fingerprint||next.definition.sections[0]?.id!==prev.definition.sections[0].id||
       tableOf(next).table.id!==tableOf(prev).table.id)throw Error('Stale draft');
  }
  private find(snapshot:T,ref:Ref){
    const node=ref.nodeId&&nodeAt(tableOf(snapshot).fragment,ref.nodeId);
    return node&&node.children?.find((part,i)=>'inline:'+(part.id??i)===ref.part);
  }
  replace(next:RowSlice<T>){
    this.verify(next.draft);
    if(next.total!==this.page.total)throw Error('Changed table length');
    for(const {ref,before,text} of this.edits.values()){
      const part=this.find(next.draft,ref);
      if(part){
        if(part.type!=='text'||part.text!==before)throw Error('Changed text');
        part.text=text;
      }
    }
    this.page=next;
  }
  complete(full:T){
    this.verify(full);
    const {ids}=tableOf(full);
    if(full.readOnly||ids.length!==this.page.total||
       !tableOf(this.page.draft).ids.every((id,i)=>id===ids[this.page.start+i]))throw Error('Incomplete draft');
    let definition=full.definition;
    for(const {ref,before,text} of this.edits.values()){
      const part=this.find(full,ref);
      if(!part||part.type!=='text'||part.text!==before)throw Error('Changed text');
      definition=applyStructureChange(definition,{kind:'inline-text',at:ref,text}).definition;
    }
    return definition;
  }
}

// Keep a small overlap around a moving viewport. A large jump computes its
// absolute offset in one step instead of requesting the intervening rows.
export function nextRows(top:number,bottom:number,height:number,page:{start:number;rows:number;total:number}){
  if(height<=0||bottom<=0)return;
  const first=Math.max(0,Math.min(page.total-1,Math.floor(top/height)));
  const last=Math.min(page.total,Math.ceil(bottom/height));
  if((first>=page.start+2||!page.start)&&(last<=page.start+page.rows-2||page.start+page.rows===page.total))return;
  const count=Math.min(64,Math.max(16,last-first+12),page.total);
  const start=Math.max(0,Math.min(page.total-count,first-6));
  if(start===page.start&&count===page.rows)return;
  return {start,count};
}
