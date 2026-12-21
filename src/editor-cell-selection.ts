import {keymap} from 'prosemirror-keymap';
import {TextSelection} from 'prosemirror-state';

// AllSelection includes the paragraph. Replacing it on a native keypress drops
// the run ID and rebuilds the virtual table, moving the cell out of view.
export const windowedCellKeys=keymap({
  'Mod-a':({doc,tr},dispatch,view)=>{
    const paragraph=doc.firstChild;
    if(!view?.editable||view.composing||doc.childCount!==1||
      paragraph?.childCount!==1||!paragraph.firstChild?.isText)return false;
    dispatch?.(tr.setSelection(TextSelection.create(doc,1,1+paragraph.content.size)));
    return true;
  }
});

// Stay within the current table. At either end leave Tab to the browser.
export function adjacentCell<T extends {type:string;children:T[];parent?:T;rowIndex?:number}>(cell:T,back:boolean):T|undefined{
  const row=cell.parent,table=row?.parent;
  if(cell.type!=='table-cell'||row?.type!=='table-row'||table?.type!=='table')return;
  const col=row.children.indexOf(cell),step=back?-1:1;
  if(col<0)return;
  const sibling=row.children[col+step];
  if(sibling?.type==='table-cell')return sibling;
  const index=row.rowIndex!==undefined&&table.children[row.rowIndex]===row?row.rowIndex:table.children.indexOf(row);
  if(index<0)return;
  const next=table.children[index+step];
  if(next?.type!=='table-row')return;
  return back?next.children[next.children.length-1]:next.children.find(c=>c.type==='table-cell');
}
