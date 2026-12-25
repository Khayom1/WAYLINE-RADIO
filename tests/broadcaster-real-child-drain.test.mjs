import * as rights from '../apps/worker/src/rights-fence.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {stopChild as realStopChild} from '../apps/worker/src/broadcast-policy.js';
const source=readFileSync(process.env.BROADCASTER_SOURCE||new URL('../apps/worker/src/broadcaster.js',import.meta.url),'utf8');
function section(a,b){const start=source.indexOf(a),end=source.indexOf(b,start);assert.ok(start>=0&&end>start);return source.slice(start,end)}
const drained=()=>new Promise(setImmediate);
async function idleChild(t,ignoreTerm=false){
 // This is a private inert Node child, no FFmpeg, no socket, file, audio or stream.
 const child=spawn(process.execPath,['-e',`process.on('SIGTERM',()=>{${ignoreTerm?'':'process.exit(0)'}});process.send('ready');setInterval(()=>{},1000)`],{stdio:['ignore','ignore','ignore','ipc']});
 t.after(async()=>{if(child.exitCode===null&&child.signalCode===null)await realStopChild(child,{graceMs:10,forceWaitMs:1000});});
 await once(child,'message');return child;
}
function fixture(children,{failFirst=false}={}){
 const jobs=new Map(children.map(([slug,child])=>[slug,{child,playlist:'synthetic-'+slug,progressMonitor:{stop(){}}}]));
 const held=new Set(jobs.keys()),calls=[],exits=[],timers=[];let lost=false,fail=failFirst,cb;
 const lock={
  has:slug=>held.has(slug),get heldMounts(){return [...held]},get lost(){return lost},
  async acquire(slug){calls.push('acquire-'+slug);held.add(slug);lost=false;return true},
  async verify(){calls.push('verify');return true},
  async release(slug){assert.ok(children.find(([id])=>id===slug)[1].exitCode!==null||children.find(([id])=>id===slug)[1].signalCode!==null,'real child exits before lock release');calls.push('release-'+slug);held.delete(slug);return true},
  async close(){assert.equal(jobs.size,0);calls.push('close-locks');held.clear()}
 };
 const env={...rights,rightsNow:()=>0,catalogEpoch:0,expiredAtRead:new Map(),jobs,busy:false,stopping:false,timer:1,console:{error(){},info(){}},pool:{async query(){calls.push('query');return {rows:[]}},async end(){calls.push('end-pool')}},
  heartbeat:{async stop(){calls.push('stop-heartbeat')}},createBroadcastLockManager(_pool,opts){cb=opts.onConnectionLost;return lock},
  async stopChild(child){calls.push('stop-attempt');if(fail){fail=false;return false;}return realStopChild(child,{graceMs:35,forceWaitMs:1000})},
  async rm(){calls.push('remove-playlist')},async mkdir(){},publishReadiness(x){calls.push('ready-'+x)},PLAYLIST_DIR:'/synthetic',MEDIA_DIR:'/synthetic',clearInterval(){},async waitForIdle(check){assert.equal(check(),false)},
  setTimeout(fn,ms){timers.push({fn,ms});return timers.length},process:{exit(code){exits.push(code)}},
 };
 vm.createContext(env);
 const code=section('let lockLossPromise = null;','function requestStalledChildStop')+section('async function stopJob','function startJob')+section('async function tick()','let shutdownPromise;')+section('let shutdownPromise;','if (!SOURCE_PASSWORD)');
 const api=vm.runInContext(code+'\n({tick,stopJob,handleShutdown,read:()=>({promise:lockLossPromise,draining:typeof lockLossDraining!=="undefined"&&lockLossDraining})})',env);
 return {...api,env,jobs,calls,exits,timers,held,loss(){lost=true;held.clear();cb(new Error('synthetic lost database session'))},async waitDrain(){const p=api.read().promise;if(p)await p;await drained()}};
}
test('real non-media child: failed shutdown retains parent and lock; retry confirms exit before cleanup',async t=>{
 const child=await idleChild(t,true),f=fixture([['one',child]],{failFirst:true});
 f.handleShutdown();await drained();await drained();assert.deepEqual(f.exits,[]);assert.ok(f.held.has('one'));assert.equal(child.exitCode,null);assert.equal(child.signalCode,null);assert.equal(f.timers.length,1);
 assert.ok(!f.calls.includes('close-locks')&&!f.calls.includes('end-pool'));
 f.handleShutdown();assert.equal(f.timers.length,1);const timer=f.timers.shift();assert.equal(timer.ms,1000);timer.fn();
 for(let i=0;i<300&&f.exits.length===0;i++)await new Promise(r=>setTimeout(r,10));
 assert.deepEqual(f.exits,[0]);assert.equal(child.signalCode,'SIGKILL');assert.equal(f.jobs.size,0);assert.ok(f.calls.includes('release-one')&&f.calls.includes('close-locks'));assert.equal(f.timers.length,0);
});
test('real non-media children after lock loss: failed first stop drains peers and blocks any new reconciliation until confirmed',async t=>{
 const first=await idleChild(t,true),peer=await idleChild(t),f=fixture([['first',first],['peer',peer]],{failFirst:true});
 f.loss();await f.waitDrain();
 if(peer.exitCode===null&&peer.signalCode===null)await once(peer,'exit');await drained();
 assert.equal(f.jobs.has('first'),true);assert.equal(f.jobs.has('peer'),false);assert.equal(first.signalCode,null);assert.deepEqual(f.exits,[]);
 assert.ok(!f.calls.includes('verify')&&!f.calls.includes('query'));
 await f.tick();assert.ok(!f.calls.includes('query')&&!f.calls.includes('verify'),'no reconciliation while an old child remains unconfirmed');assert.equal(first.signalCode,'SIGKILL');assert.equal(f.jobs.size,0);assert.equal(f.read().draining,false);
 await f.tick();assert.ok(f.calls.includes('verify')&&f.calls.includes('query'));assert.deepEqual(f.exits,[]);assert.equal(f.calls.filter(x=>x==='stop-attempt').length,3);
});
test('during lock-loss drain simultaneous tick cannot proceed while child termination in progress',async t=>{
 const child=await idleChild(t,true),f=fixture([['one',child]]);
 f.loss();assert.ok(f.read().promise);await f.tick();assert.ok(!f.calls.includes('query')&&!f.calls.includes('verify'));
 await f.waitDrain();assert.equal(f.jobs.size,0);assert.equal(child.signalCode,'SIGKILL');assert.deepEqual(f.exits,[]);
});
