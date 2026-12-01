import test from 'node:test';
import assert from 'node:assert/strict';
import { playlistSignature, shuffleTracks } from '../apps/worker/src/playlist-policy.js';

test('playlist shuffle preserves every track exactly once without mutating source order', () => {
  const tracks = [{ id: 'a', file: '/a.mp3' }, { id: 'b', file: '/b.mp3' }, { id: 'c', file: '/c.mp3' }];
  const original = tracks.slice();
  const shuffled = shuffleTracks(tracks, () => 0);
  assert.deepEqual(shuffled, [{ id: 'b', file: '/b.mp3' }, { id: 'c', file: '/c.mp3' }, { id: 'a', file: '/a.mp3' }]);
  assert.deepEqual(tracks, original);
  assert.equal(new Set(shuffled.map(track => track.id)).size, tracks.length);
});

test('playlist signature is independent of ordering but changes when membership changes', () => {
  const a = { id: 'a', file: '/a.mp3' }, b = { id: 'b', file: '/b.mp3' };
  assert.equal(playlistSignature([a, b]), playlistSignature([b, a]));
  assert.notEqual(playlistSignature([a, b]), playlistSignature([a]));
});

test('shuffle safely clamps invalid random samples', () => {
  const tracks = [{ id: 'a' }, { id: 'b' }];
  assert.deepEqual(shuffleTracks(tracks, () => Number.NaN), tracks);
  assert.deepEqual(shuffleTracks(tracks, () => 10), [{ id: 'b' }, { id: 'a' }]);
});
