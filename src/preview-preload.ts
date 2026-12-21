type SavedVersion={templateId:string;revision:number;fingerprint:string};

export function prepareOpeningWorker(worker:Worker){
  try{
    worker.postMessage({kind:'prepare-visible'});
    return worker;
  }catch(error){
    worker.terminate();
    throw error;
  }
}

// One speculative worker per editor. It owns no slice, draft or permissions.
// Limit both a stalled PUT and the wait for an immediate Preview click.
export class PreviewPreload {
  private worker?:Worker;
  private version?:SavedVersion;
  private timer?:number;

  get active(){return !!this.worker;}

  onIntent(create:()=>Worker|undefined,current?:SavedVersion){
    if(this.worker)return;
    this.start(create);
    if(current)this.confirm(current);
  }

  start(create:()=>Worker|undefined){
    this.clear();
    try{
      const worker=create();
      if(!worker)return;
      this.worker=prepareOpeningWorker(worker);
      worker.onerror=e=>{
        e.preventDefault();
        if(this.worker===worker)this.clear();
      };
      this.expire(worker,2000);
    }catch{
      // Speculation must never prevent the save response from being handled.
      this.clear();
    }
  }

  confirm({templateId,revision,fingerprint}:SavedVersion){
    if(!this.worker)return;
    this.version={templateId,revision,fingerprint};
    this.expire(this.worker,400);
  }

  take(current:SavedVersion){
    const saved=this.version;
    if(!saved||current.templateId!==saved.templateId||current.revision!==saved.revision||
      current.fingerprint!==saved.fingerprint){
      this.clear();
      return;
    }
    return this.detach();
  }

  clear(){
    this.detach()?.terminate();
  }

  private expire(worker:Worker,ms:number){
    window.clearTimeout(this.timer);
    this.timer=window.setTimeout(()=>{if(this.worker===worker)this.clear();},ms);
  }

  private detach(){
    window.clearTimeout(this.timer);
    const worker=this.worker;
    if(worker)worker.onerror=null;
    this.worker=this.version=this.timer=undefined;
    return worker;
  }
}

// Listen only inside the mode/action toolbar. Never cover a neighboring
// button with a hit target or measure the paper on pointer movement.
export function watchPreviewIntent(toolbar:HTMLElement,button:HTMLButtonElement,prepare:()=>void){
  let near=false;
  toolbar.addEventListener('pointermove',event=>{
    if(event.pointerType!=='mouse'||event.buttons)return;
    const target=(event.target as Element).closest('button');
    let inside=target===button;
    if(!target){
      const box=button.getBoundingClientRect();
      const margin=12;
      inside=box.width>0&&box.height>0&&
        event.clientX>=box.left-margin&&event.clientX<=box.right+margin&&
        event.clientY>=box.top-margin&&event.clientY<=box.bottom+margin;
    }
    if(inside&&!near)prepare();
    near=inside;
  },{passive:true});
  toolbar.addEventListener('pointerleave',()=>{near=false;});
  button.addEventListener('focus',prepare);
}

// A tab remembers only a successful personal Preview, never the document.
// This hint gates idle downloads only. Intent and explicit opens stay independent.
export class PreviewSession {
  private readonly key?:string;
  private seen=false;

  constructor(account?:string){
    if(!account)return;
    const key='flowdoc:preview-opened:'+account;
    try{
      this.seen=window.sessionStorage.getItem(key)==='1';
      this.key=key;
    }catch{/* Storage disabled. Skip speculative downloads. */}
  }

  opened(){
    if(!this.key||this.seen)return;
    try{
      window.sessionStorage.setItem(this.key,'1');
      this.seen=true;
    }catch{/* Preview is still usable when the tab cannot store the hint. */}
  }

  prefetchWhenIdle(files:readonly string[],eligible:()=>boolean){
    if(this.seen)prefetchPreviewWhenIdle(files,eligible);
  }
}

// The browser owns the bytes. Don't import, parse or instantiate anything
// before intent, and never hold the editor open waiting for an idle slot.
export function prefetchPreviewWhenIdle(files:readonly string[],eligible:()=>boolean){
  if(!window.requestIdleCallback||document.hidden)return;
  const connection=(navigator as Navigator&{connection?:{saveData?:boolean;effectiveType?:string}}).connection;
  if(connection?.saveData||connection?.effectiveType?.endsWith('2g'))return;
  window.requestAnimationFrame(()=>window.requestIdleCallback(()=>{
    if(document.hidden||!eligible())return;
    for(const href of files){
      const link=document.createElement('link');
      if(!link.relList.supports('prefetch'))return;
      link.rel='prefetch';
      link.href=href;
      link.fetchPriority='low';
      link.onload=link.onerror=()=>link.remove();
      document.head.append(link);
    }
  }));
}
