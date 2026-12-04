const groups = [
  { label: 'พื้นและแผงงาน', fields: [['canvas', 'พื้นหลังหน้า'], ['panel', 'พื้นแผงและการ์ด'], ['content-ink', 'ข้อความหลัก']] },
  { label: 'เมนูซ้าย', fields: [['sidebar-bg', 'พื้นเมนู'], ['sidebar-ink', 'ข้อความในเมนู']] },
  { label: 'แถบบน', fields: [['topbar-bg', 'พื้นแถบบน'], ['topbar-ink', 'ข้อความบนแถบ']] },
  { label: 'ปุ่มหลัก', fields: [['primary-bg', 'พื้นปุ่มหลัก'], ['primary-ink', 'ข้อความบนปุ่ม']] },
] as const;
type Role = (typeof groups)[number]['fields'][number][0];
type Mode = 'light' | 'dark';
type Preferences = { mode: Mode; colors: Record<Mode,Partial<Record<Role,string>>> };
const modes:Mode[]=['light','dark'];
const roles=groups.flatMap(group=>group.fields.map(([role])=>role));
const contrastPairs: [Role,Role][][]=[
  [['content-ink','canvas'],['content-ink','panel']],
  [['sidebar-ink','sidebar-bg']], [['topbar-ink','topbar-bg']], [['primary-ink','primary-bg']],
];

export const themeKey=(login?:string)=>login?'flowdoc.theme.v1.account.'+encodeURIComponent(login):'flowdoc.theme.v1.local';

function hexColor(value:unknown) {
  if(typeof value!=='string')return;
  const hex=value.trim().replace(/^#/,'').toLowerCase();
  if(/^[0-9a-f]{6}$/.test(hex))return '#'+hex;
  if(/^[0-9a-f]{3}$/.test(hex))return '#'+[...hex].map(char=>char+char).join('');
}

export function normalizeTheme(input?:unknown):Preferences {
  const source=input as {mode?:unknown;colors?:Partial<Record<Mode,Partial<Record<Role,unknown>>>>}|undefined;
  const result:Preferences={mode:source?.mode==='dark'?'dark':'light',colors:{light:{},dark:{}}};
  for(const mode of modes)for(const role of roles){
    const color=hexColor(source?.colors?.[mode]?.[role]);
    if(color)result.colors[mode][role]=color;
  }
  return result;
}

export function readTheme(storage:Pick<Storage,'getItem'>|undefined,key:string) {
  try{return normalizeTheme(JSON.parse(storage?.getItem(key)??'null'));}
  catch{return normalizeTheme();}
}

function applyTheme(node:HTMLElement,theme:Preferences) {
  node.dataset.theme=theme.mode;
  for(const role of roles){
    const value=theme.colors[theme.mode][role];
    if(value)node.style.setProperty('--theme-'+role,value);
    else node.style.removeProperty('--theme-'+role);
  }
}

function luminance(hex:string) {
  const rgb=[1,3,5].map(offset=>parseInt(hex.slice(offset,offset+2),16)/255)
    .map(value=>value<=0.04045?value/12.92:((value+0.055)/1.055)**2.4);
  return rgb[0]*0.2126+rgb[1]*0.7152+rgb[2]*0.0722;
}

function themeEditor(host:HTMLElement,onChange:()=>void,load:()=>Preferences,save:(theme:Preferences)=>void) {
  host.innerHTML=`
    <label class="settings-row"><span>ธีมพื้นฐาน</span><select name="theme-mode"><option value="light">สว่าง</option><option value="dark">มืด</option></select></label>
    <div class="theme-groups" role="group" aria-label="ส่วนที่ต้องการปรับสี">${groups.map(g=>`<button type="button">${g.label}</button>`).join('')}</div>
    <div class="theme-workbench">
      <div data-theme-fields></div>
      <div><h4>ตัวอย่างหน้าจอ</h4>
        <div class="theme-sample" data-theme-preview aria-hidden="true">
          <div class="theme-sample-topbar">FlowDoc</div>
          <div class="theme-sample-sidebar">คลังโครง</div>
          <div class="theme-sample-content">คลังโครงเอกสาร <span class="theme-sample-primary">สร้างโครง</span>
            <div class="theme-sample-panel">ตัวอย่างร่าง</div></div>
          <i class="theme-probe"></i>
        </div>
      </div>
    </div>
    <p data-theme-feedback role="status" hidden></p>`;
  const mode=host.querySelector<HTMLSelectElement>('select')!;
  const buttons=[...host.querySelectorAll<HTMLButtonElement>('.theme-groups button')];
  const sample=host.querySelector<HTMLElement>('[data-theme-preview]')!;
  const probe=sample.querySelector<HTMLElement>('.theme-probe')!;
  const fields=host.querySelector<HTMLElement>('[data-theme-fields]')!;
  const feedback=host.querySelector<HTMLElement>('[data-theme-feedback]')!;
  let current=0,saved=load(),draft=normalizeTheme(saved);
  let invalid:Preferences['colors']={light:{},dark:{}};

  function currentColor(role:Role):string {
    probe.style.color='var(--ui-'+role+')';
    const match=getComputedStyle(probe).color.match(/^rgba?\(\s*(\d+)[, ]+\s*(\d+)[, ]+\s*(\d+)/);
    return match?'#'+match.slice(1,4).map(value=>Number(value).toString(16).padStart(2,'0')).join(''):'#000000';
  }
  const valid=()=>modes.every(value=>!Object.keys(invalid[value]).length);
  function updatePreview() {
    applyTheme(sample,draft);
    const contrastLow=contrastPairs[current].some(([a,b])=>{
      const first=luminance(currentColor(a)),second=luminance(currentColor(b));
      return (Math.max(first,second)+0.05)/(Math.min(first,second)+0.05)<4.5;
    });
    feedback.textContent=!valid()?'ใช้รหัสสี #RGB หรือ #RRGGBB':contrastLow?'สีข้อความกับพื้นใกล้กัน อาจอ่านยาก':'';
    feedback.hidden=!feedback.textContent;
  }
  function renderGroup() {
    mode.value=draft.mode;
    buttons.forEach((button,index)=>button.setAttribute('aria-pressed',String(index===current)));
    applyTheme(sample,draft);
    fields.innerHTML=groups[current].fields.map(([key,label])=>`
      <div class="theme-color-row" data-role="${key}"><span>${label}</span>
        <input type="color" aria-label="เลือกสี${label}">
        <input type="text" maxlength="7" spellcheck="false" autocomplete="off" aria-label="รหัสสี${label}">
      </div>`).join('')+'<button type="button" data-theme-reset>คืนค่าสีส่วนนี้</button>';
    for(const [role] of groups[current].fields){
      const row=fields.querySelector('[data-role="'+role+'"]')!;
      const picker=row.querySelector<HTMLInputElement>('input[type=color]')!;
      const code=row.querySelector<HTMLInputElement>('input[type=text]')!;
      picker.value=currentColor(role);
      code.value=invalid[draft.mode][role]??picker.value;
      const changed=()=>{
        const value=hexColor(code.value);
        if(value){draft.colors[draft.mode][role]=value;picker.value=value;delete invalid[draft.mode][role];}
        else invalid[draft.mode][role]=code.value;
        code.setAttribute('aria-invalid',String(!value));
        updatePreview();onChange();
      };
      code.setAttribute('aria-invalid',String(Object.hasOwn(invalid[draft.mode],role)));
      code.oninput=changed;
      picker.oninput=()=>{code.value=picker.value;changed();};
    }
    fields.querySelector<HTMLButtonElement>('[data-theme-reset]')!.onclick=()=>{
      for(const [role] of groups[current].fields){
        delete draft.colors[draft.mode][role];
        delete invalid[draft.mode][role];
      }
      renderGroup();onChange();
    };
    updatePreview();
  }
  mode.onchange=()=>{draft.mode=mode.value==='dark'?'dark':'light';renderGroup();onChange();};
  buttons.forEach((button,index)=>{button.onclick=()=>{current=index;renderGroup();};});
  return {
    open(){saved=load();draft=normalizeTheme(saved);invalid={light:{},dark:{}};current=0;},
    show:renderGroup,
    dirty(){return !valid()||JSON.stringify(normalizeTheme(draft))!==JSON.stringify(saved);},
    valid,
    save(){if(valid()){save(draft);saved=normalizeTheme(draft);}},
  };
}

export function installUiTheme() {
  const root=document.documentElement;
  const meta=document.querySelector<HTMLMetaElement>('meta[name="flowdoc-account"],meta[name="flowdoc-editor-login"]');
  let key=themeKey(meta?decodeURIComponent(meta.content):undefined);
  let storage:Storage|undefined;
  try{storage=window.localStorage;}catch{/* Use defaults if the browser blocks storage. */}
  const load=()=>readTheme(storage,key);
  const applySaved=()=>applyTheme(root,load());
  applySaved();
  window.addEventListener('storage',event=>{if(event.key===key||event.key===null)applySaved();});
  Object.assign(window,{flowdocTheme:{
    configure(login:string){key=themeKey(login);applySaved();},
    editor(host:HTMLElement,onChange:()=>void){
      return themeEditor(host,onChange,load,theme=>{
        if(!storage)throw Error('Theme storage unavailable');
        storage.setItem(key,JSON.stringify(normalizeTheme(theme)));
        applyTheme(root,theme);
      });
    },
  }});
}
