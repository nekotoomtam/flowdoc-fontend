export type CoverEdition = {kind:'draft'|'published'; number:number};

type Cover = {
  card:HTMLElement;
  surface:HTMLElement;
  url:string;
  edition:CoverEdition;
  frame?:HTMLIFrameElement;
  timer?:number;
};

export function libraryCardCovers(gallery:HTMLElement){
  const covers=new Map<Element,Cover>();
  const visible=new Set<Cover>();
  let loading=0;
  const showsCovers=()=>gallery.dataset.view==='grid'||gallery.dataset.view==='list';

  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries){
      const cover=covers.get(entry.target);
      if(!cover)continue;
      if(entry.isIntersecting)visible.add(cover);
      else{
        visible.delete(cover);
        discard(cover);
      }
    }
    loadVisible();
  },{rootMargin:'100px 0px'});

  function finish(cover:Cover,ready:boolean){
    if(cover.timer===undefined)return;
    window.clearTimeout(cover.timer);
    cover.timer=undefined;
    loading--;
    cover.card.dataset.coverState=ready?'ready':'unavailable';
    if(!ready){
      cover.frame?.remove();
      cover.frame=undefined;
    }
    loadVisible();
  }

  function discard(cover:Cover){
    if(cover.timer!==undefined){
      window.clearTimeout(cover.timer);
      cover.timer=undefined;
      loading--;
    }
    cover.frame?.remove();
    cover.frame=undefined;
    delete cover.card.dataset.coverState;
  }

  function loadVisible(){
    if(!showsCovers())return;
    for(const cover of visible){
      if(loading>=2)break;
      if(!cover.card.isConnected||cover.frame||cover.card.dataset.coverState==='unavailable')continue;
      const frame=document.createElement('iframe');
      frame.className='library-card-cover';
      frame.title='ภาพหน้าแรกของโครงเอกสาร';
      frame.tabIndex=-1;
      frame.inert=true;
      frame.setAttribute('aria-hidden','true');
      frame.addEventListener('load',()=>{
        if(cover.frame===frame&&!frame.contentDocument?.querySelector('#paper'))finish(cover,false);
      },{once:true});
      cover.card.dataset.coverState='loading';
      cover.frame=frame;
      cover.timer=window.setTimeout(()=>finish(cover,false),15000);
      loading++;
      frame.src=cover.url;
      cover.surface.append(frame);
    }
  }

  window.addEventListener('message',event=>{
    if(event.origin!==location.origin)return;
    const result=event.data;
    if(result?.type!=='flowdoc-paper-ready'&&result?.type!=='flowdoc-paper-failed')return;
    for(const cover of visible){
      if(!cover.frame?.contentWindow||cover.frame.contentWindow!==event.source)continue;
      finish(cover,result.type==='flowdoc-paper-ready'&&result.revision===cover.edition.number);
      break;
    }
  });

  new MutationObserver(()=>{
    if(showsCovers()){
      for(const cover of covers.values())observer.observe(cover.card);
      return;
    }
    observer.disconnect();visible.clear();
    for(const cover of covers.values())discard(cover);
  }).observe(gallery,{attributes:true,attributeFilter:['data-view']});

  return {
    reset(){
      observer.disconnect();visible.clear();
      for(const cover of covers.values())discard(cover);
      covers.clear();
    },
    add(card:HTMLElement,surface:HTMLElement,templateId:string,company:string|null,edition:CoverEdition){
      const params=new URLSearchParams({id:templateId,view:'paper',fit:'page',cover:'1'});
      if(company)params.set('company',company);
      if(edition.kind==='published')params.set('version',String(edition.number));
      covers.set(card,{card,surface,url:'/phase1-editor.html?'+params,edition});
      if(showsCovers())observer.observe(card);
    },
  };
}
