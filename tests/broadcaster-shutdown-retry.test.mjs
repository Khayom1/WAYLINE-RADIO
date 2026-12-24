import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
const text=readFileSync(process.env.SHUTDOWN_SOURCE||new URL('../apps/worker/src/broadcaster.js',import.meta.url),'utf8');
const code=text.slice(text.indexOf('let shutdownPromise;'),text.indexOf('if (!SOURCE_PASSWORD)'));
const drain=()=>new Promise(r=>setImmediate(r));
function fixture({outcomes={first:[true],second:[true]},poolFails=false}={}){
 const jobs=new Map([['first',{}],['second',{}]]),owners=new Set(jobs.keys()),calls=[],errors=[],exits=[],timers=[];
 const env={jobs,timer:1,stopping:false,busy:false,lockLossPromise:null,
  clearInterval:()=>calls.push('stop-poll'),
  async waitForIdle(check){calls.push('wait-idle');assert.equal(check(),false)},
  async stopJob(slug){calls.push('stop-'+slug);const value=outcomes[slug].shift();if(value instanceof Error)throw value;
   if(value===true){owners.delete(slug);jobs.delete(slug);}return value;
  },
  lockManager:{async close(){calls.push('close-locks');assert.equal(jobs.size,0);owners.clear()}},
  heartbeat:{async stop(){calls.push('stop-heartbeat');return true}},
  pool:{async end(){calls.push('end-pool');if(poolFails)throw Error('pool failure')}},
  process:{exit(code){exits.push(code)}},
  console:{error(...args){errors.push(args)}},
  setTimeout(fn,ms){timers.push({fn,ms});return timers.length}
 };
 const api=vm.runInNewContext(code+'\n({handleShutdown,shutdown});',env);
 return {...api,env,jobs,owners,calls,errors,exits,timers,async next(){assert.ok(timers.length);timers.shift().fn();await drain()}};
}
test('confirmed both children stops exactly once and exits zero',async()=>{
 const f=fixture();f.handleShutdown();f.handleShutdown();await drain();assert.deepEqual(f.exits,[0]);assert.equal(f.timers.length,0);
 assert.deepEqual(f.calls,['stop-poll','wait-idle','stop-first','stop-second','close-locks','stop-heartbeat','end-pool']);
});
test('unconfirmed first child retains lock and parent; peer drained; retry resolves and exits',async()=>{
 const f=fixture({outcomes:{first:[new Error('unconfirmed'),true],second:[true]}});
 f.handleShutdown();f.handleShutdown();await drain();assert.deepEqual(f.exits,[]);assert.deepEqual([...f.owners],['first']);
 assert.equal(f.env.stopping,true);assert.ok(!f.calls.includes('close-locks')&&!f.calls.includes('end-pool'));
 assert.equal(f.calls.filter(x=>x==='stop-heartbeat').length,1);
 assert.equal(f.timers.length,1);assert.equal(f.timers[0].ms,1000);
 f.handleShutdown();assert.equal(f.timers.length,1);await f.next();
 assert.deepEqual(f.exits,[0]);assert.equal(f.owners.size,0);assert.equal(f.calls.filter(x=>x==='stop-second').length,1);
 assert.equal(f.calls.filter(x=>x==='stop-heartbeat').length,1);assert.equal(f.calls.filter(x=>x==='close-locks').length,1);
});
test('resolved false is not positive confirmation; no close or exit',async()=>{
 const f=fixture({outcomes:{first:[false,true],second:[true]}});
 f.handleShutdown();await drain();assert.deepEqual(f.exits,[]);assert.deepEqual([...f.owners],['first']);assert.equal(f.timers.length,1);
 await f.next();assert.deepEqual(f.exits,[0]);
});
test('persistent unconfirmed child keeps parent and lock, one retry at a time with capped delay',async()=>{
 const f=fixture({outcomes:{first:[false,false,false,false,false,true],second:[true]}});
 f.handleShutdown();await drain();
 for(const ms of [1000,2000,4000,5000,5000]){
  assert.deepEqual(f.exits,[]);assert.equal(f.timers.length,1);assert.equal(f.timers[0].ms,ms);assert.deepEqual([...f.owners],['first']);
  f.handleShutdown();assert.equal(f.timers.length,1);await f.next();
 }
 assert.deepEqual(f.exits,[0]);assert.equal(f.timers.length,0);assert.equal(f.calls.filter(s=>s==='stop-second').length,1);
});
test('cleanup failure after confirmed stop exits nonzero, no child retry',async()=>{
 const f=fixture({poolFails:true});f.handleShutdown();await drain();
 assert.deepEqual(f.exits,[1]);assert.equal(f.timers.length,0);assert.equal(f.owners.size,0);
});
