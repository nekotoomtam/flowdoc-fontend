const el=id=>document.getElementById(id);
const labels={Lead:'หัวหน้าทีม P',May:'เมย์',reviewer:'ผู้ตรวจ',publisher:'ผู้เผยแพร่',view:'ดูโครง',review:'ตรวจร่าง',publish:'เผยแพร่',edit:'แก้ร่าง'};
const label=value=>labels[value]??value;
function signedOut(){
  el('team').hidden=true;el('logout').hidden=true;el('loginPanel').hidden=false;
  el('list').replaceChildren();el('member').replaceChildren();el('tags').replaceChildren();el('grant').hidden=true;
}
async function refresh(){
  const r=await fetch('/team');
  if(r.status===401){signedOut();return;}
  if(!r.ok)throw Error();
  const {me,members,tags}=await r.json();
  el('loginPanel').hidden=true;el('team').hidden=false;el('logout').hidden=false;
  el('context').textContent=label(me.actor)+' · บริษัท '+me.provider+' ดูแลบริษัท '+me.customer;
  el('title').textContent=me.manager?'สมาชิกและสิทธิในบริษัท '+me.customer:'สิทธิของฉัน';
  el('list').replaceChildren();el('member').replaceChildren();el('tags').replaceChildren();
  for(const m of members){
    const card=document.createElement('article');
    for(const [kind,text] of [['strong',label(m.actor)],['p','แท็กที่ได้รับ · '+(m.tags.map(label).join(', ')||'ยังไม่มี')],['p','ทำได้ · '+(m.actions.map(label).join(', ')||'ยังไม่ได้รับสิทธิ')]]){
      const node=document.createElement(kind);node.textContent=text;card.append(node);
    }
    el('list').append(card);el('member').add(new Option(label(m.actor),m.actor));
  }
  for(const t of tags){const opt=new Option(label(t.tag)+(t.allowed?'':' · เกินสิทธิที่มอบได้'),t.tag);opt.disabled=!t.allowed;el('tags').add(opt);}
  el('tags').value=tags.find(t=>t.allowed)?.tag??'';
  el('give').disabled=!el('tags').value;el('grant').hidden=!me.manager;
}
const tell=text=>el('message').textContent=text;
el('loginForm').onsubmit=async e=>{
  e.preventDefault();const f=e.currentTarget;
  try{const r=await fetch('/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(f)))});
    if(!r.ok){tell(r.status===429?'ลองเข้าสู่ระบบใหม่ในอีกหนึ่งนาที':'เข้าสู่ระบบไม่สำเร็จ');return;}
    f.reset();tell('');await refresh();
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
