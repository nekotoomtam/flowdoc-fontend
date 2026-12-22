const actionNames={
  'api-key.iframe':'เปลี่ยนเว็บที่ฝัง Editor',
  'company.review-rules':'เปลี่ยนกติกาผู้ตรวจของพื้นที่ทำงาน','tag.assign':'มอบแท็กของพื้นที่','tag.remove':'ถอนแท็กของพื้นที่','tag.create':'สร้างแท็ก','tag.edit':'แก้สิทธิ์ในแท็ก','tag.delete':'ลบแท็ก',
  'team.assign':'มอบแท็กผ่านทีม','team.remove':'ถอนแท็กผ่านทีม','team-tag.edit':'แก้สิทธิ์ในแท็กทีม',
  'invitation.create':'เชิญสมาชิกเข้าพื้นที่ทำงาน','invitation.accept':'ตอบรับคำเชิญ','invitation.cancel':'ยกเลิกคำเชิญ',
  'review-policy':'เปลี่ยนกติกาการเผยแพร่','member.offboard':'นำสมาชิกออกจากพื้นที่','team.end':'ยุติการดูแลผ่านทีม'
};
const permissions={list:'ดูรายการ',read:'เปิดอ่าน',edit:'แก้ร่าง',versions:'ดูรุ่น',review:'ตรวจร่าง',publish:'เผยแพร่',create:'สร้างโครง',view:'เปิดดู',creator:'สิทธิ์ผู้สร้าง'};
function element(tag,text){
  const el=document.createElement(tag);if(text)el.textContent=text;return el;
}
function factsTitle(row){
  const capability=permissions[row.capability]||row.capability;
  switch(row.kind){
    case 'iframeOrigins':return row.value==='open'?'แบบเปิด · ระบุเว็บเมื่อขอลิงก์':'แบบปิด · '+(row.origins.join(' · ')||'ไม่อนุญาตเว็บไซต์');
    case 'independentReview':return row.value?'ผู้ตรวจต้องเป็นคนละคนกับผู้ร่วมแก้ร่าง':'ผู้ร่วมแก้ร่างตรวจเองได้';
    case 'member':return row.value==='pending'?'คำเชิญเข้าพื้นที่ทำงาน':'สมาชิกพื้นที่';
    case 'assignment':return row.value==='direct'?'สมาชิกถือแท็กของพื้นที่':'สมาชิกถือแท็กทีม';
    case 'tag':return 'แท็กที่กำหนดในพื้นที่';
    case 'rule':return capability+' · '+(row.value==='all'?'ทุกโครง':'โครงที่เลือก');
    case 'path':return capability+' · '+(row.value==='team'?'จากทีม':'จากพื้นที่');
    case 'creator':return 'กลับมาแก้โครงที่ตนสร้าง';
    case 'create':return 'สร้างโครงในพื้นที่';
    case 'delegation':return 'พื้นที่มอบให้ทีม · '+capability;
    case 'teamRule':return 'สิทธิ์ของแท็กทีม · '+capability;
    case 'reviewPolicy':return row.value==='required'?'ต้องตรวจร่างล่าสุดก่อนเผยแพร่':'เผยแพร่ได้เลย';
    default:return capability||row.kind;
  }
}
export async function showHistory(content,base){
  const view=element('section'),filters=element('div'),list=element('div'),status=element('p');
  filters.className='access-selectors';list.className='permission-history';
  status.setAttribute('aria-live','polite');content.replaceChildren(view);view.append(filters,status,list);
  const endpoint=base+'/permission-history';let generation=0;
  function selector(label,defaultLabel){
    const field=element('label',label),select=element('select');
    select.setAttribute('aria-label',label);select.add(new Option(defaultLabel,''));
    field.append(select);filters.append(field);select.onchange=()=>load();return select;
  }
  const member=selector('สมาชิกที่ได้รับผล','ทุกคน'),doc=selector('โครงเอกสาร','ทุกโครง');
  view.className='member-access';
  const response=await fetch(endpoint+'/filters').catch(()=>null);
  if(!view.isConnected)return;
  if(!response?.ok){status.textContent=response?.status===403?'คุณไม่มีสิทธิ์ดูประวัติของพื้นที่ทำงานนี้':'อ่านตัวกรองประวัติไม่ได้';return;}
  const {members,docs}=await response.json();
  for(const name of members)member.add(new Option(name,name));
  for(const {id,name} of docs)doc.add(new Option(name,id));
  function actionRow(event){
    const row=element('details'),summary=element('summary'),action=actionNames[event.action]||event.action;
    const target=[event.subject.keyName,event.subject.login,event.subject.tag,event.subject.issuer].filter(Boolean).join(' · ');
    const docName=event.action==='review-policy'?event.subject.documents[0]?.name:null;
    summary.append(element('strong',action+' · '+(docName||target||event.actor)),
      element('small',new Intl.DateTimeFormat('th-TH',{dateStyle:'medium',timeStyle:'medium'}).format(new Date(event.changedAt))+' · โดย '+event.actor));
    row.append(summary);
    let fetching=false;
    row.ontoggle=async()=>{
      if(!row.open||row.children.length>1||fetching)return;fetching=true;
      const r=await fetch(endpoint+'/'+encodeURIComponent(event.id)).catch(()=>null);fetching=false;
      if(!row.isConnected)return;
      if(!r?.ok){const msg=element('p','อ่านรายละเอียดไม่ได้');row.append(msg);return;}
      const detail=await r.json(),changes=element('div');changes.className='audit-changes';
      for(const [title,facts] of [['ก่อนเปลี่ยน · รายการที่นำออก',detail.before],['หลังเปลี่ยน · รายการที่เพิ่ม',detail.after]]){
        const group=element('section'),ul=element('ul');group.append(element('h4',title),ul);
        if(!facts.length)ul.append(element('li','ไม่มี'));
        for(const fact of facts){
          const tag=({viewer:'ดูอย่างเดียว',reviewer:'ผู้ตรวจ'})[fact.tag]??fact.tag;
          const context=[fact.login,tag,fact.issuer,fact.document_name].filter(Boolean);
          ul.append(element('li',[factsTitle(fact),...context].join(' · ')));
        }
        changes.append(group);
      }
      row.append(changes);
    };
    return row;
  }
  async function load(before){
    const pass=++generation,query=new URLSearchParams();
    if(member.value)query.set('login',member.value);if(doc.value)query.set('documentId',doc.value);if(before)query.set('before',before);
    if(!before)list.replaceChildren();
    status.textContent='กำลังอ่านประวัติ…';
    const r=await fetch(endpoint+'?'+query).catch(()=>null);
    if(pass!==generation||!view.isConnected)return;
    if(!r?.ok){status.textContent='อ่านประวัติไม่ได้';return;}
    const {events,next}=await r.json();
    if(pass!==generation||!view.isConnected)return;
    status.textContent=!events.length&&!before?'ยังไม่มีประวัติที่ตรงกับตัวเลือก':'';
    list.querySelector('[data-next]')?.remove();
    for(const event of events)list.append(actionRow(event));
    if(next){const more=element('button','ดูรายการก่อนหน้า');more.type='button';more.dataset.next='';more.onclick=()=>load(next);list.append(more);}
  }
  await load();
}
