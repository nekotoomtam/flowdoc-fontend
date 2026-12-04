import {test} from 'node:test';
import assert from 'node:assert/strict';
import {paperOffsetMap,paperCaretStops,paperCaretLine,recordPaperEdit,advancesPaperEdit,paperFieldShape,paperFieldBox,paperFieldRoom} from '../src/paper-selection.mjs';

test('pending Thai insertions keep their caret at the visible insertion point',()=>{
  const map=paperOffsetMap('ก่อนหลัง','ก่อนก้ก้หลัง');
  assert.deepEqual([4,5,8,10].map(map.toPaper),[4,4,4,6]);
  assert.equal(map.toInput(6),10);
});

test('the caret uses one position per shaped Thai cluster',()=>{
  assert.deepEqual(paperCaretStops({start:0,end:3,clusters:[[0,0,2],[8,0,2],[8,2,3]]},15),[[0,0],[8,2],[15,3]]);
  assert.deepEqual(paperCaretStops({start:0,end:0,blank:true,clusters:[]},10),[[0,0]]);
});

test('a shared wrap offset keeps the chosen side as the Engine moves the line start',()=>{
  const line=(pageIndex,start,end)=>({pageIndex,edit:{start,end}});
  const first=line(0,0,61),second=line(0,61,95),repeated=line(1,0,61);
  assert.equal(paperCaretLine([first,second,repeated],61,0,'before'),first);
  assert.equal(paperCaretLine([first,second,repeated],61,0,'after'),second);
  assert.equal(paperCaretLine([first,second,repeated],61,1,'after'),repeated);
  const updated=[line(0,0,34),line(0,34,61),second];
  assert.equal(paperCaretLine(updated,61,0,'before'),updated[1]);
  assert.equal(paperCaretLine(updated,61,0,'after'),second);
  assert.equal(paperCaretLine(updated,70,0,'before'),second);
});

test('a repeated character inserted in the middle uses the actual edit anchor',()=>{
  const run=recordPaperEdit(undefined,'insertText','dddddd',2,'ddddddd',3);
  const repeated=recordPaperEdit(run,'insertText','ddddddd',3,'dddddddd',4);
  assert.equal(repeated,run);
  assert.ok(advancesPaperEdit(run,'ddddddd','dddddddd'));
  assert.equal(paperOffsetMap('ddddddd','dddddddd',run).toPaper(4),3);
  assert.equal(paperOffsetMap('ddddddd','dddddddd',run).toInput(4),5);
  assert.equal(advancesPaperEdit(run,'dddddddd','ddddddd'),false);
  assert.notEqual(recordPaperEdit(run,'insertText','dddddddd',1,'ddddddddd',2),run);
});

test('a Backspace run can only shrink the prefix before its preserved suffix',()=>{
  const run=recordPaperEdit(undefined,'deleteContentBackward','abcXYZ',3,'abXYZ',2);
  assert.equal(recordPaperEdit(run,'deleteContentBackward','abXYZ',2,'aXYZ',1),run);
  assert.ok(advancesPaperEdit(run,'abXYZ','aXYZ'));
  assert.equal(advancesPaperEdit(run,'aXYZ','abXYZ'),false);
  assert.equal(advancesPaperEdit(run,'abXQZ','aXQZ'),false);
  assert.equal(paperOffsetMap('abXYZ','aXYZ',run).toPaper(1),1);
});

test('a stepped field leaves the neighboring row clear and has no shared border',()=>{
  const shape=paperFieldShape([{xPt:10,yPt:10,widthPt:20,heightPt:10},{xPt:5,yPt:20,widthPt:40,heightPt:10}]);
  assert.equal(shape.fill,'M10 10H30V20H10ZM5 20H45V30H5Z');
  assert.match(shape.outline,/M5 20H10/);
  assert.match(shape.outline,/M30 20H45/);
  assert.doesNotMatch(shape.outline,/M10 20H30/);
});

test('the frame joins wrapped rows across their leading without widening the editable spans',()=>{
  const shape=paperFieldShape([{xPt:20,yPt:10,widthPt:35,heightPt:10},{xPt:10,yPt:22,widthPt:16,heightPt:10}]);
  assert.match(shape.fill,/M20 20H26V22H20Z/);
  assert.doesNotMatch(shape.outline,/M20 20H26/);
  assert.doesNotMatch(shape.outline,/M20 22H26/);
});

test('a wrapped field with free space in its column has one rectangular frame',()=>{
  const lines=[{xPt:10,yPt:10,widthPt:20,heightPt:10},{xPt:10,yPt:22,widthPt:12,heightPt:10}];
  assert.deepEqual(paperFieldBox(lines,[{xPt:8,yPt:34,widthPt:28,heightPt:10}]),{xPt:10,yPt:10,widthPt:20,heightPt:22});
});

test('a rectangular frame never covers adjacent content or jumps across rows',()=>{
  const first={xPt:18,yPt:10,widthPt:20,heightPt:10},next={xPt:10,yPt:22,widthPt:12,heightPt:10};
  assert.equal(paperFieldBox([first,next],[{xPt:4,yPt:10,widthPt:12,heightPt:10}]),undefined);
  assert.equal(paperFieldBox([first,{...next,yPt:49}],[]),undefined);
});

test('a live field uses the empty space inside its measured frame',()=>{
  const field={xPt:12,yPt:24,widthPt:16,heightPt:9};
  const frame={xPt:8,yPt:4,widthPt:100,heightPt:75};
  assert.deepEqual(paperFieldRoom(field,frame,[],99),{xPt:12,yPt:24,widthPt:95,heightPt:54});
});

test('live text stays clear of other ink and images',()=>{
  const field={xPt:12,yPt:24,widthPt:18,heightPt:9};
  const frame={xPt:8,yPt:4,widthPt:100,heightPt:75};
  const right={xPt:50,yPt:25,widthPt:16,heightPt:9};
  const below={xPt:15,yPt:45,widthPt:10,heightPt:5};
  assert.deepEqual(paperFieldRoom(field,frame,[right,below],99),{xPt:12,yPt:24,widthPt:37.5,heightPt:20.5});
  assert.deepEqual(paperFieldRoom(field,undefined,[right,below],99),{xPt:12,yPt:24,widthPt:18,heightPt:20.5});
});

test('an outlined paragraph clips to the inside of its stroke even if the line bounds cross it',()=>{
  const field={xPt:27,yPt:24,widthPt:43,heightPt:11};
  const outline={xPt:27.25,yPt:2,widthPt:286,heightPt:32.75,outline:true};
  assert.deepEqual(paperFieldRoom(field,outline,[],800),{xPt:27.5,yPt:24,widthPt:285.5,heightPt:10.5});
});
