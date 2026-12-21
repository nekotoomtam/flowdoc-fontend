import type {Definition, DocNode, Inline, InlineStyle, Ref} from './editor-structure';

export type Face={weight:number;style:string};
export type FontOption={releaseId:string;familyName:string;version:number;faces:Face[]};
type Library=Face & {kind:'library';releaseId:string};
type Selection=Library|{kind:'unselected'};
type Style={font?:Selection};
export type FontReadiness={status:string;issues?:{code:string;styleIds?:string[]}[]};
type Block={ref:Ref;node?:DocNode;band?:{baseTextStyleId?:string}};
type Location={at:Ref;index?:number};
export type FontProblem={
  requested:Selection;
  font?:FontOption;
  styleId?:string;
  first?:Location;
  uses:number;
  uncertain?:boolean;
};
export const matchesFace=(faces:Face[],wanted:Face)=>
  faces.some(face=>face.weight===wanted.weight&&face.style===wanted.style);
export function faceLabel(face:Face){
  if(face.weight!==400&&face.weight!==700)return 'น้ำหนัก '+face.weight+(face.style==='italic'?' เอียง':'');
  const weight=face.weight===700?'ตัวหนา':'ตัวปกติ';
  return weight+(face.style==='italic'?'เอียง':'')+' ('+face.weight+')';
}
export function inlineFace(base:Face,override:InlineStyle):Face{
  return {
    weight:override.bold===undefined?base.weight:override.bold?700:400,
    style:override.italic===undefined?base.style:override.italic?'italic':'normal',
  };
}

// The service checks every named style, even after the last block stopped using it.
// An inline family changes the release only. Weight and slant still come from the base.
export function checkFonts(styles:Definition['styles'],items:Iterable<Block>,fonts:FontOption[],saved?:FontReadiness){
  const releases=new Map(fonts.map(f=>[f.releaseId,f]));
  const missing=new Map<string,FontProblem>();
  const selection=(id:string)=>(styles[id] as Style|undefined)?.font;
  for(const id of Object.keys(styles)){
    const requested=selection(id);
    if(!requested)continue; // legacy built-in fonts
    const font=requested.kind==='library'?releases.get(requested.releaseId):undefined;
    if(requested.kind==='library'){
      if(font&&matchesFace(font.faces,requested))continue;
      // A retained release may still be valid for this revision after retirement.
      if(!font&&saved?.status==='ready')continue;
    }
    const unknown=requested.kind==='library'&&!font&&!saved?.issues?.some(i=>i.styleIds?.includes(id)&&i.code!=='FONT_CHECK_UNAVAILABLE');
    missing.set(id,{styleId:id,requested,font,uses:0,uncertain:unknown});
  }
  let run:FontProblem|undefined;
  for(const {node,ref,band} of items){
    if(!node)continue;
    const baseId=node.props?.textStyleId??band?.baseTextStyleId;
    if(missing.size){
      const seen=new Set<string>();
      const use=(id?:string,index?:number)=>{
        if(!id||seen.has(id))return;
        const problem=missing.get(id);
        if(problem){
          seen.add(id);
          problem.uses++;
          problem.first??={at:ref,index};
        }
      };
      use(node.props?.textStyleId);
      node.children?.forEach((part,i)=>{
        use(part.textStyleId??baseId,i);
        use(part.styleOverride?.familyStyleId,i);
      });
    }
    if(run||!node.children)continue;
    for(let i=0;i<node.children.length;i++){
      const part=node.children[i]!,override=part.styleOverride;
      if(!override||part.type==='line-break'||
        (!override.familyStyleId&&override.bold===undefined&&override.italic===undefined))continue;
      const id=part.textStyleId??baseId;
      if(!id||missing.has(id))continue;
      const base=selection(id);
      if(base?.kind!=='library')continue;
      const family=override.familyStyleId&&selection(override.familyStyleId);
      const releaseId=family&&family.kind==='library'?family.releaseId:base.releaseId;
      const font=releases.get(releaseId);
      const requested:Library={kind:'library',releaseId,...inlineFace(base,override)};
      if(font&&!matchesFace(font.faces,requested)){
        run={requested,font,first:{at:ref,index:i},uses:1};
        if(!missing.size)return run;
        break;
      }
    }
  }
  return [...missing.values()].find(p=>p.first&&!p.uncertain)??run??missing.values().next().value;
}

export function fixStyle(styles:Definition['styles'],id:string,font:FontOption,face:Face){
  if(!styles[id]||!matchesFace(font.faces,face))throw Error('เลือกฟอนต์และน้ำหนักที่มีในคลัง');
  return {...styles,[id]:{...styles[id] as Style,font:{kind:'library',releaseId:font.releaseId,weight:face.weight,style:face.style}}};
}
export function fixRun(parts:Inline[],index:number,face:Face){
  if(!parts[index]?.styleOverride||![400,700].includes(face.weight))throw Error('ตรวจรูปแบบข้อความอีกครั้ง');
  return parts.map((part,i)=>i===index?{...part,styleOverride:{...part.styleOverride,bold:face.weight===700,italic:face.style==='italic'}}:part);
}
