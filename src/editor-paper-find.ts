type Block<T>={type:string;children:T[];inline?:{type:string;text?:string}};
export type PaperTextHit<T>={block:T;from:number;to:number;ordinal:number};

// Walk the existing outline only on demand. Keep two destinations even for a
// common word in thousands of cells. Offsets are ProseMirror paragraph positions.
export function findPaperText<T extends Block<T>>(roots:T[],query:string,current=0){
  let count=0,first:PaperTextHit<T>|undefined,last:PaperTextHit<T>|undefined;
  let next:PaperTextHit<T>|undefined,previous:PaperTextHit<T>|undefined;
  if(query.trim()){
    const literal=new RegExp(query.replace(/[.*+?^$()|[\]{}\\]/g,'\\$&'),'giu');
    function visit(block:T){
      if(block.type!=='text-block'){
        for(const child of block.children)visit(child);
        return;
      }
      // Adjacent style runs form one literal. Fields and hard breaks are atoms.
      for(let i=0,pos=1;i<block.children.length;){
        const part=block.children[i++].inline;
        if(part?.type!=='text'){pos++;continue;}
        let text=part.text??'';
        while(block.children[i]?.inline?.type==='text')text+=block.children[i++].inline?.text??'';
        for(let match=literal.exec(text);match;match=literal.exec(text)){
          count++;
          const from=pos+match.index;
          if(!last)last={block,from,to:from+match[0].length,ordinal:count};
          else{last.block=block;last.from=from;last.to=from+match[0].length;last.ordinal=count;}
          if(count===1)first={...last};
          if(count===current+1)next={...last};
          if(count===current-1)previous={...last};
        }
        pos+=text.length;
      }
    }
    for(const root of roots)visit(root);
  }
  return {count,next:next??first,previous:previous??last};
}

export function attachPaperFind<T extends Block<T>>(options:{
  button:HTMLButtonElement;dialog:HTMLDialogElement;paper:HTMLElement;
  enabled:()=>boolean;roots:()=>T[];revision:()=>object;jump:(target:PaperTextHit<T>)=>boolean;
}){
  const {button,dialog,paper}=options;
  const input=dialog.querySelector('input')!,status=dialog.querySelector('output')!;
  const earlier=dialog.querySelector<HTMLButtonElement>('[data-previous]')!;
  const later=dialog.querySelector<HTMLButtonElement>('[data-next]')!;
  let cursor:{revision:WeakRef<object>;query:string;ordinal:number}|undefined;
  let timer=0;
  let preview:{query:string;revision:object;current:number;result:ReturnType<typeof findPaperText<T>>}|undefined;
  const index=()=>cursor?.query===input.value&&cursor.revision.deref()===options.revision()?cursor.ordinal:0;
  function scan(){
    clearTimeout(timer);
    const current=index();
    const revision=options.revision();
    const result=preview&&preview.query===input.value&&preview.revision===revision&&preview.current===current
      ?preview.result:findPaperText(options.roots(),input.value,current);
    if(dialog.open)preview={query:input.value,revision,current,result};
    status.textContent=!input.value.trim()?'พิมพ์คำที่ต้องการหา':!result.count?'ไม่พบข้อความ':
      current?'ผลที่ '+current+' จาก '+result.count:'พบ '+result.count+' จุด';
    return result;
  }
  function go(back:boolean){
    if(!options.enabled())return;
    const result=scan(),target=back?result.previous:result.next;
    if(!target){input.focus();return;}
    dialog.close();
    if(options.jump(target)){
      cursor={query:input.value,ordinal:target.ordinal,revision:new WeakRef(options.revision())};
    }else{
      dialog.showModal();status.textContent='เปิดตำแหน่งนี้ไม่ได้';input.select();
    }
  }
  function open(){
    if(!options.enabled()||dialog.open)return;
    dialog.showModal();
    input.select();
    scan();
  }
  button.hidden=false;
  button.addEventListener('mousedown',event=>event.preventDefault());
  button.onclick=open;
  input.oninput=()=>{
    clearTimeout(timer);
    status.textContent='';
    timer=window.setTimeout(scan,120);
  };
  dialog.onclose=()=>{clearTimeout(timer);preview=undefined;};
  dialog.querySelector<HTMLButtonElement>('[data-close]')!.onclick=()=>dialog.close();
  earlier.onclick=()=>go(true);
  later.onclick=()=>go(false);
  dialog.addEventListener('keydown',event=>{
    if(event.isComposing||event.keyCode===229)return;
    if(event.key==='Escape'){event.preventDefault();dialog.close();return;}
    if(event.target===input&&event.key==='Enter'){
      event.preventDefault();go(event.shiftKey);
    }
  });
  document.addEventListener('keydown',event=>{
    if(event.defaultPrevented||event.isComposing||event.keyCode===229||event.altKey)return;
    const find=(event.ctrlKey||event.metaKey)&&!event.shiftKey&&(event.key.toLowerCase()==='f'||event.code==='KeyF');
    const repeat=event.key==='F3'&&!event.ctrlKey&&!event.metaKey&&cursor;
    if(!(find||repeat)||!options.enabled())return;
    if(dialog.open){
      event.preventDefault();
      if(find)input.select();else go(event.shiftKey);
      return;
    }
    if(document.querySelector('dialog[open],:popover-open'))return;
    if(event.target instanceof Element&&!paper.contains(event.target)&&
      event.target.closest('input,textarea,select,[contenteditable=true]'))return;
    event.preventDefault();
    if(find)open();else go(event.shiftKey);
  });
}
