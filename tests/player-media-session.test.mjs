import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(process.env.WAYLINE_PLAYER_UNDER_TEST||new URL('../apps/web/js/player.js', import.meta.url), 'utf8');

test('listener publishes the selected station through the Media Session API', () => {
  const sync = source.slice(source.indexOf('function syncMediaSession()'), source.indexOf('function updatePlayerState()'));
  assert.match(sync, /new MediaMetadata\(/);
  assert.match(sync, /session\.metadata=/);
  assert.match(sync, /session\.playbackState=/);
});

test('lock-screen play and pause actions use the same listener controls', () => {
  assert.match(source, /setActionHandler\('play',route\?\(\)=>\{if\(current\(\)\)void playRadio\(\);\}:null\)/);
  assert.match(source, /setActionHandler\('pause',route\?\(\)=>\{if\(current\(\)\)pauseRadio\(\);\}:null\)/);
  assert.match(source, /async function playRadio\(\)/);
  assert.match(source, /function pauseRadio\(\)/);
});

test('station and audio lifecycle changes keep Media Session state synchronized', () => {
  assert.match(source, /function clearStation\(\)\{replaceMediaActions\(false\);playbackAttempt\+=1;clearReconnect\(\);wantsPlayback=false;reconnectAttempts=0;resetAnnouncementState\(\);selected=null;syncMediaSession\(\)/);
  assert.match(source, /syncMediaSession\(\);\s*\}/);
  assert.match(source, /addEventListener\('playing',\(\)=>\{\s*if\(!confirmRadio\(playbackAttempt\)\)return;\s*clearReconnect\(\);reconnectAttempts=0;playbackFailureKey=null;updatePlayerState\(\);/);
  assert.match(source, /addEventListener\('pause',\(\)=>\{if\(\$\('radioAudio'\)\.paused\)suspendRadioConfirmation\(\);\}\)/);
  assert.match(source, /function suspendRadioConfirmation\(\)\{\s*confirmedRadioAttempt=null;pauseAnnouncementPlayback\(\);updatePlayerState\(\);/);
  const errorHandler = source.slice(source.indexOf("addEventListener('error'"), source.indexOf("addEventListener('playing'"));
  assert.match(errorHandler, /pauseAnnouncementPlayback\(\);/);
  assert.match(errorHandler, /handlePlaybackFailure\(null,playbackAttempt\);/);
  assert.match(errorHandler, /updatePlayerState\(\);/);
  const failureHandler = source.slice(source.indexOf('function handlePlaybackFailure('), source.indexOf('async function retryRadio('));
  assert.match(failureHandler, /updatePlayerState\(\);/);
});


test('player cancels rejected public API response bodies before offline fallback', () => {
  assert.match(source, /async function cancelResponseBody\(response\)/);
  assert.equal((source.match(/await cancelResponseBody\(/g) || []).length, 3);
});

function metadataFixture(){
  const slice=(a,b)=>{const from=source.indexOf(a),to=source.indexOf(b,from);assert.ok(from>=0&&to>from);return source.slice(from,to);};
  const radio={paused:false,error:null,ended:false,readyState:4};
  const announcement={paused:false,error:null,ended:false,readyState:4,src:'https://fixture.invalid/announcement'};
  const navigator={onLine:true,mediaSession:{}};
  const nodes={radioAudio:radio,announcementAudio:announcement,announcementAutoPlay:{checked:true}};
  const context={navigator,$:id=>nodes[id],MediaMetadata:class {constructor(data){Object.assign(this,data);}}};
  const fixture=vm.runInNewContext([
    slice('  const i18n=', '  const savedLanguage='),
    'let lang="en",selected={name:"Station fixture",company_name:"Company fixture"},wantsPlayback=true,playbackAttempt=4,fulfilledRadioAttempt=4,confirmedRadioAttempt=4,playbackFailureKey=null,reconnectTimer=null,currentAnnouncement={title_en:"English bulletin",activeAttempt:7,confirmedAttempt:7,boundSource:"https://fixture.invalid/announcement"},announcementPlaybackAttempt=7;',
    slice('  const tx=', '  function localStations('),
    slice('  function radioCanConfirm(', '  function suspendRadioConfirmation('),
    slice('  function activeAnnouncement(', '  function updatePlayerState('),
    slice('  function autoAnnouncementsEnabled(', '  function announcementScope('),
    '({language(value){lang=value;syncMediaSession();},retire(){currentAnnouncement=null;syncMediaSession();},clear(){selected=null;syncMediaSession();},stale(){announcementPlaybackAttempt++;syncMediaSession();}})'
  ].join('\n'),context);
  return {...fixture,metadata:()=>navigator.mediaSession.metadata,state:()=>navigator.mediaSession.playbackState};
}
for(const [locale,suffix] of [['en','Announcement'],['ru','Объявление'],['tg','Эълон']]){
  test(`actual announcement Media Session album follows interface locale ${locale} even with fallback title`,()=>{
    const f=metadataFixture();
    f.language(locale);
    assert.equal(f.metadata().album,'WAYLINE RADIO · '+suffix);
    assert.equal(f.metadata().title,'English bulletin');
    assert.equal(f.metadata().artist,'Company fixture');
    assert.equal(f.state(),'playing');
    f.language('en');
    assert.equal(f.metadata().album,'WAYLINE RADIO · Announcement');
    f.language(locale);f.retire();
    assert.equal(f.metadata().album,'WAYLINE RADIO');
    assert.equal(f.metadata().title,'Station fixture');
    assert.equal(f.metadata().artist,'Company fixture');
    assert.equal(f.state(),'playing');
    f.clear();assert.equal(f.metadata(),null);assert.equal(f.state(),'none');
  });
}
test('stale announcement identity remains ordinary station metadata in every locale',()=>{
  const f=metadataFixture();f.language('ru');f.stale();
  for(const lang of ['en','ru','tg']){
    f.language(lang);assert.equal(f.metadata().album,'WAYLINE RADIO');assert.equal(f.metadata().title,'Station fixture');
  }
});

test('Media Session state remains independently writable when metadata is rejected',()=>{
  const sync=source.slice(source.indexOf('function syncMediaSession()'),source.indexOf('function updatePlayerState()'));
  for(const fail of ['constructor','setter','state']){
    let rejected=false,metadata=null,state=null;
    const session={
      get metadata(){return metadata;},
      set metadata(value){if(rejected&&fail==='setter')throw new Error('synthetic metadata setter rejection');metadata=value;},
      get playbackState(){return state;},
      set playbackState(value){if(rejected&&fail==='state')throw new Error('synthetic state setter rejection');state=value;}
    };
    const f=vm.runInNewContext('let selected={name:"Station fixture"},wantsPlayback=true,lang="en";'+sync+
      ';({sync:()=>syncMediaSession(),pause(){wantsPlayback=false;syncMediaSession();},clear(){selected=null;syncMediaSession();}})',{
      navigator:{mediaSession:session},$:()=>({}),activeAnnouncement:()=>null,tx:key=>key,
      MediaMetadata:class{constructor(data){if(rejected&&fail==='constructor')throw new Error('synthetic constructor rejection');Object.assign(this,data);}}
    });
    f.sync();assert.equal(session.playbackState,'playing');
    const original=session.metadata;
    rejected=true;f.pause();
    assert.equal(session.playbackState,fail==='state'?'playing':'paused');
    if(fail!=='state')assert.equal(session.metadata,original);
    f.clear();
    assert.equal(session.playbackState,fail==='state'?'playing':'none');
    assert.equal(session.metadata,fail==='setter'?original:null);
  }
});
