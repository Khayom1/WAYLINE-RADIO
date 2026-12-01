import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../apps/web/sw.js', import.meta.url), 'utf8');

test('PWA precaches both direct listener and administration document routes', () => {
  for (const path of ["'/'", "'/index.html'", "'/admin'", "'/admin.html'"]) assert.ok(source.includes(path), path);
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
