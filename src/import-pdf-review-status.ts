const messages = {
  'layout-evidence-insufficient': 'หลักฐานจาก PDF ยังไม่พอที่จะระบุโครงเอกสาร',
  'layout-needs-review': 'โครงเอกสารที่อ่านได้ยังต้องตรวจทาน',
  'draft-composition-unavailable': 'ระบบยังประกอบโครงเอกสารเป็นร่างไม่ได้',
};

export function importReviewMessage(code: unknown, pageNumbers: unknown, selectedPages: readonly number[]): string | undefined {
  if (typeof code !== 'string' || !Object.hasOwn(messages, code)) return;
  if (!Array.isArray(pageNumbers) || !pageNumbers.length || pageNumbers.length > selectedPages.length) return;

  const selected = new Set(selectedPages);
  const affected = new Set<number>();
  for (const page of pageNumbers) {
    if (!Number.isSafeInteger(page) || page < 1 || !selected.has(page) || affected.has(page)) return;
    affected.add(page);
  }

  const pages = selectedPages.filter(page => affected.has(page)).join(', ');
  return `ต้องตรวจทานก่อนสร้างร่าง · หน้า ${pages} · ${messages[code as keyof typeof messages]}`;
}
