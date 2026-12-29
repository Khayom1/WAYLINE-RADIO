import { announcementRetryDelayMs, selectAnnouncementCandidates } from './announcement-playout.js';

(() => {
  'use strict';
  const KEY='wayline-radio:workspace:v2', $=id=>document.getElementById(id);
  const storageGet=key=>{try{return localStorage.getItem(key);}catch{return null;}};
  const storageSet=(key,value)=>{try{localStorage.setItem(key,value);return true;}catch{return false;}};
  // Fail closed if the previous network-first service worker mixed shell versions.
  // This is defense in depth, not a substitute for an atomic shell upgrade.
  const requiredShell=['announcementAudio','announcementAutoPlay','announcementPreferenceStatus','languageSelect','liveChip','messageList','playButton','playerMessage','publicAnnouncements','radioAudio','stationCards','stationCount','stationName','trackArtist','trackName','clearFavorites','favoriteManager','favoriteManagerList','favoriteManagerStatus','favoriteManagerSummary','favoritesOnly','stationCatalogStatus','stationFilterStatus','stationFilters','stationSearch','backToStations'];
  if(requiredShell.some(id=>!$(id))){
    const copy={en:'The page and player versions do not match. Reload when you are online.',ru:'Версии страницы и плеера не совпадают. Обновите страницу при подключении к интернету.',tg:'Нусхаҳои саҳифа ва плеер мувофиқ нестанд. Ҳангоми пайвастшавӣ ба интернет саҳифаро нав кунед.'};
    let status=$('playerMessage')||$('stationCount');
    if(!status){status=document.createElement('p');status.id='shellMismatchNotice';document.body.appendChild(status);}
    status.setAttribute('role','status');status.setAttribute('aria-live','polite');
    const picker=$('languageSelect');
    const show=value=>{
      const locale=['en','ru','tg'].includes(value)?value:'en';
      document.documentElement.lang=locale;
      if(picker){picker.value=locale;const label={en:'Language',ru:'Язык интерфейса',tg:'Забони интерфейс'}[locale];if(picker.getAttribute?.('aria-label')!==label)picker.setAttribute?.('aria-label',label);}
      status.textContent=copy[locale];
    };
    for(const id of ['playButton','announcementAutoPlay','stationSearch','favoritesOnly','clearFavorites','backToStations']){const control=$(id);if(control)control.disabled=true;}
    show(storageGet('wayline-language'));
    if(picker)picker.addEventListener('change',event=>show(event.target.value));
    return;
  }

  const i18n={
    en:{announcementMixUnavailable:'Automatic announcement audio is unavailable here. Read or play it in Company Updates.',control:'Control center ↗',tagline:'YOUR ROAD. YOUR RADIO.',headline:'Stay connected wherever you go.',intro:'Choose your company station and listen on the road.',streamNotConfigured:'STREAM NOT CONFIGURED',selectStation:'SELECT YOUR STATION',companyRadio:'Company radio',radioPlayer:'RADIO PLAYER',nowPlaying:'SELECTED STATION',chooseStation:'Choose a station',streamStatus:'A real stream URL is required for audio playback.',noStream:'No stream URL configured',explore:'EXPLORE MUSIC',categories:'Music categories',companyUpdates:'COMPANY UPDATES',latestMessages:'Latest messages',footerNote:'Company radio network',adminLink:'Administration',play:'Play radio',pause:'Pause radio',noStations:'No stations available',streamReady:'STREAM READY',streamConfigured:'STREAM CONFIGURED',streamPlaying:'STREAM PLAYING',streamError:'Can’t play this audio right now. Check your connection and try Play again.',streamReconnecting:'Connection lost. Reconnecting automatically…',deviceOffline:'Device is offline. Reconnect will resume when online.',playbackError:'The audio could not start. Try Play again or choose another station.',playbackBlocked:'Your browser blocked playback. Press Play to try again.',playbackUnsupported:'This browser cannot play this audio format. Choose another station.',streamPlaybackInterrupted:'PLAYBACK INTERRUPTED',autoAnnouncements:'Auto-play announcements',announcementPlaying:'Playing company announcement',listenAudio:'Listen to announcement'},
    ru:{announcementMixUnavailable:'Автоматическое аудио объявлений здесь недоступно. Откройте обновления компании.',control:'Панель управления ↗',tagline:'ТВОЯ ДОРОГА. ТВОЁ РАДИО.',headline:'Оставайтесь на связи в пути.',intro:'Выберите радиостанцию своей компании.',streamNotConfigured:'ПОТОК НЕ НАСТРОЕН',selectStation:'ВЫБЕРИТЕ СТАНЦИЮ',companyRadio:'Радио компании',radioPlayer:'РАДИОПЛЕЕР',nowPlaying:'ВЫБРАННАЯ СТАНЦИЯ',chooseStation:'Выберите станцию',streamStatus:'Для воспроизведения нужен реальный URL аудиопотока.',noStream:'URL потока не настроен',explore:'МУЗЫКА',categories:'Музыкальные категории',companyUpdates:'НОВОСТИ КОМПАНИИ',latestMessages:'Последние сообщения',footerNote:'Корпоративная радиосеть',adminLink:'Администрирование',play:'Включить радио',pause:'Пауза',noStations:'Станции не найдены',streamReady:'ПОТОК ДОСТУПЕН',streamConfigured:'ПОТОК НАСТРОЕН',streamPlaying:'ПОТОК ВОСПРОИЗВОДИТСЯ',streamError:'Не удаётся воспроизвести звук. Проверьте подключение и снова нажмите «Воспроизвести».',streamReconnecting:'Соединение потеряно. Повторное подключение…',deviceOffline:'Устройство не в сети. Повторное подключение возобновится после восстановления связи.',playbackError:'Не удалось запустить звук. Нажмите «Воспроизвести» или выберите другую станцию.',playbackBlocked:'Браузер заблокировал звук. Снова нажмите «Воспроизвести».',playbackUnsupported:'Браузер не поддерживает этот аудиоформат. Выберите другую станцию.',streamPlaybackInterrupted:'ВОСПРОИЗВЕДЕНИЕ ПРЕРВАНО',autoAnnouncements:'Автоматически воспроизводить объявления',announcementPlaying:'В эфире объявление компании',listenAudio:'Прослушать объявление'},
    tg:{announcementMixUnavailable:'Навозиши худкори эълонҳо дар ин ҷо дастнорас аст. Дар бахши навигариҳои ширкат хонед ё гӯш кунед.',control:'Панели идоракунӣ ↗',tagline:'РОҲИ ТУ. РАДИОИ ТУ.',headline:'Дар роҳ ҳамеша бохабар бош.',intro:'Радиостансияи ширкати худро интихоб кун.',streamNotConfigured:'ПАХШ ТАНЗИМ НАШУДААСТ',selectStation:'РАДИОРО ИНТИХОБ КУН',companyRadio:'Радиои ширкат',radioPlayer:'ПЛЕЕРИ РАДИО',nowPlaying:'РАДИОИ ИНТИХОБШУДА',chooseStation:'Радиоро интихоб кун',streamStatus:'Барои садои воқеӣ суроғаи пахши аудио лозим аст.',noStream:'Суроғаи пахш танзим нашудааст',explore:'МУСИҚӢ',categories:'Категорияҳои мусиқӣ',companyUpdates:'ХАБАРҲОИ ШИРКАТ',latestMessages:'Паёмҳои охирин',footerNote:'Шабакаи радиои ширкатҳо',adminLink:'Идоракунӣ',play:'Радиоро фаъол кун',pause:'Таваққуф',noStations:'Радиостансия ёфт нашуд',streamReady:'ПАХШ ОМОДА АСТ',streamConfigured:'ПАХШ ТАНЗИМ ШУДААСТ',streamPlaying:'ПАХШ ҶАРАЁН ДОРАД',streamError:'Садо ҳоло намебарояд. Пайвастро санҷед ва боз «Пахш»-ро занед.',streamReconnecting:'Пайваст қатъ шуд. Аз нав пайваст шуда истодааст…',deviceOffline:'Интернет қатъ аст. Пас аз барқарор шудани пайвастшавӣ аз нав мепайвандад.',playbackError:'Садо оғоз нашуд. Тугмаи «Пахш»-ро бори дигар занед ё радиои дигар интихоб кунед.',playbackBlocked:'Браузер садоро манъ кард. Тугмаи «Пахш»-ро бори дигар занед.',playbackUnsupported:'Ин браузер ин формати садоро намехонад. Радиои дигар интихоб кунед.',streamPlaybackInterrupted:'ПАХШ ҚАТЪ ШУД',autoAnnouncements:'Эълонҳоро худкор пахш кардан',announcementPlaying:'Эълони ширкат пахш мешавад',listenAudio:'Гӯш кардани эълон'}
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
  Object.assign(i18n.en,{
    streamAvailabilityUnknown:'LIVE AVAILABILITY UNKNOWN',
    streamNotReportedLive:'NO LIVE STREAM REPORTED',
    streamWaitingForLive:'The station reports no live stream. We’ll try again when it reports live. Press Pause to cancel.',
    streamWaitingForAvailability:'Live availability is unknown. We’ll try again when the station reports live. Press Pause to cancel.'
  });
  Object.assign(i18n.ru,{
    streamAvailabilityUnknown:'ДОСТУПНОСТЬ ЭФИРА НЕИЗВЕСТНА',
    streamNotReportedLive:'СООБЩАЕТСЯ: ЭФИРА НЕТ',
    streamWaitingForLive:'Станция сообщает, что эфира нет. Повторим попытку, когда эфир появится. Нажмите «Пауза» для отмены.',
    streamWaitingForAvailability:'Доступность эфира неизвестна. Повторим попытку, когда станция сообщит о начале эфира. Нажмите «Пауза» для отмены.'
  });
  Object.assign(i18n.tg,{
    streamAvailabilityUnknown:'ДАСТРАСИИ ПАХШ НОМАЪЛУМ АСТ',
    streamNotReportedLive:'ГУЗОРИШ: ПАХШ НЕСТ',
    streamWaitingForLive:'Радио ҳоло хабар медиҳад, ки пахши зинда нест. Ҳангоми дастрас шудан боз кӯшиш мекунем. Барои бекор кардан «Таваққуф»-ро пахш кунед.',
    streamWaitingForAvailability:'Дастрасии пахши зинда номаълум аст. Ҳангоми дастрас шудан боз кӯшиш мекунем. Барои бекор кардан «Таваққуф»-ро пахш кунед.'
  });
  Object.assign(i18n.en,{announcementAlbum:'Announcement',announcementBuffering:'Buffering company announcement'});
  Object.assign(i18n.ru,{announcementAlbum:'Объявление',announcementBuffering:'Буферизация объявления компании'});
  Object.assign(i18n.tg,{announcementAlbum:'Эълон',announcementBuffering:'Боркунии эълони ширкат'});
  Object.assign(i18n.en,{stationWorkflowHint:'Choose a station, open the player, then press Play if available. Favorites do not start audio.',openPlayer:'Open player',backToStations:'Back to station search'});
  Object.assign(i18n.ru,{stationWorkflowHint:'Выберите станцию, откройте плеер и нажмите кнопку воспроизведения, если она доступна. Избранное не запускает звук.',openPlayer:'Открыть плеер',backToStations:'Вернуться к поиску станций'});
  Object.assign(i18n.tg,{stationWorkflowHint:'Радиостансияро интихоб кунед, плеерро кушоед ва агар имкон бошад, тугмаи пахшро занед. Интихоби дӯстдошта садоро оғоз намекунад.',openPlayer:'Кушодани плеер',backToStations:'Бозгашт ба ҷустуҷӯи радио'});
  Object.assign(i18n.en,{streamDecodeError:'Audio decoding failed.',streamDecodeReconnecting:'Audio decoding failed. Retrying automatically…'});
  Object.assign(i18n.ru,{streamDecodeError:'Не удалось декодировать звук.',streamDecodeReconnecting:'Ошибка декодирования звука. Повторная попытка…'});
  Object.assign(i18n.tg,{streamDecodeError:'Рамзкушоии садо ноком шуд.',streamDecodeReconnecting:'Рамзкушоии садо ноком шуд. Аз нав кӯшиш карда истодааст…'});
  Object.assign(i18n.en,{announcementPreferenceUnsaved:'Could not save this change. Check this setting when you reopen the listener.'});
  Object.assign(i18n.ru,{announcementPreferenceUnsaved:'Не удалось сохранить изменение. Проверьте эту настройку при повторном открытии плеера.'});
  Object.assign(i18n.tg,{announcementPreferenceUnsaved:'Ин тағйирот захира нашуд. Ҳангоми боз кардани радио ин танзимро санҷед.'});
  Object.assign(i18n.en,{announcementPreferenceUnknown:'Could not restore the saved announcement setting. Auto-play is on for now; check this setting before listening.'});
  Object.assign(i18n.ru,{announcementPreferenceUnknown:'Не удалось восстановить сохранённую настройку объявлений. Автовоспроизведение пока включено; проверьте настройку перед прослушиванием.'});
  Object.assign(i18n.tg,{announcementPreferenceUnknown:'Танзими захирашудаи эълонҳо барқарор нашуд. Пахши худкор ҳоло фаъол аст; пеш аз гӯш кардан ин танзимро санҷед.'});
  Object.assign(i18n.en,{listenerPrivacyNotice:"Managed station connections and their timestamps may be recorded for statistics. Connection counts do not establish unique listeners or audible playback. When you play an external station, your browser requests its configured stream directly. Favorites, language and announcement settings use browser-local storage; saving can fail."});
  Object.assign(i18n.ru,{listenerPrivacyNotice:"Подключения к управляемым станциям и их временные отметки могут записываться для статистики. Число подключений не подтверждает число уникальных слушателей или то, был ли слышен звук. При воспроизведении внешней станции браузер напрямую запрашивает настроенный поток. Избранное, язык и настройки объявлений используют локальное хранилище браузера; сохранение может не удаться."});
  Object.assign(i18n.tg,{listenerPrivacyNotice:"Пайвастҳо ба радиоҳои идорашаванда ва вақтҳои онҳо метавонанд барои омор сабт шаванд. Шумораи пайвастҳо шумораи шунавандагони беназир ё шунида шудани садоро тасдиқ намекунад. Ҳангоми пахши радиои беруна браузер ҷараёни танзимшударо мустақиман дархост мекунад. Дӯстдоштаҳо, забон ва танзими эълонҳо аз захираи маҳаллии браузер истифода мебаранд; захиракунӣ метавонад ноком шавад."});
  const savedLanguage=storageGet('wayline-language');
  let lang=['en','ru','tg'].includes(savedLanguage)?savedLanguage:'en',stations=[],selected=null,stationRequestInFlight=false,announcementRequestSequence=0,reconnectTimer=null,reconnectAttempts=0,wantsPlayback=false,playbackAttempt=0,announcementSessionStartedAt=null,announcementQueue=[],announcementQueuedIds=new Set(),announcementPlayedIds=new Set(),currentAnnouncement=null,announcementPlaybackAttempt=0,announcementRetryTimer=null,radioVolumeBeforeAnnouncement=null,announcementMixBlocked=false;
  let playbackFailureKey=null,catalogState='loading',fulfilledRadioAttempt=null,confirmedRadioAttempt=null,pendingRadioAttempt=null;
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
    const active=document.activeElement,focusScope=selected,focusEpoch=shareCatalogEpoch;
    const focusedField=active===field&&!field.hidden,focusedShow=active===btn&&!btn.disabled;
    if(shownStationLink!==available)shownStationLink=null;
    panel.hidden=false;btn.disabled=!available;
    const visible=shownStationLink!==null;field.hidden=label.hidden=!visible;
    if(field.value!==(shownStationLink||''))field.value=shownStationLink||'';
    const message=visible?tx('stationLinkReady'):available?'':tx('stationLinkHint');
    if(status.textContent!==message)status.textContent=message;
    // Retiring a focused link/control must not strand a visible keyboard
    // listener at the document body. Never reveal a new value or steal focus.
    const retired=focusedField&&!visible||focusedShow&&btn.disabled;
    if(retired&&shareLinkForeground()&&selected===focusScope&&shareCatalogEpoch===focusEpoch&&
       currentStationLink()===available&&(document.activeElement===active||document.activeElement===document.body)){
      const target=available?btn:$('stationSearch');
      if(target?.isConnected&&!target.hidden&&!target.disabled)target.focus?.({preventScroll:true});
    }
  }
  let stationHint=stationLinkHint(typeof window==='undefined'?'':window.location?.hash||'');
  let hintStatus=stationHint?(stationHint.invalid?'hintInvalid':'hintLoading'):null,stationCatalogEpoch=0;
  // An array alone is not a usable observation. Validate the complete
  // render/transport string shape before replacing a previously usable list.
  // Company identity ambiguity remains a separate per-row admission decision.
  function renderableStationCatalog(rows){
    if(!Array.isArray(rows))return false;
    for(const row of rows){
      if(!row||typeof row!=='object'||Array.isArray(row)||typeof row.slug!=='string'||typeof row.name!=='string'||
         !['companyName','company_name','company_slug','companySlug','description','streamUrl','stream_url'].every(key=>row[key]==null||typeof row[key]==='string'))return false;
    }
    return true;
  }
  function validLinkedCatalog(rows){
    return renderableStationCatalog(rows)&&rows.every(s=>typeof s.company_slug==='string');
  }
  // Stream routes are slug-addressed. A selected station may survive a poll
  // only if the slug remains globally unique and the public company is exact.
  function selectionIdentity(station){
    if(!station||typeof station.slug!=='string')return null;
    const snake=station.company_slug,camel=station.companySlug;
    if(snake!=null&&camel!=null&&snake!==camel)return null;
    const company=snake??camel;
    if(typeof company!=='string')return null;
    const parsed=stationLinkHint('#station='+company+'/'+station.slug);
    return parsed&&!parsed.invalid&&parsed.company===company&&parsed.slug===station.slug?JSON.stringify([company,station.slug]):null;
  }
  function uniqueCatalogStation(slug){
    if(typeof slug!=='string'||!slug)return null;
    const matches=stations.filter(s=>s?.slug===slug);
    return matches.length===1&&selectionIdentity(matches[0])!==null?matches[0]:null;
  }
  function selectedCatalogStation(){
    if(!selected)return null;
    const previous=selectionIdentity(selected),current=uniqueCatalogStation(selected.slug);
    return previous!==null&&current&&selectionIdentity(current)===previous?current:null;
  }
  function linkedStation(){
    if(!stationHint||stationHint.invalid)return null;
    const current=uniqueCatalogStation(stationHint.slug);
    return current?.company_slug===stationHint.company?current:null;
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
  Object.assign(i18n.en,{favoriteClearChanged:'The favorites list changed. Review it before clearing again.',confirmClearFavoritesTab:'Clear the favorites in this tab only? Saved browser data and playback will not change.'});
  Object.assign(i18n.ru,{favoriteClearChanged:'Список избранного изменился. Проверьте его перед повторной очисткой.',confirmClearFavoritesTab:'Очистить избранное только в этой вкладке? Сохранённые данные браузера и воспроизведение не изменятся.'});
  Object.assign(i18n.tg,{favoriteClearChanged:'Рӯйхати дӯстдоштаҳо тағйир ёфт. Пеш аз пок кардани дубора онро санҷед.',confirmClearFavoritesTab:'Дӯстдоштаҳо танҳо дар ҳамин ҷадвал пок карда шаванд? Маълумоти захирашудаи браузер ва пахш тағйир намеёбанд.'});
  Object.assign(i18n.en,{favoriteSaveUnconfirmed:'Could not confirm the saved favorites after this change. This tab keeps your current list; another tab or a later visit may show a different list.'});
  Object.assign(i18n.ru,{favoriteSaveUnconfirmed:'Не удалось подтвердить сохранённое избранное после этого изменения. В этой вкладке остаётся текущий список; в другой вкладке или при следующем посещении список может отличаться.'});
  Object.assign(i18n.tg,{favoriteSaveUnconfirmed:'Пас аз ин тағйирот дӯстдоштаҳои захирашуда тасдиқ нашуданд. Рӯйхати ҷорӣ дар ҳамин ҷадвал мемонад; дар ҷадвали дигар ё ҳангоми боздиди нав рӯйхат метавонад фарқ кунад.'});
  const favoriteKey='wayline-station-favorites-v1';
  let favorites=new Set(),favoriteRaw=null,favoriteRawKnown=false,favoriteInvalid=false,favoriteWritable=true,favoriteWarning=null,lastCardMarkup=null,lastFavoriteMarkup=null;
  let favoriteRevision=0,favoriteClearPending=false,favoriteDirty=false,favoriteWriteUnconfirmed=false;
  // A local favorite is a coherent company/station pair, independent of
  // global slug-addressed playback. Duplicate exact pairs are ambiguous.
  function favoriteCatalogIndex(){
    const index=new Map();
    for(const station of stations){
      const identity=selectionIdentity(station);
      if(identity!==null)index.set(identity,index.has(identity)?null:station);
    }
    return index;
  }
  function decodeFavorites(raw){
    if(raw!==null&&(typeof raw!=='string'||raw.length>120000))throw Error('Invalid saved favorites');
    const values=JSON.parse(raw??'[]');
    if(!Array.isArray(values)||values.length>100||!values.every(value=>{
      if(typeof value!=='string'||value.length>500)return false;
      try{const parts=JSON.parse(value);return Array.isArray(parts)&&parts.length===2&&parts.every(part=>typeof part==='string'&&part.length>0&&part.length<=100)&&JSON.stringify(parts)===value;}catch{return false;}
    }))throw Error('Invalid saved favorites');
    return new Set(values);
  }
  function loadFavorites(){
    const snapshot=favoriteStorageSnapshot();
    favoriteRaw=snapshot.raw;favoriteRawKnown=snapshot.known;
    try{
      if(!snapshot.known)throw Error('Favorite storage unavailable');
      favorites=decodeFavorites(snapshot.raw);
    }catch{favoriteWritable=false;favoriteInvalid=favoriteRawKnown;favoriteWarning='favoriteSession';}
  }
  function syncFavorites(observedEvent=false){
    const snapshot=favoriteStorageSnapshot();
    const changed=snapshot.known!==favoriteRawKnown||snapshot.raw!==favoriteRaw;
    // Every owned event fences an open confirmation, including observed ABA.
    if(observedEvent||changed)favoriteRevision++;
    if(favoriteDirty){
      if(changed){favoriteWritable=false;favoriteInvalid=false;favoriteWarning='favoriteSession';}
      renderCards();return;
    }
    try{
      if(!snapshot.known)throw Error('Favorite storage unavailable');
      const next=decodeFavorites(snapshot.raw);
      favorites=next;favoriteRaw=snapshot.raw;favoriteRawKnown=true;
      favoriteInvalid=false;favoriteWritable=true;
      if(changed||favoriteWarning==='favoriteSession')favoriteWarning=null;
    }catch{
      favoriteWritable=false;favoriteWarning='favoriteSession';
      // Known malformed storage may be explicitly cleared only after review.
      // A failed read must not be mistaken for an empty or corrupt list.
      favoriteRaw=snapshot.raw;favoriteRawKnown=snapshot.known;favoriteInvalid=snapshot.known;
    }
    renderCards();
  }
  function toggleFavorite(identity){
    if(!identity||!favoriteCatalogIndex().get(identity))return;
    if(favorites.has(identity))favorites.delete(identity);
    else{
      if(favorites.size>=100){favoriteWarning='favoriteLimit';renderCards();return;}
      favorites.add(identity);
    }
    favoriteRevision++;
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
      localStorage.setItem(favoriteKey,raw);
      favoriteWriteUnconfirmed=true;favoriteInvalid=false;
      if(localStorage.getItem(favoriteKey)!==raw)throw Error('Favorite save was not confirmed');
      favoriteWriteUnconfirmed=false;favoriteRaw=raw;favoriteRawKnown=true;
      favoriteWritable=true;favoriteInvalid=false;favoriteDirty=false;
    }catch{favoriteDirty=true;favoriteWritable=false;favoriteWarning='favoriteSession';}
  }
  function removeSavedFavorite(identity){
    if(!favorites.has(identity))return;
    favorites.delete(identity);
    favoriteRevision++;
    persistFavorites();
    renderCards();
  }
  function favoriteStorageSnapshot(){
    try{return {known:true,raw:localStorage.getItem(favoriteKey)};}catch{return {known:false,raw:null};}
  }
  function clearSavedFavorites(){
    if(favoriteClearPending||(!favorites.size&&!favoriteInvalid))return;
    favoriteClearPending=true;
    const revision=favoriteRevision,before=favoriteStorageSnapshot();
    const canPersist=before.known&&favoriteRawKnown&&before.raw===favoriteRaw&&(favoriteWritable||favoriteInvalid);
    let confirmed=false;
    try{confirmed=window.confirm(tx(canPersist?'confirmClearFavorites':'confirmClearFavoritesTab'))===true;}catch{}finally{favoriteClearPending=false;}
    if(!confirmed)return;
    const after=favoriteStorageSnapshot();
    if(revision!==favoriteRevision||before.known!==after.known||before.raw!==after.raw){
      favoriteWarning='favoriteClearChanged';renderCards();return;
    }
    favoriteRevision++;
    favorites.clear();
    if(canPersist)persistFavorites(true);
    else{favoriteDirty=true;favoriteWritable=false;favoriteInvalid=false;favoriteWarning='favoriteSession';}
    renderCards();
    if(document.activeElement===$('clearFavorites')&&$('clearFavorites')?.disabled)$('favoriteManagerSummary')?.focus?.();
  }
  function favoriteWarningText(){
    const storageWarning=(!favoriteWritable||favoriteDirty)?(favoriteWriteUnconfirmed?'favoriteSaveUnconfirmed':'favoriteSession'):null;
    const actionWarning=favoriteWriteUnconfirmed&&favoriteWarning==='favoriteSession'?null:favoriteWarning;
    return [...new Set([storageWarning,actionWarning].filter(Boolean))].map(key=>tx(key)).join(' · ');
  }
  function renderFavoritesManager(favoriteCatalog){
    const box=$('favoriteManagerList'),count=$('favoriteManagerStatus'),clear=$('clearFavorites');
    if(!box||!count||!clear)return;
    const rows=[...favorites].map(identity=>{
      const station=favoriteCatalog.get(identity);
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
    const message=tx('savedFavorites')+': '+favorites.size+(favoriteWarningText()?' · '+favoriteWarningText():'');
    if(count.textContent!==message)count.textContent=message;
    clear.disabled=!favorites.size&&!favoriteInvalid;
  }
  const normalizeSearch=value=>String(value??'').normalize('NFC').toLowerCase().trim();
  function visibleStations(favoriteCatalog){
    const query=normalizeSearch($('stationSearch')?.value),tokens=query?query.split(/\s+/):[];
    const only=$('favoritesOnly')?.checked===true;
    const index=only?(favoriteCatalog||favoriteCatalogIndex()):null;
    return stations.filter(s=>{
      const identity=only?selectionIdentity(s):null;
      if(only&&(!favorites.has(identity)||index.get(identity)!==s))return false;
      if(!tokens.length)return true;
      const haystack=normalizeSearch([s.name,s.companyName,s.company_name,s.description,s.slug,s.company_slug].filter(Boolean).join(' '));
      return tokens.every(token=>haystack.includes(token));
    });
  }
  function renderCards(){
    const querySnapshot=$('stationSearch')?.value;
    const favoriteCatalog=favoriteCatalogIndex(),box=$('stationCards'),visible=visibleStations(favoriteCatalog),slugCounts=new Map();
    for(const station of stations)slugCounts.set(station.slug,(slugCounts.get(station.slug)||0)+1);
    const markup=visible.map(s=>{
      const scope=selectionIdentity(s),key=scope!==null&&favoriteCatalog.get(scope)===s?scope:null;
      const favorite=key!==null&&favorites.has(key),active=selected===s,selectable=scope!==null&&slugCounts.get(s.slug)===1;
      const initial=(s.companyName||s.company_name||s.name||'W').codePointAt(0);
      const symbol=initial>=0xd800&&initial<=0xdfff?'W':String.fromCodePoint(initial).toUpperCase();
      const card='<button type="button" class="station-card '+(active?'selected':'')+'" aria-pressed="'+String(active)+'" data-slug="'+escape(s.slug)+'" data-selection="'+escape(scope??'')+'"'+(selectable?'':' disabled')+'><span class="station-symbol '+(s.company_slug==='etl'?'blue':'')+'" aria-hidden="true">'+escape(symbol)+'</span><span><strong>'+escape(s.name)+'</strong><small>'+escape(s.companyName||s.company_name||'Company station')+'</small><small class="url">'+escape(s.description||s.slug)+'</small></span><span class="station-arrow" aria-hidden="true">↗</span></button>';
      const star=key===null?'':'<button type="button" class="station-favorite" data-favorite="'+escape(key)+'" aria-pressed="'+String(favorite)+'" aria-label="'+escape(tx('favoriteStation')+': '+(s.name||s.slug))+'">'+(favorite?'★':'☆')+'</button>';
      const jump=active&&selectable?'<button type="button" class="station-open-player" data-player-selection="'+escape(scope)+'" aria-label="'+escape(tx('openPlayer')+': '+(s.name||s.slug))+'">'+escape(tx('openPlayer'))+'</button>':'';
      return '<div class="station-entry'+(jump?' has-player-jump':'')+'">'+card+star+jump+'</div>';
    }).join('');
    // Avoid discarding focused controls on an unchanged catalog poll.
    let statusVisible;
    if(lastCardMarkup!==markup){
      const active=document.activeElement,inside=Boolean(active&&box.contains?.(active));
      const slug=inside?active.dataset?.slug:undefined,scope=inside?active.dataset?.selection:undefined,key=inside?active.dataset?.favorite:undefined,jump=inside?active.dataset?.playerSelection:undefined;
      box.innerHTML=markup;lastCardMarkup=markup;
      if(inside){
        const replacement=Array.from(box.querySelectorAll?.('[data-slug],[data-favorite],[data-player-selection]')??[]).find(node=>
          (slug!==undefined&&scope&&node.dataset.slug===slug&&node.dataset.selection===scope&&uniqueCatalogStation(slug))||(key!==undefined&&node.dataset.favorite===key)||(jump!==undefined&&node.dataset.playerSelection===jump&&selectedCatalogStation()===selected&&selectionIdentity(selected)===jump));
        if(jump===undefined)(replacement||$('stationSearch'))?.focus?.({preventScroll:true});
        else{
          // New navigation action: a late poll cannot reclaim focus from a
          // retired/hidden page or a control focused during DOM replacement.
          const target=replacement||$('stationSearch'),focused=document.activeElement;
          if(shareLinkForeground()&&(!focused||focused===active||focused===document.body)&&
             target?.isConnected&&!target.hidden&&!target.disabled&&target.getClientRects().length>0&&
             (replacement||!$('stationFilters')?.hidden))target.focus({preventScroll:true});
        }
      }
    }
    else if(typeof querySnapshot==='string'&&querySnapshot.trim()&&$('stationSearch')?.value===querySnapshot)statusVisible=visible;
    renderCatalogStatus(favoriteCatalog,statusVisible,querySnapshot);
    renderFavoritesManager(favoriteCatalog);
  }
  function renderCatalogStatus(favoriteCatalog,visible,querySnapshot){
    const status=$('stationCatalogStatus'),key={loading:'catalogLoading',empty:'catalogEmpty',failed:'catalogFailed',demo:'catalogDemo',stale:'catalogStale'}[catalogState];
    const message=hintStatus?tx(hintStatus):key?tx(key):'';
    // Reuse only the no-rewrite path, before any synchronous DOM write.
    if(status.textContent!==message){status.textContent=message;visible=undefined;}
    if(visible===undefined||$('stationSearch')?.value!==querySnapshot)visible=visibleStations(favoriteCatalog);
    const count=$('stationCount');
    const countText=stations.length?stationCountLabel(visible.length):'';
    if(count.textContent!==countText)count.textContent=countText;
    const filterStatus=$('stationFilterStatus');
    if(filterStatus){
      const noMatch=stations.length&&!visible.length?tx($('favoritesOnly')?.checked?'noFavorites':'noMatches'):'';
      const message=[noMatch,favoriteWarningText()].filter(Boolean).join(' ');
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
    // Both readiness and the exact fulfilled play may arrive in either order.
    confirmedRadioAttempt=attempt;reconnectAttempts=0;return true;
  }
  function suspendRadioConfirmation(){
    confirmedRadioAttempt=null;pauseAnnouncementPlayback();updatePlayerState();
  }
  // Presentation only: a fulfilled play can later buffer without pausing.
  // Keep the exact bound attempt and source; do not alter transport/retries.
  function activeAnnouncement(requireReady=true){
    const audio=$('announcementAudio'),item=currentAnnouncement;
    return selected&&wantsPlayback&&autoAnnouncementsEnabled()&&navigator.onLine&&radioIsConfirmed()&&
      item?.activeAttempt===announcementPlaybackAttempt&&item.confirmedAttempt===announcementPlaybackAttempt&&
      audio.src&&audio.src===item.boundSource&&!audio.paused&&!audio.ended&&!audio.error&&
      (!requireReady||audio.readyState>=3)?item:null;
  }
  function syncMediaSession(){
    if(!('mediaSession' in navigator))return;
    const session=navigator.mediaSession,audio=$('radioAudio'),announcement=activeAnnouncement();
    try{
      session.metadata=selected&&typeof MediaMetadata==='function'
        ?new MediaMetadata({title:announcement?(announcement['title_'+lang]||announcement.title_en||announcement.title_ru||announcement.title_tg||'WAYLINE RADIO'):(selected.name||'WAYLINE RADIO'),artist:selected.companyName||selected.company_name||'WAYLINE RADIO',album:announcement?'WAYLINE RADIO · '+tx('announcementAlbum'):'WAYLINE RADIO'})
        :null;
    }catch{}
    try{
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
    // A managed stream may be unavailable despite retained Play intent. A
    // failed/stale catalog or missing Boolean is not a fresh offline report.
    // Preserve transport admission and controls; only project what is known.
    const managedStatus=managed?(catalogState==='ready'?(managedLive?'streamReady':selected.is_live===false?'streamNotReportedLive':'streamAvailabilityUnknown'):'streamAvailabilityUnknown'):null;
    const waitingForManaged=wantsPlayback&&managed&&!managedLive;
    const waitingStatus=managedStatus==='streamNotReportedLive'?'streamWaitingForLive':'streamWaitingForAvailability';
    const chipStatus=playing?tx('streamPlaying'):managed&&managedStatus!=='streamReady'?tx(managedStatus):audio.error&&!playbackFailureKey?tx('streamPlaybackInterrupted'):wantsPlayback&&!playbackFailureKey&&navigator.onLine&&reconnectTimer===null?tx('streamBuffering'):external?tx('streamConfigured'):managed?tx(managedStatus):tx('streamNotConfigured');
    setPlayButtonEnabled(ready);
    const playButton=$('playButton'),playText=wantsPlayback?'Ⅱ':'▶',playLabel=wantsPlayback?tx('pause'):tx('play');
    if(playButton.textContent!==playText)playButton.textContent=playText;
    if(playButton.getAttribute('aria-label')!==playLabel)playButton.setAttribute('aria-label',playLabel);
    setPlayerMessage(playbackFailureKey?tx(playbackFailureKey):wantsPlayback&&!navigator.onLine?tx('deviceOffline'):waitingForManaged&&!playing?tx(waitingStatus):reconnectTimer!==null?tx(reconnectMessageKey()):audio.error?tx(audio.error.code===3?'streamDecodeError':'streamError'):activeAnnouncement()?tx('announcementPlaying'):activeAnnouncement(false)?tx('announcementBuffering'):playing&&autoAnnouncementsEnabled()&&announcementMixBlocked?tx('announcementMixUnavailable'):playing?tx('streamPlaying'):wantsPlayback&&!playbackFailureKey&&navigator.onLine&&reconnectTimer===null?tx('streamBuffering'):external?tx('streamConfigured'):managed?tx(managedStatus):tx('noStream'));
    $('liveChip').classList.toggle('live',(!audio.error||Boolean(playbackFailureKey))&&(playing||managedStatus==='streamReady'));
    $('liveChip').querySelector('span').textContent=chipStatus;
    syncMediaSession();
  }
  function setPlayButtonEnabled(ready){
    const button=$('playButton'),wasFocused=!ready&&!button.disabled&&document.activeElement===button;
    const retiring=wasFocused?{scope:selected,epoch:stationCatalogEpoch,shareEpoch:shareCatalogEpoch}:null;
    let interveningFocus=false;
    const observeFocus=event=>{if(event.target!==button&&event.target!==document.body)interveningFocus=true;};
    if(retiring)document.addEventListener('focusin',observeFocus);
    try{button.disabled=!ready;}finally{if(retiring)document.removeEventListener('focusin',observeFocus);}
    // Disabling the focused Play action may leave a keyboard listener on
    // the document body. Move only an exact retired control to discovery.
    if(retiring&&!interveningFocus&&shareLinkForeground()&&selected===retiring.scope&&stationCatalogEpoch===retiring.epoch&&shareCatalogEpoch===retiring.shareEpoch&&
       $('playButton')===button&&button.disabled&&(document.activeElement===button||document.activeElement===document.body)){
      const search=$('stationSearch');
      if(search?.isConnected&&!search.hidden&&!search.disabled&&!$('stationFilters')?.hidden)search.focus?.();
    }
  }
  function setPlayerMessage(text){
    const status=$('playerMessage');
    if(status.textContent!==text)status.textContent=text;
  }
  function setStation(s){
    replaceMediaActions(false);playbackAttempt+=1;clearReconnect();wantsPlayback=false;reconnectAttempts=0;resetAnnouncementState();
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
    updatePlayerState();replaceMediaActions(true);
    loadAnnouncements();
  }
  function applyLang(){
    document.documentElement.lang=lang;
    document.querySelectorAll('[data-i18n]').forEach(el=>{if(el===$('playerMessage'))return;const k=el.dataset.i18n;const text=tx(k);if(text&&(el!==$('announcementPreferenceStatus')||el.textContent!==text))el.textContent=text;});
    const picker=$('languageSelect');picker.value=lang;
    const languageLabel={en:'Language',ru:'Язык интерфейса',tg:'Забони интерфейс'}[lang]||'Language';
    if(picker.getAttribute?.('aria-label')!==languageLabel)picker.setAttribute?.('aria-label',languageLabel);
    if(!selected)setPlayerMessage(tx('chooseStation'));
    if(selected){
      $('stationName').textContent=(selected.name||'').toUpperCase();
      $('trackName').textContent=selected.name||tx('chooseStation');
      $('trackArtist').textContent=selected.description||tx('streamStatus');
      updatePlayerState();
    }
    renderCards();
  }
  function clearStation(){replaceMediaActions(false);playbackAttempt+=1;clearReconnect();wantsPlayback=false;reconnectAttempts=0;resetAnnouncementState();selected=null;syncMediaSession();shownStationLink=null;playbackFailureKey=null;const audio=$('radioAudio');audio.pause();audio.removeAttribute('src');audio.load();$('stationName').textContent=tx('chooseStation').toUpperCase();setPlayButtonEnabled(false);$('playButton').textContent='▶';$('playButton').setAttribute('aria-label',tx('play'));setPlayerMessage(tx('chooseStation'));$('trackName').textContent=tx('chooseStation');$('trackArtist').textContent=tx('streamStatus');$('liveChip').classList.remove('live');$('liveChip').querySelector('span').textContent=tx('streamNotConfigured');renderCards();loadAnnouncements();}
  async function loadStations(){
    if(stationRequestInFlight)return;
    stationRequestInFlight=true;
    const epoch=stationCatalogEpoch,shareRequestEpoch=shareCatalogEpoch,shareRequestForeground=shareLinkForeground();
    try{
      let apiAvailable=false,linkEntry=null;
      try{
        const r=await fetch('/api/v1/public/stations',{cache:'no-store',redirect:'error',headers:{accept:'application/json'},signal:AbortSignal.timeout(10000)});
        if(r.ok){const d=await r.json();if(epoch!==stationCatalogEpoch)return;if((stationHint?validLinkedCatalog(d.stations):renderableStationCatalog(d.stations))){stations=d.stations;apiAvailable=true;linkEntry=stationLinkEntryFromResponse(r,window.location?.origin);}}else await cancelResponseBody(r);
      }catch{}
      if(epoch!==stationCatalogEpoch)return;
      if(stationHint&&(!apiAvailable||linkNetworkOffline())){denyLinkedCatalog();return;}
      shareCatalogVerified=shareRequestEpoch===shareCatalogEpoch&&shareRequestForeground&&shareLinkForeground()&&apiAvailable&&!!linkEntry&&validLinkedCatalog(stations)&&!linkNetworkOffline();
      shareLinkEntry=shareCatalogVerified?linkEntry:null;
      if(apiAvailable)catalogState=stations.length?'ready':'empty';
      else{
        const demo=localStations();stations=renderableStationCatalog(demo)?demo:[];
        catalogState=stations.length?'demo':'failed';
      }
      if(stationHint){resolveStationHint();return;}
      const first=uniqueCatalogStation(stations[0]?.slug);
      if(first)setStation(first);else clearStation();
    }finally{
      stationRequestInFlight=false;
      if((epoch!==stationCatalogEpoch||(shareRequestEpoch!==shareCatalogEpoch||!shareRequestForeground)&&shareLinkForeground())&&!linkNetworkOffline())void refreshStationStatus();
    }
  }
  // A capture-phase update can replace a button while its old click still
  // bubbles along the original event path. Never reinterpret that detached
  // action against a newer rendering, even when the canonical key matches.
  function currentListenerButton(container,button){
    return !!(button&&button.isConnected&&!button.disabled&&container?.contains(button));
  }
  $('stationCards').addEventListener('click',e=>{
    const jump=e.target?.closest?.('[data-player-selection]');
    if(jump){
      const current=()=>shareLinkForeground()&&currentListenerButton($('stationCards'),jump)&&selected!==null&&
        selectedCatalogStation()===selected&&jump.dataset.playerSelection===selectionIdentity(selected);
      if(!current())return;
      const play=$('playButton'),target=play.disabled?$('trackName'):play;
      if(target?.isConnected&&!target.hidden&&!target.disabled&&target.getClientRects().length>0&&current())target.focus();
      return;
    }
    const favorite=e.target?.closest?.('[data-favorite]');
    if(favorite){
      if(currentListenerButton($('stationCards'),favorite))toggleFavorite(favorite.dataset.favorite);
      return;
    }
    const b=e.target?.closest?.('[data-slug]');
    if(!currentListenerButton($('stationCards'),b))return;
    const exact=uniqueCatalogStation(b.dataset.slug);
    if(exact&&b.dataset.selection===selectionIdentity(exact)){
      // A pressed ordinary selection is a no-op, not a transport reset.
      // Deliberately choosing a linked station still exits link authority.
      if(!stationHint&&selected===exact)return;
      stationHint=null;hintStatus=null;setStation(exact);
    }
  });
  const backToStations=$('backToStations');
  backToStations.disabled=false;
  backToStations.addEventListener('click',()=>{
    const current=()=>shareLinkForeground()&&backToStations===$('backToStations')&&backToStations.isConnected&&!backToStations.disabled&&!backToStations.hidden;
    if(!current())return;
    const target=$('stationSearch');
    if(target?.isConnected&&!target.hidden&&!target.disabled&&!$('stationFilters')?.hidden&&target.getClientRects().length>0&&current())target.focus();
  });
  function showVerifiedStationLink(){
    const available=currentStationLink();if(!available){renderStationLink();return;}
    shownStationLink=available;renderStationLink();
    const field=$('stationLinkValue');field?.focus?.({preventScroll:true});field?.select?.();
  }
  $('showStationLink')?.addEventListener('click',showVerifiedStationLink);
  loadFavorites();
  window.addEventListener('storage',event=>{
    try{if((event.key===favoriteKey||event.key===null)&&event.storageArea===localStorage)syncFavorites(true);}catch{}
  });
  $('stationSearch')?.addEventListener('input',renderCards);
  $('favoritesOnly')?.addEventListener('change',renderCards);
  if($('stationFilters'))$('stationFilters').hidden=false;
  $('favoriteManagerList')?.addEventListener('click',e=>{
    const remove=e.target?.closest?.('[data-remove-favorite]');
    if(currentListenerButton($('favoriteManagerList'),remove))removeSavedFavorite(remove.dataset.removeFavorite);
  });
  $('clearFavorites')?.addEventListener('click',clearSavedFavorites);
  if($('favoriteManager'))$('favoriteManager').hidden=false;
  function clearReconnect(){
    if(reconnectTimer!==null){window.clearTimeout(reconnectTimer);reconnectTimer=null;}
  }
  function reconnectMessageKey(){return $('radioAudio').error?.code===3?'streamDecodeReconnecting':'streamReconnecting';}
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
    pendingRadioAttempt=attempt;
    try{
      if(!audio.src)audio.src=url;
      confirmedRadioAttempt=null;fulfilledRadioAttempt=null;pauseAnnouncementPlayback();
      try{audio.load();await audio.play();if(attempt!==playbackAttempt)return;fulfilledRadioAttempt=attempt;confirmRadio(attempt);updatePlayerState();void playNextAnnouncement();}
      catch(error){handlePlaybackFailure(error,attempt,true);}
    }finally{if(pendingRadioAttempt===attempt)pendingRadioAttempt=null;}
  }
  function scheduleReconnect(){
    const audio=$('radioAudio');
    if(!wantsPlayback||!playableRadioUrl()||reconnectTimer!==null)return;
    if(!navigator.onLine){setPlayerMessage(tx('deviceOffline'));return;}
    const baseDelay=Math.min(60000,1000*2**Math.min(reconnectAttempts,6));
    // Spread listeners across the retry window to avoid synchronized reconnect bursts.
    const delay=Math.floor(baseDelay*(0.5+Math.random()*0.5));
    reconnectAttempts+=1;
    setPlayerMessage(tx(reconnectMessageKey()));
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
    pendingRadioAttempt=attempt;
    try{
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
    }finally{if(pendingRadioAttempt===attempt)pendingRadioAttempt=null;}
  }
  function pauseRadio(){
    playbackAttempt+=1;wantsPlayback=false;clearReconnect();pauseAnnouncementPlayback();
    detachRadio();
    updatePlayerState();
  }
  let mediaActionRoute=null;
  function replaceMediaActions(enabled){
    // Retire before any best-effort platform removal. A copied obsolete
    // callback is inert even if the platform rejects removal/registration.
    mediaActionRoute=null;
    if(!('mediaSession' in navigator))return;
    const session=navigator.mediaSession;
    const route=enabled&&sharePageActive&&selected?{}:null;
    const current=()=>route!==null&&mediaActionRoute===route&&sharePageActive&&selected!==null;
    try{session.setActionHandler('play',route?()=>{if(current())void playRadio();}:null);}catch{}
    try{session.setActionHandler('pause',route?()=>{if(current())pauseRadio();}:null);}catch{}
    mediaActionRoute=route;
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
  window.addEventListener('pagehide',()=>{sharePageActive=false;replaceMediaActions(false);invalidateShareCatalog();retireManualAnnouncementPage();});
  window.addEventListener('pageshow',()=>{if(!document.hidden)syncFavorites();if(!sharePageActive){sharePageActive=true;invalidateShareCatalog();restoreManualAnnouncementPage();replaceMediaActions(true);if(shareLinkForeground()&&!linkNetworkOffline())void refreshStationStatus();}});
  window.addEventListener('online',()=>{renderStationLink();if(stationHint){stationCatalogEpoch++;denyLinkedCatalog();void refreshStationStatus();return;}if(wantsPlayback){if(reconnectTimer===null&&pendingRadioAttempt!==playbackAttempt&&!radioIsConfirmed()){reconnectAttempts=0;scheduleReconnect();}updatePlayerState();}void refreshStationStatus();void loadAnnouncements();void playNextAnnouncement();});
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
    if(selected&&(selected.streamUrl||selected.stream_url||'').startsWith('/stream/'))updatePlayerState();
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
      if(!(stationHint?validLinkedCatalog(data.stations):renderableStationCatalog(data.stations))){markCatalogUnavailable();return;}
      stations=data.stations;
      const linkEntry=stationLinkEntryFromResponse(response,window.location?.origin);
      shareCatalogVerified=shareRequestEpoch===shareCatalogEpoch&&shareRequestForeground&&shareLinkForeground()&&!!linkEntry&&validLinkedCatalog(stations)&&!linkNetworkOffline();
      shareLinkEntry=shareCatalogVerified?linkEntry:null;
      catalogState=stations.length?'ready':'empty';
      if(stationHint&&resolveStationHint())return;
      if(selected){
        const current=stationHint?linkedStation():selectedCatalogStation();
        if(!current){clearStation();return;}
        const previousUrl=selected.streamUrl||selected.stream_url||'',url=current.streamUrl||current.stream_url||'',wasManagedLive=selected.is_live===true;
        if(previousUrl!==url){setStation(current);return;}
        const companyWitnessChanged=selected.company_id!==current.company_id||selected.companyId!==current.companyId;
        selected=current;
        if(companyWitnessChanged)void loadAnnouncements(true);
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
  function announcementScope(){
    const alias=(snake,camel)=>{
      const value=snake??camel;
      return typeof value==='string'&&value.length>0&&(snake==null||camel==null||snake===camel)?value:'';
    };
    const company=alias(selected?.company_slug,selected?.companySlug),id=alias(selected?.company_id,selected?.companyId);
    if(!company||typeof selected?.slug!=='string'||!selected.slug||
       ((selected.company_id!=null||selected.companyId!=null)&&!id))return null;
    return JSON.stringify([company,id,selected.slug,lang]);
  }
  function announcementEligibleNow(item){
    return !!item&&item.queuedScope!==null&&item.queuedScope===announcementScope()&&
      announcementSessionStartedAt!==null&&selectAnnouncementCandidates([item],{language:lang,sessionStartedAt:announcementSessionStartedAt,now:Date.now(),limit:1})[0]===item;
  }
  function discardQueuedAnnouncement(item){
    const index=announcementQueue.indexOf(item);
    if(index>=0)announcementQueue.splice(index,1);
    if(!announcementQueue.some(other=>other.id===item.id))announcementQueuedIds.delete(item.id);
    clearAnnouncementRetry();
    if(currentAnnouncement===item){
      // Revoke before potentially reentrant media cleanup. Uncertain cleanup
      // blocks subsequent automatic attachment in this station session.
      announcementPlaybackAttempt++;currentAnnouncement=null;
      const audio=$('announcementAudio');
      for(const cleanup of [()=>audio.pause(),()=>audio.removeAttribute('src'),()=>audio.load()]){
        try{cleanup();}catch{announcementMixBlocked=true;}
      }
      restoreMusicVolume();updatePlayerState();
    }
  }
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
    if(!announcementEligibleNow(item)){discardQueuedAnnouncement(item);window.setTimeout(()=>void playNextAnnouncement(),0);return false;}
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
    if(!announcementEligibleNow(item)){discardQueuedAnnouncement(item);window.setTimeout(()=>void playNextAnnouncement(),0);return;}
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
      const item=currentAnnouncement;
      if(!announcementEligibleNow(item)){discardQueuedAnnouncement(item);if(!announcementMixBlocked)void playNextAnnouncement();return;}
      const attempt=++announcementPlaybackAttempt;
      item.activeAttempt=attempt;
      if(!audio.src||audio.src!==item.boundSource){retryAnnouncement(item);return;}
      if(!duckMusicVolume(music)){blockAnnouncementMix();return;}
      try{
        if(attempt!==announcementPlaybackAttempt||currentAnnouncement!==item||!radioIsConfirmed()||!autoAnnouncementsEnabled()||announcementMixBlocked)return;
        if(!announcementEligibleNow(item)){discardQueuedAnnouncement(item);window.setTimeout(()=>void playNextAnnouncement(),0);return;}
        await audio.play();
        if(!announcementPlayIsCurrent(attempt,item,audio))return;
        item.confirmedAttempt=attempt;
        if(audio.ended===true)completeAnnouncement();else updatePlayerState();
      }catch{
        if(attempt===announcementPlaybackAttempt&&currentAnnouncement===item)retryAnnouncement(item);
      }
      return;
    }
    while(announcementQueue.length&&!announcementEligibleNow(announcementQueue[0]))discardQueuedAnnouncement(announcementQueue[0]);
    const item=announcementQueue[0];
    if(!item)return;
    if(item.retryAt>Date.now()){
      if(announcementRetryTimer===null)announcementRetryTimer=window.setTimeout(()=>{
        announcementRetryTimer=null;item.retrying=false;void playNextAnnouncement();
      },item.retryAt-Date.now());
      return;
    }
    if(!duckMusicVolume(music)){blockAnnouncementMix();return;}
    if(currentAnnouncement||announcementQueue[0]!==item||!radioIsConfirmed()||!autoAnnouncementsEnabled()||announcementMixBlocked){if(!currentAnnouncement)restoreMusicVolume();return;}
    if(!announcementEligibleNow(item)){discardQueuedAnnouncement(item);restoreMusicVolume();window.setTimeout(()=>void playNextAnnouncement(),0);return;}
    item.retrying=false;currentAnnouncement=item;
    const attempt=++announcementPlaybackAttempt;
    item.activeAttempt=attempt;
    audio.src='/api/v1/public/announcements/'+encodeURIComponent(item.id)+'/audio/'+lang;
    item.boundSource=audio.src;
    audio.load();
    try{
      if(attempt!==announcementPlaybackAttempt||currentAnnouncement!==item||!radioIsConfirmed()||!autoAnnouncementsEnabled()||announcementMixBlocked)return;
      if(!announcementEligibleNow(item)){discardQueuedAnnouncement(item);window.setTimeout(()=>void playNextAnnouncement(),0);return;}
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
  let announcementListMarkup='',announcementListScope=null,announcementListEntries=[],announcementPageActive=true;
  function detachManualAnnouncements(container){
    for(const audio of container.querySelectorAll?.('audio')||[]){
      try{audio.pause();}catch{}
      try{audio.removeAttribute('src');}catch{}
      try{audio.load();}catch{}
    }
  }
  function clearManualAnnouncementList(){
    const list=$('messageList');
    $('publicAnnouncements').classList.add('hidden');
    detachManualAnnouncements(list);
    if(announcementListMarkup||list.children.length)list.innerHTML='';
    announcementListMarkup='';announcementListScope=null;announcementListEntries=[];
  }
  function retireManualAnnouncementPage(){
    if(!announcementPageActive)return;
    announcementPageActive=false;announcementRequestSequence++;
    clearManualAnnouncementList();
  }
  function restoreManualAnnouncementPage(){
    if(announcementPageActive)return;
    announcementPageActive=true;
    // A restored page requests idle manual text/controls, never a new queue.
    if(selected)return loadAnnouncements(true);
  }
  async function loadAnnouncements(manualOnly=false){
    if(!announcementPageActive)return;
    const requestSequence=++announcementRequestSequence,queuedScope=announcementScope();
    const scopedAlias=(snake,camel)=>{
      const value=snake??camel;
      return typeof value==='string'&&value.length>0&&(snake==null||camel==null||snake===camel)?value:'';
    };
    const companySlug=scopedAlias(selected?.company_slug,selected?.companySlug);
    const companyId=scopedAlias(selected?.company_id,selected?.companyId);
    const selectedIdDeclared=selected?.company_id!=null||selected?.companyId!=null;
    // The public API currently omits database IDs. If a response explicitly
    // declares one, require coherent aliases and honor any known selection ID.
    function declaredCompanyId(row){
      const snake=Object.hasOwn(row,'company_id'),camel=Object.hasOwn(row,'companyId');
      if(!snake&&!camel)return {id:null};
      const value=snake?row.company_id:row.companyId;
      return typeof value==='string'&&value.length>0&&(!snake||!camel||row.companyId===value)?{id:value}:null;
    }
    function exactFeedCompany(row){
      if(!row||typeof row!=='object'||Array.isArray(row)||
         !Object.hasOwn(row,'company_slug')||row.company_slug!==companySlug||
         (Object.hasOwn(row,'companySlug')&&row.companySlug!==companySlug))return false;
      const evidence=declaredCompanyId(row);
      return evidence!==null&&(!companyId||evidence.id===null||evidence.id===companyId);
    }
    const list=$('messageList'), section=$('publicAnnouncements');
    if(!companySlug){
      clearManualAnnouncementList();
      return;
    }
    if(queuedScope===null||queuedScope!==announcementListScope){
      clearManualAnnouncementList();announcementListScope=queuedScope;
    }
    if(queuedScope===null)return;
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
    // The server always supplies company_slug. Both ordinary and linked
    // selections reject foreign, absent or contradictory company evidence
    // before rendering or offering an announcement to the auto-play queue.
    if(apiAvailable)announcements=announcements.filter(exactFeedCompany);
    if(!apiAvailable&&!stationHint){
      try{
        const raw=JSON.parse(localStorage.getItem(KEY));
        const companies=Array.isArray(raw?.companies)?raw.companies:[];
        const matches=companies.filter(c=>c?.slug===companySlug);
        const local=matches.length===1?matches[0]:null;
        if(local&&typeof local.id==='string'&&local.id&&companies.filter(c=>c?.id===local.id).length===1&&
          (!selectedIdDeclared||companyId===local.id)){
          announcements=(Array.isArray(raw?.announcements)?raw.announcements:[]).filter(a=>a&&
            scopedAlias(a.company_id,a.companyId)===local.id&&
            (!Object.hasOwn(a,'company_slug')||a.company_slug===companySlug)&&
            (!Object.hasOwn(a,'companySlug')||a.companySlug===companySlug)&&
            ['approved','scheduled','published'].includes(a.status)&&(!a.scheduled_at||new Date(a.scheduled_at).getTime()<=Date.now()));
        }
      }catch{}
    }
    // A station switch or language change can start a newer request while this
    // one is waiting on the network. Never paint another company's messages.
    if(!announcementPageActive||requestSequence!==announcementRequestSequence||
      companySlug!==scopedAlias(selected?.company_slug,selected?.companySlug)||queuedScope!==announcementScope())return;
    if(!manualOnly&&apiAvailable&&queuedScope!==null&&queuedScope===announcementScope()&&wantsPlayback&&announcementSessionStartedAt!==null&&autoAnnouncementsEnabled()&&!announcementMixBlocked){
      const seenIds=new Set([...announcementPlayedIds,...announcementQueuedIds]);
      const candidates=selectAnnouncementCandidates(announcements,{language:lang,sessionStartedAt:announcementSessionStartedAt,now:Date.now(),seenIds,limit:20});
      for(const item of candidates){announcementQueue.push({...item,queuedScope,attempts:0,retryAt:0,retrying:false});announcementQueuedIds.add(item.id);}
      void playNextAnnouncement();
    }
    // The public API filters publication/expiry; also reject an explicitly
    // expired or malformed deadline at render time (a response can arrive late).
    function manualUtc(value){
      if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value))return NaN;
      const time=Date.parse(value);
      return Number.isFinite(time)&&new Date(time).toISOString()===(value.length===20?value.slice(0,-1)+'.000Z':value)?time:NaN;
    }
    function manualPublicationAllows(a,now){
      return (a.expires_at==null||manualUtc(a.expires_at)>now)&&
        (!apiAvailable||a.scheduled_at==null||manualUtc(a.scheduled_at)<=now);
    }
    const idCounts=new Map(),renderNow=Date.now();
    for(const a of announcements)if(typeof a.id==='string'&&a.id)idCounts.set(a.id,(idCounts.get(a.id)||0)+1);
    const entries=announcements.filter(a=>manualPublicationAllows(a,renderNow)).slice(0,8).map(a=>{
        const audioLanguages=Array.isArray(a.audio_languages)?a.audio_languages:[];
        const unique=typeof a.id==='string'&&a.id&&idCounts.get(a.id)===1;
        const audio=apiAvailable&&unique&&audioLanguages.includes(lang)?'<audio controls preload="none" aria-label="'+escape(tx('listenAudio'))+'" src="/api/v1/public/announcements/'+encodeURIComponent(a.id)+'/audio/'+lang+'"></audio>':'';
        const field=key=>{
          for(const locale of [lang,'en','ru','tg']){
            if(!['en','ru','tg'].includes(locale))continue;
            const value=a[key+'_'+locale];
            if(value)return {value,attr:' lang="'+locale+'"'};
          }
          return {value:'',attr:''};
        };
        const title=field('title'),body=field('body');
        const markup='<article class="message-card"><strong'+title.attr+'>'+escape(title.value)+'</strong><p'+body.attr+'>'+escape(body.value)+'</p><small>'+escape(a.company_name||'')+'</small>'+audio+'</article>';
        // Exact row/render evidence, including publication/version hints that
        // may change even when the generated audio URL and visible text don't.
        const companyEvidence=apiAvailable?declaredCompanyId(a)?.id:scopedAlias(a.company_id,a.companyId);
        const key=unique?JSON.stringify([queuedScope,apiAvailable,a.id,companyEvidence,a.expires_at??null,a.scheduled_at??null,a.published_at??null,a.created_at??null,markup]):null;
        return {markup,key};
    });
    const markup=entries.map(entry=>entry.markup).join('');
    // Keep only exact unchanged nodes at their existing positions. Moving a
    // media node may reset its playback in some browsers; changed, reordered,
    // removed or ambiguous rows are explicitly stopped before replacement.
    const prior=announcementListEntries,children=Array.from(list.children);
    if(children.length!==prior.length||!prior.length){
      if(markup!==announcementListMarkup||children.length!==prior.length){detachManualAnnouncements(list);list.innerHTML=markup;}
    }else{
      for(let i=0;i<children.length;i++){
        const child=children[i],entry=entries[i];
        if(entry&&entry.key!==null&&entry.key===prior[i].key&&prior[i].node===child)continue;
        detachManualAnnouncements(child);
        if(entry)child.outerHTML=entry.markup;else child.remove();
      }
      for(let i=children.length;i<entries.length;i++)list.insertAdjacentHTML('beforeend',entries[i].markup);
    }
    announcementListMarkup=markup;announcementListEntries=entries.map((entry,i)=>({...entry,node:list.children[i]}));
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
  for(const event of ['playing','pause','waiting','stalled']){
    $('announcementAudio').addEventListener(event,()=>{
      const item=currentAnnouncement;
      if(item?.activeAttempt===announcementPlaybackAttempt&&item.confirmedAttempt===announcementPlaybackAttempt)updatePlayerState();
    });
  }
  const announcementAutoPlay=$('announcementAutoPlay');
  if(announcementAutoPlay){
    let storedPreference=null,preferenceUnavailable=false;
    try{
      storedPreference=localStorage.getItem('wayline-announcement-autoplay');
      preferenceUnavailable=storedPreference!==null&&storedPreference!=='true'&&storedPreference!=='false';
    }catch{preferenceUnavailable=true;}
    announcementAutoPlay.checked=storedPreference!=='false';
    if(preferenceUnavailable){
      const status=$('announcementPreferenceStatus');
      if(status){
        status.dataset.i18n='announcementPreferenceUnknown';
        const text=tx('announcementPreferenceUnknown');
        if(status.textContent!==text)status.textContent=text;
      }
    }
    announcementAutoPlay.addEventListener('change',()=>{
      const saved=storageSet('wayline-announcement-autoplay',announcementAutoPlay.checked?'true':'false');
      const status=$('announcementPreferenceStatus');
      if(status){
        if(saved)status.removeAttribute('data-i18n');
        else status.dataset.i18n='announcementPreferenceUnsaved';
        const text=saved?'':tx('announcementPreferenceUnsaved');
        if(status.textContent!==text)status.textContent=text;
      }
      if(announcementAutoPlay.checked){updatePlayerState();void playNextAnnouncement();}
      else {pauseAnnouncementPlayback();updatePlayerState();}
    });
  }
  if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));
  applyLang();loadStations();window.setInterval(()=>{if(!document.hidden)refreshStationStatus();},15000);window.setInterval(()=>{if(!document.hidden)loadAnnouncements();},60000);document.addEventListener('visibilitychange',()=>{if(document.hidden)invalidateShareCatalog();else{syncFavorites();refreshStationStatus();loadAnnouncements();}});
})();
