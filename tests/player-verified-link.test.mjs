import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const player=fs.readFileSync(new URL('../apps/web/js/player.js',import.meta.url),'utf8');
const html=fs.readFileSync(new URL('../apps/web/index.html',import.meta.url),'utf8');
const code=player.slice(player.indexOf('  function stationLinkHint('),player.indexOf('  let shownStationLink='));
const {verifiedStationLink,stationLinkHint,stationLinkEntryFromResponse}=new Function('URL',code+'\nreturn {verifiedStationLink,stationLinkHint,stationLinkEntryFromResponse:typeof stationLinkEntryFromResponse==="function"?stationLinkEntryFromResponse:()=>null};')(URL);
const s={company_slug:'road',slug:'north',name:'North',stream_url:'https://example.invalid/private?secret=synthetic'};
const entry='/_wayline-shell/'+'a'.repeat(64)+'/index.html';
const build=(station=s,rows=[s],state='ready',online=true,origin='https://radio.example',path=entry)=>verifiedStationLink(station,rows,state,online,origin,path);
test('exact public station identifiers form a same-origin qualified selection-only link',()=>{
 const result=build();assert.equal(result,'https://radio.example'+entry+'#station=road/north');
 assert.deepEqual(stationLinkHint(new URL(result).hash),{company:'road',slug:'north'});
 assert.doesNotMatch(result,/private|secret|stream/);
 assert.equal(build(s,[s],'ready',true,'http://localhost:8080'),'http://localhost:8080'+entry+'#station=road/north');
});
test('no demo/stale/missing/ambiguous/offline, unsafe slug or non-origin link',()=>{
 for(const state of ['stale','demo','loading','empty','failed'])assert.equal(build(s,[s],state),null);
 assert.equal(build(s,[s],'ready',false),null);
 assert.equal(build(s,[]),null);assert.equal(build(s,[s,{...s,company_slug:'other'}]),null);
 assert.equal(build(s,[{...s,company_slug:'other'}]),null);
 for(const slug of ['north/other','north?x','north#x','North','north\n','north%2fother',''])assert.equal(build({...s,slug},[{...s,slug}]),null);
 for(const origin of ['https://u:p@radio.example','https://radio.example/api','https://radio.example?token=x','file:///tmp/site','null','https://radio.example#x'])assert.equal(build(s,[s],'ready',true,origin),null);
});
test('capability requires exact nonredirected, no-store public catalog response and immutable route',()=>{
 const origin='https://radio.example',make=(value=entry,overrides={})=>({status:200,redirected:false,type:'basic',url:origin+'/api/v1/public/stations',headers:new Headers({'x-wayline-station-link-entry':value,'cache-control':'no-store'}),...overrides});
 assert.equal(stationLinkEntryFromResponse(make(),origin),entry);
 for(const path of [null,'/','/index.html','https://radio.example'+entry,entry+'?x=1',entry+'#x',entry+'/',entry.toUpperCase(),entry+', '+entry,'/_wayline-shell/'+'a'.repeat(63)+'/index.html']) {
  assert.equal(build(s,[s],'ready',true,origin,path),null);
  assert.equal(stationLinkEntryFromResponse(make(path??''),origin),null);
 }
 for(const bad of [{status:201},{redirected:true},{type:'cors'},{url:origin+'/api/v1/public/stations?x=1'},{url:'https://other.example/api/v1/public/stations'},{headers:new Headers({'x-wayline-station-link-entry':entry})},{headers:new Headers({'x-wayline-station-link-entry':entry,'cache-control':'public,max-age=60'})}]) assert.equal(stationLinkEntryFromResponse(make(entry,bad),origin),null);
 assert.equal(stationLinkEntryFromResponse(make(undefined,{headers:null}),origin),null);
});
test('display is explicit, readonly; stale state clears field without network, clipboard or playback',()=>{
 assert.match(html,/id="stationLinkPanel" hidden/);
 assert.match(html,/id="showStationLink"[^>]*disabled/);
 assert.match(html,/id="stationLinkValue"[^>]*readonly hidden/);
 const render=player.slice(player.indexOf('  function renderStationLink('),player.indexOf('  let stationHint='));
 const show=player.slice(player.indexOf('  function showVerifiedStationLink('),player.indexOf("  $('showStationLink')?.addEventListener"));
 let available='https://radio.example'+entry+'#station=road/north';
 const ids=['stationLinkPanel','showStationLink','stationLinkValue','stationLinkStatus','stationLinkLabel'];
 const data=Object.fromEntries(ids.map(id=>[id,{hidden:true,value:'',disabled:true,textContent:'',focus(){this.focused=true},select(){this.selected=true}}]));
 const f=new Function('$','tx','currentStationLink','document','shareLinkForeground','let shownStationLink=null,selected={},shareCatalogEpoch=0;'+render+show+'return {renderStationLink,showVerifiedStationLink};')(id=>data[id],x=>x,()=>available,{activeElement:null,body:{}},()=>true);
 f.renderStationLink();assert.equal(data.stationLinkValue.hidden,true);assert.equal(data.showStationLink.disabled,false);
 f.showVerifiedStationLink();assert.equal(data.stationLinkValue.value,available);assert.equal(data.stationLinkValue.selected,true);
 available=null;f.renderStationLink();assert.equal(data.stationLinkValue.value,'');assert.equal(data.stationLinkValue.hidden,true);assert.equal(data.showStationLink.disabled,true);
 available='https://radio.example'+entry+'#station=road/north';f.renderStationLink();assert.equal(data.stationLinkValue.hidden,true);
 assert.doesNotMatch(show,/clipboard|fetch\(|play\(|location\./);
});
test('pre-outage ordinary catalog response cannot verify sharing after offline-online ABA; a fresh response is required',async()=>{
 const load=player.slice(player.indexOf('  async function loadStations(){'),player.indexOf("  $('stationCards').addEventListener"));
 const refresh=player.slice(player.indexOf('  async function refreshStationStatus(){'),player.indexOf('  function ',player.indexOf('  async function refreshStationStatus(){')+10));
 // Extract exactly the provider functions; mock only the request and unrelated rendering/playback.
 const refreshEnd=refresh.lastIndexOf('  }');
 const selection=player.slice(player.indexOf('  function selectionIdentity('),player.indexOf('  function resolveStationHint('));
 const validation=player.slice(player.indexOf('  function renderableStationCatalog('),player.indexOf('  // Stream routes are slug-addressed.'));
 const body=refresh.slice(0,refreshEnd+3);
 for(const method of ['loadStations','refreshStationStatus']){
  const h=new Function('row',`let stations=[],selected=null,stationHint=null,catalogState='loading',stationCatalogEpoch=0,shareCatalogEpoch=0,shareCatalogVerified=false,stationRequestInFlight=false,online=true,foreground=true;
 let requests=[],shareLinkEntry=null,window={location:{origin:'https://radio.example'}};const stationLinkEntryFromResponse=r=>r.entry||null;const linkNetworkOffline=()=>!online,shareLinkForeground=()=>foreground;const fetch=()=>new Promise(resolve=>requests.push((entry='qualified')=>resolve({ok:true,entry,json:async()=>({stations:[row]})})));
 const cancelResponseBody=async()=>{},denyLinkedCatalog=()=>false,resolveStationHint=()=>false,localStations=()=>[],clearStation=()=>{},setStation=()=>{},renderCards=()=>{},markCatalogUnavailable=()=>{shareCatalogVerified=false;};
 ${code.slice(0,code.indexOf('  // The public API'))}
 ${validation}
 ${selection}
 ${load}
 ${body}
 return {loadStations,refreshStationStatus,requests,verified:()=>shareCatalogVerified,entry:()=>shareLinkEntry,outage(){online=false;shareCatalogEpoch++;shareCatalogVerified=false;online=true;void refreshStationStatus();},hide(){foreground=false;shareCatalogEpoch++;shareCatalogVerified=false;},show(){foreground=true;void refreshStationStatus();}};`)(s);
  const stale=h[method]();assert.equal(h.requests.length,1);h.outage();h.requests[0]();await stale;
  assert.equal(h.verified(),false);assert.equal(h.requests.length,2);
  h.requests[1]();await new Promise(resolve=>setImmediate(resolve));assert.equal(h.verified(),true);
  h.hide();const hidden=h[method]();assert.equal(h.requests.length,3);
  h.show();h.requests[2]();await hidden;
  assert.equal(h.verified(),false);assert.equal(h.requests.length,4);
  h.requests[3]();await new Promise(resolve=>setImmediate(resolve));assert.equal(h.verified(),true);assert.equal(h.entry(),'qualified');
  const oldServer=h[method]();h.requests[4](null);await oldServer;
  assert.equal(h.verified(),false);assert.equal(h.entry(),null);
  const newServer=h[method]();h.requests[5]('next-qualified');await newServer;
  assert.equal(h.verified(),true);assert.equal(h.entry(),'next-qualified');
 }
 assert.match(player,/addEventListener\('offline',\(\)=>\{invalidateShareCatalog\(\)/);
});


test('link lifecycle handlers revoke foreground authority on hide and require fresh catalog on restoration',()=>{
 const source=player.slice(player.indexOf('  let shownStationLink='),player.indexOf('  let stationHint='));
 assert.match(source,/sharePageActive/);assert.match(source,/!document.hidden/);
 assert.match(player,/addEventListener\('pagehide',\(\)=>\{sharePageActive=false;replaceMediaActions\(false\);invalidateShareCatalog\(\)/);
 assert.match(player,/addEventListener\('pageshow',\(\)=>\{if\(!document.hidden\)syncFavorites\(\);if\(!sharePageActive\)/);
 assert.match(player,/addEventListener\('visibilitychange',\(\)=>\{if\(document.hidden\)invalidateShareCatalog\(\)/);
});


function focusFixture(){
 const render=player.slice(player.indexOf('  function renderStationLink('),player.indexOf('  let stationHint='));
 const show=player.slice(player.indexOf('  function showVerifiedStationLink('),player.indexOf("  $('showStationLink')?.addEventListener"));
 let available='https://radio.example'+entry+'#station=road/north',foreground=true,active,retireFocus=null,onRetire=null;
 const body={id:'body'},doc={body,get activeElement(){return active;}};
 active=body;
 const data=Object.fromEntries(['stationLinkPanel','showStationLink','stationLinkValue','stationLinkStatus','stationLinkLabel','stationSearch','languageSelect'].map(id=>{
  let hidden=id==='stationLinkValue'||id==='stationLinkLabel'||id==='stationLinkPanel',disabled=id==='showStationLink';
  const node={id,isConnected:true,value:'',textContent:'',
   get hidden(){return hidden},set hidden(v){hidden=v;if(v&&active===node){active=retireFocus||body;retireFocus=null;onRetire?.();}},
   get disabled(){return disabled},set disabled(v){disabled=v;if(v&&active===node){active=retireFocus||body;retireFocus=null;onRetire?.();}},
   focus(){if(!hidden&&!disabled)active=node},select(){this.selected=true}};
  return [id,node];
 }));
 const f=new Function('$','tx','currentStationLink','document','shareLinkForeground',
  'let shownStationLink=null,selected={},shareCatalogEpoch=0;'+render+show+'return {renderStationLink,showVerifiedStationLink,advanceEpoch(){shareCatalogEpoch++},replaceScope(){selected={}}};')(
  id=>data[id],x=>x,()=>available,doc,()=>foreground);
 f.renderStationLink();
 return {data,doc,...f,available(v){available=v},foreground(v){foreground=v},retireFocus(id){retireFocus=data[id]},onRetire(fn){onRetire=fn},active:()=>active.id};
}
test('focused verified link retirement returns focus to station search when capability is lost',()=>{
 const f=focusFixture();f.showVerifiedStationLink();assert.equal(f.active(),'stationLinkValue');
 f.available(null);f.renderStationLink();
 assert.equal(f.data.stationLinkValue.value,'');assert.equal(f.data.stationLinkValue.hidden,true);
 assert.equal(f.data.showStationLink.disabled,true);assert.equal(f.active(),'stationSearch');
});
test('focused verified link rotation returns focus to enabled Show without auto revealing new link',()=>{
 const f=focusFixture();f.showVerifiedStationLink();
 const next='https://radio.example/_wayline-shell/'+'b'.repeat(64)+'/index.html#station=road/north';
 f.available(next);f.renderStationLink();
 assert.equal(f.data.stationLinkValue.value,'');assert.equal(f.data.stationLinkValue.hidden,true);
 assert.equal(f.data.showStationLink.disabled,false);assert.equal(f.active(),'showStationLink');
 f.showVerifiedStationLink();assert.equal(f.active(),'stationLinkValue');assert.equal(f.data.stationLinkValue.value,next);
});
test('focused Show retirement returns focus to search, never unrelated focus or hidden page',()=>{
 const f=focusFixture();f.data.showStationLink.focus();
 f.available(null);f.renderStationLink();assert.equal(f.active(),'stationSearch');
 const other=focusFixture();other.showVerifiedStationLink();other.data.languageSelect.focus();
 other.available(null);other.renderStationLink();assert.equal(other.active(),'languageSelect');
 const hidden=focusFixture();hidden.showVerifiedStationLink();hidden.foreground(false);
 hidden.available(null);hidden.renderStationLink();assert.equal(hidden.active(),'body');
 hidden.foreground(true);hidden.available('https://radio.example'+entry+'#station=road/north');hidden.renderStationLink();
 assert.equal(hidden.active(),'body');assert.equal(hidden.data.stationLinkValue.hidden,true);
});
test('link retirement never steals a different control acquired during DOM retirement',()=>{
 const f=focusFixture();f.showVerifiedStationLink();f.retireFocus('languageSelect');
 f.available(null);f.renderStationLink();assert.equal(f.active(),'languageSelect');
});

test('focus restoration refuses changed or hidden scope during retirement even when value remains null',()=>{
 for(const change of ['epoch','selection','hidden']){
  const f=focusFixture();f.showVerifiedStationLink();
  f.onRetire(()=>{if(change==='epoch')f.advanceEpoch();else if(change==='selection')f.replaceScope();else f.foreground(false);});
  f.available(null);f.renderStationLink();
  assert.equal(f.active(),'body');assert.equal(f.data.stationLinkValue.value,'');assert.equal(f.data.stationLinkValue.hidden,true);
 }
});
