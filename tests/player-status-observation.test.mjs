import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs';
const source=fs.readFileSync(new URL('../apps/web/js/player.js',import.meta.url),'utf8');
const html=fs.readFileSync(new URL('../apps/web/index.html',import.meta.url),'utf8');
const slice=(a,b)=>{const i=source.indexOf(a),j=source.indexOf(b,i);assert.ok(i>=0&&j>i);return source.slice(i,j);};
test('dynamic polite player status never repeats writes or transient static translations',()=>{
 const nodes=new Map(),writes=[];
 const $=id=>{if(!nodes.has(id))nodes.set(id,{textContent:'',setAttribute(){},classList:{toggle(){}},querySelector(){return $('chip')}});
  return nodes.get(id);};
 const status=$('playerMessage');let value='loading';status.dataset={i18n:'noStream'};
 Object.defineProperty(status,'textContent',{get(){return value},set(v){value=v;writes.push(v)}});
 const heading={dataset:{i18n:'headline'},textContent:''};
 const ctx={$,document:{documentElement:{},querySelectorAll:()=>[status,heading]},navigator:{onLine:true},
  radioIsConfirmed:()=>false,syncMediaSession(){},activeAnnouncement:()=>null,autoAnnouncementsEnabled:()=>true,renderCards(){},playableRadioUrl:()=>true};
 vm.createContext(ctx);
 const code='let selected={name:"Fixture",streamUrl:"https://fixture.invalid"},lang="en",playbackFailureKey=null,wantsPlayback=false,reconnectTimer=null,announcementMixBlocked=false;const tx=k=>lang+":"+k;'+slice('  function updatePlayerState()','  function setStation(s)')+slice('  function applyLang()','  function clearStation()')+slice('  function scheduleReconnect()','  async function playRadio()')+';({updatePlayerState,applyLang,scheduleReconnect,setLanguage(v){lang=v;applyLang()},selectNone(){selected=null},wantPlayback(){wantsPlayback=true}})';
 const f=vm.runInContext(code,ctx);
 f.updatePlayerState();f.updatePlayerState();assert.deepEqual(writes,['en:streamConfigured']);
 f.setLanguage('ru');assert.equal(heading.textContent,'ru:headline');assert.deepEqual(writes,['en:streamConfigured','ru:streamConfigured']);
 f.setLanguage('ru');assert.equal(writes.length,2);
 f.wantPlayback();ctx.navigator.onLine=false;f.scheduleReconnect();f.scheduleReconnect();assert.deepEqual(writes,['en:streamConfigured','ru:streamConfigured','ru:deviceOffline']);
 f.selectNone();f.setLanguage('tg');f.setLanguage('tg');assert.deepEqual(writes,['en:streamConfigured','ru:streamConfigured','ru:deviceOffline','tg:chooseStation']);
 assert.doesNotMatch(html.match(/<div[^>]*id="playerMessage"[^>]*>/)[0],/data-i18n/);
});

test('unchanged announcement preference warning is not rewritten by locale projection',()=>{
  let value='en:announcementPreferenceUnknown';const writes=[];
  const status={dataset:{i18n:'announcementPreferenceUnknown'},get textContent(){return value;},set textContent(next){value=next;writes.push(next);}};
  const other={dataset:{i18n:'headline'},textContent:''};
  const nodes={announcementPreferenceStatus:status,playerMessage:{},languageSelect:{}};
  const ctx={$:id=>nodes[id],document:{documentElement:{},querySelectorAll:()=>[status,other]},setPlayerMessage(){},renderCards(){}};
  const f=vm.runInNewContext('let lang="en",selected=null;const tx=k=>lang+":"+k;'+slice('  function applyLang()','  function clearStation()')+
    ';({apply:applyLang,language(value){lang=value;applyLang();}})',ctx);
  f.apply();f.language('ru');f.language('tg');f.language('tg');
  assert.deepEqual(writes,['ru:announcementPreferenceUnknown','tg:announcementPreferenceUnknown']);
  assert.equal(other.textContent,'tg:headline');
});
