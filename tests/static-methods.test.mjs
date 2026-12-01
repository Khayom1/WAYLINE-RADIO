import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../apps/api/src/server.js', import.meta.url), 'utf8');

test('static routes reject methods other than GET and HEAD with an Allow header', () => {
  assert.match(source, /if\(!\['GET','HEAD'\]\.includes\(req\.method\)\)\{res\.setHeader\('allow','GET, HEAD'\);return fail\(res,405/);
  assert.match(source, /staticFile\(req,res,path\)/);
});

test('static HEAD requests return headers without a response body', () => {
  assert.match(source, /if\(req\.method==='HEAD'\)\{[\s\S]*?return res\.end\(\);/);
});

test('static HEAD requests use stat metadata and do not read the file contents', () => {
  const start = source.indexOf('async function staticFile(');
  const head = source.indexOf("if(req.method==='HEAD')", start);
  const read = source.indexOf('await readFile(target)', start);
  assert.ok(start >= 0 && head > start && read > head);
  assert.match(source.slice(start, read), /headers\['content-length'\]=String\(info\.size\)/);
});

test('unfingerprinted executable and presentation assets are revalidated after deployment', () => {
  assert.match(source, /'cache-control':\['\.html','\.js','\.css','\.webmanifest'\]\.includes\(extname\(target\)\)\?'no-cache':'public,max-age=3600'/);
});

test('static file I/O failures are not disguised as missing routes', () => {
  assert.match(source, /catch\(error\)\{if\(error\.code==='ENOENT'\|\|error\.code==='ENOTDIR'\)return fail\(res,404,'Not found'\);throw error;\}/);
});
