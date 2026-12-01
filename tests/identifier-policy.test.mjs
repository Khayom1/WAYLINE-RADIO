import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { isUuid, uuidPathSegment } from '../apps/api/src/identifier-policy.js';

const id = '4d1f4d12-03d6-4c5f-9d4f-5d9c2c9b11a1';

test('UUID validation accepts canonical case-insensitive identifiers only', () => {
  assert.equal(isUuid(id), true);
  assert.equal(isUuid(id.toUpperCase()), true);
  for (const value of [null, undefined, '', '---', '1234', id.replaceAll('-', ''), id + '/extra', 'g' + id.slice(1)]) {
    assert.equal(isUuid(value), false, String(value));
  }
});

test('UUID path extraction accepts exactly one canonical identifier segment', () => {
  assert.equal(uuidPathSegment('/api/v1/admin/tracks/' + id, '/api/v1/admin/tracks/'), id);
  assert.equal(uuidPathSegment('/api/v1/admin/tracks/' + id + '/audio', '/api/v1/admin/tracks/', '/audio'), id);
  for (const path of [
    '/api/v1/admin/tracks/---',
    '/api/v1/admin/tracks/' + id + '/extra',
    '/api/v1/admin/tracks/' + id + '/audio/extra',
    '/api/v1/admin/tracks//audio'
  ]) {
    assert.equal(uuidPathSegment(path, '/api/v1/admin/tracks/'), null);
    assert.equal(uuidPathSegment(path, '/api/v1/admin/tracks/', '/audio'), null);
  }
});

test('API validates session subjects and tenant IDs before database lookups', async () => {
  const server = await readFile(new URL('../apps/api/src/server.js', import.meta.url), 'utf8');
  assert.match(server, /if\(!isUuid\(claims\.sub\)\)/);
  assert.match(server, /if\(!isUuid\(id\)\)/);
  for (const prefix of [
    '/api/v1/admin/stations/',
    '/api/v1/admin/tracks/',
    '/api/v1/admin/sources/',
    '/api/v1/admin/information/',
    '/api/v1/admin/announcements/'
  ]) {
    assert.ok(server.includes("uuidPathSegment(path,'" + prefix + "'"), prefix);
  }
  assert.ok(server.includes("uuidPathSegment(path,'/api/v1/admin/tracks/','/audio')"));
});
