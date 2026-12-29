import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs';
const source=fs.readFileSync(new URL('../apps/web/js/player.js',import.meta.url),'utf8');
const html=fs.readFileSync(new URL('../apps/web/index.html',import.meta.url),'utf8');
const slice=(a,b)=>{const i=source.indexOf(a),j=source.indexOf(b,i);assert.ok(i>=0&&j>i);return source.slice(i,j);};
test('dynamic polite player status never repeats writes or transient static translations',()=>{
 const nodes=new Map(),writes=[];
 const $=id=>{if(!nodes.has(id))nodes.set(id,{textContent:'',attributes:new Map(),setAttribute(k,v){this.attributes.set(k,String(v));},getAttribute(k){return this.attributes.get(k)??null;},classList:{toggle(){}},querySelector(){return $('chip')}});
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

test('focused transport control writes only changed icon and accessible name',()=>{
 const nodes=new Map(),writes={icon:0,label:0,status:0};
 const $=id=>{
  if(!nodes.has(id)){
   const attrs=new Map(id==='playButton'?[['aria-label','Play or pause']]:[]);
   let text=id==='playButton'?'▶':'';
   nodes.set(id,{disabled:id==='playButton',get textContent(){return text;},
    set textContent(v){text=String(v);if(id==='playButton')writes.icon++;if(id==='playerMessage')writes.status++;},
    setAttribute(k,v){attrs.set(k,String(v));if(id==='playButton'&&k==='aria-label')writes.label++;},
    getAttribute(k){return attrs.get(k)??null;},attrs,classList:{toggle(){}},querySelector(){return $('chip');}});
  }
  return nodes.get(id);
 };
 const document={activeElement:$('playButton'),body:{},documentElement:{},querySelectorAll:()=>[],addEventListener(){},removeEventListener(){}};
 const ctx={$,document,navigator:{onLine:true},radioIsConfirmed:()=>false,syncMediaSession(){},activeAnnouncement:()=>null,
  autoAnnouncementsEnabled:()=>true,renderCards(){},shareLinkForeground:()=>true,reconnectMessageKey:()=> 'streamReconnecting'};
 const code=slice('  const i18n=','  const savedLanguage=')+
  'let selected={name:"Fixture",streamUrl:"https://fixture.invalid"},lang="en",playbackFailureKey=null,wantsPlayback=false,reconnectTimer=null,announcementMixBlocked=false,catalogState="ready",stationCatalogEpoch=1,shareCatalogEpoch=1;'+
  slice('  const tx=','  function localStations(')+slice('  function updatePlayerState()','  function setStation(s)')+
  slice('  function applyLang()','  function clearStation()')+
  ';({poll:updatePlayerState,language(v){lang=v;applyLang()},want(v){wantsPlayback=v;updatePlayerState()},fail(v){playbackFailureKey=v;updatePlayerState()},localize:tx})';
 const f=vm.runInNewContext(code,ctx),button=$('playButton');
 const unchanged=(n=100)=>{const before={...writes};for(let i=0;i<n;i++)f.poll();assert.deepEqual(writes,before);assert.equal(document.activeElement,button);};
 f.poll();assert.deepEqual(writes,{icon:0,label:1,status:1});assert.equal(button.getAttribute('aria-label'),f.localize('play'));unchanged();
 f.language('ru');assert.equal(button.getAttribute('aria-label'),f.localize('play'));assert.equal(button.textContent,'▶');
 const prior={...writes};f.language('ru');assert.deepEqual(writes,prior);
 f.want(true);assert.equal(button.getAttribute('aria-label'),f.localize('pause'));assert.equal(button.textContent,'Ⅱ');unchanged();
 f.language('tg');assert.equal(button.getAttribute('aria-label'),f.localize('pause'));assert.equal(button.textContent,'Ⅱ');
 const beforeFailure={...writes};f.fail('streamError');assert.equal(writes.icon,beforeFailure.icon);assert.equal(writes.label,beforeFailure.label);
 assert.equal($('playerMessage').textContent,f.localize('streamError'));
 f.want(false);assert.equal(button.getAttribute('aria-label'),f.localize('play'));assert.equal(button.textContent,'▶');
 // The guard reads the real current attribute rather than trusting cached projection.
 button.attrs.set('aria-label','synthetic stale label');f.poll();assert.equal(button.getAttribute('aria-label'),f.localize('play'));
 assert.deepEqual(writes,{icon:2,label:6,status:4});assert.equal(document.activeElement,button);
});

test('listener technical transparency is visible in all three interface languages without a new action',()=>{
 const match=html.match(/<p class="station-workflow" id="listenerPrivacyNotice" data-i18n="listenerPrivacyNotice">([^<]+)<\/p>/);
 assert.ok(match,'public listener must expose a technical connection and storage notice');
 const expected={"en":"Managed station connections and their timestamps may be recorded for statistics. Connection counts do not establish unique listeners or audible playback. When you play an external station, your browser requests its configured stream directly. Favorites, language and announcement settings use browser-local storage; saving can fail.","ru":"Подключения к управляемым станциям и их временные отметки могут записываться для статистики. Число подключений не подтверждает число уникальных слушателей или то, был ли слышен звук. При воспроизведении внешней станции браузер напрямую запрашивает настроенный поток. Избранное, язык и настройки объявлений используют локальное хранилище браузера; сохранение может не удаться.","tg":"Пайвастҳо ба радиоҳои идорашаванда ва вақтҳои онҳо метавонанд барои омор сабт шаванд. Шумораи пайвастҳо шумораи шунавандагони беназир ё шунида шудани садоро тасдиқ намекунад. Ҳангоми пахши радиои беруна браузер ҷараёни танзимшударо мустақиман дархост мекунад. Дӯстдоштаҳо, забон ва танзими эълонҳо аз захираи маҳаллии браузер истифода мебаранд; захиракунӣ метавонад ноком шавад."};
 assert.equal(match[1],expected.en);
 assert.ok(html.indexOf('id="listenerPrivacyNotice"')>html.indexOf('id="playButton"'));
 assert.ok(html.indexOf('id="listenerPrivacyNotice"')<html.indexOf('id="announcementAutoPlay"'));
 const notice={dataset:{i18n:'listenerPrivacyNotice'},textContent:match[1]},picker={},status={};
 const calls=[];
 const ctx={$:id=>id==='languageSelect'?picker:id==='playerMessage'?status:null,document:{documentElement:{},querySelectorAll:()=>[notice]},
  setPlayerMessage(){calls.push('status')},renderCards(){calls.push('cards')}};
 const f=vm.runInNewContext(slice('  const i18n=','  const savedLanguage=')+
    'let lang="en",selected=null;'+slice('  const tx=','  function localStations(')+slice('  function applyLang()','  function clearStation()')+
    ';value=>{lang=value;applyLang()}',ctx);
 for(const locale of ['en','ru','tg','en']){
  const before=calls.length;f(locale);assert.equal(notice.textContent,expected[locale]);
  assert.equal(ctx.document.documentElement.lang,locale);assert.equal(picker.value,locale);
  assert.deepEqual(calls.slice(before),['status','cards']);
 }
});

test('listener language picker name follows locale in normal and fail-closed shells',()=>{
 const expected={en:'Language',ru:'Язык интерфейса',tg:'Забони интерфейс'};
 assert.match(html,/<select id="languageSelect" aria-label="Language">/);
 for(const mismatch of [false,true]){
  let label='Language',writes=0,listener=null;
  const picker={value:'en',getAttribute:key=>key==='aria-label'?label:null,setAttribute(key,v){assert.equal(key,'aria-label');label=v;writes++;},addEventListener(name,fn){assert.equal(name,'change');listener=fn;}};
  const status={textContent:'',setAttribute(){}},nodes=new Map();
  const $=id=>id==='languageSelect'?picker:id==='playerMessage'?status:mismatch&&id==='radioAudio'?null:(nodes.has(id)?nodes.get(id):(nodes.set(id,{disabled:false}),nodes.get(id)));
  const document={documentElement:{},querySelectorAll:()=>[]};
  const ctx={$,document,storageGet:()=> 'en',setPlayerMessage(){},renderCards(){}};
  let update;
  if(mismatch){
   vm.runInNewContext('(()=>{'+slice('  const requiredShell=','  const i18n=')+'})()',ctx);
   update=locale=>listener({target:{value:locale}});
   assert.equal($('playButton').disabled,true);assert.equal($('announcementAutoPlay').disabled,true);
  }else update=vm.runInNewContext('let lang="en",selected=null;const tx=k=>k;'+slice('  function applyLang()','  function clearStation()')+';locale=>{lang=locale;applyLang()}',ctx);
  for(const [locale,count] of [['en',0],['ru',1],['ru',1],['tg',2],['tg',2],['en',3]]){
   update(locale);assert.equal(label,expected[locale]);assert.equal(writes,count);
   assert.equal(document.documentElement.lang,locale);assert.equal(picker.value,locale);
   if(mismatch){assert.equal($('playButton').disabled,true);assert.equal($('announcementAutoPlay').disabled,true);}
  }
 }
});
