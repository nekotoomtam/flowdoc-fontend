export type PublicationRequest = {
  requestId: string;
  fingerprint: string;
  revision: number;
  latest: number;
};

function pendingKey(endpoint: string): string {
  const account = document.querySelector<HTMLMetaElement>('meta[name="flowdoc-account"]')?.content;
  if (!account) throw new Error('Missing company account');
  return 'flowdoc:pending-publication:' + account + ':' + endpoint;
}

export function pendingPublication(endpoint: string): PublicationRequest | undefined {
  const value = sessionStorage.getItem(pendingKey(endpoint));
  return value ? JSON.parse(value) as PublicationRequest : undefined;
}

/** Keep the original confirmation across reloads if both transport attempts fail. */
export async function publishWithReceipt(endpoint: string, payload: PublicationRequest): Promise<Response> {
  const key = pendingKey(endpoint);
  const stored = sessionStorage.getItem(key);
  const body = JSON.stringify(payload);
  if (stored && stored !== body) throw new Error('Unresolved previous publication');
  sessionStorage.setItem(key, body);

  const request = {method:'POST', headers:{'Content-Type':'application/json'}, body};
  let response: Response;
  try {
    response = await fetch(endpoint, request);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    response = await fetch(endpoint, request);
  }
  if ((response.ok || [400,403,404,409,422].includes(response.status)) && sessionStorage.getItem(key) === body) {
    sessionStorage.removeItem(key);
  }
  return response;
}
