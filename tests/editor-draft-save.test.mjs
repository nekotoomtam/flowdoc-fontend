import assert from 'node:assert/strict';
import test from 'node:test';
import { draftSaveRequest, draftChangedAfterRequest, draftSaveNeedsRetry } from '../src/editor-draft-save.ts';

test('keeps the exact create or update request when resuming a save', () => {
  for (const method of ['POST', 'PUT']) {
    const definition = { name: 'original' };
    const initial = draftSaveRequest(undefined, '/drafts', method, definition, 1);
    definition.name = 'newer';
    assert.equal(draftSaveRequest(initial, '/drafts/another', 'PUT', definition, 2), initial);
    assert.deepEqual(JSON.parse(initial.body).definition, { name: 'original' });
    assert(draftChangedAfterRequest(initial, definition));
    assert(!draftChangedAfterRequest(initial, { name: 'original' }));
    const next = draftSaveRequest(undefined, '/drafts/id/structure', 'PUT', definition, 2);
    assert.notEqual(JSON.parse(next.body).idempotencyKey, JSON.parse(initial.body).idempotencyKey);
    assert.equal(JSON.parse(next.body).expectedRevision, 2);
  }
});

test('keeps uncertain writes pending and releases requests refused by the server', () => {
  for (const status of [200, 401, 408, 429, 500, 503]) assert(draftSaveNeedsRetry(status));
  for (const status of [400, 403, 404, 409, 413, 422]) assert(!draftSaveNeedsRetry(status));
});
