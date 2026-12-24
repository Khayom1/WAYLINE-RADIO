import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {Pool} from 'pg';
import {createBroadcastLockManager} from '../apps/worker/src/broadcast-lock.js';
import {stopChild} from '../apps/worker/src/broadcast-policy.js';

// No production URL or credentials; fresh explicitly enabled loopback CI database only.
const port=Number(process.env.WAYLINE_FIXTURE_PG_PORT);
assert.equal(process.env.WAYLINE_TEST_POSTGRES,'1','fixture opt-in required');
assert.ok(Number.isInteger(port)&&port>0&&port<=65535,'valid fixture port');
const cfg={host:'127.0.0.1',port,database:'wayline_fixture',user:'wayline_fixture',password:'wayline-fixture-only',connectionTimeoutMillis:5000,statement_timeout:15000,max:2};
const tag='wayline-inert-'+randomUUID(),mount='fixture-'+randomUUID().slice(0,8);
const control=new Pool({...cfg,application_name:tag+'-control'}),primary=new Pool({...cfg,application_name:tag+'-primary'}),standby=new Pool({...cfg,application_name:tag+'-standby'});
for(const p of [control,primary,standby])p.on('error',()=>{});
let child=null,oldManager=null,newManager=null,pid=null;
const source=readFileSync(new URL('../apps/worker/src/broadcaster.js',import.meta.url),'utf8');
function section(a,b){const s=source.indexOf(a),e=source.indexOf(b,s);assert.ok(s>=0&&e>s);return source.slice(s,e);}
const wait=async(fn,label)=>{for(let i=0;i<300;i++){if(fn())return;await new Promise(r=>setTimeout(r,20));}throw Error('Timed out: '+label)};
try{
 const rows=await control.query("SELECT COUNT(*)::int AS n FROM information_schema.tables WHERE table_schema='public'");
 assert.equal(rows.rows[0].n,0,'refusing nonempty fixture database');
 child=spawn(process.execPath,['-e',"process.on('SIGTERM',()=>{});process.send('ready');setInterval(()=>{},1000)"],{stdio:['ignore','ignore','ignore','ipc']});
 await once(child,'message');
 const jobs=new Map([[mount,{child,playlist:'inert-fixture',progressMonitor:{stop(){}}}]]);
 let stopCalls=0,queries=0;const notices=[];
 const env={jobs,busy:false,stopping:false,console:{error(){},info(){}},
  pool:{async query(){queries++;throw Error('No station query allowed during drain')}},
  createBroadcastLockManager(_pool,options){
   oldManager=createBroadcastLockManager({async connect(){const c=await primary.connect();pid=c.processID;return c}},options);return oldManager;
  },
  async stopChild(target){stopCalls++;if(stopCalls===1)return false;return stopChild(target,{graceMs:40,forceWaitMs:1000})},
  async rm(){},publishReadiness(s){notices.push(s)}
 };
 const api=vm.runInNewContext(section('let lockLossPromise = null;','function requestStalledChildStop')+
  section('async function stopJob','function startJob')+section('async function tick()','let shutdownPromise;')+
  '\n({tick,read:()=>({promise:lockLossPromise,draining:lockLossDraining})})',env);
 newManager=createBroadcastLockManager(standby);
 assert.equal(await oldManager.acquire(mount),true);assert.equal(await newManager.acquire(mount),false,'actual competing session cannot own held lock');
 assert.ok(Number.isInteger(pid)&&pid>0);
 // End ONLY the explicitly identified primary fixture session, not an arbitrary database backend.
 const termination=await control.query("SELECT pg_terminate_backend(pid) AS ended FROM pg_stat_activity WHERE pid=$1 AND application_name=$2 AND datname=current_database() AND usename=current_user",[pid,tag+'-primary']);
 assert.equal(termination.rowCount,1);assert.equal(termination.rows[0].ended,true);
 await wait(()=>oldManager.lost&&api.read().draining&&!api.read().promise,'observed lock loss and failed initial drain');
 assert.equal(child.exitCode,null);assert.equal(child.signalCode,null);assert.equal(jobs.size,1);assert.equal(stopCalls,1);
 // Document the boundary, DO NOT start a second child or real output.
 assert.equal(await newManager.acquire(mount),true,'standby may acquire after actual database session loss');
 assert.equal(child.signalCode,null,'old child can still be alive; no physical cross-replica fencing claim');
 await api.tick();
 assert.equal(child.signalCode,'SIGKILL');assert.equal(jobs.size,0);assert.equal(api.read().draining,false);assert.equal(stopCalls,2);
 assert.equal(queries,0,'old worker did not query stations or reconcile while draining');
 assert.ok(notices.includes('unknown'));assert.equal(await newManager.release(mount),true);
 console.log('PASS: actual PostgreSQL advisory session loss, inert old child confirmed stopped before local reconciliation; standby takeover boundary explicitly observed, no output started');
}finally{
 if(child&&child.exitCode===null&&child.signalCode===null)await stopChild(child,{graceMs:10,forceWaitMs:1000});
 await oldManager?.close().catch(()=>{});await newManager?.close().catch(()=>{});
 await Promise.allSettled([primary.end(),standby.end(),control.end()]);
}
