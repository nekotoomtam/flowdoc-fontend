// Commands are registered once. Keep parent table controls out of a child's
// primary actions, even when both are eligible for the layout editor.
export type PropertyCommand =
  | 'text'|'align'|'metrics'|'paper'|'band'|'format'|'binding'|'add-format'
  | 'width'|'row-space'|'row-break'|'cell-padding'|'height'|'stroke'|'before'|'after'
  | 'add-row'|'borders'|'resize-column'|'copy-row'|'choose-column';

export function propertyOrder(type:string,measured=false):PropertyCommand[]{
  switch(type){
    case 'section':return ['paper'];
    case 'table':return measured?['width','row-space','borders','add-row']:['width','borders','add-row'];
    case 'table-row':return ['row-space','row-break','copy-row'];
    case 'table-cell':return ['text'];
    case 'column':return ['resize-column','text'];
    case 'columns':return ['choose-column','format'];
    case 'text-block':return ['height','text','align','metrics'];
    case 'image':return ['align','format'];
    case 'line':return ['stroke','before','after'];
    case 'header':case 'footer':return ['band','format'];
    default:return ['text','binding','add-format','format'];
  }
}

export function columnShares(weights:number[]){
  const total=weights.reduce((a,b)=>a+b,0);
  return weights.map(w=>Number((w/total*100).toFixed(1))+'%');
}
