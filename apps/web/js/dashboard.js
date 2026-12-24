(() => {
'use strict';
if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));
const KEY='wayline-radio:workspace:v2',SESSION='wayline-radio:api-session:v1', $=id=>document.getElementById(id);
function storageGet(name,key){try{return window[name].getItem(key);}catch{return null;}}
function storageSet(name,key,value){try{window[name].setItem(key,value);return true;}catch{return false;}}
function storageRemove(name,key){try{window[name].removeItem(key);}catch{}}
const dict={
en:{analyticsSelectedStation:'Selected station',analyticsStationUnavailable:'The selected station is not in these results. Choose another station or All stations.',analyticsLoading:'Loading analytics…',analyticsFailed:'Could not load analytics.',analyticsRefreshFailed:'Could not refresh analytics. Showing the last loaded results.',analyticsRetry:'Retry analytics',workspace:'WORKSPACE',dailyTrend:'Daily listening trend',day:'Day',published:'Published',ttsAudioReady:'Audio ready',ttsAudioPending:'Audio generation pending',ttsAudioRetry:'Retry scheduled',ttsAudioError:'Audio generation failed',ttsAudioMissing:'Audio not generated',ttsLanguages:'Languages',ttsAttempts:'Attempts',apiDatabase:'API / database',streamingEngine:'Streaming engine',collectorWorker:'Collector worker',broadcasterWorker:'Broadcaster worker',workerStale:'Heartbeat stale',workerMissing:'No heartbeat',ready:'Ready',unavailable:'Unavailable',connectApi:'Connect API',lastChecked:'Last checked',neverChecked:'Not checked yet',sourceError:'Collector error',sourceHealthy:'Healthy',sourceStale:'Stale',sourceNeverChecked:'Not checked',allStations:'All stations',averageSession:'Average connection',last7Days:'Last 7 days',last14Days:'Last 14 days',last30Days:'Last 30 days',exportCsv:'Export CSV',analytics:'Audience analytics',analyticsDesc:'Recorded stream connections and connection duration for the selected company, not unique listeners.',sessions:'Connections',activeListeners:'Active connections',listeningTime:'Connection time',sessions24h:'Last 24 hours',analyticsConnect:'Connect the API to view audience analytics.',noAnalytics:'No completed listener sessions in this period.',overview:'Overview',companies:'Companies',stations:'Stations',library:'Music library',information:'Information intake',announcements:'Announcements',priority:'Priority',setPriority:'Set priority',expiry:'Expires',setExpiry:'Set expiry',expiryPrompt:'Expiry (ISO-8601 with timezone; blank clears):',expiryUpdated:'Announcement expiry updated.',invalidExpiry:'Enter a future ISO-8601 timestamp with timezone.',priorityPrompt:'Priority (0 normal, 5 highest):',priorityUpdated:'Announcement priority updated.',invalidPriority:'Priority must be an integer from 0 to 5.',rights:'Rights & licensing',listener:'Listener app',localMode:'LOCAL DEMO MODE',localDesc:'Changes stay in this browser',networkOverview:'NETWORK OVERVIEW',radioOperations:'Radio operations',overviewDesc:'A clear view of your company radio network.',addCompany:'Add company',registeredCompanies:'Registered companies',configuredStations:'Configured stations',musicTracks:'Music tracks',rightsChecked:'Rights-controlled library',pendingItems:'Pending items',reviewBeforeAir:'Review before broadcast',companyStations:'Company stations',separateStations:'Separate radio environments',viewAll:'View all →',broadcastReadiness:'Broadcast readiness',basedOnConfig:'Based on current configuration',safetyFirst:'Rights first',musicBlocked:'Unverified music is blocked',rightsNote:'A track needs valid proof plus commercial and internet-streaming permission before broadcast.',honestDemo:'Environment status',demoNote:'Local demo data stays in this browser. Connect the API for shared company data.',companiesDesc:'Create and manage separate company environments.',stationsDesc:'Configure each company public audio stream.',station:'Station',company:'Company',status:'Status',libraryDesc:'Every track must carry rights metadata before broadcast.',addTrack:'Add track',track:'Track',artist:'Artist',category:'Category',license:'License',broadcast:'Broadcast',rightsDisclaimer:'Rights status is an administrative record, not legal certification.',informationDesc:'RSS/Atom collection feeds a review queue; nothing goes on air automatically.',addSource:'Add source',sources:'Configured sources',reviewQueue:'Review queue',reviewDesc:'Approve or reject collected information.',announcementsDesc:'Prepare company messages in all three languages. The listener PWA can play TTS overlays; direct Icecast stays music-only.',createAnnouncement:'Create announcement',threeLanguagesRequired:'Three language versions required',announcementRule:'Tajik, Russian and English must all be complete before approval.',announcementApproved:'Announcement approved. The listener PWA can auto-play its TTS overlay when audio is ready; direct Icecast streams remain music-only.',rightsPageDesc:'Review ownership and permitted-use records.',requiredMetadata:'Required track metadata',meta1:'Artist, composer and rights holder',meta2:'License type and original source',meta3:'Evidence or written permission',meta4:'Commercial broadcast permission',meta5:'Internet streaming permission',meta6:'Territory and expiry date',eligibilityRule:'Broadcast eligibility rule',eligibilityDesc:'A track is eligible only when every required rights flag is confirmed and the license is still valid.',noLegalGuarantee:'The platform cannot independently certify a license or its territory.',blockedTracks:'Tracks not cleared for broadcast',reason:'Reason',uploadAudio:'Upload audio',retryTts:'Retry audio',ttsRetryQueued:'Audio retry queued.',activity:'Activity log',activityDesc:'Review company-scoped administrative and worker actions.',loadMore:'Load more',noActivity:'No company activity recorded yet.',team:'Team & access',teamDesc:'Manage company members and secure invitations.',inviteMember:'Invite member',members:'Company members',invitations:'Pending invitations',manualInviteDelivery:'Invitation delivery is manual',manualInviteDeliveryDesc:'Create a one-time link, copy it and send it through your trusted channel. Links expire after seven days.',inviteEmailPrompt:'Email address to invite:',inviteRolePrompt:'Role: viewer or editor (platform administrators may also choose company_admin):',inviteCreated:'Invitation created. Send the copied link to the invited person.',inviteLinkCopied:'Invitation link copied.',inviteLinkCopyFallback:'Copy this invitation link:',noMembers:'No company members found.',noInvitations:'No pending invitations.',memberRole:'Role',changeMemberRole:'Change role',removeMember:'Remove member',revokeInvitation:'Revoke invitation',confirmRemoveMember:'Remove this person from the company?',confirmRevokeInvitation:'Revoke this invitation?',memberRemoved:'Company access removed.',invitationRevoked:'Invitation revoked.',memberRolePrompt:'New role (viewer or editor; platform administrators may also choose company_admin):'},
ru:{analyticsSelectedStation:'Выбранная станция',analyticsStationUnavailable:'Выбранной станции нет в этих результатах. Выберите другую станцию или «Все станции».',analyticsLoading:'Загрузка аналитики…',analyticsFailed:'Не удалось загрузить аналитику.',analyticsRefreshFailed:'Не удалось обновить аналитику. Показаны последние загруженные данные.',analyticsRetry:'Повторить загрузку',workspace:'РАБОЧАЯ ОБЛАСТЬ',dailyTrend:'Ежедневная статистика прослушивания',day:'День',published:'Опубликовано',ttsAudioReady:'Аудио готово',ttsAudioPending:'Ожидается генерация аудио',ttsAudioRetry:'Повтор запланирован',ttsAudioError:'Ошибка генерации аудио',ttsAudioMissing:'Аудио не создано',ttsLanguages:'Языки',ttsAttempts:'Попытки',apiDatabase:'API / база данных',streamingEngine:'Потоковый сервер',collectorWorker:'Сборщик данных',broadcasterWorker:'Вещательный модуль',workerStale:'Сигнал устарел',workerMissing:'Нет сигнала',ready:'Готово',unavailable:'Недоступно',connectApi:'Подключите API',lastChecked:'Последняя проверка',neverChecked:'Ещё не проверялся',sourceError:'Ошибка сборщика',sourceHealthy:'Работает',sourceStale:'Устарел',sourceNeverChecked:'Не проверялся',allStations:'Все станции',averageSession:'Среднее подключение',last7Days:'Последние 7 дней',last14Days:'Последние 14 дней',last30Days:'Последние 30 дней',exportCsv:'Экспорт CSV',analytics:'Аналитика аудитории',analyticsDesc:'Подключения к потоку и их длительность для выбранной компании, а не уникальные слушатели.',sessions:'Подключения',activeListeners:'Активные подключения',listeningTime:'Время подключения',sessions24h:'За 24 часа',analyticsConnect:'Подключите API, чтобы увидеть аналитику аудитории.',noAnalytics:'За этот период завершённых сеансов нет.',overview:'Обзор',companies:'Компании',stations:'Станции',library:'Музыкальная библиотека',information:'Сбор информации',announcements:'Объявления',priority:'Приоритет',setPriority:'Изменить приоритет',expiry:'Истекает',setExpiry:'Срок действия',expiryPrompt:'Срок действия (ISO-8601 с часовым поясом; пусто — снять):',expiryUpdated:'Срок объявления обновлён.',invalidExpiry:'Укажите будущую дату ISO-8601 с часовым поясом.',priorityPrompt:'Приоритет (0 обычный, 5 высший):',priorityUpdated:'Приоритет объявления обновлён.',invalidPriority:'Приоритет должен быть целым числом от 0 до 5.',rights:'Права и лицензии',listener:'Приложение слушателя',localMode:'ЛОКАЛЬНЫЙ ДЕМО-РЕЖИМ',localDesc:'Изменения хранятся в этом браузере',networkOverview:'ОБЗОР СЕТИ',radioOperations:'Работа радиосети',overviewDesc:'Обзор радиосети вашей компании.',addCompany:'Добавить компанию',registeredCompanies:'Зарегистрированные компании',configuredStations:'Настроенные станции',musicTracks:'Музыкальные треки',rightsChecked:'Библиотека с проверкой прав',pendingItems:'Ожидают проверки',reviewBeforeAir:'Проверить до эфира',companyStations:'Радиостанции компаний',separateStations:'Отдельные радиосреды',viewAll:'Все →',broadcastReadiness:'Готовность к эфиру',basedOnConfig:'По текущей конфигурации',safetyFirst:'Сначала права',musicBlocked:'Непроверенная музыка заблокирована',rightsNote:'Для эфира нужны доказательство прав и разрешения на коммерческое использование и интернет-вещание.',honestDemo:'Статус среды',demoNote:'Демо-данные хранятся в браузере. Подключите API для общей базы компаний.',companiesDesc:'Создание отдельных сред компаний.',stationsDesc:'Настройка публичного аудиопотока компании.',station:'Станция',company:'Компания',status:'Статус',libraryDesc:'У каждого трека должны быть указаны права.',addTrack:'Добавить трек',track:'Трек',artist:'Исполнитель',category:'Категория',license:'Лицензия',broadcast:'Эфир',rightsDisclaimer:'Статус прав — административная запись, а не юридическая сертификация.',informationDesc:'RSS/Atom-источники попадают в очередь проверки; автоматического эфира нет.',addSource:'Добавить источник',sources:'Источники',reviewQueue:'Очередь проверки',reviewDesc:'Одобрите или отклоните собранную информацию.',announcementsDesc:'Готовьте объявления на трёх языках. PWA слушателя воспроизводит TTS поверх музыки; прямой Icecast остаётся музыкальным.',createAnnouncement:'Создать объявление',threeLanguagesRequired:'Нужны три языковые версии',announcementRule:'Для одобрения нужны полные тексты на таджикском, русском и английском.',announcementApproved:'Объявление одобрено. PWA слушателя может автоматически воспроизвести TTS поверх музыки, когда аудио будет готово; прямые потоки Icecast остаются музыкальными.',rightsPageDesc:'Учёт авторства и разрешённого использования.',requiredMetadata:'Обязательные данные трека',meta1:'Исполнитель, композитор и правообладатель',meta2:'Тип лицензии и исходный источник',meta3:'Доказательство или письменное разрешение',meta4:'Разрешение на коммерческое вещание',meta5:'Разрешение на интернет-вещание',meta6:'Территория и срок действия',eligibilityRule:'Условие допуска в эфир',eligibilityDesc:'Все разрешения должны быть подтверждены, а лицензия — действовать.',noLegalGuarantee:'Платформа не может самостоятельно подтвердить лицензию и её территорию.',blockedTracks:'Треки без допуска в эфир',reason:'Причина',uploadAudio:'Загрузить аудио',retryTts:'Повторить аудио',ttsRetryQueued:'Повторная генерация аудио поставлена в очередь.',activity:'Журнал действий',activityDesc:'История административных действий компании и рабочих процессов.',loadMore:'Загрузить ещё',noActivity:'Действий компании пока нет.',team:'Команда и доступ',teamDesc:'Управление участниками компании и приглашениями.',inviteMember:'Пригласить участника',members:'Участники компании',invitations:'Ожидающие приглашения',manualInviteDelivery:'Отправка приглашения вручную',manualInviteDeliveryDesc:'Создайте одноразовую ссылку, скопируйте её и отправьте по доверенному каналу. Ссылка действует семь дней.',inviteEmailPrompt:'Email для приглашения:',inviteRolePrompt:'Роль: viewer или editor (администратор платформы также может выбрать company_admin):',inviteCreated:'Приглашение создано. Отправьте ссылку приглашённому.',inviteLinkCopied:'Ссылка приглашения скопирована.',inviteLinkCopyFallback:'Скопируйте ссылку приглашения:',noMembers:'Участники компании не найдены.',noInvitations:'Нет ожидающих приглашений.',memberRole:'Роль',changeMemberRole:'Изменить роль',removeMember:'Удалить участника',revokeInvitation:'Отозвать приглашение',confirmRemoveMember:'Удалить доступ этого пользователя к компании?',confirmRevokeInvitation:'Отозвать это приглашение?',memberRemoved:'Доступ к компании удалён.',invitationRevoked:'Приглашение отозвано.',memberRolePrompt:'Новая роль (viewer или editor; администратор платформы также может выбрать company_admin):'},
tg:{analyticsSelectedStation:'Истгоҳи интихобшуда',analyticsStationUnavailable:'Истгоҳи интихобшуда дар ин натиҷаҳо нест. Истгоҳи дигар ё «Ҳамаи истгоҳҳо»-ро интихоб кунед.',analyticsLoading:'Омор бор шуда истодааст…',analyticsFailed:'Омор бор нашуд.',analyticsRefreshFailed:'Омор нав нашуд. Натиҷаҳои бори охир нишон дода шудаанд.',analyticsRetry:'Дубора бор кардан',workspace:'ФАЗОИ КОРӢ',dailyTrend:'Омори ҳаррӯзаи гӯшкунӣ',day:'Рӯз',published:'Нашр шуд',ttsAudioReady:'Аудио омода аст',ttsAudioPending:'Сохтани аудио интизор аст',ttsAudioRetry:'Кӯшиши навбатӣ ба нақша гирифта шуд',ttsAudioError:'Хатои сохтани аудио',ttsAudioMissing:'Аудио сохта нашудааст',ttsLanguages:'Забонҳо',ttsAttempts:'Кӯшишҳо',apiDatabase:'API / пойгоҳи додаҳо',streamingEngine:'Сервери пахш',collectorWorker:'Ҷамъоварии маълумот',broadcasterWorker:'Модули пахш',workerStale:'Сигнал кӯҳна аст',workerMissing:'Сигнал нест',ready:'Омода',unavailable:'Дастнорас',connectApi:'API-ро пайваст кунед',lastChecked:'Санҷиши охирин',neverChecked:'Ҳанӯз санҷида нашудааст',sourceError:'Хатои ҷамъоварӣ',sourceHealthy:'Фаъол',sourceStale:'Кӯҳна',sourceNeverChecked:'Санҷида нашудааст',allStations:'Ҳамаи радиоҳо',averageSession:'Давомнокии миёна',last7Days:'7 рӯзи охир',last14Days:'14 рӯзи охир',last30Days:'30 рӯзи охир',exportCsv:'Содироти CSV',analytics:'Таҳлили шунавандагон',analyticsDesc:'Пайвастҳо ба пахши ширкати интихобшуда ва давомнокии онҳо, на шумораи одамони алоҳида.',sessions:'Пайвастҳо',activeListeners:'Пайвастҳои фаъол',listeningTime:'Вақти пайваст',sessions24h:'24 соати охир',analyticsConnect:'Барои дидани таҳлил ба API пайваст шавед.',noAnalytics:'Дар ин давра сеанси анҷомёфта нест.',overview:'Шарҳи умумӣ',companies:'Ширкатҳо',stations:'Радиостансияҳо',library:'Китобхонаи мусиқӣ',information:'Ҷамъоварии маълумот',announcements:'Эълонҳо',priority:'Афзалият',setPriority:'Тағйири афзалият',expiry:'Муҳлат',setExpiry:'Тағйири муҳлат',expiryPrompt:'Муҳлат (ISO-8601 бо минтақаи вақт; холӣ — бекор кардан):',expiryUpdated:'Муҳлати эълон нав шуд.',invalidExpiry:'Санаи ояндаи ISO-8601 бо минтақаи вақт ворид кунед.',priorityPrompt:'Афзалият (0 одӣ, 5 баландтарин):',priorityUpdated:'Афзалияти эълон нав шуд.',invalidPriority:'Афзалият бояд адади бутуни аз 0 то 5 бошад.',rights:'Ҳуқуқ ва литсензия',listener:'Барномаи шунаванда',localMode:'РЕЖИМИ НАМОИШӢ',localDesc:'Тағйирот дар браузер мемонад',networkOverview:'ШАРҲИ ШАБАКА',radioOperations:'Идоракунии радио',overviewDesc:'Вазъи радиои ширкатҳои шумо.',addCompany:'Иловаи ширкат',registeredCompanies:'Ширкатҳои сабтшуда',configuredStations:'Радиостансияҳои танзимшуда',musicTracks:'Сурудҳо',rightsChecked:'Китобхонаи ҳуқуқаш санҷидашуда',pendingItems:'Дар навбати санҷиш',reviewBeforeAir:'Пеш аз эфир санҷед',companyStations:'Радиои ширкатҳо',separateStations:'Муҳити алоҳида барои ҳар ширкат',viewAll:'Ҳамаро бин →',broadcastReadiness:'Омодагӣ ба эфир',basedOnConfig:'Аз рӯи танзимоти ҷорӣ',safetyFirst:'Аввал ҳуқуқ',musicBlocked:'Мусиқии тасдиқнашуда баста аст',rightsNote:'Барои эфир далели ҳуқуқ ва иҷозати истифодаи тиҷоратӣ ва пахши интернетӣ зарур аст.',honestDemo:'Вазъи муҳит',demoNote:'Маълумоти намоишӣ дар браузер мемонад. Барои маълумоти муштарак ба API пайваст шавед.',companiesDesc:'Сохтан ва идора кардани муҳити ширкатҳо.',stationsDesc:'Танзими ҷараёни аудио барои ҳар ширкат.',station:'Радио',company:'Ширкат',status:'Вазъият',libraryDesc:'Пеш аз эфир ҳуқуқи ҳар суруд бояд сабт шавад.',addTrack:'Иловаи суруд',track:'Суруд',artist:'Иҷрокунанда',category:'Категория',license:'Литсензия',broadcast:'Эфир',rightsDisclaimer:'Вазъи ҳуқуқ сабти маъмурӣ аст, на тасдиқи мустақили ҳуқуқӣ.',informationDesc:'Маълумоти RSS/Atom ба навбати санҷиш меояд; худкор пахш намешавад.',addSource:'Иловаи манбаъ',sources:'Манбаъҳои пайвастшуда',reviewQueue:'Навбати санҷиш',reviewDesc:'Маълумоти ҷамъшударо тасдиқ ё рад кунед.',announcementsDesc:'Эълонҳои ширкатро бо се забон омода кунед. PWA-и шунаванда TTS-ро болои мусиқӣ пахш мекунад; Icecast мустақим танҳо мусиқӣ мемонад.',createAnnouncement:'Сохтани эълон',threeLanguagesRequired:'Се забон ҳатмист',announcementRule:'Барои тасдиқ матнҳои тоҷикӣ, русӣ ва англисӣ бояд пур бошанд.',announcementApproved:'Эълон тасдиқ шуд. PWA-и шунаванда баъди омода шудани аудио метавонад TTS-ро болои мусиқӣ худкор пахш кунад; ҷараёни мустақими Icecast танҳо мусиқӣ мемонад.',rightsPageDesc:'Назорати муаллифӣ ва иҷозати истифода.',requiredMetadata:'Маълумоти ҳатмии суруд',meta1:'Иҷрокунанда, оҳангсоз ва соҳиби ҳуқуқ',meta2:'Навъи литсензия ва манбаи аслӣ',meta3:'Далел ё иҷозати хаттӣ',meta4:'Иҷозати пахши тиҷоратӣ',meta5:'Иҷозати пахши интернетӣ',meta6:'Ҳудуди истифода ва муҳлати иҷозат',eligibilityRule:'Шарти иҷозат ба эфир',eligibilityDesc:'Ҳамаи иҷозатҳо бояд тасдиқ шаванд ва литсензия муҳлаташ нагузашта бошад.',noLegalGuarantee:'Система аслияти ҳуҷҷат ё ҳудуди ҳуқуқиро мустақилона тасдиқ карда наметавонад.',blockedTracks:'Сурудҳои ҳанӯз иҷозатнадошта',reason:'Сабаб',uploadAudio:'Боркунии аудио',retryTts:'Аз нав сохтани аудио',ttsRetryQueued:'Сохтани такрории аудио ба навбат гузошта шуд.',activity:'Таърихи амалҳо',activityDesc:'Намоиши амалҳои маъмурӣ ва кори worker-ҳои ширкат.',loadMore:'Бештар нишон деҳ',noActivity:'Ҳоло амали сабтшуда нест.',team:'Даста ва дастрасӣ',teamDesc:'Идоракунии аъзои ширкат ва даъватҳо.',inviteMember:'Даъвати аъзо',members:'Аъзои ширкат',invitations:'Даъватҳои интизор',manualInviteDelivery:'Фиристодани даъват дастӣ аст',manualInviteDeliveryDesc:'Пайванди яккарата созед, нусха бардоред ва тавассути канали боэътимод фиристед. Пайванд 7 рӯз эътибор дорад.',inviteEmailPrompt:'Email барои даъват:',inviteRolePrompt:'Нақш: viewer ё editor (администратори платформа метавонад company_admin интихоб кунад):',inviteCreated:'Даъват сохта шуд. Пайвандро ба шахси даъватшуда фиристед.',inviteLinkCopied:'Пайванди даъват нусха шуд.',inviteLinkCopyFallback:'Пайванди даъватро нусха бардоред:',noMembers:'Аъзои ширкат ёфт нашуд.',noInvitations:'Даъвати интизор нест.',memberRole:'Нақш',changeMemberRole:'Тағйири нақш',removeMember:'Ҳазфи аъзо',revokeInvitation:'Бекор кардани даъват',confirmRemoveMember:'Дастрасии ин шахсро аз ширкат гирем?',confirmRevokeInvitation:'Ин даъватро бекор кунем?',memberRemoved:'Дастрасии ширкат ҳазф шуд.',invitationRevoked:'Даъват бекор шуд.',memberRolePrompt:'Нақши нав (viewer ё editor; администратори платформа метавонад company_admin интихоб кунад):'}
};
Object.assign(dict.en,{
 trackRetryNotice:'The rejected values are filled in for review. Verify the rights document again before confirming.',
 rightsSaveGuidance:'Saving rights details does not grant permission to broadcast.',trackExpiryPrompt:'Expiry date YYYY-MM-DD (blank only if perpetual):',trackExpiryInvalid:'Enter a valid date in YYYY-MM-DD format, or leave it blank only if the license is perpetual.',
 demoTrackUploadUnavailable:'Audio uploads are unavailable in demo mode. Connect the API to upload files.',
 clearTrackFilters:'Clear track filters',tracksEmpty:'This company has no tracks yet.',tracksNoMatches:'No tracks match. Clear the filters to see all tracks.',
 tracksLoading:'Loading tracks for this company…',tracksUnavailable:'Could not load tracks for this company.',
 blockedHidden:'No blocked tracks match these filters. Clear the filters to see them.',blockedNone:'No blocked tracks in this company.'
});
Object.assign(dict.ru,{
 trackRetryNotice:'Отклонённые данные восстановлены для проверки. Перед подтверждением снова проверьте документ о правах.',
 rightsSaveGuidance:'Сохранение сведений о правах не даёт разрешения на вещание.',trackExpiryPrompt:'Срок действия ГГГГ-ММ-ДД (пусто только для бессрочной лицензии):',trackExpiryInvalid:'Введите действительную дату в формате ГГГГ-ММ-ДД или оставьте поле пустым только для бессрочной лицензии.',
 demoTrackUploadUnavailable:'В деморежиме загрузка аудио недоступна. Подключите API, чтобы загружать файлы.',
 clearTrackFilters:'Сбросить фильтры треков',tracksEmpty:'У этой компании пока нет треков.',tracksNoMatches:'Треки не найдены. Сбросьте фильтры, чтобы увидеть весь список.',
 tracksLoading:'Загружаем треки компании…',tracksUnavailable:'Не удалось загрузить треки компании.',
 blockedHidden:'Нет заблокированных треков с этими фильтрами. Сбросьте фильтры, чтобы увидеть их.',blockedNone:'У этой компании нет заблокированных треков.'
});
Object.assign(dict.tg,{
 trackRetryNotice:'Маълумоти радшуда барои бозбинӣ барқарор шуд. Пеш аз тасдиқ санади ҳуқуқро аз нав санҷед.',
 rightsSaveGuidance:'Сабти маълумоти ҳуқуқӣ иҷозати пахш намедиҳад.',trackExpiryPrompt:'Санаи анҷоми иҷозатнома YYYY-MM-DD (танҳо агар бемӯҳлат бошад, холӣ гузоред):',trackExpiryInvalid:'Санаи дурустро бо шакли YYYY-MM-DD ворид кунед. Танҳо барои иҷозатномаи бемуҳлат майдонро холӣ гузоред.',
 demoTrackUploadUnavailable:'Дар реҷаи намоишӣ боргузории аудио дастрас нест. Барои боргузорӣ API-ро пайваст кунед.',
 clearTrackFilters:'Пок кардани филтрҳои трек',tracksEmpty:'Ин ширкат ҳанӯз ягон трек надорад.',tracksNoMatches:'Ягон трек ба филтрҳо мувофиқ нест. Барои дидани ҳама филтрҳоро пок кунед.',
 tracksLoading:'Трекҳои ширкат бор шуда истодаанд…',tracksUnavailable:'Трекҳои ширкат бор нашуданд.',
 blockedHidden:'Ягон треки манъшуда ба филтрҳо мувофиқ нест. Барои дидани онҳо филтрҳоро пок кунед.',blockedNone:'Ин ширкат треки манъшуда надорад.'
});
Object.assign(dict.en,{
 reviewFilter:'Filter by status',reviewAll:'All statuses',reviewPending:'Pending review',reviewApproved:'Approved',
 reviewRejected:'Rejected',reviewQueued:'Queued',reviewPublished:'Published',reviewUnknown:'Unknown status',
 reviewApprove:'Approve',reviewReject:'Reject',reviewManual:'Manual source',
 reviewEmpty:'No items have been collected yet.',reviewNoSources:'No items yet. Configure an HTTPS RSS/Atom source.',
 reviewNoMatches:'No items match this status. Choose All statuses to see every item.',
 reviewLoading:'Loading the review queue…',reviewUnavailable:'Could not load the review queue.'
});
Object.assign(dict.ru,{
 reviewFilter:'Фильтр по статусу',reviewAll:'Все статусы',reviewPending:'Ожидает проверки',reviewApproved:'Одобрено',
 reviewRejected:'Отклонено',reviewQueued:'В очереди',reviewPublished:'Опубликовано',reviewUnknown:'Неизвестный статус',
 reviewApprove:'Одобрить',reviewReject:'Отклонить',reviewManual:'Ручной источник',
 reviewEmpty:'Материалы ещё не собраны.',reviewNoSources:'Материалов пока нет. Настройте источник RSS/Atom по HTTPS.',
 reviewNoMatches:'Нет материалов с этим статусом. Выберите «Все статусы», чтобы увидеть весь список.',
 reviewLoading:'Загружаем очередь проверки…',reviewUnavailable:'Не удалось загрузить очередь проверки.'
});
Object.assign(dict.tg,{
 reviewFilter:'Филтр аз рӯи ҳолат',reviewAll:'Ҳамаи ҳолатҳо',reviewPending:'Мунтазири баррасӣ',reviewApproved:'Тасдиқ шуд',
 reviewRejected:'Рад шуд',reviewQueued:'Дар навбат',reviewPublished:'Нашр шуд',reviewUnknown:'Ҳолати номаълум',
 reviewApprove:'Тасдиқ кардан',reviewReject:'Рад кардан',reviewManual:'Манбаи дастӣ',
 reviewEmpty:'Ҳанӯз ягон мавод ҷамъ нашудааст.',reviewNoSources:'Ҳоло мавод нест. Манбаи RSS/Atom-ро бо HTTPS танзим кунед.',
 reviewNoMatches:'Маводе бо ин ҳолат нест. Барои дидани тамоми рӯйхат «Ҳамаи ҳолатҳо»-ро интихоб кунед.',
 reviewLoading:'Навбати баррасӣ бор шуда истодааст…',reviewUnavailable:'Навбати баррасӣ бор нашуд.'
});
Object.assign(dict.en,{viewerReadOnly:'This company account is read-only.',viewerReadOnlyNotice:'This company account is read-only. You can view data but cannot make changes.'});
Object.assign(dict.ru,{viewerReadOnly:'Доступ к этой компании только для чтения.',viewerReadOnlyNotice:'Доступ к этой компании только для чтения. Можно просматривать данные, но нельзя их менять.'});
Object.assign(dict.tg,{viewerReadOnly:'Дастрасӣ ба ин ширкат танҳо барои хондан аст.',viewerReadOnlyNotice:'Дастрасӣ ба ин ширкат танҳо барои хондан аст. Маълумотро дидан мумкин аст, аммо тағйир додан не.'});
Object.assign(dict.en,{announcementTranslationsRequired:'Complete the title and text in Tajik, Russian, and English before approving.'});
Object.assign(dict.ru,{announcementTranslationsRequired:'Перед утверждением заполните заголовок и текст на таджикском, русском и английском языках.'});
Object.assign(dict.tg,{announcementTranslationsRequired:'Пеш аз тасдиқ сарлавҳа ва матнро ба тоҷикӣ, русӣ ва англисӣ пур кунед.'});
Object.assign(dict.en,{"analyticsSummaryWindow": "Summary: completed connections started in the selected rolling period. New records start with forwarded data; historical records may include empty connections. Active connections is an estimate, not proof of playback.", "analyticsDailyWindow": "Daily trend: UTC calendar dates including today. Full duration is assigned to the session start date, so totals can differ from the rolling summary."});
Object.assign(dict.ru,{"analyticsSummaryWindow": "Сводка: завершённые подключения за выбранный скользящий период. Новые записи начинаются с передачи данных; исторические могут включать пустые подключения. Активные подключения — оценка, а не доказательство воспроизведения.", "analyticsDailyWindow": "Динамика по календарным датам UTC, включая сегодня. Вся длительность сеанса относится к дате начала, поэтому итоги могут отличаться от сводки."});
Object.assign(dict.tg,{"analyticsSummaryWindow": "Ҷамъбаст: пайвастҳои анҷомёфта дар давраи интихобшуда. Сабтҳои нав бо интиқоли дода оғоз мешаванд; сабтҳои пешина метавонанд пайвастҳои холиро дар бар гиранд. Пайвастҳои фаъол тахминанд, на далели шунидани садо.", "analyticsDailyWindow": "Омори рӯзона: санаҳои тақвимии UTC, аз ҷумла имрӯз. Тамоми давомнокии сеанс ба санаи оғоз тааллуқ дорад, бинобар ин ҷамъбастҳо метавонанд фарқ кунанд."});
const base=()=>({companies:[{id:'cnu',name:'CNU',slug:'cnu',default_language:'en'},{id:'etl',name:'ETL',slug:'etl',default_language:'en'}],stations:[{id:'cnu-station',company_id:'cnu',companyId:'cnu',name:'CNU Radio',slug:'cnu-radio',stream_url:'',streamUrl:'',active:true},{id:'etl-station',company_id:'etl',companyId:'etl',name:'ETL Radio',slug:'etl-radio',stream_url:'',streamUrl:'',active:true}],tracks:[],sources:[],items:[],announcements:[],analytics:null,health:null,members:[],invitations:[],auditLogs:[],auditOffset:0,auditHasMore:false});
function loadLocal(){try{const v=JSON.parse(storageGet('localStorage',KEY));return v&&Array.isArray(v.companies)&&Array.isArray(v.stations)?{...base(),...v}:base();}catch{return base();}}
const savedLanguage=storageGet('localStorage','wayline-language');
let toastTimer=null;
let state=loadLocal(),lang=['en','ru','tg'].includes(savedLanguage)?savedLanguage:'en',activePage='overview',remote=null,remoteRefreshSequence=0,loadedRemoteCompanyId='',analyticsDays=7;
let trackScopeStatus='loading';
try{remote=JSON.parse(storageGet('sessionStorage',SESSION))||null;}catch{}
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tr=k=>dict[lang]?.[k]||dict.en[k]||k;
const selectedCompany=()=> $('companySelect').value||state.companies[0]?.id||'';
function currentRole(){if(!remote)return 'local_admin';if(remote.user?.role==='platform_admin')return 'platform_admin';return remote.companies?.find(c=>c.id===selectedCompany())?.role||'viewer';}
function canEdit(){return !remote||currentRole()!=='viewer';}
function canCreateCompany(){return !remote||remote.user?.role==='platform_admin';}
const companyName=id=>state.companies.find(c=>c.id===id)?.name||'—';
function updateModeLabels(){const mode=$('modeLabel').textContent,connected=remote&&$('modeLabel').classList.contains('connected'),unavailable=remote&&mode==='API UNAVAILABLE';$('sidebarMode').textContent=!remote?tr('localMode'):connected?'CONNECTED API':unavailable?'API UNAVAILABLE':'CONNECTING API';$('sidebarModeDesc').textContent=!remote?tr('localDesc'):connected?'Changes are shared through the server':unavailable?'Server connection could not be reached':'Checking server connection';}
function toast(m){const el=$('toast');el.textContent=m;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2600);}
function save(){if(!remote&&!storageSet('localStorage',KEY,JSON.stringify(state)))toast('Browser storage is unavailable; changes will not persist.');render();}
function isHttpsUrl(value){try{const u=new URL(value);return u.protocol==='https:'&&Boolean(u.hostname)&&!u.username&&!u.password;}catch{return false;}}
function validDateOnly(value){if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const [year,month,day]=value.split('-').map(Number),date=new Date(value+'T00:00:00.000Z');return date.getUTCFullYear()===year&&date.getUTCMonth()===month-1&&date.getUTCDate()===day;}
function rights(t){if(!(t.licenseVerified??t.license_verified))return 'License not verified';if(!(t.commercialAllowed??t.commercial_allowed))return 'Commercial permission missing';if(!(t.streamingAllowed??t.streaming_allowed))return 'Streaming permission missing';if(!t.licenseType&&!t.license_type)return 'License type missing';if(!isHttpsUrl(t.licenseProof||t.license_proof_url))return 'Valid HTTPS license proof missing';if(!(t.rightsHolder||t.rights_holder))return 'Rights holder missing';const expiry=t.expires||t.license_expires_at;if(expiry&&(!validDateOnly(expiry)||expiry<new Date().toISOString().slice(0,10)))return 'License expired or invalid expiry date';if(!/^uploads\/[a-f0-9-]{36}\.mp3$/i.test(t.audioFilePath||t.audio_file_path||''))return 'Normalized managed MP3 upload required';return '';}
const eligible=t=>!rights(t);
function apiBase(){return (window.WAYLINE_CONFIG?.apiBase||'').replace(/\/$/,'');}
async function api(path,method='GET',data){if(!remote?.token)throw new Error('Connect to the API first.');const headers={'authorization':'Bearer '+remote.token,'x-company-id':selectedCompany(),'accept':'application/json'};if(data!==undefined)headers['content-type']='application/json';const response=await fetch(apiBase()+path,{method,headers,body:data===undefined?undefined:JSON.stringify(data),signal:AbortSignal.timeout(35000)});const payload=await response.json().catch(()=>({}));if(!response.ok){const error=new Error(payload.error||'API request failed ('+response.status+')');error.status=response.status;throw error;}return payload;}
async function refreshRemote(){if(!remote)return false;const sequence=++remoteRefreshSequence;$('modeLabel').textContent='CONNECTING API';$('modeLabel').classList.remove('connected');updateModeLabels();try{const companies=(remote.companies||[]).map(c=>({id:c.id,name:c.name,slug:c.slug,default_language:c.default_language,role:c.role}));if(!companies.length)throw new Error('This account has no company access.');setOptions();if(!companies.some(c=>c.id===selectedCompany()))$('companySelect').value=companies[0].id;const requestedCompany=selectedCompany();if(activePage==='analytics'&&!document.hidden)void refreshAnalytics();if(loadedRemoteCompanyId!==requestedCompany){loadedRemoteCompanyId='';trackScopeStatus='loading';state.companies=companies;state.stations=[];state.tracks=[];state.sources=[];state.items=[];state.announcements=[];state.members=[];state.invitations=[];state.auditLogs=[];state.auditOffset=0;state.auditHasMore=false;render();}const [st,trk,src,info,ann,team,inviteData,activityData]=await Promise.all([api('/api/v1/admin/stations'),api('/api/v1/admin/tracks'),api('/api/v1/admin/sources'),api('/api/v1/admin/information'),api('/api/v1/admin/announcements'),canManageMembers()?api('/api/v1/admin/members'):Promise.resolve({members:[]}),canManageMembers()?api('/api/v1/admin/invitations'):Promise.resolve({invitations:[]}),canManageMembers()?api('/api/v1/admin/audit-logs?limit=50&offset=0'):Promise.resolve({events:[],has_more:false})]);if(sequence!==remoteRefreshSequence||requestedCompany!==selectedCompany())return true;const cid=requestedCompany;loadedRemoteCompanyId=cid;trackScopeStatus='loaded';state.companies=companies;state.stations=(st.stations||[]).map(s=>({...s,companyId:cid,streamUrl:s.stream_url||''}));state.tracks=(trk.tracks||[]).map(t=>({...t,companyId:cid,licenseType:t.license_type,licenseProof:t.license_proof_url,rightsHolder:t.rights_holder,licenseVerified:t.license_verified,commercialAllowed:t.commercial_allowed,streamingAllowed:t.streaming_allowed,audioUrl:t.audio_url,expires:t.license_expires_at,category:t.category_name||'Uncategorized',composer:t.composer||''}));state.sources=(src.sources||[]).map(s=>({id:s.id,companyId:cid,name:s.name,url:s.feed_url,language:s.original_language,enabled:s.is_enabled,createdAt:s.created_at,lastCheckedAt:s.last_checked_at,lastError:s.last_error}));state.items=(info.items||[]).map(i=>({...i,id:i.id,companyId:cid,title:i.title_original,body:i.body_original,url:i.source_url,sourceName:i.source_name,original_language:i.original_language,status:i.status}));state.announcements=(ann.announcements||[]).map(a=>({id:a.id,companyId:cid,status:a.status,...a}));state.members=team.members||[];state.invitations=inviteData.invitations||[];state.auditLogs=activityData.events||[];state.auditOffset=state.auditLogs.length;state.auditHasMore=Boolean(activityData.has_more);$('apiConnect').textContent='Disconnect API';$('modeLabel').textContent='CONNECTED API';$('modeLabel').classList.add('connected');render();return true;}catch(e){if(sequence!==remoteRefreshSequence)return true;if(/expired|invalid token|disabled/i.test(e.message)){disconnect();}else{$('apiConnect').textContent='Disconnect API';$('modeLabel').textContent='API UNAVAILABLE';$('modeLabel').classList.remove('connected');if(loadedRemoteCompanyId!==selectedCompany()){trackScopeStatus='unavailable';renderTracks();renderSources();}updateModeLabels();toast(e.message);}return false;}}
async function connect(email,password){if(!email||!password)return;try{const response=await fetch(apiBase()+'/api/v1/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password}),signal:AbortSignal.timeout(15000)});const data=await response.json();if(!response.ok)throw new Error(data.error||'Login failed');if(!Array.isArray(data.companies)||!data.companies.length)throw new Error('This user has no active company access.');remote={token:data.token,companies:data.companies,user:data.user};storageSet('sessionStorage',SESSION,JSON.stringify(remote));$('companySelect').value=remote.companies[0].id;if(!await refreshRemote()){if(remote){remote=null;storageRemove('sessionStorage',SESSION);state=loadLocal();render();}return;}$('apiLoginDialog').close();$('apiLoginPassword').value='';toast('Connected to WAYLINE API');}catch(e){toast(e.message);}}
function disconnect(){clearTrackFormDraft();remoteRefreshSequence++;loadedRemoteCompanyId='';remote=null;storageRemove('sessionStorage',SESSION);state=loadLocal();$('apiConnect').textContent='Connect API';$('modeLabel').textContent=tr('localMode');$('modeLabel').classList.remove('connected');render();toast('Returned to local demo mode');}
function setOptions(){const el=$('companySelect'),old=el.value,arr=remote?.companies||state.companies;el.innerHTML=arr.map(c=>'<option value="'+escape(c.id)+'">'+escape(c.name)+'</option>').join('');if(arr.some(c=>c.id===old))el.value=old;}
function card(c){const station=state.stations.find(s=>(s.companyId||s.company_id)===c.id),configured=station?.streamUrl||station?.stream_url,live=station?.is_live===true,label=!station?'Station not configured':configured?'External URL configured':live?'Live on Icecast':remote?'Managed mount offline':'No stream configured',tone=live?'good':configured?'warn':'bad';return '<article class="company-card"><div class="company-mark '+(c.slug==='etl'?'blue':'')+'">'+escape(c.name.slice(0,1).toUpperCase())+'</div><div class="company-info"><strong>'+escape(c.name)+' Radio</strong><small>'+escape(station?.slug||'Station not configured')+'</small></div><span class="status '+tone+'">'+label+'</span></article>';}
function renderOverview(){
 const c=state.companies.length,s=state.stations.length,t=state.tracks.filter(x=>!x.archived).length,p=state.items.filter(i=>i.status==='pending').length,companyPending=state.items.filter(i=>(i.companyId||i.company_id)===selectedCompany()&&i.status==='pending').length;
 $('statCompanies').textContent=c;$('statStations').textContent=s;$('statTracks').textContent=t;$('statPending').textContent=p;
 $('overviewCompanies').innerHTML=state.companies.map(card).join('')||'<div class="empty">No companies</div>';
 const st=state.stations.filter(x=>(x.companyId||x.company_id)===selectedCompany()),tracks=state.tracks.filter(x=>(x.companyId||x.company_id)===selectedCompany()),station=st[0],configured=station?.streamUrl||station?.stream_url,streamLabel=!station?'Not configured':configured?'External URL configured':station.is_live===true?'Live on Icecast':remote?'Managed mount offline':'Not configured';
 const health=state.health,apiStatus=remote?(health?.ok?tr('ready'):tr('unavailable')):tr('connectApi'),streamingStatus=remote?(health?.streaming_ready?tr('ready'):tr('unavailable')):tr('connectApi'),workers=health?.workers||{};
 const workerStatus=name=>{if(!remote)return tr('connectApi');const status=workers[name]?.status;return status==='healthy'?tr('ready'):status==='stale'?tr('workerStale'):status==='missing'?tr('workerMissing'):tr('unavailable');};
 $('readinessList').innerHTML=[['Company station',st.length?'Configured':'Missing'],['Public stream',streamLabel],[tr('apiDatabase'),apiStatus],[tr('streamingEngine'),streamingStatus],[tr('collectorWorker'),workerStatus('collector')],[tr('broadcasterWorker'),workerStatus('broadcaster')],['Rights-cleared tracks',tracks.filter(eligible).length+' / '+tracks.length],['Pending information',companyPending+' awaiting review']].map(([a,b])=>'<div class="activity"><span class="activity-icon">◉</span><div><strong>'+escape(a)+'</strong><small>'+escape(b)+'</small></div></div>').join('');
}
function renderCompanies(){$('companyList').innerHTML=state.companies.map(card).join('')||'<div class="empty">No companies yet.</div>';}
function renderStations(){
 const rows=state.stations.filter(s=>(s.companyId||s.company_id)===selectedCompany());
 $('stationRows').innerHTML=rows.map(s=>{
  const external=s.streamUrl||s.stream_url||'',live=s.is_live===true,label=external?'External URL configured':live?'Live on Icecast':remote?'Managed mount offline':'No stream configured',tone=live?'good':external?'warn':'bad';
  return '<tr><td><strong>'+escape(s.name)+'</strong><br><small>'+escape(s.slug)+'</small></td><td>'+escape(companyName(s.companyId||s.company_id))+'</td><td>'+escape(external||(remote?'/stream/'+s.slug:'Not configured'))+'</td><td><span class="status '+tone+'">'+label+'</span></td><td><button class="mini-btn" data-action="edit-station" data-id="'+escape(s.id)+'">Edit</button> <button class="mini-btn" data-action="edit-stream" data-id="'+escape(s.id)+'">Configure stream</button></td></tr>';
 }).join('')||'<tr><td colspan="6">No station configured.</td></tr>';
}
function updateCategoryFilter(){const el=$('categoryFilter'),selected=el.value,builtIn=['Road & Travel','Country','Pop','Rock','Jazz','Classical','Electronic','Relax','Uncategorized'],custom=[...new Set(state.tracks.filter(t=>(t.companyId||t.company_id)===selectedCompany()).map(t=>t.category||t.category_name).filter(name=>name&&!builtIn.includes(name)))].sort((a,b)=>a.localeCompare(b));const categories=[...builtIn,...custom];el.innerHTML='<option value="all">All categories</option>'+categories.map(name=>'<option value="'+escape(name)+'">'+escape(name)+'</option>').join('');el.value=categories.includes(selected)?selected:'all';}
function resetTrackFilters(){$('trackSearch').value='';$('categoryFilter').value='all';}
function clearTrackFilters(){resetTrackFilters();renderTracks();}
function changeCompany(){clearTrackFormDraft();resetTrackFilters();$('reviewStatusFilter').value='all';return remote?refreshRemote():render();}
function renderTracks(){const uploadHint=$('trackUploadHint');uploadHint.hidden=Boolean(remote);uploadHint.textContent=tr('demoTrackUploadUnavailable');updateCategoryFilter();const q=$('trackSearch').value.toLowerCase(),cat=$('categoryFilter').value;const companyRows=state.tracks.filter(t=>(t.companyId||t.company_id)===selectedCompany());const scopeUnloaded=Boolean(remote)&&loadedRemoteCompanyId!==selectedCompany();const scopeMessage=trackScopeStatus==='unavailable'?'tracksUnavailable':'tracksLoading';const rows=companyRows.filter(t=>(!q||[t.title,t.artist,t.composer].join(' ').toLowerCase().includes(q))&&(cat==='all'||(t.category||t.category_name)===cat));$('trackRows').innerHTML=rows.map(t=>'<tr><td><strong>'+escape(t.title)+'</strong><br><small>'+escape(t.composer||'')+'</small></td><td>'+escape(t.artist)+'</td><td>'+escape(t.category||t.category_name||'Uncategorized')+'</td><td>'+escape(t.licenseType||t.license_type||'—')+'</td><td><span class="status '+(eligible(t)?'good':'warn')+'">'+(eligible(t)?'Eligible':'Blocked')+'</span><br><small>'+(t.audio_file_path?'Audio uploaded':'No audio file')+'</small></td><td><button type="button" class="mini-btn" data-action="upload-track-audio" data-id="'+escape(t.id)+'"'+(remote?'':' disabled aria-describedby="trackUploadHint"')+'>'+tr('uploadAudio')+'</button> <button class="mini-btn" data-action="edit-track" data-id="'+escape(t.id)+'">Edit</button> <button class="mini-btn danger" data-action="delete-track" data-id="'+escape(t.id)+'">Archive</button></td></tr>').join('')||'<tr><td colspan="6">'+escape(tr(scopeUnloaded?scopeMessage:companyRows.length?'tracksNoMatches':'tracksEmpty'))+'</td></tr>';$('blockedRows').innerHTML=rows.filter(t=>!eligible(t)).map(t=>'<tr><td>'+escape(t.title)+'</td><td>'+escape(t.artist)+'</td><td>'+escape(rights(t))+'</td></tr>').join('')||'<tr><td colspan="3">'+escape(tr(scopeUnloaded?scopeMessage:companyRows.some(t=>!eligible(t))?'blockedHidden':'blockedNone'))+'</td></tr>';}
function renderSources(){
 const rows=state.sources.filter(s=>s.companyId===selectedCompany());
 $('sourceList').innerHTML=rows.map(s=>{
  const checked=s.lastCheckedAt?new Date(s.lastCheckedAt).toLocaleString():tr('neverChecked');
  const checkedAt=s.lastCheckedAt?new Date(s.lastCheckedAt).getTime():0,stale=!s.lastError&&s.enabled&&(!checkedAt||Date.now()-checkedAt>24*60*60*1000);
  const freshness=s.lastError?tr('sourceError'):!checkedAt?tr('sourceNeverChecked'):stale?tr('sourceStale'):tr('sourceHealthy');
  const freshnessTone=s.lastError?'bad':stale?'warn':'good';
  const error=s.lastError?'<p class="status bad">'+escape(tr('sourceError'))+': '+escape(s.lastError)+'</p>':'';
  return '<div class="list-row"><div class="list-main"><strong>'+escape(s.name)+' <span class="status '+(s.enabled?'good':'warn')+'">'+(s.enabled?'Enabled':'Paused')+'</span></strong><p>'+escape(s.url)+'</p><p>Language: '+escape((s.language||'en').toUpperCase())+' · '+escape(s.createdAt?new Date(s.createdAt).toLocaleDateString():'')+'</p><p>'+escape(tr('lastChecked'))+': '+escape(checked)+' · <span class="status '+freshnessTone+'">'+escape(freshness)+'</span></p>'+error+'</div><div class="list-actions"><button class="mini-btn" data-action="toggle-source" data-id="'+escape(s.id)+'">'+(s.enabled?'Pause':'Enable')+'</button></div></div>';
 }).join('')||'<div class="empty">No feed sources configured for this company.</div>';
 const items=state.items.filter(i=>i.companyId===selectedCompany());
 const statusKeys=new Map([['pending','reviewPending'],['approved','reviewApproved'],['rejected','reviewRejected'],['queued','reviewQueued'],['published','reviewPublished']]);
 const filter=$('reviewStatusFilter').value;
 const matches=statusKeys.has(filter)?items.filter(item=>item.status===filter):items;
 const scopeUnloaded=Boolean(remote)&&loadedRemoteCompanyId!==selectedCompany();
 const emptyKey=scopeUnloaded?(trackScopeStatus==='unavailable'?'reviewUnavailable':'reviewLoading')
  :items.length?'reviewNoMatches':rows.length?'reviewEmpty':'reviewNoSources';
 $('informationList').innerHTML=matches.map(i=>{
  const files=i.audio_files&&typeof i.audio_files==='object'?i.audio_files:{};
  const languages=['tg','ru','en'].filter(language=>Boolean(files[language]));
  const attempts=Number(i.tts_attempts||0);
  const ttsStatus=languages.length===3?tr('ttsAudioReady'):i.tts_last_error?tr('ttsAudioError'):i.tts_retry_at?tr('ttsAudioRetry')+' '+new Date(i.tts_retry_at).toLocaleString():['approved','queued'].includes(i.status)?tr('ttsAudioPending'):tr('ttsAudioMissing');
  const ttsTone=languages.length===3?'good':i.tts_last_error?'bad':'warn';
  const ttsLine='<p class="status '+ttsTone+'">'+escape(ttsStatus)+(languages.length?' · '+escape(tr('ttsLanguages'))+': '+escape(languages.map(language=>language.toUpperCase()).join(', ')):'')+(attempts?' · '+escape(tr('ttsAttempts'))+': '+attempts:'')+'</p>';const retry=canEdit()&&i.status==='approved'&&(i.tts_last_error||i.tts_retry_at)?'<button class="mini-btn" data-action="retry-info-tts" data-id="'+escape(i.id)+'">'+escape(tr('retryTts'))+'</button>':'';
  const publishedAt=i.published_at&&Number.isFinite(new Date(i.published_at).getTime())?new Date(i.published_at).toLocaleString():''; 
  return '<div class="list-row"><div class="list-main"><strong>'+escape(i.title)+' <span class="status '+(i.status==='approved'?'good':i.status==='rejected'?'bad':'warn')+'">'+escape(tr(statusKeys.get(i.status)||'reviewUnknown'))+'</span></strong><p>'+escape(i.body)+'</p><p>'+escape(i.sourceName||tr('reviewManual'))+' · '+escape(i.url||'')+(publishedAt?' · '+escape(tr('published'))+': '+escape(publishedAt):'')+'</p>'+ttsLine+'</div><div class="list-actions">'+(i.status==='pending'?'<button class="mini-btn approve" data-action="approve-info" data-id="'+escape(i.id)+'">'+escape(tr('reviewApprove'))+'</button><button class="mini-btn danger" data-action="reject-info" data-id="'+escape(i.id)+'">'+escape(tr('reviewReject'))+'</button>':'')+'</div></div>';
 }).join('')||'<div class="empty">'+escape(tr(emptyKey))+'</div>';
}
function renderAnnouncements(){
 const rows=state.announcements.filter(a=>a.companyId===selectedCompany());
 $('announcementList').innerHTML=rows.map(a=>{
  const scheduled=a.scheduled_at?'<p>Scheduled: '+escape(new Date(a.scheduled_at).toLocaleString())+'</p>':'';
  const priority=Number.isInteger(Number(a.priority))&&Number(a.priority)>=0&&Number(a.priority)<=5?Number(a.priority):0;
  const priorityLine='<p class="status">'+escape(tr('priority'))+': '+priority+'/5</p>';
  const expiryLine=a.expires_at?'<p class="status">'+escape(tr('expiry'))+': '+escape(new Date(a.expires_at).toLocaleString())+'</p>':'';
  const files=a.audio_files&&typeof a.audio_files==='object'?a.audio_files:{};

  const languages=['tg','ru','en'].filter(language=>Boolean(files[language]));
  const attempts=Number(a.tts_attempts||0);
  const ttsStatus=languages.length===3?tr('ttsAudioReady'):a.tts_last_error?tr('ttsAudioError'):a.tts_retry_at?tr('ttsAudioRetry')+' '+new Date(a.tts_retry_at).toLocaleString():['approved','scheduled'].includes(a.status)?tr('ttsAudioPending'):tr('ttsAudioMissing');
  const ttsTone=languages.length===3?'good':a.tts_last_error?'bad':'warn';
  const retry=canEdit()&&['approved','scheduled'].includes(a.status)&&(a.tts_last_error||a.tts_retry_at)?'<button class="mini-btn" data-action="retry-announcement-tts" data-id="'+escape(a.id)+'">'+escape(tr('retryTts'))+'</button>':'';const ttsLine='<p class="status '+ttsTone+'">'+escape(ttsStatus)+(languages.length?' · '+escape(tr('ttsLanguages'))+': '+escape(languages.map(language=>language.toUpperCase()).join(', ')):'')+(attempts?' · '+escape(tr('ttsAttempts'))+': '+attempts:'')+'</p>';
  const edit=['draft','cancelled'].includes(a.status)?'<button class="mini-btn" data-action="edit-announcement" data-id="'+escape(a.id)+'">Edit</button>':'';
  const approve=a.status==='draft'?'<button class="mini-btn approve" data-action="approve-announcement" data-id="'+escape(a.id)+'">Approve</button>':'';
  const schedule=['draft','approved','scheduled'].includes(a.status)?'<button class="mini-btn" data-action="schedule-announcement" data-id="'+escape(a.id)+'">'+(a.status==='scheduled'?'Reschedule':'Schedule')+'</button>':'';
  const cancel=['approved','scheduled'].includes(a.status)?'<button class="mini-btn danger" data-action="cancel-announcement" data-id="'+escape(a.id)+'">Cancel</button>':'';
  return '<div class="list-row"><div class="list-main"><strong>'+escape(a.title_en||a.title_ru||a.title_tg||'Untitled')+' <span class="status '+(a.status==='approved'?'good':'warn')+'">'+escape(a.status)+'</span></strong><p>TJ: '+escape(a.title_tg||'—')+' · RU: '+escape(a.title_ru||'—')+' · EN: '+escape(a.title_en||'—')+'</p><p>'+escape(a.body_en||a.body_ru||a.body_tg||'')+'</p>'+scheduled+priorityLine+expiryLine+ttsLine+'</div><div class="list-actions"><button class="mini-btn" data-action="set-announcement-priority" data-id="'+escape(a.id)+'">'+escape(tr('setPriority'))+'</button><button class="mini-btn" data-action="set-announcement-expiry" data-id="'+escape(a.id)+'">'+escape(tr('setExpiry'))+'</button>'+edit+approve+schedule+cancel+'</div></div>';
 }).join('')||'<div class="empty">No announcements created.</div>';
}
function renderTeam(){
 const allowed=canManageMembers();
 $('teamNav').hidden=!allowed;
 $('inviteMemberButton').hidden=!allowed;
 if(!allowed){$('teamMembers').innerHTML='<div class="empty">Connect as a company administrator to manage access.</div>';$('invitationList').innerHTML='';return;}
 const selfId=remote?.user?.id;
 $('teamMembers').innerHTML=state.members.map(member=>{
  const self=member.id===selfId;
  const actions=self?'':'<button class="mini-btn" data-action="change-member-role" data-id="'+escape(member.id)+'">'+escape(tr('changeMemberRole'))+'</button> <button class="mini-btn danger" data-action="remove-member" data-id="'+escape(member.id)+'">'+escape(tr('removeMember'))+'</button>';
  return '<div class="list-row"><div class="list-main"><strong>'+escape(member.email)+'</strong><p>'+escape(tr('memberRole'))+': '+escape(member.role)+(self?' · You':'')+'</p></div><div class="list-actions">'+actions+'</div></div>';
 }).join('')||'<div class="empty">'+escape(tr('noMembers'))+'</div>';
 $('invitationList').innerHTML=state.invitations.map(invite=>'<div class="list-row"><div class="list-main"><strong>'+escape(invite.email)+'</strong><p>'+escape(tr('memberRole'))+': '+escape(invite.role)+' · Expires '+escape(new Date(invite.expires_at).toLocaleString())+'</p></div><div class="list-actions"><button class="mini-btn danger" data-action="revoke-invitation" data-id="'+escape(invite.id)+'">'+escape(tr('revokeInvitation'))+'</button></div></div>').join('')||'<div class="empty">'+escape(tr('noInvitations'))+'</div>';
}
function renderActivity(){
 const allowed=canManageMembers();
 $('activityNav').hidden=!allowed;
 $('loadMoreActivity').hidden=!allowed||!state.auditHasMore;
 if(!allowed){$('activityList').innerHTML='';return;}
 $('activityList').innerHTML=state.auditLogs.map(event=>{
  const details=event.details&&typeof event.details==='object'&&Object.keys(event.details).length?JSON.stringify(event.details):'';
  const when=event.created_at?new Date(event.created_at).toLocaleString():'';
  return '<article class="activity-row"><div class="activity-main"><strong>'+escape(event.action||'Activity')+'</strong><p>'+escape(event.email||'System')+' · '+escape(event.entity_type||'')+' · '+escape(when)+'</p>'+(details?'<code>'+escape(details.slice(0,320))+'</code>':'')+'</div></article>';
 }).join('')||'<div class="empty">'+escape(tr('noActivity'))+'</div>';
}
async function loadMoreActivity(){
 if(!canManageMembers()||!state.auditHasMore)return;
 try{
  const result=await api('/api/v1/admin/audit-logs?limit=50&offset='+state.auditOffset);
  state.auditLogs=state.auditLogs.concat(result.events||[]);
  state.auditOffset+=Number((result.events||[]).length);
  state.auditHasMore=Boolean(result.has_more);
  renderActivity();
 }catch(error){toast(error.message);}
}
let healthRequestInFlight=false;
async function refreshHealth(){
 if(!remote||healthRequestInFlight)return;
 const connection=remote;
 healthRequestInFlight=true;
 try{
  const result=await api('/api/v1/health');
  if(remote!==connection)return;
  state.health=result;
 }catch{
  if(remote===connection)state.health={ok:false,streaming_ready:false};
 }finally{healthRequestInFlight=false;}
 if(remote===connection)renderOverview();
}
let stationStatusRequestInFlight=false;
async function refreshStations(){
 if(!remote||stationStatusRequestInFlight)return;
 const connection=remote,company=selectedCompany();
 stationStatusRequestInFlight=true;
 try{
  const result=await api('/api/v1/admin/stations');
  if(remote!==connection||selectedCompany()!==company)return;
  state.stations=(result.stations||[]).map(station=>({...station,companyId:company,streamUrl:station.stream_url}));
  renderStations();renderOverview();
 }catch{}finally{stationStatusRequestInFlight=false;}
}
let analyticsRequestInFlight=null,analyticsRefreshPending=false,analyticsView=null,analyticsStationScope=null;
function currentAnalyticsStation(){
 const company=selectedCompany();
 if(!analyticsStationScope||analyticsStationScope.connection!==remote||analyticsStationScope.company!==company){
  analyticsStationScope={connection:remote,company,id:'all'};
 }
 return analyticsStationScope;
}
function chooseAnalyticsStation(event){
 const scope=currentAnalyticsStation(),id=event.target.value,stations=currentAnalyticsView()?.data?.stations;
 if(stations&&(id==='all'||stations.some(station=>station.id===id)))scope.id=id;
 renderAnalytics();
}
function currentAnalyticsView(){
 const view=analyticsView;
 return remote&&view&&view.connection===remote&&view.company===selectedCompany()&&view.days===analyticsDays?view:null;
}
async function refreshAnalytics(){
 if(!remote)return;
 const connection=remote,company=selectedCompany(),days=analyticsDays;
 const view=currentAnalyticsView()||{connection,company,days,data:null,error:false,busy:false};
 analyticsView=view;
 if(analyticsRequestInFlight===view)return;
 view.busy=true;
 renderAnalytics();
 if(analyticsRequestInFlight){analyticsRefreshPending=true;return;}
 analyticsRequestInFlight=view;
 try{
  const result=await api('/api/v1/admin/analytics?days='+days);
  if(currentAnalyticsView()!==view)return;
  if(!Array.isArray(result?.stations)||!Array.isArray(result?.daily))throw new Error('Invalid analytics response');
  view.data=result;
  view.error=false;
 }catch{
  if(currentAnalyticsView()===view)view.error=true;
 }finally{
  view.busy=false;
  analyticsRequestInFlight=null;
  if(currentAnalyticsView()===view)renderAnalytics();
  if(analyticsRefreshPending){
   analyticsRefreshPending=false;
   if(remote&&activePage==='analytics'&&!document.hidden)void refreshAnalytics();
  }
 }
}
function exportAnalyticsCsv(){
 const view=currentAnalyticsView(),data=view?.data;
 if(!data){toast(tr(!remote?'analyticsConnect':view?.error?'analyticsFailed':'analyticsLoading'));return;}
 const stations=filteredAnalyticsStations();
 if(!stations.length){toast(tr(currentAnalyticsStation().id==='all'?'noAnalytics':'analyticsStationUnavailable'));return;}
 const cell=value=>{
  const raw=String(value??'');
  const safe=/^\s*[=+\-@]/.test(raw)?"'"+raw:raw;
  return '"'+safe.replace(/"/g,'""')+'"';
 };
 const selectedStation=currentAnalyticsStation().id,daily=(Array.isArray(data?.daily)?data.daily:[]).filter(item=>selectedStation==='all'||item.station_id===selectedStation);
 const rows=[['Station','Sessions','Active listeners','Listening seconds','Average session seconds','Sessions in last 24 hours'],...stations.map(s=>[s.name||s.slug,s.sessions,s.active_listeners,s.listening_seconds,s.average_session_seconds,s.sessions_24h]),[],['Daily trend'],['Day','Station','Sessions','Listening seconds'],...daily.map(item=>[item.day,item.station_name,item.sessions,item.listening_seconds]),[],['Metric definitions'],['Summary period','Rolling '+view.days+' days from query time'],['Daily period',view.days+' UTC calendar dates including today'],['Duration attribution','Full completed session duration assigned to its start date'],['Active listeners','Estimated from recent heartbeats with local fallback'],['Connection definition','New records start at first server-forwarded payload; historical rows may include empty connections. Not unique people or confirmed playback.']];
 const csv='\uFEFF'+rows.map(row=>row.map(cell).join(',')).join('\r\n');
 const blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');
 link.href=url;link.download='wayline-audience-analytics-'+analyticsDays+'-days-'+new Date().toISOString().slice(0,10)+'.csv';
 document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function filteredAnalyticsStations(){
 const all=currentAnalyticsView()?.data?.stations||[],selected=currentAnalyticsStation().id;
 return selected==='all'?all:all.filter(s=>s.id===selected);
}
function renderAnalyticsStationOptions(data,selected){
 const all=data?.stations||[],select=$('analyticsStationFilter');
 const missing=selected!=='all'&&!all.some(s=>s.id===selected);
 const selectedOption=missing?'<option value="'+escape(selected)+'" disabled>'+escape(tr('analyticsSelectedStation'))+'</option>':'';
 select.innerHTML='<option value="all">'+escape(tr('allStations'))+'</option>'+selectedOption+all.map(s=>'<option value="'+escape(s.id)+'">'+escape(s.name||s.slug)+'</option>').join('');
 select.value=selected;
 select.disabled=!data;
}
function renderAnalytics(){
 const view=currentAnalyticsView(),data=view?.data,selectedStation=currentAnalyticsStation().id,stations=filteredAnalyticsStations();
 renderAnalyticsStationOptions(data,selectedStation);
 const missing=!!data&&selectedStation!=='all'&&!stations.length;
 const status=!remote?'':view?.busy?'analyticsLoading':view?.error?(data?'analyticsRefreshFailed':'analyticsFailed'):data?(missing?'analyticsStationUnavailable':''):'analyticsLoading';
 $('analyticsStatus').textContent=status?tr(status):'';
 const retry=$('analyticsRetry');
 retry.hidden=!view?.error;retry.disabled=!!view?.busy;
 $('analyticsExport').disabled=!stations.length;
 const emptyLabel=!remote?tr('analyticsConnect'):data&&!view.error&&!missing?tr('noAnalytics'):'—';
 const total=stations.reduce((sum,s)=>sum+Number(s.sessions||0),0),active=stations.reduce((sum,s)=>sum+Number(s.active_listeners||0),0),seconds=stations.reduce((sum,s)=>sum+Number(s.listening_seconds||0),0),recent=stations.reduce((sum,s)=>sum+Number(s.sessions_24h||0),0);
 $('analyticsSessions').textContent=data&&!missing?String(total):'—';
 $('analyticsActive').textContent=data&&!missing?String(active):'—';
 $('analyticsDuration').textContent=data&&!missing?Math.floor(seconds/3600)+'h '+Math.floor((seconds%3600)/60)+'m':'—';
 $('analyticsRecent').textContent=data&&!missing?String(recent):'—';
 $('analyticsRows').innerHTML=stations.map(s=>'<tr><td>'+escape(s.name||s.slug)+'</td><td>'+Number(s.sessions||0)+'</td><td>'+Number(s.active_listeners||0)+'</td><td>'+Math.floor(Number(s.listening_seconds||0)/3600)+'h '+Math.floor((Number(s.listening_seconds||0)%3600)/60)+'m</td><td>'+Math.floor(Number(s.average_session_seconds||0)/60)+'m</td><td>'+Number(s.sessions_24h||0)+'</td></tr>').join('')||'<tr><td colspan="6" class="muted">'+escape(emptyLabel)+'</td></tr>';
 const daily=!missing&&Array.isArray(data?.daily)?data.daily.filter(item=>selectedStation==='all'||item.station_id===selectedStation):[];
 $('analyticsDailyRows').innerHTML=daily.map(item=>'<tr><td>'+escape(item.day)+'</td><td>'+escape(item.station_name)+'</td><td>'+Number(item.sessions||0)+'</td><td>'+Math.floor(Number(item.listening_seconds||0)/3600)+'h '+Math.floor((Number(item.listening_seconds||0)%3600)/60)+'m</td></tr>').join('')||'<tr><td colspan="4" class="muted">'+escape(emptyLabel)+'</td></tr>';
}
function render(){setOptions();renderOverview();renderCompanies();renderStations();renderTracks();renderSources();renderAnnouncements();renderTeam();renderActivity();renderAnalytics();document.documentElement.lang=lang;document.querySelectorAll('[data-i18n]').forEach(el=>{const k=el.dataset.i18n;if(tr(k))el.textContent=tr(k);});$('pageTitle').textContent=tr(activePage==='library'?'library':activePage);$('languageSelect').value=lang;const readOnly=Boolean(remote)&&!canEdit(),notice=$('companyReadOnlyNotice');notice.hidden=!readOnly;notice.textContent=readOnly?tr('viewerReadOnlyNotice'):'';document.querySelectorAll('[data-action]').forEach(button=>{const action=button.dataset.action,teamAction=['add-invitation','revoke-invitation','remove-member','change-member-role','load-more-activity'].includes(action),allowed=teamAction?canManageMembers():action==='add-company'?canCreateCompany():action==='export-analytics'?true:canEdit();const demoUpload=!remote&&action==='upload-track-audio';if(action!=='export-analytics')button.disabled=!allowed||demoUpload;if(action==='add-company')button.hidden=!canCreateCompany();if(demoUpload)button.title=tr('demoTrackUploadUnavailable');else if(!allowed)button.title=action==='add-company'?'Platform administrator role required.':readOnly?tr('viewerReadOnly'):'This account has read-only access.';else button.removeAttribute('title');});if(!remote){$('apiConnect').textContent='Connect API';$('modeLabel').textContent=tr('localMode');$('modeLabel').classList.remove('connected');}updateModeLabels();}
function navigate(page){if((page==='team'||page==='activity')&&!canManageMembers()){toast('Company administrator role required.');return;}activePage=page;if(page==='analytics'&&remote)refreshAnalytics();if((page==='overview'||page==='stations')&&remote)refreshStations();if(page==='overview'&&remote)refreshHealth();document.querySelectorAll('.page').forEach(p=>p.classList.toggle('hidden',p.id!==page));document.querySelectorAll('.nav-item').forEach(b=>{const active=b.dataset.page===page;b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});$('pageTitle').textContent=tr(page==='library'?'library':page);closeMobileDrawer();}
async function addCompany(){const name=prompt('Company name:');if(!name?.trim())return;if(remote){try{await api('/api/v1/admin/companies','POST',{name:name.trim()});const c=await api('/api/v1/admin/companies');remote.companies=c.companies;await refreshRemote();toast('Company created');}catch(e){toast(e.message);}return;}const id='c-'+Date.now(),slug=name.trim().normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'company-'+id.slice(2);if(state.companies.some(c=>c.slug===slug)){toast('Company already exists');return;}state.companies.push({id,name:name.trim().slice(0,80),slug});state.stations.push({id:'s-'+Date.now(),companyId:id,name:name.trim()+' Radio',slug:slug+'-radio',streamUrl:'',active:true});save();toast('Company and station created');}
let trackFormRevision=0, rejectedTrackDraft=null;
function clearTrackFormDraft(){trackFormRevision++;rejectedTrackDraft=null;}
function beginTrackForm(id,rowVersion){
 const scope=remote,company=selectedCompany(),revision=++trackFormRevision;
 const prior=rejectedTrackDraft;
 rejectedTrackDraft=null;
 const draft=scope&&prior?.scope===scope&&prior.company===company&&prior.id===id&&prior.rowVersion===rowVersion?prior.fields:null;
 return {
  value:(key,fallback)=>draft?.[key]??fallback,
  flag:(key,fallback)=>draft?(draft[key]?'YES':'NO'):fallback,
  titlePrompt:'Track title:\n\n'+tr('rightsSaveGuidance')+(draft?'\n\n'+tr('trackRetryNotice'):''),
  verification:fallback=>draft?'':fallback,
  retain(error,fields){
   // A stale or uncertain response is not evidence that the write failed before commit.
   if(!scope||remote!==scope||selectedCompany()!==company||trackFormRevision!==revision||
      ![400,422].includes(error.status))return;
   const {title,artist,composer,album,category,license_type,license_source,license_proof_url,
    rights_holder,audio_url,license_expires_at,commercial_allowed,streaming_allowed}=fields;
   rejectedTrackDraft={scope,company,id,rowVersion,fields:{title,artist,composer,album,category,
    license_type,license_source,license_proof_url,rights_holder,audio_url:audio_url??'',
    license_expires_at:license_expires_at??'',commercial_allowed,streaming_allowed}};
  }
 };
}
function askTrackExpiry(initial=''){
 let label=tr('trackExpiryPrompt'),value=initial;
 while(true){
  const entered=prompt(label,value);
  if(entered===null)return null;
  const expiry=entered.trim();
  if(!expiry||validDateOnly(expiry))return expiry;
  value=entered;label=tr('trackExpiryInvalid');
 }
}
async function addTrack(){
 const form=beginTrackForm(null,null);
 const title=prompt(form.titlePrompt,form.value('title',''));if(!title?.trim())return;
 const artist=prompt('Artist / performer:',form.value('artist',''));if(!artist?.trim())return;
 const composer=prompt('Composer:',form.value('composer',''));if(composer===null)return;
 const album=prompt('Album:',form.value('album',''));if(album===null)return;
 const categoryText=prompt('Category:',form.value('category',''));if(categoryText===null)return;
 const category=categoryText||'Uncategorized';
 const licenseType=prompt('Exact license type or written agreement:',form.value('license_type',''));if(licenseType===null)return;
 const licenseSource=prompt('Original license/source URL or agreement reference:',form.value('license_source',''));if(licenseSource===null)return;
 const licenseProof=prompt('License proof URL (https://...):',form.value('license_proof_url',''));if(licenseProof===null)return;
 const rightsHolder=prompt('Rights holder:',form.value('rights_holder',''));if(rightsHolder===null)return;
 const audioUrl=prompt('Optional reference URL (not used for live broadcast):',form.value('audio_url',''));if(audioUrl===null)return;
 const commercialText=prompt('Commercial broadcast explicitly permitted? Type YES only if checked:',form.flag('commercial_allowed',''));if(commercialText===null)return;
 const streamingText=prompt('Internet streaming explicitly permitted? Type YES only if checked:',form.flag('streaming_allowed',''));if(streamingText===null)return;
 const verifiedText=prompt('Have you inspected the actual rights document? Type VERIFY:',form.verification(''));if(verifiedText===null)return;
 const expires=askTrackExpiry(form.value('license_expires_at',''));if(expires===null)return;
 const commercial=commercialText==='YES',streaming=streamingText==='YES',verified=verifiedText==='VERIFY';
 const track={title,artist,composer,album,category,licenseType,licenseSource,licenseProof,rightsHolder,audioUrl,commercialAllowed:commercial,streamingAllowed:streaming,licenseVerified:verified,expires};
 if(remote){const payload={title,artist,composer,album,category,license_type:licenseType,license_source:licenseSource,license_proof_url:licenseProof,rights_holder:rightsHolder,audio_url:audioUrl,commercial_allowed:commercial,streaming_allowed:streaming,license_verified:verified,license_expires_at:expires||null};try{const r=await api('/api/v1/admin/tracks','POST',payload);await refreshRemote();toast(r.policy_reason||'Track stored');}catch(e){form.retain(e,payload);toast(e.message);}return;}
 state.tracks.unshift({id:'t-'+Date.now(),companyId:selectedCompany(),...track});save();toast(eligible(track)?'Track eligible by entered metadata':'Track saved but blocked until rights are complete');
}
async function addSource(){const name=prompt('Source name:');if(!name?.trim())return;const url=prompt('HTTPS RSS/Atom feed URL:');if(!url)return;try{const u=new URL(url);if(u.protocol!=='https:'||['localhost','127.0.0.1','::1'].includes(u.hostname))throw new Error();}catch{toast('Only valid HTTPS feed URLs are accepted');return;}const language=(prompt('Original language: tg / ru / en','en')||'en').toLowerCase();if(!['tg','ru','en'].includes(language)){toast('Language must be tg, ru or en');return;}if(remote){try{await api('/api/v1/admin/sources','POST',{name:name.trim(),feed_url:url,original_language:language});await refreshRemote();toast('Source added to the collector');}catch(e){toast(e.message);}return;}state.sources.unshift({id:'src-'+Date.now(),companyId:selectedCompany(),name:name.trim(),url,language,enabled:true,createdAt:new Date().toISOString()});save();toast('Saved locally. Deploy the collector to start fetching.');}
async function addAnnouncement(){const a={id:'a-'+Date.now(),companyId:selectedCompany(),status:'draft'};for(const l of ['tg','ru','en']){a['title_'+l]=prompt('Title ('+l.toUpperCase()+'):')||'';a['body_'+l]=prompt('Message ('+l.toUpperCase()+'):')||'';}if(remote){try{await api('/api/v1/admin/announcements','POST',a);await refreshRemote();toast('Announcement draft saved');}catch(e){toast(e.message);}return;}state.announcements.unshift(a);save();toast(['tg','ru','en'].every(l=>a['title_'+l].trim()&&a['body_'+l].trim())?'Draft saved':'Draft saved; missing languages prevent approval');}
async function editStation(id){
 const station=state.stations.find(x=>x.id===id);if(!station)return;
 const name=prompt('Station name:',station.name||'');if(name===null)return;
 const description=prompt('Station description:',station.description||'');if(description===null)return;
 const activeDefault=(station.isActive??station.is_active)!==false?'YES':'NO';
 const activeText=prompt('Station active? Type YES to enable or NO to disable:',activeDefault);if(activeText===null)return;
 if(!name.trim()){toast('Station name is required.');return;}
 const isActive=activeText==='YES';
 try{
  if(remote)await api('/api/v1/admin/stations/'+id,'PATCH',{row_version:station.row_version,name,description,is_active:isActive});
  else Object.assign(station,{name:name.trim(),description:description.trim(),isActive});
  if(remote)await refreshRemote();else save();
  toast('Station details updated');
 }catch(error){if(remote&&error.status===409)void refreshRemote();toast(error.message);}
}
async function editTrack(id){
 const track=state.tracks.find(x=>x.id===id);if(!track)return;
 const form=beginTrackForm(id,track.row_version);
 const ask=(label,value)=>prompt(label,value??'');
 const title=ask(form.titlePrompt,form.value('title',track.title||''));if(title===null)return;
 const artist=ask('Artist / performer:',form.value('artist',track.artist||''));if(artist===null)return;
 const composer=ask('Composer:',form.value('composer',track.composer||''));if(composer===null)return;
 const album=ask('Album:',form.value('album',track.album||''));if(album===null)return;
 const category=ask('Category:',form.value('category',track.category||track.category_name||'Uncategorized'));if(category===null)return;
 const oldLicenseType=track.licenseType||track.license_type||'',licenseType=ask('Exact license type or written agreement:',form.value('license_type',oldLicenseType));if(licenseType===null)return;
 const oldLicenseSource=track.licenseSource||track.license_source||'',licenseSource=ask('Original license/source URL or agreement reference:',form.value('license_source',oldLicenseSource));if(licenseSource===null)return;
 const oldLicenseProof=track.licenseProof||track.license_proof_url||'',licenseProof=ask('License proof URL (HTTPS):',form.value('license_proof_url',oldLicenseProof));if(licenseProof===null)return;
 const oldRightsHolder=track.rightsHolder||track.rights_holder||'',rightsHolder=ask('Rights holder:',form.value('rights_holder',oldRightsHolder));if(rightsHolder===null)return;
 const oldAudioUrl=track.audioUrl||track.audio_url||'',audioUrl=ask('Optional reference URL (not used for live broadcast):',form.value('audio_url',oldAudioUrl));if(audioUrl===null)return;
 const oldExpiry=String(track.expires||track.license_expires_at||'').slice(0,10),expires=askTrackExpiry(form.value('license_expires_at',oldExpiry));if(expires===null)return;
 const oldCommercial=Boolean(track.commercialAllowed??track.commercial_allowed),oldStreaming=Boolean(track.streamingAllowed??track.streaming_allowed);
 const commercialText=ask('Commercial broadcast permitted? Type YES only if checked:',form.flag('commercial_allowed',oldCommercial?'YES':'NO'));if(commercialText===null)return;
 const streamingText=ask('Internet streaming permitted? Type YES only if checked:',form.flag('streaming_allowed',oldStreaming?'YES':'NO'));if(streamingText===null)return;
 const commercial=commercialText==='YES',streaming=streamingText==='YES';
 if(!title.trim()||!artist.trim()||!licenseType.trim()){toast('Title, artist and license type are required.');return;}
 const rightsChanged=licenseType.trim()!==oldLicenseType||licenseSource.trim()!==oldLicenseSource||licenseProof.trim()!==oldLicenseProof||rightsHolder.trim()!==oldRightsHolder||expires.trim()!==oldExpiry||commercial!==oldCommercial||streaming!==oldStreaming;
 const currentVerified=Boolean(track.licenseVerified??track.license_verified);
 const verification=ask('Type VERIFY only after checking the current rights document:',form.verification(rightsChanged?'':(currentVerified?'VERIFY':'')));if(verification===null)return;
 const licenseVerified=verification==='VERIFY';
 const payload={row_version:track.row_version,title,artist,composer,album,category,license_type:licenseType,license_source:licenseSource,license_proof_url:licenseProof,rights_holder:rightsHolder,audio_url:audioUrl.trim()||null,license_expires_at:expires.trim()||null,commercial_allowed:commercial,streaming_allowed:streaming,license_verified:licenseVerified};
 try{
  if(remote)await api('/api/v1/admin/tracks/'+id,'PATCH',payload);
  else Object.assign(track,{title,artist,composer,album,category,licenseType,licenseSource,licenseProof,rightsHolder,audioUrl,expires,commercialAllowed:commercial,streamingAllowed:streaming,licenseVerified});
  if(remote)await refreshRemote();else save();
  const updated=remote?state.tracks.find(x=>x.id===id):track;
  toast(updated&&eligible(updated)?'Track updated and eligible':'Track updated; broadcast remains blocked until rights are complete');
 }catch(error){form.retain(error,payload);if(remote&&error.status===409)void refreshRemote();toast(error.message);}
}
async function editAnnouncement(id){
 const item=state.announcements.find(x=>x.id===id);
 if(!item||!['draft','cancelled'].includes(item.status))return;
 const updated={};
 for(const language of ['tg','ru','en']){
  const title=prompt('Title ('+language.toUpperCase()+'):',item['title_'+language]||'');
  if(title===null)return;
  const body=prompt('Message ('+language.toUpperCase()+'):',item['body_'+language]||'');
  if(body===null)return;
  updated['title_'+language]=title;
  updated['body_'+language]=body;
 }
 try{
  if(remote)await api('/api/v1/admin/announcements/'+id,'PATCH',{status:'draft',row_version:item.row_version,...updated});
  else Object.assign(item,updated,{status:'draft'});
  if(remote)await refreshRemote();else save();
  toast('Announcement draft updated');
 }catch(error){if(remote&&error.status===409)void refreshRemote();toast(error.message);}
}
async function retryTts(id,kind){
 try{
  const path=kind==='info'?'/api/v1/admin/information/':'/api/v1/admin/announcements/';
  await api(path+encodeURIComponent(id)+'/retry-tts','POST');
  await refreshRemote();
  toast(tr('ttsRetryQueued'));
 }catch(error){if(remote&&error.status===409)void refreshRemote();toast(error.message);}
}
async function addInvitation(){
 if(!remote||!canManageMembers())return;
 const email=prompt(tr('inviteEmailPrompt'));if(email===null||!email.trim())return;
 const role=prompt(tr('inviteRolePrompt'),'editor');if(role===null)return;
 try{
  const result=await api('/api/v1/admin/invitations','POST',{email:email.trim(),role:role.trim()});
  const link=window.location.origin+'/invite?token='+encodeURIComponent(result.invitation.token);
  let copied=false;try{await navigator.clipboard.writeText(link);copied=true;}catch{}
  if(!copied)prompt(tr('inviteLinkCopyFallback'),link);
  await refreshRemote();toast(copied?tr('inviteLinkCopied'):tr('inviteCreated'));
 }catch(error){toast(error.message);}
}
async function revokeInvitation(id){
 if(!confirm(tr('confirmRevokeInvitation')))return;
 try{await api('/api/v1/admin/invitations/'+encodeURIComponent(id),'DELETE');await refreshRemote();toast(tr('invitationRevoked'));}catch(error){toast(error.message);}
}
async function removeMember(id){
 if(!confirm(tr('confirmRemoveMember')))return;
 try{await api('/api/v1/admin/members/'+encodeURIComponent(id),'DELETE');await refreshRemote();toast(tr('memberRemoved'));}catch(error){toast(error.message);}
}
async function changeMemberRole(id){
 const member=state.members.find(item=>item.id===id);if(!member)return;
 const allowed=remote?.user?.role==='platform_admin'?'viewer, editor, company_admin':'viewer, editor';
 const role=prompt(tr('memberRolePrompt')+' ['+allowed+']',member.role);if(role===null)return;
 try{await api('/api/v1/admin/members/'+encodeURIComponent(id),'PATCH',{role:role.trim()});await refreshRemote();}catch(error){toast(error.message);}
}
async function scheduleAnnouncement(id){
 const item=state.announcements.find(x=>x.id===id);
 if(!item||!['draft','approved','scheduled'].includes(item.status))return;
 if(!['tg','ru','en'].every(language=>(item['title_'+language]||'').trim()&&(item['body_'+language]||'').trim())){toast('Complete all three language versions before scheduling.');return;}
 let initial='';
 if(item.scheduled_at){const current=new Date(item.scheduled_at);if(Number.isFinite(current.getTime()))initial=new Date(current.getTime()-current.getTimezoneOffset()*60000).toISOString().slice(0,16);}
 const value=prompt('Local date and time (YYYY-MM-DDTHH:mm):',initial);
 if(value===null)return;
 const match=value.trim().match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
 if(!match){toast('Use YYYY-MM-DDTHH:mm in your local time.');return;}
 const [year,month,day,hour,minute]=match.slice(1).map(Number),date=new Date(year,month-1,day,hour,minute);
 if(year<1000||date.getFullYear()!==year||date.getMonth()!==month-1||date.getDate()!==day||date.getHours()!==hour||date.getMinutes()!==minute){toast('Enter a valid local date and time.');return;}
 if(date.getTime()<=Date.now()){toast('Choose a future date and time.');return;}
 const scheduledAt=date.toISOString();
 try{
  if(remote)await api('/api/v1/admin/announcements/'+id,'PATCH',{status:'scheduled',scheduled_at:scheduledAt,row_version:item.row_version});
  else Object.assign(item,{status:'scheduled',scheduled_at:scheduledAt});
  if(remote)await refreshRemote();else save();
  toast('Announcement scheduled');
 }catch(error){if(remote&&error.status===409)void refreshRemote();toast(error.message);}
}
async function cancelAnnouncement(id){
 const item=state.announcements.find(x=>x.id===id);
 if(!item||!['approved','scheduled'].includes(item.status))return;
 if(!confirm('Cancel this announcement? It will no longer appear in public updates.'))return;
 try{
  if(remote)await api('/api/v1/admin/announcements/'+id,'PATCH',{status:'cancelled',row_version:item.row_version});
  else item.status='cancelled';
  if(remote)await refreshRemote();else save();
  toast('Announcement cancelled');
 }catch(error){if(remote&&error.status===409)void refreshRemote();toast(error.message);}
}
async function setAnnouncementPriority(id){
 const item=state.announcements.find(value=>value.id===id);
 if(!item)return;
 const current=Number.isInteger(Number(item.priority))?Number(item.priority):0;
 const raw=prompt(tr('priorityPrompt'),String(current));
 if(raw===null)return;
 if(!/^[0-5]$/.test(raw.trim())){toast(tr('invalidPriority'));return;}
 const priority=Number(raw.trim());
 try{
  if(remote)await api('/api/v1/admin/announcements/'+id,'PATCH',{status:item.status,priority,row_version:item.row_version});
  else item.priority=priority;
  if(remote)await refreshRemote();else save();
  toast(tr('priorityUpdated'));
 }catch(error){if(remote&&error.status===409)void refreshRemote();toast(error.message);}
}
async function setAnnouncementExpiry(id){
 const item=state.announcements.find(value=>value.id===id);
 if(!item)return;
 const raw=prompt(tr('expiryPrompt'),item.expires_at||'');
 if(raw===null)return;
 const value=raw.trim();
 let expiresAt=null;
 if(value){
  if(!/(?:Z|[+-]\d{2}:\d{2})$/i.test(value)||!Number.isFinite(Date.parse(value))){toast(tr('invalidExpiry'));return;}
  const date=new Date(value),floor=Math.max(Date.now(),item.scheduled_at?Date.parse(item.scheduled_at):0);
  if(date.getTime()<=floor){toast(tr('invalidExpiry'));return;}
  expiresAt=date.toISOString();
 }
 try{
  if(remote)await api('/api/v1/admin/announcements/'+id,'PATCH',{status:item.status,expires_at:expiresAt,row_version:item.row_version});
  else item.expires_at=expiresAt;
  if(remote)await refreshRemote();else save();
  toast(tr('expiryUpdated'));
 }catch(error){if(remote&&error.status===409)void refreshRemote();toast(error.message);}
}
async function action(b){const id=b.dataset.id,a=b.dataset.action;if(['add-invitation','revoke-invitation','remove-member','change-member-role'].includes(a)&&!canManageMembers()){toast('Company administrator role required.');return;}if(a==='load-more-activity')return loadMoreActivity();if((a==='retry-info-tts'||a==='retry-announcement-tts')&&!canEdit()){toast(tr('viewerReadOnly'));return;}if(a==='retry-info-tts')return retryTts(id,'info');if(a==='retry-announcement-tts')return retryTts(id,'announcement');if(a==='add-invitation')return addInvitation();if(a==='revoke-invitation')return revokeInvitation(id);if(a==='remove-member')return removeMember(id);if(a==='change-member-role')return changeMemberRole(id);if(a==='add-company'&&!canCreateCompany()){toast('Platform administrator role required.');return;}if(a!=='add-company'&&a!=='export-analytics'&&!canEdit()){toast(tr('viewerReadOnly'));return;}if(a==='export-analytics')return exportAnalyticsCsv();if(a==='add-company')return addCompany();if(a==='add-track')return addTrack();if(a==='edit-track')return editTrack(id);if(a==='edit-station')return editStation(id);if(a==='add-source')return addSource();if(a==='add-announcement')return addAnnouncement();if(a==='edit-announcement')return editAnnouncement(id);if(a==='schedule-announcement')return scheduleAnnouncement(id);if(a==='set-announcement-priority')return setAnnouncementPriority(id);if(a==='set-announcement-expiry')return setAnnouncementExpiry(id);if(a==='cancel-announcement')return cancelAnnouncement(id);if(a==='upload-track-audio'){if(!remote){toast(tr('demoTrackUploadUnavailable'));return;}const picker=$('trackAudioFile');picker.dataset.trackId=id;picker.value='';picker.click();return;}if(a==='edit-stream'){const s=state.stations.find(x=>x.id===id);if(!s)return;const url=prompt('Public stream URL (https:// or http://):',s.streamUrl||s.stream_url||'');if(url===null)return;if(url){try{const parsed=new URL(url);if(parsed.protocol!=='https:'||!parsed.hostname||parsed.username||parsed.password)throw new Error();}catch{toast('Enter a public HTTPS URL without credentials');return;}}try{if(remote)await api('/api/v1/admin/stations/'+id,'PATCH',{stream_url:url.trim()||null});else s.streamUrl=url.trim();if(remote)await refreshRemote();else save();toast('Stream URL saved. Test it in listener app.');}catch(e){toast(e.message);}}if(a==='delete-track'){if(!confirm('Archive this track?'))return;try{if(remote)await api('/api/v1/admin/tracks/'+id,'DELETE');else state.tracks=state.tracks.filter(x=>x.id!==id);if(remote)await refreshRemote();else save();}catch(e){toast(e.message);}}if(a==='toggle-source'){const s=state.sources.find(x=>x.id===id);if(!s)return;try{if(remote)await api('/api/v1/admin/sources/'+id,'PATCH',{is_enabled:!s.enabled});else s.enabled=!s.enabled;if(remote)await refreshRemote();else save();}catch(e){toast(e.message);}}if(a==='approve-info'||a==='reject-info'){const status=a==='approve-info'?'approved':'rejected';try{const item=state.items.find(x=>x.id===id);if(!item)return;const translations={};if(status==='approved'){for(const l of ['tg','ru','en']){const useOriginal=item.original_language===l;const title=useOriginal?item.title:prompt('Title ('+l.toUpperCase()+'):',item['title_'+l]||'');if(title===null)return;const body=useOriginal?item.body:prompt('Text ('+l.toUpperCase()+'):',item['body_'+l]||'');if(body===null)return;translations['title_'+l]=title||'';translations['body_'+l]=body||'';}if(!['tg','ru','en'].every(l=>translations['title_'+l].trim()&&translations['body_'+l].trim())){toast(tr('announcementTranslationsRequired'));return;}}if(remote)await api('/api/v1/admin/information/'+id,'PATCH',{status,row_version:item.row_version,...translations});else Object.assign(item,translations,{status});if(remote)await refreshRemote();else save();}catch(e){if(remote&&e.status===409)void refreshRemote();toast(e.message);}}if(a==='approve-announcement'){const item=state.announcements.find(x=>x.id===id);if(!item)return;if(!['tg','ru','en'].every(l=>(item['title_'+l]||'').trim()&&(item['body_'+l]||'').trim())){toast(tr('announcementTranslationsRequired'));return;}try{if(remote)await api('/api/v1/admin/announcements/'+id,'PATCH',{status:'approved',row_version:item.row_version});else item.status='approved';if(remote)await refreshRemote();else save();toast(tr('announcementApproved'));}catch(e){if(remote&&e.status===409)void refreshRemote();toast(e.message);}}}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.page)navigate(b.dataset.page);if(b.dataset.go)navigate(b.dataset.go);if(b.dataset.action)action(b);});
// The mobile drawer is a disclosure, not a modal. Hidden links must not receive focus.
function closeMobileDrawer(restore=false){
  const sidebar=$('sidebar'),menu=$('menuBtn');
  if(sidebar.classList.contains('open')&&(restore||sidebar.contains(document.activeElement)))menu.focus();
  sidebar.classList.remove('open');
  menu.setAttribute('aria-expanded','false');
}
$('menuBtn').addEventListener('click',()=>{
  const sidebar=$('sidebar'),menu=$('menuBtn');
  if(sidebar.classList.contains('open')){closeMobileDrawer(true);return;}
  sidebar.classList.add('open');
  menu.setAttribute('aria-expanded','true');
  (sidebar.querySelector('.nav-item.active')||sidebar.querySelector('.nav-item'))?.focus();
});
const mobileDrawerMedia=window.matchMedia?.('(max-width:720px)');
mobileDrawerMedia?.addEventListener?.('change',e=>{
  const sidebar=$('sidebar');
  // On desktop the sidebar is permanent. Returning to mobile never reopens a stale drawer.
  if(e.matches&&sidebar.contains(document.activeElement))$('menuBtn').focus();
  sidebar.classList.remove('open');
  $('menuBtn').setAttribute('aria-expanded','false');
});
document.addEventListener('click',e=>{
  const sidebar=$('sidebar');
  if(!sidebar.classList.contains('open')||sidebar.contains(e.target)||$('menuBtn').contains(e.target))return;
  closeMobileDrawer();
});
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||$('apiLoginDialog').open||!$('sidebar').classList.contains('open'))return;
  closeMobileDrawer(true);
});

$('companySelect').addEventListener('change',changeCompany);
$('clearTrackFilters').addEventListener('click',clearTrackFilters);
$('reviewStatusFilter').addEventListener('change',render);
$('languageSelect').addEventListener('change',e=>{lang=['en','ru','tg'].includes(e.target.value)?e.target.value:'en';storageSet('localStorage','wayline-language',lang);render();});
$('analyticsRetry').addEventListener('click',()=>{if(remote&&currentAnalyticsView()?.error)void refreshAnalytics();});
$('trackSearch').addEventListener('input',renderTracks);$('categoryFilter').addEventListener('change',renderTracks);$('analyticsRange').addEventListener('change',e=>{const value=Number(e.target.value);analyticsDays=[7,14,30].includes(value)?value:7;if(remote)refreshAnalytics();});$('analyticsStationFilter').addEventListener('change',chooseAnalyticsStation);
 $('trackAudioFile').addEventListener('change',async e=>{const file=e.target.files?.[0],id=e.target.dataset.trackId;if(!file||!id||!remote)return;const extension=file.name.split('.').pop().toLowerCase();try{const response=await fetch(apiBase()+'/api/v1/admin/tracks/'+encodeURIComponent(id)+'/audio',{method:'POST',headers:{authorization:'Bearer '+remote.token,'x-company-id':selectedCompany(),'content-type':file.type||'application/octet-stream','x-audio-filename':'track.'+extension},body:file,signal:AbortSignal.timeout(300000)});const payload=await response.json().catch(()=>({}));if(!response.ok)throw new Error(payload.error||'Audio upload failed ('+response.status+')');await refreshRemote();toast('Audio uploaded. The broadcaster will start when rights are cleared.');}catch(error){toast(error.message);}finally{e.target.value='';}});
function openLoginDialog(){
  const dialog=$('apiLoginDialog');
  if(dialog.open)return;
  if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
  $('apiLoginEmail').focus();
}
$('apiLoginDialog').addEventListener('keydown',e=>{
  if(e.key!=='Tab'||e.altKey||e.ctrlKey||e.metaKey)return;
  const dialog=$('apiLoginDialog');
  if(!dialog.open)return;
  const controls=[...dialog.querySelectorAll('input:not([disabled]),button:not([disabled])')].filter(el=>el.tabIndex>=0&&el.getClientRects().length);
  const first=controls[0],last=controls[controls.length-1];
  if(!first)return;
  // Native modal makes the page inert; explicit boundary wrap also keeps focus out of browser chrome.
  if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
  else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
});
 $('apiLoginForm').addEventListener('submit',e=>{e.preventDefault();connect($('apiLoginEmail').value.trim(),$('apiLoginPassword').value);});
 $('apiLoginCancel').addEventListener('click',()=>$('apiLoginDialog').close());
 $('apiLoginDialog').addEventListener('click',e=>{if(e.target===$('apiLoginDialog'))$('apiLoginDialog').close();});
 $('apiConnect').addEventListener('click',()=>remote?disconnect():openLoginDialog());
window.setInterval(()=>{if(remote&&activePage==='analytics'&&!document.hidden)refreshAnalytics();},15000);window.setInterval(()=>{if(remote&&!document.hidden&&(activePage==='overview'||activePage==='stations'))refreshStations();},15000);window.setInterval(()=>{if(remote&&!document.hidden&&activePage==='overview')refreshHealth();},15000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&remote){if(activePage==='analytics')refreshAnalytics();if(activePage==='overview'||activePage==='stations')refreshStations();if(activePage==='overview')refreshHealth();}});
window.addEventListener('storage',e=>{if(e.key===KEY&&!remote){state=loadLocal();render();}});
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
render();navigate('overview');if(remote){$('apiConnect').textContent='Disconnect API';$('modeLabel').textContent='CONNECTING API';$('modeLabel').classList.remove('connected');updateModeLabels();$('companySelect').value=remote.companies?.[0]?.id||'';refreshRemote();}
})();
