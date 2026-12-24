import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const text=readFileSync(new URL('../apps/worker/src/broadcaster.js', import.meta.url), 'utf8');
const code=text.slice(text.indexOf('let shutdownPromise;'),text.indexOf('if (!SOURCE_PASSWORD)'));
assert.ok(code.includes('function handleShutdown()'));

function deferred(){
  let resolve,reject;
  const promise=new Promise((a,b)=>{resolve=a;reject=b;});
  return {promise,resolve,reject};
}
const drain=()=>new Promise(resolve=>setImmediate(resolve));

function fixture(){
  const events=[], exits=[], errors=[], retries=[], lockOwners=new Set(['first','second']);
  const poll=deferred(), stopped={first:deferred(),second:deferred()};
  const jobs=new Map([['first',{}],['second',{}]]);
  const env={
    stopping:false,timer:1,busy:true,lockLossPromise:null,jobs,
    clearInterval(){events.push('clear timer');},
    async waitForIdle(isBusy){events.push('wait for poll');assert.equal(isBusy(),true);await poll.promise;},
    async stopJob(slug){events.push('stop '+slug);await stopped[slug].promise;lockOwners.delete(slug);jobs.delete(slug);return true;},
    lockManager:{async close(){events.push('close locks');lockOwners.clear();}},
    heartbeat:{async stop(){events.push('stop heartbeat');}},
    pool:{async end(){events.push('end pool');}},
    process:{exit(code){exits.push(code);}},
    setTimeout(fn,ms){retries.push({fn,ms});},
    console:{error(...messages){errors.push(messages);}},
  };
  const worker=vm.runInNewContext(code+'\n({shutdown,handleShutdown});',env);
  return {...worker,events,exits,errors,retries,lockOwners,poll,stopped,env};
}

test('two signals share one shutdown; the active poll and both children finish before shared cleanup', async()=>{
  const f=fixture();
  f.handleShutdown();
  f.handleShutdown();
  assert.equal(f.env.stopping,true);
  assert.deepEqual(f.events,['clear timer','wait for poll']);
  f.env.busy=false; f.poll.resolve();
  await drain();
  assert.deepEqual(f.events,['clear timer','wait for poll','stop first','stop second']);
  f.stopped.first.resolve();
  await drain();
  assert.equal(f.exits.length,0);
  assert.equal(f.events.length,4);
  f.stopped.second.resolve();
  await drain();
  assert.deepEqual(f.events,['clear timer','wait for poll','stop first','stop second','close locks','stop heartbeat','end pool']);
  assert.deepEqual(f.exits,[0]);
  assert.deepEqual(f.errors,[]);
});

test('failed child prevents shared lock and pool cleanup, drains peer, and reports failure once', async()=>{
  const f=fixture();
  f.handleShutdown();
  f.handleShutdown();
  f.env.busy=false; f.poll.resolve();
  await drain();
  f.stopped.first.reject(new Error('opaque failure'));
  await drain();
  assert.deepEqual(f.exits,[]);
  assert.ok(f.lockOwners.has('first'));
  assert.ok(f.lockOwners.has('second'));
  f.stopped.second.resolve();
  await drain();
  assert.deepEqual(f.events,['clear timer','wait for poll','stop first','stop second','stop heartbeat']);
  assert.deepEqual([...f.lockOwners],['first']);
  assert.deepEqual(f.exits,[]);
  assert.equal(f.retries.length,1);
  assert.equal(f.retries[0].ms,1000);
  assert.equal(f.errors.length,1);
  assert.doesNotMatch(String(f.errors[0][1]),/opaque failure/);
});
