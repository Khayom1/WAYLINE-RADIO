'use strict';
// Only this exact static release is cached. No API/stream/credential content.
const CONFIG=/* CONFIG */;
const ROOT=new URL(self.registration.scope);
const PREFIX='wayline-radio-atomic-shell:'+encodeURIComponent(ROOT.href)+':';
const CACHE=PREFIX+CONFIG.revision;
const PINS=new Map(Object.entries(CONFIG.assets).map(([p,h])=>[new URL(p,ROOT).href,h]));
const ALIASES=new Map(Object.entries(CONFIG.aliases));
const DESCRIPTOR=CONFIG.descriptor;
const CLAIM=new URL('/_wayline-shell/'+CONFIG.revision+'/__cache_descriptor__',ROOT).href;
const COMPLETE=new URL('/_wayline-shell/'+CONFIG.revision+'/__cache_complete__',ROOT).href;
const mime=path=>path.endsWith('.html')?'text/html':path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':path.endsWith('.svg')?'image/svg+xml':'application/manifest+json';
const acceptable=(response,url)=>response.status===200&&!response.redirected&&response.url===url&&
 response.headers.get('content-type')?.split(';',1)[0].trim().toLowerCase()===mime(new URL(url).pathname);
const MAX_ASSET_BYTES=2*1024*1024;
function cancelBody(response){response?.body?.cancel().catch(()=>{});}
async function boundedBytes(response,limit){
 if(!response?.body)throw Error('Missing immutable response body');
 const reader=response.body.getReader(),chunks=[];let length=0;
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   length+=value.byteLength;
   if(length>limit)throw Error('Immutable response byte limit exceeded');
   chunks.push(value);
  }
  const body=new Uint8Array(length);let offset=0;
  for(const chunk of chunks){body.set(chunk,offset);offset+=chunk.byteLength;}
  return body;
 }catch(error){reader.cancel().catch(()=>{});throw error;}
 finally{reader.releaseLock();}
}
async function digest(response){
 try{
  const body=await boundedBytes(response.clone(),MAX_ASSET_BYTES);
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',body)),x=>x.toString(16).padStart(2,'0')).join('');
 }catch(error){cancelBody(response);throw error;}
}
async function markerMatches(response){
 if(!response)return false;
 const bytes=await boundedBytes(response,DESCRIPTOR.length);
 return bytes.length===DESCRIPTOR.length&&String.fromCharCode(...bytes)===DESCRIPTOR;
}
async function checkedAsset(response,url,expected){
 if(!response)return false;
 if(!acceptable(response,url)){cancelBody(response);return false;}
 if(await digest(response)!==expected){cancelBody(response);return false;}
 return true;
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 if(ROOT.pathname!=='/')throw Error('Root deployment required');
 const cache=await caches.open(CACHE);
 const claim=await cache.match(CLAIM);
 if(claim){
  if(!await markerMatches(claim))throw Error('Release descriptor mismatch');
 }else{
  // Only an empty unclaimed cache may be assigned. Never overwrite unknown or active bytes.
  if((await cache.keys()).length!==0)throw Error('Unclaimed nonempty release cache');
  await cache.put(CLAIM,new Response(DESCRIPTOR));
 }
 const complete=await cache.match(COMPLETE);
 if(complete&&!await markerMatches(complete))throw Error('Release completion marker mismatch');
 // An interrupted install may leave exactly verified entries. Resume missing
 // entries without deleting or overwriting existing data. Any corrupt existing
 // entry requires a new revision, never a cross-release substitution.
 for(const [url,expected] of PINS){
  let response=await cache.match(url);
  if(response){
   if(!await checkedAsset(response,url,expected))throw Error('Existing immutable asset content mismatch');
   cancelBody(response);continue;
  }
  response=await fetch(new Request(url,{cache:'reload',credentials:'omit',redirect:'error'}));
  if(!acceptable(response,url)){cancelBody(response);throw Error('Missing or invalid immutable asset');}
  if(await digest(response)!==expected){cancelBody(response);throw Error('Immutable asset content mismatch');}
  await cache.put(url,response);
 }
 // This marker is written only after the complete set was verified.
 if(!complete)await cache.put(COMPLETE,new Response(DESCRIPTOR));
})()));
// No skipWaiting or clients.claim. Existing controlled tabs continue their prior shell.
async function verifiedTuple(cache){
 const claim=await cache.match(CLAIM),complete=await cache.match(COMPLETE);
 if(!await markerMatches(claim)||!await markerMatches(complete))return false;
 for(const [url,expected] of PINS){
  const response=await cache.match(url);
  if(!await checkedAsset(response,url,expected))return false;
  cancelBody(response);
 }
 return true;
}
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 if(!await verifiedTuple(cache))throw Error('Incomplete or changed shell during activation');
 // Never delete legacy, unrelated, or previous immutable generations here.
 // Rollback/retention requires separate policy and native validation.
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
  if(!await markerMatches(complete))return Response.error();
  if(event.request.mode==='navigate'&&!await verifiedTuple(cache))return Response.error();
  const response=await cache.match(target);
  return await checkedAsset(response,target,PINS.get(target))?response:Response.error();
 })().catch(()=>Response.error()));
});
