const library='/library.html?phase1=1';
const workspaceKey=()=>new URLSearchParams(location.search).get('company');

function libraryUrl(company,view){
  const params=new URLSearchParams({phase1:'1'});
  if(company)params.set('company',company);
  if(view)params.set('manage',view);
  return '/library.html?'+params;
}

function workspaceRoute(company,view,details={}){
  const url=new URL(libraryUrl(company,view),location.origin);
  for(const [key,value] of Object.entries(details))if(value)url.searchParams.set(key,value);
  return url.pathname+url.search;
}
function exactDocumentLink(company,id){
  return libraryUrl(company)+'#'+encodeURIComponent(id);
}
function workspaceReceipt(login,company,value){
  const key='flowdoc.workspace.entry.'+JSON.stringify([login,company]);
  try{
    if(value){sessionStorage.setItem(key,value);return value;}
    const receipt=sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    return receipt;
  }catch{return null;}
}

function workspaceName(spaces,key){
  return key?(spaces.find(space=>space.company===key)?.displayName||key):'พื้นที่ส่วนตัว';
}

function workspaceLabel(spaces,key){
  const name=workspaceName(spaces,key);
  const id=spaces.find(space=>(space.company??null)===(key??null))?.workspaceId;
  if(!id)return name;
  const duplicates=spaces.filter(space=>(space.company??null)!==(key??null)&&workspaceName(spaces,space.company)===name);
  if(!duplicates.length)return name;
  let length=8;
  while(length<id.length&&duplicates.some(space=>space.workspaceId?.slice(0,length)===id.slice(0,length)))length+=4;
  return name+' · '+id.slice(0,length);
}

async function renderAccountLibrary({spaces,content,status,node}){
  status.textContent='กำลังรวมโครงเอกสารจากพื้นที่ทำงาน…';
  const filter=node('label','ค้นหาทุกพื้นที่ของฉัน','account-library-search');
  const search=node('input');search.type='search';search.placeholder='ชื่อหรือรหัสโครง';
  filter.append(search);content.append(filter);
  async function loadItems(path){
    const result=await fetch(path,{signal:AbortSignal.timeout(10000)});
    if(!result.ok)throw Error('Catalog unavailable');
    const {items}=await result.json();
    if(!Array.isArray(items))throw Error('Catalog unavailable');
    return items;
  }
  const sources=spaces.map(({company})=>{
    const base=company?'/api/companies/'+encodeURIComponent(company):'/api/editor-phase1';
    return {company,path:base+'/catalog'};
  });
  const results=await Promise.allSettled(sources.map(source=>loadItems(source.path)));
  if(!filter.isConnected)return;
  const groups=[],unavailable=[];
  for(const [index,source] of sources.entries()){
    const groupLabel=workspaceLabel(spaces,source.company);
    const result=results[index];
    if(result.status==='rejected'){
      unavailable.push(groupLabel);
      continue;
    }
    const items=result.value;
    if(!items.length)continue;
    const group=node('section','','account-library-group');
    group.append(node('h2',groupLabel));
    const rows=[];
    for(const item of items){
      const id=item.templateId;
      const count=item.publishedVersions?.length??0;
      const row=node('div','','member-row');
      row.dataset.accountDocument=id;
      const description=node('div');
      const meta=count?'เผยแพร่แล้ว '+count+' รุ่น':item.canRead===false?'เห็นเฉพาะรายการ':'ฉบับร่าง';
      description.append(node('strong',item.name),node('small',meta));
      row.append(description);
      if(item.canRead!==false||count){
        const link=node('a','เปิดรายละเอียด','workspace-related-link');
        link.href=exactDocumentLink(source.company,id);
        link.setAttribute('aria-label',link.textContent+' '+item.name);
        row.append(link);
      }
      group.append(row);
      rows.push({row,terms:[item.name,item.docKey].filter(Boolean).map(value=>value.toLocaleLowerCase('th'))});
    }
    content.append(group);
    groups.push({group,rows});
  }
  function syncResults(){
    const query=search.value.trim().toLocaleLowerCase('th');
    let total=0;
    for(const {group,rows} of groups){
      let count=0;
      for(const {row,terms} of rows){
        row.hidden=!terms.some(value=>value.includes(query));
        if(!row.hidden)count++;
      }
      group.hidden=count===0;
      total+=count;
    }
    status.textContent=(total?total+' โครงเอกสาร':query?'ไม่พบโครงที่ตรงกับคำค้น':'ไม่มีโครงเอกสารที่แสดงได้')+
      (unavailable.length?' · โหลดไม่สำเร็จ '+unavailable.join(', '):'');
  }
  search.addEventListener('input',syncResults);
  syncResults();
}

function isWorkspaceIdentity(value){
  return value&&['company','workspaceId','displayName'].every(key=>typeof value[key]==='string'&&value[key].length);
}

function conflictMessage(code){
  return ({
    TAG_NAME_TAKEN:'ชื่อแท็กนี้มีอยู่แล้วใน Workspace นี้ กรุณาใช้ชื่ออื่น',
    TAG_RULES_CHANGED:'สิทธิ์ของแท็กเปลี่ยนไป กรุณาโหลดสิทธิ์ล่าสุดก่อนบันทึก',
    TAG_SHARED_RESTRICTION:'สิทธิ์นี้เกี่ยวข้องกับแท็กที่แชร์ไว้ กรุณาตรวจการมอบสิทธิ์ก่อนแก้',
    TAG_IN_USE:'แท็กนี้ยังถูกใช้ผ่านพื้นที่หรือทีมอื่น กรุณาตรวจการมอบสิทธิ์ก่อนลบ',
    TAG_WRITE_RETRY:'มีการแก้สิทธิ์พร้อมกัน กรุณาลองทำรายการอีกครั้ง',
  })[code]??'ข้อมูลเปลี่ยนไป กรุณาตรวจรายการล่าสุดแล้วลองอีกครั้ง';
}

function loginDestination(){
  const requested=new URLSearchParams(location.search).get('returnTo');
  if(!requested?.startsWith('/')||requested.startsWith('//')||requested.includes('\\')||/[\u0000-\u001f\u007f]/.test(requested))return library;
  try{
    const target=new URL(requested,location.origin);
    if(target.origin!==location.origin||!['/library.html','/phase1-editor.html'].includes(target.pathname)||
      target.pathname==='/phase1-editor.html'&&target.searchParams.get('view')==='paper')return library;
    if(!target.hash&&location.hash)target.hash=location.hash;
    return target.pathname+target.search+target.hash;
  }catch{return library;}
}

const permissionName=action=>({
  create:'สร้างโครงเอกสาร',list:'ดูรายการในคลัง',read:'เปิดอ่านโครง',view:'เปิดดูโครงเอกสาร',
  review:'ยืนยันตรวจร่าง',edit:'แก้และบันทึกร่าง',versions:'ดูรุ่นที่เผยแพร่',publish:'เผยแพร่รุ่นเอกสาร',
  render:'สร้างเอกสารผ่าน API',schema:'อ่านโครงสร้างข้อมูลผ่าน API','docs.read':'เปิดคู่มือ API',pin:'เลือกรุ่นให้ API'
})[action]??'สิทธิ์เพิ่มเติม';
if(location.pathname==='/'){
  const destination=loginDestination();
  void fetch('/api/personal/me').then(r=>{if(r.ok)location.replace(destination);}).catch(()=>{});
  const form=document.querySelector('#login');
  const submit=form.querySelector('button');
  const feedback=document.querySelector('[role=status]');
  form.onsubmit=async e=>{
    e.preventDefault();
    if(submit.disabled)return;
    submit.disabled=true;feedback.textContent='กำลังเข้าสู่ระบบ…';
    try{
      const r=await fetch('/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form))),signal:AbortSignal.timeout(12000)});
      if(r.ok)location.replace(destination);
      else feedback.textContent=r.status===429?'กรุณาลองใหม่อีกครั้งในหนึ่งนาที':'เข้าสู่ระบบไม่สำเร็จ ตรวจชื่อผู้ใช้และรหัสผ่านแล้วลองอีกครั้ง';
    }catch{feedback.textContent='ติดต่อ FlowDoc ไม่สำเร็จ กรุณาลองใหม่';}
    finally{submit.disabled=false;}
  };
}else if(location.pathname==='/library.html'){
  // The catalog module captures its DOM controls before the shell rearranges them.
  const mount=()=>mountCatalog().catch(()=>{
    const message=document.querySelector('#catalog-start p');
    if(message){const retry=document.createElement('button');retry.textContent='ลองอีกครั้ง';retry.onclick=()=>location.reload();message.replaceChildren('เปิดคลังไม่สำเร็จ ',retry);}
  });
  if(document.readyState==='complete')void mount();
  else window.addEventListener('DOMContentLoaded',mount,{once:true});
}else if(location.pathname==='/phase1-editor.html'&&workspaceKey()&&new URLSearchParams(location.search).get('view')!=='paper'){
  const company=workspaceKey();
  void fetch('/api/workspaces',{signal:AbortSignal.timeout(8000)}).then(async response=>{
    if(!response.ok)return;
    const {items}=await response.json();
    const space=items.find(item=>item.company===company);
    const back=document.querySelector('#editor-library-link');
    if(!space?.displayName||!back)return;
    const existing=document.querySelector('.editor-workspace-name');
    const label=existing??document.createElement('span');
    label.textContent=workspaceLabel(items,company);label.className='editor-workspace-name';
    back.setAttribute('aria-label','กลับคลัง '+label.textContent);
    if(!existing)back.before(label,document.createTextNode(' / '));
    const creationScope=document.querySelector('#new-document-scope');
    if(creationScope?.textContent)creationScope.textContent=label.textContent+' · ยังไม่ได้บันทึกร่าง';
  }).catch(()=>{/* Existing Editor navigation still returns to this workspace. */});
}
async function mountCatalog(){
  {
    const account=document.querySelector('meta[name="flowdoc-account"]');
    const user=account?{login:decodeURIComponent(account.content)}:await (await fetch('/api/personal/me')).json();
    window.flowdocTheme?.configure(user.login);
    const catalogView=prepareCatalog(user.login);
    const logout=document.createElement('button');logout.textContent='ออกจากระบบ';
    logout.onclick=async()=>{const r=await fetch('/logout',{method:'POST'});if(r.ok||r.status===401)location.replace('/');};
    const response=await fetch('/api/workspaces');
    if(response.status===401){location.replace('/');return;}
    if(!response.ok)throw Error('Workspaces unavailable');
    const workspaceData=await response.json();
    const {items:spaces}=workspaceData;
    const company=workspaceKey();
    if(company&&!spaces.some(item=>item.company===company)){
      workspaceReceipt(user.login,null,'unavailable');
      location.replace(libraryUrl(null));
      return;
    }
    const settings=mountLibrarySidebar(logout,user.login,spaces,catalogView);
    const start=document.querySelector('#catalog-start');
    if(new URLSearchParams(location.search).has('manage')){
      if(start)start.querySelector('p').textContent='กำลังเปิดหน้าพื้นที่ทำงาน…';
      await mountInvitations(workspaceData,settings,user.login);
      start?.remove();
      document.querySelector('#workspace-view-title')?.focus({preventScroll:true});
    }else{
      if(start&&location.hash&&!document.documentElement.dataset.libraryRouteReady){
        start.querySelector('p').textContent='กำลังเปิดรายละเอียดโครงเอกสาร…';
        window.addEventListener('flowdoc:library-route-ready',()=>start.remove(),{once:true});
      }else start?.remove();
      await mountInvitations(workspaceData,settings,user.login);
    }
  }
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});

async function mountInvitations({items:spaces,assignedTagsCustomer},settings,login){
  const header=document.querySelector('.topbar');
  const picker=document.querySelector('.current-workspace');
  const dialog=document.createElement('dialog');
  dialog.className='library-preferences workspace-utility';
  dialog.setAttribute('aria-labelledby','company-dialog-title');
  const title=document.createElement('h2');title.id='company-dialog-title';
  const content=document.createElement('div'),status=document.createElement('p');
  status.setAttribute('role','status');
  function button(label,action){
    const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=action;return b;
  }
  const panelHeader=document.createElement('header');
  const closePanel=button('×',()=>dialog.close());
  closePanel.autofocus=true;
  closePanel.setAttribute('aria-label','ปิด');closePanel.title='ปิด';
  panelHeader.append(title,closePanel);
  content.className='company-content';
  dialog.append(panelHeader,content,status);document.body.append(dialog);
  let panelRequest=0;
  function open(label){
    panelRequest++;
    title.textContent=label;content.replaceChildren();status.textContent='';
    picker.closest('details').open=false;
    if(!dialog.open)dialog.showModal();
  }
  async function sendRequest(b,path,method,body,feedback=status,onConflict){
    b.disabled=true;
    try{
      const r=await fetch(path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body??{})});
      if(r.status===409){
        const {code}=await r.json().catch(()=>({}));
        feedback.textContent=conflictMessage(code);
        onConflict?.(code);
        return false;
      }
      if(!r.ok)throw Error(String(r.status));
      return r.status;
    }catch(error){
      feedback.textContent=error.message==='404'?'ไม่พบรายการนี้ในพื้นที่ทำงาน':error.message==='403'?'คุณไม่มีสิทธิ์ทำรายการนี้':error.message==='400'?'ตรวจข้อมูลก่อนส่งอีกครั้ง':'ติดต่อ Service ไม่สำเร็จ';
      return false;
    }finally{b.disabled=false;}
  }
  const bell=button('คำเชิญ',async()=>{
    open('คำเชิญ');
    const request=panelRequest;
    const r=await fetch('/api/invitations').catch(()=>null);
    if(!dialog.open||request!==panelRequest)return;
    if(!r?.ok){status.textContent='โหลดคำเชิญไม่ได้';content.append(button('ลองอีกครั้ง',bell.onclick));return;}
    const {items}=await r.json();
    if(!dialog.open||request!==panelRequest)return;
    if(!items.length)status.textContent='ยังไม่มีคำเชิญรอรับ';
    const invitationSpaces=[...spaces,...items.filter(item=>!spaces.some(space=>space.company===item.company))];
    for(const item of items){
      const row=document.createElement('div');row.className='workspace-invitation-row';
      const label=workspaceLabel(invitationSpaces,item.company);
      const info=document.createElement('div'),name=document.createElement('strong'),detail=document.createElement('p');
      name.textContent=label;detail.textContent='คำเชิญเข้าร่วม Workspace';
      info.append(name,detail);
      const accept=button('รับและเข้าพื้นที่',async()=>{
        if(closePanel.disabled)return;
        const controls=Array.from(content.querySelectorAll('.workspace-invitation-row button:enabled'));
        closePanel.disabled=true;
        controls.forEach(control=>control.disabled=true);
        status.textContent='กำลังเข้าร่วม '+label+'…';
        try{
          const result=await fetch('/api/invitations/'+encodeURIComponent(item.id)+'/accept',{
            method:'POST',signal:AbortSignal.timeout(12000)
          });
          if(result.ok){
            workspaceReceipt(login,item.company,'joined');
            location.assign(libraryUrl(item.company));
          }else if(result.status===404||result.status===410){
            detail.textContent='คำเชิญนี้ใช้ไม่ได้แล้ว';
            accept.hidden=true;
            status.textContent=detail.textContent;
            void updateCount();
          }else status.textContent=result.status===403?'บัญชีนี้ไม่มีสิทธิ์รับคำเชิญ':'รับคำเชิญไม่สำเร็จ กรุณาลองใหม่';
        }catch{status.textContent='ติดต่อ FlowDoc ไม่สำเร็จ กรุณาลองใหม่';}
        finally{closePanel.disabled=false;controls.forEach(control=>control.disabled=false);}
      });
      accept.className='primary';row.append(info,accept);content.append(row);
    }
  });
  bell.className='notification-toggle';bell.setAttribute('aria-haspopup','dialog');header.append(bell);
  const bellText=document.createElement('span'),bellCount=document.createElement('span');
  bellText.textContent='คำเชิญ';bellCount.className='notification-count';bellCount.hidden=true;
  bell.replaceChildren(icon('bell'),bellText,bellCount);
  async function updateCount(){
    const r=await fetch('/api/invitations').catch(()=>null);
    if(!r?.ok)return;
    const n=(await r.json()).items.length;
    bellCount.hidden=!n;bellCount.textContent=String(n);bellCount.setAttribute('aria-hidden','true');
    bell.title=n?'คำเชิญรอรับ '+n+' รายการ':'คำเชิญ';
    bell.setAttribute('aria-label',bell.title);
  }
  window.addEventListener('focus',updateCount);void updateCount();
  function createRequestKey(name){return 'flowdoc.workspace.request.'+JSON.stringify([login,name]);}
  const createSpace=button('สร้างพื้นที่ทำงาน',()=>{
    picker.closest('details').querySelector('summary').focus({preventScroll:true});
    open('สร้างพื้นที่ทำงาน');
    dialog.classList.add('workspace-create-dialog');
      const form=document.createElement('form'),label=document.createElement('label'),input=document.createElement('input');
      label.textContent='ชื่อพื้นที่ทำงาน';input.required=true;input.maxLength=80;label.append(input);
      const intro=document.createElement('p');intro.className='workspace-create-intro';intro.textContent='ตั้งชื่อพื้นที่สำหรับโครงเอกสารและสมาชิก';
      const hint=document.createElement('p');hint.className='workspace-create-hint';hint.id='workspace-create-hint';
      const defaultHint='แก้ชื่อได้ภายหลังจากการตั้งค่า';
      hint.textContent=defaultHint;input.setAttribute('aria-describedby',hint.id);input.autocomplete='off';
      input.oninput=()=>{
        const name=input.value.trim().normalize('NFC');
        const duplicate=spaces.some(space=>space.displayName===name);
        hint.textContent=duplicate?'ชื่อนี้ใช้ได้ ตัวสลับจะแสดงรหัสสั้นกำกับเพื่อให้เลือกถูกพื้นที่':defaultHint;
        hint.classList.toggle('is-duplicate',duplicate);
        status.textContent='';
      };
      const submit=document.createElement('button');submit.className='primary';submit.textContent='สร้างและเข้าพื้นที่';
      const cancel=button('ยกเลิก',()=>dialog.close());
      const footer=document.createElement('footer');footer.className='workspace-create-footer';
      footer.append(cancel,submit);
      form.append(intro,label,hint,status,footer);content.append(form);input.focus({preventScroll:true});
      form.onsubmit=async e=>{
        e.preventDefault();
        if(submit.disabled)return;
        const name=input.value.trim().normalize('NFC');
        if(!name){status.textContent='กรอกชื่อพื้นที่ทำงาน';input.focus();return;}
        submit.disabled=input.disabled=closePanel.disabled=cancel.disabled=true;status.textContent='กำลังสร้างพื้นที่ทำงาน…';
        try{
          const key=createRequestKey(name);
          let requestId=sessionStorage.getItem(key);
          if(!requestId){requestId=crypto.randomUUID();sessionStorage.setItem(key,requestId);}
          const response=await fetch('/api/companies',{
            method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,requestId}),
            signal:AbortSignal.timeout(15000)
          });
          if(!response.ok){
            status.textContent=response.status===400?'ตรวจชื่อพื้นที่ทำงานอีกครั้ง':response.status===403?'คุณไม่มีสิทธิ์สร้างพื้นที่ทำงาน':'สร้างพื้นที่ทำงานไม่สำเร็จ ลองส่งชื่อเดิมอีกครั้ง';
            return;
          }
          const created=await response.json();
          if(!isWorkspaceIdentity(created))throw Error('Invalid workspace identity');
          sessionStorage.removeItem(key);
          workspaceReceipt(login,created.company,'created');
          location.assign(libraryUrl(created.company));
        }catch{status.textContent='ยังยืนยันการสร้างพื้นที่ทำงานไม่ได้ ลองส่งชื่อเดิมอีกครั้ง';}
        finally{submit.disabled=input.disabled=closePanel.disabled=cancel.disabled=false;}
      };
  });
  dialog.addEventListener('cancel',e=>{if(closePanel.disabled)e.preventDefault();});
  dialog.addEventListener('close',()=>{if(dialog.classList.contains('workspace-create-dialog')){dialog.classList.remove('workspace-create-dialog');dialog.append(status);}});
  createSpace.className='workspace-create';createSpace.prepend(icon('plus'));
  createSpace.setAttribute('aria-haspopup','dialog');picker.append(createSpace);
  const response=await fetch('/api/company-management').catch(()=>null);
  const management=response?.ok?(await response.json()).items:[];
  const nav=document.createElement('div');nav.className='workspace-admin-entry';
  document.querySelector('#library-sidebar').append(nav);
  const layout=document.querySelector('.personal-library-layout');
  const libraryMain=layout.querySelector('main');
  const requested=new URLSearchParams(location.search).get('manage');
  async function showNavigation(){
    const company=workspaceKey();
    let displayName=workspaceLabel(spaces,company);
    const space=management.find(item=>item.company===company);
    const base=space?'/api/companies/'+encodeURIComponent(space.company):'';
    const views=new Map();
    const canTrash=space?.documentScopes&&space.canCreateTag;
    const canAudit=space?.documentScopes&&space.isOwner;
    const canEditReview=canAudit&&space.companyReviewRules;
    if(canEditReview)settings.setReviewRules({url:base+'/review-rules',name:displayName});
    const workspace=spaces.find(item=>(item.company??null)===company);
    const context={company,displayName,canReadGuide:Boolean(company&&workspace?.canReadGuide),isOwner:Boolean(space?.isOwner),canInvite:Boolean(space?.canInvite)};
    const pageContext=document.documentElement.dataset;
    pageContext.workspaceGuide=String(context.canReadGuide);
    pageContext.workspaceOwner=String(context.isOwner);
    const receipt=workspaceReceipt(login,company);
    settings.setCatalogContext({...context,receipt});
    window.dispatchEvent(new CustomEvent('flowdoc:workspace-context',{detail:context}));
    if(space?.isOwner&&isWorkspaceIdentity(workspace))settings.setWorkspace({...workspace,label:displayName});
    window.addEventListener('flowdoc:workspace-identities',()=>{
      const label=workspaceLabel(spaces,company);
      if(displayName===label)return;
      displayName=label;
      context.displayName=displayName;
      if(canEditReview)settings.setReviewRules({url:base+'/review-rules',name:displayName});
      if(space?.isOwner&&isWorkspaceIdentity(workspace)){
        const latest=spaces.find(item=>item.workspaceId===workspace.workspaceId);
        settings.setWorkspace({...latest,label:displayName});
      }
      settings.setCatalogContext({...context,receipt:null});
      window.dispatchEvent(new CustomEvent('flowdoc:workspace-context',{detail:context}));
    });
    const adminGroups=[];
    const addView=(id,label,action)=>views.set(id,{label,action});
    function destination(id,label,symbol){
      const link=document.createElement('a');
      link.className='workspace-link';
      link.href=libraryUrl(company,id);
      const text=document.createElement('span');text.textContent=label;
      if(symbol)link.append(icon(symbol));
      link.append(text);
      link.title=label;link.setAttribute('aria-label',label);
      return link;
    }
    const title=document.createElement('h1'),content=document.createElement('div'),status=document.createElement('p');
    title.id='workspace-view-title';title.tabIndex=-1;
    content.className='workspace-view-content';
    status.setAttribute('role','status');
    function open(label){
      title.textContent=label;content.replaceChildren();status.textContent='';
    }
    const send=(control,url,method,body,onConflict)=>sendRequest(control,url,method,body,status,onConflict);
    if(typeof assignedTagsCustomer==='string' && assignedTagsCustomer && (!company||company===assignedTagsCustomer)){
      addView('team','แท็กที่ทีมมอบ',async()=>{
        const {showTeamTags}=await import('/team-tag-removal.js');
        await showTeamTags({open,content,status,button,expectedCustomer:assignedTagsCustomer,
          displayName:workspaceLabel(spaces,assignedTagsCustomer)});
      });
    }
    const label='สมาชิกและคำเชิญ';
    let workspaceActive=true;
    window.addEventListener('flowdoc:workspace-unavailable',event=>{
      if(!company||event.detail!==company)return;
      workspaceActive=false;
      settings.setReviewRules(null);
      settings.setWorkspace(null);
      if(requested)location.replace(libraryUrl(company));
    });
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
          place.textContent='คลังโครงเอกสาร → สร้างโครงเอกสาร';purpose.textContent='สร้างโครงและกลับมาแก้ใบที่ตนสร้างได้ขณะถือสิทธิ์นี้';image.hidden=true;return;
        }
        place.textContent=example?example[0]:label;
        purpose.textContent=example?example[1]:'ยังไม่มีภาพตัวอย่างของความสามารถนี้';
        image.hidden=!example;
        if(example){image.alt='ตัวอย่างในชุดทดลอง · '+example[0];image.src='/library-covers/permission-'+(action==='read'?'view':action)+'.png';}
      }
      return {preview,show};
    }
    function node(type,text,css){
      const element=document.createElement(type);
      if(text)element.textContent=text;
      if(css)element.className=css;
      return element;
    }
    function sourceText(source){
      if(source.kind==='owner')return 'เจ้าของ '+displayName;
      if(source.kind==='creator')return 'ผู้สร้างโครงที่ยังมีสิทธิ์สร้างในพื้นที่ทำงาน';
      return tagName(source.tag)+' · '+(source.kind==='team'?'ทีม ':'พื้นที่ ')+source.issuer;
    }
    function companyImpactPanel(impact){
      const panel=node('section','','access-impact');
      panel.setAttribute('aria-label','ผลกระทบทั้งพื้นที่ทำงาน');
      panel.append(heading('ผลกระทบทั้งพื้นที่ทำงาน · '+impact.documentCount+' โครง'));
      const {groups,create}=impact;
      function group(label,docs,hidden){
        if(!docs.length&&!hidden)return;
        const section=node('div');
        section.append(node('strong',label));
        const list=node('ul');
        for(const d of docs){
          if(!d.remainingSources){
            list.append(node('li',d.name+' · '+d.actions.map(action=>permissionName(action)).join(' · ')));
            continue;
          }
          const item=node('li',d.name),bySource=new Map();
          for(const action of d.actions){
            const label=[...new Set(d.remainingSources[action].map(source=>sourceText(source)+
              (source.via==='edit'&&action==='read'?' (จากสิทธิ์แก้ร่าง)':'')))].join(' / ');
            if(!bySource.has(label))bySource.set(label,[]);
            bySource.get(label).push(permissionName(action));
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
      if(!impact.documentCount)panel.append(node('span','พื้นที่ทำงานนี้ยังไม่มีโครงเอกสาร'));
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
      content.replaceChildren(view);
      if(canEditReview){
        const rules=button('กติกาการตรวจร่าง',()=>settings.open('review'));
        rules.className='access-review-settings';
        rules.setAttribute('aria-haspopup','dialog');
        content.append(rules);
      }
      view.textContent='กำลังอ่านสมาชิกและโครงเอกสาร…';
      const directory=await fetch(base+'/access-directory').catch(()=>null);
      if(!view.isConnected)return;
      if(!directory?.ok){view.textContent=directory?.status===403?'คุณไม่มีสิทธิ์ตรวจข้อมูลส่วนนี้':'อ่านรายชื่อและโครงเอกสารไม่ได้';return;}
      const {members,docs}=await directory.json();
      if(!members.length||!docs.length){
        view.textContent=members.length?'ยังไม่มีโครงเอกสารในพื้นที่นี้':'ยังไม่มีสมาชิกที่ตรวจสิทธิ์ได้';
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
      const initial=new URLSearchParams(location.search);
      const loginHint=initial.get('memberId'),documentHint=initial.get('documentId');
      if(members.some(item=>item.login===loginHint))member.value=loginHint;
      else if(members.length===1&&!loginHint)member.selectedIndex=1;
      if(docs.some(item=>item.id===documentHint))doc.value=documentHint;
      else if(docs.length===1&&!documentHint)doc.selectedIndex=1;
      if(documentHint&&doc.value===documentHint){
        const back=node('a','‹ กลับไปที่โครงเอกสาร','workspace-related-link');
        back.href=exactDocumentLink(company,documentHint);content.prepend(back);
      }
      view.replaceChildren(fields,body);
      let request=0;
      let removal=null;
      function currentBlock(row,current){
        if(row.action==='review'&&current?.review?.blocker==='independent_reviewer_required'){
          return 'ผู้ตรวจต้องเป็นคนอื่น เพราะสมาชิกคนนี้ร่วมแก้ร่างปัจจุบัน';
        }
        if(row.action==='publish'&&row.allowed&&current){
          if(!current.revision)return 'บันทึกร่างก่อนเผยแพร่';
          if(current.review?.required&&!current.review.evidenceMatchesCurrent)return 'ต้องยืนยันตรวจร่างครั้งนี้ก่อนเผยแพร่';
        }
        if(row.action==='review'&&row.allowed&&current?.review?.blocker==='no_draft')return 'บันทึกร่างก่อนยืนยันตรวจร่าง';
      }
      function renderAction(row,was,current){
        const line=node('div','','access-row');
        const blocked=currentBlock(row,current);
        const status=blocked?'ติดเงื่อนไข':row.allowed?(was?'คงสิทธิ์':'ได้สิทธิ์'):(was?'เสียสิทธิ์':'ไม่มีสิทธิ์');
        line.dataset.allowed=String(row.allowed);
        if(blocked)line.dataset.blocked='true';
        line.append(node('strong',permissionName(row.action)),node('span',status,'access-state'));
        const sources=[...new Set(row.sources.map(source=>sourceText(source)+(source.via==='edit'&&row.action==='read'?' (จากสิทธิ์แก้ร่าง)':'')))];
        if(sources.length){
          const caption=row.action==='review'&&!row.allowed?'มีแท็กตรวจ แต่ยังขาดสิทธิ์เปิดอ่าน · ':'';
          line.append(node('small',caption+sources.join(' / '),'access-sources'));
        }
        if(blocked)line.append(node('p',blocked,'access-condition'));
        return line;
      }
      async function load(message=''){
        const token=++request;
        body.replaceChildren();
        if(!member.value||!doc.value){
          body.append(node('p',!member.value&&!doc.value?'เลือกสมาชิกและโครงเอกสารเพื่อดูสิทธิ์':!member.value?'เลือกสมาชิกเพื่อดูสิทธิ์ในโครงนี้':'เลือกโครงเอกสารเพื่อตรวจสิทธิ์ของสมาชิก','access-scope'));
          return;
        }
        const memberLogin=member.value;
        const personPath=base+'/members/'+encodeURIComponent(memberLogin);
        const query=removal?'?'+new URLSearchParams({removeKind:removal.kind,issuer:removal.issuer,tag:removal.tag}):'';
        const pending=node('p','กำลังตรวจสิทธิ์…','access-scope');
        pending.setAttribute('role','status');
        body.append(pending);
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
        if(state.removals.length){options.classList.add('access-removal-picker');body.append(options);}
        const list=node('div','','access-results');
        const previous=new Map(state.actions.map(row=>[row.action,row.allowed]));
        const rights=removal?state.after:state.actions;
        if(removal){
          const lost=rights.filter(row=>previous.get(row.action)&&!row.allowed);
          const remaining=rights.filter(row=>row.allowed);
          const summary=node('div','','access-impact');
          summary.append(node('strong',lost.length?'จะเสียสิทธิ์ '+lost.map(r=>permissionName(r.action)).join(' · '):'สิทธิ์ในโครงนี้คงเดิม'),
            node('span','หลังถอน '+memberLogin+' ยังมี '+remaining.length+' สิทธิ์ใน '+state.document.name));
          if(state.companyImpact)body.append(companyImpactPanel(state.companyImpact));
          body.append(summary);
          const rest=rights.filter(row=>!row.allowed&&!previous.get(row.action));
          for(const row of [...lost,...remaining,...rest])list.append(renderAction(row,previous.get(row.action)));
        }else{
          const overview=node('div','','access-overview');
          const identity=node('div');
          identity.append(heading('สิทธิ์ของ '+memberLogin),node('p',state.document.name,'access-document'));
          if(space.members?.some(m=>m.login===memberLogin&&m.isOwner)){
            identity.append(node('small','สิทธิ์จากการเป็นเจ้าของพื้นที่','access-owner'));
          }
          if(state.current?.revision){
            const review=state.current.review;
            const reviewStatus=review?.evidenceMatchesCurrent?' · ตรวจแล้ว':review?.required?' · รอตรวจ':'';
            identity.append(node('small','ร่างที่บันทึกครั้งที่ '+state.current.revision+reviewStatus,'access-revision'));
          }
          overview.append(identity);
          if(space.isOwner&&space.members?.some(m=>m.login===memberLogin&&m.accepted&&!m.isOwner)){
            const grant=node('a','มอบสิทธิ์','workspace-related-link');
            grant.href=workspaceRoute(company,'members',{memberId:memberLogin,giveAccess:'1'});
            overview.append(grant);
          }
          body.append(overview);
          for(const [label,actions] of [
            ['การมองเห็น',['list','read','versions']],
            ['การทำงานกับร่าง',['edit','review']],
            ['การเผยแพร่',['publish','pin']]
          ]){
            const group=node('section','','access-action-group');
            group.append(node('h4',label));
            for(const action of actions){
              const row=rights.find(item=>item.action===action);
              if(row)group.append(renderAction(row,false,state.current));
            }
            list.append(group);
          }
        }
        body.append(list);
        if(removal){
          const grant=state.removals.find(item=>item.kind===removal.kind&&item.issuer===removal.issuer&&item.tag===removal.tag);
          if(grant?.canApply&&removal.kind==='direct'&&space.isOwner){
            const tag=removal.tag;
            const note=node('p','การถอนแท็ก'+tagName(tag)+' มีผลกับทุกโครงของ '+memberLogin+' ใน '+displayName,'access-scope');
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
              removal=null;await load('ถอนแท็ก'+tagName(tag)+' แล้ว · สิทธิ์ด้านล่างอ่านจาก '+displayName+' หลังบันทึก');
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
      title.textContent='เชิญสมาชิก';
      status.textContent='';
      const form=document.createElement('form'),field=document.createElement('label'),login=document.createElement('input');
      form.className='workspace-people-invite';
      field.textContent='ชื่อบัญชี FlowDoc';login.required=true;login.autocomplete='off';login.placeholder='กรอกชื่อบัญชีที่มีอยู่';field.append(login);
      const submit=document.createElement('button');submit.type='submit';submit.textContent='ส่งคำเชิญ';submit.className='primary';
      const commands=node('div','','workspace-people-actions');
      commands.append(button('กลับไปรายชื่อ',roster),submit);
      form.append(field,node('p','เมื่อผู้รับตอบรับจากเมนูคำเชิญ คุณจะให้สิทธิ์กับโครงที่เขาต้องใช้ได้','workspace-people-muted'),commands);
      form.onsubmit=async e=>{
        e.preventDefault();const name=login.value.trim();if(!name)return login.focus({preventScroll:true});
        const result=await send(submit,base+'/invitations','POST',{login:name});
        if(result){
          const url=new URL(location.href);
          url.searchParams.set('people','invitations');
          history.replaceState(history.state,'',url);
          const latest=await roster();
          if(latest){
            status.textContent=result===201?'ส่งคำเชิญให้ '+name+' แล้ว · รอตอบรับ':
              latest.members.some(m=>m.login===name&&m.accepted)?name+' เป็นสมาชิกอยู่แล้ว':name+' มีคำเชิญรอตอบรับอยู่แล้ว';
            title.focus({preventScroll:true});
          }
        }
      };
      content.replaceChildren(form);login.focus({preventScroll:true});
    }
    function documentScopeLabels(docs){
      const counts=new Map();
      for(const {name} of docs)counts.set(name,(counts.get(name)??0)+1);
      return new Map(docs.map(({id,name})=>[id,counts.get(name)>1?name+' · '+id.slice(0,8):name]));
    }
    function describeScopes(rules,docs){
      const names=documentScopeLabels(docs);
      const list=node('dl','','workspace-people-scopes');
      for(const rule of rules.filter(rule=>rule.all||rule.docs.length)){
        const scope=rule.action==='create'?'พื้นที่ทำงานนี้':rule.all?'ทุกโครง รวมโครงใหม่':
          rule.docs.map(id=>names.get(id)??id).join(' · ');
        list.append(node('dt',permissionName(rule.action)),node('dd',scope));
      }
      return list;
    }
    function openMemberAccess(latest,member,suggestedTag){
      title.textContent='สิทธิ์ของ '+member.login;
      status.textContent='';
      const toolbar=node('div','','workspace-people-toolbar');
      toolbar.append(node('p','เลือกแท็กที่จะมอบใน '+displayName,'workspace-people-muted'),button('กลับไปรายชื่อ',roster));
      const tags=node('div','','workspace-people-grants');
      const creatable=latest.canCreateTag&&latest.documentScopes;
      if(creatable){
        const link=destination('tags','สร้างชุดสิทธิ์');
        link.href=workspaceRoute(company,'tags',{memberId:member.login,newTag:'1'});
        link.classList.add('workspace-related-link');toolbar.append(link);
      }
      content.replaceChildren(toolbar,tags);
      const manageable=[...latest.tags].sort((left,right)=>Number(right===suggestedTag)-Number(left===suggestedTag));
      const assignable=manageable.some(tag=>!member.tags.includes(tag)&&latest.tagActions?.[tag]?.length);
      if(!assignable)tags.append(node('p',creatable?'ยังไม่มีแท็กพร้อมมอบเพิ่มเติม สร้างชุดสิทธิ์แล้วกลับมาเลือกได้':'ยังไม่มีแท็กพร้อมมอบเพิ่มเติม','workspace-people-muted'));
      let pending;
      async function confirmGrant(tag,info,trigger){
        pending?.remove();
        const review=node('div','','workspace-people-grant-review');
        const feedback=node('p');
        feedback.setAttribute('role','status');
        review.append(feedback);info.append(review);pending=review;
        if(latest.isOwner&&latest.documentScopes){
          feedback.textContent='กำลังอ่านขอบเขตของแท็ก…';
          const response=await fetch(base+'/tag-scopes?tag='+encodeURIComponent(tag)).catch(()=>null);
          if(!review.isConnected)return;
          if(!response?.ok){feedback.textContent='อ่านขอบเขตไม่สำเร็จ กดลองให้สิทธิ์อีกครั้ง';return;}
          const {rules,docs}=await response.json();
          if(!review.isConnected)return;
          const scope=describeScopes(rules,docs);
          if(!scope.childElementCount){feedback.textContent='แท็กนี้ยังไม่มีสิทธิ์ที่ใช้งานได้';return;}
          review.append(scope);
        }
        feedback.textContent='มอบแท็ก '+tagName(tag)+' ให้ '+member.login+'?';
        const commands=node('div','','workspace-people-actions');
        const cancel=button('ยกเลิก',()=>{review.remove();trigger.focus();});
        const confirm=button('ยืนยันให้สิทธิ์',async()=>{
          const locked=[cancel,...tags.querySelectorAll('.workspace-people-grant>button:enabled')];
          for(const control of locked)control.disabled=true;
          const ok=await send(confirm,base+'/members/'+encodeURIComponent(member.login)+'/tags/'+encodeURIComponent(tag),'PUT');
          for(const control of locked)control.disabled=false;
          if(!ok||!review.isConnected)return;
          if(await roster())status.textContent='มอบแท็ก '+tagName(tag)+' ให้ '+member.login+' แล้ว';
          title.focus({preventScroll:true});
        });
        confirm.className='primary';
        commands.append(cancel,confirm);review.append(commands);confirm.focus({preventScroll:true});
      }
      for(const tag of manageable){
        const active=member.tags.includes(tag);
        const line=node('div','','member-row workspace-people-grant');
        const info=node('div');
        const actions=latest.tagActions?.[tag];
        const abilities=node('small',actions?.length?actions.map(permissionName).join(' · '):'ยังไม่ได้กำหนดความสามารถ');
        abilities.id='company-tag-ability-'+tags.children.length;
        info.append(node('strong',tagName(tag)),abilities);
        const change=button(active?'ถอนแท็ก':'มอบแท็ก',()=>{
          if(active)void confirmDirectTag(member.login,tag);
          else void confirmGrant(tag,info,change);
        });
        change.disabled=!Array.isArray(actions)||(!active&&!actions.length);
        change.classList.toggle('primary',!active&&tag===suggestedTag&&!change.disabled);
        change.setAttribute('aria-describedby',abilities.id);
        change.setAttribute('aria-label',change.textContent+' '+tagName(tag));
        line.append(info,change);tags.append(line);
      }
      title.focus({preventScroll:true});
    }
    async function roster(){
      title.textContent=label;status.textContent='กำลังโหลดรายชื่อ…';
      const r=await fetch('/api/company-management').catch(()=>null);
      const latest=r?.ok?(await r.json()).items.find(x=>x.company===space.company):null;
      content.replaceChildren();
      if(!latest?.members){status.textContent='โหลดรายชื่อไม่ได้';content.append(button('ลองอีกครั้ง',roster));return;}
      status.textContent='';
      const wants=new URLSearchParams(location.search).get('people');
      const canManageTeams=latest.isOwner&&space.documentScopes;
      const selected=wants==='invitations'||canManageTeams&&wants==='teams'?wants:'members';
      const toolbar=node('div','','workspace-people-toolbar');
      const tabs=node('nav','','workspace-people-tabs');
      tabs.setAttribute('aria-label','มุมมองสมาชิก');
      function addTab(view,text){
        const link=destination('members',text);
        link.href=workspaceRoute(company,'members',{people:view==='members'?null:view});
        if(view===selected)link.setAttribute('aria-current','page');
        tabs.append(link);
      }
      addTab('members','สมาชิก');
      addTab('invitations','คำเชิญที่ส่ง');
      toolbar.append(tabs);
      if(latest.canInvite){const invite=button('เชิญสมาชิก',inviteForm);invite.className='primary';toolbar.append(invite);}
      const people=node('div','','workspace-people-roster');
      content.append(toolbar,people);
      const controls=canManageTeams?await import('/company-offboarding.js'):null;
      if(!people.isConnected)return latest;
      const offboard=args=>controls.offboardingControl({company:displayName,base,title,content,status,button,back:roster,permissionName,tagName,...args});
      const direct=m=>m.tags.some(tag=>!Array.isArray(latest.tagActions?.[tag])||latest.tagActions[tag].length);
      const groups=[
        ['owner','เจ้าของพื้นที่',m=>m.isOwner],
        ['needs-access','รอให้สิทธิ์',m=>!m.isOwner&&m.accepted&&!direct(m)],
        ['ready','สมาชิกที่มีสิทธิ์',m=>!m.isOwner&&m.accepted&&direct(m)],
        ['pending','คำเชิญรอตอบรับ',m=>!m.isOwner&&!m.accepted],
      ];
      for(const [kind,groupName,include] of groups){
        if(selected==='teams'||(selected==='invitations')!==(kind==='pending'))continue;
        const members=latest.members.filter(include);
        if(!members.length)continue;
        const group=node('section','','workspace-people-group');
        group.dataset.memberGroup=kind;
        const label=node('h2',groupName),count=node('span',String(members.length),'workspace-people-count');
        const groupHeader=node('header','','workspace-people-group-title');
        groupHeader.append(label,count);group.append(groupHeader);people.append(group);
        for(const m of members){
          const row=node('div','','member-row workspace-people-row');
          const person=node('div','','workspace-people-person');
          const avatar=node('span',Array.from(m.login)[0]?.toLocaleUpperCase(),'workspace-people-avatar');
          avatar.setAttribute('aria-hidden','true');
          const info=node('div','','workspace-people-person-info');
          const sub=m.isOwner?'มีสิทธิ์จากสถานะเจ้าของ':!m.accepted?'รอผู้รับเปิดเมนูคำเชิญ':
            direct(m)?'แท็กที่ Workspace มอบให้':'ยังไม่มีสิทธิ์ที่ Workspace มอบโดยตรง';
          info.append(node('strong',m.login),node('small',sub));
          if(m.accepted&&!m.isOwner&&m.tags.length){
            const chips=node('div','','workspace-people-tags');
            for(const tag of m.tags)chips.append(node('span',tagName(tag)));
            info.append(chips);
          }
          person.append(avatar,info);row.append(person);group.append(row);
          const actions=node('div','','workspace-row-actions workspace-people-actions');
          if(m.accepted&&!m.isOwner&&(latest.tags.length||latest.canCreateTag&&latest.documentScopes)){
            const edit=button(direct(m)?'จัดการสิทธิ์':'ให้สิทธิ์',()=>openMemberAccess(latest,m));
            edit.setAttribute('aria-label',edit.textContent+' '+m.login);
            if(!direct(m))edit.className='primary';
            actions.append(edit);
          }
          if(m.accepted&&canAudit&&!m.isOwner){
            const access=destination('access','ตรวจสิทธิ์','list');
            access.href=workspaceRoute(company,'access',{memberId:m.login});
            access.setAttribute('aria-label','ตรวจสิทธิ์ของ '+m.login);
            access.classList.add('workspace-related-link');actions.append(access);
          }
          row.append(actions);
          if(controls&&!m.isOwner){
            const more=document.createElement('details'),trigger=document.createElement('summary');
            more.className='workspace-row-menu';trigger.textContent='⋯';
            trigger.setAttribute('aria-label','ตัวเลือกสมาชิก '+m.login);
            more.append(trigger,offboard({person:m}));
            trigger.onclick=()=>{
              for(const menu of content.querySelectorAll('.workspace-row-menu[open]'))if(menu!==more)menu.open=false;
            };
            more.onkeydown=event=>{
              if(event.key==='Escape'&&more.open){event.stopPropagation();more.open=false;trigger.focus();}
            };
            actions.append(more);
          }
        }
      }
      if(selected==='invitations'&&!people.childElementCount)people.append(node('p','ยังไม่มีคำเชิญรอตอบรับ','workspace-people-muted'));
      if(controls){
        const teams=await fetch(base+'/offboarding/teams').catch(()=>null);
        if(!people.isConnected)return latest;
        if(!teams?.ok){
          if(selected==='teams'){status.textContent='โหลดทีมที่ได้รับมอบหมายไม่ได้';people.append(button('ลองอีกครั้ง',roster));}
          return latest;
        }
        const {teams:items}=await teams.json();
        if(!people.isConnected)return latest;
        if(items.length||selected==='teams')addTab('teams','ทีมที่ได้รับมอบหมาย');
        if(selected==='teams'){
          if(!items.length)people.append(node('p','ยังไม่มีทีมที่ได้รับมอบหมาย','workspace-people-muted'));
          for(const team of items)people.append(offboard({team}));
        }
      }
      return latest;
    }
    if(canTrash){
      async function loadTrash(){
        const r=await fetch(base+'/document-trash').catch(()=>null);
        if(!r?.ok)throw Error('โหลดถังขยะไม่ได้ กรุณาลองใหม่อีกครั้ง');
        return (await r.json()).items;
      }
      function changeTrash(item,restore,onDone){
        const modal=document.createElement('dialog');
        modal.className='library-preferences workspace-utility workspace-confirm';
        const heading=document.createElement('h2');heading.id='workspace-trash-confirm';
        heading.textContent=restore?'กู้คืนโครงเอกสาร':'ย้ายโครงเอกสารไปถังขยะ';
        modal.setAttribute('aria-labelledby',heading.id);
        const details=document.createElement('p');
        details.textContent='“'+item.name+'” · '+displayName+' · ร่างปัจจุบันและ '+item.versions+' รุ่น';
        const note=document.createElement('p');
        note.textContent=restore
          ?'เมื่อกู้คืน สมาชิกที่มีแท็กครอบคลุมทุกโครงจะกลับมาใช้โครงนี้ได้ หากต้องการให้สมาชิกที่ใช้สิทธิ์รายโครงหรือ API เข้าถึงอีก ให้มอบสิทธิ์ใหม่'
          :'การย้ายจะถอนสิทธิ์รายโครงและสิทธิ์ API ของโครงนี้ หากกู้คืนจะต้องมอบสิทธิ์เหล่านี้ใหม่ กู้คืนได้ภายใน 30 วัน';
        const feedback=document.createElement('p');feedback.setAttribute('role','status');
        const footer=document.createElement('footer');
        const cancel=button('ยกเลิก',()=>modal.close());
        const confirm=button(restore?'กู้คืนโครง':'ย้ายไปถังขยะ',async()=>{
          cancel.disabled=confirm.disabled=true;
          const result=await fetch(base+'/document-trash/'+encodeURIComponent(item.id)+'/'+(restore?'restore':'trash'),{method:'POST'}).catch(()=>null);
          if(!result?.ok){
            feedback.textContent=result?.status===403?'คุณไม่มีสิทธิ์ทำรายการนี้แล้ว':'ทำรายการไม่สำเร็จ กรุณาตรวจสถานะล่าสุด';
            cancel.disabled=confirm.disabled=false;return;
          }
          modal.close();await onDone();
        });
        confirm.className=restore?'primary':'workspace-danger';
        footer.append(cancel,confirm);
        modal.append(heading,details,note,feedback,footer);
        modal.addEventListener('cancel',event=>{if(confirm.disabled)event.preventDefault();});
        modal.addEventListener('close',()=>modal.remove(),{once:true});
        document.body.append(modal);modal.showModal();cancel.focus();
      }
      async function renderTrash(){
        content.replaceChildren();status.textContent='กำลังโหลดถังขยะ…';
        const items=(await loadTrash()).filter(item=>item.trashedAt);
        status.textContent=items.length?'':'ถังขยะว่าง';
        for(const item of items){
          const row=document.createElement('div'),info=document.createElement('div');
          row.className='member-row';info.append(heading(item.name));
          const meta=document.createElement('small');
          meta.textContent=item.versions+' รุ่น · กู้ได้ถึง '+new Date(item.restoreUntil).toLocaleString('th-TH');
          info.append(meta);
          row.append(info,button('กู้คืน',()=>changeTrash(item,true,async()=>{
            await renderTrash().catch(error=>{status.textContent=error.message;});
          })));
          content.append(row);
        }
      }
      addView('trash','ถังขยะ',renderTrash);
      if(!requested){
        const trash=destination('trash','ถังขยะ','trash');trash.className='catalog-trash';
        const catalogMenu=node('details','','catalog-actions'),catalogMenuTrigger=node('summary','เมนูคลัง');
        catalogMenu.append(catalogMenuTrigger,trash);
        catalogMenu.onkeydown=event=>{
          if(event.key==='Escape'&&catalogMenu.open){catalogMenu.open=false;catalogMenuTrigger.focus();}
        };
        libraryMain.querySelector('.hero').append(catalogMenu);
        const cards=document.querySelector('#cards');
        function attachTrashActions(){
          if(!workspaceActive)return;
          for(const card of cards.querySelectorAll('article[data-template-id]')){
            const actions=card.querySelector('.menu-actions');
            if(!actions||actions.querySelector('.trash-command'))continue;
            const command=button('ย้ายไปถังขยะ',async()=>{
              command.disabled=true;
              const feedback=document.querySelector('#status');
              try{
                const item=(await loadTrash()).find(row=>row.id===card.dataset.templateId&&!row.trashedAt);
                if(!item){feedback.textContent='รายการนี้เปลี่ยนแล้ว กรุณารีเฟรชคลัง';return;}
                changeTrash(item,false,()=>{
                  card.querySelector('details').open=false;
                  document.querySelector('#refresh')?.click();
                  catalogMenuTrigger.focus({preventScroll:true});
                });
              }catch(error){feedback.textContent=error.message;}
              finally{command.disabled=false;}
            });
            command.className='trash-command';actions.append(command);
          }
        }
        new MutationObserver(attachTrashActions).observe(cards,{childList:true});
        attachTrashActions();
      }
    }
    if(space){
      if(space.members)addView('members',label,async()=>{
        const latest=await roster();
        const url=new URL(location.href);
        if(latest?.canInvite&&url.searchParams.get('invite')==='1'){
          url.searchParams.delete('invite');
          history.replaceState(history.state,'',url);
          inviteForm();
        }else if(latest&&url.searchParams.get('giveAccess')==='1'){
          const member=latest.members.find(item=>item.login===url.searchParams.get('memberId')&&item.accepted&&!item.isOwner);
          const tag=url.searchParams.get('accessTag');
          for(const key of ['giveAccess','memberId','accessTag'])url.searchParams.delete(key);
          history.replaceState(history.state,'',url);
          if(member&&(latest.tags.length||latest.canCreateTag&&latest.documentScopes))openMemberAccess(latest,member,tag);
          else status.textContent='สมาชิกหรือสิทธิ์จัดการเปลี่ยนไป กรุณาตรวจรายชื่อล่าสุด';
        }
      });
      if(canAudit){
        addView('access','ตรวจสิทธิ์รายโครง',inspectAccess);
        addView('history','ประวัติการเปลี่ยนสิทธิ์',async()=>{
          const {showHistory}=await import('/permission-history.mjs');await showHistory(content,base);
        });
      }
    }
    if(space&&(space.tags.length||space.canCreateTag))addView('tags','แท็กและสิทธิ์',async()=>{
      const opening=new URLSearchParams(location.search);
      const accessRecipient=opening.get('newTag')==='1'?opening.get('memberId'):null;
      async function list(recipient=null,expandTag=null,notice=''){
        const r=await fetch('/api/company-management').catch(()=>null);
        const fresh=r?.ok?(await r.json()).items.find(x=>x.company===company):null;
        content.replaceChildren();
        if(!fresh){status.textContent='โหลดแท็กไม่ได้';content.append(button('ลองอีกครั้ง',()=>list(recipient)));return;}
        title.textContent='แท็กและสิทธิ์';
        const manageKeys=fresh.isOwner&&context.isOwner&&workspace?.workspaceId;
        let keyData;
        if(manageKeys){
          const res=await fetch(keyApiPath(workspace.workspaceId),{cache:'no-store'}).catch(()=>null);
          if(res?.ok)keyData=await res.json().catch(()=>null);
          if(!keyData?.tagRevision){
            status.textContent='อ่านสมาชิกระบบไม่ได้ กรุณาโหลดใหม่เพื่อตรวจผลก่อนลบแท็ก';
            content.append(button('โหลดข้อมูลล่าสุด',()=>list()));keyData=null;
          }
        }
        if(notice&&keyData)status.textContent=notice;
        async function editTag(tag,member=null){
          let scoped;
          if(fresh.documentScopes){
            const response=await fetch(base+'/tag-scopes?tag='+encodeURIComponent(tag??'')).catch(()=>null);
            if(!response?.ok){status.textContent='โหลดขอบเขตโครงเอกสารไม่ได้';return;}
            scoped=await response.json();
          }
          title.textContent=tag?'แก้สิทธิ์ · '+tag:'สร้างแท็ก';
          const back=member?destination('members','กลับไปให้สิทธิ์ '+member.login):button('กลับไปที่แท็ก',()=>list());
          if(member){
            back.href=workspaceRoute(company,'members',{memberId:member.login,giveAccess:'1'});
            back.classList.add('workspace-related-link');
          }
          content.replaceChildren(back);status.textContent='';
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
          const workspaceApiActions=new Set([...apiKeyPermissions.map(([key])=>key),'edit']);
          const legacyApiActions=new Set(['list','read','edit','versions','schema','render']);
          function scopedAction(parent,key,name){
            const items=branch(parent,name),saved=scoped.rules.find(r=>r.action===key);
            const summary=items.previousElementSibling;
            summary.onfocus=summary.onpointerenter=summary.onclick=()=>show(key,name);
            const checkbox=(text,checked,group=items)=>{
              const label=document.createElement('label'),box=document.createElement('input');
              label.className='tag-action-choice';box.type='checkbox';box.checked=checked;label.append(box,text);group.append(label);
              const inspect=()=>show(key==='read'?'view':key,name);
              label.onpointerenter=inspect;box.onfocus=inspect;return box;
            };
            const all=checkbox('ทุกโครง รวมโครงใหม่',Boolean(saved?.all));
            const docs=scoped.docs.map(doc=>({doc,box:checkbox(doc.name,all.checked||Boolean(saved?.docs.includes(doc.id)))}));
            const canRegrant=(scoped.legacyApi&&legacyApiActions.has(key))||(scoped.workspaceApi&&workspaceApiActions.has(key));
            const restored=canRegrant?docs.filter(({doc})=>doc.apiRegrantRequired===true):[];
            let apiGroup;
            if(restored.length){
              apiGroup=node('fieldset','','tag-api-regrant');
              apiGroup.append(node('legend','ให้ API ใช้โครงที่กู้คืนอีกครั้ง'),
                node('p','ตัวเลือกนี้มีผลเฉพาะ API สมาชิกที่มีสิทธิ์ทุกโครงใช้โครงที่กู้คืนได้ตามสิทธิ์เดิม','muted'));
              for(const entry of restored)entry.apiBox=checkbox(entry.doc.name,Boolean(saved?.docs.includes(entry.doc.id)),apiGroup);
              items.append(apiGroup);
            }
            const sync=()=>{
              all.indeterminate=!all.checked&&docs.some(d=>d.box.checked);
              if(apiGroup)apiGroup.hidden=!all.checked;
            };
            all.onchange=()=>{for(const d of docs)d.box.checked=all.checked;sync();};
            for(const d of docs)d.box.onchange=()=>{
              if(all.checked){
                for(const entry of restored)if(entry!==d)entry.box.checked=entry.apiBox.checked;
              }
              all.checked=false;sync();
            };
            applyRules.push(rules=>{
              const rule=rules.find(r=>r.action===key);
              const ownRules=rules===scoped.rules;
              all.checked=Boolean(rule?.all);
              for(const d of docs){
                const selected=Boolean(rule?.docs.includes(d.doc.id));
                const allowed=ownRules||!d.apiBox||d.apiBox.checked;
                d.box.checked=all.checked||(selected&&allowed);
              }
              if(ownRules){
                for(const entry of restored)entry.apiBox.checked=Boolean(saved?.docs.includes(entry.doc.id));
              }
              sync();
            });
            sync();selectors.push(()=>{
              const rule={action:key,all:all.checked,docs:all.checked?[]:docs.filter(d=>d.box.checked).map(d=>d.doc.id)};
              if(canRegrant&&all.checked)rule.apiRestoredDocs=restored.filter(d=>d.apiBox.checked).map(d=>d.doc.id);
              return rule;
            });
          }
          if(scoped?.actions.includes('create')){
            action(libraryPage,'create','สร้างโครงในพื้นที่ทำงาน');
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
          if(scoped?.actions.includes('schema')){
            const apiPage=branch(groups,'การเชื่อมต่อ API');
            apiPage.append(node('p','กุญแจ API ใช้สิทธิ์ดูรายการ เปิดอ่าน และดูรุ่นจากคลังร่วมกับสิทธิ์ที่เลือกด้านล่าง','muted'));
            apiPage.append(node('p','การแก้ร่างผ่าน iframe ต้องเปิดใช้การเชื่อมต่อก่อน และกุญแจต้องมีสิทธิ์เปิดอ่าน ดูรุ่นที่เผยแพร่ และแก้ไขในโครงเดียวกัน','muted'));
            scopedAction(apiPage,'schema','อ่านโครงสร้างข้อมูลผ่าน API');
            if(scoped.legacyApi)scopedAction(apiPage,'render','สร้าง PDF ผ่าน API');
          }
          const dependency=document.createElement('small');
          dependency.textContent='การตรวจร่างต้องมีสิทธิ์เปิดโครงด้วย ซึ่งรับจากแท็กอื่นได้';editorPage.append(dependency);
          const count=document.createElement('small');
          count.setAttribute('role','status');
          let scopeReview,sourceSelect;
          const updateCount=()=>{
            const rules=scoped?selectors.map(get=>get()).filter(rule=>rule.all||rule.docs.length):[];
            count.textContent='เลือก '+(scoped?rules.length:choices.filter(box=>box.checked).length)+' สิทธิ์';
            if(scopeReview)scopeReview.replaceChildren(rules.length?describeScopes(rules,scoped.docs):node('p','ยังไม่ได้เลือกสิทธิ์','workspace-people-muted'));
          };
          groups.addEventListener('change',updateCount);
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
            sourceSelect=select;
            source.append(select);form.prepend(fields);fields.append(label,source);
          }
          if(scoped&&!tag){
            if(member)form.prepend(node('p','สร้างแท็กสำหรับ '+member.login+' แล้วกลับไปยืนยันการมอบสิทธิ์','workspace-people-muted'));
            const presets=[
              {label:'ผู้แก้ร่าง',actions:['list','edit']},
              {label:'ผู้ตรวจร่าง',actions:['list','read','review']},
              {label:'ผู้เผยแพร่',actions:['list','read','publish']},
            ].filter(preset=>preset.actions.every(action=>scoped.actions.includes(action)));
            if(presets.length&&scoped.docs.length){
              const panel=node('fieldset','','access-preset');
              panel.append(node('legend','ชุดสิทธิ์เริ่มต้น'));
              const role=node('label','เลือกชุดสิทธิ์','access-preset-role'),preset=node('select');
              preset.add(new Option('เลือกชุดสิทธิ์',''));
              preset.setAttribute('aria-label','เลือกชุดสิทธิ์');
              for(const [index,item] of presets.entries())preset.add(new Option(item.label,String(index)));
              role.append(preset);
              const documentChoices=node('div','','access-preset-docs');
              const docLabels=documentScopeLabels(scoped.docs);
              const checks=scoped.docs.map(doc=>{
                const input=node('input'),field=node('label');
                input.type='checkbox';input.value=doc.id;field.append(input,docLabels.get(doc.id));
                documentChoices.append(field);return input;
              });
              const feedback=node('p','','workspace-people-muted');
              feedback.setAttribute('role','status');
              const apply=button('ใส่สิทธิ์ในแท็ก',()=>{
                const selection=presets[Number(preset.value)];
                const docs=checks.filter(box=>box.checked).map(box=>box.value);
                if(preset.value===''||!docs.length)return;
                const rules=selection.actions.map(action=>({action,all:false,docs}));
                for(const load of applyRules)load(rules);
                sourceSelect.value='';
                updateCount();
                feedback.textContent='เลือกสิทธิ์แบบ '+selection.label+' สำหรับ '+docs.length+' โครงแล้ว';
              });
              const update=()=>{
                const selection=preset.value===''?null:presets[Number(preset.value)];
                apply.disabled=!selection||!checks.some(box=>box.checked);
                feedback.textContent=selection?selection.actions.map(permissionName).join(' · '):'กำหนดสิทธิ์ด้วยตัวเองได้จากรายการด้านล่าง';
              };
              preset.onchange=update;documentChoices.onchange=update;update();
              const docsGroup=node('div','','access-preset-documents');
              const docsLabel=node('strong','โครงที่ให้สิทธิ์');docsLabel.id='access-preset-docs-label';
              documentChoices.setAttribute('role','group');
              documentChoices.setAttribute('aria-labelledby',docsLabel.id);
              docsGroup.append(docsLabel,documentChoices);
              panel.append(role,docsGroup,feedback,apply);form.insertBefore(panel,explorer);
              const custom=node('details','','access-preset-custom');
              custom.append(node('summary','ปรับสิทธิ์รายรายการ'));
              explorer.before(custom);custom.append(explorer);
            }
            const review=node('section','','workspace-people-scope-review');
            scopeReview=node('div');review.append(node('h3','ขอบเขตที่จะบันทึก'),scopeReview);form.append(review);
          }
          updateCount();
          const submit=document.createElement('button');submit.type='submit';submit.textContent='บันทึกแท็ก';submit.className='primary';
          const reload=button('โหลดสิทธิ์ล่าสุด',()=>editTag(tag,member));
          reload.hidden=true;
          const footer=document.createElement('footer');footer.append(count,reload,submit);form.append(footer);content.append(form);input.focus();
          form.onsubmit=async e=>{
            e.preventDefault();
            if(submit.disabled)return;
            const rules=scoped?selectors.map(get=>get()):[];
            if(member&&!rules.some(rule=>rule.all||rule.docs.length)){
              status.textContent='เลือกสิทธิ์ให้แท็กนี้ก่อนบันทึก';
              return;
            }
            const onConflict=code=>{
              if(code==='TAG_NAME_TAKEN')input.focus();
              if(code==='TAG_RULES_CHANGED'){reload.hidden=false;reload.focus();}
            };
            const ok=scoped?await send(submit,base+'/tag-scopes','PUT',{name:input.value,create:!tag,revision:scoped.revision,rules},onConflict)
              :await send(submit,base+'/tags','POST',{name:input.value,actions:choices.filter(c=>c.checked).map(c=>c.value)},onConflict);
            if(ok){
              if(member){
                location.assign(workspaceRoute(company,'members',{memberId:member.login,giveAccess:'1',accessTag:input.value.trim()}));
              }else{await list();status.textContent='บันทึกแท็กแล้ว';}
            }
          };
        }
        if(recipient&&fresh.canCreateTag&&fresh.documentScopes){
          const member=fresh.members.find(item=>item.login===recipient&&item.accepted&&!item.isOwner);
          const url=new URL(location.href);
          for(const key of ['newTag','memberId'])url.searchParams.delete(key);
          history.replaceState(history.state,'',url);
          if(member){await editTag(null,member);return;}
          status.textContent='สมาชิกเปลี่ยนไป กรุณาตรวจรายชื่อก่อนสร้างแท็ก';
        }
        if(fresh.canCreateTag){
          const create=button('สร้างแท็ก',()=>editTag(null));create.className='primary';content.append(create);
        }
        if(!fresh.tags.length){status.textContent='ยังไม่มีแท็กในพื้นที่นี้';return;}
        const columns=document.createElement('div');columns.className='workspace-tag-columns';columns.setAttribute('aria-hidden','true');
        for(const label of ['แท็ก','ความสามารถ']){const heading=document.createElement('span');heading.textContent=label;columns.append(heading);}
        content.append(columns);
        for(const tag of fresh.tags){
          const row=document.createElement('div'),name=document.createElement('strong'),actions=document.createElement('small');
          row.className='member-row workspace-tag-row';name.textContent=tagName(tag);actions.textContent=(fresh.tagActions[tag]??[]).map(permissionName).join(' · ');
          if(!actions.textContent)actions.textContent='ยังไม่มีสิทธิ์';
          const apiTag=keyData?.tags.find(t=>t.name===tag);
          const summary=node('div','','tag-permission-summary');summary.append(actions);
          if(apiTag){
            const members=tagKeyMembers({node,button,data:keyData,tag:apiTag,workspaceId:workspace.workspaceId,
              company,reload:(name,note)=>list(null,name,note)});
            summary.append(members);
            if(expandTag===tag){members.open=true;requestAnimationFrame(()=>members.querySelector('summary').focus());}
          }
          row.append(name,summary);if(fresh.documentScopes&&fresh.canCreateTag){
            const controls=document.createElement('div');controls.className='tag-row-controls';
            const edit=button('แก้สิทธิ์',()=>editTag(tag));
            edit.setAttribute('aria-label','แก้สิทธิ์ของแท็ก '+tagName(tag));
            const remove=button('ลบ',()=>{
              const modal=document.createElement('dialog'),heading=document.createElement('h2'),message=document.createElement('p'),error=document.createElement('p');
              modal.className='library-preferences tag-delete-confirm';heading.id='tag-delete-confirm-title';
              modal.setAttribute('aria-labelledby',heading.id);heading.textContent='ยืนยันลบ “'+tagName(tag)+'”?';
              message.textContent=displayName+' · สมาชิกที่ถือแท็กนี้ '+fresh.members.filter(m=>m.tags.includes(tag)).length+' คน · การลบจะถอนสิทธิ์ที่ได้รับจากแท็กนี้ทันที';
              error.setAttribute('role','status');
              const cancel=button('ยกเลิก',()=>modal.close());
              const confirm=button('ยืนยันลบแท็ก',async()=>{
                confirm.disabled=cancel.disabled=true;
                const headers=apiTag?{'If-Match':'"'+keyData.tagRevision+'"'}:{};
                const r=await fetch(base+'/tag-scopes/'+encodeURIComponent(tag),{method:'DELETE',headers}).catch(()=>null);
                if(!r?.ok){
                  const {code}=r?.status===409?await r.json().catch(()=>({})):{};
                  error.textContent=r?.status===409?conflictMessage(code):'ลบแท็กไม่สำเร็จ กรุณาตรวจข้อมูลอีกครั้ง';
                  confirm.disabled=cancel.disabled=false;return;
                }
                modal.close();await list();status.textContent='ลบแท็กแล้ว';
              });
              modal.oncancel=e=>{if(confirm.disabled)e.preventDefault();};
              modal.onclose=()=>modal.remove();
              const footer=document.createElement('footer');footer.append(cancel,confirm);
              modal.append(heading,message);
              if(apiTag){
                const systemMembers=apiMemberKeys(keyData).filter(item=>item.tagIds.includes(apiTag.id));
                modal.classList.add('api-impact');
                modal.append(node('strong','กระทบกุญแจ API '+systemMembers.length+' รายการ'));
                for(const item of systemMembers){
                  modal.append(node('h3',shortKey(item)),apiTagScope(node,keyData,item.tagIds.filter(id=>id!==apiTag.id),item.tagIds));
                }
              }
              modal.append(error,footer);document.body.append(modal);modal.showModal();cancel.focus();
            });
            remove.setAttribute('aria-label','ลบแท็ก '+tagName(tag));
            if(manageKeys&&!apiTag)remove.disabled=true;
            controls.append(edit,remove);row.append(controls);
          }content.append(row);
        }
      }
      await list(accessRecipient);
    });

    if(context.canReadGuide)addView('integration','การเชื่อมต่อ API',async()=>{
      const guide=destination(undefined,'เปิดคู่มือ API','link');
      guide.href='/guide.html?'+new URLSearchParams({company});guide.classList.add('workspace-related-link');
      const intro=node('section','','integration-intro');
      if(context.isOwner&&workspace?.workspaceId)mountWorkspaceApiKeys(content,workspace.workspaceId,node,guide,company);
      else intro.append(guide);
      intro.append(heading('โครงเอกสารที่เผยแพร่'));
      content.append(intro);
      const r=await fetch('/api/companies/'+encodeURIComponent(company)+'/catalog').catch(()=>null);
      if(!r?.ok){
        content.append(node('p','เปิดคู่มือได้ตามสิทธิ์ รายการโครงยังเปิดจากหน้านี้ไม่ได้','muted'));
        return;
      }
      const {items}=await r.json();
      const published=items.filter(item=>Array.isArray(item.publishedVersions)&&item.publishedVersions.length);
      if(!published.length){
        content.append(node('p','ยังไม่มีรุ่นเผยแพร่ที่เปิดดูได้ในพื้นที่นี้','muted'));return;
      }
      const selected=new URLSearchParams(location.search).get('documentId');
      const order=selected?[...published.filter(item=>item.templateId===selected),...published.filter(item=>item.templateId!==selected)]:published;
      for(const item of order){
        const row=node('div','','member-row integration-row');
        const detail=node('div');
        detail.append(node('strong',item.name),node('small','เผยแพร่ล่าสุด · รุ่น '+Math.max(...item.publishedVersions)));
        const back=destination(undefined,'เปิดรายละเอียดและรุ่น','folder');
        back.href=exactDocumentLink(company,item.templateId);back.classList.add('workspace-related-link');
        row.append(detail,back);content.append(row);
      }
    });
    const accountLibraryLabel='ทุกพื้นที่ของฉัน';
    if(spaces.some(item=>item.company)){
      addView('account-library',accountLibraryLabel,()=>renderAccountLibrary({spaces,content,status,node}));
    }
    if(views.has('members'))adminGroups.push({id:'members',label,views:['members']});
    const rights=['tags','access','history','team'].filter(id=>views.has(id));
    if(rights.length)adminGroups.push({id:rights[0],label:'สิทธิ์การเข้าถึง',views:rights});
    const group=adminGroups.find(entry=>entry.views.includes(requested));
    if(adminGroups.length||context.canReadGuide){
      const label=node('small','ดูแล Workspace');
      nav.append(label);
      for(const entry of adminGroups){
        const admin=destination(entry===group?requested:entry.id,entry.label,entry.id==='members'?'user':'settings');
        if(entry===group)admin.setAttribute('aria-current','page');
        nav.append(admin);
      }
      if(context.canReadGuide){
        const integration=destination('integration','การเชื่อมต่อ API','link');
        if(requested==='integration')integration.setAttribute('aria-current','page');
        nav.append(integration);
      }
    }
    if(!requested)return;
    if(requested==='review'&&canEditReview){
      history.replaceState(history.state,'',libraryUrl(company));
      document.querySelector('#catalog-start')?.remove();
      settings.open('review');
      return;
    }

    const catalogLink=document.querySelector('#library-sidebar .workspace-catalog-link');
    if(requested!=='trash')catalogLink.removeAttribute('aria-current');
    const page=document.createElement('main');page.className='workspace-admin';
    page.setAttribute('aria-labelledby',title.id);
    const crumb=document.createElement('p');crumb.className='workspace-crumb';
    const previous=document.createElement('a');
    previous.href=libraryUrl(company);
    previous.textContent=requested==='trash'?'คลังโครงเอกสาร':displayName;
    const sectionLabel=requested==='account-library'?accountLibraryLabel:
      requested==='trash'?'ถังขยะ':requested==='integration'?'การเชื่อมต่อ API':'ดูแล Workspace';
    crumb.append(previous,' / '+sectionLabel);
    page.append(crumb,title);
    if(group){
      if(group.views.length>1){
        const subnav=document.createElement('nav');subnav.className='workspace-subnav';subnav.setAttribute('aria-label','สิทธิ์การเข้าถึง');
        for(const id of group.views){
          const link=destination(id,views.get(id).label);
          if(id===requested)link.setAttribute('aria-current','page');
          subnav.append(link);
        }
        page.append(subnav);
      }
    }
    const card=document.createElement('section');card.className='workspace-view company-panel';
    card.append(status,content);page.append(card);
    libraryMain.hidden=true;libraryMain.after(page);
    const currentView=views.get(requested);
    if(!currentView){
      open(requested==='trash'?'ถังขยะ':'จัดการพื้นที่ทำงาน');
      status.textContent=response?.ok?'หน้านี้ไม่เปิดให้ใช้ในพื้นที่ทำงานนี้':'โหลดสิทธิ์ของพื้นที่ทำงานไม่ได้';
      content.append(destination(undefined,'กลับคลังโครงเอกสาร'));
      title.focus({preventScroll:true});return;
    }
    open(currentView.label);
    document.title=currentView.label+' · '+displayName+' · FlowDoc';
    window.addEventListener('flowdoc:workspace-identities',()=>{
      if(requested!=='trash')previous.textContent=displayName;
      document.title=currentView.label+' · '+displayName+' · FlowDoc';
    });
    title.focus({preventScroll:true});
    try{await currentView.action();}
    catch(error){
      status.textContent=error.message||'โหลดหน้านี้ไม่สำเร็จ';
      content.append(button('ลองอีกครั้ง',()=>location.reload()));
    }
  }
  await showNavigation();
  const initialAccess=JSON.stringify([spaces,management,assignedTagsCustomer]);
  let checkingAccess=false;
  async function refreshAccess(){
    if(document.hidden||checkingAccess)return;
    checkingAccess=true;
    try{
      const options={cache:'no-store',signal:AbortSignal.timeout(8000)};
      const [spacesReply,managementReply]=await Promise.all([
        fetch('/api/workspaces',options),fetch('/api/company-management',options)
      ]);
      if(spacesReply.status===401||managementReply.status===401){location.replace('/');return;}
      if(!spacesReply.ok||!managementReply.ok)return;
      const [{items:freshSpaces,assignedTagsCustomer:freshCustomer},{items:freshManagement}]=await Promise.all([spacesReply.json(),managementReply.json()]);
      const company=workspaceKey();
      if(company&&!freshSpaces.some(item=>item.company===company)){
        workspaceReceipt(login,null,'unavailable');
        location.replace(libraryUrl(null));
        return;
      }
      const busy=document.querySelector('dialog[open],.workspace-view-content form');
      if(JSON.stringify([freshSpaces,freshManagement,freshCustomer])!==initialAccess&&!busy){location.reload();return;}
      if(!requested&&!busy)document.querySelector('#refresh')?.click();
    }catch{/* A network failure cannot confirm a change in access. */}
    finally{checkingAccess=false;}
  }
  window.addEventListener('focus',()=>void refreshAccess());
  document.addEventListener('visibilitychange',()=>void refreshAccess());
}

function tagName(tag){
  return tag==='reviewer'?'ผู้ตรวจ':tag==='viewer'?'ดูอย่างเดียว':tag;
}
const apiKeyPermissions=[
  ['list','ดูรายการและสรุปคลัง'],['read','ดูรายละเอียดโครง'],
  ['versions','ดูรุ่นที่เผยแพร่'],['schema','อ่านโครงสร้างข้อมูล']
];
const keyApiPath=id=>'/api/workspaces/'+encodeURIComponent(id)+'/api-keys';
const apiTagsFor=(tags,ids)=>tags.filter(tag=>ids.includes(tag.id));
const apiMemberKeys=data=>data.items.filter(item=>item.mode==='tag'&&!item.revokedAt);
const shortKey=item=>item.name+' · '+item.keyPrefix+'••••';

// Combine grants by document, without ever applying one document's actions to another.
function apiAccess(tags,ids){
  const byDoc=new Map();
  for(const tag of apiTagsFor(tags,ids)){
    for(const [id,actions] of Object.entries(tag.grants)){
      if(!byDoc.has(id))byDoc.set(id,new Map());
      const grants=byDoc.get(id);
      for(const action of actions){
        if(!grants.has(action))grants.set(action,[]);
        grants.get(action).push(tagName(tag.name));
      }
    }
  }
  return byDoc;
}
function apiTagScope(node,data,ids,previous=[]){
  const granted=apiAccess(data.tags,ids),before=apiAccess(data.tags,previous);
  const selected=apiTagsFor(data.tags,ids);
  const box=node('section','','tag-key-scope');
  const names=selected.map(tag=>tagName(tag.name)).join(' · ');
  box.append(node('strong',names?'แท็กที่ให้สิทธิ์ · '+names:'ไม่ได้เลือกแท็ก'));
  if(!granted.size)box.append(node('p','ยังเข้าถึงโครงเอกสารผ่าน API ไม่ได้','muted'));
  for(const tag of selected){
    const all=apiKeyPermissions.filter(([key])=>tag.allActions.includes(key)).map(([,name])=>name);
    if(all.length)box.append(node('small',tagName(tag.name)+' รวมโครงที่เผยแพร่ใหม่ด้วย · '+all.join(' · '),'muted'));
  }
  const changed=apiTagsFor(data.tags,previous).filter(tag=>!ids.includes(tag.id));
  if(changed.length)box.append(node('p','ถอนแท็ก '+changed.map(tag=>tagName(tag.name)).join(' · ')+
    (ids.length?'':' · กุญแจยังเปิดอยู่ แต่จะเข้าถึงเอกสารไม่ได้'),'key-loss'));
  const namesSeen=new Set(),duplicates=new Set();
  for(const doc of data.documents){
    if(namesSeen.has(doc.name))duplicates.add(doc.name);
    namesSeen.add(doc.name);
  }
  for(const doc of data.documents){
    const actions=granted.get(doc.id),old=before.get(doc.id);
    if(!actions&&!old)continue;
    const article=node('div','','tag-key-doc');
    const duplicate=duplicates.has(doc.name);
    article.append(node('strong',doc.name+(duplicate?' · '+doc.id.slice(0,8):'')));
    for(const [key,label] of apiKeyPermissions){
      if(actions?.has(key)){
        const line=node('div',label);
        line.append(node('small','จาก '+actions.get(key).join(' · '),'muted'));article.append(line);
      }else if(old?.has(key))article.append(node('div','เสียสิทธิ์ · '+label,'key-loss'));
    }
    box.append(article);
  }
  return box;
}

function tagKeyMembers({node,button,data,tag,workspaceId,company,reload}){
  const group=node('details','','tag-key-members');
  const eligible=apiMemberKeys(data);
  const members=new Set(tag.keyIds);
  const summary=node('summary','สมาชิกระบบ · '+members.size+' กุญแจ API');
  group.append(summary);
  const ordered=eligible.sort((a,b)=>Number(members.has(b.id))-Number(members.has(a.id)));
  if(!eligible.length){
    const link=node('a','สร้างกุญแจ API ด้วยแท็กนี้','workspace-related-link');
    link.href=workspaceRoute(company,'integration',{assignTag:tag.id});group.append(link);
  }
  function review(item,assigned,trigger){
    const ids=assigned?item.tagIds.filter(id=>id!==tag.id):[...item.tagIds,tag.id];
    const modal=node('dialog','','workspace-key-dialog');
    const title=node('h2',(assigned?'ถอนแท็ก ':'มอบแท็ก ')+tagName(tag.name));
    title.id='api-membership-title';modal.setAttribute('aria-labelledby',title.id);
    const body=node('div','','key-dialog-body');
    const error=node('p','','key-feedback');error.setAttribute('role','status');
    body.append(node('strong',shortKey(item)),apiTagScope(node,data,ids,item.tagIds),error);
    const cancel=button('ยกเลิก',()=>modal.close());
    const confirm=button(assigned?'ยืนยันถอนแท็ก':'ยืนยันมอบแท็ก',async()=>{
      confirm.disabled=cancel.disabled=true;
      const response=await fetch(keyApiPath(workspaceId)+'/'+encodeURIComponent(item.id),{
        method:'PATCH',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(15000),
        body:JSON.stringify({mode:'tag',name:item.name,tagIds:ids,expectedRevision:item.revision,expectedTagRevision:data.tagRevision})
      }).catch(()=>null);
      if(!response?.ok){
        cancel.disabled=false;
        error.textContent=response?.status===403?'บัญชีนี้ไม่มีสิทธิ์แล้ว':'รายการอาจเปลี่ยนไป กรุณาโหลดข้อมูลล่าสุดก่อนลองอีกครั้ง';
        confirm.textContent='โหลดข้อมูลล่าสุด';confirm.disabled=false;confirm.onclick=()=>{modal.close();void reload();};return;
      }
      modal.close();await reload(tag.name,assigned?'ถอนแท็กแล้ว':'มอบแท็กแล้ว');
    });
    confirm.className=assigned?'workspace-danger':'primary';
    const footer=node('footer');footer.append(cancel,confirm);
    modal.oncancel=e=>{if(cancel.disabled)e.preventDefault();};
    modal.onclose=()=>{modal.remove();if(trigger.isConnected)trigger.focus();};
    modal.append(title,body,footer);document.body.append(modal);modal.showModal();cancel.focus();
  }
  group.addEventListener('toggle',()=>{
    if(!group.open||group.querySelector('.tag-key-member'))return;
    for(const item of ordered){
      const row=node('div','','tag-key-member'),assigned=members.has(item.id);
      const change=button(assigned?'ถอนแท็ก':'มอบแท็ก',()=>review(item,assigned,change));
      change.setAttribute('aria-label',change.textContent+' '+tagName(tag.name)+' · '+shortKey(item));
      const identity=node('div');
      identity.append(node('strong',shortKey(item)),node('small',assigned?'เป็นสมาชิก':'ยังไม่ได้รับแท็กนี้','muted'));
      row.append(identity,change);group.append(row);
    }
  });
  return group;
}


function mountWorkspaceApiKeys(content,workspaceId,node,guide,company){
  const base=keyApiPath(workspaceId);
  const keyLabel='กุญแจ API ของพื้นที่ทำงาน (Workspace API Key)';
  const permissions=apiKeyPermissions;
  const actionsById=new Map(permissions);
  const section=node('section','','workspace-keys'),list=node('div','','key-list'),feedback=node('p','','key-feedback');
  const dialog=node('dialog','','workspace-key-dialog');
  dialog.setAttribute('aria-labelledby','workspace-key-title');
  feedback.setAttribute('role','status');
  content.append(section);document.body.append(dialog);
  let items=[],documents=[],tags=[],tagRevision,opener,receiptKey,working=false;
  let requestedTag=new URLSearchParams(location.search).get('assignTag');
  function scopeFor(item){
    if(item.mode!=='tag')return item;
    const grants=apiAccess(tags,item.tagIds);
    const actions=permissions.map(([id])=>id).filter(action=>Array.from(grants.values()).some(row=>row.has(action)));
    return {...item,grants,templateIds:[...grants.keys()],actions};
  }

  function action(label,run,className=''){
    const control=node('button',label,className);control.type='button';control.onclick=run;return control;
  }
  function clearReceipt(){
    receiptKey=undefined;
    dialog.querySelectorAll('input').forEach(input=>{input.value='';});
  }
  function close(){clearReceipt();dialog.close();}
  dialog.addEventListener('cancel',event=>{event.preventDefault();if(!working)close();});
  dialog.addEventListener('close',()=>{
    clearReceipt();dialog.replaceChildren();
    if(opener?.isConnected)opener.focus();
    else section.querySelector('button')?.focus();
  });
  function present(title,body,controls,label){
    const titleNode=node('h2',title);
    titleNode.id='workspace-key-title';titleNode.tabIndex=-1;
    const header=node('header');
    if(label)header.append(node('p',label,'key-step'));
    header.append(titleNode);
    const footer=node('footer');footer.append(...controls);
    dialog.replaceChildren(header,body,footer);
    if(!dialog.open){opener=document.activeElement;dialog.showModal();}
    titleNode.focus();
  }
  function bodyWithStatus(){
    const body=node('div','','key-dialog-body'),status=node('p','','key-feedback');
    status.setAttribute('role','status');
    return {body,status};
  }
  function lockOperation(status,task){
    return async ()=>{
      if(working)return;
      working=true;
      const controls=Array.from(dialog.querySelectorAll('button,input,select,textarea')).filter(control=>!control.disabled);
      controls.forEach(control=>{control.disabled=true;});
      try{await task();}
      catch{status.textContent='ติดต่อ FlowDoc ไม่สำเร็จ กรุณาลองอีกครั้ง';}
      finally{working=false;controls.forEach(control=>{control.disabled=false;});}
    };
  }
  function apiError(status){
    if(status===401||status===403)return 'บัญชีนี้ไม่มีสิทธิ์ทำรายการแล้ว';
    if(status===404)return 'รายการนี้ไม่อยู่ในพื้นที่ทำงานปัจจุบัน';
    if(status===409)return 'รายการเปลี่ยนไป กรุณาเปิดหน้านี้ใหม่';
    if(status===400||status===422)return 'ตรวจชื่อ โครง และสิทธิ์ที่เลือกอีกครั้ง';
    return 'ทำรายการไม่สำเร็จ กรุณาลองอีกครั้ง';
  }
  function remember(item){
    const index=items.findIndex(existing=>existing.id===item.id);
    if(index<0)items.unshift(item);else items[index]=item;
    renderList();
  }
  function documentName(id){
    const name=documents.find(doc=>doc.id===id)?.name;
    if(!name)return 'โครงที่ไม่อยู่ในรายการ · '+id.slice(0,8);
    return documents.some(doc=>doc.id!==id&&doc.name===name)?name+' · '+id.slice(0,8):name;
  }
  function documentDetails(doc){
    if(!doc.latestVersion)return 'ยังไม่มีรุ่นเผยแพร่';
    return 'เผยแพร่ล่าสุด · รุ่น '+doc.latestVersion+(doc.apiVersion?' · API ใช้รุ่น '+doc.apiVersion:'')+
      (doc.pinnedVersion?' · ตรึงไว้':'');
  }
  function describeKeyScope(templateIds,actionIds){
    const scope=node('dl','','key-scope key-exact-scope');
    const groups=[
      ['โครงที่อนุญาต',templateIds.map(documentName),'key-scope-documents'],
      ['สิทธิ์ที่อนุญาต',actionIds.map(id=>actionsById.get(id)??id),'key-scope-permissions']
    ];
    for(const [label,values,className] of groups){
      const value=node('dd');
      if(values.length){
        const items=node('ul','',className);
        for(const [index,text] of values.entries()){
          const item=node('li');
          item.append(node('span',text));
          const doc=className==='key-scope-documents'&&documents.find(doc=>doc.id===templateIds[index]);
          if(doc)item.append(node('small',documentDetails(doc),'muted'));
          items.append(item);
        }
        value.append(items);
      }else value.textContent='ยังไม่ได้กำหนด';
      scope.append(node('dt',label),value);
    }
    return scope;
  }
  async function copy(value,input,status,label){
    try{
      await navigator.clipboard.writeText(value);
      status.textContent='คัดลอก '+label+' แล้ว';
    }catch{
      if(input){input.focus();input.select();}
      status.textContent=input?'เลือก '+label+' แล้ว ใช้คำสั่งคัดลอกของเบราว์เซอร์':'คัดลอกไม่ได้ กรุณาเลือกข้อความแล้วคัดลอก';
    }
  }
  function displayField(label,value,status){
    const field=node('div','','key-value');
    const input=node('input');
    input.value=value;input.readOnly=true;input.setAttribute('aria-label',label);
    const row=node('div','','key-copy-row');row.append(input,action('คัดลอก '+label,()=>void copy(value,input,status,label)));
    field.append(node('strong',label),row);
    return field;
  }
  function checkOption(value,title,selected,description){
    const choice=node('label','','key-check');
    const input=node('input');
    input.type='checkbox';input.value=value;input.checked=selected;
    const text=node('span');
    text.append(node('span',title));
    if(description)text.append(node('small',description,'muted'));
    choice.append(input,text);
    return choice;
  }
  async function configureIframeActions(item){
    const url=base+'/'+encodeURIComponent(item.id)+'/iframe/actions';
    const {body,status}=bodyWithStatus();
    body.classList.add('iframe-rights');
    const cancel=action('ยกเลิก',close);
    status.textContent='กำลังตรวจสิทธิ์แท็ก…';
    body.append(status);
    present('สิทธิ์ iframe ผ่านแท็ก',body,[cancel],'API Key · '+item.name);
    let policy;
    try{
      const res=await fetch(url+'?choices=1&filler=1',{cache:'no-store',signal:AbortSignal.timeout(12000)});
      if(!res.ok){
        status.textContent=res.status===403?'ตรวจสิทธิ์เจ้าของพื้นที่และการเชื่อมต่อ iframe ของกุญแจนี้กับผู้ดูแลระบบ':apiError(res.status);
        return;
      }
      policy=await res.json();
    }catch{status.textContent='อ่านสิทธิ์ไม่ได้ กรุณาปิดแล้วลองอีกครั้ง';return;}
    if(!dialog.open||!body.isConnected)return;
    const {choices,rules,mode}=policy;
    if(!Array.isArray(choices)){status.textContent='Service รุ่นนี้ยังไม่รองรับการเลือกสิทธิ์ iframe';return;}
    const labels=[
      ['editor.save','แก้โครงเต็มและบันทึก','รวมเพิ่ม ลบ และแก้สไตล์ส่วนกลาง'],
      ['editor.saveContent','แก้เนื้อหาและบันทึก','เปลี่ยนข้อความเดิมในเนื้อเอกสาร'],
      ['editor.saveDesign','ออกแบบและบันทึก','จัดแนวและเลือกสไตล์เดิมให้ย่อหน้าในเนื้อเอกสาร'],
      ['editor.submit','ส่งตรวจ','ส่งฉบับที่บันทึกแล้ว'],
      ['editor.read','เปิดร่าง','เอาออกเพื่อล้างสิทธิ์ Editor'],
      ['editor.create','สร้างร่าง','เริ่มงานใหม่จากโครงนี้'],
      ['preview.view','ดูตัวอย่าง','เปิด Preview ได้โดยไม่ต้องเปิดร่าง'],
      ['preview.search','ค้นหา','ค้นคำในหน้าที่แสดง'],
      ['preview.compare','เปรียบเทียบ','ดูรุ่นที่เว็บไซต์กำหนดคู่กัน'],
      ['preview.print','พิมพ์','เปิดคำสั่งพิมพ์ใน Preview'],
      ['preview.download','ดาวน์โหลด PDF','บันทึกภาพหน้าตัวอย่างพร้อมลายน้ำ'],
      ['editor.submissionStatus','ดูประวัติส่งตรวจ','อ่านสถานะที่เคยส่ง'],
      ['history.view','ดูประวัติฉบับส่งตรวจ','เปิดเฉพาะฉบับที่ระบุไว้ในแท็กนี้'],
      ['history.restore','คืนเป็นร่างใหม่','เฉพาะฉบับที่กุญแจนี้ส่งเอง ต้องมีสิทธิ์อ่าน สร้าง และบันทึกโครงเต็ม'],
      ['history.compare','เทียบฉบับส่งตรวจ','ต้องเปิดดูได้ทั้งสองฉบับของงานเดียวกัน'],
      ['review.check','ตรวจฉบับที่ส่ง','ต้องใช้คีย์คนละตัวกับผู้ส่ง'],
      ['review.approve','อนุมัติหลังตรวจ','ต้องแยกคีย์จากผู้ส่งและผู้ตรวจ'],
      ['review.publish','เผยแพร่ฉบับอนุมัติ','สร้างรุ่นของงานแยก ต้องใช้คีย์ที่สี่'],
      ['import.read','อ่าน PDF','ตรวจหน้าที่เลือกใน FlowDoc โดยไม่ส่งไป AI'],
      ['import.ai','วิเคราะห์ด้วย OpenAI','เฉพาะหน้าใบสั่งปล่อยสินค้าที่ผู้ใช้ยืนยัน'],
      ['import.images','เก็บรูปจาก PDF','บันทึกรูปที่แยกได้ในร่าง'],
      ['import.create','นำเข้าเป็นร่างใหม่','เฉพาะงานที่ยังไม่มีร่าง'],
      ['import.replace','แทนที่ร่าง','ต้องยืนยันรุ่นเดิมก่อนเขียนทับ'],
      ['export.pdf','สร้าง PDF','ไฟล์ PDF พร้อมลายน้ำ'],
      ['export.docx','สร้าง Word','ไฟล์ DOCX พร้อมลายน้ำ แก้ไขได้'],
      ['export.download','รับไฟล์','เฉพาะรูปแบบที่เปิดในแท็กนี้ รับได้ครั้งเดียวภายใน 60 วินาที'],
      ['export.print','พิมพ์เอกสาร','พิมพ์จาก PDF ในแท็กนี้'],
      ['library.read','เปิดคลัง','เลือกเฉพาะรุ่นที่อนุญาตด้านล่าง'],
      ['library.search','ค้นหาชื่อ','ค้นเฉพาะรุ่นที่ให้สิทธิ์ค้นหา'],
      ['library.detail','ดูรายละเอียด','แสดงรหัสโครงและรุ่น'],
      ['library.schema','อ่าน Schema','ชื่อและชนิดช่องกรอก ไม่รวมค่าเริ่มต้น'],
      ['library.select','เลือกส่งกลับ','ส่งรหัสโครงและรุ่นให้เว็บไซต์ต้นทาง'],
      ['filler.read','เปิดแบบกรอก','เลือกช่องที่จะแสดงด้านล่าง'],
      ['filler.save','บันทึกแบบกรอก','แก้ได้เฉพาะช่องที่เลือกในแท็กเดียวกัน']
    ];
    const pair=(a,b)=>a.tagId===b.tagId&&a.templateId===b.templateId;
    const missing=rules.filter(r=>!choices.some(c=>pair(c,r)));
    const selected=choices.map(c=>new Set(rules.filter(r=>pair(c,r)).map(r=>r.permission)));
    const tagsHere=new Map(choices.map(c=>[c.tagId,c.tagName]));
    const field=(name,entries)=>{
      const label=node('label',name),select=node('select');
      for(const [id,text] of entries)select.add(new Option(text,id));
      label.append(select);
      return {label,select};
    };
    const tag=field('แท็ก',tagsHere),doc=field('โครงเอกสาร',[]);
    const selectors=node('div','','rights-grid rights-target');
    selectors.append(tag.label,doc.label);
    const controls=node('div','','rights-grid'),summary=node('div','','rights-summary');
    summary.setAttribute('role','status');
    const note=node('p','','key-note');
    const switches=new Map();
    const versions=choices.map(c=>new Set(rules.find(r=>pair(c,r)&&r.permission==='library.read')?.versions??[]));
    const historyIds=choices.map(c=>rules.find(r=>pair(c,r)&&r.permission==='history.view')?.submissionIds??[]);
    const historyBox=node('label','รหัสฉบับที่ส่งตรวจ · วางหนึ่งรหัสต่อบรรทัด สูงสุด 100 ฉบับ','key-note');
    const historyInput=node('textarea');
    historyInput.rows=4;
    historyInput.oninput=()=>{historyIds[current]=[...new Set(historyInput.value.toLowerCase().split(/[\s,]+/).filter(Boolean))];};
    historyBox.append(historyInput);
    const versionBox=node('div','','key-note');
    const formFields=node('div','','key-note');
    const modes=choices.map(c=>({...rules.find(r=>pair(c,r)&&r.permission==='filler.read')?.fields}));
    const catalog=policy.catalog??[];
    function drawFields(c,picked){
      formFields.replaceChildren();
      formFields.hidden=!picked.has('filler.read');
      if(formFields.hidden)return;
      const list=catalog.filter(entry=>entry.templateId===c.templateId);
      formFields.append(node('strong','สิทธิ์รายช่อง · แบบกรอก'),
        node('p','ช่องใหม่จะถูกซ่อน จนกว่าจะให้สิทธิ์ในรุ่นนั้น ตรวจผลรวมจากทุกแท็กก่อนบันทึก'));
      if(!list.length)formFields.append(node('p','ไม่พบช่องข้อความ ตัวเลข หรือค่าจริงเท็จที่กำหนดสิทธิ์ได้'));
      const options=[['hidden','ซ่อน'],['read','ดูอย่างเดียว'],['write','แก้ไขได้']];
      const grid=node('div','','rights-grid rights-target');
      for(const entry of list){
        const choicesForField=entry.action?[['hidden','ไม่อนุญาต'],['write','อนุญาต']]:entry.formula?options.slice(0,2):options;
        const {label,select}=field(entry.label+(entry.formula?' (สูตร)':''),choicesForField);
        select.value=modes[current][entry.id]??'hidden';
        select.onchange=()=>{
          if(select.value==='hidden')delete modes[current][entry.id];
          else modes[current][entry.id]=select.value;
          if(select.value==='write')picked.add('filler.save');
          update();
        };
        grid.append(label);
      }
      formFields.append(grid);
    }
    let current=0;
    const update=()=>{
      const c=choices[current],picked=selected[current];
      drawFields(c,picked);
      const effective=new Set(),others=new Map();
      choices.forEach((row,i)=>{
        if(row.templateId!==c.templateId)return;
        for(const permission of selected[i]){
          effective.add(permission);
          if(i!==current&&!picked.has(permission)){
            if(!others.has(row.tagName))others.set(row.tagName,new Set());
            others.get(row.tagName).add(permission);
          }
        }
      });
      for(const [id,input] of switches){
        input.checked=picked.has(id);
        const library=id.startsWith('library.');
        const allowed=id==='review.publish'?c.canPublish:(id.startsWith('review.')||id.startsWith('history.'))?c.canReview:library?c.canList:c.canEdit;
        input.disabled=!picked.has(id)&&(!allowed||id==='library.schema'&&!c.canSchema);
        if(id==='export.print'&&!picked.has('export.pdf'))input.disabled=true;
        if(id==='export.download'&&!picked.has('export.pdf')&&!picked.has('export.docx'))input.disabled=true;
        input.closest('label').hidden=!picked.has(id)&&!allowed;
      }
      historyBox.hidden=!picked.has('history.view');
      historyInput.value=historyIds[current].join('\n');
      versionBox.hidden=!picked.has('library.read');
      versionBox.replaceChildren(node('strong','รุ่นในคลัง · รุ่นใหม่จะไม่เปิดให้อัตโนมัติ'));
      if(!versionBox.hidden){
        if(!c.canSchema)versionBox.append(node('p','อ่าน Schema ไม่ได้ เพราะกุญแจยังไม่มีสิทธิ์ Schema ของโครงนี้'));
        for(const v of c.versions){
          const option=checkOption('version-'+v,'รุ่น '+v,versions[current].has(v),'');
          const input=option.querySelector('input');
          input.onchange=()=>input.checked?versions[current].add(v):versions[current].delete(v);
          versionBox.append(option);
        }
      }
      const names=set=>labels.filter(([id])=>set.has(id)).map(([,label])=>label).join(' · ');
      summary.replaceChildren(node('strong','ผลรวมทุกแท็กของกุญแจนี้สำหรับโครงที่เลือก'),
        node('div',effective.has('editor.read')||effective.has('preview.view')||effective.has('filler.read')||effective.has('library.read')||effective.has('export.pdf')||effective.has('export.docx')||effective.has('import.read')||effective.has('history.view')||[...effective].some(k=>k.startsWith('review.'))?names(effective):'เปิดไม่ได้'));
      for(const [name,granted] of others)summary.append(node('small','ยังได้จาก '+name+' · '+names(granted)));
      choices.forEach((row,i)=>{
        if(row.templateId!==c.templateId)return;
        for(const [action,name] of [['export.pdf','PDF'],['export.docx','Word']]){
          if(selected[i].has(action))summary.append(node('small',row.tagName+' · '+name+' · '+(selected[i].has('export.download')?'รับไฟล์ได้':'สร้างได้เท่านั้น')+(action==='export.pdf'&&selected[i].has('export.print')?' · พิมพ์ได้':'')));
        }
      });
      if(effective.has('filler.read')){
        for(const entry of catalog.filter(e=>e.templateId===c.templateId)){
          const sources=[];
          choices.forEach((row,i)=>{
            if(row.templateId!==c.templateId||!selected[i].has('filler.read'))return;
            const mode=modes[i][entry.id];
            if(mode)sources.push(row.tagName+' · '+(entry.action?'อนุญาต':mode==='write'&&selected[i].has('filler.save')?'แก้ไขได้':'ดูอย่างเดียว'));
          });
          if(sources.length)summary.append(node('small',entry.label+' — '+sources.join(' / ')));
        }
      }
      if(effective.has('editor.save'))summary.append(node('small','สิทธิ์รวมแก้โครงเต็มได้ แม้เลือกโหมดจำกัดในแท็กอื่น'));
      else if(effective.has('editor.saveContent')&&effective.has('editor.saveDesign'))summary.append(node('small','เลือกโหมดตอนเปิด ถ้าไม่ระบุจะเปิดแก้เนื้อหา'));
      if(effective.has('editor.read')&&!effective.has('editor.create'))summary.append(node('small','เปิดได้เฉพาะงานที่มีร่างอยู่แล้ว'));
    };
    for(const [id,title,help] of labels){
      const option=checkOption(id,title,false,help);
      const input=option.querySelector('input');
      switches.set(id,input);
      input.onchange=()=>{
        const picked=selected[current];
        const group=id.split('.')[0];
        const base=['preview','history'].includes(group)?group+'.view':group+'.read';
        if(group==='review'){
          if(input.checked)picked.add(id);else picked.delete(id);
        }else if(group==='export'){
          if(input.checked)picked.add(id);else picked.delete(id);
          if(!picked.has('export.pdf'))picked.delete('export.print');
          if(!picked.has('export.pdf')&&!picked.has('export.docx'))picked.delete('export.download');
        }else if(input.checked){picked.add(id);picked.add(base);}
        else if(id===base){
          for(const value of picked)if(value.startsWith(group+'.'))picked.delete(value);
        }else picked.delete(id);
        if(id==='filler.save'&&!input.checked)for(const k of Object.keys(modes[current])){
          if(catalog.some(c=>c.id===k&&c.action))delete modes[current][k];
          else modes[current][k]='read';
        }
        if(id==='filler.read'&&!input.checked)modes[current]={};
        update();
      };
      controls.append(option);
    }
    const chooseDoc=()=>{
      current=choices.findIndex(c=>c.tagId===tag.select.value&&c.templateId===doc.select.value);
      update();
    };
    const chooseTag=()=>{
      doc.select.replaceChildren();
      const docs=choices.filter(c=>c.tagId===tag.select.value);
      for(const c of docs)doc.select.add(new Option(docs.some(d=>d!==c&&d.templateName===c.templateName)?
        c.templateName+' · '+c.templateId.slice(0,8):c.templateName,c.templateId));
      chooseDoc();
    };
    tag.select.onchange=chooseTag;
    doc.select.onchange=chooseDoc;
    const rulesNow=()=>choices.flatMap(({tagId,templateId},i)=>[...selected[i]].map(permission=>({tagId,templateId,permission,...(permission==='history.view'?{submissionIds:historyIds[i]}:{}),...(permission==='library.read'?{versions:[...versions[i]]}:{}),...(permission==='filler.read'?{fields:modes[i]}:{})})));
    const review=legacy=>{
      const next=legacy?[]:rulesNow();
      if(next.some(r=>r.submissionIds&&(!r.submissionIds.length||r.submissionIds.length>100||
          r.submissionIds.some(id=>!/^([a-f0-9]{8}-)([a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id))))){
        status.textContent='ตรวจรหัสฉบับที่ส่งตรวจ ต้องเป็น UUID จำนวน 1 ถึง 100 ฉบับ';return;
      }
      if(next.some(r=>r.versions&&(!r.versions.length||r.versions.length>100))){
        status.textContent='เลือกรุ่นในคลัง 1 ถึง 100 รุ่นต่อโครงและแท็ก';return;
      }
      if(next.some(r=>r.fields&&!Object.keys(r.fields).length)){
        status.textContent='เลือกอย่างน้อยหนึ่งช่องให้เห็น หรือปิดสิทธิ์เปิดแบบกรอก';return;
      }
      if(next.length>500){status.textContent='เลือกได้ไม่เกิน 500 สิทธิ์ต่อกุญแจ';return;}
      const panel=node('div','','key-dialog-body');
      const result=node('p','','key-feedback');
      result.setAttribute('role','status');
      if(legacy)panel.append(node('p','กลับไปใช้สิทธิ์เดิมทุกโครง กุญแจที่เข้า Editor ได้จะบันทึกและส่งตรวจได้อีกครั้ง กฎแยกรายแท็กจะถูกล้าง','key-loss'));
      else{
        panel.append(node('p',next.length?'ตรวจให้ครบทุกโครง โครงที่ไม่อยู่ในรายการนี้จะเปิดไม่ได้':'ไม่มีสิทธิ์ที่เลือก กุญแจนี้จะเปิด iframe ไม่ได้ทุกโครง','key-loss'));
        for(const [i,c] of choices.entries()){
          if(!selected[i].size)continue;
          panel.append(node('strong',c.tagName+' · '+c.templateName),node('p',labels.filter(([id])=>selected[i].has(id)).map(([,label])=>label).join(' · ')));
          if(selected[i].has('history.view'))panel.append(node('p','ฉบับส่งตรวจที่เปิดได้ '+historyIds[i].join(', ')));
          if(selected[i].has('library.read'))panel.append(node('p','เปิดคลังเฉพาะรุ่น '+[...versions[i]].join(', ')));
          if(selected[i].has('filler.read'))for(const e of catalog.filter(e=>e.templateId===c.templateId&&modes[i][e.id])){
            panel.append(node('p',e.label+' · '+(e.action?'อนุญาต':modes[i][e.id]==='write'&&selected[i].has('filler.save')?'แก้ไขได้':'ดูอย่างเดียว')));
          }
        }
        if(missing.length)panel.append(node('p','ล้างกฎที่ไม่อยู่ในขอบเขตแล้ว '+missing.length+' รายการ'));
      }
      panel.append(node('p','เปิด iframe ใหม่เพื่อรับสิทธิ์ที่เพิ่ม การถอนสิทธิ์มีผลกับคำขอถัดไป','muted'),result);
      const confirm=action('ยืนยันบันทึก',lockOperation(result,async()=>{
        const res=await fetch(url,{method:'PUT',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(15000),
          body:JSON.stringify({mode:legacy?'legacy':'restricted',rules:next,expectedRevision:policy.revision,scopeRevision:policy.scopeRevision})});
        if(!res.ok){
          result.textContent=res.status===409?'สิทธิ์เปลี่ยนระหว่างตั้งค่า กรุณาปิดแล้วเปิดใหม่':apiError(res.status);
          return;
        }
        close();
        feedback.textContent='บันทึกสิทธิ์ iframe ของ '+'API Key · '+item.name+' แล้ว';
      }),'primary');
      present('ตรวจสิทธิ์ก่อนบันทึก',panel,[action('ปิด',close),action('กลับไปแก้',show),confirm],'API Key · '+item.name);
    };
    const buttons=[cancel];
    if(mode==='restricted')buttons.push(action('คืนสิทธิ์เดิม',()=>review(true)));
    const show=()=>present('สิทธิ์ iframe ผ่านแท็ก',body,buttons,'API Key · '+item.name);
    body.replaceChildren(note);
    if(choices.length){
      note.textContent=mode==='legacy'?'ปัจจุบันใช้สิทธิ์เดิม เลือกใหม่ให้ครบทุกโครง โครงที่ไม่เลือกจะเปิดไม่ได้':'เลือกสิทธิ์คลัง Editor Preview และแบบกรอกแยกกันได้';
      body.append(selectors,controls,historyBox,versionBox,formFields,summary);
      chooseTag();
      buttons.push(action('ตรวจและบันทึก',()=>review(false),'primary'));
    }else note.textContent='ยังไม่มีโครงที่ใช้ได้ ตรวจว่ากุญแจมีสิทธิ์อ่านและดูรุ่น มีแท็กที่ดูรายการหรือแก้โครงได้ และเชื่อมโครงนี้กับ iframe แล้ว';
    status.textContent='';
    body.append(status);
    show();
  }

  async function configureIframe(item){
    const url=base+'/'+encodeURIComponent(item.id)+'/iframe';
    const {body,status}=bodyWithStatus();
    const cancel=action('ปิด',close);
    body.append(node('strong',shortKey(item)),status);
    status.textContent='กำลังอ่านการตั้งค่า…';
    present('เว็บไซต์ที่ฝัง Editor',body,[cancel],'iframe');
    let policy;
    try{
      const response=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(12000)});
      if(!response.ok){status.textContent=apiError(response.status);return;}
      policy=await response.json();
    }catch{status.textContent='โหลดการตั้งค่าไม่ได้ กรุณาลองอีกครั้ง';return;}
    if(!dialog.open||!body.isConnected)return;
    if(!policy.registered){
      status.textContent='กุญแจนี้ยังไม่ได้เปิดใช้ iframe ให้ผู้ดูแลระบบเชื่อมกุญแจกับโครงที่เผยแพร่ก่อน';
      return;
    }
    if(!policy.editable){
      status.textContent='ผู้ดูแลระบบกำหนดเว็บไซต์ไว้สำหรับกุญแจนี้ ติดต่อผู้ดูแลเพื่อให้เจ้าของพื้นที่จัดการได้';
      for(const site of policy.origins)body.append(node('p',site,'key-note'));
      return;
    }
    status.textContent='';
    const choices=node('fieldset','','key-choices key-modes');
    choices.append(node('legend','เว็บที่ขอเปิด Editor ได้'));
    const choice=(value,title,description)=>{
      const label=checkOption(value,title,policy.mode===value,description);
      const input=label.querySelector('input');
      input.type='radio';input.name='iframe-origin-mode';
      choices.append(label);
      return input;
    };
    const closed=choice('closed','แบบปิด','เฉพาะเว็บในรายชื่อด้านล่าง');
    const open=choice('open','แบบเปิด','ให้ระบบลูกค้าระบุเว็บทุกครั้งที่ขอลิงก์');
    const field=node('label','','key-iframe-sites');
    const sites=node('textarea');
    sites.rows=4;sites.spellcheck=false;sites.autocapitalize='none';
    sites.placeholder='https://portal.example.com\nhttps://branch.example.com';
    sites.value=policy.origins.join('\n');
    sites.oninput=()=>{status.textContent='';};
    sites.setAttribute('aria-label','เว็บไซต์ที่อนุญาต');
    field.append(node('strong','เว็บไซต์ที่อนุญาต'),node('small','หนึ่งเว็บต่อบรรทัด ใส่ https:// และพอร์ตถ้ามี เว้นว่างเพื่อหยุดการฝังทุกเว็บ','muted'),sites);
    const warning=node('p','ระบบลูกค้าต้องตรวจเว็บไซต์และสิทธิ์ผู้ใช้ก่อนขอลิงก์ เก็บ API Key ที่เซิร์ฟเวอร์เท่านั้น','key-note');
    const hint=node('p','ลิงก์หนึ่งใช้กับเว็บที่ระบุเท่านั้น การเปลี่ยนกฎจะยุติลิงก์และเซสชันเดิมของกุญแจนี้ โดยคงสิทธิ์เอกสารเดิม','muted');
    const save=action('บันทึกการตั้งค่า',lockOperation(status,async()=>{
      const payload={mode:open.checked?'open':'closed',expectedRevision:policy.revision};
      if(closed.checked){
        const origins=new Set();
        for(const [index,line] of sites.value.split('\n').entries()){
          const text=line.trim();
          if(!text)continue;
          const site=websiteOrigin(text);
          if(!site){
            status.textContent='ตรวจบรรทัดที่ '+(index+1)+' ระบุเฉพาะที่อยู่เว็บไซต์ เช่น https://portal.example.com โดยไม่ใส่เส้นทางหรือ *';
            return;
          }
          origins.add(site);
        }
        if(origins.size>100){status.textContent='ระบุได้สูงสุด 100 เว็บไซต์';return;}
        payload.origins=[...origins];
      }
      status.textContent='กำลังบันทึก…';
      const response=await fetch(url,{method:'PUT',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(payload),signal:AbortSignal.timeout(15000)});
      if(!response.ok){
        status.textContent=response.status===409?'การตั้งค่าเปลี่ยนแล้ว กรุณาปิดแล้วเปิดใหม่เพื่ออ่านค่าล่าสุด':
          response.status===400?'ตรวจที่อยู่เว็บไซต์อีกครั้ง ใช้ HTTPS และไม่ใส่เส้นทาง':apiError(response.status);
        return;
      }
      const saved=await response.json();
      close();
      feedback.textContent=item.name+' · บันทึกการฝัง Editor แล้ว · '+(saved.mode==='open'?'แบบเปิด':('แบบปิด · '+saved.origins.length+' เว็บไซต์'));
    }),'primary');
    function websiteOrigin(text){
      try{
        if(!/^https?:\/\/[^\s/?#@*,;\\]+\/?$/i.test(text))return;
        const u=new URL(text);
        if(u.protocol==='http:'&&!['localhost','127.0.0.1','[::1]'].includes(u.hostname))return;
        if(u.origin.length<=256)return u.origin;
      }catch{return;}
    }
    function showChoice(){
      field.hidden=open.checked;warning.hidden=closed.checked;status.textContent='';
    }
    choices.onchange=showChoice;showChoice();
    body.append(choices,field,warning,hint,status);
    cancel.textContent='ยกเลิก';
    dialog.querySelector('footer').append(save);
  }


  function changeKeyMode(item){
    const restore=item.mode==='tag';
    const title=restore?'กลับไปใช้สิทธิ์เดิม':'ย้ายไปใช้แท็ก';
    const {body,status}=bodyWithStatus();
    const choices=node('fieldset','','key-choices key-doc-options');
    body.append(node('strong',shortKey(item)));
    if(restore){
      body.append(node('p','จะถอนแท็กที่ผูกกับกุญแจนี้ทั้งหมด แล้วใช้สิทธิ์ที่เก็บไว้ก่อนย้าย เฉพาะโครงที่ยังได้รับอนุญาต'));
    }else{
      choices.append(node('legend','เลือกแท็กที่จะใช้แทนสิทธิ์เดิม'));
      for(const tag of tags)choices.append(checkOption(tag.id,tagName(tag.name),false,
        tag.allActions.length?'มีผลกับโครงใหม่ด้วย':''));
      body.append(choices);
    }
    body.append(node('p','ใช้กุญแจเดิมได้ ระบบจะปิดสิทธิ์ของเซสชัน Editor เดิมเมื่อเปลี่ยนโหมด','muted'),status);
    const request=async(payload,preview)=>{
      const response=await fetch(base+'/'+encodeURIComponent(item.id)+'/migration'+(preview?'/preview':''),{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(15000)
      });
      if(!response.ok){
        const error=await response.json().catch(()=>({}));
        status.textContent=error?.code==='EDITOR_TRANSITION_REQUIRED'
          ?'ย้ายไม่ได้ กรุณาให้ผู้ดูแลตั้งค่า iframe ให้รองรับทั้งบัญชีและรหัสงานก่อน'
          :response.status===409?'สิทธิ์เปลี่ยนแล้ว กรุณาโหลดข้อมูลใหม่แล้วตรวจอีกครั้ง':apiError(response.status);
        return;
      }
      return response.json();
    };
    const compare=action('เปรียบเทียบสิทธิ์',lockOperation(status,async()=>{
      const tagIds=Array.from(choices.querySelectorAll('input:checked'),input=>input.value);
      if(!restore&&!tagIds.length){status.textContent='เลือกอย่างน้อยหนึ่งแท็ก';return;}
      const payload={expectedRevision:item.revision,mode:restore?'direct':'tag',tagIds};
      status.textContent='กำลังเปรียบเทียบสิทธิ์…';
      const plan=await request(payload,true);
      if(!plan)return;
      const summary=node('div','','key-dialog-body');
      summary.append(node('strong',shortKey(item)),node('p',(restore?'ถอนแท็ก ':'ใช้แท็ก ')+
        (plan.tags.map(t=>tagName(t.name)).join(' · ')||'ไม่มีแท็ก')));
      if(!restore&&plan.broad.length)summary.append(node('p','แท็กที่เลือกมีสิทธิ์ครอบคลุมโครงที่เผยแพร่ใหม่ในอนาคตด้วย','key-loss'));
      if(plan.iframeConfigured)summary.append(node('p',restore
        ?'เว็บต้นทางต้องกลับไปส่ง externalUserId เพื่อเปิดร่างของบัญชีเดิม ร่างตามรหัสงานจะถูกเก็บแยกไว้'
        :'เว็บต้นทางต้องส่ง externalJobId แทน externalUserId ร่างของบัญชีเดิมจะถูกเก็บแยกไว้','key-loss'));
      else summary.append(node('p','ยังไม่ได้ตั้งค่า iframe สำหรับกุญแจนี้','muted'));
      const accessList=scope=>[...scope.actions.map(a=>actionsById.get(a)??a),
        ...(scope.iframe?[scope.iframe==='account'?'Editor ตามบัญชี':'Editor ตามรหัสงาน']:[])];
      for(const doc of plan.documents){
        const row=node('div','','tag-key-doc');
        const before=accessList(doc.before),after=accessList(doc.after);
        const lost=before.filter(a=>!after.includes(a)),gained=after.filter(a=>!before.includes(a));
        row.append(node('strong',doc.name+' · '+doc.id.slice(0,8)),
          node('div','ก่อน · '+(before.join(' · ')||'ไม่มีสิทธิ์'),'muted'),
          node('div','หลัง · '+(after.join(' · ')||'ไม่มีสิทธิ์')));
        if(gained.length)row.append(node('div','เพิ่ม · '+gained.join(' · ')));
        if(lost.length)row.append(node('div','เสียสิทธิ์ · '+lost.join(' · '),'key-loss'));
        if(!gained.length&&!lost.length)row.append(node('small','สิทธิ์เท่าเดิม','muted'));
        summary.append(row);
      }
      if(!plan.documents.some(d=>d.after.actions.length))summary.append(node('p','หลังเปลี่ยนจะไม่มีสิทธิ์เข้าถึงโครงที่เผยแพร่ผ่าน API','key-loss'));
      status.textContent='';summary.append(status);
      const confirm=action(restore?'ยืนยันกลับไปใช้สิทธิ์เดิม':'ยืนยันย้ายไปใช้แท็ก',lockOperation(status,async()=>{
        status.textContent='กำลังบันทึก…';
        const done=await request({...payload,confirmation:plan.confirmation},false);
        if(!done)return;
        close();remember(done.item);
        feedback.textContent=restore?'กลับไปใช้สิทธิ์เดิมแล้ว':'ย้ายไปใช้แท็กแล้ว สามารถกลับไปใช้สิทธิ์เดิมได้';
        await load(false);
      }),'primary');
      present('เปรียบเทียบสิทธิ์',summary,[action('ยกเลิก',close),action('ย้อนกลับ',()=>{status.textContent='';body.append(status);present(title,body,[action('ยกเลิก',close),compare]);}),confirm],title);
    }),'primary');
    present(title,body,[action('ยกเลิก',close),compare]);
  }

  function configure(item){
    const selected=new URLSearchParams(location.search).get('documentId');
    const draft={
      mode:item?(item.mode??'direct'):(tagRevision&&tags.length&&!selected?'tag':'direct'),
      tagIds:item?.tagIds??(requestedTag?[requestedTag]:[]),
      name:item?.name??'EzySuite',
      templateIds:item?.templateIds??(documents.some(doc=>doc.id===selected)?[selected]:[]),
      actions:item?.actions??['list']
    };
    const title=item?'แก้ไขสิทธิ์ของกุญแจ API':`สร้าง ${keyLabel}`;
    function setup(){
      const {body,status}=bodyWithStatus();
      const field=node('label','ชื่อการเชื่อมต่อ','key-value'),name=node('input');
      name.value=draft.name;name.required=true;name.maxLength=60;field.append(name);
      const docs=node('fieldset','','key-choices key-doc-options');
      docs.append(node('legend','โครงที่ EzySuite ใช้ได้'));
      if(item&&!item.templateIds.length){
        docs.append(node('p','กุญแจนี้ยังไม่มีโครงที่อนุญาต เลือกโครงที่ต้องการให้ API ใช้','muted'));
      }
      for(const doc of documents)docs.append(checkOption(doc.id,documentName(doc.id),draft.templateIds.includes(doc.id),documentDetails(doc)));
      for(const id of draft.templateIds.filter(id=>!documents.some(doc=>doc.id===id))){
        docs.append(checkOption(id,documentName(id),true,'โครงที่เคยเลือก'));
      }
      if(!docs.querySelector('input'))docs.append(node('p','ยังไม่มีโครงให้เลือก','muted'));
      const grants=node('fieldset','','key-choices');
      grants.append(node('legend','สิทธิ์ที่อนุญาต'));
      for(const [id,label] of permissions)grants.append(checkOption(id,label,draft.actions.includes(id)));
      const columns=node('div','','key-options');columns.append(docs,grants);
      const values=group=>Array.from(group.querySelectorAll('input:checked'),input=>input.value);
      const count=node('p','','key-configure-count');
      count.setAttribute('role','status');
      const updateCount=()=>{count.textContent='เลือก '+values(docs).length+' โครง · '+values(grants).length+' สิทธิ์';};
      columns.addEventListener('change',updateCount);updateCount();
      const hint=node('p','ทุกโครงที่เลือกใช้สิทธิ์ชุดเดียวกัน','key-scope-hint');
      const modes=node('fieldset','','key-choices key-modes');
      modes.append(node('legend','วิธีให้สิทธิ์'));
      const tagChoices=node('fieldset','','key-choices key-doc-options');
      tagChoices.append(node('legend','เลือกแท็กให้กุญแจ API'));
      for(const tag of tags){
        const total=Object.keys(tag.grants).length;
        const description=(total?total+' โครง':'ยังไม่มีสิทธิ์ใช้โครงที่เผยแพร่')+
          (tag.allActions.length?' · ครอบคลุมโครงใหม่ด้วย':'');
        tagChoices.append(checkOption(tag.id,tagName(tag.name),draft.tagIds.includes(tag.id),description));
      }
      if(!tags.length){
        const link=node('a','ไปสร้างแท็กในหน้าแท็กและสิทธิ์','workspace-related-link');
        link.href=workspaceRoute(company,'tags');tagChoices.append(link);
      }
      const preview=node('div');
      function showMode(){
        const tagged=draft.mode==='tag';
        hint.hidden=columns.hidden=tagged;
        tagChoices.hidden=preview.hidden=!tagged;
        if(tagged){
          const ids=values(tagChoices);
          count.textContent='เลือก '+ids.length+' แท็ก · ใช้ได้ '+apiAccess(tags,ids).size+' โครง';
          preview.replaceChildren(apiTagScope(node,{tags,documents},ids,item?.tagIds));
        }else updateCount();
      }
      if(!item&&tagRevision){
        for(const [mode,text,explanation] of [
          ['tag','ผ่านแท็ก','สิทธิ์เปลี่ยนตามแท็กที่มอบให้'],
          ['direct','กำหนดเอง','เลือกโครงและสิทธิ์โดยตรง']
        ]){
          const label=checkOption(mode,text,mode===draft.mode,explanation),radio=label.querySelector('input');
          radio.type='radio';radio.name='key-mode';
          radio.onchange=()=>{draft.mode=mode;showMode();};
          modes.append(label);
        }
      }else modes.hidden=true;
      tagChoices.onchange=showMode;
      body.append(field,modes,hint,columns,tagChoices,count,preview,status);
      showMode();
      const review=action(item?'ตรวจสิทธิ์ก่อนบันทึก':'ตรวจสิทธิ์ก่อนสร้าง',()=>{
        draft.name=name.value.trim();draft.templateIds=values(docs);draft.actions=values(grants);
        draft.tagIds=values(tagChoices);
        if(draft.mode==='tag'){
          if(!draft.name){status.textContent='กรอกชื่อการเชื่อมต่อ';name.focus();return;}
          if(!item&&!draft.tagIds.length){status.textContent='เลือกแท็กอย่างน้อยหนึ่งแท็กก่อนสร้างกุญแจ';return;}
        }else if(!draft.name||!draft.templateIds.length||!draft.actions.length){
          status.textContent='กรอกชื่อ แล้วเลือกอย่างน้อยหนึ่งโครงและหนึ่งสิทธิ์';return;
        }
        confirm();
      },'primary');
      present(title,body,[action('ยกเลิก',close),review],item?'ตั้งสิทธิ์':'ขั้น 1 จาก 3 · ตั้งสิทธิ์');
    }
    function confirm(){
      const {body,status}=bodyWithStatus();
      const scope=node('section','','key-review-scope');
      const heading=node('div','','key-scope-heading');
      heading.append(node('small','ชื่อการเชื่อมต่อ'),node('strong',draft.name));
      const tagged=draft.mode==='tag';
      const selection=tagged?{mode:'tag',name:draft.name,tagIds:draft.tagIds,expectedTagRevision:tagRevision}
        :{name:draft.name,templateIds:draft.templateIds,actions:draft.actions};
      scope.append(heading,tagged?apiTagScope(node,{tags,documents},draft.tagIds,item?.tagIds)
        :describeKeyScope(draft.templateIds,draft.actions));
      body.append(scope,node('p',tagged?'เมื่อเปลี่ยนสิทธิ์ของแท็ก กุญแจนี้จะเปลี่ยนตามทันที':'สิทธิ์ที่เลือกใช้กับทุกโครงในรายการนี้','key-scope-hint'),status);
      function verifyCreatedKey(){
        status.textContent='ยังยืนยันการสร้างกุญแจไม่ได้ ตรวจรายการกุญแจก่อนสร้างอีกครั้ง';
        const back=action('กลับไปตรวจรายการกุญแจ',()=>{close();void load();},'primary');
        submit.parentElement.replaceChildren(back);back.focus();
      }
      const submit=action(item?'บันทึกสิทธิ์':'สร้างกุญแจ',lockOperation(status,async()=>{
        const url=item?base+'/'+encodeURIComponent(item.id):base;
        let result;
        try{
          const response=await fetch(url,{
            method:item?'PATCH':'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify(item?{...selection,expectedRevision:item.revision}:selection),signal:AbortSignal.timeout(15000)
          });
          if(!response.ok){
            if(!item&&response.status>=500)verifyCreatedKey();
            else if(response.status===409||(tagged&&response.status===400)){
              status.textContent='ข้อมูลสิทธิ์อาจเปลี่ยนไป กรุณาโหลดรายการล่าสุดแล้วตรวจอีกครั้ง';
              submit.parentElement.replaceChildren(action('โหลดรายการล่าสุด',()=>{close();void load();},'primary'));
            }else status.textContent=apiError(response.status);
            return;
          }
          result=await response.json();
        }catch(error){if(item)throw error;verifyCreatedKey();return;}
        if(!result?.item||(!item&&typeof result.key!=='string')){
          if(!item)verifyCreatedKey();
          else status.textContent='ยังยืนยันผลบันทึกไม่ได้ กรุณาเปิดรายการกุญแจอีกครั้ง';
          return;
        }
        remember(result.item);
        if(tagged)void load(false);
        if(item){close();feedback.textContent='บันทึกสิทธิ์แล้ว';}
        else{receiptKey=result.key;receipt(result.item);}
      }),'primary');
      present(item?'ตรวจสอบสิทธิ์ก่อนบันทึก':'ตรวจสอบก่อนสร้าง',body,[action('กลับไปแก้',setup),submit],item?'ตรวจสิทธิ์':'ขั้น 2 จาก 3 · ตรวจสิทธิ์');
    }
    setup();
  }
  function receipt(item){
    const {body,status}=bodyWithStatus();
    body.append(node('p','ระบบแสดงค่ากุญแจ API ครั้งเดียว โปรดจัดเก็บอย่างปลอดภัยในระบบที่เชื่อมต่อ','key-note'));
    body.append(displayField(keyLabel,receiptKey,status));
    body.append(node('p','ส่งกุญแจในส่วนหัว Authorization ในรูปแบบ Bearer <API_KEY>','muted'),status);
    present('ตั้งค่าการเชื่อมต่อ API',body,[
      ...(scopeFor(item).actions.length?[action('ทดสอบการเชื่อมต่อ',()=>test(item,true))]:[]),
      action('เสร็จแล้ว',close,'primary')
    ],'ขั้น 3 จาก 3 · คัดลอกค่า');
  }
  function test(original,fromReceipt=false){
    const item=scopeFor(original);
    const listed=item.grants?item.templateIds.filter(id=>item.grants.get(id).has('list')):item.templateIds;
    const {body,status}=bodyWithStatus();
    body.classList.add('key-test-body');
    const input=node('input');
    input.type='password';input.autocomplete='off';input.spellcheck=false;input.required=true;
    input.setAttribute('aria-label',keyLabel);
    const label=node('label',keyLabel,'key-value');label.append(input);
    const choices=node('fieldset','','key-choices key-test-operations');
    choices.append(node('legend','เลือกคำสั่งทดสอบ'));
    const requests=[
      {id:'list',access:'list',title:'รายการโครงเอกสาร',path:'/flowdoc/v1/templates/search',body:{limit:10}},
      {id:'summary',access:'list',title:'ภาพรวมคลังโครงเอกสาร',path:'/flowdoc/v1/template-catalog/summary'},
      {id:'read',access:'read',title:'ดูรายละเอียดโครง',suffix:''},
      {id:'versions',access:'versions',title:'ดูรุ่นที่เผยแพร่',suffix:'/versions'},
      {id:'schema',access:'schema',title:'อ่านโครงสร้างข้อมูล',suffix:'/schema'}
    ].filter(option=>item.actions.includes(option.access));
    for(const entry of requests)choices.append(checkOption(entry.id,entry.title,true));
    const testDocuments=documents.filter(doc=>item.templateIds.includes(doc.id)&&
      (!item.grants||requests.some(op=>op.suffix!==undefined&&item.grants.get(doc.id).has(op.access))));
    const target=node('label','โครงที่จะทดสอบ','key-value key-test-document');
    const select=node('select');select.setAttribute('aria-label','โครงที่จะทดสอบ');
    if(!item.grants&&testDocuments.length!==1)select.add(new Option('เลือกโครงเอกสาร',''));
    for(const doc of testDocuments)select.add(new Option(documentName(doc.id),doc.id));
    const version=node('small','','muted');target.append(select,version);
    const results=node('ul','','key-test-results');results.setAttribute('aria-live','polite');
    const prompt=node('div','','key-test-context');
    prompt.append(node('strong',item.name),node('p','ทดสอบการยืนยันตัวตนด้วยกุญแจ API ของการเชื่อมต่อนี้','muted'));
    body.append(prompt);
    if(!fromReceipt)body.append(label);
    body.append(choices,target,status,results);
    const checked=()=>new Set(Array.from(choices.querySelectorAll('input:checked'),choice=>choice.value));
    function sync(){
      if(item.grants){
        for(const entry of requests.filter(op=>op.suffix!==undefined)){
          const input=choices.querySelector('input[value="'+entry.id+'"]');
          const allowed=item.grants.get(select.value)?.has(entry.access)??false;
          if(input.disabled===allowed)input.checked=allowed;
          input.disabled=!allowed;input.closest('label').hidden=!allowed;
        }
      }
      const selected=checked(),needsDocument=item.grants?testDocuments.length>0:requests.some(entry=>entry.suffix!==undefined&&selected.has(entry.id));
      target.hidden=!needsDocument;
      const doc=testDocuments.find(candidate=>candidate.id===select.value);
      version.textContent=doc?documentDetails(doc):'';
    }
    choices.addEventListener('change',sync);
    select.addEventListener('change',()=>{
      results.replaceChildren();status.textContent='';sync();
    });
    function failed(response,code){
      if(response.status===401)return 'กุญแจไม่ถูกต้องหรือถูกเพิกถอน';
      if(code==='WORKSPACE_MISMATCH')return 'กุญแจ API ใช้งานไม่ได้กับพื้นที่ทำงานนี้';
      if(response.status===403)return 'กุญแจไม่มีสิทธิ์สำหรับคำสั่งนี้';
      if(response.status===404)return 'โครงนี้อยู่นอกขอบเขตของกุญแจ';
      if(response.status===409)return 'ยังไม่มีรุ่นเผยแพร่ที่ API ใช้งานได้';
      if(response.status===503)return 'คำสั่งนี้ยังทำงานไม่ได้ชั่วคราว';
      return 'HTTP '+response.status;
    }
    function jsonResult(entry,data,doc){
      if(entry.id==='list'){
        if(!Array.isArray(data?.items)||(data.nextCursor!==null&&typeof data.nextCursor!=='string')){
          return {message:'ข้อมูลรายการตอบกลับไม่ตรงกับที่คาดไว้'};
        }
        if(!data.items.length)return {message:'กุญแจใช้ได้ · ยังไม่พบโครงในขอบเขตที่ตั้งไว้'};
        if(data.items.some(row=>!listed.includes(row?.templateId)))return {message:'รายการที่ได้ต่างจากขอบเขตที่เปิดอยู่ กรุณาโหลดหน้ากุญแจใหม่'};
        return {passed:true,message:'พบ '+data.items.length+' โครงในหน้านี้'+(data.nextCursor?' · มีหน้าถัดไป':'')};
      }
      if(entry.id==='summary'){
        const {total,published,unpublished}=data??{};
        const counts=[total,published,unpublished];
        if(counts.some(count=>!Number.isSafeInteger(count)||count<0)||Object.keys(data).length!==counts.length||
          published+unpublished!==total){
          return {message:'ข้อมูลภาพรวมตอบกลับไม่ตรงกับที่คาดไว้'};
        }
        if(total!==listed.length){
          return {message:'ผลรวมพบ '+total+' โครง · ขอบเขตที่เปิดอยู่มี '+listed.length+' โครง'};
        }
        return {passed:true,message:'โครงทั้งหมด '+total+' · เผยแพร่แล้ว '+published+
          ' · ยังไม่เผยแพร่ '+unpublished};
      }
      if(data?.templateId!==doc?.id)return;
      if(entry.id==='read'&&typeof data?.name==='string'&&Number.isSafeInteger(data.draftRevision)){
        return {passed:true,message:'บันทึกร่างครั้งที่ '+data.draftRevision};
      }
      if(entry.id==='versions'&&Array.isArray(data?.versions)&&Number.isSafeInteger(data.apiVersion)){
        return {passed:true,message:'API ใช้รุ่น '+data.apiVersion+' · เผยแพร่ล่าสุดรุ่น '+data.latestPublishedVersion};
      }
      if(entry.id==='schema'&&Array.isArray(data?.data)&&Array.isArray(data.sections)&&Number.isSafeInteger(data.apiVersion)){
        return {passed:true,message:'โครงสร้างข้อมูลรุ่น '+data.apiVersion+' · '+data.sections.length+' ส่วน'};
      }
    }
    function report(entry,doc,success,message){
      const row=node('li','','key-test-result');row.dataset.result=success?'pass':'fail';row.dataset.operation=entry.id;
      const name=node('div','','key-test-result-heading');name.append(node('strong',entry.title),node('span',success?'ผ่าน':'ยังไม่ผ่าน','key-test-result-status'));
      row.append(name,node('p',(entry.suffix!==undefined&&doc?doc.name+' · ':'')+message,'muted'));
      results.append(row);
      return Number(success);
    }
    const run=action('ส่งคำขอทดสอบ',lockOperation(status,async()=>{
      const key=fromReceipt?receiptKey:input.value.trim();
      const selected=checked(),operations=requests.filter(entry=>selected.has(entry.id));
      if(!key||!operations.length){status.textContent='ระบุกุญแจและเลือกคำสั่งอย่างน้อยหนึ่งรายการ';return;}
      const doc=testDocuments.find(candidate=>candidate.id===select.value);
      if(operations.some(entry=>entry.suffix!==undefined)&&!doc){status.textContent='เลือกโครงที่ต้องการทดสอบ';return;}
      input.value='';
      results.replaceChildren();
      const authorization='Bearer '+key;
      const requestOptions={credentials:'omit',redirect:'error',cache:'no-store'};
      status.textContent='กำลังตรวจสอบกุญแจ API ของการเชื่อมต่อนี้';
      try{
        const verification=await fetch(base+'/'+encodeURIComponent(item.id)+'/verify',{
          ...requestOptions,method:'POST',credentials:'same-origin',
          headers:{Authorization:authorization},signal:AbortSignal.timeout(12000)
        });
        if(verification.status!==204){
          const issue=await verification.json().catch(()=>null);
          if(issue?.code==='API_KEY_VERIFICATION_FAILED'){
            status.textContent='กุญแจ API ไม่ตรงกับการเชื่อมต่อนี้ หรือถูกเพิกถอน';
          }else if(verification.status===401){
            status.textContent='เข้าสู่ระบบอีกครั้งเพื่อตรวจสอบกุญแจ API';
          }else if(verification.status===403){
            status.textContent='คุณไม่มีสิทธิ์ตรวจสอบกุญแจ API ของพื้นที่ทำงานนี้';
          }else{
            status.textContent='ระบบไม่สามารถยืนยันกุญแจ API ได้';
          }
          return;
        }
      }catch(error){
        status.textContent=error.name==='TimeoutError'?'รอผลตรวจสอบกุญแจเกินเวลาที่กำหนด':'ติดต่อ FlowDoc ไม่สำเร็จ';
        return;
      }
      let passed=0;
      for(const entry of operations){
        status.textContent='กำลังทดสอบ · '+entry.title;
        const requestBody=entry.body;
        const path=entry.path??'/flowdoc/v1/templates/'+encodeURIComponent(doc.id)+entry.suffix;
        const url=new URL(path,location.origin);url.searchParams.set('workspaceId',workspaceId);
        try{
          const response=await fetch(url.pathname+url.search,{
            ...requestOptions,
            ...(requestBody===undefined?{}:{method:'POST',body:JSON.stringify(requestBody)}),
            headers:{Authorization:authorization,...(requestBody===undefined?{}:{'Content-Type':'application/json'})},
            signal:AbortSignal.timeout(12000)
          });
          if(!response.ok){
            const issue=await response.json().catch(()=>null);
            report(entry,doc,false,failed(response,issue?.code));
          }else{
            const detail=jsonResult(entry,await response.json().catch(()=>null),doc);
            passed+=report(entry,doc,detail?.passed===true,detail?.message??'ข้อมูลตอบกลับไม่ตรงกับคำสั่ง');
          }
        }catch(error){report(entry,doc,false,error.name==='TimeoutError'?'รอผลเกินเวลาที่กำหนด':'ติดต่อ FlowDoc ไม่สำเร็จ');}
      }
      status.textContent='ทดสอบผ่าน '+passed+' จาก '+operations.length+' คำสั่ง';
      status.scrollIntoView({block:'nearest'});
    }),'primary');
    sync();
    present('ทดสอบการเชื่อมต่อ',body,[action(fromReceipt?'กลับไปคัดลอกค่า':'ปิด',fromReceipt?()=>receipt(item):close),run],keyLabel);
  }
  function revoke(item){
    const {body,status}=bodyWithStatus();
    body.append(node('p','เมื่อเพิกถอน “'+item.name+'” ระบบจะปฏิเสธคำขอใหม่ที่ใช้กุญแจ API นี้'),status);
    const confirm=action('ยืนยันเพิกถอน',lockOperation(status,async()=>{
      const response=await fetch(base+'/'+encodeURIComponent(item.id),{method:'DELETE'});
      if(!response.ok){status.textContent=apiError(response.status);return;}
      remember({...item,revokedAt:true});close();feedback.textContent='เพิกถอนกุญแจแล้ว';
      void load(false);
    }),'workspace-danger');
    present(`เพิกถอน ${keyLabel}`,body,[action('ยกเลิก',close),confirm]);
  }
  function listHeader(){
    const header=node('div','','key-list-header');
    const text=node('div');text.append(node('h3',keyLabel),node('p','ให้สิทธิ์ผ่านแท็กหรือกำหนดเอง แล้วทดสอบการเชื่อมต่อ','muted'));
    const actions=node('div','','key-list-actions');
    actions.append(guide);
    if(documents.length||tags.length)actions.append(action('สร้างกุญแจ API',()=>configure(),'primary'));
    header.append(text,actions);
    return header;
  }
  function renderList(){
    section.replaceChildren(listHeader(),feedback,list);
    list.replaceChildren();
    const active=items.filter(item=>!item.revokedAt);
    const revoked=items.filter(item=>item.revokedAt);
    if(!active.length){
      const empty=node('div','','key-empty');
      empty.append(node('strong',revoked.length?'ไม่มีกุญแจที่เปิดใช้งาน':'ยังไม่มีกุญแจ'),node('p',documents.length?'เลือกแท็กหรือกำหนดสิทธิ์ให้ระบบที่ต้องการเชื่อมต่อ':'เผยแพร่โครงเอกสารอย่างน้อยหนึ่งรุ่นเพื่อเริ่มเชื่อมต่อ','muted'));
      list.append(empty);
    }
    for(const [keys,label,isRevoked] of [[active,'กุญแจที่เปิดใช้งาน',false],[revoked,'กุญแจที่เพิกถอน',true]]){
      if(!keys.length)continue;
      const group=node(isRevoked?'details':'section','','key-group');
      const groupTitle=node(isRevoked?'summary':'div','','key-group-title');
      groupTitle.append(node(isRevoked?'strong':'h4',label),node('span',String(keys.length),'key-group-count'));group.append(groupTitle);
      for(const original of keys){
        const item=scopeFor(original);
        const supportedActions=item.actions.filter(id=>actionsById.has(id));
        const hasScope=Boolean(item.templateIds.length&&supportedActions.length);
        const card=node('article','','key-card');
        const row=node('div','','key-card-row'),identity=node('div','','key-card-identity');
        const title=node('div','','key-card-title');
        const state=isRevoked?'เพิกถอนแล้ว':hasScope?'เปิดใช้งาน':'รอกำหนดสิทธิ์';
        const badge=node('span',state,isRevoked?'key-pill key-off':hasScope?'key-pill':'key-pill key-attention');
        title.append(node('h5',item.name),badge);
        title.append(node('span',item.mode==='tag'?'ผ่านแท็ก':'กำหนดเอง','key-source'));
        if(item.mode==='tag'&&!isRevoked)identity.append(node('small',apiTagsFor(tags,item.tagIds).map(t=>tagName(t.name)).join(' · ')||'ยังไม่มีแท็ก','muted'));
        const meta=node('p','','key-card-meta');
        meta.append(node('code',(item.keyPrefix||'')+'••••••••'));
        if(!isRevoked)meta.append(node('span',hasScope?item.templateIds.length+' โครง · '+supportedActions.length+' สิทธิ์':'เพิ่มโครงและสิทธิ์เพื่อเริ่มใช้งาน'));
        identity.prepend(title,meta);
        if(!isRevoked&&hasScope){
          const used=node('ul','','key-card-documents');
          used.setAttribute('aria-label','โครงที่อนุญาต');
          for(const id of item.templateIds.slice(0,2))used.append(node('li',documentName(id)));
          if(item.templateIds.length>2)used.append(node('li','อีก '+(item.templateIds.length-2)+' โครง','key-more-documents'));
          identity.append(used);
        }
        row.append(identity);card.append(row);
        if(!isRevoked){
          const tools=node('div','','key-card-actions');
          const edit=action(item.mode==='tag'?'จัดการแท็ก':'แก้สิทธิ์',()=>configure(original),hasScope?'':'primary');
          const check=action('ทดสอบการเชื่อมต่อ',()=>test(original),hasScope?'primary':'');
          if(hasScope)tools.append(check);
          tools.append(edit,action('ตั้งค่า iframe',()=>configureIframe(original)));
          if(item.mode==='tag')tools.append(action('สิทธิ์ iframe',()=>configureIframeActions(original)));
          row.append(tools);
        }
        const details=node('details','','key-card-details');
        const detailBody=node('div','','key-details-body');
        details.append(node('summary',isRevoked?'ขอบเขตสิทธิ์เดิม':'ขอบเขตและการจัดการ'),detailBody);
        if(item.mode==='tag'){
          details.addEventListener('toggle',()=>{
            if(!details.open||detailBody.childElementCount)return;
            detailBody.append(isRevoked?node('p','เพิกถอนแล้ว ไม่มีสิทธิ์ใช้งาน'):apiTagScope(node,{tags,documents},item.tagIds));
          });
        }
        else detailBody.append(describeKeyScope(item.templateIds,supportedActions));
        if(item.mode!=='tag'&&hasScope&&!isRevoked)detailBody.append(node('p','ใช้สิทธิ์ชุดนี้กับทุกโครงที่แสดง','key-scope-hint'));
        const manage=node('div','','key-card-manage');
        manage.append(details);
        if(!isRevoked&&tagRevision&&(item.canRestoreDirect||(item.mode!=='tag'&&tags.length))){
          manage.append(action(item.canRestoreDirect?'กลับไปใช้สิทธิ์เดิม':'ย้ายไปใช้แท็ก',()=>changeKeyMode(original)));
        }
        if(!isRevoked)manage.append(action('เพิกถอน',()=>revoke(item),'key-remove'));
        card.append(manage);group.append(card);
      }
      list.append(group);
    }
  }
  async function load(initial=true){
    if(initial){section.replaceChildren(listHeader(),node('p','กำลังโหลดรายการกุญแจ…','muted'));}
    try{
      const response=await fetch(base,{cache:'no-store'});
      if(!response.ok)throw Error();
      const data=await response.json();
      items=data.items;documents=data.documents;tags=data.tags??[];tagRevision=data.tagRevision;renderList();
      if(requestedTag){
        if(tags.some(t=>t.id===requestedTag))configure();
        requestedTag=null;
        const url=new URL(location.href);url.searchParams.delete('assignTag');history.replaceState(history.state,'',url);
      }
    }catch{
      if(initial)section.replaceChildren(listHeader(),node('p','โหลดรายการกุญแจไม่ได้','muted'),action('ลองโหลดอีกครั้ง',()=>void load()));
    }
  }
  void load();
}

function icon(name){
  const paths={
    bell:'M5 16c2-2 2-4 2-7a5 5 0 0 1 10 0c0 3 0 5 2 7z M10 19a2 2 0 0 0 4 0',
    panel:'M3 5h18v14H3z M9 5v14',
    settings:'M10 3h4l.6 2.2 2 .9 2.1-.7 2 3.4-1.5 1.6v2.9l1.5 1.6-2 3.4-2.1-.7-2 .9L14 21h-4l-.6-2.5-2-.9-2.1.7-2-3.4 1.5-1.6v-2.9L3.3 8.8l2-3.4 2.1.7 2-.9z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
    folder:'M3 7V5h7l2 2h9v12H3z',
    trash:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
    link:'M10 13a3 3 0 0 0 4 0l4-4a3 3 0 0 0-4-4l-2 2m2 4a3 3 0 0 0-4 0l-4 4a3 3 0 0 0 4 4l2-2',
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
  const detailBack=document.querySelector('#return-library');
  detailBack.textContent='← คลังโครงเอกสาร';
  const detailScope=document.createElement('span');detailScope.className='document-workspace-crumb';detailScope.hidden=true;
  detailBack.after(detailScope);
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
  const getView=()=>localStorage.getItem(viewKey)==='grid'?'grid':'list';
  function saveView(value){localStorage.setItem(viewKey,value);setView(value);}
  function setView(value){
    cards.dataset.view=value;
    for(const button of views.children)button.setAttribute('aria-pressed',String(button.value===value));
  }
  for(const [value,label] of [['list','รายการ'],['grid','การ์ด']]){
    const button=document.createElement('button');
    button.type='button';button.value=value;button.append(icon(value),label);
    button.onclick=()=>saveView(value);
    views.append(button);
  }
  setView(getView());
  const find=document.createElement('label'),refresh=document.querySelector('#refresh');
  find.className='catalog-find';find.append(icon('search'),search);
  refresh.replaceChildren(icon('refresh'));refresh.setAttribute('aria-label','รีเฟรช');refresh.title='รีเฟรช';
  heading.append(document.querySelector('#count'));
  const options=document.querySelector('#catalog-options');
  toolbar.replaceChildren(find,...(options?[options]:[]),views,refresh);
  const status=document.querySelector('#status');
  const cue=document.createElement('p');cue.className='workspace-catalog-context';cue.hidden=true;hero.before(cue);
  let context=null;
  function sync(){
    const empty=cards.querySelector('.empty');
    const first=Boolean(empty)&&!search.value.trim()&&!document.querySelector('#catalog-status')?.value&&!status.textContent.trim();
    toolbar.hidden=first;
    const emptyConfirmed=first&&!create.disabled&&!create.hidden;
    hero.classList.toggle('workspace-catalog-empty',emptyConfirmed);
    if(first){
      const stamp=String(emptyConfirmed)+'/'+String(Boolean(context?.canInvite))+'/'+String(context?.receipt??'');
      if(empty.dataset.workspaceEmpty!==stamp){
        empty.dataset.workspaceEmpty=stamp;
        const title=document.createElement('strong'),hint=document.createElement('span');
        title.textContent=emptyConfirmed?'สร้างโครงเอกสารแรก':'ยังไม่มีโครงเอกสารที่เปิดได้';
        hint.textContent=emptyConfirmed?'เริ่มร่างในพื้นที่นี้ แล้วกลับมาเปิดงานต่อจากคลัง':context?.company?'เมื่อได้รับสิทธิ์เปิดโครง เอกสารจะแสดงในคลังนี้':'โครงที่บันทึกจะแสดงในคลังนี้';
        empty.replaceChildren(title,hint);
        if(emptyConfirmed){
          const actions=document.createElement('span');actions.className='workspace-empty-actions';
          const start=document.createElement('button');start.type='button';start.className='primary';start.textContent='สร้างโครงเอกสาร';
          start.onclick=()=>create.click();actions.append(start);
          if(context?.canInvite){
            const invite=document.createElement('a');invite.className='workspace-related-link';invite.textContent='เชิญสมาชิก';
            invite.href=workspaceRoute(context.company,'members',{invite:'1'});actions.append(invite);
          }
          empty.append(actions);
        }
      }
    }
    for(const card of cards.querySelectorAll('.card-open')){
      const kind=card.querySelector('.card-kind'),meta=card.querySelector('.meta');
      if(meta&&kind)meta.hidden=meta.textContent===kind.textContent;
      const link=card.querySelector('.card-link');
      if(link)link.textContent='ดูรายละเอียด →';
    }
  }
  new MutationObserver(sync).observe(cards,{childList:true});
  new MutationObserver(sync).observe(status,{childList:true});
  new MutationObserver(sync).observe(create,{attributes:true,attributeFilter:['hidden','disabled']});
  sync();
  return {get:getView,set:saveView,setContext(value){
    context=value;
    detailScope.hidden=false;detailScope.textContent=' / '+value.displayName;
    cue.hidden=false;
    cue.textContent=value.displayName+(value.receipt==='created'?' · สร้าง Workspace แล้ว':value.receipt==='joined'?' · เข้าร่วม Workspace แล้ว':
      value.receipt==='unavailable'?' · เปิดพื้นที่เดิมไม่ได้ด้วยบัญชีนี้':'');
    sync();
  }};
}


function mountSettings({login,catalogView,getSidebar,saveSidebar,restoreFocus,onWorkspaceRenamed}){
  const dialog=document.createElement('dialog');
  dialog.className='flowdoc-settings';
  dialog.setAttribute('aria-labelledby','flowdoc-settings-title');
  dialog.innerHTML=`
    <header><h2 id="flowdoc-settings-title">การตั้งค่า</h2><button type="button" aria-label="ปิดการตั้งค่า">×</button></header>
    <div class="settings-layout">
      <nav aria-label="หมวดการตั้งค่า">
        <input type="search" aria-label="ค้นหาค่าตั้ง" placeholder="ค้นหาค่าตั้ง">
        <div class="settings-app-nav"><h3>ตัวแอป</h3><button type="button" value="appearance">การแสดงผล</button><button type="button" value="theme" hidden>ธีมและสี</button></div>
        <div class="settings-workspace-nav" hidden>
          <h3></h3>
          <button type="button" value="workspace" hidden>ข้อมูลพื้นที่ทำงาน</button>
          <button type="button" value="review" hidden>กติกาการตรวจร่าง</button>
        </div>
        <p class="settings-no-results" hidden>ไม่พบค่าตั้งที่ตรงกับคำค้น</p>
      </nav>
      <div class="settings-content">
        <section aria-labelledby="settings-appearance-title">
          <p class="settings-scope">ตัวแอป</p>
          <h3 id="settings-appearance-title" tabindex="-1">การแสดงผล</h3>
          <p class="settings-description"></p>
          <label class="settings-row"><span>แถบซ้าย<small>เลือกตอนเปิดคลังหรือพื้นที่ทำงาน</small></span>
            <select aria-label="แถบซ้าย"><option value="auto">ตามขนาดหน้าจอ</option><option value="open">เปิดไว้</option><option value="closed">หุบไว้</option></select>
          </label>
          <label class="settings-row"><span>มุมมองคลัง<small>เลือกระหว่างรายการกับการ์ด</small></span>
            <select aria-label="มุมมองคลัง"><option value="list">รายการ</option><option value="grid">การ์ด</option></select>
          </label>
        </section>
        <section aria-labelledby="settings-theme-title" hidden>
          <p class="settings-scope">ตัวแอป</p>
          <h3 id="settings-theme-title" tabindex="-1">ธีมและสี</h3>
          <p class="settings-description">ใช้กับหน้าจอ FlowDoc ของบัญชีนี้ในเบราว์เซอร์นี้</p>
          <div data-theme-controls></div>
        </section>
        <section aria-labelledby="settings-workspace-title" hidden>
          <p class="settings-scope"></p>
          <h3 id="settings-workspace-title" tabindex="-1">ข้อมูลพื้นที่ทำงาน</h3>
          <p class="settings-description">มีผลกับตัวสลับพื้นที่และคำเชิญของ Workspace นี้</p>
          <label class="settings-row"><span>ชื่อพื้นที่ทำงาน</span>
            <input type="text" maxlength="80" required>
          </label>
        </section>
        <section aria-labelledby="settings-review-title" hidden>
          <p class="settings-scope"></p>
          <h3 id="settings-review-title" tabindex="-1">กติกาการตรวจร่าง</h3>
          <p class="settings-description">มีผลกับผู้ที่มีสิทธิ์ยืนยันการตรวจร่างใน Workspace นี้ ส่วนการกำหนดว่าต้องตรวจร่างก่อนเผยแพร่ทำได้ในรายละเอียดของแต่ละโครง</p>
          <label class="settings-row" hidden><span>ผู้ร่วมแก้ยืนยันการตรวจได้ไหม</span>
            <select aria-label="ผู้ร่วมแก้ยืนยันการตรวจได้ไหม"><option value="true">ต้องให้ผู้ตรวจคนอื่นยืนยัน</option><option value="false">ให้ผู้ร่วมแก้ที่มีสิทธิ์ยืนยันได้</option></select>
          </label>
          <button class="settings-retry" type="button" hidden>ลองโหลดอีกครั้ง</button>
        </section>
        <footer><p role="status"></p><button type="button" class="primary" disabled>บันทึก</button></footer>
      </div>
    </div>`;
  document.body.append(dialog);
  const find=selector=>dialog.querySelector(selector);
  const [appearance,themePanel,workspacePanel,reviewPanel]=dialog.querySelectorAll('.settings-content section');
  const workspaceInput=workspacePanel.querySelector('input');
  const [sidebarSelect,catalogSelect,reviewSelect]=dialog.querySelectorAll('select');
  const search=find('input[type="search"]'),footerStatus=find('footer [role="status"]');
  const save=find('footer button'),close=find('header button'),retry=find('.settings-retry');
  const appNav=find('.settings-app-nav'),workspaceNav=find('.settings-workspace-nav');
  const appearanceButton=appNav.querySelector('[value="appearance"]'),themeButton=appNav.querySelector('[value="theme"]');
  const workspaceButton=workspaceNav.querySelector('[value="workspace"]'),reviewButton=workspaceNav.querySelector('[value="review"]');
  const reviewRow=reviewSelect.closest('label');
  appearance.querySelector('.settings-description').textContent='การแสดงผลของบัญชี '+login+' ในเบราว์เซอร์นี้';
  let current='appearance',workspace=null,rules=null,initialAppearance=[],initialReview=null,saving=false,request=0,opener=null;
  const theme=window.flowdocTheme?.editor(find('[data-theme-controls]'),()=>{footerStatus.textContent='';updateSave();});
  const appearanceDirty=()=>sidebarSelect.value!==initialAppearance[0]||catalogSelect.value!==initialAppearance[1];
  const workspaceNameInput=()=>workspaceInput.value.trim().normalize('NFC');
  const workspaceDirty=()=>workspace!==null&&workspaceNameInput()!==workspace.displayName;
  const reviewDirty=()=>initialReview!==null&&reviewSelect.value!==initialReview;
  const themeDirty=()=>Boolean(theme?.dirty());
  const activeDirty=()=>({appearance:appearanceDirty,theme:themeDirty,workspace:workspaceDirty,review:reviewDirty})[current]();

  function updateWorkspaceScope(){
    const scope='Workspace · '+(workspace?.label??workspace?.displayName??rules?.name??'');
    workspaceNav.querySelector('h3').textContent=scope+' · เจ้าของ';
    workspacePanel.querySelector('.settings-scope').textContent=scope;
    reviewPanel.querySelector('.settings-scope').textContent=scope;
  }

  function renderNav(){
    const term=search.value.trim().toLocaleLowerCase('th');
    appearanceButton.hidden=!('ตัวแอป การแสดงผล แถบซ้าย มุมมองคลัง รายการ การ์ด'.includes(term));
    themeButton.hidden=!theme||!('ตัวแอป ธีมและสี สว่าง มืด พื้น แผง เมนูซ้าย แถบบน ปุ่มหลัก'.includes(term));
    appNav.hidden=appearanceButton.hidden&&themeButton.hidden;
    workspaceButton.hidden=!workspace||!('workspace '+workspace.displayName+' ข้อมูลพื้นที่ทำงาน ชื่อพื้นที่ทำงาน เปลี่ยนชื่อ'.toLocaleLowerCase('th').includes(term));
    reviewButton.hidden=!rules||!('workspace '+rules.name+' กติกา การตรวจร่าง ผู้ร่วมแก้ ผู้ตรวจ'.toLocaleLowerCase('th').includes(term));
    workspaceNav.hidden=workspaceButton.hidden&&reviewButton.hidden;
    find('.settings-no-results').hidden=!appNav.hidden||!workspaceNav.hidden;
    for(const button of dialog.querySelectorAll('nav button')){
      if(button.value===current)button.setAttribute('aria-current','true');
      else button.removeAttribute('aria-current');
    }
  }
  function updateSave(){save.disabled=saving||!activeDirty()||(current==='workspace'&&!workspaceNameInput())||(current==='theme'&&!theme?.valid());}
  function select(view){
    current=(view==='review'&&rules)||(view==='workspace'&&workspace)||(view==='theme'&&theme)?view:'appearance';
    appearance.hidden=current!=='appearance';themePanel.hidden=current!=='theme';workspacePanel.hidden=current!=='workspace';reviewPanel.hidden=current!=='review';
    footerStatus.textContent='';
    if(current==='theme')theme.show();
    renderNav();updateSave();
    dialog.querySelector('.settings-content section:not([hidden]) h3').focus({preventScroll:true});
    if(current==='review'&&initialReview===null)void loadReview();
  }
  async function loadReview(){
    if(!rules)return;
    const pending=++request,url=rules.url;
    initialReview=null;reviewRow.hidden=true;retry.hidden=true;
    footerStatus.textContent='กำลังโหลดกติกา…';updateSave();
    try{
      const response=await fetch(url);
      if(!response.ok)throw Error(response.status===403?'คุณไม่มีสิทธิ์ดูค่าตั้งนี้แล้ว':'โหลดกติกาไม่ได้');
      const {independent}=await response.json();
      if(typeof independent!=='boolean')throw Error('อ่านค่าตั้งไม่ได้');
      if(pending!==request||!dialog.open)return;
      initialReview=String(independent);reviewSelect.value=initialReview;reviewRow.hidden=false;
      if(current==='review')footerStatus.textContent='';
    }catch(error){
      if(pending!==request||!dialog.open)return;
      if(current==='review')footerStatus.textContent=error.message==='Failed to fetch'?'ติดต่อระบบไม่ได้':error.message;
      retry.hidden=false;
    }
    updateSave();
  }
  function open(view='appearance'){
    if(dialog.open){select(view);return;}
    opener=document.activeElement;
    initialAppearance=[getSidebar(),catalogView.get()];
    theme?.open();
    [sidebarSelect.value,catalogSelect.value]=initialAppearance;
    workspaceInput.value=workspace?.displayName??'';
    initialReview=null;reviewRow.hidden=true;retry.hidden=true;
    search.value='';
    dialog.showModal();select(view);
  }
  function requestClose(){
    if(saving)return;
    if((appearanceDirty()||themeDirty()||workspaceDirty()||reviewDirty())&&!window.confirm('ปิดการตั้งค่าและละทิ้งค่าที่ยังไม่ได้บันทึก?'))return;
    ++request;dialog.close();
  }
  save.onclick=async()=>{
    if(saving||!activeDirty())return;
    if(current==='theme'){
      if(!theme?.valid())return;
      try{theme.save();footerStatus.textContent='บันทึกธีมแล้ว';}
      catch{footerStatus.textContent='บันทึกธีมในเบราว์เซอร์นี้ไม่ได้';}
      updateSave();return;
    }
    if(current==='appearance'){
      try{
        if(sidebarSelect.value!==initialAppearance[0])saveSidebar(sidebarSelect.value);
        if(catalogSelect.value!==initialAppearance[1])catalogView.set(catalogSelect.value);
        footerStatus.textContent='บันทึกแล้ว';
      }catch{footerStatus.textContent='บันทึกในเบราว์เซอร์นี้ไม่ได้';}
      initialAppearance=[getSidebar(),catalogView.get()];updateSave();return;
    }
    const renaming=current==='workspace';
    const active=renaming?workspace:rules;
    if(!active)return;
    const control=renaming?workspaceInput:reviewSelect;
    const selected=renaming?workspaceNameInput():reviewSelect.value;
    if(renaming&&!selected)return;
    const url=renaming?'/api/workspaces/'+encodeURIComponent(active.workspaceId):active.url;
    const method=renaming?'PATCH':'PUT';
    const body=renaming?{displayName:selected}:{independent:selected==='true'};
    const unchanged=()=>active===(renaming?workspace:rules);
    saving=control.disabled=close.disabled=true;
    for(const button of dialog.querySelectorAll('nav button'))button.disabled=true;
    updateSave();
    try{
      const response=await fetch(url,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      if(!unchanged())return;
      if(!response.ok){footerStatus.textContent=response.status===403?'คุณไม่มีสิทธิ์บันทึกค่าตั้งนี้แล้ว':'บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง';return;}
      if(renaming){
        const updated=await response.json();
        if(!unchanged())return;
        if(!isWorkspaceIdentity(updated)||updated.workspaceId!==active.workspaceId||updated.company!==active.company)throw Error('Invalid workspace identity');
        workspace={...active,...updated};
        workspaceInput.value=updated.displayName;
        if(rules)rules={...rules,name:updated.displayName};
        updateWorkspaceScope();renderNav();
        onWorkspaceRenamed(updated);
      }else initialReview=selected;
      footerStatus.textContent='บันทึกแล้ว';
    }catch{if(unchanged())footerStatus.textContent='ยังยืนยันการบันทึกไม่ได้ กรุณาลองอีกครั้ง';}
    finally{
      saving=control.disabled=close.disabled=false;
      for(const button of dialog.querySelectorAll('nav button'))button.disabled=false;
      updateSave();
    }
  };
  for(const control of [sidebarSelect,catalogSelect,reviewSelect])control.onchange=()=>{footerStatus.textContent='';updateSave();};
  workspaceInput.oninput=()=>{footerStatus.textContent='';updateSave();};
  workspaceInput.onkeydown=event=>{if(event.key==='Enter'&&!save.disabled){event.preventDefault();save.click();}};
  for(const button of dialog.querySelectorAll('nav button'))button.onclick=()=>select(button.value);
  retry.onclick=()=>void loadReview();
  search.oninput=renderNav;
  close.onclick=requestClose;
  dialog.oncancel=event=>{event.preventDefault();requestClose();};
  dialog.onclose=()=>{
    if(opener instanceof HTMLElement&&opener.isConnected&&opener.tabIndex>=0&&opener.getClientRects().length){
      opener.focus({preventScroll:true});
    }else restoreFocus();
    opener=null;
  };
  return {open,setWorkspace(value){
    workspace=value;
    workspaceInput.value=workspace?.displayName??'';
    updateWorkspaceScope();
    if(dialog.open&&current==='workspace'&&!workspace)select('appearance');
    renderNav();
  },setReviewRules(value){
    rules=value;
    updateWorkspaceScope();
    if(!rules){
      ++request;initialReview=null;
      if(dialog.open&&current==='review')select('appearance');
    }
    renderNav();
  }};
}

function mountLibrarySidebar(logout,login,spaces,catalogView){
  const header=document.querySelector('.topbar');
  const brand=header.querySelector('.brand');
  const workspace=document.createElement('details'),spaceButton=document.createElement('summary');
  workspace.className='workspace-picker';spaceButton.append(icon('user'),'พื้นที่ส่วนตัว');
  const current=document.createElement('div');
  current.className='current-workspace';
  const owner=document.createElement('small');owner.textContent='บัญชี '+login;
  const company=new URLSearchParams(location.search).get('company');
  const selectedName=document.createElement('span');
  spaceButton.replaceChildren(icon(company?'folder':'user'),selectedName);
  current.append(owner);
  function renderPicker(){
    const entries=document.createDocumentFragment();
    for(const item of spaces){
      const link=document.createElement('a');
      link.href=libraryUrl(item.company);
      link.replaceChildren(icon(item.company?'folder':'user'),document.createTextNode(workspaceLabel(spaces,item.company)));
      if((item.company??null)===company)link.setAttribute('aria-current','page');
      entries.append(link);
    }
    if(spaces.some(item=>item.company)){
      const all=document.createElement('a');
      all.href=libraryUrl(null,'account-library');
      all.className='workspace-all-spaces';
      all.append(icon('grid'),'ทุกพื้นที่ของฉัน');
      if(new URLSearchParams(location.search).get('manage')==='account-library')all.setAttribute('aria-current','page');
      entries.append(all);
    }
    current.querySelectorAll('a').forEach(link=>link.remove());
    current.insertBefore(entries,current.querySelector('.workspace-create'));
    selectedName.textContent=workspaceLabel(spaces,company);
  }
  function upsertWorkspace(item){
    if(!item.company)return;
    const index=spaces.findIndex(space=>space.company===item.company);
    const updates=Object.fromEntries(Object.entries(item).filter(([,value])=>value!==undefined));
    if(index<0)spaces.push(updates);
    else spaces[index]={...spaces[index],...updates};
    renderPicker();
    setLibraryTitle();
    window.dispatchEvent(new Event('flowdoc:workspace-identities'));
  }
  function setLibraryTitle(){
    document.title='คลังโครงเอกสาร'+(company?' · '+workspaceLabel(spaces,company):'')+' · FlowDoc';
  }
  renderPicker();setLibraryTitle();
  window.addEventListener('flowdoc:workspace-unavailable',e=>{
    const index=spaces.findIndex(space=>space.company===e.detail);
    if(index>=0){spaces.splice(index,1);renderPicker();}
    if(e.detail===new URLSearchParams(location.search).get('company')){
      document.querySelector('.workspace-admin-entry')?.replaceChildren();
      document.querySelector('.catalog-actions')?.remove();
      document.querySelectorAll('.trash-command').forEach(control=>control.remove());
      document.querySelector('.workspace-api-link')?.remove();
      const management=document.querySelector('dialog[aria-labelledby="company-dialog-title"]');
      if(management?.open)management.close();
    }
  });
  workspace.append(spaceButton,current);
  document.addEventListener('click',event=>{if(!workspace.contains(event.target))workspace.open=false;});
  workspace.onkeydown=event=>{if(event.key==='Escape'){workspace.open=false;spaceButton.focus();}};
  brand.firstChild.textContent='';
  brand.classList.add('library-wordmark');brand.href=libraryUrl(company);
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
  const settingsButton=document.createElement('button');
  settingsButton.type='button';
  settingsButton.setAttribute('aria-haspopup','dialog');
  settingsButton.append(icon('settings'),'การตั้งค่า');
  accountPanel.insertBefore(settingsButton,logout);
  const sidebarKey='flowdoc.library.sidebar.'+login;
  function getSidebar(){
    const stored=localStorage.getItem(sidebarKey);
    return ['open','closed'].includes(stored)?stored:'auto';
  }
  const settings=mountSettings({
    login,catalogView,getSidebar,
    saveSidebar(value){localStorage.setItem(sidebarKey,value);applyPreference();},
    restoreFocus(){(summary.getClientRects().length?summary:toggle).focus({preventScroll:true});},
    onWorkspaceRenamed(updated){
      upsertWorkspace(updated);
    }
  });
  settingsButton.onclick=()=>{account.open=false;settings.open();};
  header.replaceChildren(brandRow,workspaceRow,account);

  const sidebar=document.createElement('nav'),catalog=document.createElement('a');
  sidebar.id='library-sidebar';sidebar.setAttribute('aria-label','เมนูพื้นที่ทำงาน');
  const navLabel=document.createElement('small');navLabel.textContent='พื้นที่ทำงาน';
  const catalogName=document.createElement('span');catalogName.textContent='คลังโครงเอกสาร';
  catalog.className='workspace-link workspace-catalog-link';
  catalog.href=libraryUrl(company);catalog.append(icon('folder'),catalogName);catalog.setAttribute('aria-current','page');
  sidebar.append(navLabel,catalog);

  const main=document.querySelector('main'),layout=document.createElement('div');
  layout.className='personal-library-layout';main.before(layout);layout.append(sidebar,main,document.querySelector('#detail'));
  const backdrop=document.createElement('button');backdrop.type='button';backdrop.className='workspace-drawer-backdrop';
  backdrop.tabIndex=-1;backdrop.setAttribute('aria-label','ปิดเมนูพื้นที่ทำงาน');backdrop.hidden=true;
  layout.append(backdrop);
  backdrop.onclick=()=>{setOpen(false);toggle.focus();};
  const styles=document.createElement('style');
  styles.textContent=`
    .personal-library-layout:has(>#detail[open])>main{display:none}
    .personal-library-layout>#detail[open]{grid-column:2;min-width:0;box-sizing:border-box;align-self:start}
    .library-gallery{--rail:clamp(180px,15vw,208px)}
    .library-gallery>.topbar{display:grid;grid-template-columns:var(--rail) 1fr auto auto;height:62px;padding:0;gap:0}
    .topbar .library-menu-toggle,.topbar .library-settings{background:transparent;color:inherit;border:0;min-width:34px;padding:4px;font-size:20px;cursor:pointer}
    .library-preferences{background:var(--ui-panel);color:var(--ui-content-ink);border:1px solid var(--line);border-radius:12px;padding:22px;width:min(320px,80vw)}
    .library-preferences h2{margin:0 0 16px}.library-preferences select{display:block;width:100%;margin:6px 0 18px;padding:8px;font:inherit}.library-preferences form{text-align:right}
    .library-preferences::backdrop{background:var(--modal-shade)}
    .personal-library-layout.rail-closed{grid-template-columns:60px minmax(0,1fr)}
    .library-brand-row{padding:0 20px;display:flex;align-items:center;gap:8px}
    .topbar .badge{justify-self:start;margin-left:clamp(18px,3vw,42px);border:0;padding:0}
    .library-account{position:relative;margin-right:clamp(16px,3vw,42px);z-index:2}
    .library-account summary{cursor:pointer;display:grid;place-items:center;box-sizing:border-box;width:40px;height:40px;font:600 16px system-ui;background:color-mix(in srgb,currentColor 9%,transparent);border:1px solid color-mix(in srgb,currentColor 33%,transparent)}
    .library-account summary::-webkit-details-marker{display:none}
    .library-account>div{position:absolute;right:0;top:calc(100% + 8px);min-width:165px;padding:12px;color:var(--ui-content-ink);background:var(--ui-panel);border:1px solid var(--line);border-radius:10px;box-shadow:0 6px 24px color-mix(in srgb,var(--shadow-color,var(--ink)) 13%,transparent)}
    .library-account strong{display:block;padding:0 4px 9px}
    .library-account button{width:100%;white-space:nowrap;text-align:left}
    .library-preferences .preference-scope{color:var(--muted);margin:-8px 0 20px}
    .personal-library-layout{display:grid;grid-template-columns:var(--rail) minmax(0,1fr);min-height:calc(100dvh - 62px)}
    #library-sidebar{background:var(--ui-sidebar-bg);padding:20px 14px;border-right:1px solid var(--sidebar-line,var(--line))}
    #library-sidebar a{display:block;padding:10px 14px;border-radius:8px;background:var(--sidebar-selection,var(--selection));color:var(--ui-sidebar-ink);text-decoration:none;font-weight:bold}
    .personal-library-layout>main{min-width:0;width:100%;box-sizing:border-box;margin:0;padding:clamp(20px,3vw,42px)}
    .personal-library-layout .hero{display:flex;align-items:center;justify-content:space-between;flex-direction:row;gap:12px;margin:0 0 18px}
    .personal-library-layout h1{font-size:clamp(24px,2.5vw,38px);margin:0}
    .personal-library-layout .toolbar{display:flex;align-items:center;flex-direction:row;gap:8px;justify-content:flex-start}
    .catalog-views{display:inline-flex;margin-left:auto;gap:2px;padding:3px;background:var(--workspace);border-radius:9px}
    .catalog-views button{padding:5px 11px;background:transparent;border:1px solid transparent;border-radius:7px}
    .catalog-views button[aria-pressed=true]{color:var(--selection-text);border-color:var(--selection-border);background:var(--selection);font-weight:bold}
    .personal-library-layout .empty{display:grid;gap:6px;padding:clamp(32px,7vh,64px) 16px}
    .personal-library-layout .empty strong{color:var(--ui-content-ink);font-size:20px}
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
    .topbar button:is(.library-settings,.library-menu-toggle):hover,.library-account summary:hover{background:color-mix(in srgb,currentColor 13%,transparent)}
    .library-account summary{border-radius:50%}
    .library-brand-row{box-sizing:border-box;border-right:1px solid color-mix(in srgb,var(--ui-topbar-ink) 16%,transparent)}
    .topbar .badge{font-size:14px;font-weight:550}
    #library-sidebar{padding-top:30px}
    #library-sidebar small{display:block;padding:0 12px 12px;color:var(--sidebar-muted,var(--ui-sidebar-ink));font-weight:600}
    #library-sidebar a{display:flex;align-items:center;gap:10px;box-shadow:inset 3px 0 var(--sidebar-selection-edge,var(--focus))}
    .personal-library-layout main{max-width:1400px;justify-self:center;padding:clamp(24px,4vw,60px)}
    .personal-library-layout .hero{margin-bottom:24px;align-items:center}
    .personal-library-layout .hero h1{font-size:clamp(26px,3vw,40px);line-height:1.25}
    .catalog-panel{--catalog-card-inset:20px;--catalog-thumbnail-width:46px;--catalog-thumbnail-height:58px;background:var(--ui-panel);color:var(--ui-content-ink);border:1px solid var(--line);border-radius:16px;box-shadow:0 4px 18px color-mix(in srgb,var(--shadow-color,var(--ink)) 3%,transparent)}
    .catalog-panel .toolbar{margin:0;padding:16px 20px;align-items:center}
    .catalog-panel #search{width:min(310px,48%);min-width:0}
    .catalog-panel #status:empty{display:none}
    .catalog-panel #cards{display:block;margin:0}
    .catalog-panel .card{border:0;border-radius:0;background:none}
    .catalog-panel .card+.card{border-top:1px solid var(--line)}
    .catalog-panel .card:hover{box-shadow:none;background:var(--workspace)}
    .catalog-panel .card:last-child{border-radius:0 0 16px 16px}
    .catalog-panel .card-open{display:flex;align-items:center;gap:16px;padding:16px 68px 16px var(--catalog-card-inset)}
    .catalog-panel .card .thumbnail{padding:0;border-radius:8px;width:var(--catalog-thumbnail-width);height:var(--catalog-thumbnail-height);flex:none;place-items:center;background:var(--selection)}
    .catalog-panel .paper{width:30px;height:40px;border-radius:2px;color:var(--paper-muted)}
    .catalog-panel .paper span{display:none}
    .catalog-panel .paper svg{width:18px;height:18px}
    .catalog-panel .caption{flex:1;min-width:0;min-height:0;padding:0;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;column-gap:14px}
    .catalog-panel .card-title{grid-column:1;grid-row:1;font-size:18px;margin:0}
    .catalog-panel .card-kind,.catalog-panel .meta{grid-column:1;font-size:13px;color:var(--muted)}
    .catalog-panel .card-link{grid-column:2;grid-row:1 / span 2;border:0;padding:0;margin:0;white-space:nowrap}
    .catalog-panel .menu{top:50%;right:16px;transform:translateY(-50%);z-index:1}
    .catalog-panel .card:has(.menu[open]){z-index:2}
    .catalog-panel #cards[data-view=grid]{display:grid;padding:16px;gap:14px;grid-template-columns:repeat(auto-fill,minmax(min(215px,100%),1fr))}
    #cards[data-view=grid] .card{display:flex;flex-direction:column;border:1px solid var(--line);border-radius:10px}
    #cards[data-view=grid] .card-main{display:flex;flex:1 0 auto}
    #cards[data-view=grid] .card-open{display:flex;flex:1 0 auto;flex-direction:column;align-items:stretch;justify-content:flex-start;gap:0;padding:0;border-radius:10px}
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
    @media(max-width:720px){.personal-library-layout main{padding:24px 12px}.catalog-panel{--catalog-card-inset:12px}.catalog-panel .toolbar{padding:12px;gap:6px}.catalog-panel .card-open{padding:14px 50px 14px var(--catalog-card-inset);gap:10px}.catalog-panel .card-link{display:none}.catalog-panel .caption{display:block}.catalog-panel .card-title{font-size:16px}.personal-library-layout .hero{flex-wrap:wrap}.library-brand-row{padding-right:0}}
  `;
  document.head.append(design);
  design.append(document.createTextNode(`
    .library-gallery>.topbar{position:sticky;top:0;z-index:5}
    .personal-library-layout #library-sidebar{display:flex;flex-direction:column;position:sticky;top:62px;align-self:start;height:calc(100dvh - 62px);padding-bottom:8px;z-index:3}
    #library-sidebar .library-account{margin:auto 0 0;border-top:1px solid var(--sidebar-line,var(--line));padding-top:8px}
    #library-sidebar .library-account summary{height:44px;width:100%;border:0;border-radius:8px;display:flex;align-items:center;gap:8px;padding:5px;background:transparent;color:var(--ui-sidebar-ink);font:inherit}
    #library-sidebar .library-account summary:is(:hover,:focus-visible){background:var(--sidebar-selection,var(--selection))}
    .account-avatar{display:grid;place-items:center;width:32px;height:32px;border-radius:50%;background:var(--ui-primary-bg);color:var(--ui-primary-ink);font-weight:650;flex:none}
    .account-name{white-space:nowrap;overflow:hidden}
    .rail-closed .account-name{display:none}
    .personal-library-layout:not(.rail-closed) .library-account strong{display:none}
    .personal-library-layout:not(.rail-closed) .library-account summary::after{content:'';width:6px;height:6px;margin-left:auto;margin-right:7px;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:rotate(225deg)}
    #library-sidebar .library-account>div{inset:auto auto calc(100% + 4px) 0;width:198px;box-sizing:border-box}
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
    .rail-closed #library-sidebar a:is(:hover,:focus-visible)::after{content:attr(aria-label);position:absolute;left:calc(100% + 7px);z-index:4;white-space:nowrap;background:var(--ui-sidebar-bg);color:var(--ui-sidebar-ink);padding:4px 9px;border-radius:5px;font-size:13px;pointer-events:none}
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
    .workspace-picker{position:relative;color:var(--ui-topbar-ink)}
    .workspace-picker summary{cursor:pointer;display:flex;align-items:center;gap:7px;padding:8px;border-radius:6px}
    .workspace-picker summary::after{content:'';width:6px;height:6px;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:rotate(45deg)}
    .current-workspace{position:absolute;left:0;top:100%;width:max-content;min-width:155px;display:grid;gap:6px;padding:12px;border:1px solid var(--line);border-radius:8px;background:var(--ui-panel);color:var(--ui-content-ink)}
    .workspace-picker:not([open]) .current-workspace{display:none}
    .workspace-picker .current-workspace{min-width:225px;padding:7px;gap:2px;box-shadow:0 10px 36px color-mix(in srgb,var(--shadow-color,var(--ink)) 27%,transparent)}
    .current-workspace>small{padding:6px 10px}.current-workspace a,.current-workspace a:visited{display:flex;align-items:center;gap:9px;padding:8px 10px;color:var(--ui-content-ink);text-decoration:none;border-radius:6px}
    .workspace-picker .workspace-create{display:flex;align-items:center;gap:9px;margin-top:4px;padding:10px;border:0;border-top:1px solid var(--line);border-radius:0;background:var(--ui-panel);color:var(--action);text-align:left;font:inherit}
    .workspace-picker .workspace-create:hover,.workspace-picker .workspace-create:focus-visible{background:var(--selection)}
    .workspace-picker .current-workspace{max-height:70dvh;overflow-y:auto}
    .current-workspace a:hover,.current-workspace a[aria-current=page]{background:var(--selection);color:var(--selection-text)}
    .space-option{display:flex;align-items:center}.space-option a{flex:1}.space-option button{font-size:13px;padding:4px 8px}
    dialog.company-panel{width:min(860px,calc(100% - 48px));max-width:none;height:min(600px,84dvh);max-height:none;box-sizing:border-box;padding:0;border:1px solid var(--line);border-radius:16px;box-shadow:0 20px 72px color-mix(in srgb,var(--shadow-color,var(--ink)) 20%,transparent)}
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
    .company-panel button{padding:8px 14px}.company-panel button.primary{background:var(--ui-primary-bg);color:var(--ui-primary-ink)}
    .company-panel [role=status]{margin:0;padding:12px 26px;border-top:1px solid var(--line)}.company-panel [role=status]:empty{display:none}
    @media(max-width:650px){dialog.company-panel{width:calc(100% - 16px);height:min(680px,calc(100dvh - 24px));border-radius:12px}.company-panel>header,.company-panel [role=status]{padding:12px 16px}.company-content{padding:16px;scrollbar-gutter:auto}.company-panel .member-row{flex-wrap:wrap}}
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
    .member-access select{font:inherit;border:1px solid var(--line);border-radius:7px;padding:8px;min-width:0;max-width:100%}
    :is(.workspace-view,.company-panel,.workspace-utility,.workspace-key-dialog) :is(select,textarea){color:var(--ui-content-ink);background:var(--ui-panel);border-color:var(--line)}
    .access-body>label{max-width:32em}
    .access-results{border-block:1px solid var(--line)}
    .access-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr) auto;align-items:baseline;gap:4px 16px;padding:8px 2px}
    .access-row+.access-row{border-top:1px solid var(--line)}
    .access-state{grid-column:3;grid-row:1;color:var(--muted)}
    .access-row[data-allowed=true] .access-state{color:var(--action)}
    .access-row[data-blocked=true] .access-state{background:var(--warning-bg);color:var(--warning);padding:2px 7px;border-radius:5px}
    .access-condition{grid-column:1/-1;color:var(--warning);font-size:13px;margin:0 0 2px}
    .access-overview{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:14px 16px;margin:10px 0;border:1px solid var(--line);border-radius:11px;background:var(--surface-subtle)}
    .access-overview h3{margin:0;overflow-wrap:anywhere}
    .workspace-invitation-row{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;padding:12px 14px;margin-bottom:8px;background:var(--surface-subtle);border:1px solid var(--line);border-radius:10px}
    .workspace-invitation-row[data-accepted=true]{border-color:var(--selection-border)}
    .workspace-invitation-row strong{color:var(--ui-content-ink);overflow-wrap:anywhere}
    .workspace-invitation-row p{margin:2px 0 0;color:var(--muted)}
    .access-document{margin:3px 0 1px;color:var(--ui-content-ink);overflow-wrap:anywhere}
    .access-revision{color:var(--muted)}
    .access-removal-picker{max-width:25rem;margin-bottom:12px}
    .access-action-group{margin-top:12px;padding:10px 14px;border:1px solid var(--line);border-radius:11px}
    .access-action-group h4{margin:0 0 4px;padding-bottom:5px;border-bottom:1px solid var(--line);font-size:14px}
    .workspace-offboarding{max-width:44rem}
    .workspace-offboarding section{display:grid;gap:8px}
    .workspace-offboard-impact{display:grid;gap:8px;margin:12px 0}
    .workspace-offboard-impact aside{padding:13px 15px;border:1px solid var(--line);border-radius:10px;background:var(--surface-subtle)}
    .workspace-offboard-impact :is(h3,p,ul){margin:0}
    .workspace-offboard-impact ul{padding-inline-start:1.25em;color:var(--muted);overflow-wrap:anywhere}
    .workspace-offboard-impact .offboard-warning{background:var(--warning-bg);color:var(--warning);border-color:var(--warning-edge)}
    .workspace-offboard-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
    .workspace-offboard-actions .offboard-confirm:enabled{color:var(--error);border-color:var(--error-edge);background:var(--error-bg);font-weight:700}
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
    .tag-delete-confirm{box-sizing:border-box;width:min(420px,calc(100% - 24px));max-height:90dvh;overflow:auto}.tag-delete-confirm footer{display:flex;justify-content:flex-end;gap:8px}
    .tag-delete-confirm footer button:last-child,.workspace-utility .workspace-danger,.workspace-key-dialog .workspace-danger{background:var(--error-bg);color:var(--error);border-color:var(--error)}
    .tag-row-controls{display:flex;gap:6px}.tag-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.company-panel .tag-fields select{width:100%;min-width:0;margin:0}
    .tag-builder>label{max-width:32rem}
    .permission-tree{min-width:0}
    .permission-tree summary{cursor:pointer;font-weight:650;padding:8px 0}
    .permission-tree details>div{margin-inline-start:8px;padding-inline-start:13px;border-inline-start:1px solid var(--line)}
    .permission-tree small{margin:4px 0 10px}.company-panel .permission-tree>[role=status]{border:0;padding:0}
    .tag-api-regrant{min-width:0;margin:8px 0 12px;border:1px solid var(--line);border-radius:8px;padding:8px}
    .tag-api-regrant legend{padding:0 5px;font-weight:650}
    .tag-api-regrant p{margin:0 0 4px;font-size:13px}
    .tag-api-regrant[hidden]{display:none}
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
    #library-sidebar .library-settings{margin-top:auto;display:flex;align-items:center;gap:10px;height:44px;padding:0 12px;color:var(--ui-sidebar-ink);background:transparent;border:0}
    #library-sidebar .library-settings:hover{background:var(--sidebar-selection,var(--selection))}
    #library-sidebar .library-account{margin-top:4px}
    @media(max-width:600px){
      .library-gallery>.topbar{height:106px;grid-template-rows:56px 50px}
      .personal-library-layout #library-sidebar{top:106px;height:calc(100dvh - 106px)}
      .workspace-picker .current-workspace{position:fixed;left:8px;right:auto;top:55px;max-width:calc(100vw - 16px);box-sizing:border-box}
      .workspace-picker{z-index:1}
    }`));
  design.append(document.createTextNode(`

    .flowdoc-settings{box-sizing:border-box;width:min(960px,calc(100% - 40px));max-width:none;height:min(590px,calc(100% - 32px));max-height:none;border:1px solid var(--line);border-radius:16px;padding:0;overflow:hidden;color:var(--ui-content-ink);background:var(--ui-panel);box-shadow:0 22px 84px color-mix(in srgb,var(--shadow-color,var(--ink)) 29%,transparent)}
    .flowdoc-settings[open]{display:grid;grid-template-rows:auto minmax(0,1fr)}
    .flowdoc-settings::backdrop{background:var(--modal-shade)}
    .flowdoc-settings>header{padding:14px 22px;display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:1px solid var(--line)}
    .flowdoc-settings>header h2{margin:0;font-size:22px}
    .flowdoc-settings>header button{min-width:42px;min-height:42px;padding:4px;font-size:21px}
    .flowdoc-settings .settings-layout{display:grid;grid-template-columns:225px minmax(0,1fr);min-height:0}
    .flowdoc-settings nav{min-width:0;overflow:auto;padding:16px 14px;background:var(--workspace);border-inline-end:1px solid var(--line)}
    .flowdoc-settings nav h3{margin:15px 8px 4px;font-size:13px;color:var(--muted);overflow-wrap:anywhere}
    .flowdoc-settings nav input{width:100%;min-height:40px;box-sizing:border-box}
    .flowdoc-settings nav button{min-height:40px;width:100%;border:0;text-align:start;padding:8px;background:transparent}
    .flowdoc-settings nav button:hover,.flowdoc-settings nav button[aria-current=true]{background:var(--selection);color:var(--selection-text)}
    .flowdoc-settings nav button[aria-current=true]{font-weight:700}
    .flowdoc-settings nav p,.flowdoc-settings .settings-description{color:var(--muted)}
    .flowdoc-settings .settings-content{overflow:auto;padding:25px clamp(16px,3.4vw,42px);min-width:0}
    .flowdoc-settings .settings-content h3{margin:0;font-size:26px;line-height:1.35}
    .flowdoc-settings .settings-content h3:focus{outline:none}
    .flowdoc-settings .settings-scope{margin:0 0 6px;font-size:13px;font-weight:650;color:var(--action);overflow-wrap:anywhere}
    .flowdoc-settings .settings-description{margin:7px 0 24px}
    .flowdoc-settings .settings-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,255px);gap:14px;align-items:center;padding:14px 0;border-top:1px solid var(--line);font-weight:600}
    .flowdoc-settings .settings-row small{display:block;font-size:13px;font-weight:400;color:var(--muted)}
    .flowdoc-settings :is(select,input[type=text]){box-sizing:border-box;min-width:0;min-height:40px;width:100%;font:inherit;font-weight:400;color:var(--ui-content-ink);background:var(--ui-panel);border:1px solid var(--line);border-radius:8px;padding:5px 8px}
    .flowdoc-settings footer{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-top:14px;border-top:1px solid var(--line)}
    .flowdoc-settings footer p{margin:0;color:var(--muted)}
    .flowdoc-settings [hidden]{display:none!important}
    .flowdoc-settings :focus-visible{outline:2px solid var(--focus);outline-offset:2px}
    .flowdoc-settings .settings-content h3:focus-visible{outline:none}
    .theme-groups{display:flex;flex-wrap:wrap;gap:6px;padding:8px 0 12px}
    .theme-groups button[aria-pressed=true]{background:var(--selection);color:var(--selection-text);border-color:var(--selection-border)}
    .theme-workbench{display:grid;grid-template-columns:minmax(160px,1fr) minmax(175px,1fr);gap:16px;align-items:start;padding-bottom:12px}
    .theme-workbench h4{font-size:14px;margin:0 0 6px}
    .theme-color-row{display:grid;grid-template-columns:minmax(0,1fr) 34px 84px;gap:5px;align-items:center;margin:0 0 8px}
    .theme-color-row input[type=color]{width:34px;height:36px;padding:2px;border:1px solid var(--line);border-radius:6px;background:var(--ui-panel);cursor:pointer}
    .theme-color-row input[type=text]{min-height:36px;font:13px monospace}
    .theme-color-row input[aria-invalid=true]{border-color:var(--error)}
    .theme-sample{overflow:hidden;display:grid;grid-template-columns:72px 1fr;grid-template-rows:auto 1fr;min-height:130px;border:1px solid var(--line);border-radius:9px;font-size:12px}
    .theme-sample-topbar{grid-column:1/-1;padding:8px 10px;font-weight:700;background:var(--ui-topbar-bg);color:var(--ui-topbar-ink)}
    .theme-sample-sidebar{padding:10px 6px;background:var(--ui-sidebar-bg);color:var(--ui-sidebar-ink);border-inline-end:1px solid var(--sidebar-line,var(--line))}
    .theme-sample-content{padding:10px;background:var(--ui-canvas);color:var(--ui-content-ink)}
    .theme-sample-primary{display:inline-block;background:var(--ui-primary-bg);color:var(--ui-primary-ink);border-radius:4px;padding:3px 6px;margin-top:4px}
    .theme-sample-panel{background:var(--ui-panel);border:1px solid var(--line);border-radius:5px;padding:6px;margin-top:8px}
    .theme-probe{position:absolute;visibility:hidden}
    [data-theme-feedback]{margin:0 0 12px;color:var(--warning)}
    @media(max-width:720px){.theme-workbench{grid-template-columns:1fr}}
    @media(max-width:620px){
      .flowdoc-settings{width:calc(100% - 16px);height:calc(100% - 16px);border-radius:13px}
      .flowdoc-settings>header{padding:12px 15px}
      .flowdoc-settings .settings-layout{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr)}
      .flowdoc-settings nav{max-height:32vh;border-inline-end:0;border-bottom:1px solid var(--line);padding:9px 12px}
      .flowdoc-settings nav h3{margin:7px 3px 0}
      .flowdoc-settings nav button{width:auto;min-height:36px}
      .flowdoc-settings .settings-content{display:grid;grid-template-rows:minmax(0,1fr) auto;overflow:hidden;padding:0}
      .flowdoc-settings .settings-content>section{min-height:0;overflow:auto;padding:15px}
      .flowdoc-settings .settings-content>footer{padding:10px 15px}
      .flowdoc-settings .settings-row{grid-template-columns:1fr;gap:6px}
    }
    .library-gallery{--rail:232px}
    .library-gallery>.topbar,.library-gallery>.topbar.rail-closed{height:62px;grid-template-columns:var(--rail) minmax(0,1fr) auto;grid-template-rows:62px;background:var(--ui-topbar-bg);color:var(--ui-topbar-ink);border-bottom:1px solid color-mix(in srgb,var(--ui-topbar-ink) 16%,transparent)}
    .library-gallery>.topbar.rail-closed{grid-template-columns:auto minmax(0,1fr) auto}
    .topbar .library-wordmark,.topbar .workspace-picker,.topbar .notification-toggle{color:var(--ui-topbar-ink)}
    .topbar .workspace-picker summary{max-width:min(50vw,450px)}
    .workspace-picker summary span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .workspace-picker .workspace-all-spaces{border-top:1px solid var(--line);border-radius:0}
    .topbar :is(.workspace-picker>summary,.library-menu-toggle,.notification-toggle,.library-account>summary):is(:hover,:focus-visible){background:color-mix(in srgb,var(--ui-topbar-ink) 13%,transparent)}
    .topbar :is(.library-wordmark,.workspace-picker>summary,.library-menu-toggle,.notification-toggle,.library-account>summary):focus-visible{outline-color:var(--ui-topbar-ink)}
    .topbar .notification-toggle{grid-column:3;margin-right:18px;background:transparent;border-color:color-mix(in srgb,var(--ui-topbar-ink) 35%,transparent)}
    .library-wordmark::before{color:currentColor}
    .personal-library-layout #library-sidebar{top:62px;height:calc(100dvh - 62px);padding:20px 12px 8px;background:var(--ui-sidebar-bg);color:var(--ui-sidebar-ink);gap:4px}
    #library-sidebar a:not(.workspace-link){display:none}
    #library-sidebar .workspace-link{box-shadow:none;display:flex;align-items:center;gap:10px;background:transparent;color:var(--ui-sidebar-ink);font-size:14px;font-weight:600;padding:10px;min-height:42px;box-sizing:border-box;white-space:nowrap}
    #library-sidebar .workspace-link::before{display:none}
    #library-sidebar .workspace-link:hover{background:var(--sidebar-selection,var(--selection))}
    #library-sidebar .workspace-link[aria-current=page]{background:var(--sidebar-selection,var(--selection));color:var(--ui-sidebar-ink);box-shadow:inset 3px 0 var(--sidebar-selection-edge,var(--focus))}
    #library-sidebar :is(.workspace-link,.library-settings,.library-account>summary):focus-visible{outline-color:var(--sidebar-selection-edge,var(--ui-sidebar-ink))}
    #library-sidebar .workspace-link span{min-width:0;overflow:hidden;text-overflow:ellipsis}
    #library-sidebar>small{padding:4px 10px 6px;font-size:12px}
    #library-sidebar .workspace-admin-entry{margin-top:auto}
    #library-sidebar .library-account{margin:0;padding-top:6px}
    #library-sidebar .workspace-admin-entry:empty+.library-account{margin-top:auto}
    #library-sidebar .library-settings{margin:4px 0 0}
    .rail-closed #library-sidebar .workspace-link span{display:none}
    .rail-closed #library-sidebar .workspace-link{justify-content:center;padding:10px 0}
    .personal-library-layout>main.workspace-admin{grid-column:2;max-width:1260px}
    .personal-library-layout:has(>main.workspace-admin)>#detail[open]{display:none}
    .workspace-admin .workspace-crumb{font-size:13px;color:var(--muted);margin:0 0 8px;overflow-wrap:anywhere}
    .workspace-admin .workspace-crumb a{color:var(--action)}
    .workspace-admin h1{line-height:1.35;margin:0 0 20px;overflow-wrap:anywhere}
    .workspace-admin h1:focus{outline:none}
    .workspace-tabs,.workspace-subnav{display:flex;flex-wrap:wrap;align-items:center;gap:4px}
    .workspace-tabs{border-bottom:1px solid var(--line);margin-bottom:20px}
    .workspace-tabs .workspace-link,.workspace-subnav .workspace-link{display:inline-flex;align-items:center;min-height:40px;padding:4px 12px;color:var(--muted);text-decoration:none;font-size:14px;box-sizing:border-box}
    .workspace-tabs .workspace-link[aria-current]{box-shadow:inset 0 -2px var(--action);font-weight:700;color:var(--action)}
    .workspace-subnav{margin-bottom:12px}
    .workspace-subnav .workspace-link{min-height:36px;border-radius:7px}
    .workspace-subnav .workspace-link[aria-current]{background:var(--selection);font-weight:650;color:var(--selection-text)}
    .workspace-tabs .workspace-link:hover,.workspace-subnav .workspace-link:hover{background:var(--selection)}
    .workspace-view{box-sizing:border-box;background:var(--ui-panel);color:var(--ui-content-ink);border:1px solid var(--line);border-radius:14px;padding:clamp(16px,3vw,30px)}
    .workspace-view>.workspace-view-content>h3{margin:20px 0 4px}
    .workspace-view .member-row:last-child{border-bottom:0}
    .workspace-view .member-row h3{color:var(--ui-content-ink);margin:0 0 3px;font-size:16px}
    .workspace-view>[role=status]{border:0;padding:0 0 12px}
    .workspace-view .member-row strong{font-size:15px}
    .workspace-view .member-row small,.workspace-view .access-row{font-size:14px}
    .workspace-people-toolbar,.workspace-people-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
    .workspace-people-toolbar{justify-content:flex-end;padding-bottom:14px}
    .workspace-people-toolbar>p{flex:1;min-width:min(230px,100%);margin:0}
    .workspace-people-toolbar:has(.workspace-people-tabs){justify-content:space-between}
    .workspace-people-tabs{display:flex;align-items:center;flex-wrap:wrap;gap:4px}
    .workspace-people-tabs .workspace-link{display:inline-flex;align-items:center;min-height:40px;padding:5px 9px;border-radius:8px;color:var(--muted);text-decoration:none}
    .workspace-people-tabs .workspace-link:is([aria-current],:hover){background:var(--selection);color:var(--selection-text)}
    .workspace-people-muted{color:var(--muted);font-size:14px;overflow-wrap:anywhere}
    .workspace-people-roster{display:grid;gap:14px}
    .workspace-people-group,.workspace-people-grants{min-width:0;border:1px solid var(--line);border-radius:12px}
    .workspace-people-group-title{display:flex;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid var(--line);background:var(--surface-subtle);border-radius:11px 11px 0 0}
    .workspace-people-group-title h2{margin:0;font-size:14px;font-weight:700;color:var(--ui-content-ink)}
    .workspace-people-count,.workspace-people-tags span{padding:1px 8px;border:1px solid var(--line);border-radius:999px;color:var(--muted);background:var(--ui-panel);font-size:12px}
    .workspace-people-group[data-member-group=needs-access] .workspace-people-group-title{background:var(--selection);border-color:var(--selection-border)}
    .workspace-view .workspace-people-row,.workspace-view .workspace-people-grant{padding:12px 14px}
    .workspace-people-person{display:flex;align-items:center;gap:10px;flex:1}
    .workspace-people-person-info{min-width:0}
    .workspace-people-avatar{width:34px;height:34px;display:grid;place-items:center;flex:none;border-radius:50%;background:var(--selection);color:var(--selection-text);font-weight:700}
    .workspace-people-tags{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px}
    .workspace-people-invite{display:grid;gap:10px;max-width:480px}
    .workspace-people-invite label,.access-preset-role{display:grid;gap:5px;font-weight:650}
    .workspace-people-invite .workspace-people-actions{justify-content:flex-end}
    .workspace-people-invite p,.access-preset p{margin:0}
    .workspace-people-grants:empty{display:none}
    .workspace-people-grants>.workspace-people-muted{margin:0;padding:12px 14px}
    .workspace-people-grant{align-items:flex-start!important}
    .workspace-people-grant>div{flex:1}
    .workspace-people-grant-review,.workspace-people-scope-review{display:grid;gap:8px;margin:8px 0;padding:10px 12px;border:1px solid var(--selection-border);border-radius:8px;background:var(--surface-subtle)}
    .workspace-people-grant-review p,.workspace-people-scope-review h3,.workspace-people-scope-review p{margin:0}
    .workspace-people-scopes{display:grid;grid-template-columns:minmax(110px,max-content) minmax(0,1fr);gap:4px 12px;margin:0}
    .workspace-people-scopes dt{font-weight:650}
    .workspace-people-scopes dd{margin:0;color:var(--muted);overflow-wrap:anywhere}
    .access-preset{min-width:0;display:grid;gap:10px;margin:0;padding:12px;border:1px solid var(--line);border-radius:10px;background:var(--surface-subtle)}
    .access-preset legend{padding:0 5px;font-weight:700}
    .access-preset button{justify-self:start}
    .access-preset-role select{width:100%;min-height:38px;padding:6px 9px;border:1px solid var(--control-line);border-radius:7px}
    @media(min-width:1000px){
      .access-preset{grid-template-columns:minmax(180px,.75fr) minmax(0,1.25fr);align-items:start;column-gap:16px}
      .access-preset-documents{grid-column:2;grid-row:1/span 3}
      .access-preset>:is(p,button){grid-column:1}
    }
    .access-preset-docs{max-height:145px;overflow:auto;display:grid;gap:4px;margin-top:4px;padding:5px;background:var(--ui-panel);border:1px solid var(--line);border-radius:8px}
    .access-preset-docs label{display:flex;align-items:flex-start;gap:8px;padding:4px;overflow-wrap:anywhere}
    .access-preset-docs input[type=checkbox]{width:16px;height:16px;flex:0 0 16px;margin:3px 0 0;accent-color:var(--ui-primary-bg)}
    .access-preset-custom{padding:8px 12px;border:1px solid var(--line);border-radius:8px}
    .access-preset-custom summary{cursor:pointer;font-weight:650}
    .access-preset-custom .capability-explorer{margin-top:8px}
    @media(max-width:560px){
      .workspace-people-toolbar{justify-content:flex-start}
      .workspace-people-toolbar>p,.workspace-people-person{flex-basis:100%}
      .workspace-people-row>.workspace-people-actions:empty{display:none}
      .workspace-people-scopes{grid-template-columns:minmax(0,1fr)}
      .workspace-people-scopes dd:not(:last-child){margin-bottom:4px}
    }
    .workspace-view .workspace-tag-columns,.workspace-view .workspace-tag-row{display:grid;grid-template-columns:minmax(115px,1fr) minmax(0,2.8fr) 124px;gap:12px;align-items:center}
    .workspace-tag-columns{margin-top:22px;padding:8px 2px;border-bottom:1px solid var(--line);font-size:12px;color:var(--muted);font-weight:650}
    .workspace-tag-row small{line-height:1.65}
    .workspace-tag-row .tag-row-controls{justify-content:flex-end}
    .workspace-drawer-backdrop{display:none}
    .workspace-view form{margin-top:0}
    .workspace-view .tag-builder .permission-tree{overflow:visible}
    .workspace-view .tag-builder .capability-explorer img{height:auto;max-height:340px}
    .workspace-row-actions{display:flex;gap:8px;align-items:center}
    .workspace-row-menu{position:relative}
    .workspace-row-menu summary{cursor:pointer;list-style:none;border:1px solid var(--line);border-radius:8px;padding:4px 12px;font-size:20px}
    .workspace-row-menu summary::-webkit-details-marker{display:none}
    .workspace-row-menu button{position:absolute;z-index:2;right:0;min-width:max-content;top:calc(100% + 4px);color:var(--error);background:var(--ui-panel);box-shadow:0 8px 20px color-mix(in srgb,var(--shadow-color,var(--ink)) 15%,transparent)}
    .workspace-utility{box-sizing:border-box;width:min(420px,calc(100% - 24px));max-height:88dvh;overflow:auto}
    .workspace-utility>header,.workspace-utility form,.workspace-utility footer{display:flex;align-items:center;gap:10px}
    .workspace-utility>header{justify-content:space-between}
    .workspace-utility>header h2{margin:0}
    .workspace-utility .company-content{padding:16px 0 0;overflow:visible}
    .workspace-utility form{align-items:start;flex-direction:column;text-align:left}
    .workspace-utility input{display:block;margin-top:6px;max-width:100%;box-sizing:border-box}
    .workspace-utility footer{justify-content:flex-end}
    .workspace-utility [role=status]:empty{display:none}
    .personal-library-layout .hero{justify-content:flex-start;flex-wrap:wrap}
    .personal-library-layout .hero h1{margin-right:auto}
    .catalog-trash{display:inline-flex;align-items:center;gap:5px;padding:8px;color:var(--action);font-weight:600;text-decoration:none}
    .catalog-trash:hover{text-decoration:underline}
    .catalog-actions{position:relative;flex:none}
    .catalog-actions summary{padding:7px 10px;border:1px solid var(--line);border-radius:8px;background:var(--ui-panel);color:var(--ui-content-ink);cursor:pointer;font:inherit}
    .catalog-actions .catalog-trash{position:absolute;inset-block-start:calc(100% + 4px);inset-inline-end:0;min-width:max-content;padding:8px 11px;border:1px solid var(--line);border-radius:8px;background:var(--ui-panel);box-shadow:0 5px 12px color-mix(in srgb,var(--ink) 14%,transparent);z-index:3}
    .catalog-panel .trash-command{color:var(--error)}
    @media(max-width:720px){
      .library-gallery .topbar .library-wordmark{font-size:18px;gap:5px}
      .library-gallery>.topbar{grid-template-columns:auto minmax(0,1fr) auto}
      .library-gallery .library-brand-row{padding:0 8px}
      .library-gallery .workspace-row{padding-left:4px}
      .topbar .notification-toggle{margin-right:8px}
      .personal-library-layout,.personal-library-layout.rail-closed{grid-template-columns:0 minmax(0,1fr)}
      .personal-library-layout #library-sidebar{position:fixed;left:0;width:min(260px,80vw);height:calc(100dvh - 62px);box-shadow:8px 0 30px color-mix(in srgb,var(--shadow-color,var(--ink)) 20%,transparent)}
      .personal-library-layout.rail-closed #library-sidebar{display:none}
      .personal-library-layout>main.workspace-admin{padding:20px 14px}
      .workspace-view .member-row{flex-wrap:wrap}
      .workspace-view .workspace-tag-columns{display:none}
      .workspace-view .workspace-tag-row{grid-template-columns:1fr;gap:6px}
      .workspace-tag-row .tag-row-controls{justify-content:flex-start;margin-top:4px}
      .workspace-drawer-backdrop:not([hidden]){display:block;position:fixed;inset:62px 0 0;z-index:2;background:color-mix(in srgb,var(--shadow-color,var(--ink)) 20%,transparent);border:0;border-radius:0;cursor:default}
      .library-gallery .topbar.rail-closed .library-wordmark span{visibility:visible;opacity:1}
      .library-gallery .topbar .library-brand-row .library-wordmark{white-space:nowrap;min-width:auto}
      .workspace-tabs .workspace-link,.workspace-subnav .workspace-link{padding-inline:8px}
      .workspace-view .tag-builder .capability-explorer figure{position:static}
    }

    .library-gallery>.topbar,.library-gallery>.topbar.rail-closed{grid-template-columns:var(--rail) minmax(0,1fr) auto auto}
    .library-gallery>.topbar.rail-closed{grid-template-columns:auto minmax(0,1fr) auto auto}
    .topbar .library-account{grid-column:4;grid-row:1;margin:0 18px 0 0}
    .topbar .library-account summary{display:flex;align-items:center;gap:8px;width:auto;min-height:40px;padding:4px 8px;border:0;border-radius:8px;background:transparent;color:var(--ui-topbar-ink);font:inherit}
    .topbar .library-account>div{z-index:11}
    .topbar .library-account button{display:flex;align-items:center;gap:7px}
    .topbar .notification-toggle{margin-right:5px}
    .topbar .notification-toggle{display:flex;align-items:center;gap:6px;min-height:40px;padding:5px 8px;white-space:nowrap}
    .topbar .notification-count{min-width:1.5em;padding:1px 3px;border-radius:999px;background:var(--selection);color:var(--selection-text);font-size:12px}
    .topbar .notification-count[hidden]{display:none}
    #library-sidebar .workspace-admin-entry{margin-top:17px}
    #library-sidebar .workspace-admin-entry a:not([aria-current]):not(:hover){color:var(--ui-sidebar-ink)}
    #library-sidebar .workspace-admin-entry small{padding:2px 10px 6px}
    .rail-closed #library-sidebar .workspace-admin-entry small{display:none}
    .workspace-catalog-context{color:var(--action);font-size:13px;font-weight:700;margin:0 0 6px;overflow-wrap:anywhere}
    .workspace-catalog-empty #create-draft{display:none}
    .workspace-empty-actions{display:flex;justify-content:center;flex-wrap:wrap;gap:8px;margin:8px 0 0}
    .workspace-empty-actions button{max-width:100%}
    .workspace-related-link{display:inline-flex!important;align-items:center;gap:6px;border:1px solid var(--line);border-radius:8px;padding:7px 11px;color:var(--action);text-decoration:none;background:var(--ui-panel);font-weight:650}
    .workspace-related-link:hover{background:var(--selection)}
    .workspace-row-actions{flex-wrap:wrap}
    .workspace-view-content>.workspace-related-link{margin-bottom:14px}
    .access-review-settings{margin-top:12px}
    .access-owner{display:block;margin-block-start:4px;color:var(--action)}
    .account-library-search{display:grid;gap:5px;max-width:340px;margin-bottom:16px}
    .account-library-search input{max-width:100%;min-width:0}
    .account-library-group+.account-library-group{margin-top:22px;padding-top:14px;border-top:1px solid var(--line)}
    .account-library-group[hidden],.account-library-group>.member-row[hidden]{display:none}
    .account-library-group h2{color:var(--ui-content-ink);font-size:17px;margin:0 0 4px}
    .account-library-group .member-row a{flex:0 0 auto;padding:7px 11px}
    .integration-intro{padding-bottom:14px;margin-bottom:4px;border-bottom:1px solid var(--line)}
    .integration-intro h3{margin-top:0}
    .workspace-keys{padding-bottom:18px;margin-bottom:20px;border-bottom:1px solid var(--line)}
    .key-list-header{display:flex;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;gap:10px}
    .key-list-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    .key-list-header h3,.key-list-header h4,.key-list-header p{margin:0}
    .key-list-header h3{font-size:18px}
    .key-list-header p{margin-top:3px}
    .key-list{display:grid;gap:12px;margin-top:12px}
    .key-empty{padding:16px;border:1px solid var(--line);border-radius:12px;background:var(--surface-subtle)}
    .key-empty p{margin:4px 0 0}
    .key-group{border:1px solid var(--line);border-radius:12px;min-width:0}
    .key-group-title{display:flex;align-items:center;gap:8px;padding:9px 14px;border-bottom:1px solid var(--line);border-radius:11px 11px 0 0;background:var(--surface-subtle)}
    .key-group-title h4{margin:0;font-size:14px}
    details.key-group>summary{cursor:pointer;border-bottom:0}
    details.key-group>summary::before{content:'›';font-size:18px}
    details.key-group[open]>summary{border-bottom:1px solid var(--line)}
    details.key-group[open]>summary::before{transform:rotate(90deg)}
    .key-scope-documents small{display:block}
    .key-group-count{padding:1px 7px;border:1px solid var(--line);border-radius:999px;background:var(--ui-panel);color:var(--muted);font-size:12px}
    .key-card{padding:12px 14px;min-width:0;background:var(--ui-panel)}
    .key-card:not(:last-child){border-bottom:1px solid var(--line)}
    .key-card:last-child{border-radius:0 0 11px 11px}
    .key-card-row,.key-card-title,.key-card-meta{display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px}
    .key-card-row{justify-content:space-between;gap:8px 14px}
    .key-card-identity{flex:1;min-width:min(220px,100%)}
    .key-card-title h5{margin:0;color:var(--ui-content-ink);font-size:16px;overflow-wrap:anywhere}
    .key-card-meta{margin:4px 0 0;color:var(--muted);font-size:13px}
    .key-card-meta code{white-space:nowrap}
    .key-pill{padding:2px 8px;border:1px solid var(--selection-border);border-radius:999px;background:var(--selection);color:var(--selection-text);font-size:12px;font-weight:650}
    .key-pill.key-off{border-color:var(--line);background:var(--surface-subtle);color:var(--muted)}
    .key-pill.key-attention{border-color:var(--warning-edge);background:var(--warning-bg);color:var(--warning)}
    .key-card-documents,.key-scope-permissions{display:flex;flex-wrap:wrap;gap:4px;list-style:none;padding:0;margin:6px 0 0}
    .key-card-documents li,.key-scope-permissions li{max-width:100%;padding:2px 8px;border:1px solid var(--line);border-radius:8px;background:var(--surface-subtle);font-size:13px;overflow-wrap:anywhere}
    .key-card-documents li.key-more-documents{color:var(--muted)}
    .key-card-manage{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:start;margin-top:8px}
    .key-card-details summary{width:fit-content;max-width:100%;padding:7px 6px;color:var(--action);cursor:pointer;font-size:13px;font-weight:650}
    .key-details-body,.key-review-scope{padding:12px;border:1px solid var(--line);border-radius:8px;background:var(--surface-subtle)}
    .key-details-body{margin:3px 0 0}
    .key-scope-heading{display:grid;gap:3px;overflow-wrap:anywhere}
    .key-scope-heading small{color:var(--muted)}
    .key-scope{margin:12px 0;display:grid;grid-template-columns:minmax(110px,max-content) minmax(0,1fr);gap:7px 17px}
    .key-scope dt{color:var(--muted)}
    .key-scope dd{margin:0;overflow-wrap:anywhere}
    .key-exact-scope{margin:0}
    .key-review-scope .key-exact-scope{margin-top:10px}
    .key-scope-documents{padding-inline-start:20px;margin:0}
    .key-scope-permissions{margin:0}
    .key-details-body .key-value{margin-top:12px}
    .key-scope-hint,.key-configure-count{margin:8px 0 0;color:var(--muted);font-size:13px}
    .key-configure-count{font-weight:650}
    .key-value{display:grid;gap:6px;font-weight:650}
    .key-copy-row,.key-card-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    .key-value input{box-sizing:border-box;width:100%;min-width:0;min-height:40px;padding:7px 10px;border:1px solid var(--line);border-radius:8px;color:var(--ui-content-ink);background:var(--ui-panel);font:inherit}
    .key-copy-row input{flex:1 1 230px;font-family:ui-monospace,Consolas,monospace;font-size:13px}
    button.key-remove{color:var(--error)}
    .key-card-manage button.key-remove{padding:6px 8px;font-size:13px}
    .workspace-key-dialog{box-sizing:border-box;width:min(640px,calc(100% - 24px));max-width:none;max-height:90dvh;overflow:auto;padding:20px 24px;border:1px solid var(--line);border-radius:16px;color:var(--ui-content-ink);background:var(--ui-panel);box-shadow:0 22px 84px color-mix(in srgb,var(--shadow-color,var(--ink)) 29%,transparent)}
    .workspace-key-dialog::backdrop{background:var(--modal-shade)}
    .workspace-key-dialog header h2{margin:0;font-size:24px}
    .workspace-key-dialog .key-step{color:var(--action);font-size:13px;font-weight:650;margin:0 0 4px}
    .key-dialog-body{padding:16px 0}
    .key-dialog-body>.key-value+.key-value{margin-top:12px}
    .key-dialog-body>p:first-child{margin-top:0}
    .workspace-key-dialog footer{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:8px;padding-top:12px;border-top:1px solid var(--line)}
    .workspace-key-dialog button{min-height:40px;padding:7px 12px}
    .workspace-key-dialog button.primary{background:var(--ui-primary-bg);color:var(--ui-primary-ink)}
    .workspace-key-dialog [hidden]{display:none!important}
    .workspace-key-dialog :is(h2,strong,small),.tag-key-members,.tag-permission-summary,.tag-key-scope{overflow-wrap:anywhere;min-width:0}
    .key-modes{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(195px,100%),1fr));gap:6px}
    .iframe-rights .rights-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:12px 0}
    .iframe-rights .rights-grid>label{min-width:0;font-weight:600}
    .iframe-rights select{display:block;width:100%;min-width:0;margin-top:4px;border:1px solid var(--line);border-radius:8px;padding:8px;font:inherit;background:var(--ui-panel);color:inherit}
    .iframe-rights .key-check:not(:has(input:checked)){border-color:var(--line)}
    .iframe-rights .key-check small{font-weight:400}
    .iframe-rights .rights-summary{border-left:4px solid var(--action);padding:8px 12px;background:var(--selection);color:var(--selection-text)}
    .iframe-rights .rights-summary small{display:block}
    .workspace-key-dialog:has(.iframe-rights) footer{position:sticky;bottom:0;background:var(--ui-panel);padding-bottom:4px}
    @media(max-width:520px){
      .iframe-rights .rights-grid{gap:5px;margin:9px 0}
      .iframe-rights .rights-target{grid-template-columns:1fr}
      .workspace-key-dialog .iframe-rights .key-check{padding:6px;gap:5px}
      .iframe-rights .key-check small{font-size:12px;line-height:1.4}
      .workspace-key-dialog:has(.iframe-rights) footer{position:static}
    }
    @media(max-width:355px){.iframe-rights .rights-grid{grid-template-columns:1fr}}
    .workspace-key-dialog .key-iframe-sites{display:grid;gap:5px;margin:14px 0}
    .key-iframe-sites textarea{width:100%;min-width:0;resize:vertical;box-sizing:border-box;font:inherit;padding:9px;border:1px solid var(--line);border-radius:8px}
    .workspace-key-dialog .key-note{overflow-wrap:anywhere}
    .workspace-key-dialog .key-check{cursor:pointer;border:1px solid transparent;border-radius:8px;padding:8px}
    .key-check:has(input:checked){color:var(--selection-text);background:var(--selection);border-color:var(--action)}
    .key-source{color:var(--muted);font-size:13px}
    .tag-key-scope{display:grid;gap:6px;margin:10px 0}
    .tag-key-doc{padding:10px 12px;border:1px solid var(--line);border-radius:10px}
    .tag-key-doc>div,.tag-key-member{display:flex;align-items:center;flex-wrap:wrap;justify-content:space-between;gap:4px 14px;padding:5px 0}
    .tag-key-doc>div{font-size:14px}
    .tag-key-doc small,.tag-key-member small{display:block;font-size:13px}
    .workspace-key-dialog .key-loss,.api-impact .key-loss{color:var(--error);background:var(--error-bg);border-radius:6px;padding:4px 8px}
    .tag-key-members{margin:6px 0 0;font-size:14px}
    .tag-key-members summary{cursor:pointer;color:var(--action);font-weight:600;padding:6px 0}
    .tag-key-member{border-top:1px solid var(--line);padding:10px 0}
    .tag-key-member>div{flex:1;min-width:min(150px,100%)}
    .tag-key-member button{flex:none}
    .tag-delete-confirm.api-impact{width:min(580px,calc(100% - 24px));overflow-wrap:anywhere}
    .api-impact footer{position:sticky;bottom:0;background:var(--ui-panel);padding:8px 0}
    .key-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:12px}
    .key-choices{min-width:0;margin:8px 0 0;padding:9px;border:1px solid var(--line);border-radius:10px}
    .key-choices legend{padding:0 5px;font-weight:650}
    .key-doc-options{max-height:300px;overflow:auto}
    .key-check{display:flex;align-items:flex-start;gap:8px;padding:7px 4px}
    .key-check input{width:auto;min-width:17px;height:17px;margin:3px 0 0;accent-color:var(--action)}
    .key-check small{display:block;overflow-wrap:anywhere}
    .key-note{padding:10px 12px;border-radius:8px;background:var(--selection);color:var(--selection-text)}
    .key-feedback{color:var(--muted);margin:8px 0 0}
    .key-feedback:empty,.key-test-results:empty{display:none}
    .key-test-body>[hidden]{display:none}
    .workspace-key-dialog:has(.key-test-body)>header{position:sticky;top:0;z-index:2;padding-bottom:8px;background:var(--ui-panel);border-bottom:1px solid var(--line)}
    .workspace-key-dialog:has(.key-test-body)>footer{position:sticky;bottom:0;z-index:1;background:var(--ui-panel);padding-bottom:4px}
    .key-test-context{padding:10px 13px;margin-bottom:12px;border:1px solid var(--line);border-radius:9px;background:var(--surface-subtle);overflow-wrap:anywhere}
    .key-test-context p{margin:2px 0 0;font-size:13px}
    .key-test-operations{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2px 8px}
    .key-test-document{margin-top:12px}
    .key-test-document select{width:100%;min-height:40px;padding:7px 10px;border:1px solid var(--control-line);border-radius:8px;background:var(--ui-panel);color:var(--ui-content-ink);font:inherit}
    .key-test-results{display:grid;gap:8px;padding:0;margin:14px 0 0;list-style:none}
    .key-test-result{padding:9px 12px;border:1px solid var(--line);border-radius:9px;overflow-wrap:anywhere}
    .key-test-result-heading{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
    .key-test-result p{margin:4px 0 0;font-size:13px}
    .key-test-result-status{padding:2px 7px;border-radius:6px;font-size:12px;font-weight:650;background:var(--warning-bg);color:var(--warning)}
    .key-test-result[data-result=pass] .key-test-result-status{background:var(--active-version-bg);color:var(--active-version)}
    @media(max-width:470px){.key-test-operations{grid-template-columns:minmax(0,1fr)}}
    @media(max-width:540px){
      .workspace-key-dialog{padding:16px}
      .key-options{grid-template-columns:1fr}
      .key-scope{grid-template-columns:minmax(0,1fr);gap:4px}
      .key-scope dd{margin-bottom:4px}
      .key-card-identity{flex-basis:100%}
      .key-card-actions{width:100%}
      .key-card-manage:has(details[open]){grid-template-columns:minmax(0,1fr)}
      .key-card-manage:has(details[open]) .key-remove{justify-self:start}
    }
    .workspace-view .integration-row{align-items:center;gap:10px}
    .workspace-view .integration-row>div{flex:1;min-width:min(180px,100%)}
    .workspace-view .integration-row>a{flex:none;max-width:100%}
    .document-workspace-crumb{margin-inline-start:7px;color:var(--muted);font-size:13px;overflow-wrap:anywhere}
    dialog.workspace-create-dialog{width:min(450px,calc(100% - 24px));padding:22px 24px 14px;border-radius:15px}
    .workspace-create-dialog .company-content{padding-top:9px}
    .workspace-create-dialog .workspace-create-intro{color:var(--muted);margin:0 0 14px}
    .workspace-create-dialog form{display:block;width:100%;text-align:left}
    .workspace-create-dialog label{display:block;width:100%;font-weight:650}
    .workspace-create-dialog input{width:100%;min-height:42px}
    .workspace-create-dialog .workspace-create-hint{font-size:13px;color:var(--muted);margin:7px 0 0}
    .workspace-create-dialog .workspace-create-hint.is-duplicate{background:var(--selection);color:var(--action);padding:6px 8px;border-radius:6px}
    .workspace-create-dialog footer{padding-top:12px;border-top:1px solid var(--line);margin-top:15px}
    .workspace-create-dialog [role=status]{font-size:13px;color:var(--muted);padding-top:5px;margin:0}
    @media(max-width:720px){
      .library-gallery>.topbar,.library-gallery>.topbar.rail-closed{grid-template-columns:auto minmax(0,1fr) auto auto}
      .library-gallery>.topbar,.personal-library-layout{transition:none}
      .personal-library-layout>main.workspace-admin{justify-self:stretch;width:100%;min-width:0}
      .topbar .library-account{margin-right:6px}
      .topbar .library-account .account-name{display:none}
      .topbar .workspace-picker{min-width:0;max-width:100%}
      .topbar .workspace-picker summary{max-width:100%}
      .workspace-view-content>.workspace-related-link{margin-bottom:8px}
    }
    @media(max-width:600px){.catalog-panel #catalog-options{grid-column:1/-1}}
    @media(max-width:460px){.topbar .notification-toggle .shell-icon{display:none}}
`));
  function setOpen(open){
    const keepFocus=document.activeElement===toggle;
    const toggleArea=open||narrow.matches?brandRow:workspaceRow;
    if(toggle.parentNode!==toggleArea){
      if(toggleArea===brandRow)brandRow.append(toggle);
      else workspaceRow.prepend(toggle);
    }
    backdrop.hidden=!(open&&narrow.matches);
    if(keepFocus)toggle.focus({preventScroll:true});
    header.classList.toggle('rail-closed',!open);
    layout.classList.toggle('rail-closed',!open);
    catalog.setAttribute('aria-label',catalogName.textContent);
    navLabel.setAttribute('aria-hidden',String(!open));
    toggle.setAttribute('aria-expanded',String(open));
    toggle.title=open?'หุบแถบซ้าย':'เปิดแถบซ้าย';toggle.setAttribute('aria-label',toggle.title);
  }
  function applyPreference(){
    const preference=getSidebar();
    setOpen(preference==='auto'?!narrow.matches:preference==='open');
  }
  toggle.onclick=()=>setOpen(layout.classList.contains('rail-closed'));
  narrow.addEventListener('change',applyPreference);
  sidebar.onkeydown=e=>{if(e.key==='Escape'&&narrow.matches){setOpen(false);toggle.focus();}};
  applyPreference();
  return {...settings,upsertWorkspace,setCatalogContext:catalogView.setContext};
}
