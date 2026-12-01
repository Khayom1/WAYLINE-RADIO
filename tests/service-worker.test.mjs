import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';

const source = await readFile(new URL('../apps/web/sw.js', import.meta.url), 'utf8');
const admin = await readFile(new URL('../apps/web/admin.html', import.meta.url), 'utf8');
const dashboard = await readFile(new URL('../apps/web/js/dashboard.js', import.meta.url), 'utf8');

test('PWA precaches both direct listener and administration document routes', () => {
  for (const path of ["'/'", "'/index.html'", "'/admin'", "'/admin/'", "'/admin.html'"]) assert.ok(source.includes(path), path);
});

test('PWA activation removes only obsolete WAYLINE shell caches', () => {
  assert.match(source, /key\.startsWith\('wayline-radio-shell-'\)\s*&&\s*key\s*!==\s*CACHE/);
});

test('PWA never caches API or live stream responses and uses its own cache for offline fallback', () => {
  assert.match(source, /url\.pathname\.startsWith\('\/api\/'\)/);
  assert.match(source, /url\.pathname\.startsWith\('\/stream\/'\)/);
  assert.match(source, /const cache = await caches\.open\(CACHE\)/);
  assert.match(source, /const cached = await cache\.match\(event\.request, \{ ignoreSearch: true \}\)/);
  assert.match(source, /return new Response\('Offline', \{ status: 503/);
  assert.doesNotMatch(source, /caches\.match\(event\.request\)/);
});


test('every precached shell route resolves to an existing web asset', async () => {
  const match = source.match(/const ASSETS=\[(.*?)\];/s);
  assert.ok(match, 'precache asset list must be present');
  const paths = [...match[1].matchAll(/'([^']+)'/g)].map(item => item[1]);
  assert.ok(paths.length > 0);
  for (const path of paths) {
    const file = path === '/' ? '../apps/web/index.html'
      : path === '/admin' || path === '/admin/' ? '../apps/web/admin.html'
      : '../apps/web' + path;
    await access(new URL(file, import.meta.url));
  }
});


test('admin assets and navigation remain root-relative at both /admin and /admin/', () => {
  for (const path of ['/manifest.webmanifest','/assets/favicon.svg','/css/admin.css','/js/config.js','/js/dashboard.js']) {
    assert.ok(admin.includes(path), path);
  }
  assert.match(admin, /href="\/admin"/);
  assert.match(admin, /href="\/"/);
});

test('admin-only sessions register the root-scoped service worker', () => {
  assert.match(dashboard, /serviceWorker\.register\('\/sw\.js'\)/);
});
