import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { mapWithConcurrency } from '../apps/worker/src/bounded-concurrency.js';
import { TTS_CLAIM_LEASE_MS } from '../apps/worker/src/tts-claim.js';

const source = readFileSync(new URL('../apps/worker/src/collector.js', import.meta.url), 'utf8');
const from = source.indexOf('async function processTtsCandidate(');
const to = source.indexOf('let busy=false,stopping=false;', from);
assert.ok(from >= 0 && to > from);

test('a fresh collector re-queries eligible TTS rows and never dispatches pending or already processed records', async () => {
  const rows = [
    { id: 'review', type: 'info', status: 'pending' },
    { id: 'news', type: 'info', status: 'approved' },
    { id: 'draft', type: 'announcement', status: 'draft' },
    { id: 'approved', type: 'announcement', status: 'approved' },
    { id: 'scheduled', type: 'announcement', status: 'scheduled' },
    { id: 'already-rendered', type: 'announcement', status: 'scheduled', hasAudio: true },
    { id: 'expired', type: 'announcement', status: 'approved', expired: true },
    { id: 'retry-later', type: 'announcement', status: 'approved', retryLater: true },
    { id: 'active-claim', type: 'announcement', status: 'approved', claimed: true },
  ];
  const claims = [], queries = [];
  const pool = {
    async query(sql, args) {
      queries.push(sql);
      assert.equal(args[0], TTS_CLAIM_LEASE_MS);
      assert.match(sql, /tts_retry_at IS NULL OR [ai]\.tts_retry_at<=NOW\(\)/);
      assert.match(sql, /tts_claimed_at<NOW\(\)-\(\$1::int\*INTERVAL '1 millisecond'\)/);
      if (sql.includes('FROM information_items')) {
        assert.match(sql, /i\.status='approved'/);
        return {rows:rows.filter(row=>row.type==='info'&&row.status==='approved')};
      }
      assert.match(sql, /a\.status IN \('approved','scheduled'\)/);
      assert.match(sql, /a\.audio_files='\{\}'::jsonb/);
      assert.match(sql, /a\.expires_at IS NULL OR a\.expires_at>NOW\(\)/);
      return {rows:rows.filter(row=>row.type==='announcement'&&
        ['approved','scheduled'].includes(row.status)&&!row.hasAudio&&!row.expired&&!row.retryLater&&!row.claimed)};
    },
  };
  const freshWorker = () => vm.runInNewContext(source.slice(from,to)+'\nprocessApprovedAudio;', {
    pool, stopping:false, ttsUrl:'fixture', ttsKey:'fixture', ttsConcurrency:1,
    TTS_CLAIM_LEASE_MS, mapWithConcurrency,
    async claimTtsRecord(db,kind,id) {
      assert.equal(db,pool);
      claims.push([kind,id]);
      return null; // The fake claim boundary never launches audio generation.
    },
    createAudio(){ throw new Error('Synthetic queue test must not synthesize audio'); },
  });

  await freshWorker()();
  assert.deepEqual(claims,[['info','news'],['announcement','approved'],['announcement','scheduled']]);
  rows.find(row=>row.id==='approved').hasAudio=true;
  rows.find(row=>row.id==='active-claim').claimed=false;
  claims.length=0;
  await freshWorker()();
  assert.equal(queries.length,4);
  assert.deepEqual(claims,[['info','news'],['announcement','scheduled'],['announcement','active-claim']]);
});
