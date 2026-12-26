import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';
import { buildGraph, sha256 } from '../scripts/build-shell-graph.mjs';
const source=await buildGraph('apps/web'),graph=source.manifest;
const origin='https://radio.invalid',prefix=origin+'/_wayline-shell/'+graph.revision+'/',key='wayline-radio-atomic-shell:'+encodeURIComponent(origin+'/')+':'+graph.revision;
const type=p=>p.endsWith('.html')?'text/html':p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':p.endsWith('.svg')?'image/svg+xml':'application/manifest+json';
function response(bytes,url,options={}){
 let streamChunks=0;
 const body=options.large?new ReadableStream({pull(controller){
  if(streamChunks===48){controller.close();return;}
  streamChunks++;options.large.pulls=(options.large.pulls||0)+1;
  controller.enqueue(new Uint8Array(128*1024));
 }}):bytes;
 const r=new Response(body,{status:options.status??200,headers:{'content-type':options.mime??type(url)}});
 return {status:r.status,ok:r.ok,url:options.url??url,redirected:options.redirected??false,headers:r.headers,body:r.body,arrayBuffer:()=>{if(options.large)options.large.fullReads=(options.large.fullReads||0)+1;return r.arrayBuffer()},text:()=>r.text(),clone:()=>response(bytes,url,options)};
}
function harness(){
 const store=new Map([['wayline-radio-shell-v4',new Map([['legacy','keep']])],['unrelated',new Map()]]);
 let writes=0,fail=-1,networkFault=null;const requested=[],lifecycle=[];
 const caches={keys:async()=>[...store.keys()],delete:async k=>store.delete(k),open:async k=>{
  if(!store.has(k))store.set(k,new Map());const map=store.get(k);
  return {keys:async()=>[...map.keys()],match:async u=>map.get(u)?.clone(),put:async(u,r)=>{if(writes++===fail)throw Error('interrupted cache write');map.set(u,r.clone())}};
 }};
 const handlers={};vm.runInNewContext(source.worker.toString(),{URL,Request,Response,Uint8Array,crypto:webcrypto,caches,
  self:{registration:{scope:origin+'/'},addEventListener(n,fn){handlers[n]=fn},skipWaiting(){lifecycle.push('skip')},clients:{claim(){lifecycle.push('claim')}}},
  fetch:async req=>{assert.equal(req.credentials,'omit');assert.equal(req.redirect,'error');const p=new URL(req.url).pathname;requested.push(p);return response(source.output.get(p),req.url,networkFault?.(p)||{});}
 });
 return{store,requested,lifecycle,
  install(){let promise;handlers.install({waitUntil(p){promise=p}});return promise},
  activate(){let promise;handlers.activate({waitUntil(p){promise=p}});return promise},
  fetch(p,mode='navigate',method='GET'){let promise;handlers.fetch({request:{url:new URL(p,origin).href,mode,method},respondWith(p){promise=p}});return promise},
  failAt(n){writes=0;fail=n},networkFault(fn){networkFault=fn}
 };
}
test('install exact complete tuple, all navigation aliases and versioned assets, never API/stream/invite/POST',async()=>{
 const h=harness();await h.install();await h.activate();
 assert.equal(h.requested.length,10);assert.deepEqual(h.lifecycle,[]);
 for(const [route,url] of Object.entries(graph.aliases))assert.equal(sha256(Buffer.from(await(await h.fetch(route)).arrayBuffer())),graph.assets[url]);
 for(const [url,digest] of Object.entries(graph.assets))assert.equal(sha256(Buffer.from(await(await h.fetch(url,'cors')).arrayBuffer())),digest);
 for(const p of ['/api/v1/public/stations','/stream/example','/invite?token=synthetic','/sw.js','https://else.invalid/x'])assert.equal(h.fetch(p),undefined);
 assert.equal(h.fetch('/','navigate','POST'),undefined);
 assert.equal((await h.fetch('/_wayline-shell/unknown/js/player.js','cors')).type,'error');
 assert.equal(h.store.get('wayline-radio-shell-v4').get('legacy'),'keep');assert.ok(h.store.has('unrelated'));
});
test('all interrupted writes resume, no serving partial and no overwrite of verified existing responses',async()=>{
 for(let point=0;point<12;point++){
  const h=harness();h.failAt(point);await assert.rejects(h.install(),/interrupted/);
  assert.equal((await h.fetch('/')).type,'error');const cache=h.store.get(key),before=new Map(cache),calls=h.requested.length;
  h.failAt(-1);await h.install();
  for(const [p,v] of before)assert.equal(cache.get(p),v);
  assert.equal(h.requested.length-calls,Object.keys(graph.assets).filter(p=>!before.has(origin+p)).length);
  assert.equal(await cache.get(prefix+'__cache_complete__').text(),graph.descriptor);
  assert.equal(h.store.get('wayline-radio-shell-v4').get('legacy'),'keep');
 }
});
test('HTTP 206, MIME mismatch, redirect and wrong response URL with exact body all fail closed',async()=>{
 for(const fault of [{status:206},{mime:'text/plain'},{redirected:true},{url:origin+'/other'}]){
  const h=harness();h.networkFault(p=>p===graph.aliases['/']?fault:null);
  await assert.rejects(h.install(),/Missing or invalid immutable asset/);
  assert.equal((await h.fetch('/')).type,'error');assert.equal(h.store.get('wayline-radio-shell-v4').get('legacy'),'keep');
 }
});
test('missing/corrupt completed cache never fetches fallback or clears legacy',async()=>{
 const h=harness();await h.install();const cache=h.store.get(key),url=origin+graph.aliases['/'],before=h.requested.length;
 cache.set(url,response('corrupt',url));assert.equal((await h.fetch('/')).type,'error');await assert.rejects(h.install(),/Existing immutable/);
 cache.delete(url);assert.equal((await h.fetch('/')).type,'error');assert.equal(h.requested.length,before);
});

test('failed activation or corrupt transitive navigation keeps previous complete generation and fails closed',async()=>{
 const h=harness();await h.install();
 h.store.set('wayline-radio-atomic-shell:prior',new Map([['prior','retained']]));
 const cache=h.store.get(key),bad=prefix+'js/announcement-playout.js';cache.delete(bad);
 await assert.rejects(h.activate(),/Incomplete or changed shell/);
 assert.equal(h.store.get('wayline-radio-atomic-shell:prior').get('prior'),'retained');
 assert.equal((await h.fetch('/')).type,'error');
 assert.equal(h.store.get('wayline-radio-shell-v4').get('legacy'),'keep');
 const good=harness();await good.install();good.store.set('wayline-radio-atomic-shell:prior',new Map([['prior','retained']]));
 await good.activate();assert.ok(good.store.has('wayline-radio-atomic-shell:prior'));
});
test('actual legacy v4 stage leaves old alias and script pair unchanged before activation and offline',async()=>{
 const {readFile}=await import('node:fs/promises');
 const legacy=await readFile('apps/web/sw.js','utf8'),index=await readFile('apps/web/index.html'),player=await readFile('apps/web/js/player.js');
 const handlers={},oldCache=new Map(),network=new Map([['/index.html',index],['/js/player.js',player]]);
 let offline=false;
 const cacheKey=req=>typeof req==='string'?new URL(req,origin).href:req.url;
 vm.runInNewContext(legacy,{URL,Request,Response,location:new URL(origin),
  self:{addEventListener(n,fn){handlers[n]=fn}},
  caches:{keys:async()=>['wayline-radio-shell-v4'],open:async()=>({match:async r=>oldCache.get(cacheKey(r))?.clone(),put:async(r,b)=>oldCache.set(cacheKey(r),b.clone())})},
  fetch:async req=>{if(offline)throw Error('offline');const p=new URL(req.url).pathname;return network.has(p)?new Response(network.get(p)):new Response('missing',{status:404})}
 });
 async function get(path){
  let promise;handlers.fetch({request:new Request(origin+path),respondWith(p){promise=p}});
  return Buffer.from(await(await promise).arrayBuffer());
 }
 assert.deepEqual(await get('/index.html'),index);assert.deepEqual(await get('/js/player.js'),player);
 // Negative witness: switching alias alone during v4 control poisons the old
 // alias cache. The graph assets were never in v4's precache allowlist.
 network.set('/index.html',source.output.get(graph.aliases['/']));
 for(const [p,b] of source.output)network.set(p,b);
 assert.notDeepEqual(await get('/index.html'),index);
 offline=true;assert.notDeepEqual(await get('/index.html'),index);
 assert.equal((await get(graph.aliases['/'])).toString(),'Offline');
 // Safe staging does not switch the network alias; restore exact legacy pair
 // and demonstrate new worker install without changing those cached resources.
 offline=false;network.set('/index.html',index);
 assert.deepEqual(await get('/index.html'),index);assert.deepEqual(await get('/js/player.js'),player);
 const next=harness();await next.install();
 offline=true;assert.deepEqual(await get('/index.html'),index);assert.deepEqual(await get('/js/player.js'),player);
 await next.activate();assert.equal(sha256(Buffer.from(await(await next.fetch('/')).arrayBuffer())),graph.assets[graph.aliases['/']]);
});

test('oversized immutable network and cached streams reject before full arrayBuffer allocation',async()=>{
 const h=harness(),stats={};h.networkFault(p=>p===graph.aliases['/']?{large:stats}:null);
 await assert.rejects(h.install(),/byte limit/);
 assert.equal(stats.fullReads||0,0);assert.ok(stats.pulls<48,JSON.stringify(stats));
 const good=harness();await good.install();const bad=origin+graph.aliases['/'],cached={};
 good.store.get(key).set(bad,response('',bad,{large:cached}));
 assert.equal((await good.fetch('/')).type,'error');assert.equal(cached.fullReads||0,0);assert.ok(cached.pulls<48,JSON.stringify(cached));
 assert.ok(good.store.has('wayline-radio-shell-v4'));
});
test('oversized descriptor and completion marker fail closed without replacing old cache',async()=>{
 for(const marker of ['__cache_descriptor__','__cache_complete__']){
  const h=harness();await h.install();const bad=prefix+marker,stats={};
  h.store.get(key).set(bad,response('',bad,{large:stats}));
  await assert.rejects(h.activate(),/byte limit/);assert.equal((await h.fetch('/')).type,'error');
  assert.equal(stats.fullReads||0,0);assert.ok(stats.pulls<48);assert.ok(h.store.has('wayline-radio-shell-v4'));
 }
});
