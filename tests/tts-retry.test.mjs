import test from 'node:test';
import assert from 'node:assert/strict';
import { retryTtsRecord } from '../apps/api/src/tts-retry.js';

const ids={id:'123e4567-e89b-42d3-a456-426614174000',companyId:'123e4567-e89b-42d3-a456-426614174001',userId:'123e4567-e89b-42d3-a456-426614174002'};
function fakePool(row){
 const calls=[];
 const client={query:async(sql,params=[])=>{
  calls.push({sql,params});
  if(sql==='BEGIN'||sql==='COMMIT'||sql==='ROLLBACK')return{rowCount:0,rows:[]};
  if(sql.startsWith('SELECT status'))return{rowCount:row?1:0,rows:row?[row]:[]};
  if(sql.startsWith('UPDATE'))return{rowCount:1,rows:[{id:ids.id}]};
  if(sql.startsWith('INSERT INTO audit_logs'))return{rowCount:1,rows:[]};
  throw new Error('Unexpected SQL: '+sql);
 },release:()=>{calls.push({sql:'RELEASE'});}};
 return{pool:{connect:async()=>client},calls};
}

test('manual retry resets failed TTS state and writes an audit event in one transaction',async()=>{
 const f=fakePool({status:'approved',audio_files:{},in_progress:false});
 const result=await retryTtsRecord(f.pool,'announcement',ids);
 assert.deepEqual(result,{status:'queued'});
 const update=f.calls.find(call=>call.sql.startsWith('UPDATE'));
 assert.match(update.sql,/audio_files='\{\}'::jsonb,tts_attempts=0,tts_retry_at=NULL,tts_last_error=NULL/);
 assert.deepEqual(update.params,[ids.id,ids.companyId]);
 assert.ok(f.calls.some(call=>call.sql.startsWith('INSERT INTO audit_logs')));
 assert.equal(f.calls.at(-2).sql,'COMMIT');
});

test('manual retry refuses an active worker lease without changing the record',async()=>{
 const f=fakePool({status:'approved',audio_files:{},in_progress:true});
 assert.deepEqual(await retryTtsRecord(f.pool,'info',ids),{status:'in_progress'});
 assert.ok(!f.calls.some(call=>call.sql.startsWith('UPDATE')));
 assert.ok(f.calls.some(call=>call.sql==='ROLLBACK'));
});

test('manual retry refuses completed audio and unsupported workflow states',async()=>{
 const ready=fakePool({status:'scheduled',audio_files:{tg:'a',ru:'b',en:'c'},in_progress:false});
 assert.deepEqual(await retryTtsRecord(ready.pool,'announcement',ids),{status:'ready'});
 const draft=fakePool({status:'draft',audio_files:{},in_progress:false});
 assert.deepEqual(await retryTtsRecord(draft.pool,'announcement',ids),{status:'not_retryable'});
});

test('manual retry validates identifiers and record types before database access',async()=>{
 const f=fakePool(null);
 await assert.rejects(()=>retryTtsRecord(f.pool,'unknown',ids),/Unsupported/);
 await assert.rejects(()=>retryTtsRecord(f.pool,'info',{...ids,id:'bad'}),/UUID/);
 assert.equal(f.calls.length,0);
});
