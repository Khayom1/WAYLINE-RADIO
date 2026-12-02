import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed } from '../apps/worker/src/feed-parser.js';

test('literal unpaired UTF-16 surrogates are replaced in text and identifiers', () => {
  const xml = '<rss><item><guid>bad-' + String.fromCharCode(0xD800) + '-id</guid><title>Route ' + String.fromCharCode(0xDC00) + ' update</title><description>Valid 😀 and invalid ' + String.fromCharCode(0xDFFF) + '</description></item></rss>';
  const item = parseFeed(xml)[0];
  assert.equal(item.id, 'bad-�-id');
  assert.equal(item.title, 'Route � update');
  assert.equal(item.description, 'Valid 😀 and invalid �');
});

test('CDATA and comments cannot terminate an enclosing feed item', () => {
  const xml = '<rss><item><guid>bounded</guid><title>Road update</title>' +
    '<description><![CDATA[Example source contains </item> and <entry> tokens]]></description>' +
    '<!-- a comment with </item> must not close the item -->' +
    '<summary>Still inside the same item</summary></item></rss>';
  const items = parseFeed(xml);
  assert.equal(items.length, 1);
  assert.equal(items[0].description, 'Example source contains and tokens');
});

test('DTD declarations and processing instructions are ignored when locating feed entries', () => {
  const xml = '<?xml version="1.0"?>' +
    '<!DOCTYPE rss [<!ENTITY fake "<item><title>not a real item</title></item>">]>' +
    '<rss><item><guid>real</guid><title>Real update</title></item></rss>';
  const items = parseFeed(xml);
  assert.equal(items.length, 1);
  assert.equal(items[0].id, 'real');
  assert.equal(items[0].title, 'Real update');
});

test('unterminated XML special sections fail closed with a bounded parser error', () => {
  assert.throws(() => parseFeed('<rss><item><title><![CDATA[never closes</title></item></rss>'), /unterminated CDATA/);
  assert.throws(() => parseFeed('<rss><!-- never closes <item>'), /unterminated XML comment/);
  assert.throws(() => parseFeed('<rss><?pi never closes <item>'), /unterminated processing instruction/);
  assert.throws(() => parseFeed('<!DOCTYPE rss [<!ENTITY x "broken">'), /unterminated document type/);
});

test('feed input is rejected above the downloader byte limit', () => {
  assert.throws(() => parseFeed('<rss>' + 'x'.repeat(1_500_000) + '</rss>'), { name: 'RangeError', message: /1500000 bytes/ });
});

test('absolute feed links without a base URL still reject unsafe schemes', () => {
  const xml = '<rss><item><guid>safe</guid><title>Safe</title><link>https://news.example/story</link></item>' +
    '<item><guid>unsafe</guid><title>Unsafe</title><link>javascript:alert(1)</link></item></rss>';
  const items = parseFeed(xml);
  assert.equal(items[0].link, 'https://news.example/story');
  assert.equal(items[1].link, '');
});

test('bounded extraction returns at most the requested number from large feeds', () => {
  const items = Array.from({ length: 10_000 }, (_, index) =>
    `<item><guid>${index}</guid><title>Item ${index}</title><description><![CDATA[Example </item> ${index}]]></description></item>`
  ).join('');
  const xml = `<rss>${items}</rss>`;
  assert.ok(Buffer.byteLength(xml, 'utf8') < 1_500_000);
  const parsed = parseFeed(xml, 25, 'https://feeds.example/rss');
  assert.equal(parsed.length, 25);
  assert.equal(parsed[0].id, '0');
  assert.equal(parsed[24].id, '24');
  assert.equal(parsed[24].description, 'Example 24');
});


test('tag-like text inside CDATA and comments cannot shadow real feed fields', () => {
  const xml = '<rss><item><description><![CDATA[<title>untrusted</title>]]></description>' +
    '<!-- <title>commented</title> -->' +
    '<title data-note="a > b">Actual title</title><guid>real-title</guid></item></rss>';
  const item = parseFeed(xml)[0];
  assert.equal(item.title, 'Actual title');
  assert.equal(item.description, 'untrusted');
});

test('DTD internal subsets with quoted delimiters and comments do not expose fake entries', () => {
  const xml = '<!DOCTYPE rss [<!-- ] > in a comment -->' +
    '<!ENTITY fake "a > b <item><title>fake</title></item>">]' +
    '<rss><item><guid>real-dtd</guid><title>Real entry</title></item></rss>';
  const items = parseFeed(xml);
  assert.equal(items.length, 1);
  assert.equal(items[0].id, 'real-dtd');
});
