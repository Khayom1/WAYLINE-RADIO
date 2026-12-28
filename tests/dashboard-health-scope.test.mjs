import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../apps/web/js/dashboard.js',import.meta.url),'utf8');
const part=(from,to)=>source.slice(source.indexOf(from),source.indexOf(to,source.indexOf(from)));
function fixture(lang='en'){
 const callbacks=[],elements=new Map();
 const ctx=vm.createContext({lang,remote:{id:1},company:'a',epoch:0,state:{companies:[],stations:[],tracks:[],items:[]},renderCount:0,selectedCompany:()=>ctx.company,$:id=>{if(!elements.has(id))elements.set(id,{});return elements.get(id);},card:()=>'',stationObservationCurrent:()=>true,observedStationRows:()=>ctx.state.stations,eligible:()=>false,escape:String,api:()=>new Promise((resolve,reject)=>callbacks.push({resolve,reject})),captureRemoteScope:()=>ctx.remote?{connection:ctx.remote,company:ctx.company,epoch:ctx.epoch}:null,remoteScopeCurrent:t=>!!t&&t.connection===ctx.remote&&t.company===ctx.company&&t.epoch===ctx.epoch});
 vm.runInContext(part('const dict={','const base=')+'\nconst tr=k=>dict[lang]?.[k]||dict.en[k]||k;\n'+part('function stationEvidence(','function renderOverview(){')+'\n'+part('function renderOverview(){','function renderCompanies()')+'\n'+part('let healthRequestInFlight=','let stationStatusRequestInFlight=')+'\nthis.refresh=refreshHealth;this.draw=renderOverview;this.observation=()=>typeof healthObservation==="undefined"?state.health:healthObservation?.result;',ctx);
 return {ctx,callbacks,draw:()=>{ctx.draw();return elements.get('readinessList').innerHTML;}};
}
const healthy={ok:true,streaming_ready:true,workers:{collector:{status:'healthy'},broadcaster:{status:'healthy'}}};
test('same connection A-B-A old health operation cannot block current or publish stale result',async()=>{
 const {ctx,callbacks,draw}=fixture();const a=ctx.refresh();ctx.company='b';ctx.epoch++;const b=ctx.refresh();assert.equal(callbacks.length,2);ctx.company='a';ctx.epoch++;const c=ctx.refresh();assert.equal(callbacks.length,3);
 callbacks[0].resolve(healthy);await a;assert.match(draw(),/No current report/);
 callbacks[1].reject(new Error('old'));await b;assert.match(draw(),/No current report/);
 callbacks[2].resolve(healthy);await c;assert.match(draw(),/API responded/);
});
test('old connection settlement cannot overwrite or clear new request',async()=>{
 const {ctx,callbacks,draw}=fixture();const a=ctx.refresh();ctx.remote={id:2};ctx.epoch++;const b=ctx.refresh();assert.equal(callbacks.length,2);
 callbacks[0].reject(new Error('old'));await a;await ctx.refresh();assert.equal(callbacks.length,2);
 callbacks[1].resolve(healthy);await b;assert.match(draw(),/Recent heartbeat/);
 ctx.remote=null;ctx.epoch++;assert.doesNotMatch(draw(),/Recent heartbeat/);
});
test('current error is unconfirmed not a known failed server; strict booleans and worker states',async()=>{
 const {ctx,callbacks,draw}=fixture();let a=ctx.refresh();callbacks[0].reject(new Error('no response'));await a;assert.match(draw(),/No current report/);assert.doesNotMatch(draw(),/Unavailable/);
 a=ctx.refresh();callbacks[1].resolve({ok:'true',streaming_ready:1,workers:{collector:{status:'healthy'},broadcaster:{status:'future'}}});await a;
 assert.doesNotMatch(draw(),/API responded|Streaming HTTP reachable/);assert.match(draw(),/Recent heartbeat/);
});
for(const [lang,values] of Object.entries({en:['API responded','Streaming HTTP reachable','Recent heartbeat','Not checked'],ru:['API ответил','HTTP сервера доступен','Недавний сигнал','Не проверено'],tg:['API ҷавоб дод','HTTP-и сервер дастрас','Сигнали нав','Санҷида нашудааст']})){
 test(lang+' labels distinguish observation from playback and avoid generic readiness',async()=>{
  const {ctx,callbacks,draw}=fixture(lang);const a=ctx.refresh();callbacks[0].resolve(healthy);await a;
  for(const label of values)assert.ok(draw().includes(label),label);
  assert.doesNotMatch(draw(),/Live on Icecast|>Ready<|>Готово<|>Омода</);
 });
}

test('API and streaming HTTP evidence are independently mapped, explicit false vs unknown in separate rows',async()=>{
 const {ctx,callbacks,draw}=fixture();
 const row=(html,label)=>html.match(new RegExp('<strong>'+label+'</strong><small>([^<]*)</small>'))?.[1];
 for(const [ok,stream,apiLabel,streamLabel] of [
  [true,false,'API responded','Unavailable'],
  [false,true,'Unavailable','Streaming HTTP reachable (legacy report)'],
  [undefined,true,'No current report','Streaming HTTP reachable (legacy report)'],
  [true,undefined,'API responded','No current report'],
  [false,false,'Unavailable','Unavailable'],
  ['true',1,'No current report','No current report']
 ]){
  const p=ctx.refresh();callbacks.at(-1).resolve({ok,streaming_ready:stream});await p;
  const html=draw();
  assert.equal(row(html,'API / database'),apiLabel);
  assert.equal(row(html,'Streaming engine'),streamLabel);
  assert.equal(row(html,'Public audio playback'),'Not checked');
 }
});
