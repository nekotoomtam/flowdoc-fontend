export type EditorEmbedSession = {
  sessionToken: string;
  canSubmitReview: boolean;
  canSave: boolean;
  canPreview: boolean;
  canReadStatus: boolean;
  draftId: string;
  sourceVersion: number;
  templateId: string;
};

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export let editorEmbedSession: EditorEmbedSession | undefined;

export function closeEditorEmbedSession() {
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
  editorEmbedSession = {
    sessionToken: result.sessionToken,
    canSubmitReview: result.canSubmitReview!==false&&allows('editor.submit'),
    canSave:allows('editor.save'),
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
