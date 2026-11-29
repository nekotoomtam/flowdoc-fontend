const library='/library.html?phase1=1';
if(location.pathname==='/'){
  void fetch('/api/personal/me').then(r=>{if(r.ok)location.replace(library);}).catch(()=>{});
  document.querySelector('form').onsubmit=async e=>{
    e.preventDefault();
    const r=await fetch('/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});
    if(r.ok)location.replace(library);
    else document.querySelector('[role=status]').textContent=r.status===429?'กรุณาลองใหม่อีกครั้งในหนึ่งนาที':'เข้าสู่ระบบไม่สำเร็จ';
  };
}else if(location.pathname==='/library.html'){
  // The catalog module captures its DOM controls before the shell rearranges them.
  const mount=()=>mountCatalog().catch(()=>{
    const message=document.querySelector('#catalog-start p');
    if(message){const retry=document.createElement('button');retry.textContent='ลองอีกครั้ง';retry.onclick=()=>location.reload();message.replaceChildren('เปิดคลังไม่สำเร็จ ',retry);}
  });
  if(document.readyState==='complete')void mount();
  else window.addEventListener('DOMContentLoaded',mount,{once:true});
}
async function mountCatalog(){
  {
    const account=document.querySelector('meta[name="flowdoc-account"]');
    const user=account?{login:decodeURIComponent(account.content)}:await (await fetch('/api/personal/me')).json();
    prepareCatalog(user.login);
    const logout=document.createElement('button');logout.textContent='ออกจากระบบ';
    logout.onclick=async()=>{const r=await fetch('/logout',{method:'POST'});if(r.ok||r.status===401)location.replace('/');};
    const response=await fetch('/api/workspaces');
    if(response.status===401){location.replace('/');return;}
    if(!response.ok)throw Error('Workspaces unavailable');
    mountLibrarySidebar(logout,user.login,response.ok?(await response.json()).items:[]);
    const start=document.querySelector('#catalog-start');
    if(start && !document.documentElement.dataset.libraryRouteReady){
      if(location.hash)start.querySelector('p').textContent='กำลังเปิดรายละเอียดโครงเอกสาร…';
      window.addEventListener('flowdoc:library-route-ready',()=>start.remove(),{once:true});
    }else start?.remove();
    await mountInvitations();
    document.querySelector('#cards').addEventListener('click',e=>{
      const open=e.target.closest('.card-open');if(!open||new URLSearchParams(location.search).has('company'))return;
      const edit=Array.from(open.closest('article').querySelectorAll('button')).find(b=>b.textContent==='แก้ไข');
      if(edit&&!edit.disabled){e.stopPropagation();edit.click();}
    },true);
  }
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});

async function mountInvitations(){
  const header=document.querySelector('.topbar');
  const picker=document.querySelector('.current-workspace');
  const dialog=document.createElement('dialog');
  dialog.className='library-preferences';
  dialog.setAttribute('aria-labelledby','company-dialog-title');
  const title=document.createElement('h2');title.id='company-dialog-title';
  const content=document.createElement('div'),status=document.createElement('p');
  status.setAttribute('role','status');
  function button(label,action){
    const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=action;return b;
  }
  const panelHeader=document.createElement('header');
  const closePanel=button('×',()=>dialog.close());
  closePanel.setAttribute('aria-label','ปิด');closePanel.title='ปิด';
  panelHeader.append(title,closePanel);
  content.className='company-content';
  dialog.append(panelHeader,content,status);document.body.append(dialog);
  function open(label){
    title.textContent=label;content.replaceChildren();status.textContent='';
    picker.closest('details').open=false;dialog.classList.add('company-panel');dialog.showModal();
  }
  async function send(b,path,method,body){
    b.disabled=true;
    try{
      const r=await fetch(path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body??{})});
      if(!r.ok)throw Error(String(r.status));
      return r.status;
    }catch(error){
      status.textContent=error.message==='404'?'ไม่พบบัญชีหรือยังไม่ได้รับคำเชิญเข้าบริษัท':error.message==='403'?'คุณไม่มีสิทธิ์ทำรายการนี้':error.message==='409'?'ชื่อนี้ถูกใช้แล้ว กรุณาเลือกชื่อใหม่':error.message==='400'?'ตรวจชื่ออีกครั้ง ใช้ตัวอักษรหรือตัวเลข ความยาวไม่เกิน 80 ตัว':'ติดต่อ Service ไม่สำเร็จ';
      return false;
    }finally{b.disabled=false;}
  }
  const bell=button('การแจ้งเตือน',async()=>{
    open('การแจ้งเตือน');
    const r=await fetch('/api/invitations').catch(()=>null);
    if(!r?.ok){status.textContent='โหลดคำเชิญไม่ได้';return;}
    const {items}=await r.json();
    if(!items.length)status.textContent='ยังไม่มีคำเชิญรอรับ';
    for(const item of items){
      const row=document.createElement('p');
      row.append('บริษัท '+item.company+' เชิญคุณเข้าร่วมพื้นที่ ');
      const accept=button('รับคำเชิญ',async()=>{
        if(!await send(accept,'/api/invitations/'+encodeURIComponent(item.id)+'/accept','POST'))return;
        const link=document.createElement('a');
        link.href=library+'&company='+encodeURIComponent(item.company);link.textContent='ไปพื้นที่บริษัท '+item.company;
        row.replaceChildren('เข้าร่วมแล้ว · ',link);
        if(!Array.from(picker.querySelectorAll('a')).some(a=>a.href===link.href)){
          const entry=link.cloneNode(true);entry.textContent='บริษัท '+item.company;picker.insertBefore(entry,createSpace);
        }
        void updateCount();
      });
      row.append(accept);content.append(row);
    }
  });
  bell.className='notification-toggle';bell.setAttribute('aria-haspopup','dialog');header.append(bell);
  bell.setAttribute('aria-label','การแจ้งเตือน');bell.title='การแจ้งเตือน';bell.replaceChildren(icon('bell'));
  async function updateCount(){
    const r=await fetch('/api/invitations').catch(()=>null);
    if(!r?.ok)return;
    const n=(await r.json()).items.length;
    bell.replaceChildren(icon('bell'));if(n)bell.append(String(n));
    bell.title=n?'คำเชิญรอรับ '+n+' รายการ':'การแจ้งเตือน';
  }
  window.addEventListener('focus',updateCount);void updateCount();
  const createSpace=button('สร้างพื้นที่บริษัท',()=>{
    picker.closest('details').querySelector('summary').focus({preventScroll:true});
    open('สร้างพื้นที่บริษัท');
      const form=document.createElement('form'),label=document.createElement('label'),input=document.createElement('input');
      label.textContent='ชื่อบริษัท';input.required=true;input.maxLength=80;label.append(input);
      const submit=document.createElement('button');submit.className='primary';submit.textContent='สร้างและเข้าพื้นที่';
      form.append(label,submit);content.append(form);input.focus({preventScroll:true});
      form.onsubmit=async e=>{e.preventDefault();const name=input.value.trim().normalize('NFC');
        if(await send(submit,'/api/companies','POST',{name}))location.assign(library+'&company='+encodeURIComponent(name));
      };
  });
  createSpace.className='workspace-create';createSpace.prepend(icon('plus'));
  createSpace.setAttribute('aria-haspopup','dialog');picker.append(createSpace);
  const response=await fetch('/api/company-management').catch(()=>null);
  if(!response?.ok)return;
  const management=(await response.json()).items;
  const nav=document.createElement('div');nav.className='company-navigation';
  document.querySelector('#library-sidebar .library-settings').before(nav);
  function navItem(label,symbol,fn){
    const b=button(label,fn),text=document.createElement('span');text.textContent=label;b.replaceChildren(icon(symbol),text);
    b.title=label;b.setAttribute('aria-label',label);nav.append(b);
  }
  let teamCustomer;
  function showNavigation(){
    nav.replaceChildren();
    const company=new URLSearchParams(location.search).get('company');
    if(teamCustomer&&(!company||teamCustomer===company)){
      navItem('แท็กที่ทีมมอบ','list',async()=>{
        try{const {showTeamTags}=await import('/team-tag-removal.js');await showTeamTags({open,content,status,button});}
        catch{open('แท็กที่ทีมมอบ');status.textContent='โหลดรายการไม่ได้ กรุณาลองอีกครั้ง';}
      });
    }
    if(!company)return;
    const space=management.find(item=>item.company===company);
    if(!space)return;
    const sectionLabel=document.createElement('small');sectionLabel.textContent='จัดการบริษัท';nav.append(sectionLabel);
    const label='สมาชิกบริษัท '+space.company,base='/api/companies/'+encodeURIComponent(space.company);
        const tagName=tag=>({reviewer:'ผู้ตรวจ',viewer:'ดูอย่างเดียว'})[tag]??tag;
    const heading=(text)=>{const el=document.createElement('h3');el.textContent=text;return el;};
    function capabilityPreview(){
      const preview=document.createElement('figure');
      const image=document.createElement('img'),caption=document.createElement('figcaption'),place=document.createElement('strong'),purpose=document.createElement('p');
      caption.append(place,purpose);preview.append(caption,image);preview.hidden=true;
      const examples={
        list:['คลังโครงเอกสาร → รายการ','โครงที่อนุญาตจะแสดงชื่อในคลังและผลค้นหา การเปิดเนื้อหาใช้สิทธิ์เปิดอ่านแยกต่างหาก'],
        view:['Editor → อ่านอย่างเดียว','เมื่อมีเฉพาะสิทธิ์ดู ผู้รับแท็กเปิดอ่านโครงได้ ป้ายด้านบนระบุ “อ่านอย่างเดียว” และปุ่ม “บันทึกร่าง” จะกดไม่ได้'],
        review:['Editor → ยืนยันตรวจร่าง','กดปุ่มในกรอบเพื่อบันทึกว่าตรวจร่างรุ่นที่กำลังเปิดอยู่แล้ว']
      };
      function show(action,label){
        preview.hidden=false;
        const example=action==='read'?examples.view:Object.hasOwn(examples,action)?examples[action]:null;
        if(action==='create'){
          place.textContent='คลังบริษัท → สร้างโครงเอกสาร';purpose.textContent='สร้างโครงและกลับมาแก้ใบที่ตนสร้างได้ขณะถือสิทธิ์นี้';image.hidden=true;return;
        }
        place.textContent=example?example[0]:label;
        purpose.textContent=example?example[1]:'ยังไม่มีภาพตัวอย่างของความสามารถนี้';
        image.hidden=!example;
        if(example){image.alt='ตัวอย่างในชุดทดลอง · '+example[0];image.src='/library-covers/permission-'+(action==='read'?'view':action)+'.png';}
      }
      return {preview,show};
    }
    const accessLabels={list:'ดูรายการในคลัง',read:'เปิดอ่านโครง',edit:'แก้และบันทึกร่าง',versions:'ดูรุ่นที่เผยแพร่',review:'ยืนยันตรวจร่าง',publish:'เผยแพร่รุ่นเอกสาร',pin:'เลือกรุ่นที่ API ใช้'};
    function node(type,text,css){
      const element=document.createElement(type);
      if(text)element.textContent=text;
      if(css)element.className=css;
      return element;
    }
    function sourceText(source){
      if(source.kind==='owner')return 'เจ้าของบริษัท '+space.company;
      if(source.kind==='creator')return 'ผู้สร้างโครงที่ยังมีสิทธิ์สร้างในบริษัท';
      return tagName(source.tag)+' · '+(source.kind==='team'?'ทีม ':'บริษัท ')+source.issuer;
    }
    function companyImpactPanel(impact){
      const panel=node('section','','access-impact');
      panel.setAttribute('aria-label','ผลกระทบทั้งบริษัท');
      panel.append(heading('ผลกระทบทั้งบริษัท · '+impact.documentCount+' โครง'));
      const {groups,create}=impact;
      function group(label,docs,hidden){
        if(!docs.length&&!hidden)return;
        const section=node('div');
        section.append(node('strong',label));
        const list=node('ul');
        for(const d of docs){
          if(!d.remainingSources){
            list.append(node('li',d.name+' · '+d.actions.map(action=>accessLabels[action]??action).join(' · ')));
            continue;
          }
          const item=node('li',d.name),bySource=new Map();
          for(const action of d.actions){
            const label=[...new Set(d.remainingSources[action].map(source=>sourceText(source)+
              (source.via==='edit'&&action==='read'?' (จากสิทธิ์แก้ร่าง)':'')))].join(' / ');
            if(!bySource.has(label))bySource.set(label,[]);
            bySource.get(label).push(accessLabels[action]??action);
          }
          const details=node('ul');
          for(const [source,labels] of bySource)details.append(node('li',labels.join(' · ')+' — '+source));
          item.append(details);list.append(item);
        }
        if(hidden)list.append(node('li','อีก '+hidden+' โครงนอกคลังที่คุณเห็น'));
        section.append(list);panel.append(section);
      }
      group('จะเสียสิทธิ์',groups.lost,groups.hiddenLostCount);
      group('ยังมีสิทธิ์จากทางอื่น',groups.retained,groups.hiddenRetainedCount);
      if(groups.unchangedCount)panel.append(node('span','ไม่มีสิทธิ์ที่เปลี่ยน '+groups.unchangedCount+' โครง'));
      if(!impact.documentCount)panel.append(node('span','บริษัทยังไม่มีโครงเอกสาร'));
      if(create.before)panel.append(node('span',create.after?'ยังสร้างโครงใหม่ได้':'จะเสียสิทธิ์สร้างโครงใหม่'));
      return panel;
    }
    async function confirmDirectTag(login,tag,message=''){
      title.textContent='ตรวจผลก่อนถอนแท็ก';
      const box=node('section','','member-access');
      content.replaceChildren(button('‹ กลับไปที่รายชื่อ',roster),box);
      status.textContent=message||'กำลังตรวจสิทธิ์…';
      const path=base+'/members/'+encodeURIComponent(login)+'/tags/'+encodeURIComponent(tag);
      const res=await fetch(path+'/removal-impact').catch(()=>null);
      if(!box.isConnected)return;
      if(!res?.ok){status.textContent='อ่านผลกระทบไม่ได้ กรุณากลับไปตรวจรายชื่อ';return;}
      const result=await res.json();
      if(!box.isConnected)return;
      status.textContent=message;
      box.append(node('h3',login+' · '+tagName(tag)),companyImpactPanel(result));
      const confirm=button('ยืนยันถอนแท็ก'+tagName(tag),async()=>{
        confirm.disabled=true;
        const reply=await fetch(path,{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({impactToken:result.impactToken})}).catch(()=>null);
        if(!box.isConnected)return;
        if(reply?.status===409){await confirmDirectTag(login,tag,'สิทธิ์เปลี่ยนแล้ว กรุณาตรวจผลใหม่ก่อนยืนยัน');return;}
        if(!reply?.ok){status.textContent='ตรวจผลการถอนไม่ได้ กรุณากลับไปตรวจรายชื่อ';return;}
        await roster();status.textContent='ถอนแท็ก'+tagName(tag)+' จาก '+login+' แล้ว';
      });
      confirm.disabled=!result.impactToken;box.append(confirm);
    }
    async function inspectAccess(){
      title.textContent='ตรวจสิทธิ์รายโครง';
      status.textContent='';
      const view=node('section','','member-access');
      const back=button('‹ กลับไปที่รายชื่อ',roster);
      content.replaceChildren(back,view);
      view.textContent='กำลังอ่านสมาชิกและโครงเอกสาร…';
      const directory=await fetch(base+'/access-directory').catch(()=>null);
      if(!view.isConnected)return;
      if(!directory?.ok){view.textContent=directory?.status===403?'คุณไม่มีสิทธิ์ตรวจข้อมูลส่วนนี้':'อ่านรายชื่อและโครงเอกสารไม่ได้';return;}
      const {members,docs}=await directory.json();
      if(!members.length||!docs.length){
        view.textContent=members.length?'ยังไม่มีโครงเอกสารในบริษัทนี้':'ยังไม่มีสมาชิกที่ตรวจสิทธิ์ได้';
        return;
      }
      const fields=node('div','','access-selectors'),body=node('div','','access-body');
      function select(label,items,placeholder){
        const field=node('label',label),input=node('select');
        input.setAttribute('aria-label',label);input.add(new Option(placeholder,''));
        for(const [text,value] of items)input.add(new Option(text,value));
        field.append(input);fields.append(field);return input;
      }
      const member=select('สมาชิก',members.map(m=>[m.login,m.login]),'เลือกสมาชิก');
      const doc=select('โครงเอกสาร',docs.map(d=>[d.name,d.id]),'เลือกโครงเอกสาร');
      if(members.length===1)member.selectedIndex=1;
      if(docs.length===1)doc.selectedIndex=1;
      view.replaceChildren(fields,body);
      let request=0;
      let removal=null;
      function renderAction(row,was){
        const line=node('div','','access-row');
        const status=row.allowed?(was?'คงสิทธิ์':'ได้สิทธิ์'):(was?'เสียสิทธิ์':'ไม่มีสิทธิ์');
        line.dataset.allowed=String(row.allowed);
        line.append(node('strong',accessLabels[row.action]??row.action),node('span',status,'access-state'));
        const sources=[...new Set(row.sources.map(source=>sourceText(source)+(source.via==='edit'&&row.action==='read'?' (จากสิทธิ์แก้ร่าง)':'')))];
        if(sources.length){
          const caption=row.action==='review'&&!row.allowed?'มีแท็กตรวจ แต่ยังขาดสิทธิ์เปิดอ่าน · ':'';
          line.append(node('small',caption+sources.join(' / '),'access-sources'));
        }
        return line;
      }
      async function load(message=''){
        const token=++request;
        body.replaceChildren();
        if(!member.value||!doc.value)return;
        const memberLogin=member.value;
        const personPath=base+'/members/'+encodeURIComponent(memberLogin);
        const query=removal?'?'+new URLSearchParams({removeKind:removal.kind,issuer:removal.issuer,tag:removal.tag}):'';
        body.textContent='กำลังตรวจสิทธิ์…';
        const response=await fetch(personPath+'/document-access/'+encodeURIComponent(doc.value)+query).catch(()=>null);
        if(!view.isConnected||token!==request)return;
        if(!response?.ok){
          body.replaceChildren(node('p',response?.status===403?'คุณไม่มีสิทธิ์ดูข้อมูลนี้':'อ่านสิทธิ์ไม่ได้ หรือสมาชิกและแท็กมีการเปลี่ยนแปลง'),button('อ่านสิทธิ์ปัจจุบัน',()=>{removal=null;void load();}));
          return;
        }
        const state=await response.json();
        if(!view.isConnected||token!==request)return;
        body.replaceChildren();
        if(message){const notice=node('p',message,'access-notice');notice.setAttribute('role','status');body.append(notice);}
        const options=node('label','ดูสิทธิ์เมื่อถอนแท็ก'),picker=node('select');
        picker.setAttribute('aria-label','ดูสิทธิ์เมื่อถอนแท็ก');picker.add(new Option('สิทธิ์ปัจจุบัน',''));
        for(const [index,item] of state.removals.entries()){
          const option=new Option(sourceText(item),String(index));
          option.selected=Boolean(removal&&removal.kind===item.kind&&removal.issuer===item.issuer&&removal.tag===item.tag);
          picker.add(option);
        }
        picker.onchange=()=>{removal=picker.value===''?null:state.removals[Number(picker.value)];void load();};
        options.append(picker);
        if(state.removals.length)body.append(options);
        const list=node('div','','access-results');
        const previous=new Map(state.actions.map(row=>[row.action,row.allowed]));
        const rights=removal?state.after:state.actions;
        if(removal){
          const lost=rights.filter(row=>previous.get(row.action)&&!row.allowed);
          const remaining=rights.filter(row=>row.allowed);
          const summary=node('div','','access-impact');
          summary.append(node('strong',lost.length?'จะเสียสิทธิ์ '+lost.map(r=>accessLabels[r.action]??r.action).join(' · '):'สิทธิ์ในโครงนี้คงเดิม'),
            node('span','หลังถอน '+memberLogin+' ยังมี '+remaining.length+' สิทธิ์ใน '+state.document.name));
          if(state.companyImpact)body.append(companyImpactPanel(state.companyImpact));
          body.append(summary);
          const rest=rights.filter(row=>!row.allowed&&!previous.get(row.action));
          for(const row of [...lost,...remaining,...rest])list.append(renderAction(row,previous.get(row.action)));
        }else{
          body.append(heading('สิทธิ์ของ '+memberLogin));
          for(const row of rights)list.append(renderAction(row,false));
        }
        body.append(list);
        if(removal){
          const grant=state.removals.find(item=>item.kind===removal.kind&&item.issuer===removal.issuer&&item.tag===removal.tag);
          if(grant?.canApply&&removal.kind==='direct'&&space.isOwner){
            const tag=removal.tag;
            const note=node('p','การถอนแท็ก'+tagName(tag)+' มีผลกับทุกโครงของ '+memberLogin+' ในบริษัท '+space.company,'access-scope');
            const apply=button('ยืนยันถอนแท็ก'+tagName(tag),async()=>{
              picker.disabled=member.disabled=doc.disabled=apply.disabled=true;
              const response=await fetch(personPath+'/tags/'+encodeURIComponent(tag),{
                method:'DELETE',headers:{'Content-Type':'application/json'},
                body:JSON.stringify({impactToken:state.impactToken,templateId:doc.value})
              }).catch(()=>null);
              member.disabled=doc.disabled=picker.disabled=apply.disabled=false;
              if(!view.isConnected||token!==request)return;
              if(response?.status===409){await load('สิทธิ์เปลี่ยนระหว่างเปิดหน้านี้ กรุณาตรวจผลล่าสุดก่อนยืนยันอีกครั้ง');return;}
              if(!response?.ok){status.textContent=response?.status===403?'คุณไม่มีสิทธิ์ถอนแท็กนี้':'ตรวจผลการถอนไม่ได้ กรุณาอ่านสิทธิ์ปัจจุบันอีกครั้ง';return;}
              removal=null;await load('ถอนแท็ก'+tagName(tag)+' แล้ว · สิทธิ์ด้านล่างอ่านจากบริษัท '+space.company+' หลังบันทึก');
            });
            apply.disabled=!state.impactToken;
            const footer=node('div','','access-footer');footer.append(note,apply);body.append(footer);
          }else{
            body.append(node('p',removal.kind==='team'?'ทีม '+removal.issuer+' เป็นผู้มอบแท็กนี้และจัดการการถอนจากทีม':'ผู้ดูแลแท็กเป็นผู้ยืนยันการถอน','access-scope'));
          }
        }
      }
      member.onchange=()=>{removal=null;void load();};
      doc.onchange=()=>{void load();};
      void load();
    }

    function inviteForm(){
      title.textContent='เชิญสมาชิกเข้าบริษัท '+space.company;
      status.textContent='';
      const form=document.createElement('form'),field=document.createElement('label'),login=document.createElement('input');
      field.textContent='ชื่อบัญชี FlowDoc';login.required=true;login.placeholder='กรอกชื่อบัญชี';field.append(login);
      const submit=document.createElement('button');submit.textContent='ส่งคำเชิญ';submit.className='primary';
      form.append(field,submit);form.onsubmit=async e=>{
        e.preventDefault();const name=login.value.trim();if(!name)return login.focus({preventScroll:true});
        const result=await send(submit,base+'/invitations','POST',{login:name});
        if(result){
          const latest=await roster();
          if(latest)status.textContent=result===201?'ส่งคำเชิญให้ '+name+' แล้ว':
            latest.members.some(m=>m.login===name&&m.accepted)?name+' เป็นสมาชิกอยู่แล้ว':name+' มีคำเชิญรอตอบรับอยู่แล้ว';
        }
      };
      content.replaceChildren(button('‹ กลับไปที่รายชื่อ',roster),form);login.focus({preventScroll:true});
    }
    async function roster(){
      title.textContent=label;status.textContent='กำลังโหลดรายชื่อ…';
      const r=await fetch('/api/company-management').catch(()=>null);
      const latest=r?.ok?(await r.json()).items.find(x=>x.company===space.company):null;
      content.replaceChildren();
      if(!latest?.members){status.textContent='โหลดรายชื่อไม่ได้';content.append(button('ลองอีกครั้ง',roster));return;}
      status.textContent='';
      if(latest.canInvite){const invite=button('เชิญสมาชิก',inviteForm);invite.className='primary';content.append(invite);}
      if(space.documentScopes&&space.isOwner)content.append(button('ตรวจสิทธิ์รายโครง',()=>void inspectAccess()));
      const controls=latest.isOwner&&space.documentScopes?await import('/company-offboarding.js'):null;
      const offboard=args=>controls.offboardingControl({company:space.company,base,title,content,status,button,back:roster,...args});
      for(const accepted of [true,false]){
        const members=latest.members.filter(m=>m.accepted===accepted);
        if(!members.length)continue;
        content.append(heading((accepted?'สมาชิก':'รอตอบรับ')+' · '+members.length));
        for(const m of members){
          const row=document.createElement('div'),person=document.createElement('div'),name=document.createElement('strong'),sub=document.createElement('small');
          row.className='member-row';name.textContent=m.login;sub.textContent=accepted?[...(m.isOwner?['เจ้าของบริษัท']:[]),...m.tags.map(tagName)].join(' · ')||'ยังไม่มีแท็กจากบริษัท':'ส่งคำเชิญแล้ว';
          person.append(name,sub);row.append(person);content.append(row);
          if(controls&&!m.isOwner)row.append(offboard({person:m}));
          if(accepted&&latest.tags.length){
            const edit=button('จัดการแท็ก',()=>{
              title.textContent='แท็กของ '+m.login;status.textContent='';
              content.replaceChildren(button('‹ กลับไปที่รายชื่อ',roster),heading('แท็กที่บริษัท '+space.company+' มอบให้'));
              if(m.isOwner){const note=document.createElement('p');note.textContent='สิทธิ์เจ้าของบริษัทคงอยู่แม้ถอนแท็กทั้งหมด';content.append(note);}
              const explorer=document.createElement('div'),tags=document.createElement('div');
              const {preview,show}=capabilityPreview();
              explorer.className='capability-explorer';tags.className='capability-tags';
              explorer.append(tags,preview);content.append(explorer);
              let selected;
              function explain(control,action,label){
                if(control===selected)return;
                selected?.setAttribute('aria-pressed','false');selected=control;control.setAttribute('aria-pressed','true');
                show(action,label);
              }
              for(const tag of latest.tags){
                const active=m.tags.includes(tag),line=document.createElement('div'),name=document.createElement('strong');
                line.className='member-row';name.textContent=tagName(tag);
                const info=document.createElement('div'),abilities=document.createElement('small');
                const actions=latest.tagActions?.[tag];
                const labels=new Map([['create','สร้างโครงในบริษัท'],['list','ดูรายการในคลัง'],['read','เปิดอ่านโครง'],['view','เปิดดูโครงเอกสาร'],['edit','แก้และบันทึกร่าง'],['versions','ดูรุ่นที่เผยแพร่'],['review','ยืนยันตรวจร่าง'],['publish','เผยแพร่รุ่นเอกสาร']]);
                const ordered=Array.isArray(actions)?[...labels.keys()].filter(a=>actions.includes(a)).concat(actions.filter(a=>!labels.has(a))):[];
                abilities.className='capability-list';
                if(!ordered.length)abilities.textContent=Array.isArray(actions)?'ยังไม่ได้กำหนดความสามารถ':'โหลดความสามารถของแท็กไม่ได้';
                for(const action of ordered){
                  const label=labels.get(action)??action;
                  const control=button(label,()=>explain(control,action,label));
                  control.setAttribute('aria-pressed','false');
                  control.onpointerenter=e=>{if(e.pointerType==='mouse')explain(control,action,label);};
                  control.onfocus=()=>explain(control,action,label);
                  abilities.append(control);
                  if(!selected)explain(control,action,label);
                }
                abilities.id='company-tag-ability-'+tags.children.length;
                info.append(name,abilities);
                const change=button(active?'ถอนแท็ก':'มอบแท็ก',async()=>{
                  if(active){
                    await confirmDirectTag(m.login,tag);
                    return;
                  }
                  if(await send(change,base+'/members/'+encodeURIComponent(m.login)+'/tags/'+encodeURIComponent(tag),'PUT')){
                    await roster();status.textContent=(active?'ถอน':'มอบ')+'แท็ก'+tagName(tag)+' · '+m.login;
                  }
                });
                change.disabled=!Array.isArray(actions);
                change.setAttribute('aria-describedby',abilities.id);
                change.setAttribute('aria-label',change.textContent+tagName(tag));line.append(info,change);tags.append(line);
              }
            });edit.setAttribute('aria-label','จัดการแท็กของ '+m.login);row.append(edit);
          }
        }
      }
      if(controls){
        const teams=await fetch(base+'/offboarding/teams').catch(()=>null);
        if(!teams?.ok){status.textContent='โหลดทีมที่ได้รับมอบหมายไม่ได้';return latest;}
        const {teams:items}=await teams.json();
        if(items.length){content.append(heading('ทีมที่บริษัทมอบหมาย'));for(const team of items)content.append(offboard({team}));}
      }
      return latest;
    }
    if(space.documentScopes&&space.canCreateTag){
      async function documents(trash){
        open(trash?'ถังขยะบริษัท '+company:'จัดการโครงเอกสาร');
        content.append(button(trash?'กลับไปที่โครงเอกสาร':'ดูถังขยะ',()=>documents(!trash)));
        const r=await fetch(base+'/document-trash').catch(()=>null);
        if(!r?.ok){status.textContent='โหลดโครงเอกสารไม่ได้';return;}
        const items=(await r.json()).items.filter(item=>Boolean(item.trashedAt)===trash);
        if(!items.length)status.textContent=trash?'ถังขยะว่าง':'ยังไม่มีโครงเอกสาร';
        for(const item of items){
          const row=document.createElement('div'),info=document.createElement('div'),name=document.createElement('strong'),meta=document.createElement('small');
          row.className='member-row';name.textContent=item.name;
          meta.textContent='ร่างปัจจุบัน · '+item.versions+' เวอร์ชัน'+(trash?' · กู้ได้ถึง '+new Date(item.restoreUntil).toLocaleString('th-TH'):'');
          info.append(name,meta);
          const action=button(trash?'กู้คืน':'ย้ายไปถังขยะ',()=>{
            open(trash?'กู้คืนทั้งโครง':'ย้ายทั้งโครงไปถังขยะ?');
            const description=document.createElement('p');
            description.textContent='“'+item.name+'” · บริษัท '+company+' · ร่างปัจจุบันและ '+item.versions+' เวอร์ชัน · '+(trash?'สิทธิ์รายใบต้องมอบใหม่ แท็กที่เลือกทุกโครงจะครอบคลุมอีกครั้ง':'ล้างสิทธิ์รายใบจากทุกแท็กทันที กู้คืนทั้งโครงได้ภายใน 30 วัน');
            const cancel=button('ยกเลิก',()=>documents(trash));
            const confirm=button(trash?'ยืนยันกู้คืน':'ยืนยันย้ายไปถังขยะ',async()=>{
              confirm.disabled=true;cancel.disabled=true;
              const res=await fetch(base+'/document-trash/'+encodeURIComponent(item.id)+'/'+(trash?'restore':'trash'),{method:'POST'}).catch(()=>null);
              if(!res?.ok){status.textContent='ทำรายการไม่สำเร็จ กรุณากลับไปตรวจรายการล่าสุด';cancel.disabled=false;return;}
              document.querySelector('#refresh')?.click();await documents(trash);
            });
            content.append(description,cancel,confirm);cancel.focus();
          });
          row.append(info,action);content.append(row);
        }
      }
      navItem('จัดการโครงเอกสาร','folder',()=>documents(false));
    }
    navItem('สมาชิกและคำเชิญ','user',()=>{open(label);void roster();});
    if(space.documentScopes&&space.isOwner){
      if(space.companyReviewRules)navItem('กติกาผู้ตรวจ','list',async()=>{
        open('กติกาผู้ตรวจ · บริษัท '+company);
        const url=base+'/review-rules';
        try{
          const r=await fetch(url);if(!r.ok)throw Error();
          const {independent}=await r.json();
          const label=document.createElement('label');label.textContent='ผู้ที่ยืนยันตรวจร่างได้';
          const select=document.createElement('select');
          select.add(new Option('ผู้ตรวจที่ไม่ได้ร่วมแก้ร่างนี้','true'));
          select.add(new Option('ผู้ตรวจทุกคน รวมถึงคนที่ร่วมแก้ร่าง','false'));
          select.value=String(independent);label.append(select);
          const save=button('บันทึกกติกา',async()=>{
            save.disabled=true;
            try{
              const res=await fetch(url,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({independent:select.value==='true'})});
              status.textContent=res.ok?'บันทึกกติกาแล้ว':'บันทึกไม่สำเร็จ';
            }catch{status.textContent='ติดต่อระบบไม่ได้';}finally{save.disabled=false;}
          });
          content.append(label,save);
        }catch{status.textContent='โหลดกติกาไม่ได้';}
      });
      navItem('ประวัติสิทธิ์','list',async()=>{
        open('ประวัติสิทธิ์ · บริษัท '+space.company);
        try{const {showHistory}=await import('/permission-history.mjs');await showHistory(content,base);}
        catch{status.textContent='เปิดประวัติไม่ได้ กรุณาลองอีกครั้ง';}
      });
    }
    if(space.tags.length||space.canCreateTag)navItem('แท็กและสิทธิ์','list',async()=>{
      open('แท็กและสิทธิ์ · '+company);
      async function list(){
        const r=await fetch('/api/company-management').catch(()=>null);
        const fresh=r?.ok?(await r.json()).items.find(x=>x.company===company):null;
        content.replaceChildren();
        if(!fresh){status.textContent='โหลดแท็กไม่ได้';return;}
        title.textContent='แท็กและสิทธิ์ · '+company;
        async function editTag(tag){
          let scoped;
          if(fresh.documentScopes){
            const response=await fetch(base+'/tag-scopes?tag='+encodeURIComponent(tag??'')).catch(()=>null);
            if(!response?.ok){status.textContent='โหลดขอบเขตโครงเอกสารไม่ได้';return;}
            scoped=await response.json();
          }
          title.textContent=tag?'แก้สิทธิ์ · '+tag:'สร้างแท็ก';content.replaceChildren(button('‹ กลับไปที่แท็ก',list));status.textContent='';
          const form=document.createElement('form'),label=document.createElement('label'),input=document.createElement('input');
          label.textContent='ชื่อแท็ก';input.required=true;input.maxLength=80;input.value=tag??'';input.readOnly=Boolean(tag);label.append(input);form.append(label);
          form.className='tag-builder';
          const explorer=document.createElement('div'),groups=document.createElement('div');
          const {preview,show}=capabilityPreview();
          explorer.className='capability-explorer';explorer.append(groups,preview);form.append(explorer);
          show(scoped?'list':'view',scoped?'ดูรายการในคลัง':'เปิดดูโครงเอกสาร');
          const choices=[];
          function branch(parent,name){
            const section=document.createElement('details'),title=document.createElement('summary'),children=document.createElement('div');
            section.open=true;title.textContent=name;section.append(title,children);parent.append(section);
            return children;
          }
          groups.className='permission-tree';
          const libraryPage=branch(groups,'คลังโครงเอกสาร');
          function action(parent,key,name){
            const row=document.createElement('label'),box=document.createElement('input');
            box.type='checkbox';box.value=key;row.className='tag-action-choice';
            row.append(box,name);parent.append(row);choices.push(box);
            const inspect=()=>show(key,name);
            row.onpointerenter=inspect;row.onclick=inspect;box.onfocus=inspect;
          }
          const selectors=[],applyRules=[];
          function scopedAction(parent,key,name){
            const items=branch(parent,name),saved=scoped.rules.find(r=>r.action===key);
            const summary=items.previousElementSibling;
            summary.onfocus=summary.onpointerenter=summary.onclick=()=>show(key,name);
            const checkbox=(text,checked)=>{
              const label=document.createElement('label'),box=document.createElement('input');
              label.className='tag-action-choice';box.type='checkbox';box.checked=checked;label.append(box,text);items.append(label);
              const inspect=()=>show(key==='read'?'view':key,name);
              label.onpointerenter=inspect;box.onfocus=inspect;return box;
            };
            const all=checkbox('ทุกโครง รวมโครงใหม่',Boolean(saved?.all));
            const docs=scoped.docs.map(d=>({id:d.id,box:checkbox(d.name,all.checked||Boolean(saved?.docs.includes(d.id)))}));
            const sync=()=>{all.indeterminate=!all.checked&&docs.some(d=>d.box.checked);};
            all.onchange=()=>{for(const d of docs)d.box.checked=all.checked;sync();};
            for(const d of docs)d.box.onchange=()=>{all.checked=false;sync();};
            applyRules.push(rules=>{
              const rule=rules.find(r=>r.action===key);
              all.checked=Boolean(rule?.all);
              for(const d of docs)d.box.checked=all.checked||Boolean(rule?.docs.includes(d.id));
              sync();
            });
            sync();selectors.push(()=>({action:key,all:all.checked,docs:all.checked?[]:docs.filter(d=>d.box.checked).map(d=>d.id)}));
          }
          if(scoped?.actions.includes('create')){
            action(libraryPage,'create','สร้างโครงในบริษัท');
            const box=choices.at(-1);
            const apply=rules=>{box.checked=rules.some(r=>r.action==='create'&&r.all);};
            apply(scoped.rules);applyRules.push(apply);
            selectors.push(()=>({action:'create',all:box.checked,docs:[]}));
          }
          if(scoped)scopedAction(libraryPage,'list','ดูรายการในคลัง');
          else action(libraryPage,'view','ดูรายการและเปิดโครงเอกสาร');
          const editorPage=branch(libraryPage,'Editor · รุ่นเอกสารที่เปิด');
          if(scoped){scopedAction(editorPage,'read','เปิดอ่านโครง');scopedAction(editorPage,'review','ยืนยันตรวจร่าง');}
          else action(editorPage,'review','ยืนยันตรวจร่าง');
          if(scoped?.actions?.includes('edit'))scopedAction(editorPage,'edit','แก้และบันทึกร่าง');
          if(scoped?.actions?.includes('versions'))scopedAction(libraryPage,'versions','ดูรุ่นที่เผยแพร่');
          if(scoped?.actions?.includes('publish'))scopedAction(libraryPage,'publish','เผยแพร่รุ่นเอกสาร');
          const dependency=document.createElement('small');
          dependency.textContent='การตรวจร่างต้องมีสิทธิ์เปิดโครงด้วย ซึ่งรับจากแท็กอื่นได้';editorPage.append(dependency);
          const count=document.createElement('small');
          count.setAttribute('role','status');
          const updateCount=()=>{count.textContent='เลือก '+(scoped?selectors.map(get=>get()).filter(r=>r.all||r.docs.length).length:choices.filter(box=>box.checked).length)+' สิทธิ์';};
          groups.addEventListener('change',updateCount);updateCount();
          if(scoped){
            const fields=document.createElement('div'),source=document.createElement('label'),select=document.createElement('select');
            fields.className='tag-fields';source.textContent='ใช้สิทธิ์จากแท็กต้นแบบ';
            select.add(new Option(tag?'คงสิทธิ์เดิมของแท็กนี้':'เริ่มจากแท็กว่าง',''));
            for(const key of fresh.tags.filter(key=>key!==tag))select.add(new Option(tagName(key),key));
            select.onchange=()=>{
              const rules=select.value?scoped.references.filter(r=>r.tag===select.value):scoped.rules;
              for(const apply of applyRules)apply(rules);
              updateCount();
            };
            source.append(select);form.prepend(fields);fields.append(label,source);
          }
          const submit=document.createElement('button');submit.textContent='บันทึกแท็ก';submit.className='primary';
          const footer=document.createElement('footer');footer.append(count,submit);form.append(footer);content.append(form);input.focus();
          form.onsubmit=async e=>{
            e.preventDefault();
            const ok=scoped?await send(submit,base+'/tag-scopes','PUT',{name:input.value,create:!tag,revision:scoped.revision,rules:selectors.map(get=>get())})
              :await send(submit,base+'/tags','POST',{name:input.value,actions:choices.filter(c=>c.checked).map(c=>c.value)});
            if(ok){await list();status.textContent='บันทึกแท็กแล้ว';}
          };
        }
        if(fresh.canCreateTag)content.append(button('สร้างแท็ก',()=>editTag(null)));
        for(const tag of fresh.tags){
          const row=document.createElement('div'),name=document.createElement('strong'),actions=document.createElement('small');
          row.className='member-row';name.textContent=tagName(tag);actions.textContent=(fresh.tagActions[tag]??[]).map(a=>({create:'สร้างโครงในบริษัท',list:'ดูรายการในคลัง',read:'เปิดอ่านโครง',view:'เปิดดูโครงเอกสาร',review:'ยืนยันตรวจร่าง',edit:'แก้และบันทึกร่าง',versions:'ดูรุ่นที่เผยแพร่',publish:'เผยแพร่รุ่นเอกสาร'})[a]??a).join(' · ');
          if(!actions.textContent)actions.textContent='ยังไม่มีสิทธิ์';
          row.append(name,actions);if(fresh.documentScopes&&fresh.canCreateTag){
            const controls=document.createElement('div');controls.className='tag-row-controls';
            controls.append(button('แก้สิทธิ์',()=>editTag(tag)),button('ลบ',()=>{
              const modal=document.createElement('dialog'),heading=document.createElement('h2'),message=document.createElement('p'),error=document.createElement('p');
              modal.className='library-preferences tag-delete-confirm';heading.id='tag-delete-confirm-title';
              modal.setAttribute('aria-labelledby',heading.id);heading.textContent='ยืนยันลบ “'+tagName(tag)+'”?';
              message.textContent='บริษัท '+company+' · สมาชิกที่ถือแท็กนี้ '+fresh.members.filter(m=>m.tags.includes(tag)).length+' คน · การลบจะถอนสิทธิ์ที่ได้รับจากแท็กนี้ทันที';
              error.setAttribute('role','status');
              const cancel=button('ยกเลิก',()=>modal.close());
              const confirm=button('ยืนยันลบแท็ก',async()=>{
                confirm.disabled=cancel.disabled=true;
                const r=await fetch(base+'/tag-scopes/'+encodeURIComponent(tag),{method:'DELETE'}).catch(()=>null);
                if(!r?.ok){error.textContent=r?.status===409?'แท็กนี้มีการมอบผ่านพื้นที่หรือทีมอื่น กรุณาตรวจการมอบสิทธิ์ก่อนลบ':'ลบแท็กไม่สำเร็จ กรุณาตรวจข้อมูลอีกครั้ง';confirm.disabled=cancel.disabled=false;return;}
                modal.close();await list();status.textContent='ลบแท็กแล้ว';
              });
              modal.oncancel=e=>{if(confirm.disabled)e.preventDefault();};
              modal.onclose=()=>modal.remove();
              const footer=document.createElement('footer');footer.append(cancel,confirm);
              modal.append(heading,message,error,footer);document.body.append(modal);modal.showModal();cancel.focus();
            }));row.append(controls);
          }content.append(row);
        }
      }
      await list();
    });
  }
  window.addEventListener('flowdoc:workspace-change',showNavigation);showNavigation();
  fetch('/management/assigned-tags').then(async r=>{
    if(r.ok){teamCustomer=(await r.json()).customer;showNavigation();}
  }).catch(()=>{});
}


function icon(name){
  const paths={
    bell:'M5 16c2-2 2-4 2-7a5 5 0 0 1 10 0c0 3 0 5 2 7z M10 19a2 2 0 0 0 4 0',
    panel:'M3 5h18v14H3z M9 5v14',
    settings:'M10 3h4l.6 2.2 2 .9 2.1-.7 2 3.4-1.5 1.6v2.9l1.5 1.6-2 3.4-2.1-.7-2 .9L14 21h-4l-.6-2.5-2-.9-2.1.7-2-3.4 1.5-1.6v-2.9L3.3 8.8l2-3.4 2.1.7 2-.9z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
    folder:'M3 7V5h7l2 2h9v12H3z',
    user:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M4 21v-2c0-6 16-6 16 0v2',
    list:'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11',
    grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
    plus:'M12 5v14 M5 12h14',refresh:'M20 10a8 8 0 1 0-1 7 M20 4v6h-6',
    search:'M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0 M15 15l6 6'
  };
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('class','shell-icon');
  svg.setAttribute('aria-hidden','true');
  const path=document.createElementNS(svg.namespaceURI,'path');
  path.setAttribute('d',paths[name]);svg.append(path);return svg;
}

function prepareCatalog(login){
  const hero=document.querySelector('.hero');
  const heading=hero.querySelector('h1');
  heading.textContent='คลังโครงเอกสาร';
  heading.id='personal-library-title';
  hero.querySelector('p').remove();
  const create=document.querySelector('#create-draft');
  create.replaceChildren(icon('plus'),'สร้างโครงเอกสาร');
  const importPdf=document.querySelector('#import-pdf');
  if(importPdf)hero.append(importPdf);
  hero.append(create);
  const toolbar=document.querySelector('.toolbar');
  toolbar.parentElement.classList.add('catalog-panel');
  toolbar.parentElement.setAttribute('aria-labelledby',heading.id);
  const search=document.querySelector('#search');
  search.placeholder='ค้นหาโครงเอกสาร';
  search.setAttribute('aria-label',search.placeholder);
  const cards=document.querySelector('#cards');
  const views=document.createElement('div');
  views.className='catalog-views';
  views.setAttribute('role','group');
  views.setAttribute('aria-label','มุมมองคลัง');
  const viewKey='flowdoc.library.view.'+login;
  function setView(value){
    cards.dataset.view=value;
    for(const button of views.children)button.setAttribute('aria-pressed',String(button.value===value));
  }
  for(const [value,label] of [['list','รายการ'],['grid','การ์ด']]){
    const button=document.createElement('button');
    button.type='button';button.value=value;button.append(icon(value),label);
    button.onclick=()=>{setView(value);localStorage.setItem(viewKey,value);};
    views.append(button);
  }
  setView(localStorage.getItem(viewKey)==='grid'?'grid':'list');
  const find=document.createElement('label'),refresh=document.querySelector('#refresh');
  find.className='catalog-find';find.append(icon('search'),search);
  refresh.replaceChildren(icon('refresh'));refresh.setAttribute('aria-label','รีเฟรช');refresh.title='รีเฟรช';
  heading.append(document.querySelector('#count'));
  toolbar.replaceChildren(find,views,refresh);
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
      card.setAttribute('aria-label',(card.disabled?'เห็นเฉพาะรายการ ':'เปิดโครงเอกสาร ')+card.querySelector('.card-title').textContent);
      const kind=card.querySelector('.card-kind'),meta=card.querySelector('.meta');
      if(meta&&kind)meta.hidden=meta.textContent===kind.textContent;
      const link=card.querySelector('.card-link');
      if(link)link.textContent='เปิดโครง →';
    }
  }
  new MutationObserver(sync).observe(cards,{childList:true});
  new MutationObserver(sync).observe(status,{childList:true});
  sync();
}

function mountLibrarySidebar(logout,login,spaces){
  const header=document.querySelector('.topbar');
  const brand=header.querySelector('.brand');
  const workspace=document.createElement('details'),spaceButton=document.createElement('summary');
  workspace.className='workspace-picker';spaceButton.append(icon('user'),'พื้นที่ส่วนตัว');
  const current=document.createElement('div');
  current.className='current-workspace';
  const owner=document.createElement('small');owner.textContent='บัญชี '+login;
  const company=new URLSearchParams(location.search).get('company');
  spaceButton.replaceChildren(icon(company?'folder':'user'),company?'บริษัท '+company:'พื้นที่ส่วนตัว');
  current.append(owner);
  for(const item of spaces){
    const link=document.createElement('a'),name=item.company?'บริษัท '+item.company:'พื้นที่ส่วนตัว';
    link.href=item.company?library+'&company='+encodeURIComponent(item.company):library;
    link.replaceChildren(icon(item.company?'folder':'user'),document.createTextNode(name));
    if((item.company??null)===company)link.setAttribute('aria-current','page');
    current.append(link);
  }
  window.addEventListener('flowdoc:workspace-unavailable',e=>{
    for(const link of current.querySelectorAll('a')){
      if(new URL(link.href).searchParams.get('company')===e.detail)link.remove();
    }
    if(e.detail===new URLSearchParams(location.search).get('company')){
      document.querySelector('.company-navigation')?.replaceChildren();
      const management=document.querySelector('dialog[aria-labelledby="company-dialog-title"]');
      if(management?.open)management.close();
    }
  });
  workspace.append(spaceButton,current);
  document.addEventListener('click',event=>{if(!workspace.contains(event.target))workspace.open=false;});
  workspace.onkeydown=event=>{if(event.key==='Escape'){workspace.open=false;spaceButton.focus();}};
  brand.firstChild.textContent='';
  brand.classList.add('library-wordmark');
  const account=document.createElement('details'),summary=document.createElement('summary');
  account.className='library-account';
  summary.setAttribute('aria-label','บัญชี '+login);
  summary.title='บัญชี '+login;
  const avatar=document.createElement('span'),accountName=document.createElement('span');
  avatar.className='account-avatar';avatar.textContent=Array.from(login)[0];
  accountName.className='account-name';accountName.textContent='บัญชี '+login;
  summary.append(avatar,accountName);
  const accountPanel=document.createElement('div'),identity=document.createElement('strong');
  identity.textContent='บัญชี '+login;
  accountPanel.append(identity,logout);
  account.append(summary,accountPanel);
  document.addEventListener('click',e=>{if(!account.contains(e.target))account.open=false;});
  account.onkeydown=e=>{if(e.key==='Escape'){account.open=false;summary.focus();}};
  const toggle=document.createElement('button');
  toggle.type='button';toggle.append(icon('panel'));toggle.className='library-menu-toggle';
  toggle.setAttribute('aria-controls','library-sidebar');
  const brandRow=document.createElement('div');
  brandRow.className='library-brand-row';brandRow.append(brand);
  brand.setAttribute('aria-label','FlowDoc');brand.title='FlowDoc';
  const workspaceRow=document.createElement('div');
  workspaceRow.className='workspace-row';workspaceRow.append(toggle,workspace);
  const settings=document.createElement('button'),dialog=document.createElement('dialog');
  settings.type='button';settings.className='library-settings';settings.append(icon('settings'));
  settings.title='ตั้งค่าการใช้งาน';settings.setAttribute('aria-label',settings.title);
  settings.setAttribute('aria-haspopup','dialog');
  dialog.className='library-preferences';dialog.setAttribute('aria-labelledby','preferences-title');
  dialog.innerHTML='<h2 id="preferences-title">ตั้งค่าการใช้งาน</h2><p class="preference-scope"></p><label>แถบซ้ายเมื่อเข้าพื้นที่ทำงาน<select><option value="auto">ตามขนาดหน้าจอ</option><option value="open">เปิดไว้</option><option value="closed">หุบไว้</option></select></label><form method="dialog"><button>เสร็จแล้ว</button></form>';
  dialog.querySelector('.preference-scope').textContent='การแสดงผลของบัญชี '+login+' ในเบราว์เซอร์นี้';
  const preference=dialog.querySelector('select'),key='flowdoc.library.sidebar.'+login;
  const saved=localStorage.getItem(key);
  preference.value=['open','closed'].includes(saved)?saved:'auto';
  const settingsLabel=document.createElement('span');settingsLabel.className='account-name';
  settingsLabel.textContent='การแสดงผล';settings.append(settingsLabel);
  settings.setAttribute('aria-label','การแสดงผล');settings.title='การแสดงผล';
  settings.onclick=()=>{account.open=false;dialog.showModal();};
  dialog.addEventListener('close',()=>settings.focus({preventScroll:true}));
  document.body.append(dialog);
  const globalSearch=document.createElement('label'),input=document.createElement('input'),hint=document.createElement('small');
  globalSearch.className='global-search';input.type='search';input.disabled=true;
  input.placeholder='ค้นหาทั้งระบบ';input.setAttribute('aria-label','ค้นหาทั้งระบบ ยังไม่เปิดใช้งาน');
  hint.textContent='ยังไม่เปิดใช้';globalSearch.append(icon('search'),input,hint);
  header.replaceChildren(brandRow,workspaceRow,globalSearch);

  const sidebar=document.createElement('nav'),catalog=document.createElement('a');
  sidebar.id='library-sidebar';sidebar.setAttribute('aria-label','เมนูพื้นที่ทำงาน');
  const catalogName=document.createElement('span');catalogName.textContent='โครงเอกสาร';
  catalog.href=location.pathname+location.search;catalog.append(icon('folder'),catalogName);catalog.setAttribute('aria-current','page');
  const navLabel=document.createElement('small');navLabel.textContent='พื้นที่ทำงาน';
  function syncWorkspace(){
    const selected=new URLSearchParams(location.search).get('company');
    spaceButton.replaceChildren(icon(selected?'folder':'user'),selected?'บริษัท '+selected:'พื้นที่ส่วนตัว');
    for(const link of current.querySelectorAll('a')){
      if(new URL(link.href).searchParams.get('company')===selected)link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    workspace.open=false;
    catalog.href=location.pathname+location.search;
    window.dispatchEvent(new Event('flowdoc:workspace-change'));
  }
  current.addEventListener('click',e=>{
    const link=e.target.closest('a');
    if(!link||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
    e.preventDefault();
    if(location.href!==link.href)history.pushState(null,'',link.href);
    syncWorkspace();spaceButton.focus({preventScroll:true});
  });
  window.addEventListener('popstate',syncWorkspace);
  sidebar.append(navLabel,catalog,settings,account);
  const main=document.querySelector('main'),layout=document.createElement('div');
  layout.className='personal-library-layout';main.before(layout);layout.append(sidebar,main,document.querySelector('#detail'));
  const styles=document.createElement('style');
  styles.textContent=`
    .personal-library-layout:has(>#detail[open])>main{display:none}
    .personal-library-layout>#detail[open]{grid-column:2;min-width:0;box-sizing:border-box;align-self:start}
    .library-gallery{--rail:clamp(180px,15vw,208px)}
    .library-gallery>.topbar{display:grid;grid-template-columns:var(--rail) 1fr auto auto;height:62px;padding:0;gap:0}
    .topbar .library-menu-toggle,.topbar .library-settings{background:transparent;color:inherit;border:0;min-width:34px;padding:4px;font-size:20px;cursor:pointer}
    .library-preferences{background:var(--surface);color:var(--ink);border:1px solid var(--line);border-radius:12px;padding:22px;width:min(320px,80vw)}
    .library-preferences h2{margin:0 0 16px}.library-preferences select{display:block;width:100%;margin:6px 0 18px;padding:8px;font:inherit}.library-preferences form{text-align:right}
    .library-preferences::backdrop{background:#102e2766}
    .personal-library-layout.rail-closed{grid-template-columns:60px minmax(0,1fr)}
    .library-brand-row{padding:0 20px;display:flex;align-items:center;gap:8px}
    .topbar .badge{justify-self:start;margin-left:clamp(18px,3vw,42px);border:0;padding:0}
    .library-account{position:relative;margin-right:clamp(16px,3vw,42px);z-index:2}
    .library-account summary{cursor:pointer;display:grid;place-items:center;box-sizing:border-box;width:40px;height:40px;font:600 16px system-ui;background:#ffffff16;border:1px solid #ffffff55}
    .library-account summary::-webkit-details-marker{display:none}
    .library-account>div{position:absolute;right:0;top:calc(100% + 8px);min-width:165px;padding:12px;color:var(--ink);background:var(--surface);border:1px solid var(--line);border-radius:10px;box-shadow:0 6px 24px #102e2720}
    .library-account strong{display:block;padding:0 4px 9px}
    .library-account button{width:100%;white-space:nowrap;text-align:left}
    .library-preferences .preference-scope{color:var(--muted);margin:-8px 0 20px}
    .personal-library-layout{display:grid;grid-template-columns:var(--rail) minmax(0,1fr);min-height:calc(100dvh - 62px)}
    #library-sidebar{background:var(--surface);padding:20px 14px;border-right:1px solid var(--line)}
    #library-sidebar a{display:block;padding:10px 14px;border-radius:8px;background:var(--selection);color:var(--action);text-decoration:none;font-weight:bold}
    .personal-library-layout>main{min-width:0;width:100%;box-sizing:border-box;margin:0;padding:clamp(20px,3vw,42px)}
    .personal-library-layout .hero{display:flex;align-items:center;justify-content:space-between;flex-direction:row;gap:12px;margin:0 0 18px}
    .personal-library-layout h1{font-size:clamp(24px,2.5vw,38px);margin:0}
    .personal-library-layout .toolbar{display:flex;align-items:center;flex-direction:row;gap:8px;justify-content:flex-start}
    .catalog-views{display:inline-flex;margin-left:auto;gap:2px;padding:3px;background:var(--workspace);border-radius:9px}
    .catalog-views button{padding:5px 11px;background:transparent;border:1px solid transparent;border-radius:7px}
    .catalog-views button[aria-pressed=true]{color:var(--action);border-color:var(--line);background:var(--surface);font-weight:bold}
    .personal-library-layout .empty{display:grid;gap:6px;padding:clamp(32px,7vh,64px) 16px}
    .personal-library-layout .empty strong{color:var(--ink);font-size:20px}
    .personal-library-layout [hidden]{display:none}
    @media(max-width:720px){
      .personal-library-layout:has(>#detail[open])>main{display:none}
    .personal-library-layout>#detail[open]{grid-column:2;min-width:0;box-sizing:border-box;align-self:start}
    .library-gallery{--rail:min(180px,41vw)}
      .library-brand-row{padding:0 8px;gap:6px}.topbar .badge{margin-left:6px;font-size:12px}.library-account{margin-right:4px}
      .library-menu-toggle{display:block;font-size:12px;padding:4px}
      .personal-library-layout,.personal-library-layout.rail-closed{position:relative;grid-template-columns:60px minmax(0,1fr)}
      #library-sidebar{position:absolute;inset:0 auto 0 0;width:var(--rail);z-index:3}
      .personal-library-layout.rail-closed #library-sidebar{width:60px}
      .personal-library-layout>main{grid-column:2}
      .personal-library-layout>main{padding:18px 12px}
      .personal-library-layout .toolbar input{max-width:55%}
    }`;
  document.head.append(styles);
  const design=document.createElement('style');
  design.textContent=`
    .library-gallery .library-wordmark{display:inline-flex;align-items:center;gap:9px;font:700 23px/1.1 system-ui,sans-serif;letter-spacing:-1px}
    .library-wordmark:before,#library-sidebar a:before{content:'';width:16px;height:20px;box-sizing:border-box;border:2px solid currentColor;border-radius:3px;display:inline-block;background:linear-gradient(currentColor,currentColor) center 6px / 8px 2px no-repeat,linear-gradient(currentColor,currentColor) center 11px / 8px 2px no-repeat}
    .library-brand-row{justify-content:space-between}
    .library-gallery .topbar button:is(.library-settings,.library-menu-toggle){border-radius:8px;min-height:40px;min-width:40px}
    .topbar button:is(.library-settings,.library-menu-toggle):hover,.library-account summary:hover{background:#ffffff20}
    .library-account summary{border-radius:50%}
    .library-brand-row{box-sizing:border-box;border-right:1px solid #ffffff28}
    .topbar .badge{font-size:14px;font-weight:550}
    #library-sidebar{padding-top:30px}
    #library-sidebar small{display:block;padding:0 12px 12px;color:var(--muted);font-weight:600}
    #library-sidebar a{display:flex;align-items:center;gap:10px;box-shadow:inset 3px 0 var(--action)}
    .personal-library-layout main{max-width:1400px;justify-self:center;padding:clamp(24px,4vw,60px)}
    .personal-library-layout .hero{margin-bottom:24px;align-items:center}
    .personal-library-layout .hero h1{font-size:clamp(26px,3vw,40px);line-height:1.25}
    .catalog-panel{background:var(--surface);border:1px solid var(--line);border-radius:16px;box-shadow:0 4px 18px #163b3008}
    .catalog-panel .toolbar{margin:0;padding:16px 20px;align-items:center}
    .catalog-panel #search{width:min(310px,48%);min-width:0}
    .catalog-panel #status:empty{display:none}
    .catalog-panel #cards{display:block;margin:0}
    .catalog-panel .card{border:0;border-radius:0;background:none}
    .catalog-panel .card+.card{border-top:1px solid var(--line)}
    .catalog-panel .card:hover{box-shadow:none;background:var(--workspace)}
    .catalog-panel .card:last-child{border-radius:0 0 16px 16px}
    .catalog-panel .card-open{display:flex;align-items:center;gap:16px;padding:16px 68px 16px 20px}
    .catalog-panel .card .thumbnail{padding:0;border-radius:8px;width:46px;height:58px;flex:none;place-items:center;background:var(--selection)}
    .catalog-panel .paper{width:30px;height:40px;border-radius:2px;color:var(--action)}
    .catalog-panel .paper span{display:none}
    .catalog-panel .paper svg{width:18px;height:18px}
    .catalog-panel .caption{flex:1;min-width:0;min-height:0;padding:0;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;column-gap:14px}
    .catalog-panel .card-title{grid-column:1;grid-row:1;font-size:18px;margin:0}
    .catalog-panel .card-kind,.catalog-panel .meta{grid-column:1;font-size:13px;color:var(--muted)}
    .catalog-panel .card-link{grid-column:2;grid-row:1 / span 2;border:0;padding:0;margin:0;white-space:nowrap}
    .catalog-panel .menu{top:50%;right:16px;transform:translateY(-50%);z-index:1}
    .catalog-panel .card:has(.menu[open]){z-index:2}
    .catalog-panel #cards[data-view=grid]{display:grid;padding:16px;gap:14px;grid-template-columns:repeat(auto-fill,minmax(min(215px,100%),1fr))}
    #cards[data-view=grid] .card{border:1px solid var(--line);border-radius:10px}
    #cards[data-view=grid] .card-open{display:flex;flex-direction:column;align-items:stretch;justify-content:flex-start;gap:0;height:100%;padding:0;border-radius:10px}
    #cards[data-view=grid] .thumbnail{flex:none;width:100%;height:158px;border-radius:9px 9px 0 0;padding:14px 0 0;align-items:start}
    #cards[data-view=grid] .paper{width:90px;height:126px}
    #cards[data-view=grid] .paper span{display:block;text-align:center;font-size:10px}
    #cards[data-view=grid] .caption{flex:1;display:flex;flex-direction:column;align-items:start;gap:3px;padding:12px 15px}
    #cards[data-view=grid] .card-title{order:-1}
    #cards[data-view=grid] .card-link{margin-top:auto;padding-top:4px}
    #cards[data-view=grid] .menu{top:8px;right:8px;transform:none}
    #cards[data-view=grid] .empty{grid-column:1/-1}
    @media(max-width:560px){.catalog-panel .toolbar{flex-wrap:wrap}.catalog-panel #search{flex:1;max-width:none;min-width:62%}.catalog-views{margin-left:0}.catalog-panel #refresh{margin-left:auto}}
    .catalog-panel .empty{border:0;background:none;text-align:center;justify-items:center}
    .catalog-panel .empty:before{content:'▤';display:grid;place-items:center;font-size:28px;width:56px;height:56px;background:var(--selection);color:var(--action);border-radius:14px;margin-bottom:8px}
    @media(max-width:720px){.personal-library-layout main{padding:24px 12px}.catalog-panel .toolbar{padding:12px;gap:6px}.catalog-panel .card-open{padding:14px 50px 14px 12px;gap:10px}.catalog-panel .card-link{display:none}.catalog-panel .caption{display:block}.catalog-panel .card-title{font-size:16px}.personal-library-layout .hero{flex-wrap:wrap}.library-brand-row{padding-right:0}}
  `;
  document.head.append(design);
  design.append(document.createTextNode(`
    .library-gallery>.topbar{position:sticky;top:0;z-index:5}
    .personal-library-layout #library-sidebar{display:flex;flex-direction:column;position:sticky;top:62px;align-self:start;height:calc(100dvh - 62px);padding-bottom:8px;z-index:3}
    #library-sidebar .library-account{margin:auto 0 0;border-top:1px solid var(--line);padding-top:8px}
    #library-sidebar .library-account summary{height:44px;width:100%;border:0;border-radius:8px;display:flex;align-items:center;gap:8px;padding:5px;background:transparent;color:var(--ink);font:inherit}
    #library-sidebar .library-account summary:is(:hover,:focus-visible){background:var(--selection)}
    .account-avatar{display:grid;place-items:center;width:32px;height:32px;border-radius:50%;background:var(--action);color:white;font-weight:650;flex:none}
    .account-name{white-space:nowrap;overflow:hidden}
    .rail-closed .account-name{display:none}
    .personal-library-layout:not(.rail-closed) .library-account strong{display:none}
    .personal-library-layout:not(.rail-closed) .library-account summary::after{content:'';width:6px;height:6px;margin-left:auto;margin-right:7px;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:rotate(225deg)}
    #library-sidebar .library-account>div{inset:auto auto calc(100% + 4px) 0;background:var(--surface);width:198px;box-sizing:border-box}
    #library-sidebar .library-account button{display:flex;align-items:center;gap:8px;margin-top:4px;min-height:40px;border:0;background:transparent}
    #library-sidebar .library-account button:is(:hover,:focus-visible){background:var(--selection)}
  `));
  design.append(document.createTextNode(`
    .library-gallery{font-family:"Leelawadee UI",Tahoma,system-ui,sans-serif}
    .shell-icon{width:19px;height:19px;flex:none;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}
    .topbar :is(.library-menu-toggle,.library-settings,.badge),#create-draft,.catalog-views button,.catalog-panel #refresh{display:inline-flex;align-items:center;justify-content:center;gap:8px}
    .library-gallery>.topbar{grid-template-columns:var(--rail) minmax(0,1fr) auto auto;transition:grid-template-columns 200ms ease-out}
    .library-gallery>.topbar.rail-closed{grid-template-columns:60px minmax(0,1fr) auto auto}
    .topbar .library-brand-row{height:100%;padding:0 0 0 20px;overflow:hidden}
    .topbar:not(.rail-closed) .library-brand-row{justify-content:flex-start;gap:4px}
    .library-brand-row .library-menu-toggle{flex:none}
    @media(max-width:720px){
      .personal-library-layout:has(>#detail[open])>main{display:none}
    .personal-library-layout>#detail[open]{grid-column:2;min-width:0;box-sizing:border-box;align-self:start}
    .library-gallery{--rail:clamp(158px,41vw,180px)}
      .topbar:not(.rail-closed) .library-brand-row{padding-left:8px}
      .topbar:not(.rail-closed) .library-wordmark{font-size:20px;gap:6px}
    }
    #create-draft[hidden]{display:none}
    .topbar .library-wordmark span{transition:opacity 140ms}
    .topbar.rail-closed .library-wordmark span{visibility:hidden;opacity:0}
    .workspace-row{display:flex;align-items:center;padding-left:4px;min-width:0}
    .workspace-row .badge{margin:0;padding:0;font-size:clamp(11px,1.2vw,14px)}
    @media(max-width:480px){.workspace-row .badge .shell-icon{display:none}}
    #library-sidebar a:before{content:none}
    .personal-library-layout{transition:grid-template-columns 200ms ease-out}
    #library-sidebar{min-width:0;box-sizing:border-box;padding:24px 8px;transition:width 200ms ease-out}
    #library-sidebar small,#library-sidebar a span{white-space:nowrap;overflow:hidden;transition:opacity 140ms}
    #library-sidebar a{box-sizing:border-box;height:44px;padding:0 12px;gap:10px}
    .rail-closed #library-sidebar small,.rail-closed #library-sidebar a span{opacity:0}
    .rail-closed #library-sidebar a{position:relative;gap:0}
    .rail-closed #library-sidebar a:is(:hover,:focus-visible)::after{content:attr(aria-label);position:absolute;left:calc(100% + 7px);z-index:4;white-space:nowrap;background:var(--ink);color:var(--surface);padding:4px 9px;border-radius:5px;font-size:13px;pointer-events:none}
    @media(prefers-reduced-motion:reduce){.library-gallery>.topbar,.topbar .library-wordmark span,.personal-library-layout,#library-sidebar,#library-sidebar small,#library-sidebar a span{transition:none}}
    .personal-library-layout .hero h1{display:flex;align-items:center;gap:12px;font-size:clamp(24px,2.4vw,34px)}
    .hero #count{font-size:13px;font-weight:500;line-height:1.4;letter-spacing:0;color:var(--muted);white-space:nowrap}
    .personal-library-layout main{max-width:none;padding:32px clamp(20px,3vw,42px)}
    .catalog-panel .toolbar{gap:8px;padding:12px 16px}
    .catalog-find{position:relative;display:flex;align-items:center;width:min(320px,45%)}
    .catalog-find svg{position:absolute;left:12px;color:var(--muted)}
    .catalog-panel .catalog-find #search{width:100%;max-width:none;padding-left:40px}
    .catalog-panel #refresh{height:40px;width:40px;padding:0}
    .catalog-views button{min-height:36px}
    @media(max-width:600px){
      .personal-library-layout main{padding:22px 12px}
      .personal-library-layout .hero h1{gap:4px;flex-direction:column;align-items:start}
      .catalog-panel .toolbar{display:grid;grid-template-columns:minmax(0,1fr) auto}
      .catalog-panel .catalog-views button{padding-inline:6px;gap:4px}
      .catalog-panel .toolbar[hidden]{display:none}
      .catalog-find{width:100%;grid-column:1/-1}.catalog-views{justify-self:start;margin:0}
    }
  `));
  const narrow=matchMedia('(max-width:720px)');
  design.append(document.createTextNode(`
    .topbar:not(.rail-closed) .library-brand-row{justify-content:space-between;padding-right:7px}
    @media(min-width:721px) and (max-width:1250px){.topbar:not(.rail-closed) .library-brand-row{padding-left:14px}}
    .workspace-picker{position:relative;color:var(--on-header)}
    .workspace-picker summary{cursor:pointer;display:flex;align-items:center;gap:7px;padding:8px;border-radius:6px}
    .workspace-picker summary::after{content:'';width:6px;height:6px;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:rotate(45deg)}
    .current-workspace{position:absolute;left:0;top:100%;width:max-content;min-width:155px;display:grid;gap:6px;padding:12px;border:1px solid var(--line);border-radius:8px;background:var(--surface);color:var(--ink)}
    .workspace-picker:not([open]) .current-workspace{display:none}
    .workspace-picker .current-workspace{min-width:225px;padding:7px;gap:2px;box-shadow:0 10px 36px #1234}
    .current-workspace>small{padding:6px 10px}.current-workspace a,.current-workspace a:visited{display:flex;align-items:center;gap:9px;padding:8px 10px;color:var(--ink);text-decoration:none;border-radius:6px}
    .workspace-picker .workspace-create{display:flex;align-items:center;gap:9px;margin-top:4px;padding:10px;border:0;border-top:1px solid var(--line);border-radius:0;background:var(--surface);color:var(--action);text-align:left;font:inherit}
    .workspace-picker .workspace-create:hover,.workspace-picker .workspace-create:focus-visible{background:var(--selection)}
    .workspace-picker .current-workspace{max-height:70dvh;overflow-y:auto}
    .current-workspace a:hover,.current-workspace a[aria-current=page]{background:var(--selection);color:var(--action)}
    .space-option{display:flex;align-items:center}.space-option a{flex:1}.space-option button{font-size:13px;padding:4px 8px}
    dialog.company-panel{width:min(860px,calc(100% - 48px));max-width:none;height:min(600px,84dvh);max-height:none;box-sizing:border-box;padding:0;border:1px solid var(--line);border-radius:16px;box-shadow:0 20px 72px #112d2933}
    dialog.company-panel[open]{display:flex;flex-direction:column;overflow:hidden}
    .company-panel>header{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:18px 26px;border-bottom:1px solid var(--line)}
    .company-panel h2{font-size:21px;line-height:1.4;margin:0;overflow-wrap:anywhere}
    .company-panel>header button{font:24px/1 sans-serif;width:42px;height:42px;flex:none;padding:0}
    .company-content{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:22px 26px;scrollbar-gutter:stable}
    .company-panel h3{font-size:15px;color:var(--muted);margin:22px 0 4px}
    .company-panel .member-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:13px 2px;border-bottom:1px solid var(--line);overflow-wrap:anywhere}
    .company-panel .member-row>div{min-width:0}.company-panel strong,.company-panel small{display:block}.company-panel small{color:var(--muted)}
    .company-panel .member-row a{color:var(--action);display:block;flex:1;padding:6px 0;text-decoration:none}.company-panel .member-row a:hover{text-decoration:underline}
    .company-panel form{display:grid;gap:18px;margin:20px 0;text-align:left;max-width:520px}.company-panel label{display:grid;gap:6px}.company-panel input{width:100%;box-sizing:border-box}.company-panel form button{justify-self:start}
    .company-panel button{padding:8px 14px}.company-panel button.primary{background:var(--action);color:var(--on-header)}
    .company-panel [role=status]{margin:0;padding:12px 26px;border-top:1px solid var(--line)}.company-panel [role=status]:empty{display:none}
    @media(max-width:650px){dialog.company-panel{width:calc(100% - 16px);height:min(680px,calc(100dvh - 24px));border-radius:12px}.company-panel>header,.company-panel [role=status]{padding:12px 16px}.company-content{padding:16px;scrollbar-gutter:auto}.company-panel .member-row{flex-wrap:wrap}}
    #library-sidebar .company-navigation button{display:flex;gap:10px;align-items:center;width:100%;border:0;background:transparent;text-align:left;color:var(--ink);padding:9px 12px;white-space:nowrap}
    #library-sidebar .company-navigation button:hover{background:var(--selection)}
    .company-navigation small{margin-top:14px}.rail-closed .company-navigation span,.rail-closed .company-navigation small{display:none}
    .company-panel .tag-action-choice{display:flex;align-items:center;gap:8px}.company-panel .tag-action-choice input{width:auto}
    .permission-history details{border-bottom:1px solid var(--line);padding:10px 0}
    .permission-history summary{cursor:pointer;display:list-item}
    .permission-history summary strong{display:inline}
    .permission-history summary small{margin:4px 0 0 18px}
    .audit-changes{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(210px,100%),1fr));gap:12px}
    .audit-changes ul{padding-inline-start:20px;overflow-wrap:anywhere}
    .audit-changes h4{margin:10px 0 0}
    .member-access{display:grid;gap:12px}
    .access-impact{margin:10px 0;padding:9px 12px;border-left:3px solid var(--action);background:var(--workspace)}
    .access-impact span{display:block;color:var(--muted);font-size:14px;margin-top:3px}
    .access-notice{margin:8px 0;color:var(--action)}
    .access-body .access-sources{font-size:13px}
    .access-selectors{display:grid;grid-template-columns:1fr 1.4fr;gap:12px}
    .member-access label{display:grid;gap:4px;font-weight:600;min-width:0}
    .member-access select{font:inherit;color:var(--ink);background:var(--surface);border:1px solid var(--line);border-radius:7px;padding:8px;min-width:0;max-width:100%}
    .access-body>label{max-width:32em}
    .access-results{border-block:1px solid var(--line)}
    .access-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr) auto;align-items:baseline;gap:4px 16px;padding:8px 2px}
    .access-row+.access-row{border-top:1px solid var(--line)}
    .access-state{grid-column:3;grid-row:1;color:var(--muted)}
    .access-row[data-allowed=true] .access-state{color:var(--action)}
    .access-sources{grid-column:2;grid-row:1;overflow-wrap:anywhere}
    .access-scope{color:var(--muted);font-size:14px}
    .access-footer{display:flex;align-items:center;justify-content:space-between;gap:12px}
    .access-footer button{flex:none}
    @media(max-width:650px){.access-selectors{grid-template-columns:1fr}.access-row{grid-template-columns:1fr auto}.access-state{grid-column:2}.access-sources{grid-column:1/-1;grid-row:2}.access-footer{display:block}}
    .capability-explorer{display:grid;grid-template-columns:minmax(220px,2fr) minmax(0,3fr);gap:20px}
    .company-content:has(.tag-builder){display:flex;flex-direction:column;gap:10px;overflow:hidden;scrollbar-gutter:auto;padding-bottom:0}
    .company-content:has(.tag-builder)>button{align-self:start}
    .company-panel form.tag-builder{display:grid;grid-template-rows:auto minmax(0,1fr) auto;flex:1;min-height:0;margin:0;max-width:none;gap:10px}
    .tag-builder .capability-explorer{min-height:0;grid-template-rows:minmax(0,1fr)}
    .tag-builder .permission-tree{overflow:auto;overscroll-behavior:contain;scrollbar-gutter:stable}
    .tag-builder .capability-explorer figure{align-self:stretch;min-height:0;display:flex;flex-direction:column}
    .tag-builder .capability-explorer img{min-height:0;flex:1;object-fit:contain;border:0}
    .tag-builder footer{display:flex;align-items:center;justify-content:space-between;border-top:1px solid var(--line);padding:10px 0}
    .company-panel .tag-builder footer small{margin:0;padding:0;border:0}
    @media(max-width:650px){.tag-builder .capability-explorer{grid-template-rows:minmax(0,1fr) 44%}.tag-builder .capability-explorer figure{padding:6px 10px}.tag-builder figcaption{font-size:13px;line-height:1.35}.tag-builder .capability-explorer figcaption p{margin:0}.tag-builder .capability-explorer img{max-height:none}}
    @media(max-height:600px){.company-content:has(.tag-builder){gap:4px;padding-top:4px}.company-panel form.tag-builder{gap:4px}.tag-builder .capability-explorer figcaption p{display:none}}
    .tag-delete-confirm{box-sizing:border-box;width:min(420px,calc(100% - 24px));max-height:90dvh;overflow:auto}.tag-delete-confirm footer{display:flex;justify-content:flex-end;gap:8px}.tag-delete-confirm footer button:last-child{background:#942f33;color:white}
    .tag-row-controls{display:flex;gap:6px}.tag-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.company-panel .tag-fields select{width:100%;min-width:0;margin:0}
    .tag-builder>label{max-width:32rem}
    .permission-tree{min-width:0}
    .permission-tree summary{cursor:pointer;font-weight:650;padding:8px 0}
    .permission-tree details>div{margin-inline-start:8px;padding-inline-start:13px;border-inline-start:1px solid var(--line)}
    .permission-tree small{margin:4px 0 10px}.company-panel .permission-tree>[role=status]{border:0;padding:0}
    .tag-builder .tag-action-choice{padding:8px;border-radius:6px;cursor:pointer}.tag-builder .tag-action-choice:hover,.tag-builder .tag-action-choice:focus-within{background:var(--selection)}
    .tag-builder input[type=checkbox]{width:18px;height:18px;flex:none;accent-color:var(--action)}
    @media(max-width:650px){.tag-builder .capability-explorer figure{position:static;grid-row:auto}}
    .capability-tags .member-row{align-items:flex-start}.capability-tags .member-row>div{min-width:0}
    .capability-list button{display:block;text-align:left;color:var(--action);background:transparent;border:0;padding:5px 8px;margin-top:3px}
    .capability-list button[aria-pressed=true]{background:var(--selection);box-shadow:inset 3px 0 var(--action)}
    .capability-explorer figure{margin:0;padding:14px;background:var(--workspace);border:1px solid var(--line);border-radius:8px;align-self:start}
    .capability-explorer figcaption p{margin:3px 0 12px}.capability-explorer img{display:block;width:100%;height:auto;border:1px solid var(--line);box-sizing:border-box}
    .capability-explorer [hidden]{display:none}
    @media(max-width:650px){.capability-explorer{grid-template-columns:1fr;gap:8px}.capability-explorer figure{grid-row:1;position:sticky;top:0;z-index:1}.capability-explorer img{max-height:140px;object-fit:contain}}
    .current-workspace small{color:var(--muted)}.current-workspace strong{color:var(--selection-text)}
    .library-gallery>.topbar{grid-template-columns:var(--rail) minmax(0,auto) minmax(0,1fr) auto}
    .library-gallery>.topbar.rail-closed{grid-template-columns:60px minmax(0,auto) minmax(0,1fr) auto}
    .notification-toggle{grid-column:4;grid-row:1;margin-right:12px}
    .topbar .global-search{justify-self:center;display:flex;align-items:center;gap:9px;box-sizing:border-box;width:min(360px,95%);padding:6px 14px;background:var(--surface);color:var(--muted);border:1px solid var(--line);border-radius:999px;cursor:not-allowed}
    .topbar .global-search input:disabled{min-width:0;width:100%;height:24px;margin:0;padding:0;background:transparent;color:var(--muted);border:0;opacity:1;cursor:not-allowed}
    .global-search input::placeholder{color:var(--muted)}.global-search small{white-space:nowrap}
    #library-sidebar .library-settings{margin-top:auto;display:flex;align-items:center;gap:10px;height:44px;padding:0 12px;color:var(--ink);background:transparent;border:0}
    #library-sidebar .library-settings:hover{background:var(--selection)}
    #library-sidebar .library-account{margin-top:4px}
    @media(max-width:600px){
      .library-gallery>.topbar{height:106px;grid-template-rows:56px 50px}
      .topbar .global-search{grid-column:1/-1;justify-self:stretch;margin:0 12px;width:auto}
      .personal-library-layout #library-sidebar{top:106px;height:calc(100dvh - 106px)}
      .workspace-picker .current-workspace{position:fixed;left:8px;right:auto;top:55px;max-width:calc(100vw - 16px);box-sizing:border-box}
      .workspace-picker{z-index:1}
    }`));
  function setOpen(open){
    const keepFocus=document.activeElement===toggle;
    if(open && toggle.parentNode!==brandRow)brandRow.append(toggle);
    if(!open && toggle.parentNode!==workspaceRow)workspaceRow.prepend(toggle);
    if(keepFocus)toggle.focus({preventScroll:true});
    header.classList.toggle('rail-closed',!open);
    layout.classList.toggle('rail-closed',!open);
    catalog.setAttribute('aria-label',catalogName.textContent);
    navLabel.setAttribute('aria-hidden',String(!open));
    toggle.setAttribute('aria-expanded',String(open));
    toggle.title=open?'หุบแถบซ้าย':'เปิดแถบซ้าย';toggle.setAttribute('aria-label',toggle.title);
  }
  function applyPreference(){setOpen(preference.value==='auto'?!narrow.matches:preference.value==='open');}
  preference.onchange=()=>{localStorage.setItem(key,preference.value);applyPreference();};
  toggle.onclick=()=>setOpen(layout.classList.contains('rail-closed'));
  narrow.addEventListener('change',applyPreference);
  sidebar.onkeydown=e=>{if(e.key==='Escape'&&narrow.matches){setOpen(false);toggle.focus();}};
  applyPreference();
}
