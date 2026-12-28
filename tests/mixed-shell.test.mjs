import { createHash } from 'node:crypto';
import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs';
const raw=fs.readFileSync(new URL('../apps/web/js/player.js',import.meta.url),'utf8'), code=raw.slice(raw.indexOf('(() => {'));
const old=fs.readFileSync(new URL('./fixtures/radio-legacy-listener.html',import.meta.url),'utf8'),fresh=fs.readFileSync(new URL('../apps/web/index.html',import.meta.url),'utf8');
const words={en:'The page and player versions do not match. Reload when you are online.',ru:'Версии страницы и плеера не совпадают. Обновите страницу при подключении к интернету.',tg:'Нусхаҳои саҳифа ва плеер мувофиқ нестанд. Ҳангоми пайвастшавӣ ба интернет саҳифаро нав кунед.'};
function fixture(html,locale='en',omit=[]){
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]).filter(x=>!omit.includes(x)),nodes=new Map(),calls={api:0,media:0,timers:0,registration:0,writes:0};
 const el=id=>({id,textContent:'',innerHTML:'',children:[],value:'',disabled:false,hidden:false,checked:true,paused:true,error:null,src:'',dataset:{},events:{},attributes:{},classList:{add(){},remove(){},toggle(){}},addEventListener(k,f){this.events[k]=f;},setAttribute(k,v){this.attributes[k]=v;},removeAttribute(k){if(k==='src')this.src='';delete this.attributes[k];},querySelector(){return el('chip');},querySelectorAll(){return [];},contains(){return false;},pause(){calls.media++;this.paused=true;},load(){calls.media++;},play(){calls.media++;return Promise.resolve();}});
 for(const id of ids)nodes.set(id,el(id));const doc={documentElement:{lang:'en'},body:{appendChild(n){nodes.set(n.id,n);}},getElementById(id){return nodes.get(id)||null;},querySelectorAll(){return[];},createElement(){return el('');},addEventListener(){}};
 const env={document:doc,navigator:{onLine:false,serviceWorker:{register(){calls.registration++;return Promise.resolve();}}},localStorage:{getItem(k){return k==='wayline-language'?locale:null;},setItem(){calls.writes++;}},window:{addEventListener(){},setInterval(){calls.timers++;},setTimeout(){calls.timers++;return 1;},clearTimeout(){},confirm(){return false;}},fetch:async()=>{calls.api++;return {ok:true,json:async()=>({stations:[],announcements:[]})};},AbortSignal,console,announcementRetryDelayMs:()=>10,selectAnnouncementCandidates:()=>[]};
 const run=()=>vm.runInNewContext(code,env);
 return {doc,nodes,calls,run};
}
for(const locale of ['en','ru','tg'])test('old exact HTML + new JS fails closed with localized reload message: '+locale,()=>{
 const f=fixture(old,locale);assert.doesNotThrow(f.run);assert.equal(f.doc.documentElement.lang,locale);
 assert.equal(f.nodes.get('playerMessage').textContent,words[locale]);assert.equal(f.nodes.get('playButton').disabled,true);assert.equal(f.nodes.get('announcementAutoPlay').disabled,true);
 assert.deepEqual(f.calls,{api:0,media:0,timers:0,registration:0,writes:0});
});
test('language choice in incompatible view updates message only, no preferences or playback',()=>{
 const f=fixture(old,'bad');f.run();const selector=f.nodes.get('languageSelect');assert.equal(f.doc.documentElement.lang,'en');selector.value='tg';selector.events.change({target:selector});assert.equal(f.doc.documentElement.lang,'tg');assert.equal(f.nodes.get('playerMessage').textContent,words.tg);assert.equal(f.calls.writes,0);
});
test('missing status nodes still produce an accessible instruction and no initialization',()=>{
 const f=fixture(old,'en',['playerMessage','stationCount']);f.run();const n=f.nodes.get('shellMismatchNotice');assert.equal(n.textContent,words.en);assert.equal(n.attributes.role,'status');assert.equal(f.calls.api,0);
});
test('missing announcement preference status fails closed rather than hiding failed writes',()=>{
 const f=fixture(fresh,'en',['announcementPreferenceStatus']);f.run();
 assert.equal(f.nodes.get('playerMessage').textContent,words.en);
 assert.equal(f.nodes.get('announcementAutoPlay').disabled,true);
 assert.deepEqual(f.calls,{api:0,media:0,timers:0,registration:0,writes:0});
});
test('matching exact new shell starts ordinary public station request and timers',async()=>{
 const f=fixture(fresh);assert.doesNotThrow(f.run);await new Promise(setImmediate);assert.equal(f.calls.api,1);assert.equal(f.calls.timers,2);assert.notEqual(f.nodes.get('playerMessage').textContent,words.en);
});

test('new listener entry integrity pins exact current module and differs from historical bytes and inert marker',()=>{
 const integrity=fresh.match(/<script type="module" src="js\/player.js" integrity="(sha256-[A-Za-z0-9+/=]+)" crossorigin="anonymous"><\/script>/)?.[1];
 const digest=text=>'sha256-'+createHash('sha256').update(text).digest('base64');
 // Historical source blob d4be20ec... resides in Git history; the actual former
 // SHA-256 was recorded from those exact bytes before replacing the unsafe executable fixture.
 const historical='sha256-'+Buffer.from('bd39e7bcd2fce6ae1d35806eea912ad9addf769df62e788070124b629d963b8f','hex').toString('base64');
 const marker=fs.readFileSync(new URL('./fixtures/radio-legacy-player.js',import.meta.url));
 const context={window:{}};vm.runInNewContext(marker.toString('utf8'),context);
 assert.deepEqual(context.window,{waylineStaleEntryExecuted:true});
 assert.ok(integrity);assert.equal(integrity,digest(raw));assert.notEqual(integrity,historical);assert.notEqual(integrity,digest(marker));assert.notEqual(digest(marker),historical);
 assert.match(fresh,/<button id="playButton"[^>]* disabled>/);
 assert.match(fresh,/Player loading. If unavailable, reload online/);
});
