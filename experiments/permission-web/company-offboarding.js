export function offboardingControl({company,base,person,team,title,content,status,button,back}){
  const target=person?.login??team.provider;
  const action=team?'ยุติการมอบหมายทีม':person.accepted?'สิ้นสุดสมาชิกภาพ':'ยกเลิกคำเชิญ';
  const label=action+' '+target;
  const control=button(label,()=>{
    title.textContent=label+'?';
    const text=document.createElement('p');
    text.textContent=team?'สมาชิกทุกคนของทีม '+target+' จะเสียสิทธิ์ที่มาจากทีมนี้ในพื้นที่ '+company+' สิทธิ์ที่พื้นที่มอบโดยตรงยังคงอยู่':
      person.accepted?'ถอนสมาชิกและแท็กที่พื้นที่ '+company+' มอบให้ '+target+' โดยตรง สิทธิ์จากทีมที่ได้รับมอบหมายยังใช้ได้':'บัญชี '+target+' จะรับคำเชิญเดิมเข้าพื้นที่ทำงาน '+company+' ไม่ได้';
    const cancel=button('ยกเลิก',back);
    const confirm=button('ยืนยัน'+label,async()=>{
      cancel.disabled=confirm.disabled=true;
      try{
        const response=await fetch(base+'/offboarding/'+(team?'teams/':'members/')+encodeURIComponent(target),{
          method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify(team?{confirm:target}:{membershipId:person.membershipId,accepted:person.accepted})
        });
        await back();
        status.textContent=response.ok?label+' แล้ว':response.status===403?'สิทธิ์จัดการเปลี่ยนไป':response.status===409?'สถานะเปลี่ยนไป ตรวจรายชื่อล่าสุดก่อนยืนยันอีกครั้ง':'ตรวจสอบสถานะล่าสุดในรายชื่อ';
      }catch{status.textContent='ติดต่อระบบไม่ได้ กรุณากลับไปตรวจรายชื่ออีกครั้ง';}
      finally{cancel.disabled=confirm.disabled=false;}
    });
    content.replaceChildren(text,cancel,confirm);cancel.focus();
  });
  return control;
}
