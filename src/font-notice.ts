import {faceLabel, type Face, type FontOption, type FontProblem} from './editor-font-preflight';
import './font-notice.css';

function notice(title:string,description:string){
  const dialog=document.createElement('dialog');
  dialog.className='font-notice';
  function add<K extends keyof HTMLElementTagNameMap>(tag:K,text:string){
    const el=document.createElement(tag);
    el.textContent=text;
    dialog.append(el);
    return el;
  }
  add('h2',title).id='font-notice-title';
  dialog.setAttribute('aria-labelledby','font-notice-title');
  add('p',description).id='font-notice-description';
  dialog.setAttribute('aria-describedby','font-notice-description');
  const actions=document.createElement('div');
  actions.className='font-notice-actions';
  function action(name:string,run?:()=>void,primary=false){
    const button=document.createElement('button');
    button.type='button';
    button.textContent=name;
    if(primary)button.className='primary';
    button.onclick=()=>{dialog.close();run?.();};
    actions.append(button);
    return button;
  }
  function show(){
    dialog.append(actions);
    dialog.onclose=()=>dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
  }
  return {add,action,show};
}

export function explainWeight(font:FontOption|undefined,face:Face){
  const info=notice('ใช้'+faceLabel(face)+' กับข้อความนี้ไม่ได้',font?
    font.familyName+' รุ่น '+font.version+' ใช้ได้เฉพาะ'+font.faces.map(faceLabel).join(' และ '):
    'ยังตรวจน้ำหนักของฟอนต์นี้ในคลังไม่ได้');
  info.add('p',font?'เลือกฟอนต์ที่รองรับน้ำหนักนี้ในสไตล์ หรือเน้นข้อความด้วยขนาดและขีดเส้นใต้แทน':'ลองเปิดคลังฟอนต์อีกครั้งก่อนเปลี่ยนน้ำหนัก');
  info.action('กลับไปแก้ข้อความ',undefined,true);
  info.show();
}

export function fontNotice(options:{
  fonts:FontOption[];unavailable?:boolean;problem?:FontProblem;location?:string;sample?:string;
  visit?:()=>void;retry:()=>void;proceed?:()=>void;save?:()=>void;
  repair:(font:FontOption,face:Face)=>void;
}){
  const {problem,fonts,visit,save,proceed}=options;
  const {requested,font,styleId}=problem??{};
  const missing=requested?.kind==='library'?faceLabel(requested):'';
  const description=!problem&&options.unavailable?'ระบบยังยืนยันไฟล์ฟอนต์ของร่างนี้ไม่ได้ ลองเปิด Preview เพื่อตรวจที่เซิร์ฟเวอร์อีกครั้ง หากยังพบปัญหาให้ผู้ดูแลตรวจไฟล์ฟอนต์':
    !problem?'ยังเปิดคลังฟอนต์ไม่ได้ ลองตรวจอีกครั้งเมื่อเชื่อมต่อได้':
    !missing?'สไตล์นี้ยังไม่ได้เลือกฟอนต์':
    font?font.familyName+' รุ่น '+font.version+' ไม่มี'+missing:
    'ไม่พบฟอนต์รุ่นเดิมในคลังสำหรับ'+missing;
  const {add,action,show}=notice(problem?'ตรวจฟอนต์ก่อนเปิด Preview':'ยังตรวจฟอนต์ไม่ได้',description);
  if(problem){
    const place=add('div','');
    place.className='font-notice-location';
    place.textContent=options.location??'สไตล์ที่ยังไม่ได้ใช้บนกระดาษ';
    if(options.sample){
      const sample=document.createElement('strong');
      sample.textContent=options.sample;
      place.append(sample);
    }
    const choices=fonts.flatMap(f=>f.faces.filter(face=>styleId||f===font&&[400,700].includes(face.weight))
      .map(face=>({font:f,face})));
    if(choices.length){
      if(missing)add('p','เลือกรูปแบบที่มีในคลัง แล้วลองเปิด Preview อีกครั้ง');
      const scope=!styleId?'เปลี่ยนเฉพาะข้อความนี้':problem.uses===1?'สไตล์นี้ใช้ใน 1 กล่อง':
        problem.uses>1?'สไตล์ร่วมกัน การเปลี่ยนจะมีผลทั้ง '+problem.uses+' กล่อง':'ระบบตรวจทุกสไตล์ แม้ยังไม่ได้วางบนกระดาษ';
      const label=add('label',scope);
      const select=document.createElement('select');
      select.setAttribute('aria-label','ฟอนต์และน้ำหนักที่ใช้ได้');
      for(const {font:f,face} of choices)select.add(new Option(f.familyName+' รุ่น '+f.version+' · '+faceLabel(face)));
      const sameSlant=choices.findIndex(c=>c.font===font&&c.face.weight===400&&requested?.kind==='library'&&c.face.style===requested.style);
      const preferred=sameSlant>=0?sameSlant:choices.findIndex(c=>(!font||c.font===font)&&c.face.weight===400&&c.face.style==='normal');
      if(preferred>=0)select.selectedIndex=preferred;
      label.append(select);
      action('ใช้รูปแบบนี้',()=>{
        const choice=choices[select.selectedIndex]!;
        options.repair(choice.font,choice.face);
      },true);
    }else add('p','เลือกฟอนต์ที่รองรับในสไตล์ หรือติดต่อผู้ดูแลเพื่อเพิ่มฟอนต์ในคลัง');
    if(visit)action('ไปที่ข้อความ',visit);
  }
  if(!font&&!options.unavailable)action('ตรวจอีกครั้ง',options.retry,!problem);
  if(save)action('บันทึกร่างไว้ก่อน',save);
  if(proceed)action('ลองเปิด Preview',proceed);
  action('ปิด');
  show();
}
