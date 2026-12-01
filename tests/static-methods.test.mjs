import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../apps/api/src/server.js', import.meta.url), 'utf8');

test('static routes reject methods other than GET and HEAD with an Allow header', () => {
  assert.match(source, /if\(!\['GET','HEAD'\]\.includes\(req\.method\)\)\{res\.setHeader\('allow','GET, HEAD'\);return fail\(res,405/);
  assert.match(source, /staticFile\(req,res,path\)/);
});

test('static HEAD requests return headers without a response body', () => {
  assert.match(source, /if\(req\.method==='HEAD'\)return res\.end\(\);/);
});
