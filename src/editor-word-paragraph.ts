import {DOMSerializer,Schema, Mark, type Node as PNode} from 'prosemirror-model';
import {EditorState,NodeSelection,Plugin} from 'prosemirror-state';
import {EditorView} from 'prosemirror-view';
import {history,undo,redo,closeHistory} from 'prosemirror-history';
import {keymap} from 'prosemirror-keymap';
import {baseKeymap} from 'prosemirror-commands';
import type {Inline,InlineStyle} from './editor-structure';

const schema=new Schema({
  nodes:{
    doc:{content:'paragraph'}, paragraph:{content:'inline*',toDOM:()=>['p',0]},
    text:{group:'inline'},
    field:{inline:true,group:'inline',atom:true,attrs:{part:{}},toDOM:n=>['span',{class:'word-field','data-field-id':n.attrs.part.id,contenteditable:'false'},'{{'+n.attrs.part.key+'}}']},
    br:{inline:true,group:'inline',selectable:false,attrs:{id:{default:null}},toDOM:()=>['br']},
  },
  marks:{format:{attrs:{id:{default:null},style:{default:null},originalField:{default:null}},toDOM:mark=>{
    const s:InlineStyle=mark.attrs.style??{};
    return ['span',{style:[
      s.familyStyleId?'font-family:var(--inline-family-'+CSS.escape(s.familyStyleId)+', inherit)':'',
      s.bold===undefined?'':'font-weight:'+(s.bold?'bold':'normal'),
      s.italic===undefined?'':'font-style:'+(s.italic?'italic':'normal'),
      s.fontSizePt?'font-size:calc('+s.fontSizePt+' * var(--inline-pt, 1pt))':'',s.color?'color:#'+s.color:'',
      s.underline===undefined?'':'--run-decoration:'+(s.underline?'underline':'none')+';text-decoration:'+(s.underline?'underline':'none')
    ].join(';')},0];
  }}}
});
const format=schema.marks.format!;
function marks(id?:string,style?:InlineStyle,originalField?:Inline):Mark[]{
  return id||style||originalField?[format.create({id,style,originalField})]:[];
}

function paragraphNode(part:Inline){
  if(part.type==='line-break')return schema.node('br',{id:part.id});
  if(part.type==='field-ref')return schema.node('field',{part},undefined,marks(undefined,part.styleOverride));
  if(part.text)return schema.text(part.text,marks(part.id,part.styleOverride));
}
const serializer=DOMSerializer.fromSchema(schema);
export function displayParagraphPart(part:Inline){
  const node=paragraphNode(part);
  if(!node)return document.createElement('span');
  const dom=serializer.serializeNode(node);
  if(dom instanceof HTMLElement)return dom;
  const span=document.createElement('span');span.append(dom);return span;
}

export function editParagraph(parts:Inline[],fields:{key:string;scope:string}[],baseBold:boolean,baseSize:number,apply:(parts:Inline[])=>void){
  const dialog=document.createElement('dialog');dialog.className='word-editor';
  dialog.innerHTML='<form method="dialog"><h2>แก้ย่อหน้า</h2><div class="tag-tools"><button type="button" aria-label="ตัวหนา"><b>B</b></button><label>ขนาด <input aria-label="ขนาดข้อความ" type="number" min=".5" max="819" step=".5"> pt</label></div><div class="word-input"></div><footer><button value="cancel">ยกเลิก</button><button value="apply">ใช้กับกระดาษ</button></footer></form>';
  document.body.append(dialog);
  const bold=dialog.querySelector<HTMLButtonElement>('[aria-label="ตัวหนา"]')!,size=dialog.querySelector('input')!;
  const editor=dialog.querySelector<HTMLElement>('.word-input')!;
  const mounted=mountWordParagraph(editor,bold,size,parts,fields,baseBold,baseSize);
  dialog.addEventListener('close',()=>{
    if(dialog.returnValue==='apply'&&mounted.changed())apply(mounted.parts());
    mounted.view.destroy();dialog.remove();
  },{once:true});
  dialog.showModal();mounted.view.focus();mounted.sync();
}

export function mountWordParagraph(editor:HTMLElement,bold:HTMLButtonElement,size:HTMLInputElement,parts:Inline[],fields:{key:string;scope:string}[],baseBold:boolean,baseSize:number,onChange?:()=>void,paint?:{color:HTMLInputElement;underline:HTMLButtonElement;baseColor?:string;baseUnderline?:boolean;family?:HTMLSelectElement;baseFamily?:string;supportsFace?:(family:string|undefined,style:InlineStyle)=>boolean;explainFace?:(family:string|undefined,style:InlineStyle)=>void},onFieldSelection?:(id:string|undefined)=>void){
  const content=parts.flatMap(part=>paragraphNode(part)??[]);
  editor.style.fontSize=baseSize+'pt';editor.style.fontWeight=baseBold?'bold':'normal';
  const state=EditorState.create({schema,doc:schema.node('doc',null,[schema.node('paragraph',null,content)]),plugins:[
    new Plugin({appendTransaction(transactions,_old,state){
      const {empty,$from}=state.selection;
      if(!empty||$from.nodeBefore?.type!==schema.nodes.field||transactions.some(tr=>tr.storedMarksSet))return null;
      const following=$from.nodeAfter;
      const marks=following?.isText?following.marks:[];
      return state.storedMarks&&Mark.sameSet(state.storedMarks,marks)
        ?null:state.tr.setStoredMarks(marks);
    }}),
    history(),keymap({'Mod-z':undo,'Mod-y':redo,'Mod-Shift-z':redo,Enter:(s,dispatch)=>{dispatch?.(s.tr.replaceSelectionWith(schema.node('br')));return true;}}),keymap(baseKeymap)
  ]});
  function selectedField(selection:EditorState['selection']):string|undefined{
    return selection instanceof NodeSelection&&selection.node.type===schema.nodes.field
      ?selection.node.attrs.part.id:undefined;
  }
  let explainBold:(()=>void)|undefined;
  let lastCaretStyle:InlineStyle|undefined;
  let lastCaretEditable:boolean|undefined;
  const view=new EditorView(editor,{state,attributes:{'aria-label':'ข้อความในย่อหน้า',role:'textbox'},handleTextInput(v,from,to,text){
    if(v.composing||!text.endsWith('}'))return false;
    const before=v.state.doc.resolve(from).parent.textBetween(0,v.state.doc.resolve(from).parentOffset,'\n','\uFFFC');
    const hit=(before+text).match(/\{\{([^{}\s]+)\}\}$/u);
    if(!hit)return false;
    const start=from+text.length-hit[0].length;
    if(start<1)return false;
    const m=v.state.doc.resolve(from).marks(),attrs=format.isInSet(m)?.attrs;
    const original=attrs?.originalField as Inline|undefined;
    const matches=fields.filter(f=>f.key===hit[1]);
    const field=original?.key===hit[1]&&matches.some(f=>f.scope===original?.scope)?original:matches.length===1?matches[0]:undefined;
    if(!field)return false;
    const part=field===original ? {...original,type:'field-ref'} : {id:crypto.randomUUID(),type:'field-ref',scope:field.scope,key:field.key};
    const atom=schema.node('field',{part},undefined,marks(undefined,attrs?.style));
    const tr=closeHistory(v.state.tr).insertText(text,from,to);
    v.dispatch(tr.replaceWith(start,from+text.length,atom));return true;
  },handleKeyDown(v,event){
    if(event.key!=='Backspace'||event.isComposing||!v.state.selection.empty)return false;
    const pos=v.state.selection.from,previous=v.state.selection.$from.nodeBefore;
    if(previous?.type!==schema.nodes.field)return false;
    const p=previous.attrs.part,style=format.isInSet(previous.marks)?.attrs.style;
    const raw=schema.text('{{'+p.key+'}',marks(undefined,style,p));
    event.preventDefault();v.dispatch(closeHistory(v.state.tr).replaceWith(pos-1,pos,raw));return true;
  },dispatchTransaction(tr){
    const before=onFieldSelection?selectedField(view.state.selection):undefined;
    view.updateState(view.state.apply(tr));
    sync(false);
    if(tr.docChanged)onChange?.();
    if(onFieldSelection&&!view.composing){
      const after=selectedField(view.state.selection);
      if(before!==after||(tr.docChanged&&after))onFieldSelection(after);
    }
  }});
  function sync(force=true){
    const sel=view.state.selection;
    const sample=sel instanceof NodeSelection?sel.node:sel.$from.nodeAfter??sel.$from.nodeBefore;
    const activeMarks=sel.empty?(view.state.storedMarks??sel.$from.marks()):(sample?.marks??[]);
    const style=format.isInSet(activeMarks)?.attrs.style;
    if(!force&&sel.empty&&lastCaretEditable===view.editable&&lastCaretStyle===style)return;
    // Typing within one run moves the caret without changing any formatting control.
    lastCaretEditable=sel.empty?view.editable:undefined;
    lastCaretStyle=style;
    bold.setAttribute('aria-pressed',String(style?.bold??baseBold));
    if(paint){
      const families=new Set<string>();
      const selectedStyles:InlineStyle[]=[];
      const colors=new Set<string>(),underlines=new Set<boolean>();
      const collect=(inline?:InlineStyle)=>{
        families.add(inline?.familyStyleId??'');
        selectedStyles.push(inline??{});
        colors.add((inline?.color??paint.baseColor??'000000').toUpperCase());
        underlines.add(inline?.underline??paint.baseUnderline??false);
      };
      if(!sel.empty)view.state.doc.nodesBetween(sel.from,sel.to,node=>{
        if(node.isInline&&node.type!==schema.nodes.br)collect(format.isInSet(node.marks)?.attrs.style);
      });
      if(!colors.size)collect(style);
      if(paint.family){
        const option=paint.family.querySelector<HTMLOptionElement>('option[value="~mixed"]')!;
        const effective=new Set([...families].map(id=>id||paint.baseFamily));
        option.hidden=effective.size<=1;
        paint.family.value=effective.size>1?'~mixed':families.has('')?'':[...families][0]!;
        paint.family.disabled=!view.editable;
        if(paint.supportsFace){
          for(const choice of paint.family.options){
            if(choice.value==='~mixed')continue;
            choice.disabled=!selectedStyles.every(s=>paint.supportsFace!(choice.value||paint.baseFamily,s));
          }
          const makeBold=bold.getAttribute('aria-pressed')!=='true';
          const blocked=selectedStyles.find(s=>!paint.supportsFace!(s.familyStyleId??paint.baseFamily,{...s,bold:makeBold}));
          explainBold=blocked?()=>paint.explainFace?.(blocked.familyStyleId??paint.baseFamily,{...blocked,bold:makeBold}):undefined;
          bold.toggleAttribute('data-face-missing',!!blocked);
          bold.title=blocked?'ดูเหตุผลที่ใช้'+(makeBold?'ตัวหนา':'ตัวปกติ')+'ไม่ได้':'ตัวหนา';
        }
      }
      paint.color.value='#'+colors.values().next().value;
      paint.color.toggleAttribute('data-mixed',colors.size>1);
      const underlineState=underlines.size>1?'mixed':String(underlines.has(true));
      paint.underline.setAttribute('aria-pressed',underlineState);
      paint.underline.title=underlineState==='mixed'?'ขีดเส้นใต้บางส่วน · กดเพื่อขีดทั้งช่วง':'ขีดเส้นใต้';
      paint.color.disabled=paint.underline.disabled=!view.editable;
      paint.color.dispatchEvent(new Event('ink-sync'));
    }
    if(document.activeElement!==size)size.value=String(style?.fontSizePt??baseSize);
  }
  function setStyle(patch:InlineStyle){
    const {from,to,empty}=view.state.selection;
    if(!view.editable)return;
    const tr=closeHistory(view.state.tr);
    if(empty){
      const current=view.state.storedMarks??view.state.selection.$from.marks();
      const prior=format.isInSet(current);
      const style={...prior?.attrs.style,...patch};
      if(!style.familyStyleId)delete style.familyStyleId;
      // Keep the existing document untouched until the next character is typed.
      const next=format.create({id:crypto.randomUUID(),style});
      view.dispatch(tr.setStoredMarks(next.addToSet(current)));view.focus();
      return;
    }
    view.state.doc.nodesBetween(from,to,(node,pos)=>{
      if(!node.isInline||node.type===schema.nodes.br)return;
      let a=Math.max(pos,from),b=Math.min(pos+node.nodeSize,to);
      if(node.isText){
        const ends=[...new Intl.Segmenter('th',{granularity:'grapheme'}).segment(node.text!)].map(g=>pos+g.index).concat(pos+node.nodeSize);
        a=ends.filter(x=>x<=a).at(-1)??a;b=ends.find(x=>x>=b)??b;
      }
      const old=format.isInSet(node.marks)?.attrs;
      const style={...old?.style,...patch};
      if(!style.familyStyleId)delete style.familyStyleId;
      tr.addMark(a,b,format.create({...old,style:Object.keys(style).length?style:null}));
    });
    view.dispatch(tr);view.focus();
  }
  if(paint){
    if(paint.family)paint.family.onchange=()=>setStyle({familyStyleId:paint.family!.value||undefined});
    paint.underline.onmousedown=e=>e.preventDefault();
    paint.underline.onclick=()=>setStyle({underline:paint.underline.getAttribute('aria-pressed')!=='true'});
    paint.color.onchange=()=>setStyle({color:paint.color.value.slice(1).toUpperCase()});
  }
  bold.onmousedown=e=>e.preventDefault();bold.onclick=()=>explainBold?explainBold():setStyle({bold:bold.getAttribute('aria-pressed')!=='true'});
  size.onchange=()=>{if(size.value&&size.reportValidity())setStyle({fontSizePt:size.valueAsNumber});};
  size.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();size.blur();view.focus();}};
  sync();
  function selectField(id:string){
    let found=false;
    view.state.doc.firstChild!.forEach((node,offset)=>{
      if(node.type===schema.nodes.field&&node.attrs.part.id===id){
        view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc,offset+1)));
        found=true;
      }
    });
    if(found)view.focus();
    return found;
  }
  function insertField(key:string,scope:string){
    if(!view.editable||!fields.some(field=>field.key===key&&field.scope===scope))return;
    const state=view.state;
    const style=format.isInSet(state.storedMarks??state.selection.$from.marks())?.attrs.style;
    const part={type:'field-ref',id:crypto.randomUUID(),key,scope};
    const atom=schema.node('field',{part},undefined,marks(undefined,style));
    view.dispatch(closeHistory(state.tr).replaceSelectionWith(atom,false).scrollIntoView());
    view.focus();
  }
  // Styling part of a run can leave both sides with the same source ID.
  // Keep each generated ID across both ProseMirror moves and in-place text changes.
  const generatedRunIds=new WeakMap<PNode,string>();
  let lastGenerated:(PNode|undefined)[]=[];
  return {view,sync,selectField,insertField,changed:()=>!view.state.doc.eq(state.doc),parts:()=>{
      const seen=new Set<string>(),result:Inline[]=[],generated:(PNode|undefined)[]=[];
      view.state.doc.firstChild!.forEach((n,_offset,index)=>{
        const a=format.isInSet(n.marks)?.attrs;
        const part:Inline=n.type===schema.nodes.field?{...n.attrs.part}:n.type===schema.nodes.br?{id:n.attrs.id,type:'line-break'}:{id:a?.id,type:'text',text:n.text!};
        if(!part.id||seen.has(part.id)){
          const prior=lastGenerated[index];
          const previous=generatedRunIds.get(n)??(prior?.sameMarkup(n)?generatedRunIds.get(prior):undefined);
          part.id=previous&&!seen.has(previous)?previous:crypto.randomUUID();
          generatedRunIds.set(n,part.id);
          generated[index]=n;
        }
        seen.add(part.id);
        if(a?.style)part.styleOverride=a.style;else delete part.styleOverride;
        result.push(part);
      });
      lastGenerated=generated;
      return result;
  }};
}
