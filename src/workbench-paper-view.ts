// Store a reading position in document points. Build and Preview can paginate a
// section differently (for example, when repeated rows expand with real data).
type PaperAnchor = {
  section?:string; label?:string; occurrence:number; index:number;
  leftPt:number; topPt:number; atLeft:boolean; atTop:boolean;
};
export function paperAnchor(view:HTMLElement, sheets:HTMLElement[]):PaperAnchor|undefined {
  if(!view.clientWidth||!sheets.length)return;
  const origin=view.getBoundingClientRect();
  const first=sheets.find(sheet=>sheet.getBoundingClientRect().bottom>origin.top+8)??sheets.at(-1)!;
  const bounds=first.getBoundingClientRect(),unit=bounds.width/Number(first.dataset.widthPt);
  if(!Number.isFinite(unit)||unit<=0)return;
  const section=first.dataset.documentSection,label=first.dataset.sectionLabel;
  const index=sheets.indexOf(first);
  return {section,label,index,occurrence:sheets.slice(0,index).filter(s=>
    section?s.dataset.documentSection===section:label?s.dataset.sectionLabel===label:false).length,
    leftPt:(bounds.left-origin.left)/unit,topPt:(bounds.top-origin.top)/unit,
    atLeft:view.scrollLeft===0,atTop:view.scrollTop===0};
}
export function restorePaperAnchor(view:HTMLElement,sheets:HTMLElement[],anchor:PaperAnchor){
  if(!view.clientWidth||!sheets.length)return false;
  const exact=anchor.section?sheets.filter(s=>s.dataset.documentSection===anchor.section):[];
  const peers=exact.length?exact:anchor.label?sheets.filter(s=>s.dataset.sectionLabel===anchor.label):[];
  const sheet=peers.length?peers[Math.min(anchor.occurrence,peers.length-1)]:sheets[Math.min(anchor.index,sheets.length-1)];
  const bounds=sheet.getBoundingClientRect(),origin=view.getBoundingClientRect();
  const unit=bounds.width/Number(sheet.dataset.widthPt);
  if(!Number.isFinite(unit)||unit<=0)return false;
  view.scrollTo({left:anchor.atLeft?0:view.scrollLeft+bounds.left-origin.left-anchor.leftPt*unit,
    top:anchor.atTop?0:view.scrollTop+bounds.top-origin.top-anchor.topPt*unit,behavior:'instant'});
  return true;
}
