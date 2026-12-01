import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../apps/web/sw.js', import.meta.url), 'utf8');

async function dispatchFetch({ networkFetch, cacheOpen }) {
  const handlers = {};
  const context = {
    self: {
      addEventListener(name, handler) { handlers[name] = handler; },
      clients: { claim: async () => {} },
      skipWaiting: async () => {}
    },
    caches: { open: cacheOpen },
    fetch: networkFetch,
    location: { origin: 'https://radio.example' },
    URL,
    Response,
    Promise
  };
  vm.runInNewContext(source, context);
  let responsePromise;
  handlers.fetch({
    request: { url: 'https://radio.example/js/player.js', method: 'GET' },
    respondWith(value) { responsePromise = value; }
  });
  return responsePromise;
}

async function dispatchInstall(cacheOpen) {
  const handlers = {};
  let skipWaitingCalls = 0;
  const context = {
    self: {
      addEventListener(name, handler) { handlers[name] = handler; },
      clients: { claim: async () => {} },
      skipWaiting: async () => { skipWaitingCalls += 1; }
    },
    caches: { open: cacheOpen },
    Promise
  };
  vm.runInNewContext(source, context);
  let installPromise;
  handlers.install({ waitUntil(value) { installPromise = value; } });
  await installPromise;
  return skipWaitingCalls;
}

async function dispatchActivate({ keys, deleteCache }) {
  const handlers = {};
  let claimCalls = 0;
  const context = {
    self: {
      addEventListener(name, handler) { handlers[name] = handler; },
      clients: { claim: async () => { claimCalls += 1; } }
    },
    caches: { keys, delete: deleteCache },
    Promise
  };
  vm.runInNewContext(source, context);
  let activationPromise;
  handlers.activate({ waitUntil(value) { activationPromise = value; } });
  await activationPromise;
  return claimCalls;
}

test('a cache quota failure never replaces a successful network response', async () => {
  const response = await dispatchFetch({
    networkFetch: async () => new Response('fresh network asset', { status: 200 }),
    cacheOpen: async () => ({ put: async () => { throw new Error('QuotaExceededError'); } })
  });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'fresh network asset');
});

test('a cache-open failure never replaces a successful network response', async () => {
  const response = await dispatchFetch({
    networkFetch: async () => new Response('fresh network asset', { status: 200 }),
    cacheOpen: async () => { throw new Error('Storage is unavailable'); }
  });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'fresh network asset');
});

test('offline requests use a cached asset when available', async () => {
  const response = await dispatchFetch({
    networkFetch: async () => { throw new Error('offline'); },
    cacheOpen: async () => ({ match: async () => new Response('cached asset', { status: 200 }) })
  });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'cached asset');
});

test('offline requests return a controlled 503 when Cache Storage is unavailable', async () => {
  const response = await dispatchFetch({
    networkFetch: async () => { throw new Error('offline'); },
    cacheOpen: async () => { throw new Error('Storage is unavailable'); }
  });
  assert.equal(response.status, 503);
  assert.equal(await response.text(), 'Offline');
});

test('service worker activates when Cache Storage cannot be opened during install', async () => {
  const calls = await dispatchInstall(async () => { throw new Error('Storage is unavailable'); });
  assert.equal(calls, 1);
});

test('service worker activates when precaching fails after opening the cache', async () => {
  const calls = await dispatchInstall(async () => ({ addAll: async () => { throw new Error('QuotaExceededError'); } }));
  assert.equal(calls, 1);
});

test('activation claims clients when Cache Storage is unavailable', async () => {
  const calls = await dispatchActivate({
    keys: async () => { throw new Error('Storage is unavailable'); },
    deleteCache: async () => true
  });
  assert.equal(calls, 1);
});

test('activation still claims clients when obsolete-cache deletion fails', async () => {
  const calls = await dispatchActivate({
    keys: async () => ['wayline-radio-shell-v2', 'wayline-radio-shell-v3'],
    deleteCache: async () => { throw new Error('Storage is unavailable'); }
  });
  assert.equal(calls, 1);
});
