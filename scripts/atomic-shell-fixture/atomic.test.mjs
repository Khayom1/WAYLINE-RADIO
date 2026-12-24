import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import {webcrypto,createHash} from 'node:crypto';
const origin='https://radio.example',config=r=>JSON.parse(fs.readFileSync('build-'+r+'/manifest.json')),bytes=(r,p)=>fs.readFileSync('build-'+r+p);
const hash=b=>createHash('sha256').update(b).digest('hex');
const a='fullsafe-a',b='fullsafe-b';
function harness(){
 const map=new Map([['wayline-radio-shell-v4',new Map([['legacy','retained']])],['unrelated',new Map()]]),events=[],network=[];
 const caches={keys:async()=>[...map.keys()],delete:async k=>map.delete(k),open:async k=>{
   if(!map.has(k))map.set(k,new Map());const cache=map.get(k);return{put:async(u,r)=>cache.set(u,r.clone()),match:async u=>cache.get(u)?.clone(),keys:async()=>[...cache.keys()]};
 }};
 function worker(rev,corrupt=null){
  const handlers={},source=fs.readFileSync('build-'+rev+'/sw.js','utf8');
  vm.runInNewContext(source,{URL,Request,Response,Uint8Array,crypto:webcrypto,caches,self:{registration:{scope:origin+'/'},addEventListener(n,f){handlers[n]=f;},skipWaiting(){events.push('skip');},clients:{claim(){events.push('claim');}}},fetch:async req=>{const p=new URL(req.url).pathname;network.push(p);assert.equal(req.credentials,'omit');assert.equal(req.redirect,'error');return p===corrupt?new Response('wrong 200'):new Response(bytes(rev,p));}});
  function life(type){let promise;handlers[type]({waitUntil(x){promise=x;}});return promise;}
  function request(path,mode='cors',method='GET'){let response;handlers.fetch({request:{url:new URL(path,origin).href,method,mode},respondWith(p){response=p;}});return response;}
  return {install:()=>life('install'),activate:()=>life('activate'),request};
 }
 return{map,events,network,worker};
}
test('immutable versioned entry references, exact hashes, and root module SRI',()=>{
 for(const rev of [a,b]){
  const c=config(rev);assert.equal(Object.keys(c.assets).length,8);
  for(const [p,h] of Object.entries(c.assets)){assert.ok(p.startsWith('/_wayline-shell/'+rev+'/'));assert.equal(hash(bytes(rev,p)),h);}
  for(const route of ['/','/admin']){
   const html=bytes(rev,c.aliases[route]).toString();
   for(const m of html.matchAll(/(?:src|href)="([^"]+)"(?: integrity="([^"]+)")?/g)){
     if(!m[1].startsWith('/_wayline-shell/'))continue;
     assert.ok(Object.hasOwn(c.assets,m[1]));if(/\.(?:css|js)$/.test(m[1]))assert.equal(m[2],'sha256-'+createHash('sha256').update(bytes(rev,m[1])).digest('base64'));
   }
  }
  const paths=Object.keys(c.assets),player=paths.find(p=>p.includes('/js/player.')),dashboard=paths.find(p=>p.includes('/js/dashboard.'));
  const original=fs.readFileSync('source/js/player.js','utf8'),module=fs.readFileSync('source/js/announcement-playout.js','utf8');
  const wrap="const { announcementRetryDelayMs, selectAnnouncementCandidates } = (() => {\n"+module.replace(/^export function /gm,'function ')+"\nreturn { announcementRetryDelayMs, selectAnnouncementCandidates };\n})();";
  assert.equal(bytes(rev,player).toString(),wrap+original.slice(original.indexOf(';')+1));
  const d=fs.readFileSync('source/js/dashboard.js','utf8'),configJs=fs.readFileSync('source/js/config.js','utf8');
  assert.equal(bytes(rev,dashboard).toString(),configJs+'\n'+d.replace("if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));\n",''));
  assert.ok(!paths.some(p=>p.includes('/js/announcement-playout.')||p.includes('/js/config.')));
  for(const route of ['/','/admin']){
   const html=bytes(rev,c.aliases[route]).toString();
   for(const m of html.matchAll(/(?:src|href)="([^"]+)"/g))assert.ok(m[1].startsWith('/'),'absolute entry reference '+m[1]);
   assert.ok(!/https?:/.test(html));
  }
  for(const css of paths.filter(p=>p.endsWith('.css')))assert.ok(!/@import\b|url\s*\(/i.test(bytes(rev,css).toString()));
  const manifest=JSON.parse(bytes(rev,paths.find(p=>p.endsWith('.webmanifest'))));
  assert.equal(manifest.start_url,'/');assert.ok(manifest.icons.every(icon=>c.assets[icon.src]));
 }
});
test('all wrong HTTP 200 immutable assets reject staged install without old cache loss',async()=>{
 const f=harness(),old=f.worker(a);await old.install();await old.activate();const oldKeys=[...f.map.keys()];
 for(const p of Object.keys(config(b).assets)){await assert.rejects(f.worker(b,p).install(),/mismatch/);assert.ok(oldKeys.every(k=>f.map.has(k)));assert.equal((await f.worker(b).request("/","navigate")).type,"error");assert.equal(hash(Buffer.from(await(await old.request('/','navigate')).arrayBuffer())),config(a).assets[config(a).aliases['/']]);}
});
test('waiting generation serves coherent own route aliases, never previous assets, then activates',async()=>{
 const f=harness(),old=f.worker(a);await old.install();await old.activate();const next=f.worker(b);await next.install();
 for(const route of ['/','/index.html','/admin','/admin/','/admin.html']){
  for(const [rev,w] of [[a,old],[b,next]])assert.equal(hash(Buffer.from(await(await w.request(route,'navigate')).arrayBuffer())),config(rev).assets[config(rev).aliases[route]]);
 }
 const prior=Object.keys(config(a).assets)[0];assert.equal((await next.request(prior)).type,'error');
 assert.deepEqual(f.events,[]);await next.activate();assert.equal(f.map.size,3);assert.ok(f.map.has('wayline-radio-shell-v4')&&f.map.has('unrelated'));
});
test('API and media, cross-origin, invite and POST never cached or intercepted',async()=>{
 const f=harness(),w=f.worker(a);await w.install();
 for(const route of ['/api/v1/admin/audit-logs','/stream/test','/invite?token=synthetic','/sw.js','https://outside.invalid/x','/admin/unknown'])assert.equal(w.request(route,'navigate'),undefined);
 assert.equal(w.request('/','navigate','POST'),undefined);
 assert.equal(f.network.length,Object.keys(config(a).assets).length);
 assert.equal((await w.request('/_wayline-shell/unknown/file.js')).type,'error');
});
test('same complete descriptor reuses cache without wrong network bytes; missing asset never fetches during request',async()=>{
 const f=harness(),w=f.worker(a);await w.install();
 const start=f.network.length;await f.worker(a).install();assert.equal(f.network.length,start);const k=[...f.map.keys()].find(k=>k.includes('atomic-shell:')),p=Object.keys(config(a).assets)[0];f.map.get(k).delete(origin+p);
 const count=f.network.length;assert.equal((await w.request(p)).type,'error');assert.equal(f.network.length,count);
});
test('actual v4 network-first mixing reproduced; immutable stage leaves legacy pair unchanged',async()=>{
 const v4=fs.readFileSync('source/sw.js','utf8'),handlers={},legacyCache=new Map(),network=new Map();
 const oldIndex=fs.readFileSync('legacy-index.html'),oldPlayer=fs.readFileSync('legacy-player.js'),newPlayer=fs.readFileSync('source/js/player.js');
 const toKey=x=>typeof x==='string'?new URL(x,origin).href:x.url;
 let offline=false;
 const caches={keys:async()=>['wayline-radio-shell-v4'],open:async()=>({match:async req=>legacyCache.get(toKey(req))?.clone(),put:async(req,response)=>legacyCache.set(toKey(req),response.clone())})};
 vm.runInNewContext(v4,{URL,Request,Response,location:new URL(origin),self:{addEventListener(n,f){handlers[n]=f;}},caches,fetch:async req=>{if(offline)throw Error('offline');const body=network.get(new URL(req.url).pathname);if(!body)throw Error('missing fixture');return new Response(body);}});
 const request=async path=>{let p;handlers.fetch({request:new Request(origin+path),respondWith(x){p=x;}});return Buffer.from(await(await p).arrayBuffer());};
 network.set('/index.html',oldIndex);network.set('/js/player.js',oldPlayer);
 assert.deepEqual(await request('/index.html'),oldIndex);assert.deepEqual(await request('/js/player.js'),oldPlayer);
 // Existing deployment pattern creates mismatched versions even with intact HTML.
 network.set('/js/player.js',newPlayer);assert.deepEqual(await request('/js/player.js'),newPlayer);
 offline=true;assert.deepEqual(await request('/index.html'),oldIndex);assert.deepEqual(await request('/js/player.js'),newPlayer);
 // A separate immutable namespace is staged while the legacy URL bytes stay exact.
 offline=false;network.set('/js/player.js',oldPlayer);await request('/js/player.js');
 const cfg=config(a);for(const path of Object.keys(cfg.assets))network.set(path,bytes(a,path));
 assert.deepEqual(await request('/index.html'),oldIndex);assert.deepEqual(await request('/js/player.js'),oldPlayer);
 const f=harness(),next=f.worker(a);await next.install(); // separate atomic cache; old v4 remains the controller
 offline=true;assert.deepEqual(await request('/index.html'),oldIndex);assert.deepEqual(await request('/js/player.js'),oldPlayer);
 assert.equal(hash(Buffer.from(await(await next.request('/','navigate')).arrayBuffer())),cfg.assets[cfg.aliases['/']]);
});
