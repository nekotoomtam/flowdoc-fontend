export type EditorEmbedSession = {
  sessionToken: string;
  parentOrigin?: string;
  launchId: string;
  canSubmitReview: boolean;
  canSave: boolean;
  saveGrant: string;
  editorMode: 'view'|'content'|'design'|'full';
  canPreview: boolean;
  canReadStatus: boolean;
  draftId: string;
  sourceVersion: number;
  templateId: string;
};

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export let editorEmbedSession: EditorEmbedSession | undefined;

// Outbound notifications only. The parent correlates the launch with its own job.
export function notifyEditorParent(type:'ready'|'saved'|'submitted'|'permissionsChanged'|'closed', revision?:number) {
  const session=editorEmbedSession;
  if(!session?.parentOrigin || window.parent===window)return;
  try {
    const origin=new URL(session.parentOrigin);
    if(origin.origin!==session.parentOrigin || !['https:','http:'].includes(origin.protocol))return;
    window.parent.postMessage({
      channel:'flowdoc.editor.v1', launchId:session.launchId, type,
      ...(revision===undefined?{}:{revision})
    },origin.origin);
  } catch { /* Notification failure must not interrupt a successful operation. */ }
}

export function closeEditorEmbedSession() {
  notifyEditorParent('closed');
  editorEmbedSession = undefined;
}

export async function redeemEditorEmbed(pathname: string, fragment: string) {
  const launchId = /^\/embed\/editor\/([^/]+)$/.exec(pathname)?.[1];
  const tickets = new URLSearchParams(fragment.slice(1)).getAll('ticket');
  const ticket = tickets.length === 1 ? tickets[0] : undefined;
  if (!launchId || !uuid.test(launchId) || !ticket || !/^[A-Za-z0-9_-]{1,512}$/.test(ticket)) {
    throw new Error('Invalid editor launch');
  }

  const response = await fetch('/api/editor/embed/redeem', {
    method: 'POST',
    credentials: 'omit',
    redirect: 'error',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ launchId, ticket }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('Editor launch unavailable');
  const result = await response.json() as Partial<EditorEmbedSession> | null;
  if (!result || typeof result.sessionToken !== 'string' || !/^[A-Za-z0-9_-]{1,512}$/.test(result.sessionToken) ||
      typeof result.draftId !== 'string' || !uuid.test(result.draftId) ||
      typeof result.templateId !== 'string' || !result.templateId ||
      typeof result.sourceVersion !== 'number' || !Number.isSafeInteger(result.sourceVersion) || result.sourceVersion < 1) {
    throw new Error('Invalid editor session');
  }
  // Older Service versions return only canSubmitReview. A provided list is authoritative.
  const actions=(result as {actions?:unknown}).actions;
  const allows=(action:string)=>actions===undefined||(Array.isArray(actions)&&actions.includes(action));
  const mode=result.editorMode??(allows('editor.save')?'full':'view');
  const saveGrant=result.saveGrant??'editor.save';
  editorEmbedSession = {
    sessionToken: result.sessionToken,
    launchId,
    parentOrigin:result.parentOrigin,
    canSubmitReview: result.canSubmitReview!==false&&allows('editor.submit'),
    editorMode:mode,
    saveGrant,
    canSave:['content','design','full'].includes(mode)&&allows(saveGrant),
    canPreview:allows('preview.view'),
    canReadStatus:allows('editor.submissionStatus'),
    draftId: result.draftId,
    sourceVersion: result.sourceVersion,
    templateId: result.templateId,
  };
  return editorEmbedSession;
}

export function fetchEditorEmbed(path: string, init: RequestInit = {}) {
  const url = new URL(path, location.origin);
  if (!editorEmbedSession || url.origin !== location.origin || !url.pathname.startsWith('/api/editor/embed/')) {
    throw new Error('Invalid embedded editor request');
  }
  const headers = new Headers(init.headers);
  headers.set('Authorization', 'Bearer ' + editorEmbedSession.sessionToken);
  return fetch(url, { ...init, headers, credentials: 'omit', redirect: 'error', cache: 'no-store' });
}
