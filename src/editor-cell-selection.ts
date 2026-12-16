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
