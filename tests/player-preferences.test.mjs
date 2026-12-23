import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../apps/web/js/player.js', import.meta.url), 'utf8');
function slice(start, stop) {
  const from=source.indexOf(start), to=source.indexOf(stop,from);
  assert.ok(from>=0&&to>from);
  return source.slice(from,to);
}

function start(store, { denied = false } = {}) {
  const listeners = new Map();
  const counters = { radio:0, announcement:0 };
  const radioAudio = { src:'fixture', paused:true, error:null, volume:0.75,
    async play(){ counters.radio++; this.paused=false; }, pause(){ this.paused=true; } };
  const announcementAudio = { paused:true,
    async play(){ counters.announcement++; this.paused=false; }, pause(){ this.paused=true; }, load(){} };
  const checkbox = { addEventListener(name,fn){ listeners.set(name,fn); } };
  const nodes = { radioAudio, announcementAudio, announcementAutoPlay:checkbox, playerMessage:{} };
  const ctx = {
    $: id=>nodes[id], navigator:{onLine:true}, tx:key=>key,
    localStorage:{
      getItem:key=>store.get(key)??null,
      setItem(key,value){ if(denied)throw new Error('synthetic storage unavailable'); store.set(key,value); },
    },
    updatePlayerState(){}, syncMediaSession(){}, clearReconnect(){}, loadAnnouncements(){},
    handlePlaybackFailure(error){ throw error; },
  };
  const setup = [
    slice('  const storageGet=', '  const i18n='),
    'let wantsPlayback=false,playbackAttempt=0,playbackFailureKey=null,reconnectAttempts=0,announcementSessionStartedAt=null;',
    'let selected={slug:"fixture"},lang="en",currentAnnouncement=null,announcementQueue=[{id:"fixture-message",retryAt:0}],announcementPlaybackAttempt=0,announcementRetryTimer=null,radioVolumeBeforeAnnouncement=0.75;',
    slice('  async function playRadio()', "  if('mediaSession' in navigator)"),
    slice('  function autoAnnouncementsEnabled()', '  function resetAnnouncementState()'),
    slice('  async function playNextAnnouncement()', '  function completeAnnouncement()'),
    slice("  const announcementAutoPlay=$('announcementAutoPlay');", "  if('serviceWorker'in navigator)"),
    '({playRadio,playNextAnnouncement,pauseRadio})',
  ].join('\n');
  const controls = vm.runInNewContext(setup,ctx);
  return { ...controls, checkbox, counters, radioAudio, announcementAudio,
    change(checked){ checkbox.checked=checked; listeners.get('change')(); },
  };
}

test('an announcement opt-out survives a fresh player without autoplaying the radio', async () => {
  const store = new Map(), first = start(store);
  assert.equal(first.checkbox.checked,true);
  first.change(false);
  assert.equal(store.get('wayline-announcement-autoplay'),'false');

  const reopened = start(store);
  assert.equal(reopened.checkbox.checked,false);
  await reopened.playNextAnnouncement();
  assert.deepEqual(reopened.counters,{radio:0,announcement:0});
  await reopened.playRadio();
  assert.deepEqual(reopened.counters,{radio:1,announcement:0});
  assert.equal(reopened.radioAudio.paused,false);
  assert.equal(reopened.radioAudio.volume,0.75);
  reopened.change(true);
  await new Promise(setImmediate);
  assert.deepEqual(reopened.counters,{radio:1,announcement:1});
  assert.equal(store.get('wayline-announcement-autoplay'),'true');
});

test('denied storage writes do not prevent an in-session opt-out or manual listening', async () => {
  const store = new Map(), f = start(store,{denied:true});
  f.change(false);
  assert.equal(store.has('wayline-announcement-autoplay'),false);
  assert.equal(f.checkbox.checked,false);
  await f.playRadio();
  assert.deepEqual(f.counters,{radio:1,announcement:0});
  f.pauseRadio();
  assert.equal(f.radioAudio.paused,true);
  assert.equal(f.announcementAudio.paused,true);
});
