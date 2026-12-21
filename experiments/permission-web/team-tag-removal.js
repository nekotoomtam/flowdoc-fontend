const labels={list:'เห็นในคลัง',read:'เปิดอ่าน',edit:'แก้ร่าง',versions:'ดูรุ่น',review:'ตรวจร่าง',publish:'เผยแพร่',pin:'เลือกรุ่นให้ API'};

export async function showTeamTags({open,content,status,button,displayName,expectedCustomer}){
  open('แท็กที่ทีมมอบ');
  async function roster(message=''){
    content.replaceChildren();
    const r=await fetch('/management/assigned-tags');
    if(!r.ok){status.textContent='คุณไม่มีสิทธิ์จัดการแท็กของทีมแล้ว';return;}
    const {provider,customer,items}=await r.json();
    if(customer!==expectedCustomer){status.textContent='พื้นที่ทำงานเปลี่ยนไป กรุณาเปิดหน้านี้ใหม่';return;}
    status.textContent=message;
    const heading=document.createElement('h3');heading.textContent='ทีม '+provider+' · '+(displayName||customer);
    content.append(heading);
    if(!items.length)content.append('ยังไม่มีแท็กที่คุณถอนได้');
    for(const {actor,tag} of items){
      const row=document.createElement('div');row.className='member-row';
      const label=document.createElement('strong');label.textContent=actor+' · '+(tag==='reviewer'?'ผู้ตรวจ':tag);
      row.append(label,button('ดูผลก่อนถอน',()=>run(()=>preview(actor,tag,customer))));
      content.append(row);
    }
  }
  async function preview(actor,tag,company,message=''){
    const endpoint='/management/members/'+encodeURIComponent(actor)+'/tags/'+encodeURIComponent(tag);
    const r=await fetch(endpoint);
    if(!r.ok){await roster('สิทธิ์หรือแท็กเปลี่ยนแล้ว กรุณาเลือกรายการใหม่');return;}
    const {impactToken,groups}=await r.json();
    const wrap=document.createElement('section');
    const heading=document.createElement('h3');heading.textContent='หากถอนแท็ก'+(tag==='reviewer'?'ผู้ตรวจ':tag)+' จาก '+actor+' ใน '+(displayName||company);
    wrap.append(heading);
    function group(label,items,hidden){
      const block=document.createElement('p');block.textContent=label+' '+(items.length+hidden)+' โครง';wrap.append(block);
      for(const {name,actions} of items){const line=document.createElement('p');line.textContent=name+' · '+actions.map(a=>labels[a]??a).join(', ');wrap.append(line);}
      if(hidden){const line=document.createElement('small');line.textContent='รวม '+hidden+' โครงที่คุณไม่มีสิทธิ์เห็นชื่อ';wrap.append(line);}
    }
    group('เสียสิทธิ์',groups.lost,groups.hiddenLostCount);
    group('ยังมีสิทธิ์จากทางอื่น',groups.retained,groups.hiddenRetainedCount);
    const back=button('กลับไปที่รายชื่อ',()=>run(()=>roster()));
    const confirm=button('ยืนยันถอนแท็กทีม',()=>run(async()=>{
      confirm.disabled=true;
      try{
        const result=await fetch(endpoint,{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({impactToken})});
        if(result.status===409){await preview(actor,tag,company,'สิทธิ์เปลี่ยนแล้ว กรุณาดูผลล่าสุดก่อนยืนยัน');return;}
        if(!result.ok){await roster('ถอนแท็กไม่ได้ กรุณาตรวจสิทธิ์อีกครั้ง');return;}
        await roster('ถอนแท็กของทีมจาก '+actor+' แล้ว');
      }finally{confirm.disabled=false;}
    }));
    wrap.append(back,confirm);content.replaceChildren(wrap);status.textContent=message;back.focus();
  }
  async function run(action){try{await action();}catch{status.textContent='ติดต่อระบบไม่ได้ กรุณาเปิดรายการใหม่เพื่อตรวจสถานะ';}}
  await run(()=>roster());
}
