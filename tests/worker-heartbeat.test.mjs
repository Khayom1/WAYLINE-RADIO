import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorkerHeartbeat } from '../apps/worker/src/worker-heartbeat.js';

const first='4d1f4d12-03d6-4c5f-9d4f-5d9c2c9b11a1';
const second='5d1f4d12-03d6-4c5f-9d4f-5d9c2c9b11a1';

test('worker heartbeat publishes immediately and removes only its own instance on shutdown', async () => {
  const calls=[];
  const pool={async query(sql,parameters){calls.push({sql,parameters});return{rowCount:1};}};
  const heartbeat=createWorkerHeartbeat(pool,{workerName:'collector',instanceId:first,intervalMs:120000});
  assert.equal(await heartbeat.start(),true);
  assert.match(calls[0].sql,/INSERT INTO worker_heartbeats/);
  assert.deepEqual(calls[0].parameters,['collector',first]);
  assert.equal(await heartbeat.stop(),true);
  assert.match(calls[1].sql,/DELETE FROM worker_heartbeats WHERE worker_name=\$1 AND instance_id=\$2::uuid/);
  assert.deepEqual(calls[1].parameters,['collector',first]);
});

test('an older replica cannot delete a newer replica heartbeat', async () => {
  let activeInstance=null;
  const pool={async query(sql,parameters){
    if(sql.startsWith('INSERT'))activeInstance=parameters[1];
    if(sql.startsWith('DELETE')&&activeInstance===parameters[1])activeInstance=null;
    return{rowCount:1};
  }};
  const old=createWorkerHeartbeat(pool,{workerName:'broadcaster',instanceId:first,intervalMs:120000});
  const current=createWorkerHeartbeat(pool,{workerName:'broadcaster',instanceId:second,intervalMs:120000});
  await old.start();
  await current.start();
  await old.stop();
  assert.equal(activeInstance,second);
  await current.stop();
  assert.equal(activeInstance,null);
});

test('worker heartbeat rejects unknown workers, malformed UUIDs and unsafe intervals', () => {
  const pool={async query(){return{rowCount:1};}};
  assert.throws(()=>createWorkerHeartbeat(pool,{workerName:'api'}),/Unsupported/);
  assert.throws(()=>createWorkerHeartbeat(pool,{workerName:'collector',instanceId:'bad'}),/UUID/);
  assert.throws(()=>createWorkerHeartbeat(pool,{workerName:'collector',intervalMs:1000}),/interval/);
});

test('database heartbeat failures are reported without crashing the worker', async () => {
  const pool={async query(){throw new Error('database unavailable');}};
  const heartbeat=createWorkerHeartbeat(pool,{workerName:'collector',instanceId:first,intervalMs:120000});
  assert.equal(await heartbeat.start(),false);
  assert.equal(await heartbeat.stop(),false);
});


test('concurrent starts share one initial write and install only one timer', async t => {
  const originalSetInterval=globalThis.setInterval;
  const originalClearInterval=globalThis.clearInterval;
  const created=[],cleared=[];
  globalThis.setInterval=(callback,delay)=>{const handle={callback,delay,unref(){}};created.push(handle);return handle;};
  globalThis.clearInterval=handle=>cleared.push(handle);
  t.after(()=>{globalThis.setInterval=originalSetInterval;globalThis.clearInterval=originalClearInterval;});
  let releaseWrite;
  const writeGate=new Promise(resolve=>{releaseWrite=resolve;});
  const calls=[];
  const pool={async query(sql,parameters){calls.push({sql,parameters});if(sql.startsWith('INSERT'))await writeGate;return{rowCount:1};}};
  const heartbeat=createWorkerHeartbeat(pool,{workerName:'collector',instanceId:first,intervalMs:120000});
  const startOne=heartbeat.start(),startTwo=heartbeat.start();
  assert.equal(calls.filter(call=>call.sql.startsWith('INSERT')).length,1);
  releaseWrite();
  assert.deepEqual(await Promise.all([startOne,startTwo]),[true,true]);
  assert.equal(created.length,1);
  assert.equal(await heartbeat.stop(),true);
  assert.equal(cleared.length,1);
});

test('shutdown during the initial heartbeat write never installs a timer', async t => {
  const originalSetInterval=globalThis.setInterval;
  const originalClearInterval=globalThis.clearInterval;
  const created=[];
  globalThis.setInterval=(callback,delay)=>{const handle={callback,delay,unref(){}};created.push(handle);return handle;};
  globalThis.clearInterval=()=>{};
  t.after(()=>{globalThis.setInterval=originalSetInterval;globalThis.clearInterval=originalClearInterval;});
  let releaseWrite;
  const writeGate=new Promise(resolve=>{releaseWrite=resolve;});
  const calls=[];
  const pool={async query(sql,parameters){calls.push({sql,parameters});if(sql.startsWith('INSERT'))await writeGate;return{rowCount:1};}};
  const heartbeat=createWorkerHeartbeat(pool,{workerName:'broadcaster',instanceId:first,intervalMs:120000});
  const starting=heartbeat.start(),stopping=heartbeat.stop();
  releaseWrite();
  assert.equal(await starting,true);
  assert.equal(await stopping,true);
  assert.equal(created.length,0);
  assert.deepEqual(calls.map(call=>call.sql.startsWith('INSERT')?'insert':'delete'),['insert','delete']);
  await assert.rejects(heartbeat.start(),/cannot be restarted/);
});

test('concurrent shutdown calls share one delete and the same result', async t => {
  const originalSetInterval=globalThis.setInterval;
  const originalClearInterval=globalThis.clearInterval;
  globalThis.setInterval=(callback,delay)=>({callback,delay,unref(){}});
  globalThis.clearInterval=()=>{};
  t.after(()=>{globalThis.setInterval=originalSetInterval;globalThis.clearInterval=originalClearInterval;});
  let releaseDelete;
  const deleteGate=new Promise(resolve=>{releaseDelete=resolve;});
  const calls=[];
  const pool={async query(sql,parameters){calls.push({sql,parameters});if(sql.startsWith('DELETE'))await deleteGate;return{rowCount:1};}};
  const heartbeat=createWorkerHeartbeat(pool,{workerName:'collector',instanceId:first,intervalMs:120000});
  await heartbeat.start();
  const stopOne=heartbeat.stop(),stopTwo=heartbeat.stop();
  assert.equal(stopOne,stopTwo);
  assert.equal(calls.filter(call=>call.sql.startsWith('DELETE')).length,1);
  releaseDelete();
  assert.deepEqual(await Promise.all([stopOne,stopTwo]),[true,true]);
});

test('a failed initial write still schedules a later heartbeat retry', async t => {
  const originalSetInterval=globalThis.setInterval;
  const originalClearInterval=globalThis.clearInterval;
  const created=[];
  globalThis.setInterval=(callback,delay)=>{const handle={callback,delay,unref(){}};created.push(handle);return handle;};
  globalThis.clearInterval=()=>{};
  t.after(()=>{globalThis.setInterval=originalSetInterval;globalThis.clearInterval=originalClearInterval;});
  let fail=true,writes=0;
  const pool={async query(sql){if(sql.startsWith('INSERT')){writes+=1;if(fail)throw new Error('temporary database outage');}return{rowCount:1};}};
  const heartbeat=createWorkerHeartbeat(pool,{workerName:'collector',instanceId:first,intervalMs:120000});
  assert.equal(await heartbeat.start(),false);
  assert.equal(created.length,1);
  fail=false;
  created[0].callback();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(writes,2);
  assert.equal(await heartbeat.stop(),true);
});

test('overlapping heartbeat ticks share one in-flight database write', async t => {
  const originalSetInterval=globalThis.setInterval;
  const originalClearInterval=globalThis.clearInterval;
  globalThis.setInterval=(callback,delay)=>({callback,delay,unref(){}});
  globalThis.clearInterval=()=>{};
  t.after(()=>{globalThis.setInterval=originalSetInterval;globalThis.clearInterval=originalClearInterval;});
  let releaseWrite,writes=0;
  const writeGate=new Promise(resolve=>{releaseWrite=resolve;});
  const pool={async query(sql){if(sql.startsWith('INSERT')){writes+=1;if(writes===2)await writeGate;}return{rowCount:1};}};
  const heartbeat=createWorkerHeartbeat(pool,{workerName:'broadcaster',instanceId:first,intervalMs:120000});
  await heartbeat.start();
  const tickOne=heartbeat.heartbeat(),tickTwo=heartbeat.heartbeat();
  assert.equal(writes,2);
  releaseWrite();
  assert.deepEqual(await Promise.all([tickOne,tickTwo]),[true,true]);
  assert.equal(writes,2);
  await heartbeat.stop();
});
