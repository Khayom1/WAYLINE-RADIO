import fs from 'node:fs';import vm from 'node:vm';import test from 'node:test';import assert from 'node:assert/strict';import {webcrypto,createHash} from 'node:crypto';
const origin='https://radio.example',rev='fullsafe-a',config=JSON.parse(fs.readFileSync('build-'+rev+'/manifest.json')),source=fs.readFileSync('build-'+rev+'/sw.js','utf8');
const legacy='wayline-radio-shell-v4',key='wayline-radio-atomic-shell:'+encodeURIComponent(origin+'/')+':'+rev,claim=origin+'/_wayline-shell/'+rev+'/__cache_descriptor__',complete=origin+'/_wayline-shell/'+rev+'/__cache_complete__';
const expected=Object.keys(config.assets),hash=buf=>createHash('sha256').update(buf).digest('hex');
function harness(){
 const store=new Map([[legacy,new Map([['old','old']])],['other',new Map()]]);let fault=-1,writes=0;const fetches=[];
 const caches={keys:async()=>[...store.keys()],delete:async k=>store.delete(k),open:async k=>{
  if(!store.has(k))store.set(k,new Map());const map=store.get(k);return{keys:async()=>[...map.keys()],match:async u=>map.get(u)?.clone(),put:async(u,r)=>{if(writes++===fault)throw Error('synthetic crash during cache put');map.set(u,r.clone());}};
 }};
 function worker(js=source){
  const handlers={};vm.runInNewContext(js,{URL,Request,Response,Uint8Array,crypto:webcrypto,caches,self:{registration:{scope:origin+'/'},addEventListener(n,f){handlers[n]=f;}},fetch:async req=>{const p=new URL(req.url).pathname;fetches.push(p);return new Response(fs.readFileSync('build-'+rev+p));}});
  return{install(){let p;handlers.install({waitUntil(x){p=x;}});return p;},request(){let p;handlers.fetch({request:{method:'GET',mode:'navigate',url:origin+'/'},respondWith(x){p=x;}});return p;}};
 }
 return{store,fetches,worker,failAt(n){fault=n;writes=0;},clearFault(){fault=-1;writes=0;}};
}
test('interruption at every descriptor/asset/completion put recovers exact missing bytes without touching legacy',async()=>{
 for(let point=0;point<expected.length+2;point++){
  const f=harness();f.failAt(point);await assert.rejects(f.worker().install(),/synthetic crash/);
  const cache=f.store.get(key);assert.ok(cache);assert.equal((await f.worker().request()).type,'error');
  assert.equal(f.store.get(legacy).get('old'),'old');assert.ok(f.store.has('other'));
  const initial=new Map(cache);const before=f.fetches.length;
  f.clearFault();await f.worker().install();
  assert.equal(await cache.get(claim).clone().text(),config.descriptor);assert.equal(await cache.get(complete).clone().text(),config.descriptor);
  for(const p of expected)assert.equal(hash(Buffer.from(await cache.get(origin+p).clone().arrayBuffer())),config.assets[p]);
  for(const [p,r] of initial)assert.equal(cache.get(p),r,'existing bytes not overwritten');
  assert.equal(f.fetches.length-before,expected.filter(p=>!initial.has(origin+p)).length);
  assert.equal(hash(Buffer.from(await(await f.worker().request()).arrayBuffer())),config.assets[config.aliases['/']]);
 }
});
test('changed descriptor at same revision refuses overwrite even after partial failed install',async()=>{
 const f=harness();f.failAt(3);await assert.rejects(f.worker().install(),/crash/);const cache=f.store.get(key),before=[...cache.keys()];
 f.clearFault();const altered=source.replace(config.descriptor,'f'.repeat(64));await assert.rejects(f.worker(altered).install(),/descriptor mismatch/);assert.deepEqual([...cache.keys()],before);
 await f.worker().install();assert.ok(cache.has(complete));
});
test('corrupted existing asset, unclaimed nonempty cache and bad completion fail closed without deletion',async()=>{
 {const f=harness();await f.worker().install();const cache=f.store.get(key),p=origin+config.aliases['/'];cache.set(p,new Response('unexpected'));assert.equal((await f.worker().request()).type,'error');await assert.rejects(f.worker().install(),/Existing immutable/);assert.equal(await cache.get(p).text(),'unexpected');assert.ok(f.store.has(legacy));}
 {const f=harness();f.store.set(key,new Map([['unknown',new Response('untouchable')]]));await assert.rejects(f.worker().install(),/Unclaimed nonempty/);assert.equal(await f.store.get(key).get('unknown').text(),'untouchable');}
 {const f=harness();await f.worker().install();f.store.get(key).set(complete,new Response('wrong'));await assert.rejects(f.worker().install(),/completion marker mismatch/);assert.equal((await f.worker().request()).type,'error');}
});
