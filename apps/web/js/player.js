import { announcementRetryDelayMs, selectAnnouncementCandidates } from './announcement-playout.js';

(() => {
  'use strict';
  const KEY='wayline-radio:workspace:v2', $=id=>document.getElementById(id);
  const storageGet=key=>{try{return localStorage.getItem(key);}catch{return null;}};
  const storageSet=(key,value)=>{try{localStorage.setItem(key,value);}catch{}};
  // Fail closed if the previous network-first service worker mixed shell versions.
  // This is defense in depth, not a substitute for an atomic shell upgrade.
  const requiredShell=['announcementAudio','announcementAutoPlay','languageSelect','liveChip','messageList','playButton','playerMessage','publicAnnouncements','radioAudio','stationCards','stationCount','stationName','trackArtist','trackName','clearFavorites','favoriteManager','favoriteManagerList','favoriteManagerStatus','favoriteManagerSummary','favoritesOnly','stationCatalogStatus','stationFilterStatus','stationFilters','stationSearch'];
  if(requiredShell.some(id=>!$(id))){
    const copy={en:'The page and player versions do not match. Reload when you are online.',ru:'Версии страницы и плеера не совпадают. Обновите страницу при подключении к интернету.',tg:'Нусхаҳои саҳифа ва плеер мувофиқ нестанд. Ҳангоми пайвастшавӣ ба интернет саҳифаро нав кунед.'};
    let status=$('playerMessage')||$('stationCount');
    if(!status){status=document.createElement('p');status.id='shellMismatchNotice';document.body.appendChild(status);}
    status.setAttribute('role','status');status.setAttribute('aria-live','polite');
    const picker=$('languageSelect');
    const show=value=>{
      const locale=['en','ru','tg'].includes(value)?value:'en';
      document.documentElement.lang=locale;
      if(picker)picker.value=locale;
      status.textContent=copy[locale];
    };
    for(const id of ['playButton','announcementAutoPlay','stationSearch','favoritesOnly','clearFavorites']){const control=$(id);if(control)control.disabled=true;}
    show(storageGet('wayline-language'));
    if(picker)picker.addEventListener('change',event=>show(event.target.value));
    return;
  }

  const i18n={
    en:{announcementMixUnavailable:'Automatic announcement audio is unavailable here. Read or play it in Company Updates.',control:'Control center ↗',tagline:'YOUR ROAD. YOUR RADIO.',headline:'Stay connected wherever you go.',intro:'Choose your company station and listen on the road.',streamNotConfigured:'STREAM NOT CONFIGURED',selectStation:'SELECT YOUR STATION',companyRadio:'Company radio',radioPlayer:'RADIO PLAYER',nowPlaying:'SELECTED STATION',chooseStation:'Choose a station',streamStatus:'A real stream URL is required for audio playback.',noStream:'No stream URL configured',explore:'EXPLORE MUSIC',categories:'Music categories',companyUpdates:'COMPANY UPDATES',latestMessages:'Latest messages',footerNote:'Company radio network',adminLink:'Administration',play:'Play radio',pause:'Pause radio',noStations:'No stations available',streamReady:'STREAM READY',streamConfigured:'STREAM CONFIGURED',streamPlaying:'STREAM PLAYING',streamError:'Can’t play this audio right now. Check your connection and try Play again.',streamReconnecting:'Connection lost. Reconnecting automatically…',deviceOffline:'Device is offline. Reconnect will resume when online.',playbackError:'The audio could not start. Try Play again or choose another station.',playbackBlocked:'Your browser blocked playback. Press Play to try again.',playbackUnsupported:'This browser cannot play this audio format. Choose another station.',streamOffline:'STATION CURRENTLY OFFLINE',autoAnnouncements:'Auto-play announcements',announcementPlaying:'Playing company announcement',listenAudio:'Listen to announcement'},
    ru:{announcementMixUnavailable:'Автоматическое аудио объявлений здесь недоступно. Откройте обновления компании.',control:'Панель управления ↗',tagline:'ТВОЯ ДОРОГА. ТВОЁ РАДИО.',headline:'Оставайтесь на связи в пути.',intro:'Выберите радиостанцию своей компании.',streamNotConfigured:'ПОТОК НЕ НАСТРОЕН',selectStation:'ВЫБЕРИТЕ СТАНЦИЮ',companyRadio:'Радио компании',radioPlayer:'РАДИОПЛЕЕР',nowPlaying:'ВЫБРАННАЯ СТАНЦИЯ',chooseStation:'Выберите станцию',streamStatus:'Для воспроизведения нужен реальный URL аудиопотока.',noStream:'URL потока не настроен',explore:'МУЗЫКА',categories:'Музыкальные категории',companyUpdates:'НОВОСТИ КОМПАНИИ',latestMessages:'Последние сообщения',footerNote:'Корпоративная радиосеть',adminLink:'Администрирование',play:'Включить радио',pause:'Пауза',noStations:'Станции не найдены',streamReady:'ПОТОК ДОСТУПЕН',streamConfigured:'ПОТОК НАСТРОЕН',streamPlaying:'ПОТОК ВОСПРОИЗВОДИТСЯ',streamError:'Не удаётся воспроизвести звук. Проверьте подключение и снова нажмите «Воспроизвести».',streamReconnecting:'Соединение потеряно. Повторное подключение…',deviceOffline:'Устройство не в сети. Повторное подключение возобновится после восстановления связи.',playbackError:'Не удалось запустить звук. Нажмите «Воспроизвести» или выберите другую станцию.',playbackBlocked:'Браузер заблокировал звук. Снова нажмите «Воспроизвести».',playbackUnsupported:'Браузер не поддерживает этот аудиоформат. Выберите другую станцию.',streamOffline:'СТАНЦИЯ СЕЙЧАС НЕ В ЭФИРЕ',autoAnnouncements:'Автоматически воспроизводить объявления',announcementPlaying:'В эфире объявление компании',listenAudio:'Прослушать объявление'},
    tg:{announcementMixUnavailable:'Навозиши худкори эълонҳо дар ин ҷо дастнорас аст. Дар бахши навигариҳои ширкат хонед ё гӯш кунед.',control:'Панели идоракунӣ ↗',tagline:'РОҲИ ТУ. РАДИОИ ТУ.',headline:'Дар роҳ ҳамеша бохабар бош.',intro:'Радиостансияи ширкати худро интихоб кун.',streamNotConfigured:'ПАХШ ТАНЗИМ НАШУДААСТ',selectStation:'РАДИОРО ИНТИХОБ КУН',companyRadio:'Радиои ширкат',radioPlayer:'ПЛЕЕРИ РАДИО',nowPlaying:'РАДИОИ ИНТИХОБШУДА',chooseStation:'Радиоро интихоб кун',streamStatus:'Барои садои воқеӣ суроғаи пахши аудио лозим аст.',noStream:'Суроғаи пахш танзим нашудааст',explore:'МУСИҚӢ',categories:'Категорияҳои мусиқӣ',companyUpdates:'ХАБАРҲОИ ШИРКАТ',latestMessages:'Паёмҳои охирин',footerNote:'Шабакаи радиои ширкатҳо',adminLink:'Идоракунӣ',play:'Радиоро фаъол кун',pause:'Таваққуф',noStations:'Радиостансия ёфт нашуд',streamReady:'ПАХШ ОМОДА АСТ',streamConfigured:'ПАХШ ТАНЗИМ ШУДААСТ',streamPlaying:'ПАХШ ҶАРАЁН ДОРАД',streamError:'Садо ҳоло намебарояд. Пайвастро санҷед ва боз «Пахш»-ро занед.',streamReconnecting:'Пайваст қатъ шуд. Аз нав пайваст шуда истодааст…',deviceOffline:'Интернет қатъ аст. Пас аз барқарор шудани пайвастшавӣ аз нав мепайвандад.',playbackError:'Садо оғоз нашуд. Тугмаи «Пахш»-ро бори дигар занед ё радиои дигар интихоб кунед.',playbackBlocked:'Браузер садоро манъ кард. Тугмаи «Пахш»-ро бори дигар занед.',playbackUnsupported:'Ин браузер ин формати садоро намехонад. Радиои дигар интихоб кунед.',streamOffline:'РАДИО ҲОЛО ПАХШ НАДОРАД',autoAnnouncements:'Эълонҳоро худкор пахш кардан',announcementPlaying:'Эълони ширкат пахш мешавад',listenAudio:'Гӯш кардани эълон'}
  };
  Object.assign(i18n.en,{hintLoading:"Checking linked station…",hintInvalid:"This station link is invalid. Choose a station from the available list.",hintMissing:"The linked station is unavailable or ambiguous. Choose another station.",hintFailed:"Could not verify the linked station. Reconnect to try again."});
  Object.assign(i18n.en,{
    catalogLoading:'Loading stations…',catalogEmpty:'No stations are available right now.',catalogFailed:'Could not load stations. Check your connection.',
    catalogDemo:'Showing saved demo stations; live availability is not confirmed.',catalogStale:'Could not refresh stations. Showing the last available list.'
  });
  Object.assign(i18n.ru,{hintLoading:"Проверяем станцию по ссылке…",hintInvalid:"Ссылка на станцию недействительна. Выберите станцию из списка.",hintMissing:"Станция по ссылке недоступна или неоднозначна. Выберите другую станцию.",hintFailed:"Не удалось проверить станцию по ссылке. Восстановите подключение."});
  Object.assign(i18n.ru,{
    catalogLoading:'Загружаем станции…',catalogEmpty:'Сейчас нет доступных станций.',catalogFailed:'Не удалось загрузить станции. Проверьте подключение.',
    catalogDemo:'Показаны сохранённые демостанции. Доступность эфира не подтверждена.',catalogStale:'Не удалось обновить станции. Показан последний доступный список.'
  });
  Object.assign(i18n.tg,{hintLoading:"Радиои пайвандшуда санҷида мешавад…",hintInvalid:"Пайванди радио нодуруст аст. Радиоро аз рӯйхат интихоб кунед.",hintMissing:"Радиои пайвандшуда дастрас нест ё номуайян аст. Радиои дигар интихоб кунед.",hintFailed:"Радиои пайвандшуда тасдиқ нашуд. Пайвастро барқарор кунед."});
  Object.assign(i18n.tg,{
    catalogLoading:'Радиостансияҳо бор шуда истодаанд…',catalogEmpty:'Ҳоло радиостансияе дастрас нест.',catalogFailed:'Радиостансияҳо бор нашуданд. Пайвастро санҷед.',
    catalogDemo:'Радиостансияҳои намоишии захирашуда нишон дода шудаанд. Пахши зинда тасдиқ нашудааст.',catalogStale:'Рӯйхат нав нашуд. Рӯйхати охирини дастрас нишон дода шудааст.'
  });
  Object.assign(i18n.en,{"manageFavorites": "Manage favorites", "favoriteManagerHint": "Remove saved stations, even when they are no longer listed.", "favoriteNotListed": "Not in current list", "removeFavorite": "Remove favorite", "clearFavorites": "Clear all favorites", "confirmClearFavorites": "Clear all saved favorites in this browser? Playback will not change.", "noSavedFavorites": "No saved favorites.", "savedFavorites": "Saved favorites", "invalidFavorites": "Saved favorites could not be read. You can explicitly clear the invalid saved list."});
  Object.assign(i18n.en,{"stationSearch": "Search stations", "favoritesOnly": "Favorites only", "favoriteStation": "Favorite station", "noMatches": "No stations match your search.", "noFavorites": "No matching favorites. Change the filter or add a favorite.", "favoriteSession": "Favorites could not be saved. Changes apply to this tab only.", "favoriteLimit": "You can save up to 100 favorites."});
  Object.assign(i18n.ru,{"manageFavorites": "Управление избранным", "favoriteManagerHint": "Удаляйте сохранённые станции, даже если их больше нет в списке.", "favoriteNotListed": "Нет в текущем списке", "removeFavorite": "Удалить из избранного", "clearFavorites": "Очистить избранное", "confirmClearFavorites": "Очистить все избранные станции в этом браузере? Воспроизведение не изменится.", "noSavedFavorites": "Нет сохранённых станций.", "savedFavorites": "Избранных станций", "invalidFavorites": "Не удалось прочитать избранное. Можно явно очистить повреждённый список."});
  Object.assign(i18n.ru,{"stationSearch": "Поиск станций", "favoritesOnly": "Только избранные", "favoriteStation": "Избранная станция", "noMatches": "Станции по вашему запросу не найдены.", "noFavorites": "Нет подходящих избранных станций. Измените фильтр или добавьте станцию.", "favoriteSession": "Не удалось сохранить избранное. Изменения действуют только в этой вкладке.", "favoriteLimit": "Можно сохранить до 100 избранных станций."});
  Object.assign(i18n.tg,{"manageFavorites": "Идоракунии дӯстдоштаҳо", "favoriteManagerHint": "Радиоҳои захирашударо ҳатто агар дар рӯйхат набошанд, ҳазф кунед.", "favoriteNotListed": "Дар рӯйхати ҷорӣ нест", "removeFavorite": "Ҳазф аз дӯстдоштаҳо", "clearFavorites": "Пок кардани дӯстдоштаҳо", "confirmClearFavorites": "Ҳамаи дӯстдоштаҳои ин браузер пок карда шаванд? Пахш тағйир намеёбад.", "noSavedFavorites": "Радиои дӯстдоштаи захирашуда нест.", "savedFavorites": "Радиоҳои дӯстдошта", "invalidFavorites": "Дӯстдоштаҳо хонда нашуданд. Метавонед рӯйхати вайроншударо ошкоро пок кунед."});
  Object.assign(i18n.tg,{"stationSearch": "Ҷустуҷӯи радиостансияҳо", "favoritesOnly": "Танҳо дӯстдоштаҳо", "favoriteStation": "Радиои дӯстдошта", "noMatches": "Радиостансияҳои мувофиқ ёфт нашуданд.", "noFavorites": "Радиои дӯстдоштаи мувофиқ нест. Филтрро иваз кунед ё радио илова кунед.", "favoriteSession": "Дӯстдоштаҳо захира нашуданд. Тағйирот танҳо дар ҳамин ҷадвал амал мекунад.", "favoriteLimit": "То 100 радиои дӯстдоштаро захира кардан мумкин аст."});
  const savedLanguage=storageGet('wayline-language');
  let lang=['en','ru','tg'].includes(savedLanguage)?savedLanguage:'en',stations=[],selected=null,stationRequestInFlight=false,announcementRequestSequence=0,reconnectTimer=null,reconnectAttempts=0,wantsPlayback=false,playbackAttempt=0,announcementSessionStartedAt=null,announcementQueue=[],announcementQueuedIds=new Set(),announcementPlayedIds=new Set(),currentAnnouncement=null,announcementPlaybackAttempt=0,announcementRetryTimer=null,radioVolumeBeforeAnnouncement=null,announcementMixBlocked=false;
  let playbackFailureKey=null,catalogState='loading',fulfilledRadioAttempt=null,confirmedRadioAttempt=null;
  Object.assign(i18n.en,{streamBuffering:'BUFFERING RADIO'});
  Object.assign(i18n.ru,{streamBuffering:'ЗАГРУЗКА ПОТОКА'});
  Object.assign(i18n.tg,{streamBuffering:'ПАХШ БОР МЕШАВАД'});
  Object.assign(i18n.en,{showStationLink:'Show station link',stationLinkLabel:'Verified public station link (selection only)',stationLinkHint:'Station links require a verified station and compatible online listener.',stationLinkReady:'Link ready. Select and copy it manually. Opening it does not start audio.'});
  Object.assign(i18n.ru,{showStationLink:'Показать ссылку на станцию',stationLinkLabel:'Проверенная публичная ссылка на станцию (только выбор)',stationLinkHint:'Для ссылки нужна проверенная станция и совместимый онлайн-плеер.',stationLinkReady:'Ссылка готова. Выделите и скопируйте её вручную. Открытие ссылки не запускает звук.'});
  Object.assign(i18n.tg,{showStationLink:'Нишон додани пайванди радио',stationLinkLabel:'Пайванди оммавии санҷидашуда (танҳо интихоби радио)',stationLinkHint:'Барои пайванд радиои санҷидашуда ва плеери мувофиқи онлайн лозим аст.',stationLinkReady:'Пайванд омода аст. Онро интихоб карда, дастӣ нусха гиред. Кушодани пайванд садоро оғоз намекунад.'});
  const tx=k=>i18n[lang]?.[k]||i18n.en[k]||k;
  function localStations(){try{const data=JSON.parse(localStorage.getItem(KEY));return(data?.stations||[]).filter(s=>s.active!==false).map(s=>{const company=(data.companies||[]).find(c=>c.id===(s.companyId||s.company_id));return({...s,companyName:company?.name||s.companyName,company_slug:company?.slug||s.company_slug});});}catch{return[];}}
  function stationCountLabel(count){
    if(lang==='ru'){
      const n=count%100,last=count%10;
      const word=n>10&&n<20?'станций':last===1?'станция':last>=2&&last<=4?'станции':'станций';
      return count+' '+word;
    }
    if(lang==='tg')return count+' радиостансия';
    return count+' '+(count===1?'station':'stations');
  }
  function stationLinkHint(hash){
    if(typeof hash!=='string'||(hash!=='#station'&&!hash.startsWith('#station=')))return null;
    const match=/^#station=([a-z0-9](?:[a-z0-9-]{0,68}[a-z0-9])?)\/([a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?)$/.exec(hash);
    return match&&match[0]===hash?{company:match[1],slug:match[2]}:{invalid:true};
  }
  // The public API must explicitly advertise an immutable listener entry.
  // A legacy root or arbitrary URL is never a compatible selection target.
  function qualifiedStationEntry(path){
    return typeof path==='string'&&path.length===('/_wayline-shell/'.length+64+'/index.html'.length)&&/^\/_wayline-shell\/[a-f0-9]{64}\/index\.html$/.test(path);
  }
  function stationLinkEntryFromResponse(response,origin){
    try{
      if(response.status!==200||response.redirected!==false||response.type!=='basic'||response.url!==new URL('/api/v1/public/stations',origin).href)return null;
      if(response.headers.get('cache-control')?.toLowerCase()!=='no-store')return null;
      const path=response.headers.get('x-wayline-station-link-entry');
      return qualifiedStationEntry(path)?path:null;
    }catch{return null;}
  }
  // Only public identifiers from a currently verified catalog; never expose a
  // stream address, URL credentials, private query or unqualified root path.
  function verifiedStationLink(station,rows,state,online,origin,entry){
    if(state!=='ready'||!online||!station||!Array.isArray(rows)||typeof origin!=='string'||!qualifiedStationEntry(entry))return null;
    const company=station.company_slug,slug=station.slug;
    if(typeof company!=='string'||typeof slug!=='string')return null;
    const fragment='#station='+company+'/'+slug,parsed=stationLinkHint(fragment);
    if(!parsed||parsed.invalid||parsed.company!==company||parsed.slug!==slug)return null;
    const matches=rows.filter(s=>s&&s.slug===slug);
    if(matches.length!==1||matches[0].company_slug!==company||typeof matches[0].name!=='string')return null;
    try{
      const url=new URL(origin);
      if(!['http:','https:'].includes(url.protocol)||url.origin!==origin||url.username||url.password)return null;
      const link=new URL(entry,url.origin);link.hash=fragment;return link.href;
    }catch{return null;}
  }
  let shownStationLink=null,shareCatalogVerified=false,shareCatalogEpoch=0,sharePageActive=true,shareLinkEntry=null;
  function shareLinkForeground(){return sharePageActive&&!document.hidden;}
  function invalidateShareCatalog(){shareCatalogEpoch++;shareCatalogVerified=false;shareLinkEntry=null;shownStationLink=null;renderStationLink();}
  function currentStationLink(){
    return verifiedStationLink(selected,stations,shareCatalogVerified?catalogState:"stale",shareLinkForeground()&&!linkNetworkOffline(),window.location?.origin,shareLinkEntry);
  }
  function renderStationLink(){
    const panel=$('stationLinkPanel'),btn=$('showStationLink'),field=$('stationLinkValue'),status=$('stationLinkStatus'),label=$('stationLinkLabel');
    if(!panel||!btn||!field||!status||!label)return;
    const available=currentStationLink();
    if(shownStationLink!==available)shownStationLink=null;
    panel.hidden=false;btn.disabled=!available;
    const visible=shownStationLink!==null;field.hidden=label.hidden=!visible;
    if(field.value!==(shownStationLink||''))field.value=shownStationLink||'';
    const message=visible?tx('stationLinkReady'):available?'':tx('stationLinkHint');
    if(status.textContent!==message)status.textContent=message;
  }
  let stationHint=stationLinkHint(typeof window==='undefined'?'':window.location?.hash||'');
  let hintStatus=stationHint?(stationHint.invalid?'hintInvalid':'hintLoading'):null,stationCatalogEpoch=0;
  function validLinkedCatalog(rows){
    return Array.isArray(rows)&&rows.every(s=>s&&typeof s==='object'&&typeof s.slug==='string'&&typeof s.company_slug==='string'&&typeof s.name==='string');
  }
  function linkedStation(){
    if(!stationHint||stationHint.invalid)return null;
    const matches=stations.filter(s=>s?.slug===stationHint.slug);
    return matches.length===1&&matches[0].company_slug===stationHint.company?matches[0]:null;
  }
  function resolveStationHint(){
    if(!stationHint)return false;
    const exact=linkedStation();
    hintStatus=exact?null:stationHint.invalid?'hintInvalid':'hintMissing';
    if(!exact){clearStation();return true;}
    if(!selected){setStation(exact);return true;}
    return false;
  }
  function denyLinkedCatalog(){
    if(!stationHint)return false;
    stations=[];shareCatalogVerified=false;shareLinkEntry=null;catalogState='failed';hintStatus=stationHint.invalid?'hintInvalid':'hintFailed';
    clearStation();return true;
  }
  function linkNetworkOffline(){return typeof navigator!=='undefined'&&navigator.onLine===false;}
  const favoriteKey='wayline-station-favorites-v1';
  let favorites=new Set(),favoriteRaw=null,favoriteRawKnown=false,favoriteInvalid=false,favoriteWritable=true,favoriteWarning=null,lastCardMarkup=null,lastFavoriteMarkup=null;
  function stationIdentity(s){
    const company=s.company_slug||s.companySlug,slug=s.slug;
    return typeof company==='string'&&company.length>0&&company.length<=100&&typeof slug==='string'&&slug.length>0&&slug.length<=100?JSON.stringify([company,slug]):null;
  }
  function loadFavorites(){
    try{
      favoriteRaw=localStorage.getItem(favoriteKey);favoriteRawKnown=true;
      const values=JSON.parse(favoriteRaw??'[]');
      if(!Array.isArray(values)||values.length>100||!values.every(value=>{
        if(typeof value!=='string'||value.length>500)return false;
        try{const parts=JSON.parse(value);return Array.isArray(parts)&&parts.length===2&&parts.every(part=>typeof part==='string'&&part.length>0&&part.length<=100)&&JSON.stringify(parts)===value;}catch{return false;}
      }))throw Error('Invalid saved favorites');
      favorites=new Set(values);
    }catch{favoriteWritable=false;favoriteInvalid=favoriteRawKnown;favoriteWarning='favoriteSession';}
  }
  function toggleFavorite(identity){
    if(!identity||!stations.some(s=>stationIdentity(s)===identity))return;
    if(favorites.has(identity))favorites.delete(identity);
    else{
      if(favorites.size>=100){favoriteWarning='favoriteLimit';renderCards();return;}
      favorites.add(identity);
    }
    persistFavorites();
    renderCards();
  }
  function persistFavorites(resetInvalid=false){
    favoriteWarning=null;
    try{
      const resetKnownInvalid=resetInvalid&&favoriteInvalid&&favoriteRawKnown;
      if(!favoriteRawKnown||localStorage.getItem(favoriteKey)!==favoriteRaw){
        favoriteWritable=false;favoriteInvalid=false;throw Error('Favorite storage changed');
      }
      if(!favoriteWritable&&!resetKnownInvalid)throw Error('Favorite storage is not writable');
      const raw=JSON.stringify([...favorites]);
      localStorage.setItem(favoriteKey,raw);favoriteRaw=raw;favoriteRawKnown=true;
      favoriteWritable=true;favoriteInvalid=false;
    }catch{favoriteWarning='favoriteSession';}
  }
  function removeSavedFavorite(identity){
    if(!favorites.has(identity))return;
    favorites.delete(identity);
    persistFavorites();
    renderCards();
  }
  function clearSavedFavorites(){
    if(!favorites.size&&!favoriteInvalid)return;
    if(!window.confirm(tx('confirmClearFavorites')))return;
    favorites.clear();
    persistFavorites(true);
    renderCards();
    if(document.activeElement===$('clearFavorites')&&$('clearFavorites')?.disabled)$('favoriteManagerSummary')?.focus?.();
  }
  function renderFavoritesManager(){
    const box=$('favoriteManagerList'),count=$('favoriteManagerStatus'),clear=$('clearFavorites');
    if(!box||!count||!clear)return;
    const rows=[...favorites].map(identity=>{
      const station=stations.find(s=>stationIdentity(s)===identity);
      const parts=JSON.parse(identity);
      const label=station?(station.name||station.slug):parts.join(' / ');
      const secondary=station?(station.companyName||station.company_name||parts[0]):tx('favoriteNotListed');
      return '<div class="favorite-manager-row"><div><strong>'+escape(label)+'</strong><small>'+escape(secondary)+'</small></div><button type="button" data-remove-favorite="'+escape(identity)+'" aria-label="'+escape(tx('removeFavorite')+': '+label)+'">'+escape(tx('removeFavorite'))+'</button></div>';
    }).join('');
    const markup=rows||'<p class="muted">'+escape(tx(favoriteInvalid?'invalidFavorites':'noSavedFavorites'))+'</p>';
    if(markup!==lastFavoriteMarkup){
      const active=document.activeElement,inside=Boolean(active&&box.contains?.(active));
      const key=inside?active.dataset?.removeFavorite:undefined;
      box.innerHTML=markup;lastFavoriteMarkup=markup;
      if(inside){
        const equivalent=Array.from(box.querySelectorAll?.('[data-remove-favorite]')??[]).find(node=>node.dataset.removeFavorite===key);
        (equivalent||$('favoriteManagerSummary'))?.focus?.({preventScroll:true});
      }
    }
    const message=tx('savedFavorites')+': '+favorites.size+(favoriteWarning?' · '+tx(favoriteWarning):'');
    if(count.textContent!==message)count.textContent=message;
    clear.disabled=!favorites.size&&!favoriteInvalid;
  }
  const normalizeSearch=value=>String(value??'').normalize('NFC').toLowerCase().trim();
  function visibleStations(){
    const query=normalizeSearch($('stationSearch')?.value),tokens=query?query.split(/\s+/):[];
    const only=$('favoritesOnly')?.checked===true;
    return stations.filter(s=>{
      if(only&&!favorites.has(stationIdentity(s)))return false;
      const haystack=normalizeSearch([s.name,s.companyName,s.company_name,s.description,s.slug,s.company_slug].filter(Boolean).join(' '));
      return tokens.every(token=>haystack.includes(token));
    });
  }
  function renderCards(){
    const box=$('stationCards'),visible=visibleStations();
    const markup=visible.map(s=>{
      const key=stationIdentity(s),favorite=key!==null&&favorites.has(key);
      const card='<button type="button" class="station-card '+(selected?.slug===s.slug?'selected':'')+'" aria-pressed="'+String(selected?.slug===s.slug)+'" data-slug="'+escape(s.slug)+'"><span class="station-symbol '+(s.company_slug==='etl'?'blue':'')+'">'+escape((s.companyName||s.company_name||s.name||'W').slice(0,1).toUpperCase())+'</span><span><strong>'+escape(s.name)+'</strong><small>'+escape(s.companyName||s.company_name||'Company station')+'</small><small class="url">'+escape(s.description||s.slug)+'</small></span><span class="station-arrow">↗</span></button>';
      const star=key===null?'':'<button type="button" class="station-favorite" data-favorite="'+escape(key)+'" aria-pressed="'+String(favorite)+'" aria-label="'+escape(tx('favoriteStation')+': '+(s.name||s.slug))+'">'+(favorite?'★':'☆')+'</button>';
      return '<div class="station-entry">'+card+star+'</div>';
    }).join('');
    // Avoid discarding focused controls on an unchanged catalog poll.
    if(lastCardMarkup!==markup){
      const active=document.activeElement,inside=Boolean(active&&box.contains?.(active));
      const slug=inside?active.dataset?.slug:undefined,key=inside?active.dataset?.favorite:undefined;
      box.innerHTML=markup;lastCardMarkup=markup;
      if(inside){
        const replacement=Array.from(box.querySelectorAll?.('[data-slug],[data-favorite]')??[]).find(node=>
          (slug!==undefined&&node.dataset.slug===slug)||(key!==undefined&&node.dataset.favorite===key));
        (replacement||$('stationSearch'))?.focus?.({preventScroll:true});
      }
    }
    renderCatalogStatus();
    renderFavoritesManager();
  }
  function renderCatalogStatus(){
    const status=$('stationCatalogStatus'),key={loading:'catalogLoading',empty:'catalogEmpty',failed:'catalogFailed',demo:'catalogDemo',stale:'catalogStale'}[catalogState];
    const message=hintStatus?tx(hintStatus):key?tx(key):'';
    if(status.textContent!==message)status.textContent=message;
    const visible=visibleStations(),count=$('stationCount');
    const countText=stations.length?stationCountLabel(visible.length):'';
    if(count.textContent!==countText)count.textContent=countText;
    const filterStatus=$('stationFilterStatus');
    if(filterStatus){
      const noMatch=stations.length&&!visible.length?tx($('favoritesOnly')?.checked?'noFavorites':'noMatches'):'';
      const message=[noMatch,favoriteWarning?tx(favoriteWarning):''].filter(Boolean).join(' ');
      if(filterStatus.textContent!==message)filterStatus.textContent=message;
    }
    renderStationLink();
  }
  const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  async function cancelResponseBody(response){try{await response?.body?.cancel();}catch{}}
  function playableRadioUrl(){
    const url=selected?.streamUrl||selected?.stream_url||'';
    if(stationHint&&(catalogState!=='ready'||linkNetworkOffline()||linkedStation()!==selected))return '';
    if(!url)return '';
    return url.startsWith('/stream/')?(selected.is_live===true?url:''):/^https?:\/\//i.test(url)?url:'';
  }
  function detachRadio(){
    confirmedRadioAttempt=null;fulfilledRadioAttempt=null;
    const audio=$('radioAudio');audio.pause();audio.removeAttribute('src');audio.load();
  }
  function radioCanConfirm(){
    const audio=$('radioAudio');
    return Boolean(selected&&wantsPlayback&&navigator.onLine&&!audio.paused&&!audio.error&&!audio.ended&&audio.readyState>=3&&!playbackFailureKey&&reconnectTimer===null);
  }
  function radioIsConfirmed(){return confirmedRadioAttempt===playbackAttempt&&radioCanConfirm();}
  function confirmRadio(attempt){
    if(attempt!==playbackAttempt||fulfilledRadioAttempt!==attempt||!radioCanConfirm())return false;
    confirmedRadioAttempt=attempt;return true;
  }
  function suspendRadioConfirmation(){
    confirmedRadioAttempt=null;pauseAnnouncementPlayback();updatePlayerState();
  }
  function activeAnnouncement(){
    const audio=$('announcementAudio'),music=$('radioAudio');
    return selected&&wantsPlayback&&autoAnnouncementsEnabled()&&navigator.onLine&&
      radioIsConfirmed()&&
      currentAnnouncement?.confirmedAttempt===announcementPlaybackAttempt&&
      !audio.paused&&!audio.ended&&!audio.error?currentAnnouncement:null;
  }
  function syncMediaSession(){
    if(!('mediaSession' in navigator))return;
    const session=navigator.mediaSession,audio=$('radioAudio'),announcement=activeAnnouncement();
    try{
      session.metadata=selected&&typeof MediaMetadata==='function'
        ?new MediaMetadata({title:announcement?(announcement['title_'+lang]||announcement.title_en||announcement.title_ru||announcement.title_tg||'WAYLINE RADIO'):(selected.name||'WAYLINE RADIO'),artist:selected.companyName||selected.company_name||'WAYLINE RADIO',album:announcement?'WAYLINE RADIO · Announcement':'WAYLINE RADIO'})
        :null;
      // Declared MediaSession intent supplies an interruptible Pause action during preparation.
      // Actual readiness is independently represented by radioIsConfirmed() in the UI.
      session.playbackState=!selected?'none':wantsPlayback?'playing':'paused';
    }catch{}
  }
  function updatePlayerState(){
    if(!selected){syncMediaSession();return;}
    const audio=$('radioAudio'),url=selected.streamUrl||selected.stream_url||'';
    const external=/^https?:\/\//i.test(url),managed=url.startsWith('/stream/'),managedLive=managed&&selected.is_live===true;
    const playing=radioIsConfirmed(),ready=external||managedLive||wantsPlayback;
    const chipStatus=audio.error&&!playbackFailureKey?tx('streamOffline'):playing?tx('streamPlaying'):wantsPlayback&&!playbackFailureKey&&navigator.onLine&&reconnectTimer===null?tx('streamBuffering'):external?tx('streamConfigured'):managedLive?tx('streamReady'):managed?tx('streamOffline'):tx('streamNotConfigured');
    $('playButton').disabled=!ready;
    $('playButton').textContent=wantsPlayback?'Ⅱ':'▶';
    $('playButton').setAttribute('aria-label',wantsPlayback?tx('pause'):tx('play'));
    $('playerMessage').textContent=playbackFailureKey?tx(playbackFailureKey):wantsPlayback&&!navigator.onLine?tx('deviceOffline'):reconnectTimer!==null?tx('streamReconnecting'):audio.error?tx('streamError'):activeAnnouncement()?tx('announcementPlaying'):playing&&autoAnnouncementsEnabled()&&announcementMixBlocked?tx('announcementMixUnavailable'):playing?tx('streamPlaying'):wantsPlayback&&!playbackFailureKey&&navigator.onLine&&reconnectTimer===null?tx('streamBuffering'):external?tx('streamConfigured'):managedLive?tx('streamReady'):managed?tx('streamOffline'):tx('noStream');
    $('liveChip').classList.toggle('live',(!audio.error||Boolean(playbackFailureKey))&&(playing||managedLive));
    $('liveChip').querySelector('span').textContent=chipStatus;
    syncMediaSession();
  }
  function setStation(s){
    playbackAttempt+=1;clearReconnect();wantsPlayback=false;reconnectAttempts=0;resetAnnouncementState();
    shownStationLink=null;
    selected=s;playbackFailureKey=null;
    const audio=$('radioAudio');
    audio.pause();audio.removeAttribute('src');audio.load();
    $('stationName').textContent=(s.name||'').toUpperCase();
    $('trackName').textContent=s.name||tx('chooseStation');
    $('trackArtist').textContent=s.description||tx('streamStatus');
    const url=s.streamUrl||s.stream_url||'',managed=url.startsWith('/stream/');
    // Never bind a configured source until the listener explicitly requests playback.
    renderCards();
    updatePlayerState();
    loadAnnouncements();
  }
  function applyLang(){
    document.documentElement.lang=lang;
    document.querySelectorAll('[data-i18n]').forEach(el=>{const k=el.dataset.i18n;if(tx(k))el.textContent=tx(k);});
    $('languageSelect').value=lang;
    if(selected){
      $('stationName').textContent=(selected.name||'').toUpperCase();
      $('trackName').textContent=selected.name||tx('chooseStation');
      $('trackArtist').textContent=selected.description||tx('streamStatus');
      updatePlayerState();
    }
    renderCards();
  }
  function clearStation(){playbackAttempt+=1;clearReconnect();wantsPlayback=false;reconnectAttempts=0;resetAnnouncementState();selected=null;syncMediaSession();shownStationLink=null;playbackFailureKey=null;const audio=$('radioAudio');audio.pause();audio.removeAttribute('src');audio.load();$('stationName').textContent=tx('chooseStation').toUpperCase();$('playButton').disabled=true;$('playButton').textContent='▶';$('playButton').setAttribute('aria-label',tx('play'));$('playerMessage').textContent=tx('chooseStation');$('trackName').textContent=tx('chooseStation');$('trackArtist').textContent=tx('streamStatus');$('liveChip').classList.remove('live');$('liveChip').querySelector('span').textContent=tx('streamNotConfigured');renderCards();loadAnnouncements();}
  async function loadStations(){
    if(stationRequestInFlight)return;
    stationRequestInFlight=true;
    const epoch=stationCatalogEpoch,shareRequestEpoch=shareCatalogEpoch,shareRequestForeground=shareLinkForeground();
    try{
      let apiAvailable=false,linkEntry=null;
      try{
        const r=await fetch('/api/v1/public/stations',{cache:'no-store',redirect:'error',headers:{accept:'application/json'},signal:AbortSignal.timeout(10000)});
        if(r.ok){const d=await r.json();if(epoch!==stationCatalogEpoch)return;if(Array.isArray(d.stations)&&(!stationHint||validLinkedCatalog(d.stations))){stations=d.stations;apiAvailable=true;linkEntry=stationLinkEntryFromResponse(r,window.location?.origin);}}else await cancelResponseBody(r);
      }catch{}
      if(epoch!==stationCatalogEpoch)return;
      if(stationHint&&(!apiAvailable||linkNetworkOffline())){denyLinkedCatalog();return;}
      shareCatalogVerified=shareRequestEpoch===shareCatalogEpoch&&shareRequestForeground&&shareLinkForeground()&&apiAvailable&&!!linkEntry&&validLinkedCatalog(stations)&&!linkNetworkOffline();
      shareLinkEntry=shareCatalogVerified?linkEntry:null;
      if(apiAvailable)catalogState=stations.length?'ready':'empty';
      else{
        stations=localStations();
        catalogState=stations.length?'demo':'failed';
      }
      if(stationHint){resolveStationHint();return;}
      if(stations.length)setStation(stations[0]);else clearStation();
    }finally{
      stationRequestInFlight=false;
      if((epoch!==stationCatalogEpoch||(shareRequestEpoch!==shareCatalogEpoch||!shareRequestForeground)&&shareLinkForeground())&&!linkNetworkOffline())void refreshStationStatus();
    }
  }
  $('stationCards').addEventListener('click',e=>{
    const favorite=e.target.closest('[data-favorite]');
    if(favorite){toggleFavorite(favorite.dataset.favorite);return;}
    const b=e.target.closest('[data-slug]');if(!b)return;
    const matches=stations.filter(x=>x.slug===b.dataset.slug);
    if(matches.length===1){stationHint=null;hintStatus=null;setStation(matches[0]);}
  });
  function showVerifiedStationLink(){
    const available=currentStationLink();if(!available){renderStationLink();return;}
    shownStationLink=available;renderStationLink();
    const field=$('stationLinkValue');field?.focus?.({preventScroll:true});field?.select?.();
  }
  $('showStationLink')?.addEventListener('click',showVerifiedStationLink);
  loadFavorites();
  $('stationSearch')?.addEventListener('input',renderCards);
  $('favoritesOnly')?.addEventListener('change',renderCards);
  if($('stationFilters'))$('stationFilters').hidden=false;
  $('favoriteManagerList')?.addEventListener('click',e=>{
    const remove=e.target.closest('[data-remove-favorite]');
    if(remove)removeSavedFavorite(remove.dataset.removeFavorite);
  });
  $('clearFavorites')?.addEventListener('click',clearSavedFavorites);
  if($('favoriteManager'))$('favoriteManager').hidden=false;
  function clearReconnect(){
    if(reconnectTimer!==null){window.clearTimeout(reconnectTimer);reconnectTimer=null;}
  }
  function terminalPlaybackMessage(error,audio){
    if(error?.name==='NotAllowedError')return 'playbackBlocked';
    if(error?.name==='NotSupportedError'||audio.error?.code===4)return 'playbackUnsupported';
    return null;
  }
  function handlePlaybackFailure(error,attempt,automatic=false){
    if(attempt!==playbackAttempt||!wantsPlayback)return;
    const audio=$('radioAudio');
    confirmedRadioAttempt=null;fulfilledRadioAttempt=null;pauseAnnouncementPlayback();
    const terminalMessage=terminalPlaybackMessage(error,audio);
    const retryable=!terminalMessage&&
      (automatic||error?.name==='AbortError'||error?.name==='NetworkError'||Boolean(audio.error));
    if(!retryable){playbackAttempt+=1;wantsPlayback=false;clearReconnect();detachRadio();}
    playbackFailureKey=retryable?null:terminalMessage||'playbackError';
    updatePlayerState();
    if(retryable)scheduleReconnect();
  }
  async function retryRadio(){
    const audio=$('radioAudio');
    const url=playableRadioUrl();
    if(!wantsPlayback||!url||!navigator.onLine)return;
    const attempt=++playbackAttempt;
    if(!audio.src)audio.src=url;
    confirmedRadioAttempt=null;fulfilledRadioAttempt=null;pauseAnnouncementPlayback();
    try{audio.load();await audio.play();if(attempt!==playbackAttempt)return;fulfilledRadioAttempt=attempt;confirmRadio(attempt);updatePlayerState();void playNextAnnouncement();}
    catch(error){handlePlaybackFailure(error,attempt,true);}
  }
  function scheduleReconnect(){
    const audio=$('radioAudio');
    if(!wantsPlayback||!playableRadioUrl()||reconnectTimer!==null)return;
    if(!navigator.onLine){$('playerMessage').textContent=tx('deviceOffline');return;}
    const baseDelay=Math.min(60000,1000*2**Math.min(reconnectAttempts,6));
    // Spread listeners across the retry window to avoid synchronized reconnect bursts.
    const delay=Math.floor(baseDelay*(0.5+Math.random()*0.5));
    reconnectAttempts+=1;
    $('playerMessage').textContent=tx('streamReconnecting');
    reconnectTimer=window.setTimeout(async()=>{
      reconnectTimer=null;
      await retryRadio();
    },delay);
  }
  async function playRadio(){
    const audio=$('radioAudio');
    const url=playableRadioUrl();
    if(wantsPlayback||!url)return;
    const attempt=++playbackAttempt;
    wantsPlayback=true;playbackFailureKey=null;clearReconnect();reconnectAttempts=0;
    // The next click cancels playback intent, including while play() is pending.
    updatePlayerState();
    if(announcementSessionStartedAt===null)announcementSessionStartedAt=Date.now();
    if(!navigator.onLine){updatePlayerState();return;}
    if(!audio.src)audio.src=url;
    try{
      await audio.play();
      if(attempt!==playbackAttempt)return;
      fulfilledRadioAttempt=attempt;confirmRadio(attempt);
      updatePlayerState();
      void loadAnnouncements();
      void playNextAnnouncement();
    }catch(error){
      handlePlaybackFailure(error,attempt);
    }
  }
  function pauseRadio(){
    playbackAttempt+=1;wantsPlayback=false;clearReconnect();pauseAnnouncementPlayback();
    detachRadio();
    updatePlayerState();
  }
  if('mediaSession' in navigator){
    try{navigator.mediaSession.setActionHandler('play',()=>{void playRadio();});}catch{}
    try{navigator.mediaSession.setActionHandler('pause',pauseRadio);}catch{}
  }
  $('playButton').addEventListener('click',()=>{
    if(wantsPlayback)pauseRadio();
    else void playRadio();
  });
  $('radioAudio').addEventListener('error',()=>{
    const audio=$('radioAudio');
    if(!wantsPlayback||!audio.error||!audio.src)return;
    confirmedRadioAttempt=null;fulfilledRadioAttempt=null;pauseAnnouncementPlayback();
    if(wantsPlayback&&terminalPlaybackMessage(null,$('radioAudio'))){
      handlePlaybackFailure(null,playbackAttempt);
      return;
    }
    playbackAttempt+=1;
    scheduleReconnect();updatePlayerState();
  });
  $('radioAudio').addEventListener('playing',()=>{
    if(!confirmRadio(playbackAttempt))return;
    clearReconnect();reconnectAttempts=0;playbackFailureKey=null;updatePlayerState();void playNextAnnouncement();
  });
  $('radioAudio').addEventListener('pause',()=>{if($('radioAudio').paused)suspendRadioConfirmation();});
  $('radioAudio').addEventListener('waiting',()=>{if($('radioAudio').readyState<3)suspendRadioConfirmation();});
  $('radioAudio').addEventListener('stalled',()=>{if($('radioAudio').readyState<3)suspendRadioConfirmation();});
  $('radioAudio').addEventListener('ended',()=>{
    const audio=$('radioAudio');
    if(!wantsPlayback||!audio.ended||!audio.src)return;
    playbackAttempt+=1;fulfilledRadioAttempt=null;confirmedRadioAttempt=null;
    pauseAnnouncementPlayback();scheduleReconnect();updatePlayerState();
  });
  window.addEventListener('offline',()=>{invalidateShareCatalog();if(stationHint){stationCatalogEpoch++;denyLinkedCatalog();return;}clearReconnect();playbackAttempt+=1;pauseAnnouncementPlayback();detachRadio();updatePlayerState();});
  window.addEventListener('pagehide',()=>{sharePageActive=false;invalidateShareCatalog();});
  window.addEventListener('pageshow',()=>{if(!sharePageActive){sharePageActive=true;invalidateShareCatalog();if(shareLinkForeground()&&!linkNetworkOffline())void refreshStationStatus();}});
  window.addEventListener('online',()=>{renderStationLink();if(stationHint){stationCatalogEpoch++;denyLinkedCatalog();void refreshStationStatus();return;}if(wantsPlayback){reconnectAttempts=0;scheduleReconnect();}void refreshStationStatus();void loadAnnouncements();void playNextAnnouncement();});
  $('languageSelect').addEventListener('change',e=>{lang=e.target.value;storageSet('wayline-language',lang);refreshAnnouncementLanguage();applyLang();loadAnnouncements();});
  window.addEventListener('hashchange',()=>{
    const next=stationLinkHint(window.location?.hash||'');
    if(!next&&!stationHint)return;
    stationCatalogEpoch++;shareCatalogVerified=false;shareLinkEntry=null;stationHint=next;hintStatus=next?(next.invalid?'hintInvalid':'hintLoading'):null;
    stations=[];catalogState='loading';clearStation();
    if(!linkNetworkOffline())void loadStations();
  });
  function markCatalogUnavailable(){
    shareCatalogVerified=false;shareLinkEntry=null;
    if(denyLinkedCatalog())return;
    if(catalogState!=='demo')catalogState=stations.length?'stale':'failed';
    renderCatalogStatus();
  }
  async function refreshStationStatus(){
    if(stationRequestInFlight)return;
    stationRequestInFlight=true;
    const epoch=stationCatalogEpoch,shareRequestEpoch=shareCatalogEpoch,shareRequestForeground=shareLinkForeground();
    try{
      const response=await fetch('/api/v1/public/stations',{cache:'no-store',redirect:'error',headers:{accept:'application/json'},signal:AbortSignal.timeout(10000)});
      if(!response.ok){await cancelResponseBody(response);if(epoch===stationCatalogEpoch)markCatalogUnavailable();return;}
      const data=await response.json();
      if(epoch!==stationCatalogEpoch)return;
      if(stationHint&&linkNetworkOffline()){denyLinkedCatalog();return;}
      if(!Array.isArray(data.stations)||(stationHint&&!validLinkedCatalog(data.stations))){markCatalogUnavailable();return;}
      stations=data.stations;
      const linkEntry=stationLinkEntryFromResponse(response,window.location?.origin);
      shareCatalogVerified=shareRequestEpoch===shareCatalogEpoch&&shareRequestForeground&&shareLinkForeground()&&!!linkEntry&&validLinkedCatalog(stations)&&!linkNetworkOffline();
      shareLinkEntry=shareCatalogVerified?linkEntry:null;
      catalogState=stations.length?'ready':'empty';
      if(stationHint&&resolveStationHint())return;
      if(selected){
        const current=stationHint?linkedStation():stations.find(s=>s.slug===selected.slug);
        if(!current){clearStation();return;}
        const previousUrl=selected.streamUrl||selected.stream_url||'',url=current.streamUrl||current.stream_url||'',wasManagedLive=selected.is_live===true;
        if(previousUrl!==url){setStation(current);return;}
        selected=current;
        $('stationName').textContent=(current.name||'').toUpperCase();
        $('trackName').textContent=current.name||tx('chooseStation');
        $('trackArtist').textContent=current.description||tx('streamStatus');
        const managed=url.startsWith('/stream/'),audio=$('radioAudio');
        if(managed&&current.is_live===true&&!wasManagedLive&&wantsPlayback){clearReconnect();void retryRadio();}
        if(managed&&current.is_live!==true&&wasManagedLive){playbackAttempt+=1;clearReconnect();pauseAnnouncementPlayback();detachRadio();}
        updatePlayerState();
      }
      renderCards();
    }catch{if(epoch===stationCatalogEpoch)markCatalogUnavailable();}finally{
      stationRequestInFlight=false;
      if(epoch!==stationCatalogEpoch&&!linkNetworkOffline())void loadStations();
      else if((shareRequestEpoch!==shareCatalogEpoch||!shareRequestForeground)&&shareLinkForeground()&&!linkNetworkOffline())void refreshStationStatus();
    }
  }
  function autoAnnouncementsEnabled(){return $('announcementAutoPlay')?.checked!==false;}
  function clearAnnouncementRetry(){
    if(announcementRetryTimer!==null){window.clearTimeout(announcementRetryTimer);announcementRetryTimer=null;}
  }
  function duckMusicVolume(music){
    try{
      const before=music.volume;
      if(!Number.isFinite(before)||before<0||before>1)return false;
      if(radioVolumeBeforeAnnouncement===null)radioVolumeBeforeAnnouncement=before;
      const target=Math.min(before,0.22);
      if(before!==target)music.volume=target;
      // Readback is only a capability signal, not proof of audible mixing.
      return music.volume===target;
    }catch{return false;}
  }
  function restoreMusicVolume(){
    if(radioVolumeBeforeAnnouncement===null)return;
    const volume=radioVolumeBeforeAnnouncement;
    radioVolumeBeforeAnnouncement=null;
    const music=$('radioAudio');
    try{if(music.volume===volume)return;}catch{}
    try{music.volume=volume;}catch{}
  }
  function blockAnnouncementMix(){
    // For this station session, keep the preference and queued IDs intact.
    // Avoid automatic retries, consumption or a fallback pause/mute of the radio.
    announcementMixBlocked=true;
    announcementPlaybackAttempt+=1;clearAnnouncementRetry();
    const audio=$('announcementAudio');
    audio.pause();
    if(audio.src){audio.removeAttribute('src');audio.load();}
    currentAnnouncement=null;
    restoreMusicVolume();updatePlayerState();
  }
  function announcementPlayIsCurrent(attempt,item,audio){
    if(attempt!==announcementPlaybackAttempt||currentAnnouncement!==item){
      // A newer announcement attempt can already own the shared audio element.
      if(radioVolumeBeforeAnnouncement===null)audio.pause();
      return false;
    }
    if(!radioIsConfirmed()||!autoAnnouncementsEnabled()){
      audio.pause();restoreMusicVolume();return false;
    }
    return true;
  }
  function pauseAnnouncementPlayback(){
    announcementPlaybackAttempt+=1;
    clearAnnouncementRetry();
    $('announcementAudio').pause();
    restoreMusicVolume();
  }
  function resetAnnouncementState(){
    pauseAnnouncementPlayback();
    const audio=$('announcementAudio');
    audio.removeAttribute('src');audio.load();
    announcementSessionStartedAt=null;
    announcementMixBlocked=false;
    announcementQueue=[];
    announcementQueuedIds.clear();
    announcementPlayedIds.clear();
    currentAnnouncement=null;
  }
  function refreshAnnouncementLanguage(){
    const audio=$('announcementAudio');
    if(currentAnnouncement&&!audio.paused){
      announcementQueue=announcementQueue.filter(item=>item.id===currentAnnouncement.id);
      announcementQueuedIds.clear();announcementQueuedIds.add(currentAnnouncement.id);
      return;
    }
    pauseAnnouncementPlayback();
    currentAnnouncement=null;
    announcementQueue=[];
    announcementQueuedIds.clear();
  }
  function retryAnnouncement(item){
    if(!item||currentAnnouncement!==item||item.retrying)return;
    item.retrying=true;item.attempts=(Number(item.attempts)||0)+1;
    currentAnnouncement=null;
    const audio=$('announcementAudio');audio.pause();audio.removeAttribute('src');audio.load();
    restoreMusicVolume();
    updatePlayerState();
    if(item.attempts>5){
      if(announcementQueue[0]?.id===item.id)announcementQueue.shift();
      announcementQueuedIds.delete(item.id);announcementPlayedIds.add(item.id);
      console.warn('Skipping announcement after repeated audio failures:',item.id);
      window.setTimeout(()=>void playNextAnnouncement(),0);
      return;
    }
    item.retryAt=Date.now()+announcementRetryDelayMs(item.attempts);
    clearAnnouncementRetry();
    announcementRetryTimer=window.setTimeout(()=>{
      announcementRetryTimer=null;item.retrying=false;void playNextAnnouncement();
    },item.retryAt-Date.now());
  }
  async function playNextAnnouncement(){
    const music=$('radioAudio'),audio=$('announcementAudio');
    if(!radioIsConfirmed()||!autoAnnouncementsEnabled()||announcementMixBlocked)return;
    if(currentAnnouncement){
      if(!audio.paused)return;
      const item=currentAnnouncement,attempt=++announcementPlaybackAttempt;
      item.activeAttempt=attempt;
      if(!audio.src||audio.src!==item.boundSource){retryAnnouncement(item);return;}
      if(!duckMusicVolume(music)){blockAnnouncementMix();return;}
      try{
        await audio.play();
        if(!announcementPlayIsCurrent(attempt,item,audio))return;
        item.confirmedAttempt=attempt;
        if(audio.ended===true)completeAnnouncement();else updatePlayerState();
      }catch{
        if(attempt===announcementPlaybackAttempt&&currentAnnouncement===item)retryAnnouncement(item);
      }
      return;
    }
    const item=announcementQueue[0];
    if(!item)return;
    if(item.retryAt>Date.now()){
      if(announcementRetryTimer===null)announcementRetryTimer=window.setTimeout(()=>{
        announcementRetryTimer=null;item.retrying=false;void playNextAnnouncement();
      },item.retryAt-Date.now());
      return;
    }
    if(!duckMusicVolume(music)){blockAnnouncementMix();return;}
    item.retrying=false;currentAnnouncement=item;
    const attempt=++announcementPlaybackAttempt;
    item.activeAttempt=attempt;
    audio.src='/api/v1/public/announcements/'+encodeURIComponent(item.id)+'/audio/'+lang;
    item.boundSource=audio.src;
    audio.load();
    try{
      await audio.play();
      if(!announcementPlayIsCurrent(attempt,item,audio))return;
      item.confirmedAttempt=attempt;
      if(audio.ended===true)completeAnnouncement();else updatePlayerState();
    }catch{
      if(attempt===announcementPlaybackAttempt&&currentAnnouncement===item)retryAnnouncement(item);
    }
  }
  function completeAnnouncement(){
    const item=currentAnnouncement;
    if(!item)return;
    if(announcementQueue[0]?.id===item.id)announcementQueue.shift();
    announcementQueuedIds.delete(item.id);announcementPlayedIds.add(item.id);
    currentAnnouncement=null;clearAnnouncementRetry();restoreMusicVolume();
    updatePlayerState();void playNextAnnouncement();
  }
  let announcementListMarkup='',announcementListCompany='';
  async function loadAnnouncements(){
    const requestSequence=++announcementRequestSequence;
    const companySlug=selected?.company_slug||selected?.companySlug||'';
    const companyId=selected?.companyId||selected?.company_id||'';
    const list=$('messageList'), section=$('publicAnnouncements');
    const detachManual=()=>{
      for(const audio of list.querySelectorAll?.('audio')||[]){
        try{audio.pause();}catch{}
        try{audio.removeAttribute('src');}catch{}
        try{audio.load();}catch{}
      }
    };
    if(!companySlug){
      announcementListMarkup='';announcementListCompany='';
      section.classList.add('hidden');
      detachManual();$('messageList').innerHTML='';
      return;
    }
    if(companySlug!==announcementListCompany){
      if(announcementListMarkup){detachManual();list.innerHTML='';}
      announcementListMarkup='';announcementListCompany=companySlug;
      section.classList.add('hidden');
    }
    let announcements=[],apiAvailable=false;
    try{
      const response=await fetch('/api/v1/public/announcements?limit=30&company_slug='+encodeURIComponent(companySlug),{
        cache:'no-store',redirect:'error',headers:{accept:'application/json'},
        signal:AbortSignal.timeout(10000)
      });
      if(response.ok){
        const data=await response.json();
        if(Array.isArray(data.announcements)){announcements=data.announcements;apiAvailable=true;}
      }else await cancelResponseBody(response);
    }catch{}
    if(apiAvailable&&stationHint)announcements=announcements.filter(a=>a?.company_slug===companySlug);
    if(!apiAvailable&&!stationHint){
      try{
        const raw=JSON.parse(localStorage.getItem(KEY));
        const companyIds=companyId?[companyId]:(raw?.companies||[]).filter(c=>c.slug===companySlug).map(c=>c.id);
        announcements=(raw?.announcements||[]).filter(a=>['approved','scheduled','published'].includes(a.status)&&(!a.scheduled_at||new Date(a.scheduled_at).getTime()<=Date.now())&&companyIds.includes(a.companyId||a.company_id));
      }catch{}
    }
    // A station switch or language change can start a newer request while this
    // one is waiting on the network. Never paint another company's messages.
    if(requestSequence!==announcementRequestSequence||
      companySlug!==(selected?.company_slug||selected?.companySlug||''))return;
    if(apiAvailable&&wantsPlayback&&announcementSessionStartedAt!==null&&autoAnnouncementsEnabled()&&!announcementMixBlocked){
      const seenIds=new Set([...announcementPlayedIds,...announcementQueuedIds]);
      const candidates=selectAnnouncementCandidates(announcements,{language:lang,sessionStartedAt:announcementSessionStartedAt,now:Date.now(),seenIds,limit:20});
      for(const item of candidates){announcementQueue.push({...item,attempts:0,retryAt:0,retrying:false});announcementQueuedIds.add(item.id);}
      void playNextAnnouncement();
    }
    const markup=announcements.slice(0,8).map(a=>{
        const audioLanguages=Array.isArray(a.audio_languages)?a.audio_languages:[];
        const audio=audioLanguages.includes(lang)&&a.id?'<audio controls preload="none" aria-label="'+escape(tx('listenAudio'))+'" src="/api/v1/public/announcements/'+encodeURIComponent(a.id)+'/audio/'+lang+'"></audio>':'';
        const field=key=>{
          for(const locale of [lang,'en','ru','tg']){
            if(!['en','ru','tg'].includes(locale))continue;
            const value=a[key+'_'+locale];
            if(value)return {value,attr:' lang="'+locale+'"'};
          }
          return {value:'',attr:''};
        };
        const title=field('title'),body=field('body');
        return '<article class="message-card"><strong'+title.attr+'>'+escape(title.value)+'</strong><p'+body.attr+'>'+escape(body.value)+'</p><small>'+escape(a.company_name||'')+'</small>'+audio+'</article>';
    }).join('');
    // An identical refresh must not replace a manually playing audio control.
    if(markup!==announcementListMarkup){
      detachManual();list.innerHTML=markup;announcementListMarkup=markup;
    }
    section.classList[markup?'remove':'add']('hidden');
  }
  function currentAnnouncementEvent(audio){
    const item=currentAnnouncement;
    return item&&radioIsConfirmed()&&autoAnnouncementsEnabled()&&
      item.activeAttempt===announcementPlaybackAttempt&&audio.src&&audio.src===item.boundSource?item:null;
  }
  $('announcementAudio').addEventListener('ended',()=>{
    const audio=$('announcementAudio'),item=currentAnnouncementEvent(audio);
    if(item&&item.confirmedAttempt===announcementPlaybackAttempt&&audio.ended===true)completeAnnouncement();
  });
  $('announcementAudio').addEventListener('error',()=>{
    const audio=$('announcementAudio'),item=currentAnnouncementEvent(audio);
    if(item&&audio.error)retryAnnouncement(item);
  });
  const announcementAutoPlay=$('announcementAutoPlay');
  if(announcementAutoPlay){
    announcementAutoPlay.checked=storageGet('wayline-announcement-autoplay')!=='false';
    announcementAutoPlay.addEventListener('change',()=>{
      storageSet('wayline-announcement-autoplay',announcementAutoPlay.checked?'true':'false');
      if(announcementAutoPlay.checked){updatePlayerState();void playNextAnnouncement();}
      else {pauseAnnouncementPlayback();updatePlayerState();}
    });
  }
  if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));
  applyLang();loadStations();window.setInterval(()=>{if(!document.hidden)refreshStationStatus();},15000);window.setInterval(()=>{if(!document.hidden)loadAnnouncements();},60000);document.addEventListener('visibilitychange',()=>{if(document.hidden)invalidateShareCatalog();else{refreshStationStatus();loadAnnouncements();}});
})();
