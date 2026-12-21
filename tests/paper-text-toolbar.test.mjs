import {strict as assert} from 'node:assert';
import test from 'node:test';
import {build} from 'esbuild';

const bundle=await build({entryPoints:['src/paper-text-toolbar.ts'],bundle:true,format:'esm',loader:{'.css':'empty'},write:false});
const {textToolbarPlacement:place}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const rect=(top,bottom,left=150,right=550)=>({top,bottom,left,right});
const stage=rect(100,600,8,792);

test('first and last cells use the nearest clear table edge, even with the palette open',()=>{
  const grid=rect(250,370),first=rect(250,310),last=rect(310,370);
  assert.deepEqual(place(stage,450,48,first,first,first,grid),{x:150,y:194,before:true});
  assert.deepEqual(place(stage,450,96,last,last,last,grid),{x:150,y:378,before:false});
  assert.equal(place(stage,450,48,last,last,last,grid,[rect(370,405)]).y,194);
});

test('the tools stay within the visible stage and clear of the current line at either end',()=>{
  for(const [top,bottom] of [[100,144],[260,300],[552,600]]){
    const block=rect(top,bottom,670,1100);
    const {x,y}=place(stage,468,96,block,block,block);
    assert.ok(x>=stage.left&&x+468<=stage.right);
    assert.ok(y>=stage.top&&y+96<=stage.bottom);
    assert.ok(y+96<=top||y>=bottom);
  }
});

test('a tall paragraph protects the selected lines and a full-height selection protects the moving end',()=>{
  const block=rect(40,800),lines=rect(130,330);
  const below=place(stage,450,96,block,lines,rect(300,330));
  assert.ok(below.y>=lines.bottom+64 && below.y+96<=stage.bottom);
  const above=place(stage,450,96,block,rect(350,510),rect(480,510));
  assert.ok(above.y>=stage.top && above.y+96<=350-64);
  for(const head of [rect(112,145),rect(565,590)]){
    const {y}=place(stage,450,96,block,block,head);
    assert.ok(y+96<=head.top||y>=head.bottom);
  }
});

test('a narrow tall selection can leave horizontal space for all commands',()=>{
  const block=rect(30,780,540,660);
  const point=place(stage,420,100,block,block,rect(245,283,560,570));
  assert.ok(point.x>=stage.left && point.x+420<block.left);
});
