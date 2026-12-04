export function offboardingControl({company,base,person,team,title,content,status,button,back,permissionName,tagName}){
  const target=person?.login??team.provider;
  const action=team?'ยุติการมอบหมายทีม':person.accepted?'สิ้นสุดสมาชิกภาพ':'ยกเลิกคำเชิญ';
  const label=action+' '+target;
  const path=base+'/offboarding/'+(team?'teams/':'members/')+encodeURIComponent(target);
  const text=(tag,value,classes='')=>{
    const item=document.createElement(tag);
    item.textContent=value;
    item.className=classes;
    return item;
  };
  return button(label,()=>{
    title.textContent=label;
    status.textContent='';
    const view=text('section','','workspace-offboarding');
    const impact=text('div','','workspace-offboard-impact');
    const aside=(heading,detail,classes='')=>{
      const box=text('aside','',classes);
      box.append(text('h3',heading),text('p',detail));
      impact.append(box);
      return box;
    };
    const cancel=button('ยกเลิก',back);
    let confirmedMember;
    const confirm=button('ยืนยัน'+label,async()=>{
      if(!team&&!confirmedMember)return;
      cancel.disabled=confirm.disabled=true;
      try{
        const response=await fetch(path,{
          method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify(team?{confirm:target}:{
            membershipId:confirmedMember.membershipId,accepted:confirmedMember.accepted
          })
        });
        if(!view.isConnected)return;
        if(response.ok||[403,404,409].includes(response.status)){
          await back();
          status.textContent=response.ok?label+' แล้ว':response.status===403?'สิทธิ์จัดการเปลี่ยนไป':'สถานะสมาชิกเปลี่ยนไป กรุณาตรวจรายชื่อล่าสุด';
          return;
        }
        status.textContent='ตรวจสอบผลไม่ได้ กรุณากลับไปตรวจรายชื่อ';
      }catch{if(view.isConnected)status.textContent='ติดต่อระบบไม่ได้ กรุณากลับไปตรวจรายชื่อ';}
      finally{cancel.disabled=false;}
    });
    confirm.classList.add('offboard-confirm');
    const controls=text('div','','workspace-offboard-actions');
    controls.append(cancel,confirm);view.append(impact,controls);
    content.replaceChildren(view);cancel.focus();

    async function loadImpact(){
      confirmedMember=undefined;
      confirm.disabled=true;
      const pending=text('p','กำลังตรวจสิทธิ์ที่จะถอน…');
      pending.setAttribute('role','status');
      impact.replaceChildren(pending);
      const response=await fetch(path+'/impact').catch(()=>undefined);
      const result=response?.ok?await response.json().catch(()=>undefined):undefined;
      if(!view.isConnected)return;
      impact.replaceChildren();
      if(!result){
        const error=text('p',response?.status===403?'คุณไม่มีสิทธิ์ดูผลการถอนสมาชิก':'ตรวจผลการถอนสมาชิกไม่ได้');
        error.setAttribute('role','status');impact.append(error,button('ลองตรวจอีกครั้ง',loadImpact));
        return;
      }
      const {member,direct,remainingTeams}=result;
      if(member.isOwner||member.membershipId!==person.membershipId||member.accepted!==person.accepted){
        impact.append(text('p','สถานะสมาชิกเปลี่ยนไป กรุณากลับไปตรวจรายชื่อล่าสุด'));
        return;
      }
      if(member.accepted){
        const tagLabel=tag=>tagName?.(tag)?.trim()||tag;
        const directFlags=direct.tags.map(tagLabel);
        for(const tag of direct.managedTags??[])directFlags.push('จัดการแท็ก '+tagLabel(tag));
        if(direct.canInvite)directFlags.push('เชิญสมาชิก');
        aside('สิทธิ์ที่ถอน',directFlags.length?'สมาชิกภาพและ '+directFlags.join(' · '):'สมาชิกภาพที่ '+company+' มอบให้โดยตรง');
      }else{
        aside('คำเชิญที่ยกเลิก',target+' จะรับคำเชิญเดิมของ '+company+' ไม่ได้');
      }
      if(remainingTeams.length){
        const warning=aside('สิทธิ์ที่ยังมาจากทีม','บัญชีนี้ยังเข้าถึงบางส่วนผ่านทีมต่อไปนี้','offboard-warning');
        const list=text('ul','');
        for(const source of remainingTeams){
          const capabilities=source.actions.map(id=>id==='docs.read'?'เปิดคู่มือ API':permissionName?.(id)??id).join(' · ');
          const access=[source.documentCount?source.documentCount+' โครง':'',capabilities].filter(Boolean).join(' · ');
          const line=text('li',source.displayName+(access?' · '+access:''));
          list.append(line);
        }
        warning.append(list);
      }else{
        aside('สิทธิ์จากทีม','บัญชีนี้ไม่มีสิทธิ์จากทีมที่จะเหลือใน '+company);
      }
      confirmedMember=member;
      confirm.disabled=false;
    }
    if(team){
      aside('สิทธิ์ที่ถอน','สมาชิกทุกคนของทีม '+target+' จะเสียสิทธิ์ที่มาจากทีมนี้ใน '+company);
      aside('สิทธิ์ที่ยังใช้ได้','สมาชิกยังใช้สิทธิ์ที่ได้รับโดยตรงจาก '+company+' ได้');
    }else void loadImpact();
  });
}
