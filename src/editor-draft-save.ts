type DraftSaveRequest = {
  url: string;
  method: 'POST' | 'PUT';
  revision: number;
  key: string;
  body: string;
};

function saveBody(definition: unknown, expectedRevision: number, idempotencyKey: string) {
  return JSON.stringify({ definition, expectedRevision, idempotencyKey });
}

export function draftSaveRequest(pending: DraftSaveRequest | undefined, url: string, method: 'POST' | 'PUT',
    definition: unknown, revision: number): DraftSaveRequest {
  if (pending) return pending;
  const key = crypto.randomUUID();
  return { url, method, revision, key, body: saveBody(definition, revision, key) };
}

export function draftChangedAfterRequest(request: DraftSaveRequest, definition: unknown) {
  return request.body !== saveBody(definition, request.revision, request.key);
}

export function draftSaveNeedsRetry(status: number) {
  return status < 400 || status === 401 || status === 408 || status === 429 || status >= 500;
}
