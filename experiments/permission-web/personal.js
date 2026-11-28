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
    document.querySelector('.topbar').append(logout);
    document.querySelector('#cards').addEventListener('click',e=>{
      const open=e.target.closest('.card-open');if(!open)return;
      const edit=Array.from(open.closest('article').querySelectorAll('button')).find(b=>b.textContent==='แก้ไข');
      if(edit&&!edit.disabled){e.stopPropagation();edit.click();}
    },true);
  }
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
