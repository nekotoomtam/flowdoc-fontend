// Self-host this module on the partner site. Obtain launchUrl from your backend.
// Pin flowdocOrigin in app config. Events update UI only, never authorize a transaction.
const listeners = new WeakMap();

export function openEditorFrame(frame, flowdocOrigin, launchUrl, onEvent) {
  const url = new URL(launchUrl);
  const launchId = /^\/embed\/editor\/([a-f0-9-]{36})$/i.exec(url.pathname)?.[1];
  if (!launchId || url.origin !== flowdocOrigin || url.protocol !== 'https:' ||
      url.username || url.password || url.search || !/^#ticket=[a-zA-Z0-9_-]{43}$/.test(url.hash) ||
      !(frame instanceof HTMLIFrameElement) || !frame.contentWindow || typeof onEvent !== 'function') {
    throw new Error('Invalid FlowDoc Editor launch');
  }

  listeners.get(frame)?.();
  const source = frame.contentWindow;
  function dispose() {
    window.removeEventListener('message', receive);
    if (listeners.get(frame) === dispose) listeners.delete(frame);
  }
  function receive(event) {
    if (event.origin !== flowdocOrigin || event.source !== source || frame.contentWindow !== source) return;
    const data = event.data;
    if (!data || data.channel !== 'flowdoc.editor.v1' || data.launchId !== launchId) return;
    const {type, revision} = data;
    if (['ready','saved','submitted'].includes(type)) {
      if (!Number.isSafeInteger(revision) || revision < 0 || Object.keys(data).length !== 4) return;
      onEvent({type, revision});
    } else if ((type === 'permissionsChanged' || type === 'closed') && Object.keys(data).length === 3) {
      if (type === 'closed') dispose();
      onEvent({type});
    }
  }
  listeners.set(frame, dispose);
  window.addEventListener('message', receive);
  frame.src = url.href;
  return dispose;
}
