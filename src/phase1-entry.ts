import {redeemEditorEmbed} from './editor-embed-session';
import {installUiTheme} from './ui-theme';

installUiTheme();

async function openEmbeddedEditor() {
  const status = document.querySelector<HTMLElement>('#status')!;
  const title = document.querySelector<HTMLElement>('#title')!;
  title.textContent = 'กำลังเปิดร่าง';
  document.querySelector<HTMLElement>('.editor-breadcrumb')!.hidden = true;
  const fragment = location.hash;
  try {
    history.replaceState(null, '', location.pathname);
    if (window.parent === window) throw new Error('Editor requires its host frame');
    await redeemEditorEmbed(location.pathname, fragment);
    await import('./phase1-editor');
  } catch {
    title.textContent = 'เปิด Editor ไม่ได้';
    status.textContent = 'กรุณาเปิด Editor ใหม่จากเว็บไซต์ที่คุณใช้งาน';
  }
}

if(location.pathname.startsWith('/embed/editor/')){
  void openEmbeddedEditor();
}else if(new URLSearchParams(location.search).get('trial')==='one-line'){
  void import('./one-line-paper');
}else{
  void import('./phase1-editor');
}
export {};
