const el=id=>document.getElementById(id);
const labels={Lead:'หัวหน้าทีม P',May:'เมย์',reviewer:'ผู้ตรวจ',publisher:'ผู้เผยแพร่',view:'ดูโครง',review:'ตรวจร่าง',publish:'เผยแพร่',edit:'แก้ร่าง'};
const label=value=>labels[value]??value;
let state;
function returnHome(){
  history.replaceState(null,'',location.pathname+'#home');
}
function signedOut(){
  state=null;
  history.replaceState(null,'',location.pathname);
  el('home').hidden=true;el('nav').hidden=true;
  document.title='เข้าสู่ระบบ · FlowDoc';
  el('team').hidden=true;el('logout').hidden=true;el('loginPanel').hidden=false;
  el('list').replaceChildren();el('member').replaceChildren();el('tags').replaceChildren();el('grant').hidden=true;
}
async function refresh(){
  const r=await fetch('/team');
  if(r.status===401){signedOut();return;}
  if(!r.ok)throw Error();
  state=await r.json();
  render();
}
function render(){
  if(!state)return;
  const {me,members,tags}=state;
  let page=location.hash.slice(1);
  if(!['self','home','team'].includes(page)||(page==='team'&&!me.manager)){
    returnHome();page='home';
  }
  el('impactLink').hidden=!state.impactEditor;
  const managing=page==='team';
  const self=members.find(m=>m.actor===me.actor);
  el('home').hidden=page!=='home';el('nav').hidden=false;
  el('teamLink').hidden=el('manageCard').hidden=!me.manager;
  for(const link of el('nav').querySelectorAll('a')){
    if(link.hash==='#'+page)link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  document.title=({home:'หน้าหลัก',self:'สิทธิของฉัน',team:'จัดการทีม'})[page]+' · FlowDoc';
  el('welcome').textContent='สวัสดี '+label(me.actor);
  el('company').textContent='บริษัท '+me.customer;
  el('provider').textContent='เข้าทำงานในนามบริษัท '+me.provider;
  el('selfSummary').textContent=self?.actions.length?self.actions.map(label).join(' · '):'ยังไม่ได้รับสิทธิงานเอกสารในบริษัทนี้';
  el('teamSummary').textContent='ดูสมาชิก '+members.length+' คน และมอบแท็ก';

  el('loginPanel').hidden=true;el('team').hidden=page==='home';el('logout').hidden=false;
  el('context').textContent=label(me.actor)+' · บริษัท '+me.provider+' ดูแลบริษัท '+me.customer;
  el('title').textContent=managing?'สมาชิกและสิทธิในบริษัท '+me.customer:'สิทธิของฉัน';
  el('list').replaceChildren();el('member').replaceChildren();el('tags').replaceChildren();
  for(const m of managing?members:members.filter(m=>m.actor===me.actor)){
    const card=document.createElement('article');
    for(const [kind,text] of [['strong',label(m.actor)],['p','แท็กที่ได้รับ · '+(m.tags.map(label).join(', ')||'ยังไม่มี')],['p','ทำได้ · '+(m.actions.map(label).join(', ')||'ยังไม่ได้รับสิทธิ')]]){
      const node=document.createElement(kind);node.textContent=text;card.append(node);
    }
    el('list').append(card);el('member').add(new Option(label(m.actor),m.actor));
  }
  for(const t of tags){const opt=new Option(label(t.tag)+(t.allowed?'':' · เกินสิทธิที่มอบได้'),t.tag);opt.disabled=!t.allowed;el('tags').add(opt);}
  el('tags').value=tags.find(t=>t.allowed)?.tag??'';
  el('give').disabled=!el('tags').value;el('grant').hidden=!managing;
}
const tell=text=>el('message').textContent=text;
el('loginForm').onsubmit=async e=>{
  e.preventDefault();const f=e.currentTarget;
  try{const r=await fetch('/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(f)))});
    if(!r.ok){tell(r.status===429?'ลองเข้าสู่ระบบใหม่ในอีกหนึ่งนาที':'เข้าสู่ระบบไม่สำเร็จ');return;}
    f.reset();tell('');returnHome();await refresh();
  }catch{tell('เชื่อมต่อ Service ไม่สำเร็จ');}
};
el('grant').onsubmit=async e=>{
  e.preventDefault();const who=el('member').value,tag=el('tags').value;
  try{const r=await fetch('/management/members/'+encodeURIComponent(who)+'/tags/'+encodeURIComponent(tag),{method:'PUT'});
    await refresh();tell(r.ok?'มอบแท็ก'+label(tag)+'ให้'+label(who)+'แล้ว':r.status===401?'กรุณาเข้าสู่ระบบใหม่':'มอบแท็กไม่ได้ กรุณาตรวจสิทธิของคุณ');
  }catch{tell('ตรวจผลการมอบแท็กไม่ได้ กรุณาโหลดหน้าใหม่');}
};
el('logout').onclick=async()=>{try{const r=await fetch('/logout',{method:'POST'});if(!r.ok&&r.status!==401)throw Error();signedOut();tell('ออกจากระบบแล้ว');}catch{tell('ออกจากระบบไม่สำเร็จ');}};
refresh().catch(()=>tell('โหลดข้อมูลไม่สำเร็จ กรุณาโหลดหน้าใหม่'));

window.addEventListener('hashchange',()=>{tell('');render();});
