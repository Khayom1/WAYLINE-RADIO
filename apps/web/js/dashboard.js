(() => {
'use strict';
if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));
const KEY='wayline-radio:workspace:v2',SESSION='wayline-radio:api-session:v1', $=id=>document.getElementById(id);
function storageGet(name,key){try{return window[name].getItem(key);}catch{return null;}}
function storageSet(name,key,value){try{window[name].setItem(key,value);return true;}catch{return false;}}
function storageRemove(name,key){try{window[name].removeItem(key);}catch{}}
const dict={
en:{rightUnverified:"License not verified",rightCommercial:"Commercial permission missing",rightStreaming:"Streaming permission missing",rightType:"License type missing",rightProof:"Valid HTTPS license proof missing",rightHolder:"Rights holder missing",rightExpiry:"License expired or invalid expiry date",rightManaged:"Normalized managed MP3 upload required",trackEligible:"Eligible",trackBlocked:"Blocked",trackAudioUploaded:"Audio path recorded",trackNoAudio:"No audio path",trackEdit:"Edit",trackArchive:"Archive",trackNoMatches:"No tracks match. Add only content you are authorized to broadcast.",trackNoBlocked:"No blocked tracks in this company.",trackUncategorized:"Uncategorized",apiObserved:'API responded',httpObserved:'Streaming HTTP reachable (legacy report)',heartbeatObserved:'Recent heartbeat',healthUnknown:'No current report',publicPlayback:'Public audio playback',playbackUnchecked:'Not checked',mountReported:'Mount reported by server',mountUnknown:'Mount not confirmed',externalConfigured:'External URL configured',stationMissing:'Station not configured',workspace:'WORKSPACE',dailyTrend:'Daily listening trend',day:'Day',published:'Published',ttsAudioReady:'Audio ready',ttsAudioPending:'Audio generation pending',ttsAudioRetry:'Retry scheduled',ttsAudioError:'Audio generation failed',ttsAudioMissing:'Audio not generated',ttsLanguages:'Languages',ttsAttempts:'Attempts',apiDatabase:'API / database',streamingEngine:'Streaming engine',collectorWorker:'Collector worker',broadcasterWorker:'Broadcaster worker',workerStale:'Heartbeat stale',workerMissing:'No heartbeat',ready:'Ready',unavailable:'Unavailable',connectApi:'Connect API',lastChecked:'Last checked',neverChecked:'Not checked yet',sourceError:'Collector error',sourceHealthy:'Healthy',sourceStale:'Stale',sourceNeverChecked:'Not checked',allStations:'All stations',averageSession:'Average session',last7Days:'Last 7 days',last14Days:'Last 14 days',last30Days:'Last 30 days',exportCsv:'Export CSV',analytics:'Audience analytics',analyticsDesc:'Listener sessions and listening time for the selected company.',sessions:'Sessions',activeListeners:'Active listeners',listeningTime:'Listening time',sessions24h:'Last 24 hours',analyticsConnect:'Connect the API to view audience analytics.',noAnalytics:'No completed listener sessions in this period.',overview:'Overview',companies:'Companies',stations:'Stations',library:'Music library',information:'Information intake',announcements:'Announcements',priority:'Priority',setPriority:'Set priority',expiry:'Expires',setExpiry:'Set expiry',expiryPrompt:'Expiry (ISO-8601 with timezone; blank clears):',expiryUpdated:'Announcement expiry updated.',invalidExpiry:'Enter a future ISO-8601 timestamp with timezone.',priorityPrompt:'Priority (0 normal, 5 highest):',priorityUpdated:'Announcement priority updated.',invalidPriority:'Priority must be an integer from 0 to 5.',rights:'Rights & licensing',listener:'Listener app',localMode:'LOCAL DEMO MODE',localDesc:'Changes stay in this browser',networkOverview:'NETWORK OVERVIEW',radioOperations:'Radio operations',overviewDesc:'A clear view of your company radio network.',addCompany:'Add company',registeredCompanies:'Registered companies',configuredStations:'Configured stations',musicTracks:'Music tracks',rightsChecked:'Rights-controlled library',pendingItems:'Pending items',reviewBeforeAir:'Review before broadcast',companyStations:'Company stations',separateStations:'Separate radio environments',viewAll:'View all →',broadcastReadiness:'Broadcast readiness',basedOnConfig:'Based on current configuration',safetyFirst:'Rights first',musicBlocked:'Unverified music is blocked',rightsNote:'A track needs valid proof plus commercial and internet-streaming permission before broadcast.',honestDemo:'Environment status',demoNote:'Local demo data stays in this browser. Connect the API for shared company data.',companiesDesc:'Create and manage separate company environments.',stationsDesc:'Configure each company public audio stream.',station:'Station',company:'Company',status:'Status',libraryDesc:'Every track must carry rights metadata before broadcast.',addTrack:'Add track',track:'Track',artist:'Artist',category:'Category',license:'License',broadcast:'Broadcast',rightsDisclaimer:'Rights status is an administrative record, not legal certification.',informationDesc:'RSS/Atom collection feeds a review queue; nothing goes on air automatically.',addSource:'Add source',sources:'Configured sources',reviewQueue:'Review queue',reviewDesc:'Approve or reject collected information.',announcementsDesc:'Prepare company messages in all three languages. The listener PWA can play TTS overlays; direct Icecast stays music-only.',createAnnouncement:'Create announcement',threeLanguagesRequired:'Three language versions required',announcementRule:'Tajik, Russian and English must all be complete before approval.',announcementApproved:'Announcement approved. The listener PWA can auto-play its TTS overlay when audio is ready; direct Icecast streams remain music-only.',rightsPageDesc:'Review ownership and permitted-use records.',requiredMetadata:'Required track metadata',meta1:'Artist, composer and rights holder',meta2:'License type and original source',meta3:'Evidence or written permission',meta4:'Commercial broadcast permission',meta5:'Internet streaming permission',meta6:'Territory and expiry date',eligibilityRule:'Broadcast eligibility rule',eligibilityDesc:'A track is eligible only when every required rights flag is confirmed and the license is still valid.',noLegalGuarantee:'The platform cannot independently certify a license or its territory.',blockedTracks:'Tracks not cleared for broadcast',reason:'Reason',uploadAudio:'Upload audio',retryTts:'Retry audio',ttsRetryQueued:'Audio retry queued.',activity:'Activity log',activityDesc:'Review company-scoped administrative and worker actions.',loadMore:'Load more',noActivity:'No company activity recorded yet.',team:'Team & access',teamDesc:'Manage company members and secure invitations.',inviteMember:'Invite member',members:'Company members',invitations:'Pending invitations',manualInviteDelivery:'Invitation delivery is manual',manualInviteDeliveryDesc:'Create a one-time link, copy it and send it through your trusted channel. Links expire after seven days.',inviteEmailPrompt:'Email address to invite:',inviteRolePrompt:'Role: viewer or editor (platform administrators may also choose company_admin):',inviteCreated:'Invitation created. Send the copied link to the invited person.',inviteLinkCopied:'Invitation link copied.',inviteLinkCopyFallback:'Copy this invitation link:',noMembers:'No company members found.',noInvitations:'No pending invitations.',memberRole:'Role',changeMemberRole:'Change role',removeMember:'Remove member',revokeInvitation:'Revoke invitation',confirmRemoveMember:'Remove this person from the company?',confirmRevokeInvitation:'Revoke this invitation?',memberRemoved:'Company access removed.',invitationRevoked:'Invitation revoked.',memberRolePrompt:'New role (viewer or editor; platform administrators may also choose company_admin):'},
ru:{rightUnverified:"Лицензия не проверена",rightCommercial:"Нет разрешения на коммерческое использование",rightStreaming:"Нет разрешения на интернет-вещание",rightType:"Тип лицензии не указан",rightProof:"Нет действительной ссылки HTTPS на подтверждение лицензии",rightHolder:"Правообладатель не указан",rightExpiry:"Лицензия истекла или дата недействительна",rightManaged:"Требуется управляемый нормализованный MP3",trackEligible:"Допущено",trackBlocked:"Заблокировано",trackAudioUploaded:"Путь к аудио записан",trackNoAudio:"Нет пути к аудио",trackEdit:"Изменить",trackArchive:"В архив",trackNoMatches:"Нет подходящих треков. Добавляйте только материалы, на которые у вас есть права вещания.",trackNoBlocked:"В этой компании нет заблокированных треков.",trackUncategorized:"Без категории",apiObserved:'API ответил',httpObserved:'HTTP сервера доступен (старый формат)',heartbeatObserved:'Недавний сигнал',healthUnknown:'Нет актуальных данных',publicPlayback:'Публичное воспроизведение',playbackUnchecked:'Не проверено',mountReported:'Сервер сообщил о потоке',mountUnknown:'Поток не подтверждён',externalConfigured:'Внешний URL настроен',stationMissing:'Станция не настроена',workspace:'РАБОЧАЯ ОБЛАСТЬ',dailyTrend:'Ежедневная статистика прослушивания',day:'День',published:'Опубликовано',ttsAudioReady:'Аудио готово',ttsAudioPending:'Ожидается генерация аудио',ttsAudioRetry:'Повтор запланирован',ttsAudioError:'Ошибка генерации аудио',ttsAudioMissing:'Аудио не создано',ttsLanguages:'Языки',ttsAttempts:'Попытки',apiDatabase:'API / база данных',streamingEngine:'Потоковый сервер',collectorWorker:'Сборщик данных',broadcasterWorker:'Вещательный модуль',workerStale:'Сигнал устарел',workerMissing:'Нет сигнала',ready:'Готово',unavailable:'Недоступно',connectApi:'Подключите API',lastChecked:'Последняя проверка',neverChecked:'Ещё не проверялся',sourceError:'Ошибка сборщика',sourceHealthy:'Работает',sourceStale:'Устарел',sourceNeverChecked:'Не проверялся',allStations:'Все станции',averageSession:'Средний сеанс',last7Days:'Последние 7 дней',last14Days:'Последние 14 дней',last30Days:'Последние 30 дней',exportCsv:'Экспорт CSV',analytics:'Аналитика аудитории',analyticsDesc:'Сеансы прослушивания и время эфира для выбранной компании.',sessions:'Сеансы',activeListeners:'Слушатели сейчас',listeningTime:'Время прослушивания',sessions24h:'За 24 часа',analyticsConnect:'Подключите API, чтобы увидеть аналитику аудитории.',noAnalytics:'За этот период завершённых сеансов нет.',overview:'Обзор',companies:'Компании',stations:'Станции',library:'Музыкальная библиотека',information:'Сбор информации',announcements:'Объявления',priority:'Приоритет',setPriority:'Изменить приоритет',expiry:'Истекает',setExpiry:'Срок действия',expiryPrompt:'Срок действия (ISO-8601 с часовым поясом; пусто — снять):',expiryUpdated:'Срок объявления обновлён.',invalidExpiry:'Укажите будущую дату ISO-8601 с часовым поясом.',priorityPrompt:'Приоритет (0 обычный, 5 высший):',priorityUpdated:'Приоритет объявления обновлён.',invalidPriority:'Приоритет должен быть целым числом от 0 до 5.',rights:'Права и лицензии',listener:'Приложение слушателя',localMode:'ЛОКАЛЬНЫЙ ДЕМО-РЕЖИМ',localDesc:'Изменения хранятся в этом браузере',networkOverview:'ОБЗОР СЕТИ',radioOperations:'Работа радиосети',overviewDesc:'Обзор радиосети вашей компании.',addCompany:'Добавить компанию',registeredCompanies:'Зарегистрированные компании',configuredStations:'Настроенные станции',musicTracks:'Музыкальные треки',rightsChecked:'Библиотека с проверкой прав',pendingItems:'Ожидают проверки',reviewBeforeAir:'Проверить до эфира',companyStations:'Радиостанции компаний',separateStations:'Отдельные радиосреды',viewAll:'Все →',broadcastReadiness:'Готовность к эфиру',basedOnConfig:'По текущей конфигурации',safetyFirst:'Сначала права',musicBlocked:'Непроверенная музыка заблокирована',rightsNote:'Для эфира нужны доказательство прав и разрешения на коммерческое использование и интернет-вещание.',honestDemo:'Статус среды',demoNote:'Демо-данные хранятся в браузере. Подключите API для общей базы компаний.',companiesDesc:'Создание отдельных сред компаний.',stationsDesc:'Настройка публичного аудиопотока компании.',station:'Станция',company:'Компания',status:'Статус',libraryDesc:'У каждого трека должны быть указаны права.',addTrack:'Добавить трек',track:'Трек',artist:'Исполнитель',category:'Категория',license:'Лицензия',broadcast:'Эфир',rightsDisclaimer:'Статус прав — административная запись, а не юридическая сертификация.',informationDesc:'RSS/Atom-источники попадают в очередь проверки; автоматического эфира нет.',addSource:'Добавить источник',sources:'Источники',reviewQueue:'Очередь проверки',reviewDesc:'Одобрите или отклоните собранную информацию.',announcementsDesc:'Готовьте объявления на трёх языках. PWA слушателя воспроизводит TTS поверх музыки; прямой Icecast остаётся музыкальным.',createAnnouncement:'Создать объявление',threeLanguagesRequired:'Нужны три языковые версии',announcementRule:'Для одобрения нужны полные тексты на таджикском, русском и английском.',announcementApproved:'Объявление одобрено. PWA слушателя может автоматически воспроизвести TTS поверх музыки, когда аудио будет готово; прямые потоки Icecast остаются музыкальными.',rightsPageDesc:'Учёт авторства и разрешённого использования.',requiredMetadata:'Обязательные данные трека',meta1:'Исполнитель, композитор и правообладатель',meta2:'Тип лицензии и исходный источник',meta3:'Доказательство или письменное разрешение',meta4:'Разрешение на коммерческое вещание',meta5:'Разрешение на интернет-вещание',meta6:'Территория и срок действия',eligibilityRule:'Условие допуска в эфир',eligibilityDesc:'Все разрешения должны быть подтверждены, а лицензия — действовать.',noLegalGuarantee:'Платформа не может самостоятельно подтвердить лицензию и её территорию.',blockedTracks:'Треки без допуска в эфир',reason:'Причина',uploadAudio:'Загрузить аудио',retryTts:'Повторить аудио',ttsRetryQueued:'Повторная генерация аудио поставлена в очередь.',activity:'Журнал действий',activityDesc:'История административных действий компании и рабочих процессов.',loadMore:'Загрузить ещё',noActivity:'Действий компании пока нет.',team:'Команда и доступ',teamDesc:'Управление участниками компании и приглашениями.',inviteMember:'Пригласить участника',members:'Участники компании',invitations:'Ожидающие приглашения',manualInviteDelivery:'Отправка приглашения вручную',manualInviteDeliveryDesc:'Создайте одноразовую ссылку, скопируйте её и отправьте по доверенному каналу. Ссылка действует семь дней.',inviteEmailPrompt:'Email для приглашения:',inviteRolePrompt:'Роль: viewer или editor (администратор платформы также может выбрать company_admin):',inviteCreated:'Приглашение создано. Отправьте ссылку приглашённому.',inviteLinkCopied:'Ссылка приглашения скопирована.',inviteLinkCopyFallback:'Скопируйте ссылку приглашения:',noMembers:'Участники компании не найдены.',noInvitations:'Нет ожидающих приглашений.',memberRole:'Роль',changeMemberRole:'Изменить роль',removeMember:'Удалить участника',revokeInvitation:'Отозвать приглашение',confirmRemoveMember:'Удалить доступ этого пользователя к компании?',confirmRevokeInvitation:'Отозвать это приглашение?',memberRemoved:'Доступ к компании удалён.',invitationRevoked:'Приглашение отозвано.',memberRolePrompt:'Новая роль (viewer или editor; администратор платформы также может выбрать company_admin):'},
tg:{rightUnverified:"Иҷозатнома санҷида нашудааст",rightCommercial:"Иҷозати истифодаи тиҷоратӣ нест",rightStreaming:"Иҷозати пахши интернетӣ нест",rightType:"Навъи иҷозатнома нишон дода нашудааст",rightProof:"Истиноди дурусти HTTPS ба далели иҷозатнома нест",rightHolder:"Соҳиби ҳуқуқ нишон дода нашудааст",rightExpiry:"Муҳлати иҷозатнома гузаштааст ё сана нодуруст аст",rightManaged:"Боргузории MP3-и идорашаванда ва меъёрӣ лозим аст",trackEligible:"Иҷозат дорад",trackBlocked:"Манъ шудааст",trackAudioUploaded:"Масири аудио сабт шудааст",trackNoAudio:"Масири аудио нест",trackEdit:"Таҳрир",trackArchive:"Бойгонӣ",trackNoMatches:"Сабти мувофиқ нест. Танҳо маводи дорои иҷозати пахшро илова кунед.",trackNoBlocked:"Дар ин ширкат сабти манъшуда нест.",trackUncategorized:"Бе гурӯҳ",apiObserved:'API ҷавоб дод',httpObserved:'HTTP-и сервер дастрас (гузориши пешина)',heartbeatObserved:'Сигнали нав',healthUnknown:'Гузориши ҷорӣ нест',publicPlayback:'Навозиши умумии аудио',playbackUnchecked:'Санҷида нашудааст',mountReported:'Сервер аз ҷараён хабар дод',mountUnknown:'Ҷараён тасдиқ нашудааст',externalConfigured:'URL-и беруна танзим шудааст',stationMissing:'Радио танзим нашудааст',workspace:'ФАЗОИ КОРӢ',dailyTrend:'Омори ҳаррӯзаи гӯшкунӣ',day:'Рӯз',published:'Нашр шуд',ttsAudioReady:'Аудио омода аст',ttsAudioPending:'Сохтани аудио интизор аст',ttsAudioRetry:'Кӯшиши навбатӣ ба нақша гирифта шуд',ttsAudioError:'Хатои сохтани аудио',ttsAudioMissing:'Аудио сохта нашудааст',ttsLanguages:'Забонҳо',ttsAttempts:'Кӯшишҳо',apiDatabase:'API / пойгоҳи додаҳо',streamingEngine:'Сервери пахш',collectorWorker:'Ҷамъоварии маълумот',broadcasterWorker:'Модули пахш',workerStale:'Сигнал кӯҳна аст',workerMissing:'Сигнал нест',ready:'Омода',unavailable:'Дастнорас',connectApi:'API-ро пайваст кунед',lastChecked:'Санҷиши охирин',neverChecked:'Ҳанӯз санҷида нашудааст',sourceError:'Хатои ҷамъоварӣ',sourceHealthy:'Фаъол',sourceStale:'Кӯҳна',sourceNeverChecked:'Санҷида нашудааст',allStations:'Ҳамаи радиоҳо',averageSession:'Давомнокии миёна',last7Days:'7 рӯзи охир',last14Days:'14 рӯзи охир',last30Days:'30 рӯзи охир',exportCsv:'Содироти CSV',analytics:'Таҳлили шунавандагон',analyticsDesc:'Сеансҳои гӯшкунӣ ва вақти шунидани радиои ширкати интихобшуда.',sessions:'Сеансҳо',activeListeners:'Шунавандагони фаъол',listeningTime:'Вақти гӯшкунӣ',sessions24h:'24 соати охир',analyticsConnect:'Барои дидани таҳлил ба API пайваст шавед.',noAnalytics:'Дар ин давра сеанси анҷомёфта нест.',overview:'Шарҳи умумӣ',companies:'Ширкатҳо',stations:'Радиостансияҳо',library:'Китобхонаи мусиқӣ',information:'Ҷамъоварии маълумот',announcements:'Эълонҳо',priority:'Афзалият',setPriority:'Тағйири афзалият',expiry:'Муҳлат',setExpiry:'Тағйири муҳлат',expiryPrompt:'Муҳлат (ISO-8601 бо минтақаи вақт; холӣ — бекор кардан):',expiryUpdated:'Муҳлати эълон нав шуд.',invalidExpiry:'Санаи ояндаи ISO-8601 бо минтақаи вақт ворид кунед.',priorityPrompt:'Афзалият (0 одӣ, 5 баландтарин):',priorityUpdated:'Афзалияти эълон нав шуд.',invalidPriority:'Афзалият бояд адади бутуни аз 0 то 5 бошад.',rights:'Ҳуқуқ ва литсензия',listener:'Барномаи шунаванда',localMode:'РЕЖИМИ НАМОИШӢ',localDesc:'Тағйирот дар браузер мемонад',networkOverview:'ШАРҲИ ШАБАКА',radioOperations:'Идоракунии радио',overviewDesc:'Вазъи радиои ширкатҳои шумо.',addCompany:'Иловаи ширкат',registeredCompanies:'Ширкатҳои сабтшуда',configuredStations:'Радиостансияҳои танзимшуда',musicTracks:'Сурудҳо',rightsChecked:'Китобхонаи ҳуқуқаш санҷидашуда',pendingItems:'Дар навбати санҷиш',reviewBeforeAir:'Пеш аз эфир санҷед',companyStations:'Радиои ширкатҳо',separateStations:'Муҳити алоҳида барои ҳар ширкат',viewAll:'Ҳамаро бин →',broadcastReadiness:'Омодагӣ ба эфир',basedOnConfig:'Аз рӯи танзимоти ҷорӣ',safetyFirst:'Аввал ҳуқуқ',musicBlocked:'Мусиқии тасдиқнашуда баста аст',rightsNote:'Барои эфир далели ҳуқуқ ва иҷозати истифодаи тиҷоратӣ ва пахши интернетӣ зарур аст.',honestDemo:'Вазъи муҳит',demoNote:'Маълумоти намоишӣ дар браузер мемонад. Барои маълумоти муштарак ба API пайваст шавед.',companiesDesc:'Сохтан ва идора кардани муҳити ширкатҳо.',stationsDesc:'Танзими ҷараёни аудио барои ҳар ширкат.',station:'Радио',company:'Ширкат',status:'Вазъият',libraryDesc:'Пеш аз эфир ҳуқуқи ҳар суруд бояд сабт шавад.',addTrack:'Иловаи суруд',track:'Суруд',artist:'Иҷрокунанда',category:'Категория',license:'Литсензия',broadcast:'Эфир',rightsDisclaimer:'Вазъи ҳуқуқ сабти маъмурӣ аст, на тасдиқи мустақили ҳуқуқӣ.',informationDesc:'Маълумоти RSS/Atom ба навбати санҷиш меояд; худкор пахш намешавад.',addSource:'Иловаи манбаъ',sources:'Манбаъҳои пайвастшуда',reviewQueue:'Навбати санҷиш',reviewDesc:'Маълумоти ҷамъшударо тасдиқ ё рад кунед.',announcementsDesc:'Эълонҳои ширкатро бо се забон омода кунед. PWA-и шунаванда TTS-ро болои мусиқӣ пахш мекунад; Icecast мустақим танҳо мусиқӣ мемонад.',createAnnouncement:'Сохтани эълон',threeLanguagesRequired:'Се забон ҳатмист',announcementRule:'Барои тасдиқ матнҳои тоҷикӣ, русӣ ва англисӣ бояд пур бошанд.',announcementApproved:'Эълон тасдиқ шуд. PWA-и шунаванда баъди омода шудани аудио метавонад TTS-ро болои мусиқӣ худкор пахш кунад; ҷараёни мустақими Icecast танҳо мусиқӣ мемонад.',rightsPageDesc:'Назорати муаллифӣ ва иҷозати истифода.',requiredMetadata:'Маълумоти ҳатмии суруд',meta1:'Иҷрокунанда, оҳангсоз ва соҳиби ҳуқуқ',meta2:'Навъи литсензия ва манбаи аслӣ',meta3:'Далел ё иҷозати хаттӣ',meta4:'Иҷозати пахши тиҷоратӣ',meta5:'Иҷозати пахши интернетӣ',meta6:'Ҳудуди истифода ва муҳлати иҷозат',eligibilityRule:'Шарти иҷозат ба эфир',eligibilityDesc:'Ҳамаи иҷозатҳо бояд тасдиқ шаванд ва литсензия муҳлаташ нагузашта бошад.',noLegalGuarantee:'Система аслияти ҳуҷҷат ё ҳудуди ҳуқуқиро мустақилона тасдиқ карда наметавонад.',blockedTracks:'Сурудҳои ҳанӯз иҷозатнадошта',reason:'Сабаб',uploadAudio:'Боркунии аудио',retryTts:'Аз нав сохтани аудио',ttsRetryQueued:'Сохтани такрории аудио ба навбат гузошта шуд.',activity:'Таърихи амалҳо',activityDesc:'Намоиши амалҳои маъмурӣ ва кори worker-ҳои ширкат.',loadMore:'Бештар нишон деҳ',noActivity:'Ҳоло амали сабтшуда нест.',team:'Даста ва дастрасӣ',teamDesc:'Идоракунии аъзои ширкат ва даъватҳо.',inviteMember:'Даъвати аъзо',members:'Аъзои ширкат',invitations:'Даъватҳои интизор',manualInviteDelivery:'Фиристодани даъват дастӣ аст',manualInviteDeliveryDesc:'Пайванди яккарата созед, нусха бардоред ва тавассути канали боэътимод фиристед. Пайванд 7 рӯз эътибор дорад.',inviteEmailPrompt:'Email барои даъват:',inviteRolePrompt:'Нақш: viewer ё editor (администратори платформа метавонад company_admin интихоб кунад):',inviteCreated:'Даъват сохта шуд. Пайвандро ба шахси даъватшуда фиристед.',inviteLinkCopied:'Пайванди даъват нусха шуд.',inviteLinkCopyFallback:'Пайванди даъватро нусха бардоред:',noMembers:'Аъзои ширкат ёфт нашуд.',noInvitations:'Даъвати интизор нест.',memberRole:'Нақш',changeMemberRole:'Тағйири нақш',removeMember:'Ҳазфи аъзо',revokeInvitation:'Бекор кардани даъват',confirmRemoveMember:'Дастрасии ин шахсро аз ширкат гирем?',confirmRevokeInvitation:'Ин даъватро бекор кунем?',memberRemoved:'Дастрасии ширкат ҳазф шуд.',invitationRevoked:'Даъват бекор шуд.',memberRolePrompt:'Нақши нав (viewer ё editor; администратори платформа метавонад company_admin интихоб кунад):'}
};
Object.assign(dict.en,{"scheduleDatePrompt":"Local date and time (YYYY-MM-DDTHH:mm), using this device's timezone:","scheduleIncomplete":"Complete all three language versions before scheduling.","scheduleFormat":"Use YYYY-MM-DDTHH:mm in your local time.","scheduleInvalid":"Enter a valid, unambiguous local date and time.","scheduleFuture":"Choose a future date and time.","scheduleDone":"Announcement scheduled.","scheduleExpiry":"Existing expiry must be a valid time later than publication."});
Object.assign(dict.ru,{"scheduleDatePrompt":"Местные дата и время (ГГГГ-ММ-ДДTЧЧ:ММ), часовой пояс устройства:","scheduleIncomplete":"Заполните все три языковые версии перед планированием.","scheduleFormat":"Используйте формат YYYY-MM-DDTHH:mm в местном времени.","scheduleInvalid":"Укажите действительные однозначные местные дату и время.","scheduleFuture":"Выберите будущие дату и время.","scheduleDone":"Объявление запланировано.","scheduleExpiry":"Срок действия должен быть действительной датой позже публикации."});
Object.assign(dict.tg,{"scheduleDatePrompt":"Сана ва вақти маҳаллӣ (YYYY-MM-DDTHH:mm), минтақаи вақти дастгоҳ:","scheduleIncomplete":"Пеш аз нақшагирӣ ҳамаи се нусхаи забониро пур кунед.","scheduleFormat":"Формати YYYY-MM-DDTHH:mm-ро бо вақти маҳаллӣ истифода баред.","scheduleInvalid":"Сана ва вақти дурусти бидуни номуайяниро ворид кунед.","scheduleFuture":"Сана ва вақти ояндаро интихоб кунед.","scheduleDone":"Эълон ба нақша гирифта шуд.","scheduleExpiry":"Муҳлати мавҷуда бояд вақти дурусти баъд аз нашр бошад."});
const base=()=>({companies:[{id:'cnu',name:'CNU',slug:'cnu',default_language:'en'},{id:'etl',name:'ETL',slug:'etl',default_language:'en'}],stations:[{id:'cnu-station',company_id:'cnu',companyId:'cnu',name:'CNU Radio',slug:'cnu-radio',stream_url:'',streamUrl:'',active:true},{id:'etl-station',company_id:'etl',companyId:'etl',name:'ETL Radio',slug:'etl-radio',stream_url:'',streamUrl:'',active:true}],tracks:[],sources:[],items:[],announcements:[],analytics:null,health:null,members:[],invitations:[],auditLogs:[],auditOffset:0,auditHasMore:false});
function loadLocal(){try{const v=JSON.parse(storageGet('localStorage',KEY));return v&&Array.isArray(v.companies)&&Array.isArray(v.stations)?{...base(),...v}:base();}catch{return base();}}
const savedLanguage=storageGet('localStorage','wayline-language');
let toastTimer=null;
let state=loadLocal(),lang=['en','ru','tg'].includes(savedLanguage)?savedLanguage:'en',activePage='overview',remote=null,remoteRefreshSequence=0,loadedRemoteCompanyId='',analyticsDays=7;
function validRemoteSession(value){return !!value&&typeof value.token==='string'&&!!value.token&&Array.isArray(value.companies)&&value.companies.length>0&&value.companies.every(c=>c&&typeof c.id==='string'&&!!c.id)&&value.user&&typeof value.user==='object';}
try{const stored=JSON.parse(storageGet('sessionStorage',SESSION));remote=validRemoteSession(stored)?stored:null;}catch{}
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tr=k=>dict[lang]?.[k]||dict.en[k]||k;
const selectedCompany=()=> $('companySelect').value||state.companies[0]?.id||'';
function currentRole(){if(!remote)return 'local_admin';if(remote.user?.role==='platform_admin')return 'platform_admin';return remote.companies?.find(c=>c?.id===selectedCompany())?.role||'viewer';}
function canEdit(){return !remote||currentRole()!=='viewer';}
function canCreateCompany(){return !remote||remote.user?.role==='platform_admin';}
function canManageMembers(){const company=selectedCompany();return !!remote&&Array.isArray(remote.companies)&&remote.companies.some(c=>c?.id===company)&&['platform_admin','company_admin'].includes(currentRole());}
let adminScopeEpoch=0,activeAudit=null,activeInvitation=null,pendingLogin=null,pendingAudioPicker=null;
// The API still enforces permissions. This fence governs use of async UI results.
function invalidateAdminScope(){adminScopeEpoch++;pendingAudioPicker=null;healthObservation=null;healthRequestInFlight=null;}
function captureRemoteScope(){return remote?{connection:remote,company:selectedCompany(),epoch:adminScopeEpoch,role:currentRole()}:null;}
function remoteScopeCurrent(ticket){return sameAdminScope(ticket,captureRemoteScope());}
function platformScopeCurrent(ticket){return ticket?.role==='platform_admin'&&remoteScopeCurrent(ticket);}
function cancelLogin(){
 const attempt=pendingLogin;pendingLogin=null;
 if(attempt){invalidateAdminScope();remoteRefreshSequence++;if(attempt.connection&&remote===attempt.connection)disconnect(false);}
 $('apiLoginPassword').value='';$('apiLoginDialog').close();
}
function accessDenied(){
 disconnect(false);
 toast('API access was denied. Reconnect to continue.');
}
function captureAdminScope(){
 if(!canManageMembers())return null;
 const company=selectedCompany();
 if(loadedRemoteCompanyId!==company)return null;
 return {connection:remote,company,epoch:adminScopeEpoch,role:currentRole()};
}
function sameAdminScope(a,b){return !!a&&!!b&&a.connection===b.connection&&a.company===b.company&&a.epoch===b.epoch&&a.role===b.role;}
function adminScopeCurrent(ticket){return sameAdminScope(ticket,captureAdminScope());}

const companyName=id=>state.companies.find(c=>c.id===id)?.name||'—';
function updateModeLabels(){const mode=$('modeLabel').textContent,connected=remote&&$('modeLabel').classList.contains('connected'),unavailable=remote&&mode==='API UNAVAILABLE';$('sidebarMode').textContent=!remote?tr('localMode'):connected?'CONNECTED API':unavailable?'API UNAVAILABLE':'CONNECTING API';$('sidebarModeDesc').textContent=!remote?tr('localDesc'):connected?'Changes are shared through the server':unavailable?'Server connection could not be reached':'Checking server connection';}
function toast(m){const el=$('toast');el.textContent=m;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2600);}
function save(){if(!remote&&!storageSet('localStorage',KEY,JSON.stringify(state)))toast('Browser storage is unavailable; changes will not persist.');render();}
function isHttpsUrl(value){try{const u=new URL(value);return u.protocol==='https:'&&Boolean(u.hostname)&&!u.username&&!u.password;}catch{return false;}}
function validDateOnly(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value.startsWith('0000-'))return false;
 const date=new Date(value+'T00:00:00.000Z');
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
}
function canonicalExpiry(value){
 if(value===null||value===undefined||value==='')return null;
 if(validDateOnly(value))return value;
 if(typeof value==='string'&&(value.length===20||value.length===24)&&/^\d{4}-\d{2}-\d{2}T00:00:00(?:\.000)?Z$/.test(value)&&validDateOnly(value.slice(0,10)))return value.slice(0,10);
 return undefined;
}
function rights(t){if(!(t.licenseVerified??t.license_verified))return 'rightUnverified';if(!(t.commercialAllowed??t.commercial_allowed))return 'rightCommercial';if(!(t.streamingAllowed??t.streaming_allowed))return 'rightStreaming';if(!t.licenseType&&!t.license_type)return 'rightType';if(!isHttpsUrl(t.licenseProof||t.license_proof_url))return 'rightProof';if(!(t.rightsHolder||t.rights_holder))return 'rightHolder';const expiry=canonicalExpiry(t.expires??t.license_expires_at);if(expiry===undefined||(expiry!==null&&expiry<new Date().toISOString().slice(0,10)))return 'rightExpiry';if(!/^uploads\/[a-f0-9-]{36}\.mp3$/i.test(t.audioFilePath||t.audio_file_path||''))return 'rightManaged';return '';}
const eligible=t=>!rights(t);
function apiBase(){return (window.WAYLINE_CONFIG?.apiBase||'').replace(/\/$/,'');}
async function api(path,method='GET',data){
 const ticket=captureRemoteScope();if(!ticket?.connection.token)throw new Error('Connect to the API first.');
 const headers={'authorization':'Bearer '+ticket.connection.token,'x-company-id':ticket.company,'accept':'application/json'};
 if(data!==undefined)headers['content-type']='application/json';
 const response=await fetch(apiBase()+path,{method,headers,body:data===undefined?undefined:JSON.stringify(data),signal:AbortSignal.timeout(35000)});
 const payload=await response.json().catch(()=>({}));
 if(!remoteScopeCurrent(ticket)){const error=new Error('API request no longer current.');error.stale=true;throw error;}
 if(!response.ok){const error=new Error(payload.error||'API request failed ('+response.status+')');error.status=response.status;
  if(response.status===401||response.status===403)accessDenied();
  throw error;
 }
 return payload;
}
async function refreshRemote(){if(!remote)return false;const sequence=++remoteRefreshSequence;$('modeLabel').textContent='CONNECTING API';$('modeLabel').classList.remove('connected');updateModeLabels();try{const companies=(remote.companies||[]).map(c=>({id:c.id,name:c.name,slug:c.slug,default_language:c.default_language,role:c.role}));if(!companies.length)throw new Error('This account has no company access.');setOptions();if(!companies.some(c=>c.id===selectedCompany()))$('companySelect').value=companies[0].id;const requestedCompany=selectedCompany(),requestedDays=analyticsDays,refreshTicket=captureRemoteScope();if(loadedRemoteCompanyId!==requestedCompany){loadedRemoteCompanyId='';state.companies=companies;state.stations=[];state.tracks=[];state.sources=[];state.items=[];state.announcements=[];state.analytics=null;state.members=[];state.invitations=[];state.auditLogs=[];state.auditOffset=0;state.auditHasMore=false;render();}const [st,trk,src,info,ann,analytics,team,inviteData,activityData]=await Promise.all([api('/api/v1/admin/stations'),api('/api/v1/admin/tracks'),api('/api/v1/admin/sources'),api('/api/v1/admin/information'),api('/api/v1/admin/announcements'),api('/api/v1/admin/analytics?days='+requestedDays),canManageMembers()?api('/api/v1/admin/members'):Promise.resolve({members:[]}),canManageMembers()?api('/api/v1/admin/invitations'):Promise.resolve({invitations:[]}),canManageMembers()?api('/api/v1/admin/audit-logs?limit=50&offset=0'):Promise.resolve({events:[],has_more:false})]);if(sequence!==remoteRefreshSequence||requestedCompany!==selectedCompany()||!remoteScopeCurrent(refreshTicket))return false;const cid=requestedCompany;loadedRemoteCompanyId=cid;state.companies=companies;state.stations=(st.stations||[]).map(s=>({...s,companyId:cid,streamUrl:s.stream_url||''}));state.tracks=(trk.tracks||[]).map(t=>({...t,companyId:cid,licenseType:t.license_type,licenseProof:t.license_proof_url,rightsHolder:t.rights_holder,licenseVerified:t.license_verified,commercialAllowed:t.commercial_allowed,streamingAllowed:t.streaming_allowed,audioUrl:t.audio_url,expires:t.license_expires_at,category:t.category_name||'Uncategorized',composer:t.composer||''}));state.sources=(src.sources||[]).map(s=>({id:s.id,companyId:cid,name:s.name,url:s.feed_url,language:s.original_language,enabled:s.is_enabled,createdAt:s.created_at,lastCheckedAt:s.last_checked_at,lastError:s.last_error}));state.items=(info.items||[]).map(i=>({...i,id:i.id,companyId:cid,title:i.title_original,body:i.body_original,url:i.source_url,sourceName:i.source_name,original_language:i.original_language,status:i.status}));state.announcements=(ann.announcements||[]).map(a=>({id:a.id,companyId:cid,status:a.status,...a}));state.members=team.members||[];state.invitations=inviteData.invitations||[];state.auditLogs=activityData.events||[];state.auditOffset=state.auditLogs.length;state.auditHasMore=Boolean(activityData.has_more);if(analyticsDays===requestedDays)state.analytics=analytics;$('apiConnect').textContent='Disconnect API';$('modeLabel').textContent='CONNECTED API';$('modeLabel').classList.add('connected');render();return true;}catch(e){if(sequence!==remoteRefreshSequence)return false;if(e.status===401||e.status===403){accessDenied();}else if(/expired|invalid token|disabled/i.test(e.message)){disconnect();}else{$('apiConnect').textContent='Disconnect API';$('modeLabel').textContent='API UNAVAILABLE';$('modeLabel').classList.remove('connected');updateModeLabels();toast(e.message);}return false;}}
async function connect(email,password){
 if(!email||!password)return;
 // A new explicit sign-in supersedes the previous attempt and any tentative session.
 // Do not retain an unvalidated token, even if the new login fails or is canceled.
 if(remote)disconnect(false);
 invalidateAdminScope();remoteRefreshSequence++;
 const attempt={epoch:adminScopeEpoch,connection:null};pendingLogin=attempt;
 const current=()=>pendingLogin===attempt&&attempt.epoch===adminScopeEpoch;
 try{
  const response=await fetch(apiBase()+'/api/v1/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password}),signal:AbortSignal.timeout(15000)});
  const data=await response.json();
  if(!current())return;
  if(!response.ok)throw new Error(data.error||'Login failed');
  if(!validRemoteSession(data))throw new Error('This user has no usable active company access.');
  loadedRemoteCompanyId='';remote={token:data.token,companies:data.companies,user:data.user};
  attempt.connection=remote;$('companySelect').value=remote.companies[0].id;
  const refreshed=await refreshRemote();
  if(!current()||remote!==attempt.connection)return;
  if(!refreshed){disconnect(false);return;}
  storageSet('sessionStorage',SESSION,JSON.stringify(remote));
  pendingLogin=null;$('apiLoginDialog').close();$('apiLoginPassword').value='';toast('Connected to WAYLINE API');
 }catch(e){if(current()){if(attempt.connection&&remote===attempt.connection)disconnect(false);toast(e.message);}}
 finally{if(pendingLogin===attempt){if(attempt.connection&&remote===attempt.connection)disconnect(false);else pendingLogin=null;}}
}
function disconnect(showNotice=true){pendingLogin=null;invalidateAdminScope();remoteRefreshSequence++;loadedRemoteCompanyId='';remote=null;storageRemove('sessionStorage',SESSION);state=loadLocal();$('apiConnect').textContent='Connect API';$('modeLabel').textContent=tr('localMode');$('modeLabel').classList.remove('connected');render();if(showNotice)toast('Returned to local demo mode');}
function setOptions(){const el=$('companySelect'),old=el.value,arr=remote?.companies||state.companies;el.innerHTML=arr.map(c=>'<option value="'+escape(c.id)+'">'+escape(c.name)+'</option>').join('');if(arr.some(c=>c.id===old))el.value=old;}
function card(c){const station=state.stations.find(s=>(s.companyId||s.company_id)===c.id),configured=station?.streamUrl||station?.stream_url,live=station?.is_live===true,label=!station?tr('stationMissing'):configured?tr('externalConfigured'):live?tr('mountReported'):tr('mountUnknown'),tone=live?'good':configured?'warn':'bad';return '<article class="company-card"><div class="company-mark '+(c.slug==='etl'?'blue':'')+'">'+escape(c.name.slice(0,1).toUpperCase())+'</div><div class="company-info"><strong>'+escape(c.name)+' Radio</strong><small>'+escape(station?.slug||'Station not configured')+'</small></div><span class="status '+tone+'">'+label+'</span></article>';}
function renderOverview(){
 const c=state.companies.length,s=state.stations.length,t=state.tracks.filter(x=>!x.archived).length,p=state.items.filter(i=>i.status==='pending').length,companyPending=state.items.filter(i=>(i.companyId||i.company_id)===selectedCompany()&&i.status==='pending').length;
 $('statCompanies').textContent=c;$('statStations').textContent=s;$('statTracks').textContent=t;$('statPending').textContent=p;
 $('overviewCompanies').innerHTML=state.companies.map(card).join('')||'<div class="empty">No companies</div>';
 const st=state.stations.filter(x=>(x.companyId||x.company_id)===selectedCompany()),tracks=state.tracks.filter(x=>(x.companyId||x.company_id)===selectedCompany()),station=st[0],configured=station?.streamUrl||station?.stream_url,streamLabel=!station?tr('stationMissing'):configured?tr('externalConfigured'):station.is_live===true?tr('mountReported'):tr('mountUnknown');
 const health=healthObservation&&remoteScopeCurrent(healthObservation.ticket)?healthObservation.result:null,apiStatus=remote?(health?.ok===true?tr('apiObserved'):health?.ok===false?tr('unavailable'):tr('healthUnknown')):tr('connectApi'),streamingStatus=remote?(health?.streaming_ready===true?tr('httpObserved'):health?.streaming_ready===false?tr('unavailable'):tr('healthUnknown')):tr('connectApi'),workers=health?.workers||{};
 const workerStatus=name=>{if(!remote)return tr('connectApi');const status=workers[name]?.status;return status==='healthy'?tr('heartbeatObserved'):status==='stale'?tr('workerStale'):status==='missing'?tr('workerMissing'):tr('healthUnknown');};
 $('readinessList').innerHTML=[['Company station',st.length?'Configured':'Missing'],['Public stream',streamLabel],[tr('publicPlayback'),tr('playbackUnchecked')],[tr('apiDatabase'),apiStatus],[tr('streamingEngine'),streamingStatus],[tr('collectorWorker'),workerStatus('collector')],[tr('broadcasterWorker'),workerStatus('broadcaster')],['Rights-cleared tracks',tracks.filter(eligible).length+' / '+tracks.length],['Pending information',companyPending+' awaiting review']].map(([a,b])=>'<div class="activity"><span class="activity-icon">◉</span><div><strong>'+escape(a)+'</strong><small>'+escape(b)+'</small></div></div>').join('');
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
function renderTracks(){updateCategoryFilter();const q=$('trackSearch').value.toLowerCase(),cat=$('categoryFilter').value;const rows=state.tracks.filter(t=>(t.companyId||t.company_id)===selectedCompany()&&(!q||[t.title,t.artist,t.composer].join(' ').toLowerCase().includes(q))&&(cat==='all'||(t.category||t.category_name)===cat));$('trackRows').innerHTML=rows.map(t=>'<tr><td><strong>'+escape(t.title)+'</strong><br><small>'+escape(t.composer||'')+'</small></td><td>'+escape(t.artist)+'</td><td>'+escape(t.category||t.category_name||tr('trackUncategorized'))+'</td><td>'+escape(t.licenseType||t.license_type||'—')+'</td><td><span class="status '+(eligible(t)?'good':'warn')+'">'+escape(tr(eligible(t)?'trackEligible':'trackBlocked'))+'</span><br><small>'+escape(tr((t.audioFilePath||t.audio_file_path)?'trackAudioUploaded':'trackNoAudio'))+'</small></td><td><button class="mini-btn" data-action="upload-track-audio" data-id="'+escape(t.id)+'">'+tr('uploadAudio')+'</button> <button class="mini-btn" data-action="edit-track" data-id="'+escape(t.id)+'">'+escape(tr('trackEdit'))+'</button> <button class="mini-btn danger" data-action="delete-track" data-id="'+escape(t.id)+'">'+escape(tr('trackArchive'))+'</button></td></tr>').join('')||'<tr><td colspan="6">'+escape(tr('trackNoMatches'))+'</td></tr>';$('blockedRows').innerHTML=rows.filter(t=>!eligible(t)).map(t=>'<tr><td>'+escape(t.title)+'</td><td>'+escape(t.artist)+'</td><td>'+escape(tr(rights(t)))+'</td></tr>').join('')||'<tr><td colspan="3">'+escape(tr('trackNoBlocked'))+'</td></tr>';}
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
 $('informationList').innerHTML=items.map(i=>{
  const files=i.audio_files&&typeof i.audio_files==='object'?i.audio_files:{};
  const languages=['tg','ru','en'].filter(language=>Boolean(files[language]));
  const attempts=Number(i.tts_attempts||0);
  const ttsStatus=languages.length===3?tr('ttsAudioReady'):i.tts_last_error?tr('ttsAudioError'):i.tts_retry_at?tr('ttsAudioRetry')+' '+new Date(i.tts_retry_at).toLocaleString():['approved','queued'].includes(i.status)?tr('ttsAudioPending'):tr('ttsAudioMissing');
  const ttsTone=languages.length===3?'good':i.tts_last_error?'bad':'warn';
  const ttsLine='<p class="status '+ttsTone+'">'+escape(ttsStatus)+(languages.length?' · '+escape(tr('ttsLanguages'))+': '+escape(languages.map(language=>language.toUpperCase()).join(', ')):'')+(attempts?' · '+escape(tr('ttsAttempts'))+': '+attempts:'')+'</p>';const retry=canEdit()&&i.status==='approved'&&(i.tts_last_error||i.tts_retry_at)?'<button class="mini-btn" data-action="retry-info-tts" data-id="'+escape(i.id)+'">'+escape(tr('retryTts'))+'</button>':'';
  const publishedAt=i.published_at&&Number.isFinite(new Date(i.published_at).getTime())?new Date(i.published_at).toLocaleString():''; 
  return '<div class="list-row"><div class="list-main"><strong>'+escape(i.title)+' <span class="status '+(i.status==='approved'?'good':i.status==='rejected'?'bad':'warn')+'">'+escape(i.status)+'</span></strong><p>'+escape(i.body)+'</p><p>'+escape(i.sourceName||'Manual source')+' · '+escape(i.url||'')+(publishedAt?' · '+escape(tr('published'))+': '+escape(publishedAt):'')+'</p>'+ttsLine+'</div><div class="list-actions">'+(i.status==='pending'?'<button class="mini-btn approve" data-action="approve-info" data-id="'+escape(i.id)+'">Approve</button><button class="mini-btn danger" data-action="reject-info" data-id="'+escape(i.id)+'">Reject</button>':'')+'</div></div>';
 }).join('')||'<div class="empty">No collected information yet. Configure an HTTPS RSS/Atom source.</div>';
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
 const ticket=captureAdminScope();
 if(!ticket||!state.auditHasMore||sameAdminScope(activeAudit?.ticket,ticket))return;
 const operation={ticket,offset:state.auditOffset,refresh:remoteRefreshSequence};activeAudit=operation;
 try{
  const result=await api('/api/v1/admin/audit-logs?limit=50&offset='+operation.offset);
  if(!adminScopeCurrent(ticket)||operation.refresh!==remoteRefreshSequence||state.auditOffset!==operation.offset)return;
  if(!Array.isArray(result.events))throw new Error('Invalid activity response');
  state.auditLogs=state.auditLogs.concat(result.events);
  state.auditOffset+=result.events.length;
  state.auditHasMore=Boolean(result.has_more);
  renderActivity();
 }catch(error){if(adminScopeCurrent(ticket)&&operation.refresh===remoteRefreshSequence)toast(error.message);}
 finally{if(activeAudit===operation)activeAudit=null;}
}

let healthRequestInFlight=null,healthObservation=null;
async function refreshHealth(){
 const ticket=captureRemoteScope();
 if(!ticket||(healthRequestInFlight&&remoteScopeCurrent(healthRequestInFlight.ticket)))return;
 const operation={ticket};healthRequestInFlight=operation;
 const current=()=>healthRequestInFlight===operation&&remoteScopeCurrent(ticket);
 try{
  const result=await api('/api/v1/health');
  if(!current())return;
  healthObservation={ticket,result};
 }catch(error){
  if(!current())return;
  healthObservation={ticket,result:null};
 }finally{
  if(current()){healthRequestInFlight=null;renderOverview();}
  else if(healthRequestInFlight===operation)healthRequestInFlight=null;
 }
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
let analyticsRequestInFlight=false,analyticsRequestKey='',analyticsRefreshPending=false;
async function refreshAnalytics(){
 if(!remote)return;
 const connection=remote,company=selectedCompany(),days=analyticsDays,key=company+':'+days;
 if(analyticsRequestInFlight){if(analyticsRequestKey!==key)analyticsRefreshPending=true;return;}
 analyticsRequestInFlight=true;analyticsRequestKey=key;
 try{
  const result=await api('/api/v1/admin/analytics?days='+days);
  if(remote!==connection||selectedCompany()!==company||analyticsDays!==days)return;
  state.analytics=result;
  renderAnalytics();
 }catch{}finally{
  analyticsRequestInFlight=false;analyticsRequestKey='';
  if(analyticsRefreshPending){
   analyticsRefreshPending=false;
   if(remote&&activePage==='analytics'&&!document.hidden)void refreshAnalytics();
  }
 }
}
function exportAnalyticsCsv(){
 const stations=filteredAnalyticsStations();
 if(!remote||!stations.length){toast(tr('noAnalytics'));return;}
 const cell=value=>{
  const raw=String(value??'');
  const safe=/^\s*[=+\-@]/.test(raw)?"'"+raw:raw;
  return '"'+safe.replace(/"/g,'""')+'"';
 };
 const selectedStation=$('analyticsStationFilter').value,daily=(Array.isArray(state.analytics?.daily)?state.analytics.daily:[]).filter(item=>selectedStation==='all'||item.station_id===selectedStation);
 const rows=[['Station','Sessions','Active listeners','Listening seconds','Average session seconds','Sessions in last 24 hours'],...stations.map(s=>[s.name||s.slug,s.sessions,s.active_listeners,s.listening_seconds,s.average_session_seconds,s.sessions_24h]),[],['Daily trend'],['Day','Station','Sessions','Listening seconds'],...daily.map(item=>[item.day,item.station_name,item.sessions,item.listening_seconds])];
 const csv='\uFEFF'+rows.map(row=>row.map(cell).join(',')).join('\r\n');
 const blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');
 link.href=url;link.download='wayline-audience-analytics-'+analyticsDays+'-days-'+new Date().toISOString().slice(0,10)+'.csv';
 document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function filteredAnalyticsStations(){
 const all=Array.isArray(state.analytics?.stations)?state.analytics.stations:[];
 const select=$('analyticsStationFilter'),selected=select.value;
 select.innerHTML='<option value="all">'+escape(tr('allStations'))+'</option>'+all.map(s=>'<option value="'+escape(s.id)+'">'+escape(s.name||s.slug)+'</option>').join('');
 select.value=all.some(s=>s.id===selected)?selected:'all';
 return select.value==='all'?all:all.filter(s=>s.id===select.value);
}
function renderAnalytics(){
 const data=remote?state.analytics:null,stations=filteredAnalyticsStations();
 const total=stations.reduce((sum,s)=>sum+Number(s.sessions||0),0),active=stations.reduce((sum,s)=>sum+Number(s.active_listeners||0),0),seconds=stations.reduce((sum,s)=>sum+Number(s.listening_seconds||0),0),recent=stations.reduce((sum,s)=>sum+Number(s.sessions_24h||0),0);
 $('analyticsSessions').textContent=String(total);
 $('analyticsActive').textContent=String(active);
 $('analyticsDuration').textContent=Math.floor(seconds/3600)+'h '+Math.floor((seconds%3600)/60)+'m';
 $('analyticsRecent').textContent=String(recent);
 $('analyticsRows').innerHTML=stations.map(s=>'<tr><td>'+escape(s.name||s.slug)+'</td><td>'+Number(s.sessions||0)+'</td><td>'+Number(s.active_listeners||0)+'</td><td>'+Math.floor(Number(s.listening_seconds||0)/3600)+'h '+Math.floor((Number(s.listening_seconds||0)%3600)/60)+'m</td><td>'+Math.floor(Number(s.average_session_seconds||0)/60)+'m</td><td>'+Number(s.sessions_24h||0)+'</td></tr>').join('')||'<tr><td colspan="6" class="muted">'+escape(remote?tr('noAnalytics'):tr('analyticsConnect'))+'</td></tr>';
 const selectedStation=$('analyticsStationFilter').value,daily=Array.isArray(data?.daily)?data.daily.filter(item=>selectedStation==='all'||item.station_id===selectedStation):[];
 $('analyticsDailyRows').innerHTML=daily.map(item=>'<tr><td>'+escape(item.day)+'</td><td>'+escape(item.station_name)+'</td><td>'+Number(item.sessions||0)+'</td><td>'+Math.floor(Number(item.listening_seconds||0)/3600)+'h '+Math.floor((Number(item.listening_seconds||0)%3600)/60)+'m</td></tr>').join('')||'<tr><td colspan="4" class="muted">'+escape(remote?tr('noAnalytics'):tr('analyticsConnect'))+'</td></tr>';
}
function render(){setOptions();renderOverview();renderCompanies();renderStations();renderTracks();renderSources();renderAnnouncements();renderTeam();renderActivity();renderAnalytics();document.documentElement.lang=lang;document.querySelectorAll('[data-i18n]').forEach(el=>{const k=el.dataset.i18n;if(tr(k))el.textContent=tr(k);});$('pageTitle').textContent=tr(activePage==='library'?'library':activePage);$('languageSelect').value=lang;document.querySelectorAll('[data-action]').forEach(button=>{const action=button.dataset.action,teamAction=['add-invitation','revoke-invitation','remove-member','change-member-role','load-more-activity'].includes(action),allowed=teamAction?canManageMembers():action==='add-company'?canCreateCompany():action==='export-analytics'?true:canEdit();button.disabled=!allowed;if(action==='add-company')button.hidden=!canCreateCompany();if(!allowed)button.title=action==='add-company'?'Platform administrator role required.':'This account has read-only access.';else button.removeAttribute('title');});if(!remote){$('apiConnect').textContent='Connect API';$('modeLabel').textContent=tr('localMode');$('modeLabel').classList.remove('connected');}updateModeLabels();}
function navigate(page){if((page==='team'||page==='activity')&&!canManageMembers()){toast('Company administrator role required.');return;}activePage=page;if(page==='analytics'&&remote)refreshAnalytics();if((page==='overview'||page==='stations')&&remote)refreshStations();if(page==='overview'&&remote)refreshHealth();document.querySelectorAll('.page').forEach(p=>p.classList.toggle('hidden',p.id!==page));document.querySelectorAll('.nav-item').forEach(b=>{const active=b.dataset.page===page;b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});$('pageTitle').textContent=tr(page==='library'?'library':page);$('sidebar').classList.remove('open');$('menuBtn').setAttribute('aria-expanded','false');}
async function addCompany(){
 const ticket=captureRemoteScope();
 if(remote&&!platformScopeCurrent(ticket))return;
 const name=prompt('Company name:');if(!name?.trim())return;
 if(ticket){
  if(!platformScopeCurrent(ticket))return;
  try{
   await api('/api/v1/admin/companies','POST',{name:name.trim()});
   if(!platformScopeCurrent(ticket))return;
   const c=await api('/api/v1/admin/companies');
   if(!platformScopeCurrent(ticket))return;
   if(!Array.isArray(c.companies)||!c.companies.length||!c.companies.every(x=>x&&typeof x.id==='string'&&x.id))throw new Error('Invalid company list.');
   ticket.connection.companies=c.companies;
   if(await refreshRemote()&&platformScopeCurrent(ticket))toast('Company created');
  }catch(e){if(platformScopeCurrent(ticket)&&!e.stale)toast(e.message);}
  return;
 }
 if(remote)return;
 const id='c-'+Date.now(),slug=name.trim().normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'company-'+id.slice(2);if(state.companies.some(c=>c.slug===slug)){toast('Company already exists');return;}state.companies.push({id,name:name.trim().slice(0,80),slug});state.stations.push({id:'s-'+Date.now(),companyId:id,name:name.trim()+' Radio',slug:slug+'-radio',streamUrl:'',active:true});save();toast('Company and station created');}
async function addTrack(){
 const title=prompt('Track title:');if(!title?.trim())return;
 const artist=prompt('Artist / performer:');if(!artist?.trim())return;
 const composer=prompt('Composer:')||'',album=prompt('Album:')||'',category=prompt('Category:')||'Uncategorized';
 const licenseType=prompt('Exact license type or written agreement:')||'',licenseSource=prompt('Original license/source URL or agreement reference:')||'',licenseProof=prompt('License proof URL (https://...):')||'',rightsHolder=prompt('Rights holder:')||'',audioUrl=prompt('Optional reference URL (not used for live broadcast):')||'';
 const commercial=prompt('Commercial broadcast explicitly permitted? Type YES only if checked:')==='YES',streaming=prompt('Internet streaming explicitly permitted? Type YES only if checked:')==='YES',verified=prompt('Have you inspected the actual rights document? Type VERIFY:')==='VERIFY',expires=prompt('Expiry date YYYY-MM-DD (blank if perpetual):')||'';
 const track={title,artist,composer,album,category,licenseType,licenseSource,licenseProof,rightsHolder,audioUrl,commercialAllowed:commercial,streamingAllowed:streaming,licenseVerified:verified,expires};
 if(remote){try{const r=await api('/api/v1/admin/tracks','POST',{title,artist,composer,album,category,license_type:licenseType,license_source:licenseSource,license_proof_url:licenseProof,rights_holder:rightsHolder,audio_url:audioUrl,commercial_allowed:commercial,streaming_allowed:streaming,license_verified:verified,license_expires_at:expires||null});await refreshRemote();toast(r.policy_reason||'Track stored');}catch(e){toast(e.message);}return;}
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
 const ask=(label,value)=>prompt(label,value??'');
 const title=ask('Track title:',track.title||'');if(title===null)return;
 const artist=ask('Artist / performer:',track.artist||'');if(artist===null)return;
 const composer=ask('Composer:',track.composer||'');if(composer===null)return;
 const album=ask('Album:',track.album||'');if(album===null)return;
 const category=ask('Category:',track.category||track.category_name||'Uncategorized');if(category===null)return;
 const oldLicenseType=track.licenseType||track.license_type||'',licenseType=ask('Exact license type or written agreement:',oldLicenseType);if(licenseType===null)return;
 const oldLicenseSource=track.licenseSource||track.license_source||'',licenseSource=ask('Original license/source URL or agreement reference:',oldLicenseSource);if(licenseSource===null)return;
 const oldLicenseProof=track.licenseProof||track.license_proof_url||'',licenseProof=ask('License proof URL (HTTPS):',oldLicenseProof);if(licenseProof===null)return;
 const oldRightsHolder=track.rightsHolder||track.rights_holder||'',rightsHolder=ask('Rights holder:',oldRightsHolder);if(rightsHolder===null)return;
 const oldAudioUrl=track.audioUrl||track.audio_url||'',audioUrl=ask('Optional reference URL (not used for live broadcast):',oldAudioUrl);if(audioUrl===null)return;
 const oldExpiry=String(track.expires||track.license_expires_at||'').slice(0,10),expires=ask('Expiry date YYYY-MM-DD (blank if perpetual):',oldExpiry);if(expires===null)return;
 const oldCommercial=Boolean(track.commercialAllowed??track.commercial_allowed),oldStreaming=Boolean(track.streamingAllowed??track.streaming_allowed);
 const commercialText=ask('Commercial broadcast permitted? Type YES only if checked:',oldCommercial?'YES':'NO');if(commercialText===null)return;
 const streamingText=ask('Internet streaming permitted? Type YES only if checked:',oldStreaming?'YES':'NO');if(streamingText===null)return;
 const commercial=commercialText==='YES',streaming=streamingText==='YES';
 if(!title.trim()||!artist.trim()||!licenseType.trim()){toast('Title, artist and license type are required.');return;}
 const rightsChanged=licenseType.trim()!==oldLicenseType||licenseSource.trim()!==oldLicenseSource||licenseProof.trim()!==oldLicenseProof||rightsHolder.trim()!==oldRightsHolder||expires.trim()!==oldExpiry||commercial!==oldCommercial||streaming!==oldStreaming;
 const currentVerified=Boolean(track.licenseVerified??track.license_verified);
 const verification=ask('Type VERIFY only after checking the current rights document:',rightsChanged?'':(currentVerified?'VERIFY':''));if(verification===null)return;
 const licenseVerified=verification==='VERIFY';
 const payload={row_version:track.row_version,title,artist,composer,album,category,license_type:licenseType,license_source:licenseSource,license_proof_url:licenseProof,rights_holder:rightsHolder,audio_url:audioUrl.trim()||null,license_expires_at:expires.trim()||null,commercial_allowed:commercial,streaming_allowed:streaming,license_verified:licenseVerified};
 try{
  if(remote)await api('/api/v1/admin/tracks/'+id,'PATCH',payload);
  else Object.assign(track,{title,artist,composer,album,category,licenseType,licenseSource,licenseProof,rightsHolder,audioUrl,expires,commercialAllowed:commercial,streamingAllowed:streaming,licenseVerified});
  if(remote)await refreshRemote();else save();
  const updated=remote?state.tracks.find(x=>x.id===id):track;
  toast(updated&&eligible(updated)?'Track updated and eligible':'Track updated; broadcast remains blocked until rights are complete');
 }catch(error){if(remote&&error.status===409)void refreshRemote();toast(error.message);}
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
 const ticket=captureAdminScope();
 if(!ticket||sameAdminScope(activeInvitation?.ticket,ticket))return;
 const email=prompt(tr('inviteEmailPrompt'));if(email===null||!email.trim())return;
 const role=prompt(tr('inviteRolePrompt'),'editor');if(role===null||!adminScopeCurrent(ticket))return;
 const operation={ticket};activeInvitation=operation;
 try{
  const result=await api('/api/v1/admin/invitations','POST',{email:email.trim(),role:role.trim()});
  if(!adminScopeCurrent(ticket))return;
  const token=result.invitation?.token;
  if(typeof token!=='string'||!token||token.length>4096)throw new Error('Invalid invitation response');
  const link=window.location.origin+'/invite?token='+encodeURIComponent(token);
  // Explicit user copy instead of an automatic asynchronous clipboard write.
  // Do not store the token or carry it across an account/company switch.
  prompt(tr('inviteLinkCopyFallback'),link);
  if(!adminScopeCurrent(ticket))return;
  await refreshRemote();if(adminScopeCurrent(ticket))toast(tr('inviteCreated'));
 }catch(error){if(adminScopeCurrent(ticket))toast(error.message);}
 finally{if(activeInvitation===operation)activeInvitation=null;}
}
async function revokeInvitation(id){
 const ticket=captureAdminScope();
 if(!ticket||!confirm(tr('confirmRevokeInvitation'))||!adminScopeCurrent(ticket))return;
 try{await api('/api/v1/admin/invitations/'+encodeURIComponent(id),'DELETE');if(!adminScopeCurrent(ticket))return;await refreshRemote();if(adminScopeCurrent(ticket))toast(tr('invitationRevoked'));}catch(error){if(adminScopeCurrent(ticket))toast(error.message);}
}
async function removeMember(id){
 const ticket=captureAdminScope();
 if(!ticket||!confirm(tr('confirmRemoveMember'))||!adminScopeCurrent(ticket))return;
 try{await api('/api/v1/admin/members/'+encodeURIComponent(id),'DELETE');if(!adminScopeCurrent(ticket))return;await refreshRemote();if(adminScopeCurrent(ticket))toast(tr('memberRemoved'));}catch(error){if(adminScopeCurrent(ticket))toast(error.message);}
}
async function changeMemberRole(id){
 const ticket=captureAdminScope();if(!ticket)return;
 const member=state.members.find(item=>item.id===id);if(!member)return;
 const allowed=remote?.user?.role==='platform_admin'?'viewer, editor, company_admin':'viewer, editor';
 const role=prompt(tr('memberRolePrompt')+' ['+allowed+']',member.role);if(role===null||!adminScopeCurrent(ticket))return;
 try{await api('/api/v1/admin/members/'+encodeURIComponent(id),'PATCH',{role:role.trim()});if(adminScopeCurrent(ticket))await refreshRemote();}catch(error){if(adminScopeCurrent(ticket))toast(error.message);}
}

async function scheduleAnnouncement(id){
 const ticket={connection:remote,company:selectedCompany(),epoch:adminScopeEpoch,role:currentRole()};
 const scopeCurrent=()=>remote===ticket.connection&&selectedCompany()===ticket.company&&adminScopeEpoch===ticket.epoch&&currentRole()===ticket.role&&canEdit()&&(!remote||loadedRemoteCompanyId===ticket.company);
 if(!ticket.company||!scopeCurrent()||(ticket.connection?!['editor','company_admin','platform_admin'].includes(ticket.role):ticket.role!=='local_admin'))return;
 const item=state.announcements.find(x=>x.id===id&&(x.companyId||x.company_id)===ticket.company);
 if(!item||!['draft','approved','scheduled'].includes(item.status))return;
 const version=item.row_version,status=item.status,expiry=item.expires_at;
 if(ticket.connection&&(typeof version!=='string'||!version))return;
 const complete=()=>['tg','ru','en'].every(language=>(item['title_'+language]||'').trim()&&(item['body_'+language]||'').trim());
 const currentItem=()=>scopeCurrent()&&state.announcements.find(x=>x.id===id&&(x.companyId||x.company_id)===ticket.company)===item&&item.row_version===version&&item.status===status&&item.expires_at===expiry;
 if(!complete()){toast(tr('scheduleIncomplete'));return;}
 let initial='';
 if(item.scheduled_at){const current=new Date(item.scheduled_at);if(Number.isFinite(current.getTime()))initial=new Date(current.getTime()-current.getTimezoneOffset()*60000).toISOString().slice(0,16);}
 const value=prompt(tr('scheduleDatePrompt'),initial);
 if(value===null||!currentItem())return;
 if(!complete()){toast(tr('scheduleIncomplete'));return;}
 const match=value.trim().match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
 if(!match){toast(tr('scheduleFormat'));return;}
 const [year,month,day,hour,minute]=match.slice(1).map(Number),date=new Date(year,month-1,day,hour,minute);
 const matchesLocal=d=>d.getFullYear()===year&&d.getMonth()===month-1&&d.getDate()===day&&d.getHours()===hour&&d.getMinutes()===minute;
 if(year<1000||!matchesLocal(date)){toast(tr('scheduleInvalid'));return;}
 // Reject ambiguous repeated local times as well as skipped wall times.
 const offset=date.getTimezoneOffset();
 for(const delta of [-86400000,86400000]){
  const alternativeOffset=new Date(date.getTime()+delta).getTimezoneOffset();
  if(alternativeOffset!==offset&&matchesLocal(new Date(date.getTime()+(alternativeOffset-offset)*60000))){toast(tr('scheduleInvalid'));return;}
 }
 if(date.getTime()<=Date.now()){toast(tr('scheduleFuture'));return;}
 if(expiry!==null&&expiry!==undefined&&expiry!==''){
  const parts=typeof expiry==='string'?/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:\d{2})$/i.exec(expiry):null;
  const zone=parts?.[6]?.toUpperCase(),oh=zone&&zone!=='Z'?Number(zone.slice(1,3)):0,om=zone&&zone!=='Z'?Number(zone.slice(4,6)):0;
  if(!parts||parts[0]!==expiry||!validDateOnly(parts[1])||Number(parts[2])>23||Number(parts[3])>59||Number(parts[4]||0)>59||
    oh>14||om>59||(oh===14&&om!==0)||!Number.isFinite(Date.parse(expiry))||Date.parse(expiry)<=date.getTime()){
     toast(tr('scheduleExpiry'));return;
  }
 }
 const scheduledAt=date.toISOString();
 if(!currentItem())return;
 try{
  if(ticket.connection)await api('/api/v1/admin/announcements/'+encodeURIComponent(id),'PATCH',{status:'scheduled',scheduled_at:scheduledAt,row_version:version});
  else Object.assign(item,{status:'scheduled',scheduled_at:scheduledAt});
  if(!scopeCurrent())return;
  if(ticket.connection)await refreshRemote();else save();
  if(scopeCurrent())toast(tr('scheduleDone'));
 }catch(error){if(scopeCurrent()){if(ticket.connection&&error.status===409)void refreshRemote();toast(error.message);}}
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
async function action(b){const id=b.dataset.id,a=b.dataset.action;if(['add-invitation','revoke-invitation','remove-member','change-member-role'].includes(a)&&!canManageMembers()){toast('Company administrator role required.');return;}if(a==='load-more-activity')return loadMoreActivity();if((a==='retry-info-tts'||a==='retry-announcement-tts')&&!canEdit()){toast('This company account is read-only.');return;}if(a==='retry-info-tts')return retryTts(id,'info');if(a==='retry-announcement-tts')return retryTts(id,'announcement');if(a==='add-invitation')return addInvitation();if(a==='revoke-invitation')return revokeInvitation(id);if(a==='remove-member')return removeMember(id);if(a==='change-member-role')return changeMemberRole(id);if(a==='add-company'&&!canCreateCompany()){toast('Platform administrator role required.');return;}if(a!=='add-company'&&a!=='export-analytics'&&!canEdit()){toast('This company account is read-only.');return;}if(a==='export-analytics')return exportAnalyticsCsv();if(a==='add-company')return addCompany();if(a==='add-track')return addTrack();if(a==='edit-track')return editTrack(id);if(a==='edit-station')return editStation(id);if(a==='add-source')return addSource();if(a==='add-announcement')return addAnnouncement();if(a==='edit-announcement')return editAnnouncement(id);if(a==='schedule-announcement')return scheduleAnnouncement(id);if(a==='set-announcement-priority')return setAnnouncementPriority(id);if(a==='set-announcement-expiry')return setAnnouncementExpiry(id);if(a==='cancel-announcement')return cancelAnnouncement(id);if(a==='upload-track-audio')return beginTrackAudioUpload(id);if(a==='edit-stream'){const s=state.stations.find(x=>x.id===id);if(!s)return;const url=prompt('Public stream URL (https:// or http://):',s.streamUrl||s.stream_url||'');if(url===null)return;if(url){try{const parsed=new URL(url);if(parsed.protocol!=='https:'||!parsed.hostname||parsed.username||parsed.password)throw new Error();}catch{toast('Enter a public HTTPS URL without credentials');return;}}try{if(remote)await api('/api/v1/admin/stations/'+id,'PATCH',{stream_url:url.trim()||null});else s.streamUrl=url.trim();if(remote)await refreshRemote();else save();toast('Stream URL saved. Test it in listener app.');}catch(e){toast(e.message);}}if(a==='delete-track'){if(!confirm('Archive this track?'))return;try{if(remote)await api('/api/v1/admin/tracks/'+id,'DELETE');else state.tracks=state.tracks.filter(x=>x.id!==id);if(remote)await refreshRemote();else save();}catch(e){toast(e.message);}}if(a==='toggle-source'){const s=state.sources.find(x=>x.id===id);if(!s)return;try{if(remote)await api('/api/v1/admin/sources/'+id,'PATCH',{is_enabled:!s.enabled});else s.enabled=!s.enabled;if(remote)await refreshRemote();else save();}catch(e){toast(e.message);}}if(a==='approve-info'||a==='reject-info'){const status=a==='approve-info'?'approved':'rejected';try{if(remote){const item=state.items.find(x=>x.id===id);const payload={status,row_version:item.row_version};if(status==='approved'){for(const l of ['tg','ru','en']){const useOriginal=item.original_language===l;payload['title_'+l]=useOriginal?item.title:prompt('Title ('+l.toUpperCase()+'):',item['title_'+l]||'')||'';payload['body_'+l]=useOriginal?item.body:prompt('Text ('+l.toUpperCase()+'):',item['body_'+l]||'')||'';}if(!['tg','ru','en'].every(l=>payload['title_'+l].trim()&&payload['body_'+l].trim())){toast('Complete all three translations first');return;}}await api('/api/v1/admin/information/'+id,'PATCH',payload);}else{const i=state.items.find(x=>x.id===id);if(!i)return;if(status==='approved'){for(const l of ['tg','ru','en']){const useOriginal=i.original_language===l;i['title_'+l]=useOriginal?i.title:prompt('Title ('+l.toUpperCase()+'):',i['title_'+l]||'')||'';i['body_'+l]=useOriginal?i.body:prompt('Text ('+l.toUpperCase()+'):',i['body_'+l]||'')||'';}if(!['tg','ru','en'].every(l=>(i['title_'+l]||'').trim()&&(i['body_'+l]||'').trim())){toast('Complete all three translations first');return;}}i.status=status;}if(remote)await refreshRemote();else save();}catch(e){if(remote&&e.status===409)void refreshRemote();toast(e.message);}}if(a==='approve-announcement'){const item=state.announcements.find(x=>x.id===id);if(!item)return;try{if(remote)await api('/api/v1/admin/announcements/'+id,'PATCH',{status:'approved',row_version:item.row_version});else{if(!['tg','ru','en'].every(l=>(item['title_'+l]||'').trim()&&(item['body_'+l]||'').trim())){toast('Complete all three language versions first');return;}item.status='approved';}if(remote)await refreshRemote();else save();toast(tr('announcementApproved'));}catch(e){if(remote&&e.status===409)void refreshRemote();toast(e.message);}}}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.page)navigate(b.dataset.page);if(b.dataset.go)navigate(b.dataset.go);if(b.dataset.action)action(b);});
$('menuBtn').addEventListener('click',()=>{const open=$('sidebar').classList.toggle('open');$('menuBtn').setAttribute('aria-expanded',String(open));});
document.addEventListener('click',e=>{
  const sidebar=$('sidebar');
  if(!sidebar.classList.contains('open')||sidebar.contains(e.target)||$('menuBtn').contains(e.target))return;
  sidebar.classList.remove('open');
  $('menuBtn').setAttribute('aria-expanded','false');
});
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||!$('sidebar').classList.contains('open'))return;
  $('sidebar').classList.remove('open');
  $('menuBtn').setAttribute('aria-expanded','false');
  $('menuBtn').focus();
});

$('companySelect').addEventListener('change',()=>{invalidateAdminScope();return remote?refreshRemote():render();});
$('languageSelect').addEventListener('change',e=>{lang=['en','ru','tg'].includes(e.target.value)?e.target.value:'en';storageSet('localStorage','wayline-language',lang);render();});
$('trackSearch').addEventListener('input',renderTracks);$('categoryFilter').addEventListener('change',renderTracks);$('analyticsRange').addEventListener('change',e=>{const value=Number(e.target.value);analyticsDays=[7,14,30].includes(value)?value:7;if(remote)refreshAnalytics();});$('analyticsStationFilter').addEventListener('change',renderAnalytics);
// The file selection belongs to the connection, company, role and track that opened it.
function uploadScopeCurrent(ticket){
 return remoteScopeCurrent(ticket)&&['platform_admin','company_admin','editor'].includes(ticket.role)&&
   loadedRemoteCompanyId===ticket.company&&state.tracks.some(t=>t.id===ticket.trackId&&(t.companyId||t.company_id)===ticket.company);
}
function beginTrackAudioUpload(id){
 if(!remote){toast('Connect the API before uploading audio.');return;}
 const ticket={...captureRemoteScope(),trackId:id};
 if(!uploadScopeCurrent(ticket))return;
 // Every invocation has its own input node and closed-over scope/track ticket.
 // A late change/cancel from a detached old chooser cannot consume a newer ticket.
 const previous=$('trackAudioFile'),picker=previous.cloneNode(false);picker.value='';
 pendingAudioPicker=ticket;
 picker.addEventListener('change',e=>handleTrackAudioChange(e,picker,ticket));
 picker.addEventListener('cancel',e=>{
  if(e.target!==picker)return;
  if(pendingAudioPicker===ticket)pendingAudioPicker=null;
  picker.value='';
 });
 try{previous.replaceWith(picker);picker.click();}catch(error){
  if(pendingAudioPicker===ticket)pendingAudioPicker=null;
  if(uploadScopeCurrent(ticket))toast(error.message);
 }
}
async function handleTrackAudioChange(e,picker,ticket){
 if(e.target!==picker)return;
 const file=picker.files?.[0];picker.value='';
 if(pendingAudioPicker!==ticket)return;
 pendingAudioPicker=null;
 if(!file||!uploadScopeCurrent(ticket))return;
 try{
  const extension=file.name.split('.').pop().toLowerCase();
  const response=await fetch(apiBase()+'/api/v1/admin/tracks/'+encodeURIComponent(ticket.trackId)+'/audio',{
   method:'POST',headers:{authorization:'Bearer '+ticket.connection.token,'x-company-id':ticket.company,'content-type':file.type||'application/octet-stream','x-audio-filename':'track.'+extension},
   body:file,signal:AbortSignal.timeout(300000)});
  const payload=await response.json().catch(()=>({}));
  if(!remoteScopeCurrent(ticket))return;
  if(response.status===401||response.status===403){accessDenied();return;}
  if(!uploadScopeCurrent(ticket))return;
  if(!response.ok)throw new Error(payload.error||'Audio upload failed ('+response.status+')');
  if(await refreshRemote()&&uploadScopeCurrent(ticket))toast('Audio uploaded. The broadcaster will start when rights are cleared.');
 }catch(error){if(uploadScopeCurrent(ticket))toast(error.message);}
}

function openLoginDialog(){const dialog=$('apiLoginDialog');if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');setTimeout(()=>$('apiLoginEmail').focus(),50);}
 $('apiLoginForm').addEventListener('submit',e=>{e.preventDefault();connect($('apiLoginEmail').value.trim(),$('apiLoginPassword').value);});
 $('apiLoginCancel').addEventListener('click',cancelLogin);
 $('apiLoginDialog').addEventListener('click',e=>{if(e.target===$('apiLoginDialog'))cancelLogin();});
 $('apiLoginDialog').addEventListener('cancel',e=>{e.preventDefault();cancelLogin();});
 $('apiConnect').addEventListener('click',()=>remote?disconnect():openLoginDialog());
window.setInterval(()=>{if(remote&&activePage==='analytics'&&!document.hidden)refreshAnalytics();},15000);window.setInterval(()=>{if(remote&&!document.hidden&&(activePage==='overview'||activePage==='stations'))refreshStations();},15000);window.setInterval(()=>{if(remote&&!document.hidden&&activePage==='overview')refreshHealth();},15000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&remote){if(activePage==='analytics')refreshAnalytics();if(activePage==='overview'||activePage==='stations')refreshStations();if(activePage==='overview')refreshHealth();}});
window.addEventListener('storage',e=>{if(e.key===KEY&&!remote){state=loadLocal();render();}});
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
render();navigate('overview');if(remote){$('apiConnect').textContent='Disconnect API';$('modeLabel').textContent='CONNECTING API';$('modeLabel').classList.remove('connected');updateModeLabels();$('companySelect').value=remote.companies?.[0]?.id||'';refreshRemote();}
})();