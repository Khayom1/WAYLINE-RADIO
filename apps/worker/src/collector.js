import { Pool } from 'pg';
import { downloadPinnedHttps } from './feed-security.js';
import { validateFeedUrl } from '../../api/src/policy.js';
import { validateTtsEndpoint, validateTtsAudio, cancelTtsResponseBody, ttsRetryDelayMs } from './tts-policy.js';
import { parseFeed } from './feed-parser.js';
import { combineAbortSignals } from './abort-policy.js';
import { createTtsAudioFiles } from './tts-files.js';
import { claimTtsRecord, completeTtsRecord, failTtsRecord, releaseTtsClaim, TTS_CLAIM_LEASE_MS } from './tts-claim.js';
import { withLockedRow } from './tts-row-lock.js';
import { createWorkerHeartbeat } from './worker-heartbeat.js';

const pool=new Pool({ max: 4, connectionTimeoutMillis: 5000, idleTimeoutMillis: 30000, statement_timeout: 30000,connectionString:process.env.DATABASE_URL,ssl:process.env.PGSSLMODE==='require'?{rejectUnauthorized:true}:undefined});
pool.on('error', error => console.error('Unexpected idle PostgreSQL client error:', error));
const heartbeat = createWorkerHeartbeat(pool, { workerName: 'collector' });
const intervalRaw=Number(process.env.COLLECTOR_INTERVAL_MS||300_000);
const interval=Number.isFinite(intervalRaw)?Math.max(60_000,Math.min(3_600_000,intervalRaw)):300_000;
const maxItemsRaw=Number(process.env.COLLECTOR_MAX_ITEMS_PER_SOURCE||25);
const maxItems=Number.isFinite(maxItemsRaw)?Math.min(50,Math.max(1,Math.floor(maxItemsRaw))):25;
const listenerRetentionRaw=Number(process.env.LISTENER_SESSION_RETENTION_DAYS||90);
const listenerRetentionDays=Number.isFinite(listenerRetentionRaw)?Math.min(3650,Math.max(1,Math.floor(listenerRetentionRaw))):90;
let lastListenerStaleCleanupAt=0,lastListenerRetentionAt=0;
const ttsUrl=validateTtsEndpoint(process.env.TTS_API_URL||''),ttsKey=process.env.TTS_API_KEY||'',ttsModel=process.env.TTS_MODEL||'gpt-4o-mini-tts',ttsDir=process.env.TTS_OUTPUT_DIR||'/var/wayline-tts';
const voices={tg:process.env.TTS_VOICE_TG||'alloy',ru:process.env.TTS_VOICE_RU||'alloy',en:process.env.TTS_VOICE_EN||'alloy'};
const shutdownController=new AbortController();
async function fetchFeed(rawUrl){const check=validateFeedUrl(rawUrl);if(!check.valid)throw new Error(check.reason);if(stopping)throw new Error('Worker is stopping.');const xml=(await downloadPinnedHttps(check.url,{maxBytes:1_500_000,timeoutMs:12_000,signal:shutdownController.signal})).toString('utf8');return parseFeed(xml,maxItems,check.url);}
async function synthesize(text,lang){if(!ttsUrl||!ttsKey)throw new Error('TTS is not configured');if(stopping)throw new Error('Worker is stopping.');const disclosure={tg:'Ин паём бо овози тавлидкардаи зеҳни сунъӣ садо медиҳад.',ru:'Это сообщение озвучено искусственным интеллектом.',en:'This message is narrated by an AI-generated voice.'}[lang],abort=combineAbortSignals([shutdownController.signal,AbortSignal.timeout(60000)]);try{const response=await fetch(ttsUrl,{method:'POST',signal:abort.signal,headers:{authorization:'Bearer '+ttsKey,'content-type':'application/json',accept:'audio/mpeg'},body:JSON.stringify({model:ttsModel,voice:voices[lang],input:(disclosure+' '+text).slice(0,4000),response_format:'mp3'})});if(!response.ok){await cancelTtsResponseBody(response);throw new Error('TTS provider returned HTTP '+response.status);}if(!response.body)throw new Error('TTS provider returned an empty response');const declared=Number(response.headers.get('content-length')||0);if(declared>15_000_000){await cancelTtsResponseBody(response);throw new Error('TTS audio exceeds the 15 MB limit');}const reader=response.body.getReader(),chunks=[];let total=0;try{while(true){const{done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>15_000_000){await reader.cancel();throw new Error('TTS audio exceeds the 15 MB limit');}chunks.push(Buffer.from(value));}}finally{reader.releaseLock();}return validateTtsAudio(response.headers.get('content-type'),Buffer.concat(chunks,total));}finally{abort.dispose();}}

async function createAudio(companySlug,recordId,content,kind){
 return createTtsAudioFiles({
  outputDir:ttsDir,
  companySlug,
  recordId,
  content,
  kind,
  synthesize,
  shouldStop:()=>stopping
 });
}
async function processApprovedAudio() {
 if (!ttsUrl || !ttsKey) return;

 const information = await pool.query(
  "SELECT i.id FROM information_items i WHERE i.status='approved' AND (i.tts_retry_at IS NULL OR i.tts_retry_at<=NOW()) AND (i.tts_claim_token IS NULL OR i.tts_claimed_at IS NULL OR i.tts_claimed_at<NOW()-($1::int*INTERVAL '1 millisecond')) ORDER BY COALESCE(i.tts_retry_at,i.created_at),i.created_at LIMIT 20",
  [TTS_CLAIM_LEASE_MS]
 );
 for (const candidate of information.rows) {
  if (stopping) break;
  try {
   const item = await claimTtsRecord(pool, 'info', candidate.id);
   if (!item) continue;
   try {
    const files = await createAudio(item.company_slug, item.id, item, 'info');
    if (stopping) {
     await releaseTtsClaim(pool, 'info', { id: item.id, token: item.tts_claim_token });
     break;
    }
    const completed = await completeTtsRecord(pool, 'info', {
     id: item.id, token: item.tts_claim_token, rowVersion: item.row_version, files
    });
    if (completed) console.log('TTS queued information', item.id);
    else {
     await releaseTtsClaim(pool, 'info', { id: item.id, token: item.tts_claim_token });
     console.warn('Discarded stale information TTS result', item.id);
    }
   } catch (error) {
    if (stopping) {
     await releaseTtsClaim(pool, 'info', { id: item.id, token: item.tts_claim_token }).catch(() => {});
     throw error;
    }
    const retryAt = new Date(Date.now() + ttsRetryDelayMs(item.tts_attempts));
    const recorded = await failTtsRecord(pool, 'info', {
     id: item.id, token: item.tts_claim_token, rowVersion: item.row_version, retryAt, error
    });
    if (!recorded) await releaseTtsClaim(pool, 'info', { id: item.id, token: item.tts_claim_token });
    console.error('Information TTS failed', item.id, error.message, 'retry at', retryAt.toISOString());
   }
  } catch (error) {
   if (!stopping) console.error('Information TTS claim failed', candidate.id, error.message);
  }
 }

 if (stopping) return;
 const announcements = await pool.query(
  "SELECT a.id FROM announcements a WHERE a.status IN ('approved','scheduled') AND a.audio_files='{}'::jsonb AND (a.tts_retry_at IS NULL OR a.tts_retry_at<=NOW()) AND (a.tts_claim_token IS NULL OR a.tts_claimed_at IS NULL OR a.tts_claimed_at<NOW()-($1::int*INTERVAL '1 millisecond')) ORDER BY COALESCE(a.tts_retry_at,a.created_at),a.created_at LIMIT 20",
  [TTS_CLAIM_LEASE_MS]
 );
 for (const candidate of announcements.rows) {
  if (stopping) break;
  try {
   const item = await claimTtsRecord(pool, 'announcement', candidate.id);
   if (!item) continue;
   try {
    const files = await createAudio(item.company_slug, item.id, item, 'announcement');
    if (stopping) {
     await releaseTtsClaim(pool, 'announcement', { id: item.id, token: item.tts_claim_token });
     break;
    }
    const completed = await completeTtsRecord(pool, 'announcement', {
     id: item.id, token: item.tts_claim_token, rowVersion: item.row_version, files
    });
    if (completed) console.log('TTS queued announcement', item.id);
    else {
     await releaseTtsClaim(pool, 'announcement', { id: item.id, token: item.tts_claim_token });
     console.warn('Discarded stale announcement TTS result', item.id);
    }
   } catch (error) {
    if (stopping) {
     await releaseTtsClaim(pool, 'announcement', { id: item.id, token: item.tts_claim_token }).catch(() => {});
     throw error;
    }
    const retryAt = new Date(Date.now() + ttsRetryDelayMs(item.tts_attempts));
    const recorded = await failTtsRecord(pool, 'announcement', {
     id: item.id, token: item.tts_claim_token, rowVersion: item.row_version, retryAt, error
    });
    if (!recorded) await releaseTtsClaim(pool, 'announcement', { id: item.id, token: item.tts_claim_token });
    console.error('Announcement TTS failed', item.id, error.message, 'retry at', retryAt.toISOString());
   }
  } catch (error) {
   if (!stopping) console.error('Announcement TTS claim failed', candidate.id, error.message);
  }
 }
}
let busy=false,stopping=false;async function cleanupListenerSessions(){
 const now=Date.now();
 if(now-lastListenerStaleCleanupAt>=5*60*1000){
  const stale=await pool.query("UPDATE station_listen_sessions SET ended_at=last_seen_at WHERE ended_at IS NULL AND last_seen_at < NOW()-INTERVAL '15 minutes'");
  lastListenerStaleCleanupAt=now;
  if(stale.rowCount)console.log('Closed',stale.rowCount,'stale listener sessions');
 }
 if(now-lastListenerRetentionAt>=24*60*60*1000){
  const pruned=await pool.query("DELETE FROM station_listen_sessions WHERE ended_at IS NOT NULL AND ended_at < NOW()-($1::int*INTERVAL '1 day')",[listenerRetentionDays]);
  lastListenerRetentionAt=now;
  console.log('Pruned',pruned.rowCount,'listener sessions older than',listenerRetentionDays,'days');
 }
}
async function tick(){if(busy||stopping)return;busy=true;try{await collectFeeds();if(!stopping)await processApprovedAudio();if(!stopping)await cleanupListenerSessions();}catch(e){console.error('Worker cycle failed:',e);}finally{busy=false;}}
async function collectFeeds() {
 const sources = await pool.query('SELECT id FROM information_sources WHERE is_enabled=true ORDER BY created_at');
 for (const candidate of sources.rows) {
  if (stopping) break;
  try {
   await withLockedRow(
    pool,
    'SELECT * FROM information_sources WHERE id=$1 AND is_enabled=true FOR UPDATE SKIP LOCKED',
    [candidate.id],
    async (client, source) => {
     try {
      const items = await fetchFeed(source.feed_url);
      if (stopping) return;
      for (const item of items) {
       if (stopping) break;
       await client.query(
        'INSERT INTO information_items(company_id,source_id,external_id,title_original,body_original,original_language,source_url,published_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8::timestamptz) ON CONFLICT(source_id,external_id) DO NOTHING',
        [source.company_id, source.id, item.id, item.title, item.description, source.original_language, item.link || source.feed_url, item.published_at]
       );
      }
      if (stopping) return;
      await client.query('UPDATE information_sources SET last_checked_at=NOW(),last_error=NULL WHERE id=$1', [source.id]);
      console.log('Collected', items.length, 'items from', source.name);
     } catch (error) {
      if (stopping) throw error;
      await client.query(
       'UPDATE information_sources SET last_checked_at=NOW(),last_error=$1 WHERE id=$2',
       [String(error.message).slice(0, 500), source.id]
      );
      console.error('Source error:', source.name, error.message);
     }
    }
   );
  } catch (error) {
   if (!stopping) console.error('Source claim failed:', candidate.id, error.message);
  }
 }
}
let timer,stopPromise;
async function stop(){if(stopPromise)return stopPromise;stopping=true;clearInterval(timer);shutdownController.abort(new Error('Worker is shutting down.'));stopPromise=(async()=>{while(busy)await new Promise(resolve=>setTimeout(resolve,20));await heartbeat.stop();await pool.end();process.exit(0);})();return stopPromise;}
const handleStop=()=>{stop().catch(error=>{console.error('Worker shutdown failed:',error);process.exit(1);});};
process.on('SIGTERM',handleStop);process.on('SIGINT',handleStop);
await heartbeat.start();
await tick();
if(!stopping){timer=setInterval(tick,interval);console.log('WAYLINE worker running; interval',interval,'ms; TTS '+(ttsUrl&&ttsKey?'enabled':'disabled'));}
