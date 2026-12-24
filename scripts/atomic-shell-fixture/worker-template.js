'use strict';
// Prototype: only this exact static release is cached. No API/stream/credential content.
const CONFIG=/* CONFIG */;
const ROOT=new URL(self.registration.scope);
const PREFIX='wayline-radio-atomic-shell:'+encodeURIComponent(ROOT.href)+':';
const CACHE=PREFIX+CONFIG.revision;
const PINS=new Map(Object.entries(CONFIG.assets).map(([p,h])=>[new URL(p,ROOT).href,h]));
const ALIASES=new Map(Object.entries(CONFIG.aliases));
const DESCRIPTOR=CONFIG.descriptor;
const CLAIM=new URL('/_wayline-shell/'+CONFIG.revision+'/__cache_descriptor__',ROOT).href;
const COMPLETE=new URL('/_wayline-shell/'+CONFIG.revision+'/__cache_complete__',ROOT).href;
const digest=async response=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await response.clone().arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('');
self.addEventListener('install',event=>event.waitUntil((async()=>{
 if(ROOT.pathname!=='/')throw Error('Root deployment required');
 const cache=await caches.open(CACHE);
 const claim=await cache.match(CLAIM);
 if(claim){
  if(await claim.text()!==DESCRIPTOR)throw Error('Release descriptor mismatch');
 }else{
  // Only an empty unclaimed cache may be assigned. Never overwrite unknown or active bytes.
  if((await cache.keys()).length!==0)throw Error('Unclaimed nonempty release cache');
  await cache.put(CLAIM,new Response(DESCRIPTOR));
 }
 const complete=await cache.match(COMPLETE);
 if(complete&&await complete.text()!==DESCRIPTOR)throw Error('Release completion marker mismatch');
 // An interrupted install may leave exactly verified entries. Resume missing
 // entries without deleting or overwriting existing data. Any corrupt existing
 // entry requires a new revision, never a cross-release substitution.
 for(const [url,expected] of PINS){
  let response=await cache.match(url);
  if(response){
   if(!response.ok||await digest(response)!==expected)throw Error('Existing immutable asset content mismatch');
   continue;
  }
  response=await fetch(new Request(url,{cache:'reload',credentials:'omit',redirect:'error'}));
  if(!response.ok)throw Error('Missing immutable asset');
  if(await digest(response)!==expected)throw Error('Immutable asset content mismatch');
  await cache.put(url,response);
 }
 // This marker is written only after the complete set was verified.
 if(!complete)await cache.put(COMPLETE,new Response(DESCRIPTOR));
})()));
// No skipWaiting or clients.claim. Existing controlled tabs continue their prior shell.
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const keys=await caches.keys();
 await Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)));
 // Preserve legacy v4 and all unrelated caches for explicit migration/rollback.
})()));
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(event.request.method!=='GET'||url.origin!==ROOT.origin)return;
 const canonical=new URL(url.pathname,ROOT).href;
 let target=PINS.has(canonical)?canonical:null;
 if(event.request.mode==='navigate'&&ALIASES.has(url.pathname))target=new URL(ALIASES.get(url.pathname),ROOT).href;
 if(!target){
  if(url.pathname.startsWith('/_wayline-shell/'))event.respondWith(Response.error()); // never cross-version fallback
  return; // API, stream, invite, SW and all other resources are not intercepted.
 }
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE),complete=await cache.match(COMPLETE);
  if(!complete||await complete.text()!==DESCRIPTOR)return Response.error();
  const response=await cache.match(target);
  return response&&response.ok&&await digest(response)===PINS.get(target)?response:Response.error();
 })());
});
