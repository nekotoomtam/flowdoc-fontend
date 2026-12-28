import type {Definition,DocNode,Fragment} from './editor-structure';

type Grid={sectionId:string;tableId:string;filledGrid?:boolean;recordRows?:string[]};
type Sum={target:string;inputs:string[]};
type Group={sectionId:string;tableId:string;rows:string[];sums:Sum[]};

function literal(node?:DocNode){
  const parts=node?.children;
  if(node?.type==='text-block'&&parts?.every(p=>p.type==='text'))return parts.map(p=>p.text).join('').trim();
}
function amount(nodes:Fragment['nodes'],ids:string[]){
  let sum=0;
  for(const id of ids){
    const value=literal(nodes[id]);
    if(!value||!/^\d+$/.test(value))return;
    sum+=Number(value);
    if(!Number.isSafeInteger(sum))return;
  }
  return sum;
}

// Infer only verified count summaries from the saved import. Never group by
// module name: consecutive groups can carry identical labels.
export function importedCountGroups(saved?:Definition,tables?:Grid[]){
  const groups:Group[]=[];
  for(const {filledGrid,sectionId,tableId,recordRows} of tables??[]){
    if(!filledGrid||!recordRows)continue;
    const nodes=saved?.sections.find(s=>s.id===sectionId)?.source.fragment?.nodes;
    const rows=nodes?.[tableId]?.rowIds;
    if(!nodes||!rows||rows.length!==recordRows.length+1||recordRows.some((r,i)=>rows[i+1]!==r))continue;
    function paragraph(row:string,col:number){
      const cell=nodes![row]?.cellIds?.map(id=>nodes![id]).find(c=>c?.props?.columnIndex===col);
      if(cell?.childIds?.length===1)return nodes![cell.childIds[0]];
    }
    const cols=[2,3,4];
    if(nodes[tableId].columns?.length!==5||cols.map(c=>literal(paragraph(rows[0],c))).join('|')!=='Test Case|Pass|Fail')continue;
    let start=1;
    for(let i=1;i<rows.length;i++){
      const first=nodes[nodes[rows[i]].cellIds?.[0]??''];
      if(first?.props?.colSpan!==2||first.props.columnIndex!==0||literal(paragraph(rows[i],0))!=='รวม')continue;
      const detail=rows.slice(start,i);
      start=i+1;
      if(!detail.length)continue;
      const sums:Sum[]=[];
      for(const col of cols){
        const target=paragraph(rows[i],col);
        const inputs=detail.map(id=>paragraph(id,col)?.id??'');
        const total=amount(nodes,inputs);
        if(total===undefined||target?.children?.length!==1||literal(target)!==String(total))break;
        sums.push({target:target.id,inputs});
      }
      if(sums.length===cols.length)groups.push({sectionId,tableId,rows,sums});
    }
  }
  return groups;
}

// Write the derived text into the same immutable edit as its source, so
// undo, saving, Preview and PDF generation all see one revision.
export function updateImportedCounts(definition:Definition,groups:Group[]){
  let invalid=false;
  for(const {sectionId,tableId,rows,sums} of groups){
    const section=definition.sections.find(s=>s.id===sectionId),fragment=section?.source.fragment;
    const current=fragment?.nodes[tableId]?.rowIds;
    if(!section||!fragment||current?.length!==rows.length||rows.some((id,i)=>current[i]!==id))continue;
    let nodes=fragment.nodes;
    for(const {target,inputs} of sums){
      const node=nodes[target],value=amount(nodes,inputs);
      if(value===undefined||node?.children?.length!==1||node.children[0].type!=='text')invalid=true;
      if(!node?.children?.length||node.children.length!==1||node.children[0].type!=='text')continue;
      const text=value===undefined?'—':String(value);
      if(node.children[0].text===text)continue;
      if(nodes===fragment.nodes)nodes={...nodes};
      nodes[target]={...node,children:[{...node.children[0],text}]};
    }
    if(nodes!==fragment.nodes){
      const updated={...section,source:{...section.source,fragment:{...fragment,nodes}}};
      definition={...definition,sections:definition.sections.map(s=>s===section?updated:s)};
    }
  }
  return {definition,invalid};
}
