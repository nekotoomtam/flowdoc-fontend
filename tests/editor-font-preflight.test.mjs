import {strict as assert} from 'node:assert';
import test from 'node:test';
import {build} from 'esbuild';

const bundle=await build({entryPoints:['src/editor-font-preflight.ts'],bundle:true,format:'esm',write:false});
const {checkFonts,fixStyle,fixRun}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const normal={weight:400,style:'normal'},bold={weight:700,style:'normal'},italic={weight:400,style:'italic'};
const font={familyName:'Sarabun',releaseId:'a',version:1,faces:[normal,italic]};
const book={...font,releaseId:'b',version:2,faces:[normal,bold]};
const style=(face,releaseId='a')=>({font:{kind:'library',releaseId,...face},lineHeightPt:18});
const block=(textStyleId,children=[],ref={sectionId:'s',nodeId:'p'})=>({ref,node:{type:'text-block',props:{textStyleId},children}});
const text={type:'text',text:'ราคา'};
const fonts=[font,book];
test('a release with the same family name does not supply a missing weight',()=>{
  const styles={base:style(normal),title:style(bold)};
  const cell=block('title',[text]);
  const before=structuredClone(styles);
  const issue=checkFonts(styles,[block('base'),cell,block('title')],fonts);
  assert.equal(issue.uses,2);
  assert.equal(issue.first.at,cell.ref);
  assert.equal(issue.font,font);
  assert.equal(issue.requested.weight,700);
  const next=fixStyle(styles,'title',font,{...normal,faceId:'not a style'});
  assert.deepEqual(next.title,style(normal));
  assert.equal(next.base,styles.base);
  assert.deepEqual(styles,before);
  assert.equal(checkFonts(next,[cell],fonts),undefined);
  assert.throws(()=>fixStyle(styles,'title',font,bold));
});
test('the catalog checks unused styles and unselected fonts without targeting another block',()=>{
  const styles={base:style(normal),unused:style(bold)};
  const rows=[block('base',[text])];
  const issue=checkFonts(styles,rows,fonts);
  assert.equal(issue.first,undefined);
  assert.equal(issue.styleId,'unused');
  assert.equal(issue.uses,0);
  assert.equal(checkFonts({base:{font:{kind:'unselected'}}},rows,fonts).requested.kind,'unselected');
  assert.equal(checkFonts({base:{fontFamilyKey:'sarabun'}},rows,fonts),undefined);
});
test('inline family keeps weight and slant, repair is confined to the exact run',()=>{
  const styles={base:style(normal),other:style(bold,'b')};
  const parts=[text,{type:'field-ref',key:'price',textStyleId:'other',styleOverride:{familyStyleId:'base',italic:true,underline:true,color:'444444'}}];
  const before=structuredClone(parts);
  const at={sectionId:'a',formatId:'area',nodeId:'cell'};
  const issue=checkFonts(styles,[block('base',parts,at)],fonts);
  assert.deepEqual(issue.first,{at,index:1});
  assert.equal(issue.requested.style,'italic');
  assert.equal(issue.requested.weight,700);
  const after=fixRun(parts,1,italic);
  assert.deepEqual(parts,before);
  assert.equal(after[0],text);
  assert.deepEqual(after[1],{...parts[1],styleOverride:{...parts[1].styleOverride,bold:false}});
  assert.equal(checkFonts(styles,[block('base',after,at)],fonts),undefined);
});
test('retained saved fonts are not blocked merely because the release left the active list',()=>{
  const styles={base:style(normal,'retired')};
  const rows=[block('base',[text])];
  assert.equal(checkFonts(styles,rows,fonts,{status:'ready'}),undefined);
  assert.equal(checkFonts(styles,rows,fonts).uncertain,true);
  assert.equal(checkFonts(styles,rows,fonts,{status:'blocked',issues:[{styleIds:['base'],code:'FONT_RELEASE_NOT_FOUND'}]}).uncertain,false);
});
test('bold is supported only for an exact weight and slant, also in bands',()=>{
  const styles={base:style(normal,'b')};
  const band={...block(undefined,[{...text,styleOverride:{bold:true}}],{sectionId:'s',band:'header',nodeId:'h'}),band:{baseTextStyleId:'base'}};
  assert.equal(checkFonts(styles,[band],fonts),undefined);
  band.node.children[0].styleOverride.italic=true;
  assert.equal(checkFonts(styles,[band],fonts).first.at.band,'header');
});
