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
    document.querySelector('.badge').textContent='พื้นที่ส่วนตัว · '+user.login;
    document.querySelector('.hero p').textContent='สร้างและเปิดโครงเอกสารในบัญชีของคุณ';
    document.querySelector('#import-pdf').hidden=true;
    const logout=document.createElement('button');logout.textContent='ออกจากระบบ';
    logout.onclick=async()=>{const r=await fetch('/logout',{method:'POST'});if(r.ok||r.status===401)location.replace('/');};
    mountLibrarySidebar(logout);
    document.querySelector('#cards').addEventListener('click',e=>{
      const open=e.target.closest('.card-open');if(!open)return;
      const edit=Array.from(open.closest('article').querySelectorAll('button')).find(b=>b.textContent==='แก้ไข');
      if(edit&&!edit.disabled){e.stopPropagation();edit.click();}
    },true);
  }
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});


function mountLibrarySidebar(logout){
  const header=document.querySelector('.topbar');
  const badge=header.querySelector('.badge');
  const toggle=document.createElement('button');
  toggle.type='button';
  toggle.className='library-menu-toggle';
  toggle.textContent='เมนู';
  toggle.setAttribute('aria-controls','library-sidebar-links');
  header.append(toggle);

  const sidebar=document.createElement('aside');
  sidebar.id='library-sidebar';
  const nav=document.createElement('nav');
  nav.setAttribute('aria-label','เมนูพื้นที่ทำงาน');
  const catalog=document.createElement('a');
  catalog.href=library;
  catalog.setAttribute('aria-current','page');
  catalog.textContent='โครงเอกสาร';
  nav.append(catalog);
  const links=document.createElement('div');
  links.id='library-sidebar-links';
  links.append(badge,nav,logout);
  sidebar.append(header,links);

  const main=document.querySelector('main');
  const layout=document.createElement('div');
  layout.className='personal-library-layout';
  main.before(layout);
  layout.append(sidebar,main);
  const styles=document.createElement('style');
  styles.textContent=`
    .personal-library-layout{display:grid;grid-template-columns:clamp(190px,17vw,252px) minmax(0,1fr);min-height:100dvh}
    .personal-library-layout>main{min-width:0;width:100%;box-sizing:border-box;margin:0 auto;padding:clamp(20px,3vw,48px)}
    #library-sidebar{display:flex;flex-direction:column;position:sticky;top:0;height:100dvh;box-sizing:border-box;align-self:start;background:var(--surface,#fff);border-right:1px solid var(--line,#cbd9d1);overflow-y:auto}
    #library-sidebar .topbar{height:auto;padding:18px 20px;flex:none}
    #library-sidebar-links{flex:1;display:flex;flex-direction:column;gap:20px;padding:22px 16px}
    #library-sidebar-links[hidden]{display:none}
    #library-sidebar .badge{align-self:flex-start;color:var(--ink,#163931);border:0;padding:0 10px;font-weight:600}
    #library-sidebar nav a{display:block;padding:10px 14px;border-radius:8px;background:var(--selection,#deeee5);color:var(--action,#175747);text-decoration:none;font-weight:bold}
    #library-sidebar-links>button{margin-top:auto;text-align:start}
    .library-menu-toggle{display:none}
    @media(max-width:720px){
      .personal-library-layout{display:block;min-height:0}
      .library-menu-toggle{display:block}
      #library-sidebar{position:static;height:auto;border:0;border-bottom:1px solid var(--line)}
      #library-sidebar-links>button{align-self:flex-start}
      .personal-library-layout>main{padding:16px}
    }`;
  document.head.append(styles);
  const narrow=matchMedia('(max-width:720px)');
  function setOpen(open){
    links.hidden=!open;
    toggle.setAttribute('aria-expanded',String(open));
  }
  toggle.onclick=()=>setOpen(links.hidden);
  narrow.addEventListener('change',()=>setOpen(!narrow.matches));
  sidebar.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&narrow.matches){setOpen(false);toggle.focus();}
  });
  setOpen(!narrow.matches);
}
