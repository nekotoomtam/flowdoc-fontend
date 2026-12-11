import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium,expect} from '@playwright/test';

const base=process.env.FLOWDOC_PHASE1_URL;
const evidence=process.env.FLOWDOC_DELIVERY_EVIDENCE;
const login=process.env.FLOWDOC_QA_USER;
const password=process.env.FLOWDOC_QA_PASSWORD;
assert.ok(base&&login&&password,'Set the loopback QA URL and test account');
assert.equal(new URL(base).hostname,'127.0.0.1');
const baseline=process.argv.includes('--baseline');
if(evidence)await mkdir(evidence,{recursive:true});
const browser=await chromium.launch({channel:'msedge'});
const page=await browser.newPage({viewport:{width:1536,height:960}});
page.setDefaultTimeout(6500);
const id=name=>page.locator('#'+name);
const button=name=>page.getByRole('button',{name,exact:true});
const textBox=()=>page.getByRole('textbox',{name:'ข้อความในย่อหน้า',exact:true});
const value=key=>id('trial-form').locator('[data-variable-key="'+key+'"]');
const field=(key,scope='global')=>id('variables').locator('.scope[data-scope='+scope+'] [data-variable-path="'+key+'"]');
const printRuns=id('preview-paper').locator('svg g[aria-label]');
const printText=()=>printRuns.evaluateAll(runs=>runs.map(run=>run.getAttribute('aria-label')).join(' '));
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
const photo=name=>evidence&&page.screenshot({path:join(evidence,name+'.png')});
const observed=[];
async function showVariables(){
  const panel=id('variable-panel');
  if(!await panel.isVisible())await id('build-panels').locator('[data-panel=properties]').click();
  if(await panel.getAttribute('open')===null)await panel.locator(':scope > summary').click();
}
const group=scope=>id('variables').locator('.scope[data-scope="'+scope+'"]').first();
async function declare(key,scope='global'){
  await showVariables();
  await group(scope).getByRole('button',{name:'+ ประกาศตัวแปร'}).click();
  await page.getByRole('dialog').getByRole('textbox',{name:'ชื่อตัวแปร'}).fill(key);
  await button('ยืนยัน').click();
}
async function removeDeclaration(key){
  await showVariables();
  await group('global').getByRole('button',{name:'แก้ไข / ลบตัวแปร'}).click();
  const dialog=id('visual-definition-dialog');
  const keys=dialog.locator('[data-visual-key]');
  const index=await keys.evaluateAll((nodes,key)=>nodes.findIndex(node=>node.value===key),key);
  assert.ok(index>=0,'Missing field '+key);
  const row=keys.nth(index).locator('xpath=ancestor::details[@data-visual-row][1]');
  await row.locator(':scope > summary').click();
  await row.locator('[data-visual-remove]').first().click();
  await dialog.getByRole('button',{name:'ใช้กับโครงเอกสาร'}).click();
  await expect(dialog).toBeHidden();
}
async function insertExisting(key){
  await page.getByRole('combobox',{name:'แทรกตัวแปรตรงเคอร์เซอร์'}).selectOption(key);
  await expect(textBox()).toContainText('{{'+key+'}}');
}

const done=(id,details)=>{observed.push(id);console.log(id,details);};
async function stage(name){
  await page.goto(base+'/library.html?phase1=1');
  await button('สร้างโครงเอกสาร').click();
  await id('new-document-form').locator('[name=name]').fill(name);
  await button('เริ่มวางโครงบนกระดาษ').click();
  await id('paper').getByText('กระดาษเปล่า',{exact:true}).waitFor();
}
async function edit(source){
  await source.click();
  if(!await textBox().isVisible())await id('paper-actions').getByRole('button',{name:'แก้ข้อความ',exact:true}).first().click();
  await textBox().waitFor();
}
async function replaceText(value){
  await page.keyboard.press('Control+a');
  await page.keyboard.insertText(value);
}
async function insert(key,type='string',scope='global'){
  const picker=page.getByRole('combobox',{name:'แทรกตัวแปรตรงเคอร์เซอร์'});
  await picker.selectOption(':new');
  const dialog=page.getByRole('dialog',{name:'สร้างตัวแปรแล้วแทรกตรงเคอร์เซอร์'});
  await dialog.getByRole('textbox',{name:'ชื่อตัวแปร'}).fill(key);
  await dialog.getByRole('combobox',{name:'ชนิด'}).selectOption(type);
  if(scope!=='global')await dialog.getByRole('combobox',{name:'ขอบเขต'}).selectOption(scope);
  await dialog.getByRole('button',{name:'ยืนยัน',exact:true}).click();
  await expect(textBox()).toContainText('{{'+key+'}}');
}
const close=()=>button('ปิดเครื่องมือข้อความ').click();
async function addTextFromSection(){
  await id('paper').getByRole('button',{name:'เนื้อหาเอกสาร · A4',exact:true}).first().click();
  if(!await id('paper-actions').isVisible())await id('build-panels').locator('[data-panel=properties]').click();
  await id('paper-actions').locator('summary').filter({hasText:'+ เพิ่ม'}).click();
  await id('paper-actions').getByRole('button',{name:'+ เพิ่มองค์ประกอบ',exact:true}).click();
  await button('ยืนยัน').click();
  await edit(id('paper').getByRole('button',{name:'แก้ข้อความ ข้อความใหม่',exact:true}).last());
}
async function save(){
  await id('save-structure').click();
  await expect(id('save-structure')).toBeDisabled({timeout:20000});
  await expect(id('preview-tab')).toBeEnabled({timeout:20000});
}
async function preview(){
  await id('preview-tab').click();
  await id('preview-paper').locator('.preview-page-sheet').first().waitFor({timeout:20000});
}
const long='ศูนย์กระจายสินค้าทดลอง สาขาบางนา อาคารรับสินค้าฝั่งตะวันออก ชั้นสอง จุดตรวจรับสำหรับรายการพิเศษ';
const short='คลังสินค้าทดสอบ บางนา';
try{
  const auth=await page.request.post(base+'/login',{headers:{origin:base},data:{login,password}});
  assert.ok(auth.ok(),'QA login failed');
  await stage('UX QA · ใบส่งของ · '+Date.now());
  await button('+ เพิ่มข้อความ').click();
  await edit(id('paper').getByRole('button',{name:'แก้ข้อความ ข้อความใหม่'}));
  await replaceText('DELIVERY NOTE / ใบส่งของ');
  await close();

  if(baseline){
    await id('tree').locator('button[data-ref]').first().click();
    await id('paper-actions').locator('summary').filter({hasText:'+ เพิ่ม'}).click();
    await id('paper-actions').getByRole('button',{name:'+ เพิ่มองค์ประกอบ'}).click();
    await page.getByLabel('ชนิดองค์ประกอบ').selectOption('table');
    await button('ยืนยัน').click();
  }else{
    await id('paper-actions').getByRole('button',{name:'เพิ่มสองคอลัมน์ด้านล่าง'}).click();
    const geometry=await id('paper').locator('table').first().evaluate(table=>{
      const row=table.rows[0];
      const block=table.closest('.definition-sheet').querySelector('.definition-body');
      const box=block.getBoundingClientRect(),style=getComputedStyle(block);
      const available=box.width-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
      return {available,width:table.getBoundingClientRect().width,cells:[...row.cells].map(cell=>cell.getBoundingClientRect().width)};
    });
    assert.ok(geometry.width>geometry.available*.96,JSON.stringify(geometry));
    assert.ok(Math.abs(geometry.cells[0]-geometry.cells[1])<2,JSON.stringify(geometry));
    done('B1','Two cells inserted below the heading and span content width');
    await photo('delivery-qa-B1');
  }
  const cell=i=>id('paper').locator('td').nth(i);
  for(const [i,label,key] of [[0,'เลขที่ ','delivery_no'],[1,'ผู้รับ ','recipient']]){
    await edit(cell(i).getByRole('button',{name:'แก้ข้อความ ข้อความใหม่'}));
    await replaceText(label);
    await page.keyboard.press('End');
    await insert(key);
    await close();
  }

  await addTextFromSection();
  await replaceText('จำนวนหีบห่อ ');
  await page.keyboard.press('End');
  await insert('packages','number');
  assert.match(await textBox().textContent(),/^จำนวนหีบห่อ +\{\{packages\}\}$/);
  await close();
  await save();
  const draftUrl=page.url();
  if(baseline&&evidence)await writeFile(join(evidence,'delivery-baseline-draft.txt'),new URL(draftUrl).pathname+new URL(draftUrl).search);
  await preview();
  await value('delivery_no').fill('DN-DEMO-001');
  await value('packages').fill('0');
  await value('recipient').fill(short);
  await id('preview-print-layout').click();
  await expect.poll(printText,{timeout:25000}).toMatch(/คลังสินค้า\s*ทดสอบ/);
  if(!baseline)await photo('delivery-qa-B2-short');
  await value('recipient').fill(long);
  await expect.poll(printText,{timeout:25000}).toMatch(/รายการพิเศษ/);
  await expect.poll(printText,{timeout:25000}).toMatch(/จำนวนหีบห่อ\s*0/);
  done('D1','Selected placeholder via keyboard, replaced it and inserted number at End. Printed view shows only the new label and 0');
  if(!baseline){
    const ink=await printRuns.evaluateAll(runs=>runs.map(run=>{
      const b=run.getBoundingClientRect();
      return {text:run.getAttribute('aria-label'),left:b.left,right:b.right,top:b.top,bottom:b.bottom};
    }));
    const recipient=ink.findIndex(run=>run.text.includes('ศูนย์'));
    const packages=ink.findIndex(run=>run.text.includes('จำนวนหีบห่อ'));
    const note=ink.find(run=>run.text.includes('DN-DEMO-001'));
    assert.ok(note&&recipient>=0&&packages>recipient,JSON.stringify(ink));
    const lines=ink.slice(recipient,packages);
    assert.ok(lines.length>1&&lines.every(line=>line.left>note.right&&line.bottom<ink[packages].top),JSON.stringify(ink));
    done('B2',lines.length+' recipient runs wrapped within the right column before the next row');
    await photo('delivery-qa-B2-long');
    if(evidence){
      await id('trial-export').locator(':scope > summary').click();
      const download=page.waitForEvent('download',{timeout:25000});
      await button('ดาวน์โหลด PDF').click();
      await (await download).saveAs(join(evidence,'delivery-qa-printed.pdf'));
      done('PDF download','Downloaded the long-name and zero case from the candidate');
    }
  }
  await photo('delivery-qa-A1-before');
  await id('define-tab').click();
  await edit(cell(1).getByRole('button',{name:'แก้ข้อความ ผู้รับ',exact:true}));
  await page.keyboard.press('Home');
  await page.keyboard.insertText('ชื่อ');
  await close();
  await save();
  await preview();
  await expect(value('recipient')).toHaveValue(baseline?'':long);
  await expect(value('delivery_no')).toHaveValue(baseline?'':'DN-DEMO-001');
  await expect(value('packages')).toHaveValue(baseline?'':'0');
  if(baseline){
    done('A1 baseline','All three fields reset');
    await photo('delivery-qa-A1-baseline');
  }else{
    await id('preview-print-layout').click();
    await expect.poll(printText,{timeout:25000}).toMatch(/จำนวนหีบห่อ\s*0/);
    await expect.poll(printText).toMatch(/ชื่อผู้รับ/);
    done('A1','All fields retained through save, including 0, and preview displays changed label');
    await photo('delivery-qa-A1-after');
    await id('preview-edit-layout').click();
    await value('recipient').fill('');
    await value('packages').fill('12');
    await page.getByRole('button',{name:'พิมพ์ค่า recipient',exact:true}).click({timeout:20000});
    await page.getByRole('textbox',{name:/พิมพ์บนกระดาษ/}).fill(short);
    await value('packages').click();
    await expect(value('recipient')).toHaveValue(short);
    await id('define-tab').click();
    await edit(cell(1).getByRole('button',{name:'แก้ข้อความ ชื่อผู้รับ',exact:true}));
    await page.keyboard.press('Home');
    await page.keyboard.insertText('ถึง ');
    await close();
    await save();
    await preview();
    await expect(value('delivery_no')).toHaveValue('DN-DEMO-001');
    await expect(value('recipient')).toHaveValue(short);
    await expect(value('packages')).toHaveValue('12');
    done('A2','Latest paper and form edits retained across another save');
    await id('define-tab').click();
    const widths=()=>id('paper').locator('table col').evaluateAll(cols=>cols.map(col=>col.getBoundingClientRect().width));
    const originalWidths=await widths();
    await id('paper').getByRole('button',{name:'เลือกตาราง 1',exact:true}).click();
    await id('paper-actions').getByRole('button',{name:'ความกว้างคอลัมน์',exact:true}).first().click();
    await page.getByRole('dialog').getByLabel('ความกว้าง (pt)').fill('225');
    await button('ยืนยัน').click();
    await expect.poll(async()=>(await widths())[0]).toBeLessThan(originalWidths[0]);
    const changedWidths=await widths();
    await save();
    await page.reload();
    await expect.poll(widths).toEqual(changedWidths);
    await preview();
    await value('delivery_no').fill('DN-DEMO-001');
    await value('recipient').fill(short);
    await value('packages').fill('12');
    await id('preview-print-layout').click();
    await expect.poll(printText,{timeout:25000}).toMatch(/DN-DEMO-001/);
    done('B3','Adjusted column survives save/reload and renders in PDF view');
    await id('define-tab').click();
    await declare('temporary_note');
    await save();
    await preview();
    await value('temporary_note').fill('จะลบฟิลด์นี้');
    await id('define-tab').click();
    await removeDeclaration('temporary_note');
    await save();
    await preview();
    await expect(value('temporary_note')).toHaveCount(0);
    await expect(value('recipient')).toHaveValue(short);
    await id('define-tab').click();
    await declare('new_note');
    await save();
    await preview();
    await expect(value('recipient')).toHaveValue(short);
    await expect(value('new_note')).toHaveValue('');
    await expect(value('temporary_note')).toHaveCount(0);
    done('A3','Old values retained, added field blank, removed field absent');
    await page.goto(draftUrl);
    await expect(cell(1)).toContainText('ถึง ชื่อผู้รับ');
    await expect(id('preview-tab')).toBeEnabled();
    await preview();
    await expect(value('recipient')).toHaveValue('');
    done('reload','Structure survives reload. Trial values are scoped to editor session');
    await id('define-tab').click();
    await showVariables();
    await expect(field('recipient')).toContainText('1 จุด');
    await expect(field('new_note')).toContainText('0 จุด');
    await field('recipient').click();
    await expect(id('tree').locator('[aria-current=true]')).toContainText('recipient');
    done('C1','Used and unused variables show 1 and 0. Single reference opens on paper');

    await addTextFromSection();
    await replaceText('recipient คงที่ ');
    await page.keyboard.press('End');
    await insertExisting('recipient');
    await close();
    await showVariables();
    await expect(field('recipient')).toContainText('2 จุด');
    await field('recipient').click();
    const targets=id('binding-targets').getByRole('button');
    await expect(targets).toHaveCount(2);
    await photo('delivery-qa-C2');
    await targets.first().click();
    const first=await id('tree').locator('[aria-current=true]').getAttribute('data-ref');
    await showVariables();
    await field('recipient').click();
    await targets.last().click();
    const second=await id('tree').locator('[aria-current=true]').getAttribute('data-ref');
    assert.notEqual(first,second);
    done('C2','Two selectable binding locations. Literal name does not count');

    if(!await id('tree').isVisible()){
      if(await id('open-build-left').isVisible())await id('open-build-left').click();
      if(!await id('tree').isVisible())await page.locator('button[data-panel=tree]').click();
    }
    const extra=id('tree').getByRole('button',{name:'recipient คงที่ {{recipient}}',exact:true});
    await extra.click();
    await showVariables();
    await id('paper-actions').getByRole('button',{name:'ลบ กล่องข้อความ'}).click();
    await button('ยืนยัน').click();
    await expect(field('recipient')).toContainText('1 จุด');
    await id('undo-structure').click();
    await expect(field('recipient')).toContainText('2 จุด');
    done('C3','Delete and Undo update count');

    await addTextFromSection();
    await replaceText('ผู้รับส่วน ');
    await page.keyboard.press('End');
    await insert('recipient','string','section');
    await close();
    await showVariables();
    await expect(field('recipient')).toContainText('2 จุด');
    await expect(field('recipient','section')).toContainText('1 จุด');
    done('C4','Document and Section names counted independently');

    await addTextFromSection();
    await replaceText('คงข้อความเดิม');
    await page.keyboard.press('Home');
    await insertExisting('delivery_no');
    await expect(textBox()).toContainText('{{delivery_no}}คงข้อความเดิม');
    await close();
    done('D2','Insertion before existing literal preserved that literal');
    await addTextFromSection();
    await page.context().grantPermissions(['clipboard-read','clipboard-write'],{origin:base});
    await page.evaluate(()=>navigator.clipboard.writeText('คำกำกับจากการวาง '));
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Control+v');
    await expect(textBox()).toHaveText('คำกำกับจากการวาง ');
    await page.keyboard.press('End');
    await insertExisting('delivery_no');
    await expect(textBox()).toHaveText('คำกำกับจากการวาง {{delivery_no}}');
    await close();
    await save();
    await page.reload();
    await expect(id('paper')).toContainText('คงข้อความเดิม');
    await preview();
    await value('packages').fill('0');
    await value('delivery_no').fill('DN-DEMO-001');
    await id('preview-print-layout').click();
    await expect.poll(printText,{timeout:25000}).toMatch(/จำนวนหีบห่อ\s*0/);
    await expect.poll(printText,{timeout:25000}).toMatch(/คำกำกับจากการวาง\s*DN-DEMO-001/);
    done('D3','Keyboard and paste cases saved, reopened and rendered with their bound values');
    await stage('UX QA · ใบส่งของ B · '+Date.now());
    await button('+ เพิ่มข้อความ').click();
    await edit(id('paper').getByRole('button',{name:'แก้ข้อความ ข้อความใหม่'}));
    await replaceText('อีกใบ ');
    await page.keyboard.press('End');
    await insert('recipient');
    await close();
    await save();
    await preview();
    await expect(value('recipient')).toHaveValue('');
    done('A4','Same-named field in a different draft starts blank');
    if(evidence){
      const before=await readFile(join(evidence,'delivery-baseline-draft.txt'),'utf8').catch(error=>{
        if(error.code==='ENOENT')return undefined;
        throw error;
      });
      if(before){
        const path=new URL(before,base);
        assert.equal(path.origin,base);
        await page.goto(path.href);
        const table=id('paper').locator('table').first();
        await table.waitFor();
        const styles=await table.locator('col').evaluateAll(cols=>cols.map(col=>col.style.width));
        assert.deepEqual(styles,['50%','50%']);
        assert.match(await table.getAttribute('style'),/180\s*\*/);
        done('B4','Pre-change draft kept its two 90 pt columns on candidate');
      }else{
        console.log('B4 requires the baseline run on the same QA database.');
      }
    }
  }
  assert.deepEqual(errors,[]);
}catch(error){
  await photo('delivery-qa-failure').catch(()=>{});
  console.error('Completed:',observed,'status:',await id('status').textContent().catch(()=>''),'errors:',errors);
  throw error;
}finally{await browser.close();}
