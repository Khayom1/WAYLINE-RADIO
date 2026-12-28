import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../apps/web/js/player.js', import.meta.url), 'utf8');

test('station counts use English, Russian and Tajik labels with Russian plural rules', () => {
  assert.match(source, /function stationCountLabel\(count\)/);
  assert.match(source, /n>10&&n<20\?'станций'/);
  assert.match(source, /last===1\?'станция':last>=2&&last<=4\?'станции':'станций'/);
  assert.match(source, /lang==='tg'\)return count\+' радиостансия'/);
  assert.match(source, /countText=stations\.length\?stationCountLabel\(visible\.length\):''/);
});

test('changing language refreshes the station count even when no station is selected', () => {
  const applyLang = source.slice(source.indexOf('function applyLang()'), source.indexOf('function clearStation()'));
  assert.match(applyLang, /if\(selected\)\{[\s\S]*?\}\s*renderCards\(\);/);
});

test('station selection is exposed as a pressed state to assistive technology', () => {
  assert.match(source, /active=selected===s/);
  assert.match(source, /type="button" class="station-card/);
  assert.match(source, /aria-pressed="'\+String\(active\)\+'"/);
});
