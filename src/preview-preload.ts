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
