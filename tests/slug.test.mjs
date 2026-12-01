import test from 'node:test';
import assert from 'node:assert/strict';
import { slugify } from '../apps/api/src/slug.js';

test('company slugs transliterate Tajik Cyrillic letters without collapsing to a generic slug', () => {
  assert.equal(slugify('Шаҳрванд'), 'shahrvand');
  assert.equal(slugify('Ғарб'), 'gharb');
  assert.equal(slugify('Қадам'), 'qadam');
  assert.equal(slugify('Донишгоҳ'), 'donishgoh');
});

test('company slugs transliterate Russian names and normalize accented Latin text', () => {
  assert.equal(slugify('Радио Север'), 'radio-sever');
  assert.equal(slugify('Café Radio'), 'cafe-radio');
});

test('unsupported scripts receive a stable non-empty fallback slug', () => {
  assert.match(slugify('東京放送'), /^company-[a-f0-9]{8}$/);
  assert.equal(slugify('東京放送'), slugify('東京放送'));
});

test('slug length is bounded and repeated separators are collapsed', () => {
  assert.equal(slugify('A'.repeat(100)).length, 70);
  assert.equal(slugify('  Wayline   Radio  '), 'wayline-radio');
});


test('truncation never leaves a trailing separator in a company slug', () => {
  assert.equal(slugify('a'.repeat(69) + '-b'), 'a'.repeat(69));
  assert.equal(slugify('a'.repeat(70) + '-b').endsWith('-'), false);
});
