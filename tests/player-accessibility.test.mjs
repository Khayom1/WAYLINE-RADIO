import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../apps/web/index.html', import.meta.url), 'utf8');

test('listener playback status is announced politely and atomically', () => {
  assert.match(html, /id="playerMessage"[^>]*role="status"[^>]*aria-live="polite"[^>]*aria-atomic="true"/);
});

test('playback control exposes a programmatic label before a station is selected', () => {
  assert.match(html, /<button id="playButton"[^>]*aria-label="Play or pause"[^>]*disabled>/);
});
