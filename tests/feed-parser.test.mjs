import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed } from '../apps/worker/src/feed-parser.js';

test('RSS parsing preserves CDATA and decodes escaped markup and standard entities', () => {
  const xml = `<?xml version="1.0"?><rss><channel><item><guid>story-1</guid><title><![CDATA[Road &amp; weather]]></title><description>&lt;p&gt;Heavy rain &amp; snow&lt;/p&gt;</description><link>https://news.example/story-1</link></item></channel></rss>`;
  assert.deepEqual(parseFeed(xml), [{
    id: 'story-1',
    title: 'Road &amp; weather',
    description: 'Heavy rain & snow',
    link: 'https://news.example/story-1',
    published_at: null
  }]);
});

test('Atom entries read href links and summary text', () => {
  const xml = `<feed><entry><id>tag:news.example,2026:2</id><title>Traffic update</title><link rel="alternate" href="https://news.example/traffic"/><summary>Road closed</summary></entry></feed>`;
  assert.deepEqual(parseFeed(xml), [{
    id: 'tag:news.example,2026:2',
    title: 'Traffic update',
    description: 'Road closed',
    link: 'https://news.example/traffic',
    published_at: null
  }]);
});

test('invalid numeric entities are replaced instead of aborting a feed', () => {
  const xml = '<rss><item><guid>bad-entity</guid><title>Update &#99999999; today</title><description>Value &#xD800; received</description></item></rss>';
  const items = parseFeed(xml);
  assert.equal(items.length, 1);
  assert.equal(items[0].title, 'Update � today');
  assert.equal(items[0].description, 'Value � received');
});

test('feed parsing enforces the requested item limit and field bounds', () => {
  const xml = '<rss><item><guid>1</guid><title>' + 'A'.repeat(700) + '</title><description>' + 'B'.repeat(6000) + '</description></item><item><guid>2</guid><title>Second</title></item></rss>';
  const items = parseFeed(xml, 1);
  assert.equal(items.length, 1);
  assert.equal(items[0].title.length, 500);
  assert.equal(items[0].description.length, 5000);
});

test('relative feed links resolve against the source URL and unsafe schemes are discarded', () => {
  const xml = '<rss><item><guid>relative</guid><title>Relative link</title><link>/updates/road</link></item><item><guid>unsafe</guid><title>Unsafe link</title><link>javascript:alert(1)</link></item></rss>';
  const items = parseFeed(xml, 25, 'https://feeds.example.org/rss/latest.xml');
  assert.equal(items[0].link, 'https://feeds.example.org/updates/road');
  assert.equal(items[1].link, '');
});

test('protocol-relative Atom links resolve to HTTPS source origin', () => {
  const xml = '<feed><entry><id>atom-1</id><title>Atom item</title><link href="//news.example.org/item/1"/></entry></feed>';
  const items = parseFeed(xml, 25, 'https://feeds.example.org/atom.xml');
  assert.equal(items[0].link, 'https://news.example.org/item/1');
});

test('items without GUID, ID or link use a stable content fingerprint', () => {
  const first = '<rss><item><title>Road update</title><description>North route is closed</description></item></rss>';
  const changed = '<rss><item><title>Road update</title><description>South route is closed</description></item></rss>';
  const firstId = parseFeed(first)[0].id;
  assert.match(firstId, /^sha256:[a-f0-9]{64}$/);
  assert.equal(parseFeed(first)[0].id, firstId);
  assert.notEqual(parseFeed(changed)[0].id, firstId);
});

test('RSS content:encoded is used when description is absent', () => {
  const xml = '<rss><item><guid>encoded-1</guid><title>Road report</title><content:encoded><![CDATA[<p>Bridge <strong>closed</strong></p>]]></content:encoded></item></rss>';
  assert.equal(parseFeed(xml)[0].description, 'Bridge closed');
});


test('Atom parser prefers alternate article links over self and enclosure links', () => {
  const xml = '<feed><entry><id>atom-links</id><title>Road update</title>' +
    '<link rel="self" href="https://news.example/entry/1"/>' +
    '<link rel="enclosure" href="https://news.example/audio.mp3"/>' +
    '<link rel="alternate" type="text/html" href="https://news.example/story/1?ref=feed&amp;lang=en"/>' +
    '</entry></feed>';
  assert.equal(parseFeed(xml, 25, 'https://feeds.example/feed')[0].link,
    'https://news.example/story/1?ref=feed&lang=en');
});

test('Atom parser ignores a self link when no alternate article link exists', () => {
  const xml = '<feed><entry><id>atom-self-only</id><title>Feed metadata</title>' +
    '<link rel="self" href="https://feeds.example/atom.xml"/></entry></feed>';
  assert.equal(parseFeed(xml, 25, 'https://feeds.example/atom.xml')[0].link, '');
});

test('fallback fingerprints distinguish delimiter-like text across RSS fields', () => {
  const first = '<rss><item><title>A\\0B</title><description>C</description></item></rss>';
  const second = '<rss><item><title>A</title><description>B\\0C</description></item></rss>';
  const firstId = parseFeed(first)[0].id;
  const secondId = parseFeed(second)[0].id;
  assert.match(firstId, /^sha256:[a-f0-9]{64}$/);
  assert.match(secondId, /^sha256:[a-f0-9]{64}$/);
  assert.notEqual(firstId, secondId);
});

test('XML 1.0 forbidden numeric and literal control characters are replaced', () => {
  const xml = '<rss><item><guid>bad&#0;id</guid><title>Control&#x1F; and ' +
    String.fromCharCode(1) + ' text</title></item></rss>';
  const item = parseFeed(xml)[0];
  assert.equal(item.id, 'bad�id');
  assert.equal(item.title, 'Control� and � text');
  assert.doesNotMatch(item.title, /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/);
});

test('oversized external feed identifiers are replaced with stable bounded hashes', () => {
  const xml = '<rss><item><guid>' + 'x'.repeat(1200) + '</guid><title>Large identifier</title></item></rss>';
  const first = parseFeed(xml)[0].id;
  assert.match(first, /^sha256:[a-f0-9]{64}$/);
  assert.equal(parseFeed(xml)[0].id, first);
});

test('CDATA text keeps entity-looking sequences literal while stripping embedded HTML tags', () => {
  const xml = '<rss><item><guid>literal-cdata</guid>' +
    '<title><![CDATA[Road &amp; weather]]></title>' +
    '<description><![CDATA[Bridge &amp; <strong>closed</strong>]]></description>' +
    '</item></rss>';
  const item = parseFeed(xml)[0];
  assert.equal(item.title, 'Road &amp; weather');
  assert.equal(item.description, 'Bridge &amp; closed');
});


test('RSS and Atom publication timestamps are normalized to UTC ISO strings', () => {
  const rss = '<rss><item><guid>dated-rss</guid><title>Road update</title><pubDate>Tue, 02 Dec 2026 12:00:00 GMT</pubDate></item></rss>';
  const atom = '<feed><entry><id>dated-atom</id><title>Traffic update</title><updated>2026-12-02T11:45:00+05:00</updated></entry></feed>';
  assert.equal(parseFeed(rss)[0].published_at, '2026-12-02T12:00:00.000Z');
  assert.equal(parseFeed(atom)[0].published_at, '2026-12-02T06:45:00.000Z');
});

test('invalid or absent publication timestamps remain null', () => {
  const xml = '<rss><item><guid>invalid-date</guid><title>Road update</title><pubDate>not a date</pubDate></item><item><guid>no-date</guid><title>Other update</title></item></rss>';
  assert.equal(parseFeed(xml)[0].published_at, null);
  assert.equal(parseFeed(xml)[1].published_at, null);
});


test('literal and entity-encoded CDATA marker lookalikes remain ordinary feed text', () => {
  const marker = '\uE000WAYLINECDATA0\uE001';
  const xml = '<rss><item><guid>marker-collision</guid><title>' + marker +
    '</title><description>&#57344;WAYLINECDATA0&#57345; <![CDATA[real cdata]]></description></item></rss>';
  const item = parseFeed(xml)[0];
  assert.equal(item.title, marker);
  assert.equal(item.description, marker + ' real cdata');
});

test('ordinary HTML roots are rejected even if the page includes feed-like elements', () => {
  const pages = [
    '<!DOCTYPE html><html><body><item><title>Not a feed item</title></item></body></html>',
    '<?xml version="1.0"?><!-- proxy --><HTML lang="en"><body>Maintenance</body></HTML>',
    '<!DOCTYPE html><head><title>Offline</title></head><body>Maintenance</body>',
    '<body>Maintenance</body>'
  ];
  for (const xml of pages) {
    assert.throws(() => parseFeed(xml), /HTML page instead of an RSS or Atom feed/);
  }
});

test('HTML-like text in legitimate feed metadata does not reject RSS, Atom or RDF items', () => {
  const rss = '<?xml version="1.0"?><!-- <html> is not a root -->' +
    '<rss><channel><item><guid>rss</guid><title>RSS update</title><description><![CDATA[<html><body>Body</body></html>]]></description></item></channel></rss>';
  const atom = '<feed xmlns="http://www.w3.org/2005/Atom"><entry><id>atom</id><title>Atom update</title>' +
    '<content type="html">&lt;html&gt;Body&lt;/html&gt;</content></entry></feed>';
  const rdf = '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns="http://purl.org/rss/1.0/">' +
    '<item><title>RDF update</title><link>https://feed.example.invalid/rdf</link></item></rdf:RDF>';
  assert.equal(parseFeed(rss)[0].id, 'rss');
  assert.equal(parseFeed(atom)[0].id, 'atom');
  assert.equal(parseFeed(rdf)[0].title, 'RDF update');
});

const atomNs = 'http://www.w3.org/2005/Atom';

test('Atom recognizes mixed namespace bindings, ignores extensions, and restores scoped bindings', () => {
  const xml = '<a:feed xmlns:a="'+atomNs+'" xmlns="'+atomNs+'" xmlns:x="urn:fixture:foreign">'+
    '<x:entry><id>urn:fixture:foreign</id><title>Foreign extension</title></x:entry>'+
    '<entry xmlns=""><id>urn:fixture:reset</id><title>Reset namespace</title></entry>'+
    '<a:entry xmlns:a="urn:fixture:foreign"><a:title>Rebound entry</a:title></a:entry>'+
    '<x:extension><a:entry><a:title>Nested entry</a:title></a:entry></x:extension>'+
    '<entry><id>urn:fixture:real</id><x:title>Foreign title</x:title>'+
      '<a:title xmlns:a="urn:fixture:foreign">Rebound title</a:title>'+
      '<title xmlns="">Reset title</title><a:title data-note="a > b">Actual title</a:title>'+
      '<summary><![CDATA[News <b>update</b>]]></summary>'+
      '<a:updated>2026-12-23T05:00:00+05:00</a:updated>'+
      '<a:link rel="self" href="https://feeds.example.invalid/atom"/>'+
      '<x:link href="https://foreign.example.invalid/"/>'+
      '<b:link xmlns:b="'+atomNs+'" rel="alternate" href="/article?lang=tg&amp;v=1"/>'+
    '</entry>'+
    '<a:entry><a:id>urn:fixture:next</a:id><a:title>Next</a:title></a:entry></a:feed>';
  assert.deepEqual(parseFeed(xml, 25, 'https://feeds.example.invalid/atom'), [
    {id:'urn:fixture:real', title:'Actual title', description:'News update',
      link:'https://feeds.example.invalid/article?lang=tg&v=1', published_at:'2026-12-23T00:00:00.000Z'},
    {id:'urn:fixture:next', title:'Next', description:'',link:'',published_at:null}
  ]);
});

test('standalone Atom Entry uses its declared namespace and never accepts foreign root entries', () => {
  const xml = '<entry xmlns="http://www.w3.org/2005/At&#111;m"><id>urn:fixture:standalone</id><title>Standalone</title><content>Report</content><link href="javascript:alert(1)"/></entry>';
  assert.deepEqual(parseFeed(xml), [{id:'urn:fixture:standalone',title:'Standalone',description:'Report',link:'',published_at:null}]);
  assert.deepEqual(parseFeed('<feed xmlns="urn:fixture:foreign"><entry><id>foreign</id><title>Foreign</title></entry></feed>'), []);
});

test('Atom item and output bounds survive namespace-aware extraction', () => {
  const entries = Array.from({ length: 1000 }, (_, i) =>
    '<a:entry><a:id>'+i+'</a:id><a:title>'+('X'.repeat(700))+'</a:title><a:summary>Summary</a:summary></a:entry>').join('');
  const xml = '<a:feed xmlns:a="'+atomNs+'"><a:entry/>'+entries+'</a:feed>';
  assert.ok(Buffer.byteLength(xml,'utf8') < 1_500_000);
  const result = parseFeed(xml, 7);
  assert.equal(result.length,7);
  assert.equal(result[0].id,'0');
  assert.equal(result.at(-1).id,'6');
  assert.equal(result[0].title.length,500);
});

test('explicit Atom malformed nesting fails instead of silently clearing the source error', () => {
  const xml = '<a:feed xmlns:a="'+atomNs+'"><a:entry><a:title>Unfinished</a:title></a:feed>';
  assert.throws(()=>parseFeed(xml),/mismatched Atom elements/);
});

test('explicit Atom nesting is bounded independently of feed byte length', () => {
  const xml = '<a:feed xmlns:a="'+atomNs+'">'+'<extension>'.repeat(300)+'</extension>'.repeat(300)+'</a:feed>';
  assert.ok(Buffer.byteLength(xml,'utf8') < 1_500_000);
  assert.throws(()=>parseFeed(xml),{name:'RangeError',message:/element nesting limit/});
});
