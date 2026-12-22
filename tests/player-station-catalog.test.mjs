import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../apps/web/js/player.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../apps/web/index.html', import.meta.url), 'utf8');
const slice = (begin, end) => {
  const a=source.indexOf(begin), b=source.indexOf(end, a);
  assert.ok(a >= 0 && b > a);
  return source.slice(a,b);
};

function fixture(local = []) {
  const start = slice('  const i18n=', '  const savedLanguage=');
  const cards = slice('  function stationCountLabel(', '  async function cancelResponseBody(');
  const load = slice('  async function loadStations(', "  $('stationCards').addEventListener");
  const begin = source.includes('  function markCatalogUnavailable(')
    ? '  function markCatalogUnavailable(' : '  async function refreshStationStatus(';
  const refresh = slice(begin, '  function autoAnnouncementsEnabled(');
  const requests = [], nodes = new Map(), timers = new Map(), listeners = new Map();
  const startup = slice('  applyLang();loadStations();window.setInterval(', '\n})();')
    .replace('applyLang();loadStations();', '');
  const $ = id => {
    if(!nodes.has(id)) nodes.set(id,{textContent:'',innerHTML:''});
    return nodes.get(id);
  };
  let selections = 0, clears = 0, plays = 0, closedBodies = 0, announcementLoads = 0;
  const sandbox = {
    $, AbortSignal, localStations: () => local,
    document: {hidden:false, addEventListener(event,fn){ listeners.set(event,fn); }},
    window: {setInterval(fn,ms){ timers.set(ms,fn); }},
    loadAnnouncements(){ announcementLoads++; },
    async cancelResponseBody(response) { await response.body.cancel(); },
    audio: { src:'fixture', paused:true, load(){}, play(){ plays++; this.paused=false; }, pause(){ this.paused=true; } },
    fetch() { return new Promise((resolve,reject) => requests.push({resolve,reject})); },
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
  const fx = vm.runInNewContext(start + wiring + cards + load + refresh +
    startup + '\n({loadStations,refreshStationStatus,renderCards,selected:()=>selected,setIntent:value=>{wantsPlayback=value;}})', sandbox);
  return {
    ...fx, requests, audio: sandbox.audio,
    pollStations: () => timers.get(15000)(),
    pollAnnouncements: () => timers.get(60000)(),
    announcementCount: () => announcementLoads,
    visibility(hidden){ sandbox.document.hidden=hidden; listeners.get('visibilitychange')(); },
    status: () => $('stationCatalogStatus').textContent,
    cards: () => $('stationCards').innerHTML,
    counts: () => [selections, clears, plays, closedBodies],
    ok(index, stations){ requests[index].resolve({ok:true,json:async()=>({stations})}); },
    bad(index){ requests[index].resolve({ok:false,body:{async cancel(){closedBodies++;}}}); },
  };
}

const alpha = {slug:'alpha',name:'Alpha FM',streamUrl:'https://radio.invalid/alpha'};
const beta = {slug:'beta',name:'Beta FM',streamUrl:'https://radio.invalid/beta'};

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
