import { randomUUID } from 'node:crypto';
export const TTS_CLAIM_LEASE_MS = 10 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const RECORDS = {
  info: { table: 'information_items', claim: "record.status='approved'", active: "status='approved'", next: 'queued' },
  announcement: { table: 'announcements', claim: "record.status IN ('approved','scheduled') AND record.audio_files='{}'::jsonb", active: "status IN ('approved','scheduled') AND audio_files='{}'::jsonb", next: 'scheduled' }
};
function config(kind) { if (!RECORDS[kind]) throw new TypeError('Unsupported TTS claim record type.'); return RECORDS[kind]; }
function uuid(value, label) { if (!UUID.test(String(value || ''))) throw new TypeError(label + ' must be a UUID.'); return String(value); }
export async function claimTtsRecord(pool, kind, recordId, { token = randomUUID(), leaseMs = TTS_CLAIM_LEASE_MS } = {}) {
  const c=config(kind), id=uuid(recordId,'TTS record ID'), claimToken=uuid(token,'TTS claim token');
  if (!Number.isSafeInteger(leaseMs)||leaseMs<60000||leaseMs>1800000) throw new RangeError('TTS claim lease must be between one and thirty minutes.');
  const result=await pool.query(`UPDATE ${c.table} AS record SET tts_claim_token=$1::uuid,tts_claimed_at=NOW() FROM companies AS company WHERE record.id=$2 AND record.company_id=company.id AND ${c.claim} AND (record.tts_retry_at IS NULL OR record.tts_retry_at<=NOW()) AND (record.tts_claim_token IS NULL OR record.tts_claimed_at IS NULL OR record.tts_claimed_at<NOW()-($3::int*INTERVAL '1 millisecond')) RETURNING record.*,record.xmin::text AS row_version,company.slug AS company_slug`,[claimToken,id,leaseMs]);
  return result.rows?.[0]?{...result.rows[0],tts_claim_token:claimToken}:null;
}
export async function completeTtsRecord(pool,kind,{id,token,rowVersion,files}={}) {
  const c=config(kind),recordId=uuid(id,'TTS record ID'),claimToken=uuid(token,'TTS claim token');
  if(!/^[0-9]+$/.test(String(rowVersion||'')))throw new TypeError('TTS row version is required.');
  if(!files||!['tg','ru','en'].every(l=>typeof files[l]==='string'&&files[l]))throw new TypeError('All three TTS language files are required.');
  const r=await pool.query(`UPDATE ${c.table} SET audio_files=$1::jsonb,status=$2,tts_attempts=0,tts_retry_at=NULL,tts_last_error=NULL,tts_claim_token=NULL,tts_claimed_at=NULL WHERE id=$3 AND tts_claim_token=$4::uuid AND xmin::text=$5 AND ${c.active} RETURNING id`,[JSON.stringify(files),c.next,recordId,claimToken,String(rowVersion)]);
  return r.rowCount===1;
}
export async function failTtsRecord(pool,kind,{id,token,rowVersion,retryAt,error}={}) {
  const c=config(kind),recordId=uuid(id,'TTS record ID'),claimToken=uuid(token,'TTS claim token');
  if(!/^[0-9]+$/.test(String(rowVersion||'')))throw new TypeError('TTS row version is required.');
  const date=retryAt instanceof Date?retryAt:new Date(retryAt);if(!Number.isFinite(date.getTime()))throw new TypeError('A valid TTS retry time is required.');
  const r=await pool.query(`UPDATE ${c.table} SET tts_attempts=tts_attempts+1,tts_retry_at=$1,tts_last_error=$2,tts_claim_token=NULL,tts_claimed_at=NULL WHERE id=$3 AND tts_claim_token=$4::uuid AND xmin::text=$5 AND ${c.active} RETURNING id`,[date,String(error?.message||error||'TTS generation failed').slice(0,500),recordId,claimToken,String(rowVersion)]);
  return r.rowCount===1;
}
export async function releaseTtsClaim(pool,kind,{id,token}={}) {
  const c=config(kind),recordId=uuid(id,'TTS record ID'),claimToken=uuid(token,'TTS claim token');
  const r=await pool.query(`UPDATE ${c.table} SET tts_claim_token=NULL,tts_claimed_at=NULL WHERE id=$1 AND tts_claim_token=$2::uuid RETURNING id`,[recordId,claimToken]);
  return r.rowCount===1;
}
