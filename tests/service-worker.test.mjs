import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';

const source = await readFile(new URL('../apps/web/sw.js', import.meta.url), 'utf8');

test('PWA precaches both direct listener and administration document routes', () => {
  for (const path of ["'/'", "'/index.html'", "'/admin'", "'/admin/'", "'/admin.html'"]) assert.ok(source.includes(path), path);
});

test('PWA activation removes only obsolete WAYLINE shell caches', () => {
  assert.match(source, /key\.startsWith\('wayline-radio-shell-'\)&&key!==CACHE/);
});

test('PWA never caches API or live stream responses and uses its own cache for offline fallback', () => {
  assert.match(source, /url\.pathname\.startsWith\('\/api\/'\)/);
  assert.match(source, /url\.pathname\.startsWith\('\/stream\/'\)/);
  assert.match(source, /caches\.open\(CACHE\)\.then\(cache=>cache\.match/);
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
