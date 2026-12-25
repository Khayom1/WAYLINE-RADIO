import * as rights from '../apps/worker/src/rights-fence.js';
import assert from 'node:assert/strict';import {test} from 'node:test';import vm from 'node:vm';import {EventEmitter} from 'node:events';import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../apps/worker/src/broadcaster.js',import.meta.url),'utf8');
const functions=source.slice(source.indexOf('function requestStalledChildStop('),source.indexOf('const BROADCAST_READINESS'));
const drain=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(){
 const child=new EventEmitter();child.exitCode=null;child.signalCode=null;child.stdout=new EventEmitter();child.stdout.setEncoding=()=>{};
 const jobs=new Map(),stops=[],releases=[],removes=[],records=[];let monitorStops=0,restarts=0,monitor;
 const ctx={ ...rights,rightsNow:()=>0,catalogEpoch:0,expiredAtRead:new Map(),jobs,process:{env:{}},ICECAST_HOST:'fixture.invalid',ICECAST_PORT:9000,SOURCE_PASSWORD:'fixture',BITRATE:'64k',PROGRESS_STATS_PERIOD_SECONDS:5,PROGRESS_TIMEOUT_MS:20000,
 icecastOutputArgs:()=>[],spawn:()=>child,createFfmpegProgressMonitor:o=>(monitor=o,{start(){},stop(){monitorStops++},write(){}}),
 nextBroadcastRestartAttempt:a=>{restarts++;return a+1},broadcastRestartDelayMs:()=>1000,
 stopChild(c){assert.equal(c,child);return new Promise(resolve=>stops.push(resolve))},
 rm:async path=>{removes.push(path)},lockManager:{async release(slug){releases.push(slug)}},
 console:{log(){},warn(...a){records.push(a)},error(...a){records.push(a)}}
 };
 const api=vm.runInNewContext(functions+'\n({startJob,stopJob,requestStalledChildStop})',ctx);
 api.startJob('station',[{id:'fixture',company:'fixture',audio_file_path:'inert',cutoff:null}],'/fixture/own-playlist','sig');child.emit('spawn');
 const job=jobs.get('station');
 return {...api,jobs,job,stops,releases,removes,child,monitorStops:()=>monitorStops,restarts:()=>restarts,
  watchdog:()=>monitor.onStall({elapsedMs:20000,lastProgress:null}),
  finish(ok){if(ok){child.signalCode='SIGTERM';child.emit('exit',null,'SIGTERM');child.emit('close',null,'SIGTERM')};for(const f of stops.splice(0))f(ok);}
 };
}
test('deliberate stop then watchdog/pipe-error shares one termination and cleanup',async()=>{
 const f=fixture();const deliberate=f.stopJob('station');await drain();const watch=f.watchdog();f.child.stdout.emit('error',Error('synthetic'));await drain();const n=f.stops.length;f.finish(true);await Promise.all([deliberate,watch]);assert.equal(n,1);assert.deepEqual(f.releases,['station']);assert.deepEqual(f.removes,['/fixture/own-playlist']);assert.equal(f.restarts(),0);assert.equal(f.monitorStops(),1);
});
test('watchdog then deliberate stop joins in-flight termination once',async()=>{
 const f=fixture(),watch=f.watchdog();await drain();const deliberate=f.stopJob('station');await drain();const n=f.stops.length;f.finish(true);await Promise.all([watch,deliberate]);assert.equal(n,1);assert.deepEqual(f.releases,['station']);assert.equal(f.restarts(),0);
});
test('concurrent explicit stop both want release; one cleanup and one release',async()=>{
 const f=fixture();const a=f.stopJob('station'),b=f.stopJob('station');await drain();const n=f.stops.length;f.finish(true);await Promise.all([a,b]);assert.equal(n,1);assert.deepEqual(f.releases,['station']);assert.deepEqual(f.removes,['/fixture/own-playlist']);assert.equal(f.monitorStops(),1);
});
test('replacement keep-lock then overlapping shutdown release aggregates one decision',async()=>{
 const f=fixture();const a=f.stopJob('station',{releaseLock:false}),b=f.stopJob('station');await drain();const n=f.stops.length;f.finish(true);await Promise.all([a,b]);assert.equal(n,1);assert.deepEqual(f.releases,['station']);assert.deepEqual(f.removes,['/fixture/own-playlist']);assert.equal(f.monitorStops(),1);
});
test('unconfirmed stop leaves lock and playlist, no restart, explicit retry succeeds once',async()=>{
 const f=fixture();const a=f.stopJob('station'),b=f.stopJob('station');await drain();f.finish(false);const out=await Promise.allSettled([a,b]);assert.ok(out.every(r=>r.status==='rejected'));assert.equal(f.jobs.get('station'),f.job);assert.equal(f.releases.length,0);assert.equal(f.removes.length,0);assert.equal(f.restarts(),0);
 const retry=f.stopJob('station');await drain();assert.equal(f.stops.length,1);f.finish(true);await retry;assert.deepEqual(f.releases,['station']);assert.equal(f.jobs.size,0);
});
test('watchdog-only completion records restart exactly once, holds lock, no playlist deletion',async()=>{
 const f=fixture(),a=f.watchdog(),b=f.watchdog();await drain();assert.equal(f.stops.length,1);f.finish(true);await Promise.all([a,b]);assert.equal(f.restarts(),1);assert.equal(f.job.child,null);assert.equal(f.releases.length,0);assert.equal(f.removes.length,0);
});
test('keep-lock replacement intentionally does not release lock',async()=>{
 const f=fixture(),p=f.stopJob('station',{releaseLock:false});await drain();f.finish(true);await p;assert.equal(f.releases.length,0);assert.equal(f.jobs.size,0);assert.deepEqual(f.removes,['/fixture/own-playlist']);
});
