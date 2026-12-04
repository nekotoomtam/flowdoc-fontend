import './editor-frame-resize.css';

type Handle = 'right' | 'bottom' | 'corner';
type Axis = 'x' | 'y';
type Size = {width?:number; height?:number};
export interface FrameResizeTarget {
  widthPt:number; heightPt:number; minWidthPt:number; minHeightPt:number; maxWidthPt:number;
  content:boolean;
  bandHeightLimitPt?:number;
  combinedBandLimitPt?:number;
  parentLabel?:string;
  parentAction?:{label:string;run():void};
  commit(size:Size):HTMLElement | void;
}
type Options = {target(frame:HTMLElement):FrameResizeTarget | undefined; select(frame:HTMLElement):void};
type Mark = {pos:number; start:number; end:number; element?:Element; edge?:'left'|'right'|'top'|'bottom'};
type Guides = Record<Axis,Mark[]>;
const enterDistance=6, leaveDistance=10;
export const paperFrameSelector='.definition-frame,.definition-outlined-frame';
const frameOwnerSelector='td,[data-kind=column],.definition-band';
const numberFormat=new Intl.NumberFormat('th-TH',{maximumFractionDigits:2});
const pt=(value:number)=>numberFormat.format(value)+' pt';
const boundedSize=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,Math.round(value*100)/100));
type HeightLimit={pt:number;label:string};

function frameHeightLimit(frame:HTMLElement,sheet:HTMLElement,model:FrameResizeTarget):HeightLimit|undefined{
  const band=frame.closest<HTMLElement>('.definition-band'),slot=band?.parentElement;
  const content=band?.querySelector<HTMLElement>(':scope>.definition-band-content');
  const body=sheet.querySelector<HTMLElement>(':scope>.definition-body');
  const scale=sheet.getBoundingClientRect().width/Number(sheet.dataset.widthPt);
  const pageHeight=Number(sheet.dataset.heightPt);
  if(!band||!slot||!content||!body||!Number.isFinite(pageHeight)||!(scale>0))return;

  const footer=band.dataset.band==='footer',name=footer?'ท้ายกระดาษ':'หัวกระดาษ';
  const other=sheet.querySelector<HTMLElement>(':scope>.definition-band-'+(footer?'header':'footer'));
  const height=(node:HTMLElement|null)=>node?node.getBoundingClientRect().height/scale:0;
  const padding=(style:CSSStyleDeclaration)=>(parseFloat(style.paddingTop)+parseFloat(style.paddingBottom))/scale;
  // The sheet's grid stretches its body to fill unused space. Reserve only its authored
  // contents and page padding rather than counting that stretch as occupied.
  const bodyStyle=getComputedStyle(body),bodyTop=body.getBoundingClientRect().top+parseFloat(bodyStyle.paddingTop);
  const bodyBlocks=Array.from(body.children).filter((el):el is HTMLElement=>
    el instanceof HTMLElement && el.getClientRects().length>0 && getComputedStyle(el).position!=='absolute');
  const bodyContent=Math.max(0,...bodyBlocks.map(el=>(el.getBoundingClientRect().bottom-bodyTop+
    parseFloat(getComputedStyle(el).marginBottom))/scale));
  const line=bodyBlocks[0]??content.querySelector<HTMLElement>('.definition-text')??body;
  const lineStyle=getComputedStyle(line);
  const bodyMinimum=Math.max(bodyContent,(parseFloat(lineStyle.lineHeight)||parseFloat(lineStyle.fontSize))/scale);
  const frameHeight=height(frame),restOfBand=Math.max(0,height(content)-frameHeight);
  const remaining=pageHeight-height(other)-padding(bodyStyle)-bodyMinimum-padding(getComputedStyle(slot));
  let cap=remaining-restOfBand,reason=name+' ต้องเว้นที่ให้เนื้อหาหน้า';
  if(model.bandHeightLimitPt!==undefined && model.bandHeightLimitPt-restOfBand<=cap){
    cap=model.bandHeightLimitPt-restOfBand;reason='ความสูงที่กำหนดให้'+name;
  }
  if(model.combinedBandLimitPt!==undefined){
    const sibling=other?.querySelector<HTMLElement>(':scope>.definition-band')??null;
    const activeStyle=getComputedStyle(slot),siblingStyle=other&&getComputedStyle(other);
    const gaps=(parseFloat(footer?activeStyle.paddingTop:activeStyle.paddingBottom)+
      (siblingStyle?parseFloat(footer?siblingStyle.paddingBottom:siblingStyle.paddingTop):0))/scale;
    const combined=model.combinedBandLimitPt-gaps-height(sibling)-restOfBand;
    if(combined<cap){cap=combined;reason='พื้นที่รวมหัวกระดาษและท้ายกระดาษ';}
  }
  // An already full sheet can always keep its existing frame or shrink it.
  return {pt:Math.max(model.minHeightPt,frameHeight,Math.floor(cap*100)/100),label:reason};
}

function landmarks(sheet:HTMLElement, frame:HTMLElement, scale:number, widthLimit:number):Guides {
  const p=sheet.getBoundingClientRect(), f=frame.getBoundingClientRect();
  const marks:Guides={x:[],y:[]};
  const add=(rect:DOMRect, element?:Element, vertical=true)=>{
    for(const edge of ['left','right'] as const)
      marks.x.push({pos:rect[edge]-p.left,start:rect.top-p.top,end:rect.bottom-p.top,element,edge});
    if(vertical)for(const edge of ['top','bottom'] as const)
      marks.y.push({pos:rect[edge]-p.top,start:rect.left-p.left,end:rect.right-p.left,element,edge});
  };
  const objects=sheet.querySelectorAll('.definition-frame,.definition-rule,.definition-image,.definition-text,.definition-table>table,.definition-columns>[data-kind=column],td');
  for(const other of Array.from(objects)){
    if(frame.contains(other))continue;
    const r=other.getBoundingClientRect();
    if(r.width && r.height)add(r,other,!other.contains(frame));
  }
  const parent=frame.closest(frameOwnerSelector)??sheet;
  const area=parent.getBoundingClientRect();
  marks.x.push({pos:f.left-p.left+widthLimit*scale,start:area.top-p.top,end:area.bottom-p.top});
  const body=sheet.querySelector<HTMLElement>(':scope>.definition-body');
  if(body){
    const r=body.getBoundingClientRect(),css=getComputedStyle(body);
    const x=parseFloat(css.paddingLeft),y=parseFloat(css.paddingTop);
    add(new DOMRect(r.left+x,r.top+y,r.width-x-parseFloat(css.paddingRight),r.height-y-parseFloat(css.paddingBottom)));
  }
  add(p);
  // Equivalent alignments commonly occur at a column, a cell and a real object.
  // Lead the eye to the closest distinct object sharing that coordinate.
  for(const axis of ['x','y'] as const){
    const start=axis==='x'?f.top-p.top:f.left-p.left;
    const end=axis==='x'?f.bottom-p.top:f.right-p.left;
    const rank=(m:Mark)=>{
      if(!m.element)return 4;
      if(m.element.contains(frame))return 3;
      if(m.element.matches('td,[data-kind=column]'))return 2;
      return m.start>=start-.5 && m.end<=end+.5 ? 1 : 0;
    };
    const gap=(m:Mark)=>Math.max(0,m.start-end,start-m.end);
    marks[axis].sort((a,b)=>rank(a)-rank(b) || gap(a)-gap(b));
  }
  return marks;
}

function nearest(marks:Mark[],previous:Mark|undefined,pos:number,min:number,max:number):Mark|undefined {
  const valid=(mark:Mark)=>mark.pos>=min-.01 && mark.pos<=max+.01;
  if(previous && valid(previous) && Math.abs(previous.pos-pos)<=leaveDistance)return previous;
  let best:Mark|undefined,distance=enterDistance;
  for(const mark of marks){
    const d=Math.abs(mark.pos-pos);
    if(d<=enterDistance && valid(mark) && (!best || d<distance-.05)){best=mark;distance=d;}
  }
  return best;
}

/** One overlay per authoring paper. Document sizes are committed only on pointer release. */
export function mountFrameResize(paper:HTMLElement,options:Options) {
  const layer=document.createElement('div'),box=document.createElement('div');
  layer.className='frame-resize-layer';box.className='frame-resize-box';
  const makeGuide=(axis:Axis)=>{
    const el=document.createElement('i');el.dataset.frameGuide=axis;el.hidden=true;el.setAttribute('aria-hidden','true');
    layer.append(el);return el;
  };
  const guides={x:makeGuide('x'),y:makeGuide('y')};
  const ownerBox=document.createElement('div'),limit=document.createElement('div');
  const bottomLimit=document.createElement('div');
  bottomLimit.dataset.frameHeightLimit='';bottomLimit.setAttribute('aria-hidden','true');
  ownerBox.dataset.frameOwner='';limit.dataset.frameLimit='';
  ownerBox.setAttribute('aria-hidden','true');limit.setAttribute('aria-hidden','true');
  const hint=document.createElement('div'),hintText=document.createElement('span'),parentButton=document.createElement('button');
  hint.dataset.frameHint='';parentButton.type='button';parentButton.dataset.frameParentAction='';
  hint.append(hintText,parentButton);
  const sizeLabel=document.createElement('output');
  sizeLabel.dataset.frameSize='';sizeLabel.hidden=true;sizeLabel.setAttribute('aria-live','off');
  layer.prepend(ownerBox,limit,bottomLimit);layer.append(box,hint,sizeLabel);
  const handles:HTMLButtonElement[]=[];
  let active:HTMLElement|undefined,sheet:HTMLElement|undefined,owner:HTMLElement|undefined;
  let activeModel:FrameResizeTarget|undefined;
  let activeHeightLimit:HeightLimit|undefined;
  const viewport=paper.closest<HTMLElement>('.definition-viewport')??paper.parentElement!;
  type Gesture={
    handle:Handle;button:HTMLButtonElement;id:number;frame:HTMLElement;model:FrameResizeTarget;scale:number;
    x:number;y:number;width:number;height:number;original:{width:string;height:string;minHeight:string};
    marks:Guides; snapped:Partial<Record<Axis,Mark>>; next:Size;heightLimit?:HeightLimit;
  };
  let drag:Gesture|undefined;
  const observer=new ResizeObserver(()=>refresh());

  function ownerName(){
    if(activeModel?.parentLabel)return activeModel.parentLabel;
    if(owner?.matches('td'))return 'เซลล์';
    if(owner?.matches('[data-kind=column]'))return 'คอลัมน์';
    return 'พื้นที่ของกรอบ';
  }
  function placeLabel(label:HTMLElement,r:DOMRect,p:DOMRect){
    const view=viewport.getBoundingClientRect();
    const left=Math.max(0,view.left,p.left)+3,right=Math.min(window.innerWidth,view.right,p.right)-3;
    const top=Math.max(0,view.top,p.top)+3,bottom=Math.min(window.innerHeight,view.bottom,p.bottom)-3;
    if(r.right<left || r.left>right || r.bottom<top || r.top>bottom || right<=left || bottom<=top){
      label.style.visibility='hidden';return;
    }
    label.style.visibility='';
    label.style.maxWidth=(right-left)+'px';
    const width=label.offsetWidth,height=label.offsetHeight;
    const x=Math.min(right-width,Math.max(left,r.left));
    // Small frames have offset handles that reach farther beyond their corners.
    const clear=layer.dataset.frameMode==='resize'?18:6;
    const above=r.top-height-clear,below=r.bottom+clear;
    const y=above>=top?above:below+height<=bottom?below:Math.max(top,Math.min(bottom-height,r.top));
    label.style.left=(x-p.left)+'px';label.style.top=(y-p.top)+'px';
  }
  function drawBox(){
    if(!active || !sheet || !activeModel || !owner)return;
    const r=active.getBoundingClientRect(),p=sheet.getBoundingClientRect();
    box.style.left=(r.left-p.left)+'px';box.style.top=(r.top-p.top)+'px';
    box.style.width=r.width+'px';box.style.height=r.height+'px';
    box.toggleAttribute('data-small-frame',r.width<36 || r.height<30);
    if(layer.dataset.frameMode==='resize'){
      const area=owner.getBoundingClientRect(),scale=p.width/Number(sheet.dataset.widthPt);
      ownerBox.style.left=(area.left-p.left)+'px';ownerBox.style.top=(area.top-p.top)+'px';
      ownerBox.style.width=area.width+'px';ownerBox.style.height=area.height+'px';
      limit.style.left=(r.left-p.left+activeModel.maxWidthPt*scale)+'px';
      limit.style.top=(area.top-p.top)+'px';limit.style.height=area.height+'px';
      bottomLimit.hidden=!activeHeightLimit;
      if(activeHeightLimit){
        bottomLimit.style.left=(r.left-p.left)+'px';bottomLimit.style.width=r.width+'px';
        bottomLimit.style.top=(r.top-p.top+activeHeightLimit.pt*scale)+'px';
      }
    }
    if(!hint.hidden)placeLabel(hint,r,p);
    if(!sizeLabel.hidden)placeLabel(sizeLabel,r,p);
    return r;
  }
  function hideFeedback(){
    sizeLabel.hidden=true;guides.x.hidden=true;guides.y.hidden=true;
    delete layer.dataset.frameAtLimit;delete sizeLabel.dataset.frameConstraint;hint.hidden=false;
  }
  function finishGesture(keepPointerCapture=false){
    const g=drag;if(!g)return;
    drag=undefined;
    Object.assign(g.frame.style,g.original);
    if(!keepPointerCapture && g.button.hasPointerCapture(g.id))g.button.releasePointerCapture(g.id);
    hideFeedback();drawBox();
  }
  function close(){
    finishGesture();
    active?.removeAttribute('data-frame-resizing');
    observer.disconnect();layer.remove();active=undefined;sheet=undefined;owner=undefined;activeModel=undefined;activeHeightLimit=undefined;
  }
  function refresh(){
    if(!active)return;
    if(!active.isConnected || !active.getClientRects().length ||
      !active.querySelector(':scope>.definition-frame-hit[aria-current=true]')){
      close();return;
    }
    if(!drag){
      activeModel=options.target(active);
      if(!activeModel){close();return;}
      if(sheet&&layer.dataset.frameMode==='resize')activeHeightLimit=frameHeightLimit(active,sheet,activeModel);
      updateHint(activeModel);
    }
    drawBox();
  }
  function updateHint(model:FrameResizeTarget){
    const resizing=layer.dataset.frameMode==='resize';
    const frameName=model.content?'กรอบข้อความ':'กรอบขนาดคงที่';
    let description=frameName+' · ดับเบิลคลิกขอบเพื่อปรับขนาด';
    if(resizing && active && owner && sheet){
      const rect=active.getBoundingClientRect(),scale=sheet.getBoundingClientRect().width/Number(sheet.dataset.widthPt);
      const width=rect.width/scale,ownerStyle=getComputedStyle(owner);
      const innerRight=owner.getBoundingClientRect().right-parseFloat(ownerStyle.paddingRight)-parseFloat(ownerStyle.borderRightWidth);
      const remaining=Math.max(0,Math.min(model.maxWidthPt-width,(innerRight-rect.right)/scale));
      const tolerance=.85/scale;
      const canShrink=width>model.minWidthPt+tolerance;
      const full='เต็ม'+ownerName()+' ('+pt(model.maxWidthPt)+')';
      const across=remaining<=tolerance?(canShrink?full+' · ลากขอบขวาไปซ้ายเพื่อย่อ':full+' · กว้างขั้นต่ำแล้ว'):
        ownerName()+' · '+(canShrink?'ย่อซ้ายได้ · ':'')+'ขยายขวาได้อีก '+pt(remaining);
      const low=rect.height/scale<=model.minHeightPt+tolerance;
      const space=activeHeightLimit?activeHeightLimit.pt-rect.height/scale:Infinity;
      const down=space<=tolerance?'ขอบล่างถึงขีดจำกัด · '+activeHeightLimit!.label:
        (Number.isFinite(space)?'ขยายลงได้อีก '+pt(space):low?'ขอบล่างขยายลงได้':'ขอบล่าง ↕')+
        (model.content?' · ย่อได้ถึงเนื้อหา':'');
      description=across+' · '+down;
    }
    hintText.textContent=description;
    parentButton.hidden=!resizing||!model.parentAction;
    parentButton.textContent=model.parentAction?.label??'';
  }
  parentButton.onclick=event=>{
    event.preventDefault();event.stopPropagation();
    const action=active&&options.target(active)?.parentAction;
    if(action){close();action.run();}
  };
  function attach(frame:HTMLElement,resizing:boolean){
    close();
    const page=frame.closest<HTMLElement>('.definition-sheet');
    const model=options.target(frame);
    if(!page || !paper.contains(frame) || !model)return;
    active=frame;sheet=page;activeModel=model;
    owner=frame.closest<HTMLElement>(frameOwnerSelector)??page;
    active.toggleAttribute('data-frame-resizing',resizing);
    layer.dataset.frameMode=resizing?'resize':'selected';
    if(resizing)activeHeightLimit=frameHeightLimit(frame,page,model);
    ownerBox.hidden=limit.hidden=bottomLimit.hidden=!resizing;
    box.replaceChildren(...(resizing?handles:[]));
    hideFeedback();updateHint(model);
    sheet.append(layer);drawBox();observer.observe(active);observer.observe(sheet);observer.observe(owner);observer.observe(viewport);
  }
  function open(frame:HTMLElement){
    if(!options.target(frame))return;
    options.select(frame);attach(frame,true);
    if(active)box.querySelector<HTMLButtonElement>('[data-frame-resize=right]')?.focus({preventScroll:true});
  }
  function stillAligned(axis:Axis,mark:Mark,r:DOMRect,p:DOMRect){
    const x=axis==='x',pos=x?r.right:r.bottom;
    return Math.abs(mark.pos+(x?p.left:p.top)-pos)<=.75 &&
      (!mark.element || !mark.edge || Math.abs(mark.element.getBoundingClientRect()[mark.edge]-pos)<=.75);
  }
  function showGuide(axis:Axis,mark:Mark|undefined,r:DOMRect,p:DOMRect){
    const guide=guides[axis];guide.hidden=true;
    if(!mark || !stillAligned(axis,mark,r,p))return;
    const x=axis==='x',pos=(x?r.right-p.left:r.bottom-p.top);
    const peer=mark.element?.getBoundingClientRect();
    const start=peer?(x?peer.top-p.top:peer.left-p.left):mark.start;
    const end=peer?(x?peer.bottom-p.top:peer.right-p.left):mark.end;
    const a=x?r.top-p.top:r.left-p.left,b=x?r.bottom-p.top:r.right-p.left;
    const from=Math.max(0,Math.min(start,a)-3),to=Math.min(x?p.height:p.width,Math.max(end,b)+3);
    const tick=end<=a?end:start>=b?start:Math.abs(start-a)>Math.abs(end-b)?start:end;
    guide.style.left=(x?pos:from)+'px';guide.style.top=(x?from:pos)+'px';
    guide.style.setProperty('--guide-peer',(tick-from)+'px');
    if(x)guide.style.height=(to-from)+'px';else guide.style.width=(to-from)+'px';
    guide.hidden=false;
  }
  function start(e:PointerEvent,button:HTMLButtonElement,handle:Handle){
    if(!active || !sheet || drag || e.button!==0 || !e.isPrimary)return;
    const model=options.target(active);if(!model){close();return;}
    const p=sheet.getBoundingClientRect(),r=active.getBoundingClientRect(),scale=p.width/Number(sheet.dataset.widthPt);
    if(!Number.isFinite(scale) || scale<=0)return;
    e.preventDefault();e.stopPropagation();button.focus({preventScroll:true});button.setPointerCapture(e.pointerId);
    const {width,height,minHeight}=active.style;
    drag={handle,button,id:e.pointerId,frame:active,model,scale,x:e.clientX-p.left,y:e.clientY-p.top,width:r.width/scale,height:r.height/scale,
      original:{width,height,minHeight},marks:landmarks(sheet,active,scale,model.maxWidthPt),snapped:{},next:{},
      heightLimit:frameHeightLimit(active,sheet,model)};
    activeHeightLimit=drag.heightLimit;
  }
  function move(e:PointerEvent){
    const g=drag;if(!g || g.id!==e.pointerId || !sheet)return;
    const p=sheet.getBoundingClientRect(),r=g.frame.getBoundingClientRect();
    if(Math.abs(p.width/Number(sheet.dataset.widthPt)-g.scale)>.001){finishGesture();return;}
    const dx=e.clientX-p.left-g.x,dy=e.clientY-p.top-g.y;
    const change=(axis:Axis,delta:number,initial:number,min:number,max:number,allowSnap:boolean)=>{
      if(Math.abs(delta)<.35){delete g.snapped[axis];return;}
      const origin=axis==='x'?r.left-p.left:r.top-p.top,raw=origin+initial*g.scale+delta;
      const snap=allowSnap?nearest(g.marks[axis],g.snapped[axis],raw,origin+min*g.scale,origin+max*g.scale):undefined;
      g.snapped[axis]=snap;
      const value=boundedSize(((snap?.pos??raw)-origin)/g.scale,min,max);
      return Math.abs(value-initial)*g.scale>.05?value:undefined;
    };
    const points=(value:number)=>'calc('+value+' * var(--sheet-pt))';
    const preview=(snapX:boolean,snapY:boolean)=>{
      const width=g.handle!=='bottom'?change('x',dx,g.width,g.model.minWidthPt,g.model.maxWidthPt,snapX):undefined;
      const height=g.handle!=='right'?change('y',dy,g.height,g.model.minHeightPt,g.heightLimit?.pt??Infinity,snapY):undefined;
      g.next={};
      if(width!==undefined){g.frame.style.width=points(width);g.next.width=width;}
      else g.frame.style.width=g.original.width;
      const heightProp=g.model.content?'minHeight':'height';
      if(height!==undefined){g.frame.style[heightProp]=points(height);g.next.height=height;}
      else g.frame.style[heightProp]=g.original[heightProp];
      return drawBox();
    };
    let current=preview(true,true);if(!current)return;
    // A neighbour can move with the edited frame. Content can also enforce a taller minimum.
    // In either case release the tentative snap so the pointer can travel freely.
    const snapX=!g.snapped.x || stillAligned('x',g.snapped.x,current,p);
    const snapY=!g.snapped.y || stillAligned('y',g.snapped.y,current,p);
    if(!snapX || !snapY){current=preview(snapX,snapY);if(!current)return;}
    showGuide('x',g.snapped.x,current,p);showGuide('y',g.snapped.y,current,p);
    const width=current.width/g.scale,height=current.height/g.scale;
    const limits:string[]=[],feedback=[numberFormat.format(width)+' × '+pt(height)];
    if(g.handle!=='bottom'){
      const requested=g.width+dx/g.scale;
      if(requested>=g.model.maxWidthPt-.01 || g.next.width===g.model.maxWidthPt){
        limits.push('max-width');feedback.push('เต็มความกว้าง'+ownerName()+' '+pt(g.model.maxWidthPt));
      }else if(requested<=g.model.minWidthPt+.01){
        limits.push('min-width');
        feedback.push('กว้างขั้นต่ำ '+pt(g.model.minWidthPt)+(g.model.content?' เพื่อให้ข้อความในกรอบแสดงได้':' ตามขอบและระยะด้านใน'));
      }else feedback.push('กว้าง '+numberFormat.format(g.model.minWidthPt)+'–'+pt(g.model.maxWidthPt));
    }
    if(g.handle!=='right'){
      const requested=g.height+dy/g.scale;
      if(g.heightLimit && requested>=g.heightLimit.pt-.01){
        limits.push('max-height');feedback.push('สูงได้ถึง '+pt(g.heightLimit.pt)+' · '+g.heightLimit.label);
      }else if(g.model.content && height>Math.max(g.model.minHeightPt,requested)+.25){
        limits.push('content');feedback.push('เนื้อหาต้องใช้ความสูง '+pt(height));
      }else if(requested<=g.model.minHeightPt+.01){
        limits.push('min-height');feedback.push('สูงขั้นต่ำ '+pt(g.model.minHeightPt)+' ตามขอบและระยะด้านใน');
      }else if(g.model.content)feedback.push('ตั้งความสูงขั้นต่ำ '+pt(g.next.height??g.model.heightPt));
      else feedback.push('สูงขั้นต่ำ '+pt(g.model.minHeightPt));
    }
    if(limits.length){layer.dataset.frameAtLimit=limits.join(' ');sizeLabel.dataset.frameConstraint=limits.join(' ');}
    else{delete layer.dataset.frameAtLimit;delete sizeLabel.dataset.frameConstraint;}
    sizeLabel.textContent=feedback.join(' · ');hint.hidden=true;sizeLabel.hidden=false;
    placeLabel(sizeLabel,current,p);
  }
  function commit(frame:HTMLElement,change:Size,button:HTMLButtonElement){
    const model=options.target(frame);
    if(!model){close();return;}
    const replacement=model.commit(change);
    if(replacement?.isConnected){attach(replacement,true);if(active)button.focus({preventScroll:true});}
    else refresh();
  }
  function release(e:PointerEvent){
    const g=drag;if(!g || g.id!==e.pointerId)return;
    move(e);if(!drag)return;
    const change=g.next;
    finishGesture();
    if(change.width!==undefined || change.height!==undefined)commit(g.frame,change,g.button);
  }
  const labels={right:'ปรับความกว้างกรอบ',bottom:'ปรับความสูงกรอบ',corner:'ปรับความกว้างและความสูงกรอบ'};
  for(const handle of ['right','bottom','corner'] as const){
    const button=document.createElement('button');
    button.type='button';button.dataset.frameResize=handle;button.title=labels[handle];
    button.setAttribute('aria-label',labels[handle]);handles.push(button);
    button.onpointerdown=e=>start(e,button,handle);
    button.onpointermove=move;button.onpointerup=release;
    button.onpointercancel=button.onlostpointercapture=e=>{if(drag?.id===e.pointerId)finishGesture();};
    button.onclick=e=>e.stopPropagation();
    button.onkeydown=e=>{
      if(!active || !sheet || drag || e.altKey || e.ctrlKey || e.metaKey)return;
      const model=options.target(active);if(!model)return;
      const delta=e.shiftKey?10:1,change:Size={};
      if(handle!=='bottom' && (e.key==='ArrowRight'||e.key==='ArrowLeft')){
        const scale=sheet.getBoundingClientRect().width/Number(sheet.dataset.widthPt);
        if(!Number.isFinite(scale)||scale<=0)return;
        const measured=active.getBoundingClientRect().width/scale;
        // Preserve exact authored increments when the visible difference is just pixel rounding.
        const width=Math.abs(measured-model.widthPt)*scale<.85?model.widthPt:measured;
        change.width=boundedSize(width+(e.key==='ArrowRight'?delta:-delta),model.minWidthPt,model.maxWidthPt);
      }
      else if(handle!=='right' && (e.key==='ArrowUp'||e.key==='ArrowDown')){
        const scale=sheet.getBoundingClientRect().width/Number(sheet.dataset.widthPt);
        if(!Number.isFinite(scale)||scale<=0)return;
        const measured=active.getBoundingClientRect().height/scale;
        const height=Math.abs(measured-model.heightPt)*scale<.85?model.heightPt:measured;
        const maximum=frameHeightLimit(active,sheet,model)?.pt??Infinity;
        change.height=boundedSize(height+(e.key==='ArrowDown'?delta:-delta),model.minHeightPt,maximum);
      }
      else return;
      e.preventDefault();e.stopPropagation();
      if(change.width===model.widthPt || change.height===model.heightPt)return;
      commit(active,change,button);
    };
  }
  function frameAtPointer(event:MouseEvent){
    const hit=event.target;
    if(event.button!==0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        !(hit instanceof Element) || hit.closest('.frame-resize-layer'))return;
    const page=hit.closest('.definition-sheet');
    if(!page||!paper.contains(page))return;
    // Content and other controls keep their own click, including editing a live paragraph.
    if(hit.closest('button:not(.definition-frame-hit),input,textarea,select,a,[data-author-inline="field-ref"],[contenteditable=true],.ProseMirror'))return;
    const direct=hit.closest<HTMLElement>(paperFrameSelector);
    const {clientX:x,clientY:y}=event;
    const nearRim=(rect:DOMRect)=>{
      const halo=3;
      return x>=rect.left-halo && x<=rect.right+halo && y>=rect.top-halo && y<=rect.bottom+halo &&
        Math.min(Math.abs(x-rect.left),Math.abs(x-rect.right),Math.abs(y-rect.top),Math.abs(y-rect.bottom))<=halo;
    };
    const text=hit.closest('[data-author-inline="text"],p');
    if(text?.textContent?.trim()){
      const walker=document.createTreeWalker(text,NodeFilter.SHOW_TEXT),range=document.createRange();
      for(let node=walker.nextNode();node;node=walker.nextNode()){
        if(!node.textContent?.trim())continue;
        range.selectNodeContents(node);
        if(Array.from(range.getClientRects()).some(r=>x>=r.left && x<r.right && y>=r.top && y<r.bottom))return;
      }
    }
    if(direct && options.target(direct))return direct;
    // An outline is painted outside its layout box. A click on its line can hit the adjoining cell.
    for(const frame of Array.from(page.querySelectorAll<HTMLElement>(paperFrameSelector))){
      if(nearRim(frame.getBoundingClientRect())&&options.target(frame))return frame;
    }
  }
  paper.addEventListener('mousedown',event=>{
    if(!frameAtPointer(event))return;
    event.preventDefault();event.stopPropagation();
  },true);
  function choose(frame:HTMLElement){
    if(!options.target(frame))return;
    options.select(frame);attach(frame,false);
    if(active)frame.querySelector<HTMLButtonElement>(':scope>.definition-frame-hit')?.focus({preventScroll:true});
  }
  const pickFrame=(event:MouseEvent)=>{
    if(!event.detail)return;
    const frame=frameAtPointer(event);
    if(!frame)return;
    event.preventDefault();event.stopPropagation();
    if(event.type==='dblclick')open(frame);
    else if(active!==frame)choose(frame);
  };
  paper.addEventListener('click',pickFrame,true);
  paper.addEventListener('dblclick',pickFrame,true);
  paper.addEventListener('keydown',event=>{
    if(event.key!=='Enter' || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
      !(event.target instanceof Element) || !event.target.matches('.definition-frame-hit'))return;
    const frame=event.target.closest<HTMLElement>(paperFrameSelector);
    if(!frame||!options.target(frame))return;
    event.preventDefault();event.stopPropagation();open(frame);
  },true);
  document.addEventListener('pointerdown',e=>{
    if(!active || !(e.target instanceof Element) || layer.contains(e.target))return;
    if(frameAtPointer(e)===active)return;
    close();
  },true);
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||e.isComposing||!active)return;
    e.preventDefault();e.stopImmediatePropagation();
    // Pointer-up and its synthesized click must still belong to this handle,
    // even when releasing over another cell after the original size is restored.
    if(drag){finishGesture(true);return;}
    const frame=active,hit=frame.querySelector<HTMLButtonElement>(':scope>.definition-frame-hit');
    if(layer.dataset.frameMode==='resize')attach(frame,false);else close();
    hit?.focus({preventScroll:true});
  },true);
  window.addEventListener('blur',()=>finishGesture());
  document.addEventListener('scroll',()=>{if(active)drawBox();},{capture:true,passive:true});
  return {open,choose,close,refresh};
}
