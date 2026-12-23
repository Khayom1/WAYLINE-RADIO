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

test('a valid collected RSS item is staged for review and is not sent to enabled TTS', async () => {
  const table = schema.match(/CREATE TABLE IF NOT EXISTS information_items \(([\s\S]*?)\n\);/);
  assert.ok(table);
  const status = table[1].match(/status\s+VARCHAR\(16\)\s+NOT NULL\s+DEFAULT '([^']+)'/);
  assert.equal(status?.[1], 'pending');
  const source = { id:'fixture-source',company_id:'fixture-company', name:'Test feed',
    original_language:'tg',feed_url:'https://feed.example.invalid/news.xml' };
  const xml = '<rss version="2.0"><channel><title>Fixture feed</title><item>' +
    '<guid>item-1</guid><title>Хабари роҳ</title><description>Роҳ кушода аст.</description>' +
    '<link>https://feed.example.invalid/item-1</link>' +
    '<pubDate>Wed, 23 Dec 2026 00:00:00 GMT</pubDate></item></channel></rss>';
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
  assert.deepEqual(rows,[{ status:'pending',params:[source.company_id,source.id,'item-1','Хабари роҳ',
    'Роҳ кушода аст.','tg','https://feed.example.invalid/item-1','2026-12-23T00:00:00.000Z'] }]);
  assert.deepEqual(updates,[[source.id],[source.id]]);
  assert.deepEqual(claims,[]);
  assert.deepEqual(messages,[]);
});
