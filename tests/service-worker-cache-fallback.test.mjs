import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../apps/web/sw.js', import.meta.url), 'utf8');
const CACHE = 'wayline-radio-shell-v3';

async function dispatchFetch({ networkFetch, cacheOpen, cacheKeys = async () => [], oldCacheOpen = async () => ({ match: async () => undefined }) }) {
  const handlers = {};
  const context = {
    self: {
      addEventListener(name, handler) { handlers[name] = handler; },
      clients: { claim: async () => {} },
      skipWaiting: async () => {}
    },
    caches: {
      open: async name => name === CACHE ? cacheOpen(name) : oldCacheOpen(name),
      keys: cacheKeys
    },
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
  let markerWritten = false;
  const context = {
    self: {
      addEventListener(name, handler) { handlers[name] = handler; },
      clients: { claim: async () => {} },
      skipWaiting: async () => { skipWaitingCalls += 1; }
    },
    caches: {
      open: async name => {
        const cache = await cacheOpen(name);
        const put = cache.put;
        cache.put = async (...args) => { markerWritten = true; return put(...args); };
        return cache;
      }
    },
    Response,
    Promise
  };
  vm.runInNewContext(source, context);
  let installPromise;
  handlers.install({ waitUntil(value) { installPromise = value; } });
  await installPromise;
  return { skipWaitingCalls, markerWritten };
}

async function dispatchActivate({ precacheReady = true, cacheUnavailable = false, keys = async () => [], deleteCache = async () => true }) {
  const handlers = {};
  let claimCalls = 0;
  let keyCalls = 0;
  const deleted = [];
  const context = {
    self: {
      addEventListener(name, handler) { handlers[name] = handler; },
      clients: { claim: async () => { claimCalls += 1; } }
    },
    caches: {
      open: async () => {
        if (cacheUnavailable) throw new Error('Storage is unavailable');
        return { match: async () => precacheReady ? new Response('complete') : undefined };
      },
      keys: async () => { keyCalls += 1; return keys(); },
      delete: async key => { deleted.push(key); return deleteCache(key); }
    },
    Response,
    Promise
  };
  vm.runInNewContext(source, context);
  let activationPromise;
  handlers.activate({ waitUntil(value) { activationPromise = value; } });
  await activationPromise;
  return { claimCalls, keyCalls, deleted };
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

test('offline requests fall back to the previous shell while a new cache is incomplete', async () => {
  const response = await dispatchFetch({
    networkFetch: async () => { throw new Error('offline'); },
    cacheOpen: async () => ({ match: async () => undefined }),
    cacheKeys: async () => ['wayline-radio-shell-v2', CACHE],
    oldCacheOpen: async () => ({ match: async () => new Response('previous shell asset', { status: 200 }) })
  });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'previous shell asset');
});

test('offline requests return a controlled 503 when no cache is available', async () => {
  const response = await dispatchFetch({
    networkFetch: async () => { throw new Error('offline'); },
    cacheOpen: async () => { throw new Error('Storage is unavailable'); }
  });
  assert.equal(response.status, 503);
  assert.equal(await response.text(), 'Offline');
});

test('a successful precache writes the completion marker before activation', async () => {
  const result = await dispatchInstall(async () => ({ addAll: async () => {}, put: async () => {} }));
  assert.equal(result.skipWaitingCalls, 1);
  assert.equal(result.markerWritten, true);
});

test('service worker still activates when Cache Storage cannot be opened during install', async () => {
  const result = await dispatchInstall(async () => { throw new Error('Storage is unavailable'); });
  assert.equal(result.skipWaitingCalls, 1);
  assert.equal(result.markerWritten, false);
});

test('service worker still activates when precaching fails after opening the cache', async () => {
  const result = await dispatchInstall(async () => ({ addAll: async () => { throw new Error('QuotaExceededError'); }, put: async () => {} }));
  assert.equal(result.skipWaitingCalls, 1);
  assert.equal(result.markerWritten, false);
});

test('activation claims clients when Cache Storage is unavailable', async () => {
  const result = await dispatchActivate({ cacheUnavailable: true });
  assert.equal(result.claimCalls, 1);
  assert.equal(result.keyCalls, 0);
});

test('activation preserves the previous shell cache until the new precache is complete', async () => {
  const result = await dispatchActivate({
    precacheReady: false,
    keys: async () => ['wayline-radio-shell-v2', CACHE]
  });
  assert.equal(result.claimCalls, 1);
  assert.equal(result.keyCalls, 0);
  assert.deepEqual(result.deleted, []);
});

test('activation removes obsolete caches after the new precache is complete', async () => {
  const result = await dispatchActivate({
    keys: async () => ['wayline-radio-shell-v1', 'wayline-radio-shell-v2', CACHE]
  });
  assert.equal(result.claimCalls, 1);
  assert.deepEqual(result.deleted, ['wayline-radio-shell-v1', 'wayline-radio-shell-v2']);
});

test('activation still claims clients when obsolete-cache deletion fails', async () => {
  const result = await dispatchActivate({
    keys: async () => ['wayline-radio-shell-v2', CACHE],
    deleteCache: async () => { throw new Error('Storage is unavailable'); }
  });
  assert.equal(result.claimCalls, 1);
});
