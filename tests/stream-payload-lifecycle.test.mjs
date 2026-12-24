import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Readable,Writable,PassThrough} from 'node:stream';
import {finished} from 'node:stream/promises';
import vm from 'node:vm';

const server=await readFile(new URL('../apps/api/src/server.js',import.meta.url),'utf8');
const start=server.indexOf(' const streamMatch='),end=server.indexOf(" if(!path.startsWith('/api/v1/admin/'))",start);
assert.ok(start>=0&&end>start);
const route=server.slice(start,end);
const helper=await import('../apps/api/src/forwarded-listener.js').catch(e=>{
  if(e.code==='ERR_MODULE_NOT_FOUND')return {};
  throw e;
});

const tick=()=>new Promise(setImmediate);
async function fixture(chunks,{failInsert=false,deferInsert=false,status=200,upstreamError=false,manual=false}={}){
  let resolveInsert,insertPromise=deferInsert?new Promise(resolve=>{resolveInsert=resolve;}):null;
  const writes=[],calls=[],active=new Set(),requests={starts:0,ends:0};
  const response=new Writable({write(chunk,encoding,done){writes.push(Buffer.from(chunk));done();}});
  response.writeHead=(code)=>{response.statusCode=code;};
  const request={method:'GET',aborted:false};
  const source=manual?new PassThrough():upstreamError?Readable.from((async function*(){for(const x of chunks)yield x;throw Error('synthetic upstream failure');})()):Readable.from(chunks);
  const context={
    Readable,AbortController,setTimeout,clearTimeout,Date,
    console:{error(){}},ICECAST_URL:'http://fixture.invalid',
    abortOnClientDisconnect:()=>()=>{},cancelStreamResponseBody:async()=>{},
    fail(res,code){res.writeHead(code);res.end();},
    fetch:async()=>({ok:status===200,body:status===200?Readable.toWeb(source):null,headers:{get:()=>null}}),
    pool:{async query(sql,values){calls.push({sql,values});if(sql.startsWith('SELECT s.id'))return{rowCount:1,rows:[{id:'station-a'}]};
      if(sql.startsWith('INSERT')){if(failInsert)throw Error('fixture insert denied');if(insertPromise)await insertPromise;return{rows:[{id:'session-a'}]};}
      return{rows:[]};
    }},
    activeListenerSessions:active,listenerHeartbeatTimer:null,ensureListenerHeartbeat(){},
    activeListeners:{start(){requests.starts++;let done=false;return()=>{if(!done){requests.ends++;done=true;}};}},
    ...helper
  };
  const run=vm.runInNewContext('(async(req,res,path)=>{'+route+'})',context)(request,response,'/stream/test-radio');
  const done=finished(response).catch(()=>{});
  return{run,done,response,source,writes,calls,active,requests,releaseInsert:()=>resolveInsert?.(),
    inserts:()=>calls.filter(x=>x.sql.startsWith('INSERT')),
    closes:()=>calls.filter(x=>x.sql.startsWith('UPDATE station_listen_sessions SET ended_at'))};
}

test('empty successful upstream is not an active or completed receiving session',async()=>{
  const f=await fixture([]);await f.run;await f.done;await tick();
  assert.equal(f.response.statusCode,200);assert.equal(f.inserts().length,0);
  assert.deepEqual(f.requests,{starts:0,ends:0});assert.equal(f.closes().length,0);
});
test('first forwarded nonempty payload starts once; finish and close complete once',async()=>{
  const f=await fixture([Buffer.from('fixture'),Buffer.from('next')]);await f.run;await f.done;await tick();await tick();
  assert.equal(Buffer.concat(f.writes).toString(),'fixturenext');
  assert.equal(f.inserts().length,1);assert.match(f.inserts()[0].sql,/payload_forwarded/);
  assert.equal(f.inserts()[0].values[0],'station-a');assert.equal(f.closes().length,1);
  assert.deepEqual(f.requests,{starts:1,ends:1});assert.equal(f.active.size,0);
});
test('forwarding does not wait for analytics INSERT; a late row is closed once at the original end',async()=>{
  const f=await fixture([Buffer.from('fixture')],{deferInsert:true});
  try{await tick();await tick();await tick();assert.equal(Buffer.concat(f.writes).toString(),'fixture');}
  finally{f.releaseInsert();await f.run;await f.done;await tick();await tick();}
  assert.equal(f.inserts().length,1);assert.equal(f.closes().length,1);assert.equal(f.active.size,0);
  assert.ok(f.closes()[0].values[1]>=f.inserts()[0].values[1]);
});
test('INSERT failure keeps forwarding and closes the local active estimate without a DB update',async()=>{
  const f=await fixture([Buffer.from('fixture')],{failInsert:true});await f.run;await f.done;await tick();
  assert.equal(Buffer.concat(f.writes).toString(),'fixture');assert.deepEqual(f.requests,{starts:1,ends:1});
  assert.equal(f.closes().length,0);assert.equal(f.active.size,0);
});
test('503 does not track a session',async()=>{
  const f=await fixture([],{status:503});await f.run;await f.done;await tick();
  assert.equal(f.response.statusCode,503);assert.equal(f.inserts().length,0);assert.deepEqual(f.requests,{starts:0,ends:0});
});

test('client disconnect before first chunk records no connection',async()=>{
  const f=await fixture([],{manual:true});await f.run;f.response.destroy();await f.done;await tick();await tick();
  assert.equal(f.inserts().length,0);assert.deepEqual(f.requests,{starts:0,ends:0});
});
test('upstream error after forwarded payload closes the connection once',async()=>{
  const f=await fixture([],{manual:true});await f.run;f.source.write(Buffer.from('fixture'));
  for(let i=0;i<30&&!f.writes.length;i++)await tick();
  assert.equal(Buffer.concat(f.writes).toString(),'fixture');
  f.source.destroy(Error('synthetic upstream failure'));await f.done;await tick();await tick();
  assert.equal(f.inserts().length,1);assert.equal(f.closes().length,1);
  assert.deepEqual(f.requests,{starts:1,ends:1});assert.equal(f.active.size,0);
});
