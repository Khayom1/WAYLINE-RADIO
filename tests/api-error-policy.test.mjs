import test from 'node:test';
import assert from 'node:assert/strict';
import { apiErrorResponse } from '../apps/api/src/api-error-policy.js';
import { readFile } from 'node:fs/promises';
const server = await readFile(new URL('../apps/api/src/server.js', import.meta.url), 'utf8');

test('database uniqueness and relationship conflicts return safe conflict responses', () => {
  for (const code of ['23505', '23503', '23P01']) {
    assert.deepEqual(apiErrorResponse({ code, detail: 'private database detail' }, { production: true }), {
      status: 409,
      message: 'The requested change conflicts with existing data.'
    });
  }
});

test('invalid database values return client errors without exposing SQL details', () => {
  for (const code of ['22P02', '22001', '22007', '22008', '23502', '23514']) {
    assert.deepEqual(apiErrorResponse({ code, message: 'SQL column detail' }, { production: true }), {
      status: 400,
      message: 'The supplied data is invalid.'
    });
  }
});

test('connection, capacity and transaction failures return retryable service-unavailable responses', () => {
  for (const code of ['40001', '40P01', '53300', '57P01', '57P02', '57P03', 'ECONNREFUSED', 'ECONNRESET', 'ECONNABORTED', 'ETIMEDOUT', 'EAI_AGAIN', 'ENOTFOUND', 'EHOSTUNREACH', 'ENETUNREACH', 'EPIPE', '08006']) {
    assert.deepEqual(apiErrorResponse({ code }, { production: true }), {
      status: 503,
      message: 'A required service is temporarily unavailable.'
    });
  }
});

test('explicit application statuses and production error redaction are preserved', () => {
  assert.deepEqual(apiErrorResponse({ status: 401, message: 'Session expired.' }, { production: true }), {
    status: 401,
    message: 'Session expired.'
  });
  assert.deepEqual(apiErrorResponse({ status: 502, message: 'upstream host and secret detail' }, { production: true }), {
    status: 502,
    message: 'Internal server error.'
  });
});

test('unknown errors remain internal errors and retain details only outside production', () => {
  assert.deepEqual(apiErrorResponse(new Error('unexpected failure'), { production: true }), {
    status: 500,
    message: 'Internal server error.'
  });
  assert.deepEqual(apiErrorResponse(new Error('unexpected failure')), {
    status: 500,
    message: 'unexpected failure'
  });
});


test('server destroys an already-started response when a handler fails before ending it', () => {
  assert.match(server, /else if\(!res\.writableEnded&&!res\.destroyed\)res\.destroy\(\)/);
});

test('nested transport causes are classified as retryable service failures', () => {
  for (const code of ['EAI_AGAIN', 'ENOTFOUND', 'ECONNRESET', 'ETIMEDOUT']) {
    assert.deepEqual(apiErrorResponse({ message: 'fetch failed', cause: { code } }, { production: true }), {
      status: 503,
      message: 'A required service is temporarily unavailable.'
    });
  }
});
