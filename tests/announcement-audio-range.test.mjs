import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseSingleByteRange } from '../apps/api/src/audio-range.js';

const server = await readFile(new URL('../apps/api/src/server.js', import.meta.url), 'utf8');

test('byte ranges support bounded, open-ended and clamped requests', () => {
  assert.deepEqual(parseSingleByteRange('bytes=2-5', 10), { start: 2, end: 5, length: 4 });
  assert.deepEqual(parseSingleByteRange('bytes=7-', 10), { start: 7, end: 9, length: 3 });
  assert.deepEqual(parseSingleByteRange('bytes=0-99', 10), { start: 0, end: 9, length: 10 });
  assert.deepEqual(parseSingleByteRange('bytes=0-999999999999999999999', 10), { start: 0, end: 9, length: 10 });
});

test('byte ranges support suffix requests, including suffixes longer than the file', () => {
  assert.deepEqual(parseSingleByteRange('bytes=-4', 10), { start: 6, end: 9, length: 4 });
  assert.deepEqual(parseSingleByteRange('bytes=-20', 10), { start: 0, end: 9, length: 10 });
  assert.deepEqual(parseSingleByteRange('bytes=-999999999999999999999', 10), { start: 0, end: 9, length: 10 });
});

test('missing, malformed, multiple and unsatisfiable ranges are handled explicitly', () => {
  assert.equal(parseSingleByteRange(undefined, 10), null);
  for (const value of ['bytes=-0', 'bytes=10-', 'bytes=5-4', 'bytes=0-1,3-4', 'items=0-1', 'bytes=-']) {
    assert.deepEqual(parseSingleByteRange(value, 10), { unsatisfiable: true });
  }
  assert.deepEqual(parseSingleByteRange('bytes=0-', 0), { unsatisfiable: true });
});

test('invalid audio sizes are rejected', () => {
  assert.throws(() => parseSingleByteRange('bytes=0-1', -1), RangeError);
  assert.throws(() => parseSingleByteRange('bytes=0-1', 1.5), RangeError);
});

test('public announcement audio advertises and serves single byte ranges', () => {
  assert.match(server, /parseSingleByteRange\(req\.headers\.range,info\.size\)/);
  assert.match(server, /'accept-ranges':'bytes'/);
  assert.match(server, /headers\['content-range'\]/);
  assert.match(server, /'content-range':'bytes \*\/'\+info\.size/);
  assert.match(server, /writeHead\(range\?206:200,headers\)/);
  assert.match(server, /createReadStream\(file,\{start,end\}\)/);
});

const apiDocs = await readFile(new URL('../docs/API.md', import.meta.url), 'utf8');

test('API documentation describes byte-range playback responses', () => {
  assert.match(apiDocs, /Range: bytes=start-end/);
  assert.match(apiDocs, /206 Partial Content/);
  assert.match(apiDocs, /Content-Range/);
  assert.match(apiDocs, /416/);
  assert.match(apiDocs, /HEAD/);
});


test('oversized Range headers are rejected before BigInt parsing', () => {
  assert.deepEqual(parseSingleByteRange('bytes=' + '9'.repeat(1024) + '-', 10), { unsatisfiable: true });
});
