import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../apps/web/js/dashboard.js', import.meta.url), 'utf8');

test('a newer dashboard toast resets the previous dismissal timer', () => {
  assert.match(source, /let toastTimer=null/);
  assert.match(source, /clearTimeout\(toastTimer\);toastTimer=setTimeout\(\(\)=>el\.classList\.remove\('show'\),2600\)/);
});

test('local demo company creation always produces a non-empty unique fallback slug', () => {
  assert.match(source, /const id='c-'\+Date\.now\(\),slug=name\.trim\(\)[\s\S]*?\|\|'company-'\+id\.slice\(2\)/);
});
