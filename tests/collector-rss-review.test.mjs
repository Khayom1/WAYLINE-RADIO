import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parseFeed } from '../apps/worker/src/feed-parser.js';
import { mapWithConcurrency } from '../apps/worker/src/bounded-concurrency.js';
import { TTS_CLAIM_LEASE_MS } from '../apps/worker/src/tts-claim.js';

const collector = readFileSync(new URL('../apps/worker/src/collector.js', import.meta.url), 'utf8');
const schema = readFileSync(new URL('../database/migrations/001_initial.sql', import.meta.url), 'utf8');
function slice(start, stop) {
  const from = collector.indexOf(start), to = collector.indexOf(stop, from);
  assert.ok(from >= 0 && to > from);
  return collector.slice(from, to);
}

const atomNamespace = 'http://www.w3.org/2005/Atom';
for (const variant of ['RSS', 'default Atom', 'atom:', 'news:']) test(
  'a collected '+variant+' item is staged for review and is not sent to enabled TTS', async () => {
  const table = schema.match(/CREATE TABLE IF NOT EXISTS information_items \(([\s\S]*?)\n\);/);
  assert.ok(table);
  const status = table[1].match(/status\s+VARCHAR\(16\)\s+NOT NULL\s+DEFAULT '([^']+)'/);
  assert.equal(status?.[1], 'pending');
  const source = { id:'fixture-source',company_id:'fixture-company', name:'Test feed',
    original_language:'tg',feed_url:'https://feed.example.invalid/news.xml' };
  const rss = '<rss version="2.0"><channel><title>Fixture feed</title><item>' +
    '<guid>item-1</guid><title>Хабари роҳ</title><description>Роҳ кушода аст.</description>' +
    '<link>https://feed.example.invalid/item-1</link>' +
    '<pubDate>Wed, 23 Dec 2026 00:00:00 GMT</pubDate></item></channel></rss>';
  const prefix = variant.endsWith(':') ? variant : '';
  const el = (name, body) => '<'+prefix+name+'>'+body+'</'+prefix+name+'>';
  const updated = '2026-12-23T05:00:00+05:00';
  const xml = variant === 'RSS' ? rss : '<'+prefix+'feed xmlns'+(prefix ? ':'+prefix.slice(0,-1) : '')+'="'+atomNamespace+'">'+
    el('id','urn:fixture:feed')+el('title','Fixture feed')+el('updated',updated)+el('author',el('name','Fixture'))+
    el('entry',el('id','urn:fixture:item-1')+el('title','Хабари роҳ')+el('summary','Роҳ кушода аст.')+el('updated',updated)+
    '<'+prefix+'link rel="alternate" href="https://feed.example.invalid/item-1"/>')+'</'+prefix+'feed>';
  const expectedId = variant === 'RSS' ? 'item-1' : 'urn:fixture:item-1';
  const rows = [], updates = [], claims = [], requests = [], messages = [];
  const db = {
    async query(sql) {
      if (sql.startsWith('SELECT id FROM information_sources')) return { rows:[{ id:source.id }] };
      if (sql.includes('FROM information_items')) {
        assert.match(sql, /i\.status='approved'/);
        return { rows:rows.filter(row => row.status==='approved') };
      }
      assert.match(sql,/FROM announcements/);
      return { rows:[] };
    },
  };
  const client = {
    async query(sql, params) {
      if (sql.startsWith('INSERT INTO information_items')) {
        const columns = sql.match(/information_items\(([^)]+)\)/)[1].split(',');
        assert.deepEqual(columns,['company_id','source_id','external_id','title_original','body_original',
          'original_language','source_url','published_at']);
        assert.match(sql,/ON CONFLICT\(source_id,external_id\) DO NOTHING/);
        if (!rows.some(row => row.params[1]===params[1] && row.params[2]===params[2])) {
          rows.push({ status:status[1],params:Array.from(params) });
        }
        return;
      }
      assert.match(sql,/UPDATE information_sources SET last_checked_at=NOW\(\),last_error=NULL/);
      updates.push(Array.from(params));
    },
  };
  const sandbox = {
    pool:db, stopping:false, maxItems:5, ttsUrl:'fixture', ttsKey:'fixture', ttsConcurrency:1,
    shutdownController:new AbortController(), parseFeed, mapWithConcurrency, TTS_CLAIM_LEASE_MS,
    validateFeedUrl(raw){ assert.equal(raw,source.feed_url); return {valid:true,url:raw}; },
    async downloadPinnedHttps(url){ requests.push(url); return Buffer.from(xml); },
    async withLockedRow(pool,sql,[id],callback){
      assert.equal(pool,db);
      assert.match(sql,/is_enabled=true FOR UPDATE SKIP LOCKED/);
      assert.equal(id,source.id);
      await callback(client,source);
    },
    processTtsCandidate(item){ claims.push(item); },
    console:{ log(){}, error(...args){ messages.push(args.map(String)); } },
  };
  const run = vm.runInNewContext([
    slice('async function fetchFeed(', 'async function synthesize('),
    slice('async function collectFeeds(', 'let timer,stopPromise;'),
    slice('async function processApprovedAudio(', 'let busy=false,stopping=false;'),
    '({collectFeeds,processApprovedAudio})',
  ].join('\n'),sandbox);

  await run.collectFeeds();
  await run.processApprovedAudio();
  await run.collectFeeds(); // Repeated feed does not introduce a second review row.
  assert.deepEqual(requests,[source.feed_url,source.feed_url]);
  assert.deepEqual(rows,[{ status:'pending',params:[source.company_id,source.id,expectedId,'Хабари роҳ',
    'Роҳ кушода аст.','tg','https://feed.example.invalid/item-1','2026-12-23T00:00:00.000Z'] }]);
  assert.deepEqual(updates,[[source.id],[source.id]]);
  assert.deepEqual(claims,[]);
  assert.deepEqual(messages,[]);
});

test('plain text, blank and HTML responses record failures; valid empty RSS and Atom clear them without changing prior rows', async () => {
  const src = { id:'fixture-source', company_id:'fixture-company', name:'Test feed',
    original_language:'en',feed_url:'https://feed.example.invalid/empty.xml' };
  const approved = [{ id:'older-item', title:'Previously reviewed item', status:'approved' }];
  const before = structuredClone(approved);
  const failed=[], cleared=[], log=[];
  const responses = ['Publisher temporarily unavailable. Please try again later.', '  \n ',
    '<!DOCTYPE html><html><head><title>Publisher maintenance detail</title></head><body>Maintenance</body></html>',
    '  <!-- proxy response --><HTML lang="en"><body>Temporarily unavailable</body></HTML>',
    '<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><body>Maintenance</body></html>',
    '<?xml version="1.0"?><rss version="2.0"><channel><title>Fixture</title></channel></rss>',
    '<!-- <html> is a comment --><feed xmlns="http://www.w3.org/2005/Atom"><title>Empty Atom</title></feed>',
    '<a:feed xmlns:a="http://www.w3.org/2005/Atom"><a:id>urn:fixture:empty</a:id><a:title>Empty Atom</a:title><a:updated>2026-12-23T00:00:00Z</a:updated></a:feed>'];
  const client = {
    async query(sql,params) {
      if (sql.includes('last_error=$1')) {
        failed.push(Array.from(params)); return;
      }
      if (sql.includes('last_error=NULL')) {
        cleared.push(Array.from(params)); return;
      }
      approved.push({ changedByUnexpectedWrite:sql });
    },
  };
  const collect = vm.runInNewContext([
    slice('async function fetchFeed(', 'async function synthesize('),
    slice('async function collectFeeds(', 'let timer,stopPromise;'),
    'collectFeeds;',
  ].join('\n'),{
    stopping:false, maxItems:5, shutdownController:new AbortController(), parseFeed,
    pool:{ async query(){ return { rows:[{ id:src.id }] }; } },
    validateFeedUrl(raw){ assert.equal(raw,src.feed_url); return {valid:true,url:raw}; },
    async downloadPinnedHttps(url){ assert.equal(url,src.feed_url); return Buffer.from(responses.shift()); },
    async withLockedRow(_pool,_sql,[id],callback){ assert.equal(id,src.id); await callback(client,src); },
    console:{ log(){}, error(...items){ log.push(items.map(String).join(' ')); } },
  });
  await collect(); await collect();
  assert.equal(failed.length,2);
  assert.equal(cleared.length,0);
  for (const [message,id] of failed) {
    assert.equal(id,src.id);
    assert.match(message,/did not contain XML/i);
    assert.ok(message.length<=500);
    assert.doesNotMatch(message,/Publisher temporarily unavailable/);
  }
  for (let index = 0; index < 3; index++) {
    await collect();
    assert.deepEqual(failed[2 + index], ['The feed response contained an HTML page instead of an RSS or Atom feed.',src.id]);
    assert.equal(cleared.length,0);
    assert.deepEqual(approved,before);
  }
  await collect(); await collect(); await collect();
  assert.equal(log.length,5);
  assert.deepEqual(cleared,[[src.id],[src.id],[src.id]]);
  assert.deepEqual(approved,before);
});
