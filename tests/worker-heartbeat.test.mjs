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
