import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(process.env.WAYLINE_PLAYER_UNDER_TEST||new URL('../apps/web/js/player.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../apps/web/index.html', import.meta.url), 'utf8');
const slice = (begin, end) => {
  const a=source.indexOf(begin), b=source.indexOf(end, a);
  assert.ok(a >= 0 && b > a);
  return source.slice(a,b);
};

function fixture(local = [], store = new Map(), denied = false, hash = "") {
  let confirmed = true, duringConfirm = null, readsDenied = false, storageWrites = 0, onCardsRewrite = null, afterFavoriteWrite = null;
  let normalizations=0;
  const start = slice('  const i18n=', '  const savedLanguage=');
  const cards = slice('  function stationCountLabel(', '  async function cancelResponseBody(');
  const load = slice('  async function loadStations(', "  $('stationCards').addEventListener");
  const begin = source.includes("  window.addEventListener('hashchange'") ? "  window.addEventListener('hashchange'" : source.includes('  function markCatalogUnavailable(')
    ? '  function markCatalogUnavailable(' : '  async function refreshStationStatus(';
  const refresh = slice(begin, '  function autoAnnouncementsEnabled(');
  const requests = [], nodes = new Map(), timers = new Map(), listeners = new Map(), events = new Map();
  const startup = slice('  applyLang();loadStations();window.setInterval(', '\n})();')
    .replace('applyLang();loadStations();', '');
  const $ = id => {
    if(!nodes.has(id)) {
      let markup='', writes=0;
      nodes.set(id,{id,textContent:'',isConnected:true,hidden:false,disabled:false,getClientRects(){return this.hidden?[]:[{}]},focus(){sandbox.document.activeElement=this;},contains(node){return node?.container===this&&node.generation===writes;},get innerHTML(){return markup;},set innerHTML(value){const held=this.contains(sandbox.document.activeElement);markup=value;writes++;if(id==='stationCards'&&held){sandbox.document.activeElement=sandbox.document.body;onCardsRewrite?.();onCardsRewrite=null;}},querySelectorAll(){const match=markup.match(/data-player-selection="([^"]+)"/);return match?[jumpNode(this,match[1].replaceAll('&quot;','"').replaceAll('&amp;','&'))]:[];},get writes(){return writes;},value:'',checked:false,addEventListener(name,fn){events.set(id+':'+name,fn);}});
    }
    return nodes.get(id);
  };
  function jumpNode(container,key){const node={container,generation:container.writes,dataset:{playerSelection:key},disabled:false,hidden:false,get isConnected(){return container.contains(this);},getClientRects(){return this.isConnected?[{}]:[]},focus(){sandbox.document.activeElement=this;}};return node;}
  let selections = 0, clears = 0, plays = 0, closedBodies = 0, announcementLoads = 0;const announcementModes=[];
  const sandbox = {
    $, AbortSignal, localStations: () => local,
    recordNormalization(){normalizations++;},
    localStorage:{getItem(k){if(readsDenied)throw Error("read denied");return store.get(k)??null;},setItem(k,v){storageWrites++;if(denied)throw Error("denied");store.set(k,v);if(k==='wayline-station-favorites-v1'&&afterFavoriteWrite){const hook=afterFavoriteWrite;afterFavoriteWrite=null;hook();}}},
    document: {hidden:false,body:{},activeElement:null,addEventListener(event,fn){ listeners.set(event,fn); }},
    navigator:{onLine:true},window: {location:{hash},addEventListener(event,fn){listeners.set("window:"+event,fn);},setInterval(fn,ms){ timers.set(ms,fn); },confirm(){const callback=duringConfirm;duringConfirm=null;callback?.();return confirmed;}},
    loadAnnouncements(manualOnly=false){ announcementLoads++;announcementModes.push(manualOnly); }, retireManualAnnouncementPage(){}, restoreManualAnnouncementPage(){}, replaceMediaActions(){},
    async cancelResponseBody(response) { await response.body.cancel(); },
    audio: { src:'fixture', paused:true, load(){}, play(){ plays++; this.paused=false; }, pause(){ this.paused=true; } },
    fetch(url,options) { return new Promise((resolve,reject) => requests.push({resolve,reject,url,options})); },
    console: {info(){}},
    selection() { selections++; }, clearing() { clears++; },
    updatePlayerState(){}, clearReconnect(){}, retryRadio(){ plays++; },
  };
  nodes.set('radioAudio',sandbox.audio);
  const wiring = [
    'let lang="en", stations=[], selected=null, stationRequestInFlight=false, catalogState="loading", wantsPlayback=false;',
    'const tx=k=>i18n[lang]?.[k]||i18n.en[k]||k;',
    'function setStation(x){selected=x;selection();renderCards();}',
    'function clearStation(){selected=null;clearing();renderCards();}'
  ].join('\n');
  const handlers=source.includes('  loadFavorites();')?slice("  $('stationCards').addEventListener", '  function clearReconnect('):'';
  const pages = slice("  window.addEventListener('pagehide'", "  window.addEventListener('online'");
  const normalizationProbe='const originalNormalize=String.prototype.normalize; String.prototype.normalize=function(...args){recordNormalization();return originalNormalize.apply(this,args);};\n';
  const fx = vm.runInNewContext(normalizationProbe + start + wiring + cards + load + handlers + pages + refresh +
    startup + '\n({loadStations,refreshStationStatus,renderCards,selected:()=>selected,setIntent:value=>{wantsPlayback=value;},setLanguage:value=>{lang=value;renderCards();}})', sandbox);
  function capture(id,selector,dataset,disabled=false){
    const container=$(id),generation=container.writes;
    const node={dataset,container,generation,disabled,get isConnected(){return container.contains(node);}};
    return ()=>events.get(id+':click')({target:{closest(key){return key===selector?node:null;}}});
  }
  return {
    ...fx, requests, audio: sandbox.audio, store,
    focusJump(station){const node=jumpNode($('stationCards'),JSON.stringify([station.company_slug,station.slug]));node.focus();return node;},onCardsRewrite(fn){onCardsRewrite=fn;},body:sandbox.document.body,
    node:$,focused:()=>sandbox.document.activeElement,back(){events.get('backToStations:click')?.({target:$('backToStations')});},
    captureOpen(station,disabled=false){return capture('stationCards','[data-player-selection]',{playerSelection:JSON.stringify([station.company_slug,station.slug])},disabled);},
    open(station){this.captureOpen(station)();},
    hash(value){sandbox.window.location.hash=value;listeners.get("window:hashchange")();},
    offline(){sandbox.navigator.onLine=false;},
    captureSelect(slug,selection,disabled=false){return capture('stationCards','[data-slug]',{slug,selection},disabled);},
    select(slug,selection){this.captureSelect(slug,selection)();},
    search(value){ $('stationSearch').value=value;events.get('stationSearch:input')(); },
    only(value){ $('favoritesOnly').checked=value;events.get('favoritesOnly:change')(); },
    captureFavorite(station,disabled=false){return capture('stationCards','[data-favorite]',{favorite:JSON.stringify([station.company_slug,station.slug])},disabled);},
    favorite(station){this.captureFavorite(station)();},
    captureRemoval(station,disabled=false){return capture('favoriteManagerList','[data-remove-favorite]',{removeFavorite:JSON.stringify([station.company_slug,station.slug])},disabled);},
    removeSaved(station){this.captureRemoval(station)();},
    clearSaved(allow=true,callback=null){confirmed=allow;duringConfirm=callback;events.get('clearFavorites:click')();},
    storageChanged(key='wayline-station-favorites-v1',own=true){listeners.get('window:storage')?.({key,storageArea:own?sandbox.localStorage:{}});},
    readDenied(value){readsDenied=value;},afterFavoriteWrite(fn){afterFavoriteWrite=fn;},storageWrites:()=>storageWrites,normalizations:()=>normalizations,
    page(name){listeners.get('window:'+name)();},
    manager:()=>$('favoriteManagerList').innerHTML, managerStatus:()=>$('favoriteManagerStatus').textContent,
    filterStatus:()=>$('stationFilterStatus').textContent,count:()=>$('stationCount').textContent,

    pollStations: () => timers.get(15000)(),
    pollAnnouncements: () => timers.get(60000)(),
    announcementCount: () => announcementLoads, announcementModes:()=>[...announcementModes],
    visibility(hidden){ sandbox.document.hidden=hidden; listeners.get('visibilitychange')(); },
    status: () => $('stationCatalogStatus').textContent,
    cards: () => $('stationCards').innerHTML,cardWrites:()=>$('stationCards').writes,
    counts: () => [selections, clears, plays, closedBodies],
    ok(index, stations){ requests[index].resolve({ok:true,json:async()=>({stations})}); },
    bad(index){ requests[index].resolve({ok:false,body:{async cancel(){closedBodies++;}}}); },
  };
}

const alpha = {slug:'alpha',company_slug:'alpha-co',name:'Alpha FM',streamUrl:'https://radio.invalid/alpha'};
const beta = {slug:'beta',company_slug:'beta-co',name:'Beta FM',streamUrl:'https://radio.invalid/beta'};

test('first load shows pending rather than zero, then true empty only after a successful response', async () => {
  assert.match(html,/id="stationCatalogStatus" role="status" aria-live="polite"/);
  const f=fixture();
  f.renderCards();
  const load=f.loadStations();
  assert.match(f.status(),/Loading stations/);
  assert.doesNotMatch(f.cards(),/No stations/);
  f.ok(0,[]);
  await load;
  assert.match(f.status(),/No stations are available/);
  assert.equal(f.selected(),null);
  assert.equal(f.counts()[2],0);
});

test('failed initial request is distinct from empty and explicitly labels optional demo fallback', async () => {
  const without=fixture();
  const a=without.loadStations();
  without.bad(0);
  await a;
  assert.match(without.status(),/Could not load/);
  assert.equal(without.counts()[3],1);

  const withDemo=fixture([alpha]);
  const b=withDemo.loadStations();
  withDemo.requests[0].reject(new Error('synthetic network failure'));
  await b;
  assert.match(withDemo.status(),/saved demo stations/);
  assert.match(withDemo.cards(),/Alpha FM/);
  const retry=withDemo.refreshStationStatus();
  withDemo.ok(1,[alpha,beta]);
  await retry;
  assert.equal(withDemo.status(),'');
  assert.equal(withDemo.selected().slug,'alpha');
  assert.equal(withDemo.counts()[2],0);
});

test('refresh failure keeps the selected station and its cards; successful removal never starts another station', async () => {
  const f=fixture();
  const first=f.loadStations();
  const inFlight=f.refreshStationStatus();
  assert.equal(f.requests.length,1);
  await inFlight;
  f.ok(0,[alpha]);
  await first;
  const cards=f.cards();
  const failed=f.refreshStationStatus();
  f.bad(1);
  await failed;
  assert.equal(f.cards(),cards);
  assert.equal(f.selected().slug,'alpha');
  assert.match(f.status(),/Showing the last available list/);
  const refreshed=f.refreshStationStatus();
  f.ok(2,[beta]);
  await refreshed;
  assert.equal(f.status(),'');
  assert.equal(f.selected(),null);
  assert.match(f.cards(),/Beta FM/);
  assert.equal(f.counts()[2],0);
});

for (const playback of ['paused', 'playing']) {
  test('returning while a deferred station refresh is pending preserves ' + playback + ' state', async () => {
    const f=fixture();
    const first=f.loadStations();
    f.ok(0,[alpha,beta]);
    await first;
    const playing=playback==='playing';
    f.audio.paused=!playing;
    f.setIntent(playing);

    f.pollStations();
    assert.equal(f.requests.length,2);
    f.visibility(true);
    f.pollStations();
    f.pollAnnouncements();
    assert.equal(f.requests.length,2);
    assert.equal(f.announcementCount(),0);

    f.visibility(false);
    assert.equal(f.requests.length,2);
    assert.equal(f.announcementCount(),1);
    assert.deepEqual(f.counts(),[1,0,0,0]);
    f.ok(1,[{...alpha,name:'Alpha FM refreshed'},beta]);
    await new Promise(setImmediate);

    assert.equal(f.selected().slug,'alpha');
    assert.equal(f.selected().name,'Alpha FM refreshed');
    assert.equal(f.audio.paused,!playing);
    assert.deepEqual(f.counts(),[1,0,0,0]);
    f.pollStations();
    assert.equal(f.requests.length,3);
    f.ok(2,[alpha,beta]);
    await new Promise(setImmediate);
  });
}

const tgStation={slug:'dushanbe',name:'Ҷаҳон FM',company_slug:'road',company_name:'Роҳи Нав',description:'Радиои тоҷикӣ',streamUrl:'https://radio.invalid/tg'};
const ruStation={slug:'moscow',name:'Радио Мир',company_slug:'road',company_name:'Роҳи Нав',description:'Москва',streamUrl:'https://radio.invalid/ru'};
const enStation={slug:'alpha',name:'Alpha FM',company_slug:'alpha-co',company_name:'Alpha company',description:'Road music',streamUrl:'https://radio.invalid/alpha'};
async function ready(f, stations=[tgStation,ruStation,enStation]) {
  const load=f.loadStations();f.ok(0,stations);await load;
}

test('station search uses multilingual normalized tokens without selecting or starting playback',async()=>{
  const f=fixture();await ready(f);
  f.search('ҶАҲОН   роҳи');
  assert.match(f.cards(),/Ҷаҳон FM/);assert.doesNotMatch(f.cards(),/Радио Мир|Alpha FM/);
  assert.equal(f.count(),'1 station');assert.equal(f.selected().slug,'dushanbe');
  f.search('мосКВА');assert.match(f.cards(),/Радио Мир/);
  f.search('alphabet missing');assert.equal(f.cards(),'');assert.match(f.filterStatus(),/No stations match/);
  assert.equal(f.count(),'0 stations');assert.equal(f.status(),'');assert.equal(f.selected().slug,'dushanbe');
  f.search('');assert.equal(f.count(),'3 stations');assert.equal(f.counts()[2],0);
});

test('favorites are explicit local choices, survive reopen, and cannot play or change selected station',async()=>{
  const store=new Map(),f=fixture([],store);await ready(f);
  f.favorite(ruStation);f.only(true);
  assert.match(f.cards(),/Радио Мир/);assert.doesNotMatch(f.cards(),/Ҷаҳон FM|Alpha FM/);
  assert.match(f.cards(),/aria-pressed="true" aria-label="Favorite station: Радио Мир"/);
  assert.equal(f.selected().slug,'dushanbe');assert.equal(f.counts()[2],0);
  assert.deepEqual([...store.values()].map(JSON.parse),[[JSON.stringify(['road','moscow'])]]);
  const reopened=fixture([],store);await ready(reopened);reopened.only(true);
  assert.match(reopened.cards(),/Радио Мир/);reopened.favorite(ruStation);
  assert.equal(reopened.cards(),'');assert.match(reopened.filterStatus(),/No matching favorites/);
  assert.deepEqual(JSON.parse(store.get('wayline-station-favorites-v1')),[]);
  assert.equal(reopened.counts()[2],0);
});

test('favorites survive temporary absence without leaking across identical slugs in distinct companies',async()=>{
  const store=new Map(),f=fixture([],store);await ready(f);f.favorite(ruStation);f.only(true);
  const refresh=f.refreshStationStatus();f.ok(1,[{...ruStation,company_slug:'other',name:'Other radio'},tgStation]);await refresh;
  assert.equal(f.cards(),'');assert.match(f.filterStatus(),/No matching favorites/);
  const restored=f.refreshStationStatus();f.ok(2,[ruStation,tgStation]);await restored;
  assert.match(f.cards(),/Радио Мир/);assert.equal(f.counts()[2],0);
});

test('storage denial or conflict retains tab favorites and warns without overwriting existing data',async()=>{
  const store=new Map(),f=fixture([],store,true);await ready(f);f.favorite(ruStation);f.only(true);
  assert.match(f.cards(),/Радио Мир/);assert.match(f.filterStatus(),/this tab only/);assert.equal(store.size,0);
  const b=fixture([],store);await ready(b);store.set('wayline-station-favorites-v1',JSON.stringify([JSON.stringify(['alpha-co','alpha'])]));
  b.favorite(ruStation);assert.match(b.filterStatus(),/this tab only/);
  assert.deepEqual(JSON.parse(store.get('wayline-station-favorites-v1')),[JSON.stringify(['alpha-co','alpha'])]);
  assert.equal(b.counts()[2],0);
});

test('blank station search skips station text normalization without changing catalog or favorite selection',async()=>{
  const stations=Array.from({length:1000},(_,i)=>({slug:'station-'+String(i).padStart(4,'0'),company_slug:'synthetic-co',name:'Station '+String(i).padStart(4,'0'),streamUrl:'https://radio.invalid/station-'+i}));
  const f=fixture(),load=f.loadStations();f.ok(0,stations);await load;
  const before=f.cards(),writes=f.cardWrites(),stored=f.storageWrites(),selected=f.selected();
  let count=f.normalizations();
  f.search(' \t ');
  assert.equal(f.normalizations()-count,2);
  assert.equal(f.cards(),before);assert.equal(f.cardWrites(),writes);assert.equal(f.count(),'1000 stations');
  assert.equal(f.selected(),selected);assert.equal(f.storageWrites(),stored);assert.equal(f.counts()[2],0);

  count=f.normalizations();f.search('station 0999');
  assert.equal(f.normalizations()-count,2002);
  assert.equal(f.count(),'1 station');assert.match(f.cards(),/Station 0999/);
  assert.equal(f.selected(),selected);assert.equal(f.counts()[2],0);

  f.favorite(stations[999]);f.only(true);
  const favoriteWrites=f.storageWrites();
  count=f.normalizations();f.search('');
  assert.equal(f.normalizations()-count,2);
  assert.equal(f.count(),'1 station');assert.match(f.cards(),/Station 0999/);
  assert.equal(f.selected(),selected);assert.equal(f.storageWrites(),favoriteWrites);assert.equal(f.counts()[2],0);
});

test('duplicate card polling keeps rendered controls and search independent of selected station',async()=>{
  const f=fixture();await ready(f);f.search('alpha');const before=f.cards(),writes=f.cardWrites();
  const refresh=f.refreshStationStatus();f.ok(1,[tgStation,ruStation,enStation]);await refresh;
  assert.equal(f.cards(),before);assert.equal(f.cardWrites(),writes);assert.equal(f.selected().slug,'dushanbe');assert.equal(f.counts()[2],0);
});

test('manage favorites removes an unavailable identity without changing current selection or playback',async()=>{
  const store=new Map(),f=fixture([],store);await ready(f);f.favorite(ruStation);f.favorite(tgStation);
  const refresh=f.refreshStationStatus();f.ok(1,[tgStation,enStation]);await refresh;
  assert.match(f.manager(),/road \/ moscow/);assert.match(f.manager(),/Not in current list/);
  assert.match(f.manager(),/Ҷаҳон FM/);
  const before=f.selected().slug;f.removeSaved(ruStation);
  assert.doesNotMatch(f.manager(),/moscow/);
  assert.deepEqual(JSON.parse(store.get('wayline-station-favorites-v1')),[JSON.stringify(['road','dushanbe'])]);
  assert.equal(f.selected().slug,before);assert.equal(f.counts()[2],0);
  const restored=f.refreshStationStatus();f.ok(2,[ruStation,tgStation]);await restored;
  f.only(true);assert.doesNotMatch(f.cards(),/Радио Мир/);
});
test('clear favorites requires confirmation and does not erase a changed saved snapshot',async()=>{
  const store=new Map(),f=fixture([],store);await ready(f);f.favorite(tgStation);f.favorite(ruStation);
  const previous=store.get('wayline-station-favorites-v1');f.clearSaved(false);
  assert.equal(store.get('wayline-station-favorites-v1'),previous);
  store.set('wayline-station-favorites-v1',JSON.stringify([JSON.stringify(['alpha-co','alpha'])]));
  f.clearSaved();assert.match(f.filterStatus(),/this tab only/);
  assert.deepEqual(JSON.parse(store.get('wayline-station-favorites-v1')),[JSON.stringify(['alpha-co','alpha'])]);
  assert.equal(f.counts()[2],0);
});
test('explicit clear resets only a known malformed saved snapshot, then allows new favorites',async()=>{
  const key='wayline-station-favorites-v1',store=new Map([[key,'{invalid json']]),f=fixture([],store);await ready(f);
  assert.match(f.filterStatus(),/this tab only/);
  f.favorite(ruStation);assert.equal(store.get(key),'{invalid json');
  f.clearSaved(false);assert.equal(store.get(key),'{invalid json');
  f.clearSaved();assert.deepEqual(JSON.parse(store.get(key)),[]);
  f.favorite(tgStation);assert.deepEqual(JSON.parse(store.get(key)),[JSON.stringify(['road','dushanbe'])]);
  assert.equal(f.counts()[2],0);
});
test('clear and remove preserve durable preferences independently of search and reopen',async()=>{
  const key='wayline-station-favorites-v1',store=new Map(),f=fixture([],store);await ready(f);
  f.favorite(tgStation);f.favorite(ruStation);f.search('alpha');f.only(true);
  assert.match(f.manager(),/Ҷаҳон FM/);assert.match(f.manager(),/Радио Мир/);
  f.clearSaved();assert.deepEqual(JSON.parse(store.get(key)),[]);
  assert.match(f.manager(),/No saved favorites/);assert.equal(f.selected().slug,'dushanbe');
  const reopened=fixture([],store);await ready(reopened);reopened.only(true);assert.equal(reopened.cards(),'');
  assert.equal(reopened.counts()[2],0);
});

const linkedAlpha={...alpha,company_slug:"alpha-co"}, linkedBeta={...beta,company_slug:"beta-co"};

test("selection-only link opens exact catalog station, never first station or playback",async()=>{
    const f=fixture([],new Map(),false,"#station=beta-co/beta");
    const load=f.loadStations();assert.equal(f.selected(),null);
    f.ok(0,[linkedAlpha,linkedBeta]);await load;
    assert.equal(f.selected().slug,"beta");assert.equal(f.selected().company_slug,"beta-co");
    assert.equal(f.counts()[2],0);assert.equal(f.requests[0].options.cache,"no-store");
});
test("linked catalog failure cannot select a saved demo, then exact retry can resolve",async()=>{
    const f=fixture([linkedAlpha,linkedBeta],new Map(),false,"#station=beta-co/beta");
    const load=f.loadStations();f.bad(0);await load;
    assert.equal(f.selected(),null);assert.doesNotMatch(f.cards(),/Alpha FM|Beta FM/);
    assert.match(f.status(),/linked station/i);
    const retry=f.refreshStationStatus();f.ok(1,[linkedAlpha,linkedBeta]);await retry;
    assert.equal(f.selected().slug,"beta");assert.equal(f.counts()[2],0);
});
for(const [name,hint,items] of [
    ["missing","#station=beta-co/beta",[linkedAlpha]],
    ["wrong company","#station=beta-co/beta",[linkedAlpha,{...linkedBeta,company_slug:"other"}]],
    ["duplicate","#station=beta-co/beta",[linkedAlpha,linkedBeta,{...linkedBeta}]],
    ["cross-company duplicate","#station=beta-co/beta",[linkedBeta,{...linkedBeta,company_slug:"other"}]],
    ["malformed","#station=https://invalid.example/stream",[linkedAlpha,linkedBeta]],
    ["encoded","#station=beta-co/%62eta",[linkedAlpha,linkedBeta]],
    ["oversize","#station=beta-co/"+"x".repeat(81),[linkedAlpha,linkedBeta]],
]){
    test("linked "+name+" selects no station and leaves a deliberate choice",async()=>{
        const f=fixture([],new Map(),false,hint);const load=f.loadStations();f.ok(0,items);await load;
        assert.equal(f.selected(),null);assert.match(f.status(),/linked station|station link/i);
        if(items.some(x=>x.slug==="alpha")){f.select("alpha",JSON.stringify(["alpha-co","alpha"]));assert.equal(f.selected().slug,"alpha");}
        assert.equal(f.counts()[2],0);
    });
}
test("linked refresh cannot silently change company or reuse failed catalog",async()=>{
    const f=fixture([],new Map(),false,"#station=beta-co/beta");
    const load=f.loadStations();f.ok(0,[linkedAlpha,linkedBeta]);await load;
    const fail=f.refreshStationStatus();f.bad(1);await fail;assert.equal(f.selected(),null);
    const retry=f.refreshStationStatus();f.ok(2,[linkedAlpha,{...linkedBeta,company_slug:"other"}]);await retry;
    assert.equal(f.selected(),null);assert.equal(f.counts()[2],0);
});

test("fragment change while old catalog is in flight clears selection and ignores old result",async()=>{
    const f=fixture([],new Map(),false,"#station=alpha-co/alpha");
    const old=f.loadStations();f.hash("#station=beta-co/beta");assert.equal(f.selected(),null);
    f.ok(0,[linkedAlpha,linkedBeta]);await old;assert.equal(f.selected(),null);
    assert.equal(f.requests.length,2);f.ok(1,[linkedAlpha,linkedBeta]);await new Promise(setImmediate);
    assert.equal(f.selected().slug,"beta");assert.equal(f.counts()[2],0);
});
test("changing the fragment after linked selection clears it before the new verified read",async()=>{
    const f=fixture([],new Map(),false,"#station=alpha-co/alpha");
    let load=f.loadStations();f.ok(0,[linkedAlpha,linkedBeta]);await load;
    f.hash("#station=beta-co/beta");assert.equal(f.selected(),null);
    f.ok(1,[linkedAlpha,linkedBeta]);await new Promise(setImmediate);
    assert.equal(f.selected().slug,"beta");assert.equal(f.counts()[2],0);
});
test("linked catalog malformed rows and observed offline result fail closed",async()=>{
    for(const rows of [[linkedBeta,null],[linkedBeta,{slug:"",name:null,company_slug:"beta-co"}]]){
        const f=fixture([],new Map(),false,"#station=beta-co/beta");const load=f.loadStations();f.ok(0,rows);await load;
        assert.equal(f.selected(),null);assert.match(f.status(),/Could not verify/);
    }
    const f=fixture([],new Map(),false,"#station=beta-co/beta");const load=f.loadStations();f.offline();f.ok(0,[linkedBeta]);await load;
    assert.equal(f.selected(),null);assert.equal(f.counts()[2],0);
});

test("station slug generated from a maximum-length company slug is supported",async()=>{
    const company="a".repeat(70),slug=company+"-radio";
    const f=fixture([],new Map(),false,"#station="+company+"/"+slug);
    const load=f.loadStations();f.ok(0,[linkedAlpha,{...linkedBeta,slug,company_slug:company}]);await load;
    assert.equal(f.selected().slug,slug);assert.equal(f.counts()[2],0);
});
test('clean tab syncs exact current saved favorites on owned storage events without transport',async()=>{
 const key='wayline-station-favorites-v1',store=new Map(),f=fixture([],store);await ready(f);
 const before=f.counts(),requests=f.requests.length,writes=f.storageWrites();
 store.set(key,JSON.stringify([JSON.stringify([ruStation.company_slug,ruStation.slug])]));
 f.storageChanged(key,false);f.storageChanged("unrelated");
 assert.match(f.manager(),/No saved favorites/);
 f.storageChanged();
 assert.match(f.manager(),/Радио Мир/);
 assert.deepEqual(f.counts(),before);assert.equal(f.requests.length,requests);assert.equal(f.storageWrites(),writes);
 store.delete(key);f.storageChanged(null);
 assert.match(f.manager(),/No saved favorites/);
 assert.deepEqual(f.counts(),before);assert.equal(f.storageWrites(),writes);
});
test('clean tab reconciles missed storage events when returning visible or restored',async()=>{
 const key='wayline-station-favorites-v1',store=new Map(),f=fixture([],store);await ready(f);
 f.visibility(true);
 store.set(key,JSON.stringify([JSON.stringify([ruStation.company_slug,ruStation.slug])]));
 f.visibility(false);
 assert.match(f.manager(),/Радио Мир/);
 const count=f.counts(),writes=f.storageWrites();
 f.page('pagehide');
 store.set(key,JSON.stringify([JSON.stringify([tgStation.company_slug,tgStation.slug])]));
 f.page('pageshow');
 assert.match(f.manager(),/Ҷаҳон FM/);
 assert.doesNotMatch(f.manager(),/Радио Мир/);
 assert.deepEqual(f.counts(),count);assert.equal(f.storageWrites(),writes);
});
test('clean tab retains last known rows on invalid or denied read and recovers on valid refresh',async()=>{
 const key='wayline-station-favorites-v1',store=new Map([[key,JSON.stringify([JSON.stringify([ruStation.company_slug,ruStation.slug])])]]),f=fixture([],store);await ready(f);
 const before=f.storageWrites();store.set(key,'{bad');f.storageChanged();
 assert.match(f.manager(),/Радио Мир/);assert.match(f.managerStatus(),/this tab only/);
 f.readDenied(true);f.storageChanged();assert.match(f.manager(),/Радио Мир/);
 f.readDenied(false);store.set(key,'[]');f.visibility(true);f.visibility(false);
 assert.match(f.manager(),/No saved favorites/);assert.equal(f.storageWrites(),before);
});
test('tab-only unsaved favorites survive events and visibility reconciliation without write',async()=>{
 const key='wayline-station-favorites-v1',store=new Map(),f=fixture([],store,true);await ready(f);
 f.favorite(ruStation);
 const writes=f.storageWrites();store.set(key,JSON.stringify([JSON.stringify([tgStation.company_slug,tgStation.slug])]));
 f.storageChanged();f.visibility(true);f.visibility(false);f.page('pagehide');f.page('pageshow');
 assert.match(f.manager(),/Радио Мир/);assert.doesNotMatch(f.manager(),/Ҷаҳон FM/);
 assert.match(f.managerStatus(),/this tab only/);assert.equal(f.storageWrites(),writes);
});

test('clear confirmation cannot erase a favorite added during the prompt or observed ABA', async()=>{
 const key='wayline-station-favorites-v1',store=new Map(),f=fixture([],store);await ready(f);
 f.favorite(tgStation);
 f.clearSaved(true,()=>f.favorite(ruStation));
 assert.match(f.manager(),/Ҷаҳон FM/);assert.match(f.manager(),/Радио Мир/);
 assert.match(f.managerStatus(),/list changed/i);
 const before=store.get(key);
 f.clearSaved(true,()=>{f.favorite(tgStation);f.favorite(tgStation);});
 assert.equal(store.get(key),JSON.stringify([JSON.stringify(['road','moscow']),JSON.stringify(['road','dushanbe'])]));
 // A remote event with the same final bytes is still evidence of changed review.
 f.clearSaved(true,()=>f.storageChanged());
 assert.match(f.manager(),/Радио Мир/);assert.match(f.managerStatus(),/list changed/i);
 assert.ok(before);
});

test('reentrant clear does not open a second confirmation or remove beyond the original reviewed list',async()=>{
 const store=new Map(),f=fixture([],store);await ready(f);
 f.favorite(tgStation);
 f.clearSaved(true,()=>f.clearSaved(true));
 assert.match(f.manager(),/No saved favorites/);
 assert.equal(f.storageWrites(),2);
});

test('ambiguous first slug never gets implicit initial selection or duplicate selected card',async()=>{
 const f=fixture();await ready(f,[tgStation,{...tgStation,company_slug:'another'},enStation]);
 assert.equal(f.selected(),null);assert.doesNotMatch(f.cards(),/class="station-card selected"/);
 f.select(tgStation.slug,JSON.stringify(["road",tgStation.slug]));assert.equal(f.selected(),null);
 f.select(enStation.slug,JSON.stringify(["alpha-co",enStation.slug]));assert.equal(f.selected().slug,enStation.slug);
 assert.equal(f.counts()[2],0);
});

test('missing or conflicting company cannot be selected, and an old rendered witness cannot select a replacement',async()=>{
 for(const invalid of [{...tgStation,company_slug:undefined},{...tgStation,companySlug:'conflict'}]){
  const f=fixture();await ready(f,[invalid,enStation]);
  assert.equal(f.selected(),null);assert.match(f.cards(),/data-slug="dushanbe" data-selection="" disabled/);
  f.select(invalid.slug,JSON.stringify(["road",invalid.slug]));assert.equal(f.selected(),null);
 }
 const f=fixture();await ready(f,[tgStation,enStation]);
 const replacement={...tgStation,company_slug:'replacement'};
 const refresh=f.refreshStationStatus();f.ok(1,[replacement,enStation]);await refresh;
 assert.equal(f.selected(),null);
 f.select(tgStation.slug,JSON.stringify(["road",tgStation.slug]));assert.equal(f.selected(),null);
 f.select(replacement.slug,JSON.stringify(["replacement",replacement.slug]));assert.equal(f.selected().company_slug,"replacement");
 assert.equal(f.counts()[2],0);
});
test('legacy demo camel-case company alias is accepted only when canonical and unambiguous',async()=>{
 const row={...tgStation,company_slug:undefined,companySlug:'road'};
 const f=fixture([row]);const pending=f.loadStations();f.bad(0);await pending;
 assert.equal(f.selected().companySlug,'road');
 const refresh=f.refreshStationStatus();f.ok(1,[tgStation]);await refresh;
 assert.equal(f.selected().company_slug,'road');assert.equal(f.counts()[2],0);
});

test('detached card does not select a replacement same-identity station',async()=>{
  const f=fixture();const pending=f.loadStations();f.ok(0,[alpha,beta]);await pending;
  const oldCard=f.captureSelect(beta.slug,JSON.stringify([beta.company_slug,beta.slug]));
  const poll=f.refreshStationStatus();f.ok(1,[alpha,{...beta,name:"Beta updated"}]);await poll;
  const before=f.counts();oldCard();
  assert.deepEqual(f.counts(),before);
  assert.equal(f.selected().slug,alpha.slug);
  f.select(beta.slug,JSON.stringify([beta.company_slug,beta.slug]));
  assert.equal(f.selected().slug,beta.slug);
});
test('detached star does not change a replacement same-identity favorite',async()=>{
  const f=fixture();const pending=f.loadStations();f.ok(0,[alpha,beta]);await pending;
  const oldStar=f.captureFavorite(beta);
  const poll=f.refreshStationStatus();f.ok(1,[alpha,{...beta,name:"Beta updated"}]);await poll;
  const writes=f.storageWrites();oldStar();
  assert.equal(f.storageWrites(),writes);
  assert.equal(f.selected().slug,alpha.slug);
  f.favorite(beta);assert.equal(f.storageWrites(),writes+1);
});
test('detached remove control cannot remove newly rendered same favorite',async()=>{
  const f=fixture();const pending=f.loadStations();f.ok(0,[alpha,beta]);await pending;
  f.favorite(beta);
  const oldRemove=f.captureRemoval(beta);
  const poll=f.refreshStationStatus();f.ok(1,[alpha,{...beta,name:"Beta updated"}]);await poll;
  const before=f.storageWrites();oldRemove();
  assert.equal(f.storageWrites(),before);
  assert.match(f.manager(),/Beta updated/);
  f.removeSaved(beta);assert.equal(f.storageWrites(),before+1);
});
test('disabled catalog controls never select, favorite or remove',async()=>{
  const f=fixture();const pending=f.loadStations();f.ok(0,[alpha,beta]);await pending;
  const before=f.counts(),writes=f.storageWrites();
  f.captureSelect(beta.slug,JSON.stringify([beta.company_slug,beta.slug]),true)();
  f.captureFavorite(beta,true)();
  assert.deepEqual(f.counts(),before);assert.equal(f.storageWrites(),writes);
  f.favorite(beta);f.captureRemoval(beta,true)();
  assert.equal(f.storageWrites(),writes+1);
  assert.match(f.manager(),/Beta FM/);
});

test('same catalog station with a changed company-ID witness immediately refreshes manual scope',async()=>{
 const f=fixture();
 const initial=f.loadStations();f.ok(0,[{...alpha,company_id:'local-company'}]);await initial;
 assert.equal(f.announcementCount(),0);
 const refresh=f.refreshStationStatus();f.ok(1,[alpha]);await refresh;
 assert.equal(f.selected().slug,'alpha');
 assert.equal(f.selected().company_id,undefined);assert.equal(f.announcementCount(),1);assert.deepEqual(f.announcementModes(),[true]);
 assert.equal(f.counts()[2],0);
 const unchanged=f.refreshStationStatus();f.ok(2,[{...alpha,name:'Updated'}]);await unchanged;
 assert.equal(f.announcementCount(),1);
});


test('same linked station click still explicitly changes to ordinary selection; subsequent ordinary click is idempotent',async()=>{
 const f=fixture([],new Map(),false,"#station=alpha-co/alpha");
 const initial=f.loadStations();f.ok(0,[alpha,beta]);await initial;assert.equal(f.selected(),alpha);
 const first=f.counts()[0],witness=JSON.stringify([alpha.company_slug,alpha.slug]);
 f.select(alpha.slug,witness);assert.equal(f.counts()[0],first+1);
 f.select(alpha.slug,witness);assert.equal(f.counts()[0],first+1);
 const fail=f.refreshStationStatus();f.bad(1);await fail;
 assert.equal(f.selected(),alpha);assert.match(f.status(),/last available list/);
});

test('contradictory company alias cannot label or mutate an existing saved favorite',async()=>{
 const key='wayline-station-favorites-v1',identity=JSON.stringify([beta.company_slug,beta.slug]);
 const before=JSON.stringify([identity]),store=new Map([[key,before]]),f=fixture([],store);
 const invalid={...beta,companySlug:'foreign-company',name:'Misleading radio'};
 await ready(f,[alpha,invalid]);
 assert.match(f.cards(),/Misleading radio/);
 assert.doesNotMatch(f.cards(),/Favorite station: Misleading radio/);
 assert.match(f.manager(),/beta-co \/ beta/);
 assert.doesNotMatch(f.manager(),/Misleading radio/);
 assert.match(f.manager(),/Not in current list/);
 const writes=f.storageWrites(),counts=f.counts();
 f.favorite(invalid); // Synthetic stale/forged current dataset: runtime admission also rejects.
 assert.equal(f.storageWrites(),writes);assert.equal(store.get(key),before);
 f.only(true);assert.equal(f.cards(),'');
 assert.deepEqual(f.counts(),counts);
 f.removeSaved(beta); // Explicit manager removal remains available.
 assert.deepEqual(JSON.parse(store.get(key)),[]);
 assert.equal(f.storageWrites(),writes+1);
});

test('duplicate exact company/station favorite identities are unlisted until uniquely restored',async()=>{
 const key='wayline-station-favorites-v1',identity=JSON.stringify([beta.company_slug,beta.slug]);
 const before=JSON.stringify([identity]),store=new Map([[key,before]]),f=fixture([],store);
 const duplicate={...beta,name:'Duplicate radio'};
 await ready(f,[alpha,beta,duplicate]);
 assert.doesNotMatch(f.cards(),/Favorite station: (?:Beta FM|Duplicate radio)/);
 assert.match(f.manager(),/beta-co \/ beta/);
 assert.doesNotMatch(f.manager(),/Beta FM|Duplicate radio/);
 const writes=f.storageWrites(),counts=f.counts();
 f.favorite(beta);assert.equal(f.storageWrites(),writes);assert.equal(store.get(key),before);
 f.only(true);assert.equal(f.cards(),'');
 const poll=f.refreshStationStatus();f.ok(1,[alpha,beta]);await poll;
 assert.match(f.cards(),/Beta FM/);assert.match(f.manager(),/Beta FM/);
 assert.match(f.cards(),/aria-pressed="true" aria-label="Favorite station: Beta FM"/);
 assert.equal(f.storageWrites(),writes);
 assert.deepEqual(f.counts(),counts);
 f.favorite(beta);assert.deepEqual(JSON.parse(store.get(key)),[]);
});

test('distinct coherent companies sharing a slug keep separate favorite choices without playback',async()=>{
 const key='wayline-station-favorites-v1',store=new Map(),f=fixture([],store);
 const other={...beta,company_slug:'other-co',name:'Other beta'};
 await ready(f,[alpha,beta,other]);
 assert.match(f.cards(),/Favorite station: Beta FM/);
 assert.match(f.cards(),/Favorite station: Other beta/);
 f.favorite(beta);f.only(true);
 assert.match(f.cards(),/Beta FM/);assert.doesNotMatch(f.cards(),/Other beta/);
 assert.deepEqual(JSON.parse(store.get(key)),[JSON.stringify([beta.company_slug,beta.slug])]);
 f.only(false);f.favorite(other);f.only(true);
 assert.match(f.cards(),/Other beta/);
 assert.equal(f.selected().slug,alpha.slug);assert.equal(f.counts()[2],0);
});

test('forged attached favorite action on contradictory current row cannot remove saved key',async()=>{
 const key='wayline-station-favorites-v1',identity=JSON.stringify([beta.company_slug,beta.slug]);
 const before=JSON.stringify([identity]),store=new Map([[key,before]]),f=fixture([],store);
 const invalid={...beta,companySlug:'foreign-company'};
 await ready(f,[alpha,invalid]);
 const writes=f.storageWrites();
 f.favorite(invalid);
 assert.equal(store.get(key),before);
 assert.equal(f.storageWrites(),writes);
});


test('selected station exposes an explicit non-playback route to the visible player and back to discovery',async()=>{
 const f=fixture(),load=f.loadStations();f.ok(0,[alpha,beta]);await load;
 const before=f.counts(),writes=f.storageWrites(),hash=f.audio.src;
 f.node('playButton').disabled=false;f.node('stationSearch').focus();
 f.open(alpha);assert.equal(f.focused(),f.node('playButton'));
 assert.match(f.cards(),/data-player-selection=/);assert.equal((f.cards().match(/data-player-selection=/g)||[]).length,1);
 f.back();assert.equal(f.focused(),f.node('stationSearch'));
 f.node('playButton').disabled=true;f.open(alpha);assert.equal(f.focused(),f.node('trackName'));
 assert.deepEqual(f.counts(),before);assert.equal(f.storageWrites(),writes);assert.equal(f.audio.src,hash);
 const old=f.captureOpen(alpha);f.select(beta.slug,JSON.stringify([beta.company_slug,beta.slug]));f.node('stationSearch').focus();
 old();assert.equal(f.focused(),f.node('stationSearch'));assert.equal(f.selected().slug,beta.slug);
 f.open(alpha);assert.equal(f.focused(),f.node('stationSearch'));
 f.open(beta);assert.equal(f.focused(),f.node('trackName'));
});
test('player navigation rejects hidden, retired, disabled, disconnected or invisible destinations without change',async()=>{
 for(const caseName of ['hidden','retired','disabled','stale','hidden-target','disconnected-target']){
  const f=fixture(),load=f.loadStations();f.ok(0,[alpha,beta]);await load;f.node('stationSearch').focus();const old=f.captureOpen(alpha,caseName==='disabled');
  if(caseName==='hidden')f.visibility(true);
  if(caseName==='retired')f.page('pagehide');
  if(caseName==='stale')f.search('Beta');
  if(caseName==='hidden-target')f.node('playButton').hidden=true;
  if(caseName==='disconnected-target')f.node('playButton').isConnected=false;
  const before=f.counts();old();assert.equal(f.focused(),f.node('stationSearch'),caseName);assert.deepEqual(f.counts(),before);assert.equal(f.storageWrites(),0);
 }
 const f=fixture(),load=f.loadStations();f.ok(0,[alpha,beta]);await load;f.node('trackName').focus();f.node('stationFilters').hidden=true;f.back();assert.equal(f.focused(),f.node('trackName'));
});

for(const mode of ['visible','hidden','retired','foreign','removed','hidden-removed'])test('pending real catalog poll selected jump focus: '+mode,async()=>{
  const f=fixture(),load=f.loadStations();f.ok(0,[alpha,beta]);await load;
  const old=f.focusJump(alpha),poll=f.refreshStationStatus();
  if(mode.startsWith('hidden'))f.visibility(true);
  if(mode==='retired')f.page('pagehide');
  if(mode==='foreign')f.onCardsRewrite(()=>f.node('trackName').focus());
  f.ok(1,mode.endsWith('removed')?[beta]:[{...alpha,name:'Renamed Alpha'},beta]);await poll;
  assert.equal(old.isConnected,false,mode);
  const target=f.focused();
  if(mode==='visible'){assert.equal(target.dataset.playerSelection,JSON.stringify([alpha.company_slug,alpha.slug]));assert.equal(target.isConnected,true);}
  else if(mode==='foreign')assert.equal(target,f.node('trackName'));
  else if(mode==='removed')assert.equal(target,f.node('stationSearch'));
  else assert.equal(target,f.body,mode);
  assert.equal(f.counts()[2],0);
});
test('selected jump remains focused across a foreground language render',async()=>{
 const f=fixture(),load=f.loadStations();f.ok(0,[alpha,beta]);await load;
 const old=f.focusJump(alpha);f.setLanguage('ru');assert.equal(old.isConnected,false);
 assert.equal(f.focused().dataset.playerSelection,JSON.stringify([alpha.company_slug,alpha.slug]));
});

const malformedRenderRows=[
 ['null',null],['scalar','station'],['array',[]],
 ['numeric slug',{...beta,slug:17}],['numeric name',{...beta,name:17}],
 ['numeric stream',{...beta,streamUrl:17}],['object company label',{...beta,companyName:{label:'bad'}}],
 ['object description',{...beta,description:{toString:'bad'}}]
];
for(const [label,bad] of malformedRenderRows){
 test('ordinary initial catalog rejects the entire malformed observation: '+label,async()=>{
  const f=fixture(),first=f.loadStations();f.ok(0,[alpha,bad]);await first;
  assert.match(f.status(),/Could not load stations/);
  assert.equal(f.cards(),'');
  assert.equal(f.selected(),null);
  assert.equal(f.counts()[2],0);
  assert.equal(f.requests.length,1);
 });
 test('ordinary refresh retains exact prior list and selection on malformed observation: '+label,async()=>{
  const f=fixture(),first=f.loadStations();f.ok(0,[alpha,beta]);await first;
  f.favorite(beta);const before=f.cards(),selected=f.selected(),writes=f.storageWrites(),counts=f.counts();
  const poll=f.refreshStationStatus();f.ok(1,[{...alpha,name:'Unverified replacement'},bad]);await poll;
  assert.match(f.status(),/Showing the last available list/);
  assert.equal(f.cards(),before);assert.equal(f.selected(),selected);
  assert.equal(f.storageWrites(),writes);assert.deepEqual(f.counts(),counts);
  const next=f.refreshStationStatus();f.ok(2,[alpha,beta]);await next;
  assert.equal(f.status(),'');assert.equal(f.cards(),before);assert.equal(f.selected().slug,alpha.slug);assert.equal(f.requests.length,3);
 });
}
test('malformed initial observation may use a render-safe existing demo but never poison it',async()=>{
 const valid={...alpha,company_slug:undefined,companySlug:alpha.company_slug,companyName:null,company_name:null,description:null,streamUrl:null,stream_url:''};
 const f=fixture([valid]),first=f.loadStations();f.ok(0,[alpha,null]);await first;
 assert.match(f.status(),/saved demo stations/);assert.equal(f.selected().slug,alpha.slug);assert.equal(f.counts()[2],0);
 const g=fixture([alpha,{...beta,companyName:17}]),bad=g.loadStations();g.bad(0);await bad;
 assert.match(g.status(),/Could not load stations/);assert.equal(g.cards(),'');assert.equal(g.selected(),null);
});
test('ordinary render-safe nullish optional labels and explicit empty catalog retain existing meanings',async()=>{
 const bare={...alpha,companyName:null,company_name:null,description:null,streamUrl:null,stream_url:''};
 const f=fixture(),load=f.loadStations();f.ok(0,[bare]);await load;
 assert.equal(f.selected().slug,alpha.slug);assert.equal(f.status(),'');assert.match(f.cards(),/Alpha FM/);
 const poll=f.refreshStationStatus();f.ok(1,[]);await poll;
 assert.match(f.status(),/No stations are available/);assert.equal(f.selected(),null);assert.equal(f.cards(),'');
});

test('capacity warning keeps a concurrent or denied tab-only favorites warning visible in both status areas',async()=>{
  const key='wayline-station-favorites-v1', stations=Array.from({length:102},(_,i)=>({slug:'station-'+i,company_slug:'fixture-co',name:'Synthetic station '+i,streamUrl:'https://radio.invalid/'+i}));
  const keys=stations.map(s=>JSON.stringify([s.company_slug,s.slug]));
  const labels={en:['Favorites could not be saved. Changes apply to this tab only.','You can save up to 100 favorites.'],ru:['Не удалось сохранить избранное. Изменения действуют только в этой вкладке.','Можно сохранить до 100 избранных станций.'],tg:['Дӯстдоштаҳо захира нашуданд. Тағйирот танҳо дар ҳамин ҷадвал амал мекунад.','То 100 радиои дӯстдоштаро захира кардан мумкин аст.']};
  for(const [lang,[session,limit]] of Object.entries(labels))for(const mode of ['stale','denied','clean']){
    const store=new Map([[key,JSON.stringify(keys.slice(0,99))]]),f=fixture([],store,mode==='denied');
    const load=f.loadStations();f.ok(0,stations);await load;f.setLanguage(lang);
    if(mode==='stale')store.set(key,JSON.stringify(keys.slice(1,100)));
    const before=f.storageWrites();f.favorite(stations[99]);
    const durable=store.get(key),writes=f.storageWrites();
    if(mode!=='clean')for(const value of [f.managerStatus(),f.filterStatus()])assert.equal(value.split(session).length,2,lang+' '+mode+' session once');
    f.favorite(stations[100]);assert.equal(store.get(key),durable);assert.equal(f.storageWrites(),writes);assert.doesNotMatch(f.manager(),/Synthetic station 100/);
    for(const value of [f.managerStatus(),f.filterStatus()]){
      assert.equal(value.split(limit).length,2,lang+' '+mode+' limit once');
      assert.equal(value.split(session).length,mode==='clean'?1:2,lang+' '+mode+' session persists');
    }
    assert.equal(f.counts()[2],0);assert.equal(writes-before,mode==='stale'?0:1);
  }
});

test('post-write favorite uncertainty preserves local list and prevents blind replay',async()=>{
 const key='wayline-station-favorites-v1';
 const unknown={en:'Could not confirm the saved favorites after this change. This tab keeps your current list; another tab or a later visit may show a different list.',ru:'Не удалось подтвердить сохранённое избранное после этого изменения. В этой вкладке остаётся текущий список; в другой вкладке или при следующем посещении список может отличаться.',tg:'Пас аз ин тағйирот дӯстдоштаҳои захирашуда тасдиқ нашуданд. Рӯйхати ҷорӣ дар ҳамин ҷадвал мемонад; дар ҷадвали дигар ё ҳангоми боздиди нав рӯйхат метавонад фарқ кунад.'};
 for(const mode of ['replacement','denied-read']){
  const store=new Map(),f=fixture([],store),first=f.loadStations();f.ok(0,[alpha,beta]);await first;
  const before=f.counts(),selected=f.selected();
  const other=JSON.stringify([JSON.stringify([alpha.company_slug,alpha.slug])]);
  f.afterFavoriteWrite(()=>{if(mode==='replacement')store.set(key,other);else f.readDenied(true);});
  f.favorite(beta);
  const durable=store.get(key),writes=f.storageWrites();
  assert.equal(durable,mode==='replacement'?other:JSON.stringify([JSON.stringify([beta.company_slug,beta.slug])]));
  assert.equal(writes,1);assert.match(f.manager(),/Beta FM/);assert.ok(f.managerStatus().includes(unknown.en));assert.ok(f.filterStatus().includes(unknown.en));
  f.readDenied(false);f.storageChanged();f.favorite(alpha);
  assert.equal(store.get(key),durable);assert.equal(f.storageWrites(),writes);assert.match(f.manager(),/Beta FM/);assert.equal(f.selected(),selected);assert.deepEqual(f.counts(),before);
  for(const lang of ['ru','tg','en']){f.setLanguage(lang);assert.ok(f.managerStatus().includes(unknown[lang]));assert.ok(f.filterStatus().includes(unknown[lang]));}
 }
});

test('unconfirmed save warning remains visible alongside the capacity warning',async()=>{
 const key='wayline-station-favorites-v1';
 const stations=Array.from({length:101},(_,i)=>({slug:'synthetic-'+i,company_slug:'fixture',name:'Synthetic station '+i,streamUrl:'https://radio.invalid/'+i}));
 const keys=stations.map(s=>JSON.stringify([s.company_slug,s.slug]));
 const store=new Map([[key,JSON.stringify(keys.slice(0,99))]]),f=fixture([],store),load=f.loadStations();f.ok(0,stations);await load;
 const other=JSON.stringify(keys.slice(1,99));f.afterFavoriteWrite(()=>store.set(key,other));
 f.favorite(stations[99]);f.favorite(stations[100]);
 const unknown='Could not confirm the saved favorites after this change. This tab keeps your current list; another tab or a later visit may show a different list.',limit='You can save up to 100 favorites.';
 for(const text of [f.managerStatus(),f.filterStatus()]){assert.equal(text.split(unknown).length,2);assert.equal(text.split(limit).length,2);assert.ok(!text.includes('Favorites could not be saved.'));}
 assert.equal(store.get(key),other);assert.equal(f.storageWrites(),1);assert.equal(f.counts()[2],0);
 
});

test('uncertain explicit repair of malformed favorites cannot repeat a destructive clear',async()=>{
 const key='wayline-station-favorites-v1',unknown="Could not confirm the saved favorites after this change. This tab keeps your current list; another tab or a later visit may show a different list.";
 for(const mode of ['replacement','denied-read']){
  const store=new Map([[key,'{bad']]),f=fixture([],store),load=f.loadStations();f.ok(0,[alpha,beta]);await load;
  const other=JSON.stringify([JSON.stringify([alpha.company_slug,alpha.slug])]);
  f.afterFavoriteWrite(()=>{if(mode==='replacement')store.set(key,other);else f.readDenied(true);});
  f.clearSaved();
  const durable=store.get(key),writes=f.storageWrites();
  assert.equal(durable,mode==='replacement'?other:'[]');assert.equal(writes,1);
  assert.ok(f.managerStatus().includes(unknown));assert.ok(f.filterStatus().includes(unknown));assert.match(f.manager(),/No saved favorites/);assert.equal(f.node('clearFavorites').disabled,true);
  f.readDenied(false);f.storageChanged();f.clearSaved();assert.equal(store.get(key),durable);assert.equal(f.storageWrites(),writes);assert.ok(f.managerStatus().includes(unknown));assert.equal(f.counts()[2],0);
 }
});

test('station symbols preserve a complete Unicode initial without rewriting catalog identity',async()=>{
 const cases=[
  [{company_name:'🎵 Radio'},'🎵'],
  [{companyName:'𐐷 Road',company_name:'Ignored'},'𐐏'],
  [{name:'🎙 Listener'},'🎙'],
  [{company_name:'Ҷаҳон'},'Ҷ'],
  [{company_name:'راديو'},'ر'],
  [{company_name:'ß Radio'},'SS'],
  [{company_name:'<Radio>'},'&lt;'],
  [{company_name:'\ud800 malformed'},'W'],
  [{company_name:'\udc00 malformed'},'W'],
  [{companyName:'',company_name:'',name:''},'W']
 ];
 const stations=cases.map(([fields],i)=>({slug:'synthetic-'+i,company_slug:'synthetic-co',name:'Station '+i,streamUrl:'https://radio.invalid/synthetic-'+i,...fields}));
 const f=fixture(),load=f.loadStations();f.ok(0,stations);await load;
 const expected=cases.map(([,symbol])=>symbol),symbols=()=>[...f.cards().matchAll(/<span class="station-symbol(?: blue| )"(?: aria-hidden="true")?>([^<]*)<\/span>/g)].map(m=>m[1]);
 const selected=f.selected(),stored=f.storageWrites();
 for(const locale of ['en','ru','tg','en']){
  f.setLanguage(locale);assert.deepEqual(symbols(),expected);
  assert.equal(f.selected(),selected);assert.equal(f.storageWrites(),stored);assert.equal(f.counts()[2],0);
  for(const row of stations)assert.ok(f.cards().includes('data-slug="'+row.slug+'"'));
 }
 assert.ok(f.cards().includes('&lt;Radio&gt;'));
 assert.equal(stations[0].company_name,'🎵 Radio');
 assert.equal(stations[1].companyName,'𐐷 Road');
});

test('station card decorative glyphs are excluded from accessible names while selection stays separate from playback',async()=>{
 const rows=[
  {...alpha,company_name:'A Company',description:'Road fixture'},
  {...beta,name:'Alpha FM',company_name:'🎵 Company',description:'Second fixture'}
 ];
 const f=fixture(),load=f.loadStations();f.ok(0,rows);await load;
 const assertCards=()=>{
  const cards=[...f.cards().matchAll(/<button type="button" class="station-card [^"]*"[^>]*>([\s\S]*?)<\/button>/g)].map(m=>m[0]);
  assert.equal(cards.length,2);
  for(const [i,card] of cards.entries()){
   assert.match(card,/<span class="station-symbol[^"]*" aria-hidden="true">[^<]+<\/span>/);
   assert.match(card,/<span class="station-arrow" aria-hidden="true">↗<\/span>/);
   assert.ok(card.includes('<strong>'+rows[i].name+'</strong><small>'+rows[i].company_name+'</small><small class="url">'+rows[i].description+'</small>'));
   assert.ok(card.includes('aria-pressed="'+String(f.selected().slug===rows[i].slug)+'"'));
   assert.ok(!card.includes('aria-label='));
  }
  assert.equal(f.counts()[2],0);
 };
 assertCards();const saved=f.storageWrites();
 f.select(beta.slug,JSON.stringify([beta.company_slug,beta.slug]));assertCards();
 f.setLanguage('ru');assertCards();f.setLanguage('tg');assertCards();
 assert.equal(f.storageWrites(),saved);
});

test('unchanged nonblank catalog projection reuses filter result only until a DOM rewrite or query change',async()=>{
 const stations=Array.from({length:1000},(_,i)=>({slug:'station-'+String(i).padStart(4,'0'),company_slug:'synthetic-co',name:'Station '+String(i).padStart(4,'0'),streamUrl:'https://radio.invalid/station-'+i}));
 const f=fixture(),load=f.loadStations();f.ok(0,stations);await load;
 f.search('station');const markup=f.cards(),writes=f.cardWrites(),stored=f.storageWrites(),selected=f.selected();
 let count=f.normalizations();f.renderCards();assert.equal(f.normalizations()-count,1001);
 assert.equal(f.count(),'1000 stations');assert.equal(f.cards(),markup);assert.equal(f.cardWrites(),writes);
 assert.equal(f.selected(),selected);assert.equal(f.storageWrites(),stored);assert.equal(f.counts()[2],0);
 count=f.normalizations();f.search(' STATION ');assert.equal(f.normalizations()-count,1001);
 assert.equal(f.cards(),markup);assert.equal(f.cardWrites(),writes);
 // A rewrite can synchronously change the input during focus restoration.
 f.focusJump(stations[0]);f.onCardsRewrite(()=>{f.node('stationSearch').value='station 0999';});
 f.setLanguage('ru');assert.match(f.count(),/^1 /);assert.equal(f.node('stationSearch').value,'station 0999');
 assert.equal(f.selected(),selected);assert.equal(f.storageWrites(),stored);assert.equal(f.counts()[2],0);
 f.setLanguage('en');f.search('station');assert.equal(f.count(),'1000 stations');
 // Even without a cards rewrite, a status write invalidates the reusable projection.
 const status=f.node('stationCatalogStatus');let message='synthetic stale status';
 Object.defineProperty(status,'textContent',{configurable:true,get(){return message},set(value){message=value;f.node('stationSearch').value='station 0999';}});
 f.renderCards();assert.equal(f.count(),'1 station');assert.equal(f.node('stationSearch').value,'station 0999');
 assert.equal(f.storageWrites(),stored);assert.equal(f.counts()[2],0);
});
