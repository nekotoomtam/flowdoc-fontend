import {paperFieldNames} from './editor-paper-field-names';
import type {Definition,Field,Schema} from './editor-structure';
import {postmanImage,sampleTextValue} from './editor-postman';
import {previewDatePlaceholder} from '../scripts/trial-date-fields.mjs';

type SampleData=Record<string,unknown>;
type Upload={id:string;bytes:string};
type Path=(string|number)[];
type Total=NonNullable<Field['computed']>;
type PackageRole='quantity'|'unit'|'TK'|'ISO TANK';
class TrialFieldError extends Error{
  constructor(message:string,readonly input?:HTMLTextAreaElement){super(message);}
}

// Mirror PackageTotal's input rules for feedback only. Core still computes and validates the total.
export function packageIssue(rows:readonly SampleData[],total:Total){
  const {quantity,unit}=total.inputs;
  let expected=total.format==='rectangularTank'?'TK':total.format==='cylindricalTank'?'ISO TANK':'';
  let sum=0;
  for(const [index,row] of rows.entries()){
    const count=String(row[quantity]??'').trim();
    const label=String(row[unit]??'').trim().replace(/\s+/g,' ').toUpperCase();
    const rowLabel='รายการที่ '+(index+1)+' · ';
    if(!/^(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)$/.test(count))
      return {index,key:quantity,message:rowLabel+'กรอกจำนวนเป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป'};
    sum+=Number(count.replaceAll(',',''));
    if(sum>=1e15)return {index,key:quantity,message:rowLabel+'ยอดรวมต้องไม่เกิน 15 หลัก'};
    if(!label||expected&&label!==expected)
      return {index,key:unit,message:rowLabel+(expected?'ระบุหน่วยเป็น '+expected:'กรอกหน่วยของสินค้า')};
    expected=label;
  }
}
type ReadContext={files:Map<string,File>;fields:Map<string,HTMLTextAreaElement>;blanks:Path[];numberBlanks?:Path[];dateBlanks?:Path[];apiImages?:{path:Path;file?:File}[];requireImages?:boolean;retaining?:boolean;includeEmptyDates?:boolean};
type Read=(context:ReadContext,path:Path)=>unknown;
type SampleFill={image:File;nextAnchor:()=>string;record:()=>void};
type Fill=(sample:SampleFill)=>void;
type Control={element:HTMLElement;read:Read;fill:Fill;fixedLabel?:string};
export type ImportedRecord={sectionKey:string;instanceKey:string;data:SampleData;header?:SampleData;footer?:SampleData};
export type ImportImages=Record<string,string>;
export type ImportedSample={data:SampleData;sections:ImportedRecord[]};
// Restoring same-template values needs field identities, never paper fragments.
export function trialInputs(definition:Definition){
  return {
    globalSchema:definition.globalSchema,
    sections:definition.sections.map(({id,sectionKey,inputSchema,header,footer})=>({
      id,sectionKey,inputSchema,header:header?.inputSchema,footer:footer?.inputSchema,
    })),
    formats:Object.values(definition.areaFormats??{}).map(({ownerAreaId,key,inputSchema})=>({ownerAreaId,key,inputSchema})),
  };
}
export type RetainedTrial=ImportedSample & {files:Map<string,File>;inputs:ReturnType<typeof trialInputs>};
const record=(value:unknown):SampleData=>value && typeof value==='object' && !Array.isArray(value)?value as SampleData:{};
export type TrialFocus={key:string;occurrence:string;offset:number;pageIndex:number};
export type Trial={data:SampleData;sections:SampleData[];images:Upload[];blanks:Path[];numberBlanks?:Path[];dateBlanks?:Path[];pageIndex?:number;focus?:TrialFocus};
export type TrialTailDirection='append'|'delete';
export type TrialTailEdit={key:string;direction:TrialTailDirection;value:string};
const mirrorIdleMs=200;
export function trialTailDirection(input:HTMLTextAreaElement,inputType:string):TrialTailDirection|undefined{
  if(input.selectionStart!==input.value.length||input.selectionEnd!==input.value.length)return;
  if(inputType==='insertText')return 'append';
  if(inputType==='deleteContentBackward')return 'delete';
}
export function continuesTailEdit(direction:TrialTailDirection,before:string,after:string){
  return direction==='append'?after.length>before.length&&after.startsWith(before):before.length>after.length&&before.startsWith(after);
}
const maxImageBytes=1024*1024;
const maxImagesBytes=2*1024*1024;
const node=<K extends keyof HTMLElementTagNameMap>(tag:K,label?:string)=>{
  const result=document.createElement(tag);
  if(label!==undefined)result.textContent=label;
  return result;
};
function button(label:string,run:()=>void){
  const control=node('button',label);control.type='button';control.onclick=run;return control;
}
function labeled(label:string,control:HTMLElement){
  const wrapper=node('label',label);wrapper.append(control);return wrapper;
}
function details(label:string,content:HTMLElement,open=false){
  const panel=node('details');panel.open=open;panel.append(node('summary',label),content);return panel;
}
async function fileBytes(file:File){
  const bytes=new Uint8Array(await file.arrayBuffer());
  let binary='';
  for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return btoa(binary);
}
export function mountTrial(form:HTMLFormElement,search:HTMLInputElement,definition:Definition,starter:ReadonlyMap<string,string>,changed:(structural:boolean,key?:string,waitingOnForm?:boolean)=>void,render:(trial:Trial,current:()=>boolean,usable:()=>boolean,structure:number,fields:ReadContext['fields'],pendingTail:()=>TrialTailEdit|undefined)=>Promise<void>,locate:(key:string,label:string)=>void,initial?:{data:SampleData;sections?:ImportedRecord[];images?:ImportImages},inputDelay=()=>80,onInvalid:(message?:string,fill?:()=>void)=>void=()=>{},retained?:RetainedTrial,imported=false){
  const fieldName=paperFieldNames(definition);
  const error=node('p');error.className='trial-error';error.setAttribute('role','alert');
  let editVersion=0,structureVersion=0,bindings=new Map<string,HTMLTextAreaElement>(),running=false;
  let keys:WeakMap<HTMLTextAreaElement,string>|undefined;
  let timer:number|undefined,queued:(()=>TrialFocus|undefined)|undefined,disposed=false;
  let formIdleTimer:number|undefined,paperIdleTimer:number|undefined;
  let paperValue:{input:HTMLTextAreaElement;value:string}|undefined;
  let pendingPaperLayout:(()=>TrialFocus)|undefined;
  let tail:TrialTailEdit|undefined;
  const encoded=new WeakMap<File,Promise<string>>();
  const sampleImageId=crypto.randomUUID();
  let sampleFile:File|undefined;
  const valueOf=(input:HTMLTextAreaElement)=>paperValue?.input===input?paperValue.value:input.value;
  function retainFields(previous:Schema|undefined,next:Schema|undefined,values:SampleData):SampleData{
    const result:SampleData=Object.create(null);
    if(!previous||!next)return result;
    for(const [key,field] of Object.entries(next.fields)){
      const prior=previous.fields[key],value=values[key];
      if(!prior||prior.type!==field.type||value===undefined)continue;
      if(field.type==='array'&&Array.isArray(value)){
        result[key]=value.map(item=>retainFields(prior.items,field.items,record(item)));
      }else if(field.type==='area'&&prior.areaId===field.areaId&&Array.isArray(value)){
        result[key]=value.flatMap(item=>{
          const {format,data}=record(item);
          const previousFormat=retained?.inputs.formats.find(f=>f.ownerAreaId===prior.areaId&&f.key===format);
          const nextFormat=Object.values(definition.areaFormats??{}).find(f=>f.ownerAreaId===field.areaId&&f.key===format);
          return previousFormat&&nextFormat?[{format,data:retainFields(previousFormat.inputSchema,nextFormat.inputSchema,record(data))}]:[];
        });
      }else if(field.type!=='area'&&field.type!=='array')result[key]=value;
    }
    return result;
  }
  function flushPaperValue(write=true){
    window.clearTimeout(paperIdleTimer);paperIdleTimer=undefined;
    const pending=paperValue,focus=pendingPaperLayout;
    paperValue=undefined;pendingPaperLayout=undefined;
    if(pending){
      delete pending.input.dataset.paperSync;
      pending.input.removeAttribute('aria-busy');
      if(write&&form.contains(pending.input))pending.input.value=pending.value;
    }
    if(write&&focus){queued=focus;schedule(0);}
  }
  function setPaperValue(input:HTMLTextAreaElement,value:string){
    if(paperValue&&paperValue.input!==input)flushPaperValue();
    if(input.value===value){
      flushPaperValue(false);input.value=value;
      return;
    }
    if(!paperValue){input.dataset.paperSync='pending';input.setAttribute('aria-busy','true');}
    paperValue={input,value};
  }
  function cancelFormIdle(){window.clearTimeout(formIdleTimer);formIdleTimer=undefined;}
  function cancelQueuedRender(){queued=undefined;window.clearTimeout(timer);timer=undefined;}
  function flushFormPreview(){
    if(formIdleTimer===undefined)return;
    cancelFormIdle();queued=()=>undefined;schedule(0);
  }
  function trackTail(key?:string,direction?:TrialTailDirection,value=''){
    if(!key||!direction){tail=undefined;return;}
    if(tail&&key===tail.key&&direction===tail.direction&&continuesTailEdit(direction,tail.value,value))tail.value=value;
    else tail={key,direction,value};
  }
  const invalidate=(structural=false,composing=false,key?:string,direction?:TrialTailDirection,value?:string,waitingOnForm=false)=>{
    cancelFormIdle();
    trackTail(key,direction,value);
    editVersion++;error.textContent='';
    for(const output of form.querySelectorAll<HTMLOutputElement>('output[data-formula-result]'))output.value='—';
    if(structural){flushPaperValue();structureVersion++;bindings.clear();keys=undefined;filterFields();}
    changed(structural,key,waitingOnForm);
    if(composing||waitingOnForm)cancelQueuedRender();
    if(!composing){
      if(waitingOnForm)formIdleTimer=window.setTimeout(flushFormPreview,mirrorIdleMs);
      else{queued=()=>undefined;schedule();}
    }
  };
  function collection(parent:HTMLElement,addLabel:string,make:(seed?:string,index?:number)=>Control,seeds:readonly string[],canAdd:boolean,fillEmpty:boolean,max=200){
    const rows=node('div');rows.className='trial-rows';
    const entries=new Map<Element,Control>();
    const add=button(addLabel,()=>addRow(true));
    function addRow(user:boolean,seed?:string){
      if(rows.childElementCount>=max)return;
      const entry=make(seed,user?undefined:rows.childElementCount);
      const panel=node('details');panel.open=true;
      if(entry.fixedLabel)panel.dataset.fixedLabel=entry.fixedLabel;
      const controls=node('div');controls.className='trial-list-controls';
      function move(up:boolean){
        const adjacent=up?panel.previousElementSibling:panel.nextElementSibling;
        if(adjacent){rows.insertBefore(up?panel:adjacent,up?adjacent:panel);renumber();invalidate(true);}
      }
      const remove=button('ลบรายการ',()=>{entries.delete(panel);panel.remove();renumber();invalidate(true);});
      controls.append(button('เลื่อนขึ้น',()=>move(true)),button('เลื่อนลง',()=>move(false)),remove);
      panel.append(node('summary'),entry.element);
      if(!entry.fixedLabel)panel.append(controls);
      panel.addEventListener('change',renumber);
      entries.set(panel,entry);rows.append(panel);renumber();
      if(user){invalidate(true);panel.querySelector('summary')?.focus();}
    }
    function renumber(){
      [...rows.children].forEach((panel,index)=>{
        const format=panel.querySelector<HTMLSelectElement>(':scope > div > label > select[data-format]');
        panel.querySelector('summary')!.textContent=(panel as HTMLElement).dataset.fixedLabel??('รายการ '+(index+1)+(format?' · '+format.selectedOptions[0]?.textContent:''));
        const buttons=panel.querySelectorAll<HTMLButtonElement>(':scope > .trial-list-controls > button');
        if(buttons.length){buttons[0].disabled=index===0;buttons[1].disabled=index===rows.childElementCount-1;}
      });
      add.disabled=rows.childElementCount>=max;
    }
    parent.append(rows);
    if(canAdd)parent.append(add);
    for(const seed of seeds)addRow(false,seed);
    return {
      read:(context:ReadContext,path:Path)=>[...rows.children].map((panel,index)=>entries.get(panel)!.read(context,[...path,index])),
      fill(sample:SampleFill){
        if(fillEmpty&&canAdd&&!rows.childElementCount){addRow(false);sample.record();}
        for(const panel of rows.children)entries.get(panel)!.fill(sample);
      },
    };
  }
  function fields(schema:Schema,sectionLabel='',headingLevel?:string,values:SampleData={},totals:Total[]=[],inRow=false){
    const element=node('div');element.className='trial-fields';
    const controls=new Map<string,Control>();
    const computedInputs=new Map<string,PackageRole>();
    const byArray=new Map<string,Total[]>();
    for(const total of totals){
      computedInputs.set(total.inputs.quantity,'quantity');
      computedInputs.set(total.inputs.unit,total.format==='rectangularTank'?'TK':total.format==='cylindricalTank'?'ISO TANK':'unit');
    }
    for(const field of Object.values(schema.fields)){
      if(!field.computed)continue;
      if(field.computed.calculation==='packageTotalInWords'){
        const key=field.computed.arrayField;
        if(key)byArray.set(key,[...byArray.get(key)??[],field.computed]);
        continue;
      }
      computedInputs.set(field.computed.inputs.quantity,'quantity');
      computedInputs.set(field.computed.inputs.unit,'unit');
    }
    for(const [key,field] of Object.entries(schema.fields)){
      const result=fieldControl(key,field,fieldName(schema,key),sectionLabel,headingLevel,computedInputs.get(key),values[key],byArray.get(key),inRow);
      if(!['area','array'].includes(field.type)){
        result.element.dataset.fieldName=fieldName(schema,key);
        result.element.title=key;
        for(const input of result.element.querySelectorAll<HTMLElement>('input,textarea,select'))input.dataset.variableKey=key;
      }
      element.append(result.element);controls.set(key,result);
    }
    if(!controls.size)element.append(node('p','ส่วนนี้ไม่มีตัวแปร'));
    return {element,fill(sample:SampleFill){
      for(const control of controls.values())control.fill(sample);
    },read(context:ReadContext,path:Path){
      const data:SampleData=Object.create(null);
      for(const [key,control] of controls){
        const at=[...path,key];
        if(control.element.dataset.fieldName)control.element.dataset.formKey=JSON.stringify(at);
        const value=control.read(context,at);
        if(value!==undefined)data[key]=value;
      }
      return data;
    }};
  }
  function fieldControl(key:string,field:Field,name:string,sectionLabel:string,headingLevel?:string,computedInput?:PackageRole,value?:unknown,totals:Total[]=[],inRow=false):Control{
    const label=name+(field.required?' (ต้องระบุ)':'');
    if(field.formula){
      const output=node('output','—');output.dataset.formulaResult=key;
      return {element:labeled(name+' · ผลรวม',output),fill(){},read(){return undefined;}};
    }
    if(field.computed||field.formula){
      return {element:node('p',label+' · คำนวณอัตโนมัติ'),fill(){},read(){return undefined;}};
    }
    if(field.type==='date'){
      const input=node('input');input.type='date';
      if(typeof value==='string')input.value=value;
      return {element:labeled(label,input),fill(sample){
        if(!input.value){
          input.value=sampleTextValue(key,field);
          if(input.value)sample.record();
        }
      },read(context,path){
        if(context.retaining)return input.value||undefined;
        if(input.validity.badInput)throw Error('ตรวจวันที่ของ '+label);
        if(input.value)return input.value;
        if(context.requireImages&&!context.includeEmptyDates&&field.required)throw Error('กรอกวันที่สำหรับ '+label);
        if(context.dateBlanks&&(!Object.hasOwn(field,'default')||field.required)){
          context.dateBlanks.push(path);
          return previewDatePlaceholder;
        }
        return undefined;
      }};
    }
    if(field.type==='number'){
      const input=node('input');input.type='number';input.step='any';
      if(typeof value==='number')input.value=String(value);
      return {element:labeled(label,input),fill(sample){
        if(!input.value){input.value='1';sample.record();}
      },read(context,path){
        if(context.retaining)return input.value&&!input.validity.badInput?input.valueAsNumber:undefined;
        if(input.validity.badInput)throw Error('กรอกตัวเลขสำหรับ '+label);
        if(!input.value&&field.default===undefined)context.numberBlanks?.push(path);
        if(!input.value&&field.required&&field.default===undefined){
          if(context.requireImages)throw Error('กรอกตัวเลขสำหรับ '+label+' ก่อนดาวน์โหลด');
          return context.apiImages?undefined:0;
        }
        if(!input.value)return undefined;
        return input.valueAsNumber;
      }};
    }
    if(field.type==='array'||field.type==='area'){
      const panel=node('fieldset');panel.append(node('legend',(field.type==='area'?'พื้นที่ ': '')+label));
      const formats=field.type==='area'?Object.values(definition.areaFormats??{}).filter(format=>format.ownerAreaId===field.areaId):[];
      const derived=formats.filter(format=>Object.values(format.fragment.nodes).some(node=>node.type==='table-of-contents'));
      const manual=formats.filter(format=>!derived.includes(format));
      const items=Array.isArray(value)?value:undefined;
      const list=collection(panel,field.type==='area'?'+ เพิ่ม Format ในพื้นที่':'+ เพิ่มรายการ',(seed,index)=>{
        const item=record(index===undefined?undefined:items?.[index]);
        if(field.type==='array')return fields(field.items??{fields:{}},sectionLabel,undefined,item,totals,true);
        const automatic=derived.find(format=>format.key===seed);
        if(automatic){
          const input=fields(automatic.inputSchema,sectionLabel,undefined,record(item.data)),body=node('div');
          body.append(node('p','Engine สร้างจากหัวข้อที่ตั้งให้แสดงในสารบัญ และเติมเลขหน้าตามผลจัดหน้า'));
          if(Object.keys(automatic.inputSchema.fields).length)body.append(input.element);
          return {element:body,fixedLabel:'สารบัญอัตโนมัติ · '+(automatic.label??automatic.key),
            fill:input.fill,
            read:(context,path)=>({format:automatic.key,data:input.read(context,[...path,'data'])})};
        }
        const body=node('div'),select=node('select'),slot=node('div');
        select.dataset.format='';
        for(const format of manual){
          const option=node('option',format.label??format.key);option.value=format.key;select.append(option);
        }
        let active:ReturnType<typeof fields>|undefined;
        function show(values:SampleData={}){
          const format=formats.find(option=>option.key===select.value);
          active=format?fields(format.inputSchema,sectionLabel,/^heading([1-6])$/i.exec(format.key)?.[1],values):undefined;
          slot.replaceChildren(active?.element??node('p','พื้นที่นี้ยังไม่มี Format'));
        }
        const preferred=seed||(field.areaId&&starter.get(field.areaId));
        if(preferred&&manual.some(format=>format.key===preferred))select.value=preferred;
        select.addEventListener('change',()=>show());show(record(item.data));
        body.append(labeled('Format',select),slot);
        return {element:body,fill:sample=>active?.fill(sample),read(context,path){
          if(!active){
            if(context.retaining)return undefined;
            throw Error('เลือก Format สำหรับ '+key);
          }
          return {format:select.value,data:active.read(context,[...path,'data'])};
        }};
      },items?items.map(item=>String(record(item).format??'')):field.type==='array'?['']:formats.filter(format=>derived.includes(format)||format===(manual.find(f=>f.key===starter.get(field.areaId??''))??manual[0])).map(format=>format.key),field.type==='array'||manual.length>0,
        field.type==='array'||field.required===true);
      return {element:panel,fill:list.fill,read(context,path){
        const entries=list.read(context,path);
        if(!context.retaining&&!context.apiImages)for(const total of totals){
          const issue=packageIssue(entries as SampleData[],total);
          if(issue)throw new TrialFieldError(issue.message,context.fields.get(JSON.stringify([...path,issue.index,issue.key])));
        }
        const available=context.retaining?entries.filter(entry=>entry!==undefined):entries;
        return context.retaining||available.length||field.required?available:undefined;
      }};
    }
    if(field.type==='image'){
      const input=node('input');input.type='file';input.accept='image/png,image/jpeg';
      let id:string=crypto.randomUUID();
      const encoded=typeof value==='string'?initial?.images?.[value]:undefined;
      const retainedFile=typeof value==='string'?retained?.files.get(value):undefined;
      if(typeof value==='string'&&(retainedFile||encoded)){
        const transfer=new DataTransfer();
        const file=retainedFile??new File([Uint8Array.from(atob(encoded!),c=>c.charCodeAt(0))],'imported.png',{type:'image/png'});
        transfer.items.add(file);
        input.files=transfer.files;
        id=value;
      }
      let isSample=false;
      input.addEventListener('change',()=>{isSample=false;id=crypto.randomUUID();});
      return {element:labeled(label+' · PNG หรือ JPEG',input),fill(sample){
        if(input.files?.length)return;
        const transfer=new DataTransfer();
        transfer.items.add(sample.image);
        input.files=transfer.files;
        isSample=true;
        sample.record();
      },read(context,path){
        const file=input.files?.[0];
        if(context.apiImages){
          if(!file&&!field.required)return undefined;
          context.apiImages.push({path,file});
          return {image:{upload:true}};
        }
        if(context.retaining){
          if(!file)return undefined;
          const assetId=isSample?sampleImageId:id;
          context.files.set(assetId,file);
          return assetId;
        }
        if(!file&&field.required&&context.requireImages)throw Error('เลือกไฟล์รูปสำหรับ '+label+' ก่อนดาวน์โหลด');
        if(!file)return field.required?id:undefined;
        if(file.size>maxImageBytes)throw Error('รูป '+key+' ต้องมีขนาดไม่เกิน 1 MB');
        const assetId=isSample?sampleImageId:id;
        context.files.set(assetId,isSample?sampleFile!:file);return assetId;
      }};
    }
    if(field.type==='link'){
      const seed=record(value);
      const panel=node('fieldset'),type=node('select'),addressInput=node('input'),caption=node('input');
      for(const [key,name] of [['url','URL'],['link','ลิงก์พร้อมข้อความ'],['reference','จุดอ้างอิงในเอกสาร']]){
        const option=node('option',name);option.value=key;type.append(option);
      }
      const text=labeled('ข้อความลิงก์',caption);
      const destination=labeled('ปลายทาง',addressInput);
      if(['url','link','reference'].some(kind=>kind===seed.type)){
        type.value=String(seed.type);
        const address=seed.type==='url'?seed.value:seed.type==='link'?seed.url:seed.target;
        if(typeof address==='string')addressInput.value=address;
        if(typeof seed.text==='string')caption.value=seed.text;
      }
      type.onchange=()=>{text.hidden=type.value==='url';};
      text.hidden=type.value==='url';
      panel.append(node('legend',label),labeled('ชนิดลิงก์',type),destination,text);
      return {element:panel,fill(sample){
        if(type.value==='reference')return;
        if(!addressInput.value.trim()){addressInput.value='https://example.com';sample.record();}
        if(type.value==='link'&&!caption.value.trim()){caption.value='ลิงก์ตัวอย่าง';sample.record();}
      },read(context){
        const target=context.retaining?addressInput.value:addressInput.value.trim();
        if(context.retaining)return type.value==='url'?{type:'url',value:target}:
          {type:type.value,text:caption.value,[type.value==='link'?'url':'target']:target};
        if(!target&&!field.required)return undefined;
        if(!target||type.value!=='url'&&!caption.value.trim())throw Error('กรอกลิงก์ให้ครบสำหรับ '+key);
        if(type.value==='url')return {type:'url',value:target};
        return {type:type.value,text:caption.value,[type.value==='link'?'url':'target']:target};
      }};
    }
    const input=node('textarea');
    if(typeof value==='string')input.value=value;
    input.rows=/Number$|Date$|^(documentVersion|author|projectName|telephone|fax)$/.test(key)?1:2;
    if(key==='anchor')input.dataset.trialAnchor='';
    return {element:labeled(label,input),fill(sample){
      if(input.value.trim())return;
      if(computedInput==='quantity')input.value='1';
      else if(computedInput==='TK'||computedInput==='ISO TANK')input.value=computedInput;
      else if(computedInput==='unit'&&inRow)input.value='BOX';
      else if(key==='anchor')input.value=sample.nextAnchor();
      // Imported bands have fixed heights. Avoid wrapping sample descriptions
      // or field names into the next band.
      else input.value=imported?'ABC':sampleTextValue(key,field,sectionLabel,headingLevel);
      sample.record();
    },read(context,path){
      context.fields.set(JSON.stringify(path),input);
      const value=valueOf(input);
      if(!value&&!computedInput&&!(imported&&inRow&&field.allowEmpty&&!field.required))context.blanks.push(path);
      return value;
    }};
  }
  const globalSeed=retained?retainFields(retained.inputs.globalSchema,definition.globalSchema,retained.data):initial?.data;
  const global=fields(definition.globalSchema,'',undefined,globalSeed);
  const uses:{section:Definition['sections'][number];seed?:ImportedRecord}[]=[];
  if(retained){
    for(const seed of retained.sections){
      const section=definition.sections.find(item=>item.sectionKey===seed.sectionKey);
      const previous=retained.inputs.sections.find(item=>item.sectionKey===seed.sectionKey);
      if(!section||!previous||section.id!==previous.id)continue;
      uses.push({section,seed:{...seed,
        data:retainFields(previous.inputSchema,section.inputSchema,seed.data),
        header:retainFields(previous.header,section.header?.inputSchema,seed.header??{}),
        footer:retainFields(previous.footer,section.footer?.inputSchema,seed.footer??{}),
      }});
    }
    for(const section of definition.sections){
      if(!uses.some(use=>use.section===section))uses.push({section});
    }
  }else if(initial?.sections){
    for(const seed of initial.sections){
      const section=definition.sections.find(item=>item.sectionKey===seed.sectionKey);
      if(!section)throw Error('ไม่พบ Section ของรายการในโครง');
      uses.push({section,seed});
    }
  }else{
    for(const section of definition.sections)uses.push({section});
  }
  let serial=0;
  const instanceKeys=new Set(uses.flatMap(use=>use.seed?[use.seed.instanceKey]:[]));
  function sectionUse(section:Definition['sections'][number],seed?:ImportedRecord){
    const ordinal=++serial;
    let instanceKey=seed?.instanceKey;
    if(!instanceKey){
      let suffix=ordinal;
      while(instanceKeys.has('preview-'+suffix))suffix++;
      instanceKey='preview-'+suffix;
      instanceKeys.add(instanceKey);
    }
    const label=section.label||section.sectionKey;
    const data=fields(section.inputSchema,label,undefined,seed?.data);
    const header=section.header&&fields(section.header.inputSchema,label,undefined,seed?.header);
    const footer=section.footer&&fields(section.footer.inputSchema,label,undefined,seed?.footer);
    const wrapper=node('div');wrapper.append(data.element);
    if(header&&Object.keys(section.header!.inputSchema.fields).length)wrapper.append(details('ตัวแปรหัวกระดาษ',header.element));
    if(footer&&Object.keys(section.footer!.inputSchema.fields).length)wrapper.append(details('ตัวแปรท้ายกระดาษ',footer.element));
    return {instanceKey,element:details('Section '+ordinal+' · '+label,wrapper,true),fill(sample:SampleFill){
      data.fill(sample);header?.fill(sample);footer?.fill(sample);
    },read(context:ReadContext,path:Path){
      return {sectionKey:section.sectionKey,instanceKey,data:data.read(context,[...path,'data']),
        ...(header?{header:header.read(context,[...path,'header'])}:{}),...(footer?{footer:footer.read(context,[...path,'footer'])}:{})};
    }};
  }
  const sections=uses.map(({section,seed})=>sectionUse(section,seed));
  function readValues(context:ReadContext){
    return {data:global.read(context,['data']),sections:sections.map((section,i)=>section.read(context,['sections',i]))};
  }
  const fieldsPanel=node('div');fieldsPanel.className='trial-input-scroll';
  const sampleStatus=node('p','เฉพาะช่องว่าง');
  sampleStatus.className='trial-sample-status';
  sampleStatus.setAttribute('role','status');
  const sampleButton=button('เติมตัวอย่าง',()=>void fillSample());
  async function fillSample(){
    sampleButton.disabled=true;
    sampleStatus.textContent='กำลังเตรียมข้อมูลตัวอย่าง…';
    try{
      if(!sampleFile){
        const response=await fetch('/'+postmanImage);
        if(!response.ok)throw Error('เปิดรูปตัวอย่างไม่สำเร็จ ลองใหม่อีกครั้ง');
        sampleFile=new File([await response.blob()],postmanImage,{type:'image/png'});
      }
      if(disposed)return;
      flushPaperValue();
      const used=new Set([...form.querySelectorAll<HTMLTextAreaElement>('[data-trial-anchor]')].map(input=>input.value.trim()));
      let serial=0,filled=0;
      const sample:SampleFill={image:sampleFile,record:()=>{filled++;},nextAnchor(){
        let anchor;
        do{anchor='sample-heading-'+(++serial);}while(used.has(anchor));
        used.add(anchor);
        return anchor;
      }};
      global.fill(sample);
      for(const section of sections)section.fill(sample);
      if(filled)invalidate(true);
      sampleStatus.textContent=filled?'เติมตัวอย่างแล้ว':'ข้อมูลครบแล้ว';
    }catch(cause){sampleStatus.textContent=cause instanceof Error?cause.message:'เติมข้อมูลตัวอย่างไม่สำเร็จ';}
    finally{sampleButton.disabled=false;}
  }
  async function snapshot(requireImages=false,includeEmptyDates=false){
    const context:ReadContext={files:new Map(),fields:new Map(),blanks:[],numberBlanks:[],
      ...(!requireImages?{dateBlanks:[]}:{}),requireImages,includeEmptyDates};
    const values=readValues(context);
    const files=[...context.files];
    if(files.reduce((total,[,file])=>total+file.size,0)>maxImagesBytes)
      throw Error('รูปทั้งหมดต้องมีขนาดรวมไม่เกิน 2 MB');
    const images=await Promise.all(files.map(async ([id,file])=>{
      let bytes=encoded.get(file);
      if(!bytes){bytes=fileBytes(file);encoded.set(file,bytes);}
      return {id,bytes:await bytes};
    }));
    return {trial:{...values,images,blanks:context.blanks,numberBlanks:context.numberBlanks,
      ...(context.dateBlanks?.length?{dateBlanks:context.dateBlanks}:{})},fields:context.fields};
  }
  const sectionList=node('div');
  sectionList.append(...sections.map(section=>section.element));
  if(Object.keys(definition.globalSchema.fields).length)fieldsPanel.append(details('ตัวแปรทั้งเอกสาร',global.element,true));
  fieldsPanel.append(sectionList);
  for(const definitionSection of definition.sections){
    const add=button('เพิ่ม Section · '+(definitionSection.label||definitionSection.sectionKey),()=>{
      const use=sectionUse(definitionSection);
      sections.push(use);
      use.element.append(button('ลบ Section ฉบับนี้',()=>{
        sections.splice(sections.indexOf(use),1);
        use.element.remove();
        add.focus();
        invalidate(true);
      }));
      sectionList.append(use.element);
      use.element.querySelector('summary')?.focus();
      invalidate(true);
    });
    fieldsPanel.append(add);
  }
  const sampleControls=node('div');
  sampleControls.className='trial-sample-controls';
  sampleControls.append(sampleButton,sampleStatus);
  const noFields=node('p','ไม่พบช่องข้อมูลที่ตรงกัน');
  noFields.className='trial-search-empty';
  noFields.setAttribute('role','status');
  noFields.hidden=true;
  form.replaceChildren(sampleControls,error,fieldsPanel,noFields);

  const openBeforeSearch=new Map<HTMLDetailsElement,boolean>();
  function filterFields(){
    const query=search.value.trim().toLocaleLowerCase();
    if(!query){
      for(const [group,open] of openBeforeSearch)group.open=open;
      openBeforeSearch.clear();
    }
    let matches=0;
    for(const field of fieldsPanel.querySelectorAll<HTMLElement>('[data-field-name]')){
      const match=!query||[field.dataset.fieldName,field.title].some(name=>name?.toLocaleLowerCase().includes(query));
      field.toggleAttribute('data-filtered-out',!match);
      if(match)matches++;
    }
    for(const group of fieldsPanel.querySelectorAll('details,fieldset')){
      const hasFields=group.querySelector('[data-field-name]');
      const hasMatch=group.querySelector('[data-field-name]:not([data-filtered-out])');
      group.toggleAttribute('data-filtered-out',Boolean(query&&hasFields&&!hasMatch));
      if(query&&hasMatch&&group instanceof HTMLDetailsElement){
        if(!openBeforeSearch.has(group))openBeforeSearch.set(group,group.open);
        group.open=true;
      }
    }
    noFields.hidden=!query||matches>0;
  }
  search.addEventListener('input',filterFields);
  filterFields();
  function textFieldKey(input:HTMLTextAreaElement|HTMLInputElement){
    return (input instanceof HTMLTextAreaElement ? keys?.get(input) : undefined) ??
      input.closest<HTMLElement>('[data-form-key]')?.dataset.formKey;
  }
  const finishComposition=(event:CompositionEvent)=>{
    if(event.target instanceof HTMLTextAreaElement){
      const key=textFieldKey(event.target);
      invalidate(false,false,key,undefined,undefined,Boolean(key));
    }
  };
  form.addEventListener('compositionend',finishComposition);
  form.oninput=event=>{
    const input=event.target;
    if(input instanceof HTMLSelectElement||input instanceof HTMLInputElement&&input.type==='file')return;
    const {inputType,isComposing}=event as InputEvent;
    const text=input instanceof HTMLTextAreaElement?input:undefined;
    if(text&&paperValue?.input===text)flushPaperValue(false);
    const typed=text??(input instanceof HTMLInputElement&&['text','number','url','search'].includes(input.type)?input:undefined);
    const key=typed?textFieldKey(typed):undefined;
    invalidate(false,isComposing,key,text&&!isComposing?trialTailDirection(text,inputType):undefined,text?.value,Boolean(typed));
  };
  form.onchange=event=>{
    if(event.target instanceof HTMLSelectElement||event.target instanceof HTMLInputElement&&event.target.type==='file')
      invalidate(event.target instanceof HTMLSelectElement&&event.target.hasAttribute('data-format'));
  };
  function schedule(delay=inputDelay()){
    if(disposed||running||timer!==undefined||!queued)return;
    timer=window.setTimeout(()=>{
      timer=undefined;
      const focus=queued;queued=undefined;
      if(focus)void send(focus());
    },delay);
  }
  async function send(focus?:TrialFocus){
    if(disposed||running)return;
    running=true;error.textContent='';
    const version=editVersion,structure=structureVersion,run=tail,edit=run?{...run}:undefined;
    const current=()=>version===editVersion;
    const usable=()=>!disposed&&structure===structureVersion;
    try{
      const sample=await snapshot();
      if(usable()){
        bindings=sample.fields;
        if(!keys){
          keys=new WeakMap();
          for(const [key,input] of bindings)keys.set(input,key);
        }
        const pendingTail=()=>edit&&tail&&run===tail&&continuesTailEdit(edit.direction,edit.value,tail.value)&&
          focus?edit:undefined;
        await render({...sample.trial,focus},current,usable,structure,sample.fields,pendingTail);
      }
    }catch(cause){
      if(current()){
        error.textContent=cause instanceof Error?cause.message:'จัดหน้าทดลองไม่สำเร็จ';
        if(cause instanceof TrialFieldError){
          const target=cause.input;
          if(target)error.append(' ',button('ไปยังช่องนี้',()=>{
            search.value='';filterFields();
            for(let el=target.parentElement;el;el=el.parentElement)if(el instanceof HTMLDetailsElement)el.open=true;
            target.focus();target.scrollIntoView({block:'center'});
          }));
          onInvalid(cause.message,()=>sampleButton.click());
        }else onInvalid();
      }
    }finally{running=false;schedule(0);}
  }
  let selectedField:HTMLElement|undefined;
  function selectField(field:HTMLElement){
    if(selectedField!==field){
      selectedField?.classList.remove('linked-field');
      field.classList.add('linked-field');selectedField=field;
    }
  }
  const locateControl=(event:Event)=>{
    if(paperValue&&event.target===paperValue.input)flushPaperValue();
    const field=(event.target as Element)?.closest<HTMLElement>('[data-form-key]');
    if(field?.dataset.formKey&&field.dataset.fieldName){
      selectField(field);locate(field.dataset.formKey,field.dataset.fieldName);
    }
  };
  form.addEventListener('focusin',locateControl);
  form.addEventListener('click',locateControl);
  form.addEventListener('focusout',flushFormPreview);
  form.onsubmit=event=>event.preventDefault();
  const refresh=()=>{cancelFormIdle();queued=()=>undefined;schedule();};
  queueMicrotask(()=>{if(!running&&!disposed)void send();});
  return {
    refresh,
    flushPaperValue,
    captureDraft():RetainedTrial{
      flushPaperValue();
      const files=new Map<string,File>();
      const values=readValues({files,fields:new Map(),blanks:[],retaining:true});
      return {...values,files,inputs:trialInputs(definition)};
    },
    setFormulaResults(results:{instanceKey:string;values:Record<string,number>}[]){
      const values=new Map(results.map(r=>[r.instanceKey,r.values]));
      sections.forEach(section=>{
        for(const output of section.element.querySelectorAll<HTMLOutputElement>('output[data-formula-result]')){
          output.value=String(values.get(section.instanceKey)?.[output.dataset.formulaResult!]??'—');
        }
      });
    },
    async exportSnapshot(options?:{includeEmptyDates?:boolean}){
      const {trial}=await snapshot(true,options?.includeEmptyDates);
      return {data:trial.data,sections:trial.sections,images:trial.images};
    },
    apiExample(){
      const apiImages:NonNullable<ReadContext['apiImages']>=[];
      const payload=readValues({files:new Map(),fields:new Map(),blanks:[],apiImages});
      return {payload,images:apiImages};
    },
    read(key:string){const input=bindings.get(key);return input?valueOf(input):undefined;},
    reveal(key:string){
      const field=bindings.get(key);
      if(!field||!form.contains(field))return;
      if(field.closest('[data-filtered-out]')){search.value='';filterFields();}
      for(let panel=field.closest('details');panel;panel=panel.parentElement?.closest('details')??null)panel.open=true;
      const viewport=fieldsPanel.getBoundingClientRect(),target=field.getBoundingClientRect();
      if(target.top<viewport.top||target.bottom>viewport.bottom)fieldsPanel.scrollTop+=target.top-viewport.top-24;
      const row=field.closest<HTMLElement>('[data-form-key]');
      if(row){selectField(row);return row.dataset.fieldName;}
    },
    write(key:string,value:string,focus:()=>TrialFocus,composing:boolean,direction?:TrialTailDirection){
      const input=bindings.get(key);
      if(!input||!form.contains(input))return;
      cancelFormIdle();
      trackTail(key,composing?undefined:direction,value);
      setPaperValue(input,value);
      editVersion++;
      window.clearTimeout(paperIdleTimer);paperIdleTimer=undefined;
      if(composing){
        cancelQueuedRender();
        pendingPaperLayout=focus;
      }else{
        pendingPaperLayout=undefined;
        queued=focus;schedule();
      }
      if(!composing)paperIdleTimer=window.setTimeout(flushPaperValue,mirrorIdleMs);
    },
    dispose(){
      disposed=true;editVersion++;queued=undefined;window.clearTimeout(timer);
      cancelFormIdle();flushPaperValue(false);
      form.removeEventListener('focusin',locateControl);form.removeEventListener('click',locateControl);
      form.removeEventListener('focusout',flushFormPreview);form.removeEventListener('compositionend',finishComposition);
      search.removeEventListener('input',filterFields);
      // The form itself survives mode switches. Its properties otherwise
      // keep the removed controls and the previous definition reachable.
      form.oninput=null;form.onchange=null;form.onsubmit=null;
    },
  };
}
