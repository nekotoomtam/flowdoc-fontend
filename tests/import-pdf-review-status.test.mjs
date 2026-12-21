import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {transform} from 'esbuild';

const source = await readFile(new URL('../src/import-pdf-review-status.ts', import.meta.url), 'utf8');
const {code: compiled} = await transform(source, {loader: 'ts'});
const {importReviewMessage} = await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));

test('review identifies the affected source pages and gives a localized reason', () => {
  const selected = [1, 3, 5];
  const reasons = [
    ['layout-evidence-insufficient', 'หลักฐานจาก PDF ยังไม่พอ'],
    ['layout-needs-review', 'โครงเอกสารที่อ่านได้ยังต้องตรวจทาน'],
    ['draft-composition-unavailable', 'ระบบยังประกอบโครงเอกสารเป็นร่างไม่ได้'],
  ];
  for (const [code, reason] of reasons) {
    const message = importReviewMessage(code, [5, 1], selected);
    assert.ok(message.includes('หน้า 1, 5'));
    assert.ok(message.includes(reason));
  }
});

test('review rejects missing, unsupported and out-of-selection details', () => {
  const selected = [1, 3, 5];
  const code = 'layout-needs-review';
  for (const invalid of [undefined, null, '1', [], ['1'], [0], [-1], [1.5], [2], [1, 1], [1, 3, 5, 5]]) {
    assert.equal(importReviewMessage(code, invalid, selected), undefined);
  }
  for (const invalid of [undefined, null, 'raw document text', 'constructor']) {
    assert.equal(importReviewMessage(invalid, [1], selected), undefined);
  }
});
