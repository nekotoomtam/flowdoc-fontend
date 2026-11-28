const library='/library.html?phase1=1';
if(location.pathname==='/'){
  if((await fetch('/api/personal/me')).ok)location.replace(library);
  document.querySelector('form').onsubmit=async e=>{
    e.preventDefault();
    const r=await fetch('/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});
    if(r.ok)location.replace(library);
    else document.querySelector('[role=status]').textContent=r.status===429?'กรุณาลองใหม่อีกครั้งในหนึ่งนาที':'เข้าสู่ระบบไม่สำเร็จ';
  };
}else if(location.pathname==='/library.html'){
  if(!location.search.includes('phase1=1'))location.replace(library);
  const me=await fetch('/api/personal/me');
  if(!me.ok)location.replace('/');
  else{
    const user=await me.json();
    prepareCatalog();
    const logout=document.createElement('button');logout.textContent='ออกจากระบบ';
    logout.onclick=async()=>{const r=await fetch('/logout',{method:'POST'});if(r.ok||r.status===401)location.replace('/');};
    mountLibrarySidebar(logout,user.login);
    document.querySelector('#cards').addEventListener('click',e=>{
      const open=e.target.closest('.card-open');if(!open)return;
      const edit=Array.from(open.closest('article').querySelectorAll('button')).find(b=>b.textContent==='แก้ไข');
      if(edit&&!edit.disabled){e.stopPropagation();edit.click();}
    },true);
  }
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});


function prepareCatalog(){
  const hero=document.querySelector('.hero');
  const heading=hero.querySelector('h1');
  heading.textContent='โครงเอกสาร';
  heading.id='personal-library-title';
  hero.querySelector('p').remove();
  const create=document.querySelector('#create-draft');
  create.textContent='＋ สร้างโครงเอกสาร';
  hero.append(create);
  const toolbar=document.querySelector('.toolbar');
  toolbar.parentElement.setAttribute('aria-labelledby',heading.id);
  const search=document.querySelector('#search');
  search.placeholder='ค้นหาโครงเอกสาร';
  search.setAttribute('aria-label',search.placeholder);
  toolbar.replaceChildren(search,document.querySelector('#count'),document.querySelector('#refresh'));
  const cards=document.querySelector('#cards');
  const status=document.querySelector('#status');
  function sync(){
    const empty=cards.querySelector('.empty');
    const first=Boolean(empty)&&!search.value.trim()&&!status.textContent.trim();
    toolbar.hidden=first;
    if(first&&!empty.querySelector('strong')){
      const title=document.createElement('strong'),hint=document.createElement('span');
      title.textContent='ยังไม่มีโครงเอกสาร';
      hint.textContent='เริ่มจากกระดาษเปล่า แล้วกลับมาแก้ต่อได้ที่นี่';
      empty.replaceChildren(title,hint);
    }
    for(const card of cards.querySelectorAll('.card-open')){
      card.setAttribute('aria-label','เปิดโครงเอกสาร '+card.querySelector('.card-title').textContent);
    }
  }
  new MutationObserver(sync).observe(cards,{childList:true});
  new MutationObserver(sync).observe(status,{childList:true});
  sync();
}

function mountLibrarySidebar(logout,login){
  const header=document.querySelector('.topbar');
  const brand=header.querySelector('.brand');
  const workspace=header.querySelector('.badge');
  workspace.textContent='พื้นที่ส่วนตัว';
  const account=document.createElement('details'),summary=document.createElement('summary');
  account.className='library-account';
  summary.textContent='บัญชี '+login;
  account.append(summary,logout);
  document.addEventListener('click',e=>{if(!account.contains(e.target))account.open=false;});
  account.onkeydown=e=>{if(e.key==='Escape'){account.open=false;summary.focus();}};
  const toggle=document.createElement('button');
  toggle.type='button';toggle.textContent='เมนู';toggle.className='library-menu-toggle';
  toggle.setAttribute('aria-controls','library-sidebar');
  const brandRow=document.createElement('div');
  brandRow.className='library-brand-row';brandRow.append(brand,toggle);
  header.replaceChildren(brandRow,workspace,account);

  const sidebar=document.createElement('nav'),catalog=document.createElement('a');
  sidebar.id='library-sidebar';sidebar.setAttribute('aria-label','เมนูพื้นที่ทำงาน');
  catalog.href=library;catalog.textContent='โครงเอกสาร';catalog.setAttribute('aria-current','page');
  sidebar.append(catalog);
  const main=document.querySelector('main'),layout=document.createElement('div');
  layout.className='personal-library-layout';main.before(layout);layout.append(sidebar,main);
  const styles=document.createElement('style');
  styles.textContent=`
    .library-gallery{--rail:clamp(180px,16vw,240px)}
    .library-gallery>.topbar{display:grid;grid-template-columns:var(--rail) 1fr auto;height:62px;padding:0;gap:0}
    .library-brand-row{padding:0 20px;display:flex;align-items:center;gap:8px}
    .topbar .badge{justify-self:start;margin-left:clamp(18px,3vw,42px);border:0;padding:0}
    .library-account{position:relative;margin-right:clamp(16px,3vw,42px);z-index:2}
    .library-account summary{cursor:pointer;padding:8px}
    .library-account button{position:absolute;right:0;top:100%;white-space:nowrap;box-shadow:0 4px 14px #102e2720}
    .personal-library-layout{display:grid;grid-template-columns:var(--rail) minmax(0,1fr);min-height:calc(100dvh - 62px)}
    #library-sidebar{background:var(--surface);padding:20px 14px;border-right:1px solid var(--line)}
    #library-sidebar a{display:block;padding:10px 14px;border-radius:8px;background:var(--selection);color:var(--action);text-decoration:none;font-weight:bold}
    .personal-library-layout>main{min-width:0;width:100%;box-sizing:border-box;margin:0;padding:clamp(20px,3vw,42px)}
    .personal-library-layout .hero{display:flex;align-items:center;justify-content:space-between;flex-direction:row;gap:12px;margin:0 0 18px}
    .personal-library-layout h1{font-size:clamp(24px,2.5vw,38px);margin:0}
    .personal-library-layout .toolbar{display:flex;align-items:center;flex-direction:row;gap:8px;justify-content:flex-start}
    .personal-library-layout #refresh{margin-left:auto}
    .personal-library-layout .empty{display:grid;gap:6px;padding:clamp(32px,7vh,64px) 16px}
    .personal-library-layout .empty strong{color:var(--ink);font-size:20px}
    .personal-library-layout [hidden],.library-menu-toggle{display:none}
    @media(max-width:720px){
      .library-gallery>.topbar{grid-template-columns:auto 1fr auto}
      .library-brand-row{padding:0 8px;gap:6px}.topbar .badge{margin-left:6px;font-size:12px}.library-account{margin-right:4px}
      .library-menu-toggle{display:block;font-size:12px;padding:4px}
      .personal-library-layout{display:block}
      #library-sidebar{border-right:0;border-bottom:1px solid var(--line)}
      .personal-library-layout>main{padding:18px 12px}
      .personal-library-layout .toolbar input{max-width:55%}
    }`;
  document.head.append(styles);
  const narrow=matchMedia('(max-width:720px)');
  function setOpen(open){sidebar.hidden=!open;toggle.setAttribute('aria-expanded',String(open));}
  toggle.onclick=()=>setOpen(sidebar.hidden);
  narrow.addEventListener('change',()=>setOpen(!narrow.matches));
  sidebar.onkeydown=e=>{if(e.key==='Escape'&&narrow.matches){setOpen(false);toggle.focus();}};
  setOpen(!narrow.matches);
}
