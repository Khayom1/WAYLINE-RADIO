(() => {
'use strict';
if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));
const KEY='wayline-radio:workspace:v2',SESSION='wayline-radio:api-session:v1', $=id=>document.getElementById(id);
function storageGet(name,key){try{return window[name].getItem(key);}catch{return null;}}
function storageSet(name,key,value){try{window[name].setItem(key,value);return true;}catch{return false;}}
function storageRemove(name,key){try{window[name].removeItem(key);}catch{}}
const dict={
en:{rightUnverified:"License not verified",rightCommercial:"Commercial permission missing",rightStreaming:"Streaming permission missing",rightType:"License type missing",rightProof:"Valid HTTPS license proof missing",rightHolder:"Rights holder missing",rightExpiry:"License expired or invalid expiry date",rightManaged:"Normalized managed MP3 upload required",trackEligible:"Eligible",trackBlocked:"Blocked",trackAudioUploaded:"Audio path recorded",trackNoAudio:"No audio path",trackEdit:"Edit",trackArchive:"Archive",trackNoMatches:"No tracks match. Add only content you are authorized to broadcast.",trackNoBlocked:"No blocked tracks in this company.",trackUncategorized:"Uncategorized",apiObserved:'API responded',httpObserved:'Streaming HTTP reachable (legacy report)',heartbeatObserved:'Recent heartbeat',healthUnknown:'No current report',publicPlayback:'Public audio playback',playbackUnchecked:'Not checked',mountReported:'Mount reported by server',mountUnknown:'Mount not confirmed',externalConfigured:'External URL configured',stationMissing:'Station not configured',workspace:'WORKSPACE',mainNavigationLabel:'Main navigation',selectedCompanyLabel:'Selected company',interfaceLanguageLabel:'Language',dailyTrend:'Daily listening trend',day:'Day',published:'Published',ttsAudioReady:'Audio ready',ttsAudioPending:'Audio generation pending',ttsAudioRetry:'Retry scheduled',ttsAudioError:'Audio generation failed',ttsAudioMissing:'Audio not generated',ttsLanguages:'Languages',ttsAttempts:'Attempts',apiDatabase:'API / database',streamingEngine:'Streaming engine',collectorWorker:'Collector worker',broadcasterWorker:'Broadcaster worker',workerStale:'Heartbeat stale',workerMissing:'No heartbeat',ready:'Ready',unavailable:'Unavailable',connectApi:'Connect API',lastChecked:'Last checked',neverChecked:'Not checked yet',sourceError:'Collector error',sourceHealthy:'Healthy',sourceStale:'Stale',sourceNeverChecked:'Not checked',allStations:'All stations',averageSession:'Average session',last7Days:'Last 7 days',last14Days:'Last 14 days',last30Days:'Last 30 days',exportCsv:'Export CSV',analytics:'Audience analytics',analyticsDesc:'Listener sessions and listening time for the selected company.',sessions:'Sessions',activeListeners:'Active listeners',listeningTime:'Listening time',sessions24h:'Last 24 hours',analyticsConnect:'Connect the API to view audience analytics.',noAnalytics:'No completed listener sessions in this period.',analyticsUnavailable:'No current data for this company and period.',analyticsReceived:'Last received data for this company and period.',overview:'Overview',companies:'Companies',stations:'Stations',library:'Music library',information:'Information intake',announcements:'Announcements',priority:'Priority',setPriority:'Set priority',expiry:'Expires',setExpiry:'Set expiry',expiryPrompt:'Expiry (ISO-8601 with timezone; blank clears):',expiryUpdated:'Announcement expiry updated.',invalidExpiry:'Enter a future ISO-8601 timestamp with timezone.',priorityPrompt:'Priority (0 normal, 5 highest):',priorityUpdated:'Announcement priority updated.',invalidPriority:'Priority must be an integer from 0 to 5.',rights:'Rights & licensing',listener:'Listener app',localMode:'LOCAL DEMO MODE',localDesc:'Changes stay in this browser',networkOverview:'NETWORK OVERVIEW',radioOperations:'Radio operations',overviewDesc:'A clear view of your company radio network.',addCompany:'Add company',registeredCompanies:'Registered companies',configuredStations:'Configured stations',musicTracks:'Music tracks',rightsChecked:'Rights-controlled library',pendingItems:'Pending items',reviewBeforeAir:'Review before broadcast',companyStations:'Company stations',separateStations:'Separate radio environments',viewAll:'View all →',broadcastReadiness:'Broadcast readiness',basedOnConfig:'Based on current configuration',safetyFirst:'Rights first',musicBlocked:'Unverified music is blocked',rightsNote:'A track needs valid proof plus commercial and internet-streaming permission before broadcast.',honestDemo:'Environment status',demoNote:'Local demo data stays in this browser. Connect the API for shared company data.',companiesDesc:'Create and manage separate company environments.',stationsDesc:'Configure each company public audio stream.',station:'Station',company:'Company',status:'Status',libraryDesc:'Every track must carry rights metadata before broadcast.',addTrack:'Add track',track:'Track',artist:'Artist',category:'Category',license:'License',broadcast:'Broadcast',rightsDisclaimer:'Rights status is an administrative record, not legal certification.',informationDesc:'RSS/Atom collection feeds a review queue; nothing goes on air automatically.',addSource:'Add source',sources:'Configured sources',reviewQueue:'Review queue',reviewDesc:'Approve or reject collected information.',announcementsDesc:'Prepare company messages in all three languages. The listener PWA can play TTS overlays; direct Icecast stays music-only.',createAnnouncement:'Create announcement',threeLanguagesRequired:'Three language versions required',announcementRule:'Tajik, Russian and English must all be complete before approval.',announcementApproved:'Announcement approved. The listener PWA can auto-play its TTS overlay when audio is ready; direct Icecast streams remain music-only.',rightsPageDesc:'Review ownership and permitted-use records.',requiredMetadata:'Required track metadata',meta1:'Artist, composer and rights holder',meta2:'License type and original source',meta3:'Evidence or written permission',meta4:'Commercial broadcast permission',meta5:'Internet streaming permission',meta6:'Territory and expiry date',eligibilityRule:'Broadcast eligibility rule',eligibilityDesc:'A track is eligible only when every required rights flag is confirmed and the license is still valid.',noLegalGuarantee:'The platform cannot independently certify a license or its territory.',blockedTracks:'Tracks not cleared for broadcast',reason:'Reason',uploadAudio:'Upload audio',retryTts:'Retry audio',ttsRetryQueued:'Audio retry queued.',activity:'Activity log',activityDesc:'Review company-scoped administrative and worker actions.',loadMore:'Load more',noActivity:'No company activity recorded yet.',team:'Team & access',teamDesc:'Manage company members and secure invitations.',inviteMember:'Invite member',members:'Company members',invitations:'Pending invitations',manualInviteDelivery:'Invitation delivery is manual',manualInviteDeliveryDesc:'Create a one-time link, copy it and send it through your trusted channel. Links expire after seven days.',inviteEmailPrompt:'Email address to invite:',inviteRolePrompt:'Role: viewer or editor (platform administrators may also choose company_admin):',inviteCreated:'Invitation created. Send the copied link to the invited person.',inviteLinkCopied:'Invitation link copied.',inviteLinkCopyFallback:'Copy this invitation link:',noMembers:'No company members found.',noInvitations:'No pending invitations.',memberRole:'Role',changeMemberRole:'Change role',removeMember:'Remove member',revokeInvitation:'Revoke invitation',confirmRemoveMember:'Remove this person from the company?',confirmRevokeInvitation:'Revoke this invitation?',memberRemoved:'Company access removed.',invitationRevoked:'Invitation revoked.',memberRolePrompt:'New role (viewer or editor; platform administrators may also choose company_admin):'},
ru:{rightUnverified:"Лицензия не проверена",rightCommercial:"Нет разрешения на коммерческое использование",rightStreaming:"Нет разрешения на интернет-вещание",rightType:"Тип лицензии не указан",rightProof:"Нет действительной ссылки HTTPS на подтверждение лицензии",rightHolder:"Правообладатель не указан",rightExpiry:"Лицензия истекла или дата недействительна",rightManaged:"Требуется управляемый нормализованный MP3",trackEligible:"Допущено",trackBlocked:"Заблокировано",trackAudioUploaded:"Путь к аудио записан",trackNoAudio:"Нет пути к аудио",trackEdit:"Изменить",trackArchive:"В архив",trackNoMatches:"Нет подходящих треков. Добавляйте только материалы, на которые у вас есть права вещания.",trackNoBlocked:"В этой компании нет заблокированных треков.",trackUncategorized:"Без категории",apiObserved:'API ответил',httpObserved:'HTTP сервера доступен (старый формат)',heartbeatObserved:'Недавний сигнал',healthUnknown:'Нет актуальных данных',publicPlayback:'Публичное воспроизведение',playbackUnchecked:'Не проверено',mountReported:'Сервер сообщил о потоке',mountUnknown:'Поток не подтверждён',externalConfigured:'Внешний URL настроен',stationMissing:'Станция не настроена',workspace:'РАБОЧАЯ ОБЛАСТЬ',mainNavigationLabel:'Основная навигация',selectedCompanyLabel:'Выбранная компания',interfaceLanguageLabel:'Язык интерфейса',dailyTrend:'Ежедневная статистика прослушивания',day:'День',published:'Опубликовано',ttsAudioReady:'Аудио готово',ttsAudioPending:'Ожидается генерация аудио',ttsAudioRetry:'Повтор запланирован',ttsAudioError:'Ошибка генерации аудио',ttsAudioMissing:'Аудио не создано',ttsLanguages:'Языки',ttsAttempts:'Попытки',apiDatabase:'API / база данных',streamingEngine:'Потоковый сервер',collectorWorker:'Сборщик данных',broadcasterWorker:'Вещательный модуль',workerStale:'Сигнал устарел',workerMissing:'Нет сигнала',ready:'Готово',unavailable:'Недоступно',connectApi:'Подключите API',lastChecked:'Последняя проверка',neverChecked:'Ещё не проверялся',sourceError:'Ошибка сборщика',sourceHealthy:'Работает',sourceStale:'Устарел',sourceNeverChecked:'Не проверялся',allStations:'Все станции',averageSession:'Средний сеанс',last7Days:'Последние 7 дней',last14Days:'Последние 14 дней',last30Days:'Последние 30 дней',exportCsv:'Экспорт CSV',analytics:'Аналитика аудитории',analyticsDesc:'Сеансы прослушивания и время эфира для выбранной компании.',sessions:'Сеансы',activeListeners:'Слушатели сейчас',listeningTime:'Время прослушивания',sessions24h:'За 24 часа',analyticsConnect:'Подключите API, чтобы увидеть аналитику аудитории.',noAnalytics:'За этот период завершённых сеансов нет.',analyticsUnavailable:'Нет актуальных данных для этой компании и периода.',analyticsReceived:'Последние полученные данные для этой компании и периода.',overview:'Обзор',companies:'Компании',stations:'Станции',library:'Музыкальная библиотека',information:'Сбор информации',announcements:'Объявления',priority:'Приоритет',setPriority:'Изменить приоритет',expiry:'Истекает',setExpiry:'Срок действия',expiryPrompt:'Срок действия (ISO-8601 с часовым поясом; пусто — снять):',expiryUpdated:'Срок объявления обновлён.',invalidExpiry:'Укажите будущую дату ISO-8601 с часовым поясом.',priorityPrompt:'Приоритет (0 обычный, 5 высший):',priorityUpdated:'Приоритет объявления обновлён.',invalidPriority:'Приоритет должен быть целым числом от 0 до 5.',rights:'Права и лицензии',listener:'Приложение слушателя',localMode:'ЛОКАЛЬНЫЙ ДЕМО-РЕЖИМ',localDesc:'Изменения хранятся в этом браузере',networkOverview:'ОБЗОР СЕТИ',radioOperations:'Работа радиосети',overviewDesc:'Обзор радиосети вашей компании.',addCompany:'Добавить компанию',registeredCompanies:'Зарегистрированные компании',configuredStations:'Настроенные станции',musicTracks:'Музыкальные треки',rightsChecked:'Библиотека с проверкой прав',pendingItems:'Ожидают проверки',reviewBeforeAir:'Проверить до эфира',companyStations:'Радиостанции компаний',separateStations:'Отдельные радиосреды',viewAll:'Все →',broadcastReadiness:'Готовность к эфиру',basedOnConfig:'По текущей конфигурации',safetyFirst:'Сначала права',musicBlocked:'Непроверенная музыка заблокирована',rightsNote:'Для эфира нужны доказательство прав и разрешения на коммерческое использование и интернет-вещание.',honestDemo:'Статус среды',demoNote:'Демо-данные хранятся в браузере. Подключите API для общей базы компаний.',companiesDesc:'Создание отдельных сред компаний.',stationsDesc:'Настройка публичного аудиопотока компании.',station:'Станция',company:'Компания',status:'Статус',libraryDesc:'У каждого трека должны быть указаны права.',addTrack:'Добавить трек',track:'Трек',artist:'Исполнитель',category:'Категория',license:'Лицензия',broadcast:'Эфир',rightsDisclaimer:'Статус прав — административная запись, а не юридическая сертификация.',informationDesc:'RSS/Atom-источники попадают в очередь проверки; автоматического эфира нет.',addSource:'Добавить источник',sources:'Источники',reviewQueue:'Очередь проверки',reviewDesc:'Одобрите или отклоните собранную информацию.',announcementsDesc:'Готовьте объявления на трёх языках. PWA слушателя воспроизводит TTS поверх музыки; прямой Icecast остаётся музыкальным.',createAnnouncement:'Создать объявление',threeLanguagesRequired:'Нужны три языковые версии',announcementRule:'Для одобрения нужны полные тексты на таджикском, русском и английском.',announcementApproved:'Объявление одобрено. PWA слушателя может автоматически воспроизвести TTS поверх музыки, когда аудио будет готово; прямые потоки Icecast остаются музыкальными.',rightsPageDesc:'Учёт авторства и разрешённого использования.',requiredMetadata:'Обязательные данные трека',meta1:'Исполнитель, композитор и правообладатель',meta2:'Тип лицензии и исходный источник',meta3:'Доказательство или письменное разрешение',meta4:'Разрешение на коммерческое вещание',meta5:'Разрешение на интернет-вещание',meta6:'Территория и срок действия',eligibilityRule:'Условие допуска в эфир',eligibilityDesc:'Все разрешения должны быть подтверждены, а лицензия — действовать.',noLegalGuarantee:'Платформа не может самостоятельно подтвердить лицензию и её территорию.',blockedTracks:'Треки без допуска в эфир',reason:'Причина',uploadAudio:'Загрузить аудио',retryTts:'Повторить аудио',ttsRetryQueued:'Повторная генерация аудио поставлена в очередь.',activity:'Журнал действий',activityDesc:'История административных действий компании и рабочих процессов.',loadMore:'Загрузить ещё',noActivity:'Действий компании пока нет.',team:'Команда и доступ',teamDesc:'Управление участниками компании и приглашениями.',inviteMember:'Пригласить участника',members:'Участники компании',invitations:'Ожидающие приглашения',manualInviteDelivery:'Отправка приглашения вручную',manualInviteDeliveryDesc:'Создайте одноразовую ссылку, скопируйте её и отправьте по доверенному каналу. Ссылка действует семь дней.',inviteEmailPrompt:'Email для приглашения:',inviteRolePrompt:'Роль: viewer или editor (администратор платформы также может выбрать company_admin):',inviteCreated:'Приглашение создано. Отправьте ссылку приглашённому.',inviteLinkCopied:'Ссылка приглашения скопирована.',inviteLinkCopyFallback:'Скопируйте ссылку приглашения:',noMembers:'Участники компании не найдены.',noInvitations:'Нет ожидающих приглашений.',memberRole:'Роль',changeMemberRole:'Изменить роль',removeMember:'Удалить участника',revokeInvitation:'Отозвать приглашение',confirmRemoveMember:'Удалить доступ этого пользователя к компании?',confirmRevokeInvitation:'Отозвать это приглашение?',memberRemoved:'Доступ к компании удалён.',invitationRevoked:'Приглашение отозвано.',memberRolePrompt:'Новая роль (viewer или editor; администратор платформы также может выбрать company_admin):'},
tg:{rightUnverified:"Иҷозатнома санҷида нашудааст",rightCommercial:"Иҷозати истифодаи тиҷоратӣ нест",rightStreaming:"Иҷозати пахши интернетӣ нест",rightType:"Навъи иҷозатнома нишон дода нашудааст",rightProof:"Истиноди дурусти HTTPS ба далели иҷозатнома нест",rightHolder:"Соҳиби ҳуқуқ нишон дода нашудааст",rightExpiry:"Муҳлати иҷозатнома гузаштааст ё сана нодуруст аст",rightManaged:"Боргузории MP3-и идорашаванда ва меъёрӣ лозим аст",trackEligible:"Иҷозат дорад",trackBlocked:"Манъ шудааст",trackAudioUploaded:"Масири аудио сабт шудааст",trackNoAudio:"Масири аудио нест",trackEdit:"Таҳрир",trackArchive:"Бойгонӣ",trackNoMatches:"Сабти мувофиқ нест. Танҳо маводи дорои иҷозати пахшро илова кунед.",trackNoBlocked:"Дар ин ширкат сабти манъшуда нест.",trackUncategorized:"Бе гурӯҳ",apiObserved:'API ҷавоб дод',httpObserved:'HTTP-и сервер дастрас (гузориши пешина)',heartbeatObserved:'Сигнали нав',healthUnknown:'Гузориши ҷорӣ нест',publicPlayback:'Навозиши умумии аудио',playbackUnchecked:'Санҷида нашудааст',mountReported:'Сервер аз ҷараён хабар дод',mountUnknown:'Ҷараён тасдиқ нашудааст',externalConfigured:'URL-и беруна танзим шудааст',stationMissing:'Радио танзим нашудааст',workspace:'ФАЗОИ КОРӢ',mainNavigationLabel:'Паймоиши асосӣ',selectedCompanyLabel:'Ширкати интихобшуда',interfaceLanguageLabel:'Забони интерфейс',dailyTrend:'Омори ҳаррӯзаи гӯшкунӣ',day:'Рӯз',published:'Нашр шуд',ttsAudioReady:'Аудио омода аст',ttsAudioPending:'Сохтани аудио интизор аст',ttsAudioRetry:'Кӯшиши навбатӣ ба нақша гирифта шуд',ttsAudioError:'Хатои сохтани аудио',ttsAudioMissing:'Аудио сохта нашудааст',ttsLanguages:'Забонҳо',ttsAttempts:'Кӯшишҳо',apiDatabase:'API / пойгоҳи додаҳо',streamingEngine:'Сервери пахш',collectorWorker:'Ҷамъоварии маълумот',broadcasterWorker:'Модули пахш',workerStale:'Сигнал кӯҳна аст',workerMissing:'Сигнал нест',ready:'Омода',unavailable:'Дастнорас',connectApi:'API-ро пайваст кунед',lastChecked:'Санҷиши охирин',neverChecked:'Ҳанӯз санҷида нашудааст',sourceError:'Хатои ҷамъоварӣ',sourceHealthy:'Фаъол',sourceStale:'Кӯҳна',sourceNeverChecked:'Санҷида нашудааст',allStations:'Ҳамаи радиоҳо',averageSession:'Давомнокии миёна',last7Days:'7 рӯзи охир',last14Days:'14 рӯзи охир',last30Days:'30 рӯзи охир',exportCsv:'Содироти CSV',analytics:'Таҳлили шунавандагон',analyticsDesc:'Сеансҳои гӯшкунӣ ва вақти шунидани радиои ширкати интихобшуда.',sessions:'Сеансҳо',activeListeners:'Шунавандагони фаъол',listeningTime:'Вақти гӯшкунӣ',sessions24h:'24 соати охир',analyticsConnect:'Барои дидани таҳлил ба API пайваст шавед.',noAnalytics:'Дар ин давра сеанси анҷомёфта нест.',analyticsUnavailable:'Барои ин ширкат ва давра маълумоти ҷорӣ нест.',analyticsReceived:'Маълумоти охирини гирифташуда барои ин ширкат ва давра.',overview:'Шарҳи умумӣ',companies:'Ширкатҳо',stations:'Радиостансияҳо',library:'Китобхонаи мусиқӣ',information:'Ҷамъоварии маълумот',announcements:'Эълонҳо',priority:'Афзалият',setPriority:'Тағйири афзалият',expiry:'Муҳлат',setExpiry:'Тағйири муҳлат',expiryPrompt:'Муҳлат (ISO-8601 бо минтақаи вақт; холӣ — бекор кардан):',expiryUpdated:'Муҳлати эълон нав шуд.',invalidExpiry:'Санаи ояндаи ISO-8601 бо минтақаи вақт ворид кунед.',priorityPrompt:'Афзалият (0 одӣ, 5 баландтарин):',priorityUpdated:'Афзалияти эълон нав шуд.',invalidPriority:'Афзалият бояд адади бутуни аз 0 то 5 бошад.',rights:'Ҳуқуқ ва литсензия',listener:'Барномаи шунаванда',localMode:'РЕЖИМИ НАМОИШӢ',localDesc:'Тағйирот дар браузер мемонад',networkOverview:'ШАРҲИ ШАБАКА',radioOperations:'Идоракунии радио',overviewDesc:'Вазъи радиои ширкатҳои шумо.',addCompany:'Иловаи ширкат',registeredCompanies:'Ширкатҳои сабтшуда',configuredStations:'Радиостансияҳои танзимшуда',musicTracks:'Сурудҳо',rightsChecked:'Китобхонаи ҳуқуқаш санҷидашуда',pendingItems:'Дар навбати санҷиш',reviewBeforeAir:'Пеш аз эфир санҷед',companyStations:'Радиои ширкатҳо',separateStations:'Муҳити алоҳида барои ҳар ширкат',viewAll:'Ҳамаро бин →',broadcastReadiness:'Омодагӣ ба эфир',basedOnConfig:'Аз рӯи танзимоти ҷорӣ',safetyFirst:'Аввал ҳуқуқ',musicBlocked:'Мусиқии тасдиқнашуда баста аст',rightsNote:'Барои эфир далели ҳуқуқ ва иҷозати истифодаи тиҷоратӣ ва пахши интернетӣ зарур аст.',honestDemo:'Вазъи муҳит',demoNote:'Маълумоти намоишӣ дар браузер мемонад. Барои маълумоти муштарак ба API пайваст шавед.',companiesDesc:'Сохтан ва идора кардани муҳити ширкатҳо.',stationsDesc:'Танзими ҷараёни аудио барои ҳар ширкат.',station:'Радио',company:'Ширкат',status:'Вазъият',libraryDesc:'Пеш аз эфир ҳуқуқи ҳар суруд бояд сабт шавад.',addTrack:'Иловаи суруд',track:'Суруд',artist:'Иҷрокунанда',category:'Категория',license:'Литсензия',broadcast:'Эфир',rightsDisclaimer:'Вазъи ҳуқуқ сабти маъмурӣ аст, на тасдиқи мустақили ҳуқуқӣ.',informationDesc:'Маълумоти RSS/Atom ба навбати санҷиш меояд; худкор пахш намешавад.',addSource:'Иловаи манбаъ',sources:'Манбаъҳои пайвастшуда',reviewQueue:'Навбати санҷиш',reviewDesc:'Маълумоти ҷамъшударо тасдиқ ё рад кунед.',announcementsDesc:'Эълонҳои ширкатро бо се забон омода кунед. PWA-и шунаванда TTS-ро болои мусиқӣ пахш мекунад; Icecast мустақим танҳо мусиқӣ мемонад.',createAnnouncement:'Сохтани эълон',threeLanguagesRequired:'Се забон ҳатмист',announcementRule:'Барои тасдиқ матнҳои тоҷикӣ, русӣ ва англисӣ бояд пур бошанд.',announcementApproved:'Эълон тасдиқ шуд. PWA-и шунаванда баъди омода шудани аудио метавонад TTS-ро болои мусиқӣ худкор пахш кунад; ҷараёни мустақими Icecast танҳо мусиқӣ мемонад.',rightsPageDesc:'Назорати муаллифӣ ва иҷозати истифода.',requiredMetadata:'Маълумоти ҳатмии суруд',meta1:'Иҷрокунанда, оҳангсоз ва соҳиби ҳуқуқ',meta2:'Навъи литсензия ва манбаи аслӣ',meta3:'Далел ё иҷозати хаттӣ',meta4:'Иҷозати пахши тиҷоратӣ',meta5:'Иҷозати пахши интернетӣ',meta6:'Ҳудуди истифода ва муҳлати иҷозат',eligibilityRule:'Шарти иҷозат ба эфир',eligibilityDesc:'Ҳамаи иҷозатҳо бояд тасдиқ шаванд ва литсензия муҳлаташ нагузашта бошад.',noLegalGuarantee:'Система аслияти ҳуҷҷат ё ҳудуди ҳуқуқиро мустақилона тасдиқ карда наметавонад.',blockedTracks:'Сурудҳои ҳанӯз иҷозатнадошта',reason:'Сабаб',uploadAudio:'Боркунии аудио',retryTts:'Аз нав сохтани аудио',ttsRetryQueued:'Сохтани такрории аудио ба навбат гузошта шуд.',activity:'Таърихи амалҳо',activityDesc:'Намоиши амалҳои маъмурӣ ва кори worker-ҳои ширкат.',loadMore:'Бештар нишон деҳ',noActivity:'Ҳоло амали сабтшуда нест.',team:'Даста ва дастрасӣ',teamDesc:'Идоракунии аъзои ширкат ва даъватҳо.',inviteMember:'Даъвати аъзо',members:'Аъзои ширкат',invitations:'Даъватҳои интизор',manualInviteDelivery:'Фиристодани даъват дастӣ аст',manualInviteDeliveryDesc:'Пайванди яккарата созед, нусха бардоред ва тавассути канали боэътимод фиристед. Пайванд 7 рӯз эътибор дорад.',inviteEmailPrompt:'Email барои даъват:',inviteRolePrompt:'Нақш: viewer ё editor (администратори платформа метавонад company_admin интихоб кунад):',inviteCreated:'Даъват сохта шуд. Пайвандро ба шахси даъватшуда фиристед.',inviteLinkCopied:'Пайванди даъват нусха шуд.',inviteLinkCopyFallback:'Пайванди даъватро нусха бардоред:',noMembers:'Аъзои ширкат ёфт нашуд.',noInvitations:'Даъвати интизор нест.',memberRole:'Нақш',changeMemberRole:'Тағйири нақш',removeMember:'Ҳазфи аъзо',revokeInvitation:'Бекор кардани даъват',confirmRemoveMember:'Дастрасии ин шахсро аз ширкат гирем?',confirmRevokeInvitation:'Ин даъватро бекор кунем?',memberRemoved:'Дастрасии ширкат ҳазф шуд.',invitationRevoked:'Даъват бекор шуд.',memberRolePrompt:'Нақши нав (viewer ё editor; администратори платформа метавонад company_admin интихоб кунад):'}
};
Object.assign(dict.en,{"scheduleDatePrompt":"Local date and time (YYYY-MM-DDTHH:mm), using this device's timezone:","scheduleIncomplete":"Complete all three language versions before scheduling.","scheduleFormat":"Use YYYY-MM-DDTHH:mm in your local time.","scheduleInvalid":"Enter a valid, unambiguous local date and time.","scheduleFuture":"Choose a future date and time.","scheduleDone":"Announcement scheduled.","scheduleExpiry":"Existing expiry must be a valid time later than publication."});
Object.assign(dict.ru,{"scheduleDatePrompt":"Местные дата и время (ГГГГ-ММ-ДДTЧЧ:ММ), часовой пояс устройства:","scheduleIncomplete":"Заполните все три языковые версии перед планированием.","scheduleFormat":"Используйте формат YYYY-MM-DDTHH:mm в местном времени.","scheduleInvalid":"Укажите действительные однозначные местные дату и время.","scheduleFuture":"Выберите будущие дату и время.","scheduleDone":"Объявление запланировано.","scheduleExpiry":"Срок действия должен быть действительной датой позже публикации."});
Object.assign(dict.tg,{"scheduleDatePrompt":"Сана ва вақти маҳаллӣ (YYYY-MM-DDTHH:mm), минтақаи вақти дастгоҳ:","scheduleIncomplete":"Пеш аз нақшагирӣ ҳамаи се нусхаи забониро пур кунед.","scheduleFormat":"Формати YYYY-MM-DDTHH:mm-ро бо вақти маҳаллӣ истифода баред.","scheduleInvalid":"Сана ва вақти дурусти бидуни номуайяниро ворид кунед.","scheduleFuture":"Сана ва вақти ояндаро интихоб кунед.","scheduleDone":"Эълон ба нақша гирифта шуд.","scheduleExpiry":"Муҳлати мавҷуда бояд вақти дурусти баъд аз нашр бошад."});
Object.assign(dict.en,{"stationNamePrompt":"Station name:","stationDescriptionPrompt":"Station description:","stationActivePrompt":"Station active? Type YES to enable or NO to disable:","stationStreamPrompt":"Public HTTPS stream URL (blank clears):","stationStreamInvalid":"Enter a valid public HTTPS URL without credentials (up to 1,000 characters).","stationEditInvalid":"Provide a name (1–120 characters), description (up to 1,000), and YES or NO.","stationSettingsSaved":"Station settings saved. Playback has not been tested.","stationSettingsRefresh":"Station settings saved; the refreshed list is unavailable.","stationSettingsStale":"The station changed. Review fresh settings before editing again.","stationSettingsUnknown":"The save was not confirmed. Review current settings before trying again."});
Object.assign(dict.ru,{"stationNamePrompt":"Название станции:","stationDescriptionPrompt":"Описание станции:","stationActivePrompt":"Станция активна? Введите YES для включения или NO для отключения:","stationStreamPrompt":"Публичный HTTPS URL потока (пусто — очистить):","stationStreamInvalid":"Укажите публичный HTTPS URL без учётных данных (до 1000 символов).","stationEditInvalid":"Укажите название (1–120 символов), описание (до 1000) и YES или NO.","stationSettingsSaved":"Настройки станции сохранены. Воспроизведение не проверено.","stationSettingsRefresh":"Настройки станции сохранены; обновлённый список недоступен.","stationSettingsStale":"Станция изменилась. Проверьте текущие настройки перед редактированием.","stationSettingsUnknown":"Сохранение не подтверждено. Проверьте настройки перед повторной попыткой."});
Object.assign(dict.tg,{"stationNamePrompt":"Номи радиостансия:","stationDescriptionPrompt":"Тавсифи радиостансия:","stationActivePrompt":"Радиостансия фаъол аст? Барои фаъолсозӣ YES ё барои ғайрифаъолсозӣ NO нависед:","stationStreamPrompt":"URL-и оммавии HTTPS-и ҷараён (холӣ — пок кардан):","stationStreamInvalid":"URL-и дурусти оммавии HTTPS бе маълумоти воридшавӣ нависед (то 1000 аломат).","stationEditInvalid":"Ном (1–120 аломат), тавсиф (то 1000) ва YES ё NO ворид кунед.","stationSettingsSaved":"Танзимоти радио захира шуд. Навозиш санҷида нашудааст.","stationSettingsRefresh":"Танзимоти радио захира шуд; рӯйхати нав дастнорас аст.","stationSettingsStale":"Радиостансия тағйир ёфт. Пеш аз таҳрир танзимоти ҷориро санҷед.","stationSettingsUnknown":"Захиракунӣ тасдиқ нашуд. Пеш аз кӯшиши дигар танзимотро санҷед."});
Object.assign(dict.en,{stationObservationUnavailable:"Station observation unavailable.",stationDisabledSetting:"Station disabled (setting)",stationDemoUnchecked:"Demo — playback not checked",stationEditLabel:"Edit",stationStreamLabel:"Configure stream",companyStationLabel:"Company station",publicStreamLabel:"Public stream",stationConfigured:"Configured",stationRouteMissing:"Not configured"});
Object.assign(dict.ru,{stationObservationUnavailable:"Сведения о станции недоступны.",stationDisabledSetting:"Станция отключена (настройка)",stationDemoUnchecked:"Демо — воспроизведение не проверено",stationEditLabel:"Изменить",stationStreamLabel:"Настроить поток",companyStationLabel:"Станция компании",publicStreamLabel:"Публичный поток",stationConfigured:"Настроено",stationRouteMissing:"Не настроено"});
Object.assign(dict.tg,{stationObservationUnavailable:"Маълумоти истгоҳ дастрас нест.",stationDisabledSetting:"Радио ғайрифаъол аст (танзимот)",stationDemoUnchecked:"Намуна — навозиш санҷида нашудааст",stationEditLabel:"Таҳрир",stationStreamLabel:"Танзими ҷараён",companyStationLabel:"Истгоҳи ширкат",publicStreamLabel:"Ҷараёни оммавӣ",stationConfigured:"Танзим шудааст",stationRouteMissing:"Танзим нашудааст"});
Object.assign(dict.en,{expiryReview:'Review a freshly loaded announcement before changing its expiry again.',expiryUnknown:'Could not confirm the expiry update. Review the current announcement before trying again.',expirySavedRefresh:'Expiry saved; the refreshed announcement is unavailable.'});
Object.assign(dict.ru,{expiryReview:'Перед повторным изменением срока проверьте заново загруженное объявление.',expiryUnknown:'Не удалось подтвердить изменение срока. Проверьте текущее объявление перед повторной попыткой.',expirySavedRefresh:'Срок сохранён; обновлённое объявление недоступно.'});
Object.assign(dict.tg,{expiryReview:'Пеш аз тағйири дубораи муҳлат эълони аз нав боршударо санҷед.',expiryUnknown:'Тағйири муҳлат тасдиқ нашуд. Пеш аз кӯшиши дигар эълони ҷориро санҷед.',expirySavedRefresh:'Муҳлат захира шуд; эълони навшуда дастрас нест.'});
Object.assign(dict.en,{analyticsWindowNote:'Summary: completed sessions started in the selected rolling server period. Daily trend: UTC calendar dates including the server’s current date; totals may differ. Active listeners: reported active sessions, not unique people.',analyticsActiveEvidence:'Reported active sessions',analyticsCompletedEvidence:'Completed sessions',analyticsDayUtc:'Day (UTC)'});
Object.assign(dict.ru,{analyticsWindowNote:'Сводка: завершённые сеансы, начатые в выбранном скользящем периоде сервера. Динамика по дням: календарные даты UTC, включая текущую дату сервера; итоги могут отличаться. Активные слушатели: зарегистрированные активные сеансы, а не уникальные люди.',analyticsActiveEvidence:'Зарегистрированные активные сеансы',analyticsCompletedEvidence:'Завершённые сеансы',analyticsDayUtc:'День (UTC)'});
Object.assign(dict.tg,{analyticsWindowNote:'Ҷамъбаст: сеансҳои анҷомёфтае, ки дар давраи ҳаракаткунандаи интихобшудаи сервер оғоз шудаанд. Раванди рӯзона: санаҳои тақвимии UTC, аз ҷумла санаи ҷории сервер; ҷамъҳо метавонанд фарқ кунанд. Шунавандагони фаъол: сеансҳои фаъоли сабтшуда, на шумораи одамони алоҳида.',analyticsActiveEvidence:'Сеансҳои фаъоли сабтшуда',analyticsCompletedEvidence:'Сеансҳои анҷомёфта',analyticsDayUtc:'Рӯз (UTC)'});
Object.assign(dict.en,{infoReviewApprove:'Approve',infoReviewReject:'Reject',infoReviewTitle:'Translation title',infoReviewBody:'Translation text',infoReviewIncomplete:'Complete all three versions (title up to 500, text up to 5,000 characters).',infoReviewConfirm:'Approve the prepared three language versions? Approval allows listener publication; delivery or audio creation is not confirmed.',infoReviewRejectConfirm:'Reject this collected item?',infoReviewDemoConfirm:'Approve these three versions in this browser demo only? No real publication.',infoReviewDemoReject:'Reject this item in this browser demo only?',infoReviewUnavailable:'No verified information review list. Refresh to review items.',infoReviewReload:'Review the freshly loaded item before deciding again.',infoReviewUnknown:'Could not confirm the review. Review the current list before another attempt.',infoReviewSaved:'Information review saved. Publication or audio delivery is not confirmed.',infoReviewSavedRefresh:'Information review saved; refreshed list unavailable. Publication or audio delivery is not confirmed.'});
Object.assign(dict.ru,{infoReviewApprove:'Одобрить',infoReviewReject:'Отклонить',infoReviewTitle:'Заголовок перевода',infoReviewBody:'Текст перевода',infoReviewIncomplete:'Заполните все три версии (заголовок до 500, текст до 5000 символов).',infoReviewConfirm:'Одобрить подготовленные версии на трёх языках? Одобрение разрешает публикацию для слушателей; доставка или озвучивание не подтверждаются.',infoReviewRejectConfirm:'Отклонить этот собранный материал?',infoReviewDemoConfirm:'Одобрить три версии только в демоверсии браузера? Реальной публикации нет.',infoReviewDemoReject:'Отклонить материал только в демоверсии браузера?',infoReviewUnavailable:'Нет проверенного списка материалов. Обновите список перед проверкой.',infoReviewReload:'Проверьте заново загруженный материал перед повторным решением.',infoReviewUnknown:'Не удалось подтвердить решение. Проверьте текущий список перед повторной попыткой.',infoReviewSaved:'Решение по материалу сохранено. Публикация или доставка аудио не подтверждены.',infoReviewSavedRefresh:'Решение сохранено; обновлённый список недоступен. Публикация или доставка аудио не подтверждены.'});
Object.assign(dict.tg,{infoReviewApprove:'Тасдиқ кардан',infoReviewReject:'Рад кардан',infoReviewTitle:'Сарлавҳаи тарҷума',infoReviewBody:'Матни тарҷума',infoReviewIncomplete:'Ҳар се нусхаро пур кунед (сарлавҳа то 500, матн то 5000 аломат).',infoReviewConfirm:'Се нусхаи забонии омодашударо тасдиқ мекунед? Тасдиқ нашрро барои шунавандагон иҷозат медиҳад; расидан ё овозсозӣ тасдиқ нашудааст.',infoReviewRejectConfirm:'Ин маводи ҷамъшударо рад мекунед?',infoReviewDemoConfirm:'Ин се нусхаро танҳо дар намоиши браузер тасдиқ мекунед? Нашри воқеӣ нест.',infoReviewDemoReject:'Ин маводро танҳо дар намоиши браузер рад мекунед?',infoReviewUnavailable:'Рӯйхати тасдиқшудаи мавод нест. Пеш аз баррасӣ онро нав кунед.',infoReviewReload:'Пеш аз қарори дубора маводи аз нав боршударо баррасӣ кунед.',infoReviewUnknown:'Қарор тасдиқ нашуд. Пеш аз кӯшиши дигар рӯйхати ҷориро баррасӣ кунед.',infoReviewSaved:'Қарор оид ба мавод захира шуд. Нашр ё расидани овоз тасдиқ нашудааст.',infoReviewSavedRefresh:'Қарор захира шуд; рӯйхати нав дастнорас аст. Нашр ё расидани овоз тасдиқ нашудааст.'});
Object.assign(dict.en,{trackAllCategories:'All categories',trackNoCategory:'No category',trackNamedCategories:'Named categories',trackCategoryFilter:'Filter tracks by category',trackSearchLabel:'Search by title, artist or composer',trackSearchPlaceholder:'Search title, artist or composer'});
Object.assign(dict.ru,{trackAllCategories:'Все категории',trackNoCategory:'Без назначенной категории',trackNamedCategories:'Именованные категории',trackCategoryFilter:'Фильтр по категории',trackSearchLabel:'Поиск по названию, исполнителю или композитору',trackSearchPlaceholder:'Название, исполнитель или композитор'});
Object.assign(dict.tg,{trackAllCategories:'Ҳамаи гурӯҳҳо',trackNoCategory:'Гурӯҳ таъин нашудааст',trackNamedCategories:'Гурӯҳҳои номдор',trackCategoryFilter:'Филтр аз рӯи гурӯҳ',trackSearchLabel:'Ҷустуҷӯ аз рӯи ном, иҷрокунанда ё оҳангсоз',trackSearchPlaceholder:'Ном, иҷрокунанда ё оҳангсоз'});
Object.assign(dict.en,{"trackCreateTitle":"Track title:","trackCreateArtist":"Artist / performer:","trackCreateComposer":"Composer (optional):","trackCreateAlbum":"Album (optional):","trackCreateCategory":"Category (blank for uncategorized):","trackCreateLicense":"Exact license type or written agreement:","trackCreateSource":"Original license/source URL or agreement reference:","trackCreateProof":"License proof URL (HTTPS):","trackCreateHolder":"Rights holder:","trackCreateReference":"Optional reference URL (not used for live broadcast):","trackCreateCommercial":"Commercial broadcast explicitly permitted? Type YES only if checked:","trackCreateStreaming":"Internet streaming explicitly permitted? Type YES only if checked:","trackCreateVerified":"Have you inspected the actual rights document? Type VERIFY:","trackCreateExpiry":"Expiry date YYYY-MM-DD (blank if perpetual):","trackCreateBusy":"Another track proposal is being processed.","trackCreateInvalid":"Enter a title, artist and valid license type for shared storage; check metadata lengths, URLs and expiry.","trackCreateUnknown":"Could not confirm track creation. Check the library before another attempt. No automatic retry was sent.","trackCreateSaved":"Track metadata saved. Live broadcast is not confirmed; managed audio is still required.","trackCreateRefreshFailed":"Track metadata saved, but the library could not be refreshed. Live broadcast is not confirmed.","trackCreateDemo":"Track metadata saved in the browser demo only. No broadcast is confirmed.","trackCreateSession":"Track metadata is in this tab only; browser storage is unavailable. No broadcast is confirmed."});
Object.assign(dict.ru,{"trackCreateTitle":"Название композиции:","trackCreateArtist":"Исполнитель:","trackCreateComposer":"Композитор (необязательно):","trackCreateAlbum":"Альбом (необязательно):","trackCreateCategory":"Категория (пусто — без категории):","trackCreateLicense":"Точный тип лицензии или письменного соглашения:","trackCreateSource":"Исходная ссылка на лицензию или реквизиты соглашения:","trackCreateProof":"Ссылка HTTPS на подтверждение лицензии:","trackCreateHolder":"Правообладатель:","trackCreateReference":"Необязательная справочная ссылка (не используется для эфира):","trackCreateCommercial":"Коммерческое вещание явно разрешено? Введите YES только после проверки:","trackCreateStreaming":"Интернет-вещание явно разрешено? Введите YES только после проверки:","trackCreateVerified":"Вы проверили сам документ о правах? Введите VERIFY:","trackCreateExpiry":"Срок действия YYYY-MM-DD (пусто — бессрочно):","trackCreateBusy":"Обрабатывается другая композиция.","trackCreateInvalid":"Укажите название, исполнителя и действительный тип лицензии; проверьте длину полей, ссылки и срок действия.","trackCreateUnknown":"Создание композиции не подтверждено. Проверьте библиотеку перед новой попыткой. Автоматический повтор не отправлен.","trackCreateSaved":"Метаданные композиции сохранены. Эфир не подтверждён; ещё нужна управляемая аудиозапись.","trackCreateRefreshFailed":"Метаданные сохранены, но библиотека не обновилась. Эфир не подтверждён.","trackCreateDemo":"Метаданные сохранены только в демоверсии браузера. Эфир не подтверждён.","trackCreateSession":"Метаданные только в этой вкладке; хранилище недоступно. Эфир не подтверждён."});
Object.assign(dict.tg,{"trackCreateTitle":"Номи суруд:","trackCreateArtist":"Иҷрокунанда:","trackCreateComposer":"Оҳангсоз (ихтиёрӣ):","trackCreateAlbum":"Албом (ихтиёрӣ):","trackCreateCategory":"Гурӯҳ (холӣ — бе гурӯҳ):","trackCreateLicense":"Навъи дақиқи иҷозатнома ё созишномаи хаттӣ:","trackCreateSource":"Истиноди аслии иҷозатнома ё маълумоти созишнома:","trackCreateProof":"Истиноди HTTPS ба далели иҷозатнома:","trackCreateHolder":"Соҳиби ҳуқуқ:","trackCreateReference":"Истиноди ихтиёрӣ барои маълумот (барои пахши зинда истифода намешавад):","trackCreateCommercial":"Оё пахши тиҷоратӣ ошкоро иҷозат аст? Танҳо пас аз санҷиш YES нависед:","trackCreateStreaming":"Оё пахши интернетӣ ошкоро иҷозат аст? Танҳо пас аз санҷиш YES нависед:","trackCreateVerified":"Оё ҳуҷҷати ҳуқуқро санҷидед? VERIFY нависед:","trackCreateExpiry":"Муҳлати амал YYYY-MM-DD (холӣ — бемӯҳлат):","trackCreateBusy":"Пешниҳоди суруди дигар коркард мешавад.","trackCreateInvalid":"Ном, иҷрокунанда ва навъи дурусти иҷозатномаро ворид кунед; дарозии майдонҳо, истинодҳо ва муҳлатро санҷед.","trackCreateUnknown":"Сабти суруд тасдиқ нашуд. Пеш аз кӯшиши нав китобхонаро санҷед. Такрори худкор фиристода нашуд.","trackCreateSaved":"Маълумоти суруд сабт шуд. Пахши зинда тасдиқ нашудааст; аудиои идорашаванда лозим аст.","trackCreateRefreshFailed":"Маълумоти суруд сабт шуд, аммо китобхона нав нашуд. Пахши зинда тасдиқ нашудааст.","trackCreateDemo":"Маълумоти суруд танҳо дар намоиши браузер сабт шуд. Пахш тасдиқ нашудааст.","trackCreateSession":"Маълумот танҳо дар ҳамин ҷадвал аст; захираи браузер дастнорас аст. Пахш тасдиқ нашудааст."});
Object.assign(dict.en,{rightServerUnconfirmed:'Server rights check not confirmed',trackServerEligible:'Server metadata passed (last report)',trackServerRightsCount:'Server-reported metadata checks (last report)',trackDemoRightsCount:'Demo metadata checks'});
Object.assign(dict.ru,{rightServerUnconfirmed:'Проверка прав сервером не подтверждена',trackServerEligible:'Проверка метаданных пройдена (последний ответ)',trackServerRightsCount:'Проверка метаданных сервером (последний ответ)',trackDemoRightsCount:'Проверка метаданных в демоверсии'});
Object.assign(dict.tg,{rightServerUnconfirmed:'Санҷиши ҳуқуқ аз сервер тасдиқ нашуд',trackServerEligible:'Санҷиши маълумот гузашт (посухи охир)',trackServerRightsCount:'Санҷиши маълумот аз сервер (посухи охир)',trackDemoRightsCount:'Санҷиши маълумот дар намоиш'});
const base=()=>({companies:[{id:'cnu',name:'CNU',slug:'cnu',default_language:'en'},{id:'etl',name:'ETL',slug:'etl',default_language:'en'}],stations:[{id:'cnu-station',company_id:'cnu',companyId:'cnu',name:'CNU Radio',slug:'cnu-radio',stream_url:'',streamUrl:'',active:true},{id:'etl-station',company_id:'etl',companyId:'etl',name:'ETL Radio',slug:'etl-radio',stream_url:'',streamUrl:'',active:true}],tracks:[],sources:[],items:[],announcements:[],analytics:null,health:null,members:[],invitations:[],auditLogs:[],auditOffset:0,auditHasMore:false});
function loadLocal(){try{const v=JSON.parse(storageGet('localStorage',KEY));return v&&Array.isArray(v.companies)&&Array.isArray(v.stations)?{...base(),...v}:base();}catch{return base();}}
const savedLanguage=storageGet('localStorage','wayline-language');
let toastTimer=null;
let state=loadLocal(),lang=['en','ru','tg'].includes(savedLanguage)?savedLanguage:'en',activePage='overview',remote=null,remoteRefreshSequence=0,loadedRemoteCompanyId='',analyticsDays=7;
let stationViewEpoch={};
function validRemoteSession(value){return !!value&&typeof value.token==='string'&&!!value.token&&Array.isArray(value.companies)&&value.companies.length>0&&value.companies.every(c=>c&&typeof c.id==='string'&&!!c.id)&&value.user&&typeof value.user==='object';}
try{const stored=JSON.parse(storageGet('sessionStorage',SESSION));remote=validRemoteSession(stored)?stored:null;}catch{}
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
Object.assign(dict.en,{loginEyebrow:'SECURE CONNECTION',loginTitle:'Connect to WAYLINE API',loginDescription:'Sign in to manage shared company stations and broadcast content.',loginEmailLabel:'Administrator email',loginPasswordLabel:'Password',loginEmailPlaceholder:'admin@example.com',loginPasswordPlaceholder:'Enter your password',loginCancel:'Cancel',loginSubmit:'Connect securely',loginConnecting:'Signing in and checking company access…',loginRejected:'Sign-in could not be verified. Check your email, password and access.',loginRateLimited:'Too many sign-in attempts. Try again later.',loginUnavailable:'Could not connect to the API. Try again.',loginNoAccess:'No usable active company access was returned.',loginRefreshFailed:'Sign-in could not establish a verified company connection. Try again.',loginConnected:'Connected to WAYLINE API'});
Object.assign(dict.ru,{loginEyebrow:'БЕЗОПАСНОЕ ПОДКЛЮЧЕНИЕ',loginTitle:'Подключение к WAYLINE API',loginDescription:'Войдите, чтобы управлять общими станциями компании и содержанием эфира.',loginEmailLabel:'Электронная почта администратора',loginPasswordLabel:'Пароль',loginEmailPlaceholder:'admin@example.com',loginPasswordPlaceholder:'Введите пароль',loginCancel:'Отмена',loginSubmit:'Подключиться безопасно',loginConnecting:'Вход и проверка доступа к компании…',loginRejected:'Не удалось подтвердить вход. Проверьте почту, пароль и доступ.',loginRateLimited:'Слишком много попыток входа. Попробуйте позже.',loginUnavailable:'Не удалось подключиться к API. Попробуйте снова.',loginNoAccess:'Нет доступного активного доступа к компании.',loginRefreshFailed:'Не удалось установить проверенное подключение к компании. Попробуйте снова.',loginConnected:'Подключено к WAYLINE API'});
Object.assign(dict.tg,{loginEyebrow:'ПАЙВАСТИ БЕХАТАР',loginTitle:'Пайвастшавӣ ба WAYLINE API',loginDescription:'Барои идоракунии истгоҳҳои муштараки ширкат ва муҳтавои пахш ворид шавед.',loginEmailLabel:'Почтаи электронии мудир',loginPasswordLabel:'Рамз',loginEmailPlaceholder:'admin@example.com',loginPasswordPlaceholder:'Рамзро ворид кунед',loginCancel:'Бекор кардан',loginSubmit:'Бехатар пайваст шудан',loginConnecting:'Воридшавӣ ва санҷиши дастрасӣ ба ширкат…',loginRejected:'Воридшавӣ тасдиқ нашуд. Почта, рамз ва дастрасиро санҷед.',loginRateLimited:'Кӯшишҳои воридшавӣ аз ҳад зиёданд. Дертар кӯшиш кунед.',loginUnavailable:'Пайвастшавӣ ба API муяссар нашуд. Боз кӯшиш кунед.',loginNoAccess:'Дастрасии фаъол ба ширкат дастрас нашуд.',loginRefreshFailed:'Пайвасти санҷидашуда ба ширкат барқарор нашуд. Боз кӯшиш кунед.',loginConnected:'Ба WAYLINE API пайваст шуд'});
Object.assign(dict.en,{trackArchiveConfirm:'Archive this shared track?',trackArchiveDemoConfirm:'Remove this track from the browser demo?',trackArchiveUnknown:'Could not confirm the track archive. Check the library before trying again. No automatic retry was sent.',trackArchiveSaved:'The server acknowledged the archive; the track is no longer listed in the refreshed library. Broadcast is not confirmed.',trackArchiveRefreshUnconfirmed:'The server acknowledged the archive, but the refreshed library could not confirm the removal. Check the library before trying again. Broadcast is not confirmed.',trackArchiveDemo:'Track removed from the browser demo only.',trackArchiveSession:'Track removed in this tab only; browser storage is unavailable.'});
Object.assign(dict.ru,{trackArchiveConfirm:'Архивировать эту общую композицию?',trackArchiveDemoConfirm:'Удалить композицию из демоверсии браузера?',trackArchiveUnknown:'Архивирование композиции не подтверждено. Проверьте библиотеку перед новой попыткой. Автоматического повтора нет.',trackArchiveSaved:'Сервер подтвердил архивирование; композиция больше не отображается в обновлённой библиотеке. Эфир не подтверждён.',trackArchiveRefreshUnconfirmed:'Сервер подтвердил архивирование, но удаление из обновлённой библиотеки не подтверждено. Проверьте библиотеку перед новой попыткой. Эфир не подтверждён.',trackArchiveDemo:'Композиция удалена только из демоверсии браузера.',trackArchiveSession:'Композиция удалена только в этой вкладке; хранилище браузера недоступно.'});
Object.assign(dict.tg,{trackArchiveConfirm:'Ин суруди муштаракро ба бойгонӣ гузорем?',trackArchiveDemoConfirm:'Ин сурудро аз намоиши браузер хориҷ кунем?',trackArchiveUnknown:'Ба бойгонӣ гузоштани суруд тасдиқ нашуд. Пеш аз кӯшиши нав китобхонаро санҷед. Такрори худкор нест.',trackArchiveSaved:'Сервер ба бойгонӣ гузоштани сурудро тасдиқ кард; суруд дигар дар китобхонаи навшуда нишон дода намешавад. Пахш тасдиқ нашудааст.',trackArchiveRefreshUnconfirmed:'Сервер ба бойгонӣ гузоштани сурудро тасдиқ кард, аммо хориҷ шудани он аз китобхонаи навшуда тасдиқ нашуд. Пеш аз кӯшиши нав китобхонаро санҷед. Пахш тасдиқ нашудааст.',trackArchiveDemo:'Суруд танҳо аз намоиши браузер хориҷ шуд.',trackArchiveSession:'Суруд танҳо дар ҳамин ҷадвал хориҷ шуд; захираи браузер дастнорас аст.'});
const tr=k=>dict[lang]?.[k]||dict.en[k]||k;
const selectedCompany=()=> $('companySelect').value||state.companies[0]?.id||'';
function currentRole(){if(!remote)return 'local_admin';if(remote.user?.role==='platform_admin')return 'platform_admin';return remote.companies?.find(c=>c?.id===selectedCompany())?.role||'viewer';}
function canEdit(){return !remote||currentRole()!=='viewer';}
function canCreateCompany(){return !remote||remote.user?.role==='platform_admin';}
function canManageMembers(){const company=selectedCompany();return !!remote&&Array.isArray(remote.companies)&&remote.companies.some(c=>c?.id===company)&&['platform_admin','company_admin'].includes(currentRole());}
let adminScopeEpoch=0,activeAudit=null,activeInvitation=null,pendingLogin=null,pendingAudioPicker=null;
let loginUiAttempt=null,loginNoticeKey=null;
let auditObservation=null,teamObservation=null,activeTeamMutation=null;
let stationReadSequence=0,stationObservation=null;
const stationEditBarriers=new WeakMap();
// The API still enforces permissions. This fence governs use of async UI results.
function invalidateAdminScope(){adminScopeEpoch++;pendingAudioPicker=null;healthObservation=null;healthRequestInFlight=null;stationObservation=null;auditObservation=null;teamObservation=null;}
function captureRemoteScope(){return remote?{connection:remote,company:selectedCompany(),epoch:adminScopeEpoch,role:currentRole()}:null;}
function remoteScopeCurrent(ticket){return sameAdminScope(ticket,captureRemoteScope());}
function platformScopeCurrent(ticket){return ticket?.role==='platform_admin'&&remoteScopeCurrent(ticket);}
function loginDialogIsOpen(){const dialog=$('apiLoginDialog');return dialog?.open===true||dialog?.hasAttribute?.('open')===true;}
function renderLoginNotice(){
 const status=$('apiLoginStatus'),text=loginNoticeKey?tr(loginNoticeKey):'';
 if(status&&status.textContent!==text)status.textContent=text;
 const email=$('apiLoginEmail'),password=$('apiLoginPassword');
 if(email)email.placeholder=tr('loginEmailPlaceholder');if(password)password.placeholder=tr('loginPasswordPlaceholder');
}
function loginAttemptModalCurrent(attempt){return !attempt.dialog||($('apiLoginDialog')===attempt.dialog&&loginDialogIsOpen());}
function showLoginNotice(attempt,key){
 if(loginUiAttempt!==attempt||!loginAttemptModalCurrent(attempt))return;
 if(loginDialogIsOpen()){loginNoticeKey=key;renderLoginNotice();}
 else if(key!=='loginConnecting')toast(tr(key));
}
function resetLoginNotice(){loginUiAttempt=null;loginNoticeKey=null;renderLoginNotice();}
function handleLoginDialogClose(event){
 if(event.currentTarget!==$('apiLoginDialog')||loginDialogIsOpen())return;
 if(pendingLogin)cancelLogin();else{resetLoginNotice();$('apiLoginPassword').value='';}
}
function cancelLogin(){
 const attempt=pendingLogin;pendingLogin=null;resetLoginNotice();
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
function toast(m){if(loginUiAttempt?.dialog)return;const el=$('toast');el.textContent=m;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2600);}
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
// Remote labels are conservative metadata evidence from the last scoped
// catalogue response, not dispatch authorization or live playback proof.
function sharedTrackRights(t){
 if(!t||!Object.hasOwn(t,'company_id')||t.company_id!==selectedCompany()||(Object.hasOwn(t,'companyId')&&t.companyId!==t.company_id)||loadedRemoteCompanyId!==selectedCompany()||!Object.hasOwn(t,'is_active')||t.is_active!==true)return 'rightServerUnconfirmed';
 if(!Object.hasOwn(t,'license_verified')||t.license_verified!==true)return 'rightUnverified';
 if(!Object.hasOwn(t,'commercial_allowed')||t.commercial_allowed!==true)return 'rightCommercial';
 if(!Object.hasOwn(t,'streaming_allowed')||t.streaming_allowed!==true)return 'rightStreaming';
 if(!Object.hasOwn(t,'license_type')||typeof t.license_type!=='string'||!t.license_type.trim())return 'rightType';
 if(!Object.hasOwn(t,'license_proof_url')||typeof t.license_proof_url!=='string'||!isHttpsUrl(t.license_proof_url))return 'rightProof';
 if(!Object.hasOwn(t,'rights_holder')||typeof t.rights_holder!=='string'||!t.rights_holder.trim())return 'rightHolder';
 // The server reports its own UTC rights check; a browser clock cannot
 // promote a remote row. Validate the supplied date shape without guessing.
 if(!Object.hasOwn(t,'license_expires_at')||!(t.license_expires_at===null||typeof t.license_expires_at==='string'&&canonicalExpiry(t.license_expires_at)!==null&&canonicalExpiry(t.license_expires_at)!==undefined))return 'rightExpiry';
 if(!Object.hasOwn(t,'audio_file_path')||typeof t.audio_file_path!=='string'||!/^uploads\/[a-f0-9-]{36}\.mp3$/i.test(t.audio_file_path))return 'rightManaged';
 if(!Object.hasOwn(t,'broadcast_eligible')||t.broadcast_eligible!==true)return 'rightServerUnconfirmed';
 return '';
}
function rights(t){if(remote)return sharedTrackRights(t);if(!(t.licenseVerified??t.license_verified))return 'rightUnverified';if(!(t.commercialAllowed??t.commercial_allowed))return 'rightCommercial';if(!(t.streamingAllowed??t.streaming_allowed))return 'rightStreaming';if(!t.licenseType&&!t.license_type)return 'rightType';if(!isHttpsUrl(t.licenseProof||t.license_proof_url))return 'rightProof';if(!(t.rightsHolder||t.rights_holder))return 'rightHolder';const expiry=canonicalExpiry(t.expires??t.license_expires_at);if(expiry===undefined||(expiry!==null&&expiry<new Date().toISOString().slice(0,10)))return 'rightExpiry';if(!/^uploads\/[a-f0-9-]{36}\.mp3$/i.test(t.audioFilePath||t.audio_file_path||''))return 'rightManaged';return '';}
const eligible=t=>!rights(t);
// Explicit zone and Gregorian fields; Date.parse alone normalizes impossible dates.
function exactAnnouncementInstant(value){
 const parts=typeof value==='string'?/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})$/i.exec(value):null;
 if(!parts||parts[0]!==value||!validDateOnly(parts[1])||Number(parts[2])>23||Number(parts[3])>59||Number(parts[4]||0)>59)return null;
 const zone=parts[6].toUpperCase(),hours=zone==='Z'?0:Number(zone.slice(1,3)),minutes=zone==='Z'?0:Number(zone.slice(4,6));
 if(hours>14||minutes>59||(hours===14&&minutes!==0))return null;
 const timestamp=Date.parse(value);return Number.isFinite(timestamp)?timestamp:null;
}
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
// Announcement rows must be verified before the existing render path assigns
// a selected-company projection. Other API paths and mutations are unchanged.
async function readAnnouncementSnapshot(ticket,sequence){
 const current=()=>sequence===remoteRefreshSequence&&remoteScopeCurrent(ticket);
 const stale=()=>{const error=new Error('API request no longer current.');error.stale=true;return error;};
 if(!ticket?.connection?.token||!current())throw stale();
 const response=await fetch(apiBase()+'/api/v1/admin/announcements',{
  method:'GET',cache:'no-store',redirect:'error',
  headers:{authorization:'Bearer '+ticket.connection.token,'x-company-id':ticket.company,accept:'application/json'},
  signal:AbortSignal.timeout(35000)
 });
 const payload=await response.json().catch(()=>null);
 if(!current())throw stale();
 const rows=payload?.announcements,ids=new Set();
 const valid=payload&&typeof payload==='object'&&!Array.isArray(payload)&&Object.hasOwn(payload,'announcements')&&
  Array.isArray(rows)&&rows.length<=200&&rows.every(row=>{
   if(!row||typeof row!=='object'||Array.isArray(row)||
     !['id','company_id','row_version','status'].every(k=>Object.hasOwn(row,k))||
     typeof row.id!=='string'||!row.id||row.id.length>128||ids.has(row.id)||
     row.company_id!==ticket.company||(Object.hasOwn(row,'companyId')&&row.companyId!==ticket.company)||
     typeof row.row_version!=='string'||!(/^[1-9][0-9]{0,9}$/).test(row.row_version)||Number(row.row_version)>4294967295||
     !['draft','approved','scheduled','published','cancelled'].includes(row.status))return false;
   ids.add(row.id);return true;
  });
 if(response.status!==200||response.redirected===true||!valid){
  const error=new Error('Announcement list could not be verified.');error.status=response.status;throw error;
 }
 return payload;
}
// The review list is a scoped read witness, not a generic successful response.
const informationTextKeys=['tg','ru','en'].flatMap(l=>['title_'+l,'body_'+l]);
function validInformationVersion(value){return typeof value==='string'&&/^[1-9][0-9]{0,9}$/.test(value)&&Number(value)<=4294967295&&String(Number(value))===value;}
function validInformationRow(row,company){
 return !!row&&typeof row==='object'&&!Array.isArray(row)&&['id','company_id','row_version','status','original_language','title_original','body_original',...informationTextKeys].every(k=>Object.hasOwn(row,k))&&
  typeof row.id==='string'&&!!row.id&&row.id.length<=128&&row.company_id===company&&(!Object.hasOwn(row,'companyId')||row.companyId===company)&&validInformationVersion(row.row_version)&&
  ['pending','approved','rejected','queued'].includes(row.status)&&['tg','ru','en'].includes(row.original_language)&&['title_original','body_original',...informationTextKeys].every(k=>typeof row[k]==='string');
}
async function readInformationSnapshot(ticket,sequence){
 const current=()=>sequence===remoteRefreshSequence&&remoteScopeCurrent(ticket);
 const stale=()=>{const error=new Error('API request no longer current.');error.stale=true;return error;};
 if(!ticket?.connection?.token||!current())throw stale();
 const response=await fetch(apiBase()+'/api/v1/admin/information',{method:'GET',cache:'no-store',redirect:'error',
  headers:{authorization:'Bearer '+ticket.connection.token,'x-company-id':ticket.company,accept:'application/json'},signal:AbortSignal.timeout(35000)});
 const payload=await response.json().catch(()=>null);if(!current())throw stale();
 const rows=payload?.items,ids=new Set();
 if(response.status!==200||response.redirected!==false||!payload||typeof payload!=='object'||Array.isArray(payload)||!Object.hasOwn(payload,'items')||!Array.isArray(rows)||rows.length>200||
  !rows.every(row=>{if(!validInformationRow(row,ticket.company)||ids.has(row.id))return false;ids.add(row.id);return true;})){
  const error=new Error('Information list could not be verified.');error.status=response.redirected===false?response.status:undefined;throw error;
 }
 return payload;
}
function informationSnapshotCurrent(){
 const witness=informationReviewWitness;
 return !!witness&&witness.sequence===remoteRefreshSequence&&remoteScopeCurrent(witness.ticket)&&loadedRemoteCompanyId===witness.ticket.company&&witness.rows===state.items;
}
// One monotonic request identity for full refresh, polling and mutation recovery.
function beginStationRead(scope=captureRemoteScope()){return {scope,sequence:++stationReadSequence};}
function stationReadCurrent(ticket){return !!ticket&&ticket.sequence===stationReadSequence&&remoteScopeCurrent(ticket.scope);}
function stationObservationCurrent(){
 return !!stationObservation&&stationReadCurrent(stationObservation.ticket)&&
  loadedRemoteCompanyId===stationObservation.ticket.scope.company&&stationObservation.rows===state.stations;
}
function observedStationRows(){return remote&&!stationObservationCurrent()?[]:state.stations;}
function validStationReadVersion(value){return typeof value==='string'&&/^[1-9][0-9]{0,9}$/.test(value)&&Number(value)<=4294967295;}
async function readStationSnapshot(ticket){
 if(!stationReadCurrent(ticket)||!ticket.scope?.connection?.token)return null;
 try{
  const response=await fetch(apiBase()+'/api/v1/admin/stations',{
   method:'GET',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(35000),
   headers:{authorization:'Bearer '+ticket.scope.connection.token,'x-company-id':ticket.scope.company,accept:'application/json'}
  });
  if(!stationReadCurrent(ticket))return null;
  if(response.status===401||response.status===403){accessDenied();return null;}
  if(response.status!==200||response.redirected!==false)return null;
  const payload=await response.json().catch(()=>null);
  if(!stationReadCurrent(ticket))return null;
  const rows=payload?.stations,ids=new Set(),slugs=new Set(),company=ticket.scope.company;
  if(!payload||typeof payload!=='object'||Array.isArray(payload)||!Object.hasOwn(payload,'stations')||!Array.isArray(rows)||rows.length>200||
   !rows.every(row=>{
    if(!row||typeof row!=='object'||Array.isArray(row)||!['id','company_id','row_version','name','slug','description','is_active','stream_url','is_live'].every(k=>Object.hasOwn(row,k))||
     typeof row.id!=='string'||!row.id||row.id.length>128||ids.has(row.id)||row.company_id!==company||
     (Object.hasOwn(row,'companyId')&&row.companyId!==company)||!validStationReadVersion(row.row_version)||
     typeof row.name!=='string'||!row.name.trim()||row.name.length>120||
     typeof row.slug!=='string'||!(/^[a-z0-9][a-z0-9-]{0,79}$/i).test(row.slug)||slugs.has(row.slug.toLowerCase())||
     !(row.description===null||typeof row.description==='string')||typeof row.is_active!=='boolean'||
     !(row.stream_url===null||typeof row.stream_url==='string')||
     (row.stream_url ? row.is_live!==null : typeof row.is_live!=='boolean')||
     (Object.hasOwn(row,'streamUrl')&&row.streamUrl!==(row.stream_url||''))||
     (Object.hasOwn(row,'active')&&row.active!==row.is_active)||(Object.hasOwn(row,'isActive')&&row.isActive!==row.is_active))return false;
    ids.add(row.id);slugs.add(row.slug.toLowerCase());return true;
   }))return null;
  return rows;
 }catch{return null;}
}
function stationRowsCompatible(ticket,rows){
 const map=stationEditBarriers.get(ticket.scope.connection);
 return !map||rows.every(row=>{
  const marker=map.get(JSON.stringify([ticket.scope.company,row.id]));
  if(!marker)return true;
  if(row.row_version===marker.submittedVersion&&
    (marker.confirmedVersion!==null||Object.keys(marker.submittedFields).some(k=>!Object.is(row[k],marker.submittedFields[k]))))return false;
  if(marker.confirmedVersion!==null&&row.row_version===marker.confirmedVersion&&
    Object.keys(marker.confirmedFields).some(k=>!Object.is(row[k],marker.confirmedFields[k])))return false;
  return true;
 });
}
function acceptStationRead(ticket,rows){
 if(!stationReadCurrent(ticket)||loadedRemoteCompanyId!==ticket.scope.company)return false;
 if(rows===null||!stationRowsCompatible(ticket,rows)){stationObservation=null;return false;}
 state.stations=rows.map(row=>({...row,companyId:ticket.scope.company,streamUrl:row.stream_url||''}));
 stationObservation={ticket,rows:state.stations};return true;
}
// Analytics captions, metrics and export must have one exact range/scope
// observation. A visual range change or A–B–A selection is not a receipt.
let analyticsRangeEpoch=0,analyticsReadSequence=0,analyticsObservation=null;
function beginAnalyticsRead(scope=captureRemoteScope()){
 return {scope,days:analyticsDays,rangeEpoch:analyticsRangeEpoch,sequence:++analyticsReadSequence};
}
function analyticsReadCurrent(ticket){
 return !!ticket&&ticket.sequence===analyticsReadSequence&&ticket.rangeEpoch===analyticsRangeEpoch&&
  ticket.days===analyticsDays&&remoteScopeCurrent(ticket.scope);
}
function currentAnalytics(){
 const observation=analyticsObservation;
 return observation&&observation.ticket.rangeEpoch===analyticsRangeEpoch&&observation.ticket.days===analyticsDays&&
  remoteScopeCurrent(observation.ticket.scope)&&loadedRemoteCompanyId===observation.ticket.scope.company&&
  observation.data===state.analytics?observation.data:null;
}
function analyticsResultValid(result,days){
 const whole=v=>(typeof v==='number'||typeof v==='string'&&/^(0|[1-9][0-9]*)$/.test(v))&&Number.isSafeInteger(Number(v))&&Number(v)>=0;
 if(!result||!Number.isInteger(days)||days<1||days>30||result.days!==days||!Array.isArray(result.stations)||!Array.isArray(result.daily))return false;
 const ids=new Map(),keys=new Set(),dates=new Set(),totals={sessions:0,active_listeners:0,listening_seconds:0,sessions_24h:0};
 for(const station of result.stations){
  if(!station||typeof station.id!=='string'||!station.id||station.id==='all'||ids.has(station.id)||typeof station.name!=='string'||!station.name.trim()||
   !['sessions','active_listeners','listening_seconds','average_session_seconds','sessions_24h'].every(k=>whole(station[k])))return false;
  ids.set(station.id,station.name);
  for(const key of Object.keys(totals)){totals[key]+=Number(station[key]);if(!Number.isSafeInteger(totals[key]))return false;}
 }
 // The API's UTC date_range CROSS JOIN emits every station/date, including
 // zero-session buckets. Do not infer missing values or anchor a server date
 // range to this device's clock. Different query snapshots may be incomplete.
 if(result.daily.length!==ids.size*days)return false;
 for(const row of result.daily){
  if(!row||!ids.has(row.station_id)||row.station_name!==ids.get(row.station_id)||typeof row.day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(row.day)||row.day.startsWith('0000-')||
   !whole(row.sessions)||!whole(row.listening_seconds))return false;
  const date=Date.parse(row.day+'T00:00:00.000Z');
  if(!Number.isFinite(date)||new Date(date).toISOString().slice(0,10)!==row.day)return false;
  const key=JSON.stringify([row.station_id,row.day]);if(keys.has(key))return false;keys.add(key);dates.add(date);
 }
 if(ids.size){
  const ordered=[...dates].sort((a,b)=>a-b);
  if(ordered.length!==days||ordered.some((day,index)=>index>0&&day-ordered[index-1]!==86400000))return false;
 }
 return true;
}
async function readAnalyticsSnapshot(ticket){
 if(!analyticsReadCurrent(ticket)||!ticket.scope?.connection?.token)return null;
 try{
  const response=await fetch(apiBase()+'/api/v1/admin/analytics?days='+ticket.days,{
   method:'GET',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(35000),
   headers:{authorization:'Bearer '+ticket.scope.connection.token,'x-company-id':ticket.scope.company,accept:'application/json'}
  });
  if(!analyticsReadCurrent(ticket))return null;
  if(response.status===401||response.status===403){accessDenied();return null;}
  if(response.status!==200||response.redirected===true)return null;
  const payload=await response.json().catch(()=>null);
  return analyticsReadCurrent(ticket)?payload:null;
 }catch{return null;}
}
function acceptAnalytics(ticket,result){
 if(!analyticsReadCurrent(ticket)||loadedRemoteCompanyId!==ticket.scope.company)return false;
 if(!analyticsResultValid(result,ticket.days)){analyticsObservation=null;state.analytics=null;return false;}
 state.analytics=result;analyticsObservation={ticket,data:result};return true;
}
function failAnalytics(ticket){
 if(analyticsReadCurrent(ticket)){analyticsObservation=null;state.analytics=null;}
}
function analyticsExportReady(){return !!currentAnalytics()?.stations.length;}
// A failed or superseded render cannot authorize a new approval.
function validTeamList(payload,kind){
 const keys=kind==='members'?['id','email','role','created_at']:kind==='invitations'?['id','email','role','created_at','expires_at','accepted_at','revoked_at']:null;
 if(!keys||!payload||typeof payload!=='object'||Array.isArray(payload)||!Object.hasOwn(payload,kind)||!Array.isArray(payload[kind])||
  (kind==='invitations'&&payload[kind].length>100))return false;
 const ids=new Set(),date=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
 return payload[kind].every(row=>{
  if(!row||typeof row!=='object'||Array.isArray(row)||!keys.every(k=>Object.hasOwn(row,k))||!validTeamUuid(row.id)||ids.has(row.id)||
   typeof row.email!=='string'||!row.email||row.email.length>254||!['viewer','editor','company_admin'].includes(row.role)||!date(row.created_at)||
   (kind==='invitations'&&(!date(row.expires_at)||row.accepted_at!==null||row.revoked_at!==null)))return false;
  ids.add(row.id);return true;
 });
}
function validTeamUuid(id){return typeof id==='string'&&id.length===36&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id);}
async function readTeamList(ticket,sequence,kind){
 const current=()=>sequence===remoteRefreshSequence&&remoteScopeCurrent(ticket)&&canManageMembers();
 const stale=()=>{const error=new Error('Team read no longer current.');error.stale=true;return error;};
 if(!ticket?.connection?.token||!current())throw stale();
 if(!['members','invitations'].includes(kind))throw new Error('Invalid team list.');
 const response=await fetch(apiBase()+'/api/v1/admin/'+kind,{method:'GET',cache:'no-store',redirect:'error',
  headers:{authorization:'Bearer '+ticket.connection.token,'x-company-id':ticket.company,accept:'application/json'},signal:AbortSignal.timeout(35000)});
 const payload=await response.json().catch(()=>null);
 if(!current())throw stale();
 if(response.status!==200||response.redirected!==false||!validTeamList(payload,kind)){
  const error=new Error('Team list could not be verified.');error.status=response.redirected===false?response.status:undefined;throw error;
 }
 const keys=kind==='members'?['id','email','role','created_at']:['id','email','role','created_at','expires_at','accepted_at','revoked_at'];
 // No token or unknown fields are projected from a roster/list response.
 return payload[kind].map(row=>Object.fromEntries(keys.map(key=>[key,row[key]])));
}
async function readTeamFirst(ticket,sequence,kind){
 try{return await readTeamList(ticket,sequence,kind);}
 catch(error){if(error.stale===true||error.status===401||error.status===403)throw error;return null;}
}
function teamSnapshotCurrent(){
 const o=teamObservation;
 return !!o&&canManageMembers()&&o.sequence===remoteRefreshSequence&&remoteScopeCurrent(o.ticket)&&loadedRemoteCompanyId===o.ticket.company&&
  o.actor===remote?.user?.id&&o.members===state.members&&o.invitations===state.invitations;
}
function acceptTeamSnapshot(ticket,sequence,members,invitations){
 teamObservation=null;
 if(!Array.isArray(members)||!Array.isArray(invitations)){state.members=[];state.invitations=[];return;}
 state.members=members;state.invitations=invitations;
 teamObservation={ticket,sequence,members,invitations,actor:remote?.user?.id};
}
// The API returns an offset page, not a stable snapshot or tenant echo.
function validAuditPage(payload,offset){
 if(!payload||typeof payload!=='object'||Array.isArray(payload)||!['events','limit','offset','has_more'].every(k=>Object.hasOwn(payload,k))||
  payload.limit!==50||payload.offset!==offset||typeof payload.has_more!=='boolean'||!Array.isArray(payload.events)||payload.events.length>50||
  (payload.has_more&&payload.events.length!==50))return false;
 const ids=new Set();
 return payload.events.every(row=>{
  if(!row||typeof row!=='object'||Array.isArray(row)||!['id','action','entity_type','entity_id','details','created_at','email'].every(k=>Object.hasOwn(row,k))||
   typeof row.id!=='string'||!(/^[1-9][0-9]{0,18}$/).test(row.id)||BigInt(row.id)>9223372036854775807n||String(BigInt(row.id))!==row.id||ids.has(row.id)||
   typeof row.action!=='string'||!row.action||row.action.length>100||typeof row.entity_type!=='string'||!row.entity_type||row.entity_type.length>60||
   (row.entity_id!==null&&typeof row.entity_id!=='string')||(row.email!==null&&typeof row.email!=='string')||
   typeof row.created_at!=='string'||!Number.isFinite(Date.parse(row.created_at))||new Date(row.created_at).toISOString()!==row.created_at)return false;
  ids.add(row.id);return true;
 });
}
async function readAuditPage(ticket,sequence,offset){
 const current=()=>sequence===remoteRefreshSequence&&remoteScopeCurrent(ticket)&&canManageMembers();
 const stale=()=>{const error=new Error('Audit request no longer current.');error.stale=true;return error;};
 if(!ticket?.connection?.token||!current())throw stale();
 if(!Number.isSafeInteger(offset)||offset<0||offset>5000)throw new Error('Invalid audit offset.');
 const endpoint=offset===0?'/api/v1/admin/audit-logs?limit=50&offset=0':'/api/v1/admin/audit-logs?limit=50&offset='+offset;
 const response=await fetch(apiBase()+endpoint,{method:'GET',cache:'no-store',redirect:'error',
  headers:{authorization:'Bearer '+ticket.connection.token,'x-company-id':ticket.company,accept:'application/json'},signal:AbortSignal.timeout(35000)});
 const payload=await response.json().catch(()=>null);
 if(!current())throw stale();
 if(response.status!==200||response.redirected!==false||!validAuditPage(payload,offset)){
  const error=new Error('Audit page could not be verified.');error.status=response.redirected===false?response.status:undefined;throw error;
 }
 return payload;
}
async function readAuditFirst(ticket,sequence){
 try{return await readAuditPage(ticket,sequence,0);}
 catch(error){if(error.stale===true||error.status===401||error.status===403)throw error;return null;}
}
function auditObservationDisplay(){
 const o=auditObservation;
 return !!o&&canManageMembers()&&remoteScopeCurrent(o.ticket)&&loadedRemoteCompanyId===o.ticket.company&&o.rows===state.auditLogs&&o.offset===state.auditOffset&&o.hasMore===state.auditHasMore;
}
function auditObservationCurrent(){return auditObservationDisplay()&&auditObservation.sequence===remoteRefreshSequence;}
function auditCanLoad(){
 return auditObservationCurrent()&&!auditObservation.blocked&&auditObservation.hasMore&&auditObservation.offset<=5000&&
  !(activeAudit?.observation===auditObservation);
}
function acceptAuditFirst(ticket,sequence,payload){
 if(!payload)return;
 state.auditLogs=payload.events;state.auditOffset=payload.events.length;state.auditHasMore=payload.has_more;
 auditObservation={ticket,sequence,rows:state.auditLogs,offset:state.auditOffset,hasMore:state.auditHasMore,blocked:null};
}
let announcementReviewWitness=null,announcementReviewPendingSequence=null,informationReviewWitness=null,informationReviewPendingSequence=null;
// Archive confirmation is stricter than the ordinary dashboard refresh.
// A malformed or cached projection is not evidence that a row disappeared.
async function readArchiveTrackSnapshot(ticket,sequence){
 const token=ticket?.connection?.token,actor=ticket?.connection?.user?.id;
 const current=()=>sequence===remoteRefreshSequence&&remoteScopeCurrent(ticket)&&ticket.connection.token===token&&ticket.connection.user?.id===actor;
 const stale=()=>{const error=new Error('API request no longer current.');error.stale=true;return error;};
 if(!token||!current())throw stale();
 const response=await fetch(apiBase()+'/api/v1/admin/tracks',{method:'GET',cache:'no-store',redirect:'error',
  headers:{authorization:'Bearer '+token,'x-company-id':ticket.company,accept:'application/json'},signal:AbortSignal.timeout(35000)});
 const payload=await response.json().catch(()=>null);
 if(!current())throw stale();
 if(response.redirected===false&&(response.status===401||response.status===403)){const error=new Error(tr('trackArchiveRefreshUnconfirmed'));error.status=response.status;throw error;}
 const ids=new Set(),rows=payload?.tracks;
 const valid=response.status===200&&response.redirected===false&&payload&&typeof payload==='object'&&!Array.isArray(payload)&&Object.hasOwn(payload,'tracks')&&Array.isArray(rows)&&rows.every(row=>{
  if(!row||typeof row!=='object'||Array.isArray(row)||!['id','company_id','is_active'].every(k=>Object.hasOwn(row,k))||typeof row.id!=='string'||!(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/).test(row.id)||ids.has(row.id)||
   row.company_id!==ticket.company||(Object.hasOwn(row,'companyId')&&row.companyId!==ticket.company)||row.is_active!==true)return false;
  ids.add(row.id);return true;
 });
 if(!valid)throw new Error(tr('trackArchiveRefreshUnconfirmed'));
 return payload;
}
async function refreshRemote(archiveWitness=null){if(archiveWitness)archiveWitness.confirmed=false;if(!remote)return false;const sequence=++remoteRefreshSequence;announcementReviewWitness=null;announcementReviewPendingSequence=sequence;informationReviewWitness=null;informationReviewPendingSequence=sequence;$('modeLabel').textContent='CONNECTING API';$('modeLabel').classList.remove('connected');updateModeLabels();try{const companies=(remote.companies||[]).map(c=>({id:c.id,name:c.name,slug:c.slug,default_language:c.default_language,role:c.role}));if(!companies.length)throw new Error('This account has no company access.');setOptions();if(!companies.some(c=>c.id===selectedCompany()))$('companySelect').value=companies[0].id;const requestedCompany=selectedCompany(),requestedDays=analyticsDays,refreshTicket=captureRemoteScope(),analyticsTicket=beginAnalyticsRead(refreshTicket),stationTicket=beginStationRead(refreshTicket);if(loadedRemoteCompanyId!==requestedCompany){loadedRemoteCompanyId='';state.companies=companies;state.stations=[];state.tracks=[];state.sources=[];state.items=[];state.announcements=[];state.analytics=null;state.members=[];state.invitations=[];state.auditLogs=[];state.auditOffset=0;state.auditHasMore=false;render();}else{renderStations();renderOverview();renderCompanies();renderSources();renderActivity();renderTeam();}const [st,trk,src,info,ann,analytics,team,inviteData,activityData]=await Promise.all([readStationSnapshot(stationTicket),archiveWitness?readArchiveTrackSnapshot(refreshTicket,sequence):api('/api/v1/admin/tracks'),api('/api/v1/admin/sources'),readInformationSnapshot(refreshTicket,sequence),readAnnouncementSnapshot(refreshTicket,sequence),readAnalyticsSnapshot(analyticsTicket),canManageMembers()?readTeamFirst(refreshTicket,sequence,'members'):Promise.resolve(null),canManageMembers()?readTeamFirst(refreshTicket,sequence,'invitations'):Promise.resolve(null),canManageMembers()?readAuditFirst(refreshTicket,sequence):Promise.resolve(null)]);if(sequence!==remoteRefreshSequence||requestedCompany!==selectedCompany()||!remoteScopeCurrent(refreshTicket))return false;const cid=requestedCompany;loadedRemoteCompanyId=cid;state.companies=companies;acceptStationRead(stationTicket,st);state.tracks=(trk.tracks||[]).map(t=>({...t,companyId:cid,licenseType:t.license_type,licenseProof:t.license_proof_url,rightsHolder:t.rights_holder,licenseVerified:t.license_verified,commercialAllowed:t.commercial_allowed,streamingAllowed:t.streaming_allowed,audioUrl:t.audio_url,expires:t.license_expires_at,category:t.category_name??null,composer:t.composer||''}));state.sources=(src.sources||[]).map(s=>({id:s.id,companyId:cid,name:s.name,url:s.feed_url,language:s.original_language,enabled:s.is_enabled,createdAt:s.created_at,lastCheckedAt:s.last_checked_at,lastError:s.last_error}));state.items=info.items.map(i=>({...i,id:i.id,companyId:cid,title:i.title_original,body:i.body_original,url:i.source_url,sourceName:i.source_name,original_language:i.original_language,status:i.status}));informationReviewWitness={ticket:refreshTicket,sequence,rows:state.items};state.announcements=(ann.announcements||[]).map(a=>({id:a.id,companyId:cid,status:a.status,...a}));if(canManageMembers())acceptTeamSnapshot(refreshTicket,sequence,team,inviteData);else{teamObservation=null;state.members=[];state.invitations=[];}if(canManageMembers())acceptAuditFirst(refreshTicket,sequence,activityData);else{auditObservation=null;state.auditLogs=[];state.auditOffset=0;state.auditHasMore=false;}acceptAnalytics(analyticsTicket,analytics);$('apiConnect').textContent='Disconnect API';$('modeLabel').textContent='CONNECTED API';$('modeLabel').classList.add('connected');render();if(sequence===remoteRefreshSequence&&remoteScopeCurrent(refreshTicket)){announcementReviewWitness={ticket:refreshTicket,sequence,rows:state.announcements};if(archiveWitness)archiveWitness.confirmed=!trk.tracks.some(row=>row.id===archiveWitness.id);}return true;}catch(e){if(sequence!==remoteRefreshSequence||e.stale===true)return false;if(e.status===401||e.status===403){accessDenied();}else if(/expired|invalid token|disabled/i.test(e.message)){disconnect();}else{$('apiConnect').textContent='Disconnect API';$('modeLabel').textContent='API UNAVAILABLE';$('modeLabel').classList.remove('connected');updateModeLabels();renderStations();renderOverview();renderCompanies();renderSources();renderActivity();renderTeam();toast(e.message);}return false;}finally{if(announcementReviewPendingSequence===sequence)announcementReviewPendingSequence=null;if(informationReviewPendingSequence===sequence)informationReviewPendingSequence=null;}}
async function connect(email,password){
 if(!email||!password)return;
 // A new explicit sign-in supersedes the previous attempt and any tentative session.
 // Do not retain an unvalidated token, even if the new login fails or is canceled.
 if(remote)disconnect(false);
 invalidateAdminScope();remoteRefreshSequence++;
 const dialog=loginDialogIsOpen()?$('apiLoginDialog'):null;
 const attempt={epoch:adminScopeEpoch,connection:null,dialog,passwordInput:dialog?$('apiLoginPassword'):null};pendingLogin=attempt;loginUiAttempt=attempt;
 const current=()=>pendingLogin===attempt&&attempt.epoch===adminScopeEpoch&&loginUiAttempt===attempt&&loginAttemptModalCurrent(attempt);
 let failure='loginUnavailable';
 showLoginNotice(attempt,'loginConnecting');
 try{
  const response=await fetch(apiBase()+'/api/v1/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password}),signal:AbortSignal.timeout(15000)});
  const data=await response.json();
  if(!current())return;
  if(!response.ok){failure=response.status===429?'loginRateLimited':[400,401,403].includes(response.status)?'loginRejected':'loginUnavailable';return;}
  if(!validRemoteSession(data)){failure='loginNoAccess';return;}
  loadedRemoteCompanyId='';remote={token:data.token,companies:data.companies,user:data.user};
  attempt.connection=remote;$('companySelect').value=remote.companies[0].id;
  failure='loginRefreshFailed';
  const refreshed=await refreshRemote();
  if(!current()||remote!==attempt.connection)return;
  if(!refreshed){disconnect(false);return;}
  storageSet('sessionStorage',SESSION,JSON.stringify(remote));
  pendingLogin=null;resetLoginNotice();$('apiLoginPassword').value='';$('apiLoginDialog').close();toast(tr('loginConnected'));
 }catch{
  // Transport and server exceptions can contain arbitrary text. Never present
  // that text as a sign-in error or copy credentials into status.
  if(current()&&attempt.connection&&remote===attempt.connection)disconnect(false);
 }finally{
  if(pendingLogin===attempt){if(attempt.connection&&remote===attempt.connection)disconnect(false);else pendingLogin=null;}
  // A failed initial refresh can revoke its tentative connection. The exact
  // latest dialog attempt, not that connection, owns this final feedback.
  if(loginUiAttempt===attempt&&!loginAttemptModalCurrent(attempt)){resetLoginNotice();if(attempt.passwordInput)attempt.passwordInput.value='';}
  else showLoginNotice(attempt,failure);
 }
}
function disconnect(showNotice=true){pendingLogin=null;if(showNotice)resetLoginNotice();invalidateAdminScope();remoteRefreshSequence++;loadedRemoteCompanyId='';remote=null;storageRemove('sessionStorage',SESSION);state=loadLocal();$('apiConnect').textContent='Connect API';$('modeLabel').textContent=tr('localMode');$('modeLabel').classList.remove('connected');render();if(showNotice)toast('Returned to local demo mode');}
function setOptions(){const el=$('companySelect'),old=el.value,arr=remote?.companies||state.companies;el.innerHTML=arr.map(c=>'<option value="'+escape(c.id)+'">'+escape(c.name)+'</option>').join('');if(arr.some(c=>c.id===old))el.value=old;}
function card(c){
 const known=!remote||(stationObservationCurrent()&&c.id===selectedCompany());
 const station=known?observedStationRows().find(s=>(s.companyId||s.company_id)===c.id):null;
 const evidence=stationEvidence(station,known);
 return '<article class="company-card"><div class="company-mark '+(c.slug==='etl'?'blue':'')+'">'+escape(c.name.slice(0,1).toUpperCase())+'</div><div class="company-info"><strong>'+escape(c.name)+' Radio</strong><small>'+escape(known?(station?.slug||tr('stationMissing')):tr('stationObservationUnavailable'))+'</small></div><span class="status '+evidence.tone+'">'+escape(tr(evidence.key))+'</span></article>';
}
// This is current configuration/legacy mount evidence, never proof of audio
// playback. Imported local demo data cannot assert a live receiver state.
function stationEvidence(station,known){
 if(!known)return {key:'stationObservationUnavailable',tone:'warn'};
 if(!station)return {key:'stationMissing',tone:'bad'};
 if(station.is_active===false||(!remote&&station.active===false))return {key:'stationDisabledSetting',tone:'warn'};
 if(station.streamUrl||station.stream_url)return {key:'externalConfigured',tone:'warn'};
 if(!remote)return {key:'stationDemoUnchecked',tone:'warn'};
 return station.is_live===true?{key:'mountReported',tone:'good'}:{key:'mountUnknown',tone:'warn'};
}
function renderOverview(){
 const stationKnown=!remote||stationObservationCurrent();const c=state.companies.length,s=stationKnown?observedStationRows().length:'—',t=state.tracks.filter(x=>!x.archived&&(!remote||(Object.hasOwn(x,'company_id')&&x.company_id===selectedCompany()&&(!Object.hasOwn(x,'companyId')||x.companyId===selectedCompany())))).length,p=state.items.filter(i=>i.status==='pending').length,companyPending=state.items.filter(i=>(i.companyId||i.company_id)===selectedCompany()&&i.status==='pending').length;
 $('statCompanies').textContent=c;$('statStations').textContent=s;$('statTracks').textContent=t;$('statPending').textContent=p;
 $('overviewCompanies').innerHTML=state.companies.map(card).join('')||'<div class="empty">No companies</div>';
 const st=observedStationRows().filter(x=>(x.companyId||x.company_id)===selectedCompany()),tracks=state.tracks.filter(x=>remote?Object.hasOwn(x,'company_id')&&x.company_id===selectedCompany()&&(!Object.hasOwn(x,'companyId')||x.companyId===selectedCompany()):(x.companyId||x.company_id)===selectedCompany()),station=st[0],streamLabel=tr(stationEvidence(station,stationKnown).key);
 const health=healthObservation&&remoteScopeCurrent(healthObservation.ticket)?healthObservation.result:null,apiStatus=remote?(health?.ok===true?tr('apiObserved'):health?.ok===false?tr('unavailable'):tr('healthUnknown')):tr('connectApi'),streamingStatus=remote?(health?.streaming_ready===true?tr('httpObserved'):health?.streaming_ready===false?tr('unavailable'):tr('healthUnknown')):tr('connectApi'),workers=health?.workers||{};
 const workerStatus=name=>{if(!remote)return tr('connectApi');const status=workers[name]?.status;return status==='healthy'?tr('heartbeatObserved'):status==='stale'?tr('workerStale'):status==='missing'?tr('workerMissing'):tr('healthUnknown');};
 $('readinessList').innerHTML=[[tr('companyStationLabel'),!stationKnown?tr('stationObservationUnavailable'):st.length?tr('stationConfigured'):tr('stationMissing')],[tr('publicStreamLabel'),streamLabel],[tr('publicPlayback'),tr('playbackUnchecked')],[tr('apiDatabase'),apiStatus],[tr('streamingEngine'),streamingStatus],[tr('collectorWorker'),workerStatus('collector')],[tr('broadcasterWorker'),workerStatus('broadcaster')],[tr(remote?'trackServerRightsCount':'trackDemoRightsCount'),tracks.filter(eligible).length+' / '+tracks.length],['Pending information',companyPending+' awaiting review']].map(([a,b])=>'<div class="activity"><span class="activity-icon">◉</span><div><strong>'+escape(a)+'</strong><small>'+escape(b)+'</small></div></div>').join('');
}
function renderCompanies(){$('companyList').innerHTML=state.companies.map(card).join('')||'<div class="empty">No companies yet.</div>';}
function renderStations(){
 if(remote&&!stationObservationCurrent()){$('stationRows').innerHTML='<tr><td colspan="6">'+escape(tr('stationObservationUnavailable'))+'</td></tr>';return;}
 const rows=observedStationRows().filter(s=>(s.companyId||s.company_id)===selectedCompany());
 const disabled=remote&&!['editor','company_admin','platform_admin'].includes(currentRole())?' disabled':'';
 $('stationRows').innerHTML=rows.map(s=>{
  const external=s.streamUrl||s.stream_url||'',evidence=stationEvidence(s,true),label=tr(evidence.key),tone=evidence.tone;
  return '<tr data-station-id="'+escape(s.id)+'"><td><strong>'+escape(s.name)+'</strong><br><small>'+escape(s.slug)+'</small></td><td>'+escape(companyName(s.companyId||s.company_id))+'</td><td>'+escape(external||(remote?'/stream/'+s.slug:tr('stationRouteMissing')))+'</td><td><span class="status '+tone+'">'+escape(label)+'</span></td><td><button class="mini-btn" data-action="edit-station" data-id="'+escape(s.id)+'"'+disabled+'>'+escape(tr('stationEditLabel'))+'</button> <button class="mini-btn" data-action="edit-stream" data-id="'+escape(s.id)+'"'+disabled+'>'+escape(tr('stationStreamLabel'))+'</button></td></tr>';
 }).join('')||'<tr><td colspan="6">'+escape(tr('stationMissing'))+'</td></tr>';
}
function trackInCompany(t,company,shared){
 return !!t&&(shared?Object.hasOwn(t,'company_id')&&t.company_id===company&&(!Object.hasOwn(t,'companyId')||t.companyId===company):(t.companyId||t.company_id)===company);
}
function trackCategory(t){const name=t.category||t.category_name;return typeof name==='string'&&name?name:null;}
function trackCategoryValue(name){return name===null?'unassigned':'category:'+JSON.stringify(name);}
let categoryFilterCompany=null,categoryFilterConnection=null;
function updateCategoryFilter(){
 const el=$('categoryFilter'),search=$('trackSearch'),company=selectedCompany(),connection=remote;
 const selected=categoryFilterCompany===company&&categoryFilterConnection===connection?el.value:'all';
 categoryFilterCompany=company;categoryFilterConnection=connection;
 const builtIn=['Road & Travel','Country','Pop','Rock','Jazz','Classical','Electronic','Relax'];
 const custom=[...new Set(state.tracks.filter(t=>trackInCompany(t,selectedCompany(),!!remote)).map(trackCategory).filter(name=>name!==null&&!builtIn.includes(name)))].sort((a,b)=>a.localeCompare(b));
 const categories=[...builtIn,...custom],values=['all','unassigned',...categories.map(trackCategoryValue)];
 el.innerHTML='<option value="all">'+escape(tr('trackAllCategories'))+'</option><option value="unassigned">'+escape(tr('trackNoCategory'))+'</option><optgroup label="'+escape(tr('trackNamedCategories'))+'">'+categories.map(name=>'<option value="'+escape(trackCategoryValue(name))+'">'+escape(name)+'</option>').join('')+'</optgroup>';
 el.value=values.includes(selected)?selected:'all';
 el.setAttribute('aria-label',tr('trackCategoryFilter'));
 search.setAttribute('aria-label',tr('trackSearchLabel'));search.placeholder=tr('trackSearchPlaceholder');
}
function renderTracks(){updateCategoryFilter();const q=$('trackSearch').value.toLowerCase(),cat=$('categoryFilter').value;const rows=state.tracks.filter(t=>trackInCompany(t,selectedCompany(),!!remote)&&(!q||[t.title,t.artist,t.composer].join(' ').toLowerCase().includes(q))&&(cat==='all'||trackCategoryValue(trackCategory(t))===cat));$('trackRows').innerHTML=rows.map(t=>'<tr data-track-id="'+escape(t.id)+'"><td><strong>'+escape(t.title)+'</strong><br><small>'+escape(t.composer||'')+'</small></td><td>'+escape(t.artist)+'</td><td>'+escape(trackCategory(t)??tr('trackNoCategory'))+'</td><td>'+escape(t.licenseType||t.license_type||'—')+'</td><td><span class="status '+(eligible(t)?'good':'warn')+'">'+escape(tr(eligible(t)?remote?'trackServerEligible':'trackEligible':'trackBlocked'))+'</span><br><small>'+escape(tr((t.audioFilePath||t.audio_file_path)?'trackAudioUploaded':'trackNoAudio'))+'</small></td><td><button class="mini-btn" data-action="upload-track-audio" data-id="'+escape(t.id)+'">'+tr('uploadAudio')+'</button> <button class="mini-btn" data-action="edit-track" data-id="'+escape(t.id)+'">'+escape(tr('trackEdit'))+'</button> <button class="mini-btn danger" data-action="delete-track" data-id="'+escape(t.id)+'">'+escape(tr('trackArchive'))+'</button></td></tr>').join('')||'<tr><td colspan="6">'+escape(tr('trackNoMatches'))+'</td></tr>';$('blockedRows').innerHTML=rows.filter(t=>!eligible(t)).map(t=>'<tr><td>'+escape(t.title)+'</td><td>'+escape(t.artist)+'</td><td>'+escape(tr(rights(t)))+'</td></tr>').join('')||'<tr><td colspan="3">'+escape(tr('trackNoBlocked'))+'</td></tr>';}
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
 if(remote&&!informationSnapshotCurrent()){$('informationList').innerHTML='<div class="empty">'+escape(tr('infoReviewUnavailable'))+'</div>';return;}
 const items=state.items.filter(i=>i.companyId===selectedCompany());
 $('informationList').innerHTML=items.map(i=>{
  const files=i.audio_files&&typeof i.audio_files==='object'?i.audio_files:{};
  const languages=['tg','ru','en'].filter(language=>Boolean(files[language]));
  const attempts=Number(i.tts_attempts||0);
  const ttsStatus=languages.length===3?tr('ttsAudioReady'):i.tts_last_error?tr('ttsAudioError'):i.tts_retry_at?tr('ttsAudioRetry')+' '+new Date(i.tts_retry_at).toLocaleString():['approved','queued'].includes(i.status)?tr('ttsAudioPending'):tr('ttsAudioMissing');
  const ttsTone=languages.length===3?'good':i.tts_last_error?'bad':'warn';
  const ttsLine='<p class="status '+ttsTone+'">'+escape(ttsStatus)+(languages.length?' · '+escape(tr('ttsLanguages'))+': '+escape(languages.map(language=>language.toUpperCase()).join(', ')):'')+(attempts?' · '+escape(tr('ttsAttempts'))+': '+attempts:'')+'</p>';const retry=canEdit()&&i.status==='approved'&&(i.tts_last_error||i.tts_retry_at)?'<button class="mini-btn" data-action="retry-info-tts" data-id="'+escape(i.id)+'">'+escape(tr('retryTts'))+'</button>':'';
  const publishedAt=i.published_at&&Number.isFinite(new Date(i.published_at).getTime())?new Date(i.published_at).toLocaleString():''; 
  return '<div class="list-row"><div class="list-main"><strong>'+escape(i.title)+' <span class="status '+(i.status==='approved'?'good':i.status==='rejected'?'bad':'warn')+'">'+escape(i.status)+'</span></strong><p>'+escape(i.body)+'</p><p>'+escape(i.sourceName||'Manual source')+' · '+escape(i.url||'')+(publishedAt?' · '+escape(tr('published'))+': '+escape(publishedAt):'')+'</p>'+ttsLine+'</div><div class="list-actions">'+(i.status==='pending'?'<button class="mini-btn approve" data-action="approve-info" data-id="'+escape(i.id)+'" data-information-version="'+escape(i.row_version??'')+'">'+escape(tr('infoReviewApprove'))+'</button><button class="mini-btn danger" data-action="reject-info" data-id="'+escape(i.id)+'" data-information-version="'+escape(i.row_version??'')+'">'+escape(tr('infoReviewReject'))+'</button>':'')+'</div></div>';
 }).join('')||'<div class="empty">No collected information yet. Configure an HTTPS RSS/Atom source.</div>';
}
Object.assign(dict.en,{"announcementReviewApprove":"Approve announcement","announcementReviewAll":"Review all three language versions","announcementReviewConfirm":"Approve these exact three language versions? Approval permits listener publication and may queue audio generation. It does not confirm delivery.","announcementReviewStale":"This draft changed. Review the current version before approving.","announcementReviewIncomplete":"Complete all three language versions before approval.","announcementReviewSaved":"Announcement approval saved. This does not confirm audio generation or broadcast.","announcementReviewRefreshFailed":"Announcement approval saved, but the list could not be refreshed. No audio generation or broadcast is confirmed.","announcementReviewUnknown":"Could not confirm announcement approval. Refresh the current list before deciding whether to try again.","announcementReviewDemo":"Approval saved in this browser demo only. No broadcast or audio generation.","announcementReviewSession":"Approval is in this tab only. Browser storage is unavailable; no broadcast or audio generation."});
Object.assign(dict.ru,{"announcementReviewApprove":"Одобрить объявление","announcementReviewAll":"Проверить все три языковые версии","announcementReviewConfirm":"Одобрить эти три языковые версии? Одобрение разрешает публикацию для слушателей и может поставить озвучивание в очередь. Доставка не подтверждается.","announcementReviewStale":"Черновик изменился. Проверьте текущую версию перед одобрением.","announcementReviewIncomplete":"Заполните все три языковые версии перед одобрением.","announcementReviewSaved":"Одобрение объявления сохранено. Озвучивание или трансляция не подтверждены.","announcementReviewRefreshFailed":"Одобрение сохранено, но список не обновился. Озвучивание или трансляция не подтверждены.","announcementReviewUnknown":"Не удалось подтвердить одобрение. Обновите список, прежде чем решать, повторять ли попытку.","announcementReviewDemo":"Одобрение сохранено только в демоверсии браузера. Озвучивания и трансляции нет.","announcementReviewSession":"Одобрение только в этой вкладке. Хранилище недоступно; озвучивания и трансляции нет."});
Object.assign(dict.tg,{"announcementReviewApprove":"Тасдиқи эълон","announcementReviewAll":"Баррасии ҳар се нусхаи забонӣ","announcementReviewConfirm":"Ҳамин се нусхаи забониро тасдиқ мекунед? Тасдиқ нашрро барои шунавандагон иҷозат медиҳад ва метавонад овозсозиро ба навбат гузорад. Расидани эълон тасдиқ намешавад.","announcementReviewStale":"Пешнавис тағйир ёфт. Пеш аз тасдиқ нусхаи ҷориро баррасӣ кунед.","announcementReviewIncomplete":"Пеш аз тасдиқ ҳар се нусхаи забониро пур кунед.","announcementReviewSaved":"Тасдиқи эълон сабт шуд. Овозсозӣ ё пахш тасдиқ нашудааст.","announcementReviewRefreshFailed":"Тасдиқ сабт шуд, аммо рӯйхат нав нашуд. Овозсозӣ ё пахш тасдиқ нашудааст.","announcementReviewUnknown":"Тасдиқи эълонро санҷида натавонистем. Пеш аз такрор рӯйхатро нав кунед.","announcementReviewDemo":"Тасдиқ танҳо дар намоиши ин браузер сабт шуд. Овозсозӣ ё пахш нест.","announcementReviewSession":"Тасдиқ танҳо дар ҳамин ҷадвал аст. Захираи браузер дастнорас аст; овозсозӣ ё пахш нест."});
Object.assign(dict.en,{announcementReviewDemoConfirm:'Approve these three versions in this browser demo only? No real audio or broadcast.'});
Object.assign(dict.ru,{announcementReviewDemoConfirm:'Одобрить эти три версии только в демоверсии браузера? Реального озвучивания и трансляции нет.'});
Object.assign(dict.tg,{announcementReviewDemoConfirm:'Ин се нусхаро танҳо дар намоиши браузер тасдиқ мекунед? Овозсозӣ ё пахши воқеӣ нест.'});
Object.assign(dict.en,{announcementReviewOpen:'Open and review all three language versions, then choose Approve again.'});
Object.assign(dict.ru,{announcementReviewOpen:'Откройте и проверьте все три языковые версии, затем снова выберите «Одобрить».'});
Object.assign(dict.tg,{announcementReviewOpen:'Ҳар се нусхаи забониро кушода баррасӣ кунед, баъд дубора тасдиқро интихоб кунед.'});
Object.assign(dict.en,{announcementReviewSchedule:'Scheduled time',announcementReviewTitle:'Title',announcementReviewBody:'Message',announcementReviewRefresh:'Refresh the current list before reviewing again.'});
Object.assign(dict.ru,{announcementReviewSchedule:'Время по расписанию',announcementReviewTitle:'Заголовок',announcementReviewBody:'Текст',announcementReviewRefresh:'Обновите текущий список перед повторной проверкой.'});
Object.assign(dict.tg,{announcementReviewSchedule:'Вақти нақшавӣ',announcementReviewTitle:'Сарлавҳа',announcementReviewBody:'Матн',announcementReviewRefresh:'Пеш аз баррасии дубора рӯйхати ҷориро нав кунед.'});
const announcementReviewTextKeys=['tg','ru','en'].flatMap(language=>['title_'+language,'body_'+language]);
const announcementReviewMetadataKeys=['priority','scheduled_at','expires_at'];
const announcementReviewKeys=[...announcementReviewTextKeys,...announcementReviewMetadataKeys];
function announcementReviewDisplay(row,key){
 const value=row[key];
 if(value==null||value==='')return '—';
 return String(value).replace(/\r\n?/g,'\n');
}
function announcementReviewMarkup(row){
 const field=key=>'<div data-announcement-field="'+key+'"'+(key.endsWith('_tg')?' lang="tg"':key.endsWith('_ru')?' lang="ru"':key.endsWith('_en')?' lang="en"':'')+' class="announcement-review-value">'+escape(announcementReviewDisplay(row,key))+'</div>';
 return '<details data-announcement-review><summary>'+escape(tr('announcementReviewAll'))+'</summary>'+
  ['tg','ru','en'].map(l=>'<div><strong>'+l.toUpperCase()+'</strong><div>'+escape(tr('announcementReviewTitle'))+'</div>'+field('title_'+l)+'<div>'+escape(tr('announcementReviewBody'))+'</div>'+field('body_'+l)+'</div>').join('')+
  ['priority','scheduled_at','expires_at'].map((key,i)=>'<div><strong>'+escape(tr(['priority','announcementReviewSchedule','expiry'][i]))+'</strong>'+field(key)+'</div>').join('')+'</details>';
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
  const approve=a.status==='draft'?'<button class="mini-btn approve" data-action="approve-announcement" data-id="'+escape(a.id)+'" data-announcement-version="'+escape(a.row_version??'')+'">'+escape(tr('announcementReviewApprove'))+'</button>':'';
  const schedule=['draft','approved','scheduled'].includes(a.status)?'<button class="mini-btn" data-action="schedule-announcement" data-id="'+escape(a.id)+'">'+(a.status==='scheduled'?'Reschedule':'Schedule')+'</button>':'';
  const cancel=['approved','scheduled'].includes(a.status)?'<button class="mini-btn danger" data-action="cancel-announcement" data-id="'+escape(a.id)+'">Cancel</button>':'';
  return '<div class="list-row"><div class="list-main"><strong>'+escape(a.title_en||a.title_ru||a.title_tg||'Untitled')+' <span class="status '+(a.status==='approved'?'good':'warn')+'">'+escape(a.status)+'</span></strong><p>TJ: '+escape(a.title_tg||'—')+' · RU: '+escape(a.title_ru||'—')+' · EN: '+escape(a.title_en||'—')+'</p><p>'+escape(a.body_en||a.body_ru||a.body_tg||'')+'</p>'+scheduled+priorityLine+expiryLine+ttsLine+announcementReviewMarkup(a)+'</div><div class="list-actions"><button class="mini-btn" data-action="set-announcement-priority" data-id="'+escape(a.id)+'">'+escape(tr('setPriority'))+'</button><button class="mini-btn" data-action="set-announcement-expiry" data-id="'+escape(a.id)+'">'+escape(tr('setExpiry'))+'</button>'+edit+approve+schedule+cancel+'</div></div>';
 }).join('')||'<div class="empty">No announcements created.</div>';
}
Object.assign(dict.en,{teamRefresh:'Refresh access lists',teamListUnavailable:'The current access lists could not be verified. Refresh before changing access.',teamListReceived:'Member and invitation lists were received separately. The server authorizes changes.',teamMutationUnknown:'Could not confirm the access change. Refresh the lists before deciding what to do.',teamMutationSaved:'The server acknowledged the access change.',teamMutationRefreshFailed:'The server acknowledged the access change, but the lists could not be verified.',teamMutationStale:'The access record is no longer current. Refresh the lists and review again.',teamMutationInvalidRole:'Choose a role that this administrator can assign.',teamMutationRoleConfirm:'Change this member to the selected role?',teamSelf:'You',teamExpires:'Expires'});
Object.assign(dict.ru,{teamRefresh:'Обновить списки доступа',teamListUnavailable:'Не удалось проверить текущие списки доступа. Обновите их перед изменением доступа.',teamListReceived:'Списки участников и приглашений получены отдельно. Изменения разрешает сервер.',teamMutationUnknown:'Не удалось подтвердить изменение доступа. Обновите списки перед дальнейшими действиями.',teamMutationSaved:'Сервер подтвердил изменение доступа.',teamMutationRefreshFailed:'Сервер подтвердил изменение доступа, но списки не удалось проверить.',teamMutationStale:'Запись доступа больше не актуальна. Обновите списки и проверьте снова.',teamMutationInvalidRole:'Выберите роль, которую этот администратор может назначить.',teamMutationRoleConfirm:'Назначить этому участнику выбранную роль?',teamSelf:'Вы',teamExpires:'Истекает'});
Object.assign(dict.tg,{teamRefresh:'Навсозии рӯйхатҳои дастрасӣ',teamListUnavailable:'Рӯйхатҳои ҷории дастрасӣ санҷида нашуданд. Пеш аз тағйир онҳоро нав кунед.',teamListReceived:'Рӯйхатҳои аъзо ва даъватҳо ҷудогона гирифта шуданд. Тағйиротро сервер иҷозат медиҳад.',teamMutationUnknown:'Тағйири дастрасӣ тасдиқ нашуд. Пеш аз амал рӯйхатҳоро нав кунед.',teamMutationSaved:'Сервер тағйири дастрасиро тасдиқ кард.',teamMutationRefreshFailed:'Сервер тағйири дастрасиро тасдиқ кард, аммо рӯйхатҳо санҷида нашуданд.',teamMutationStale:'Сабти дастрасӣ дигар ҷорӣ нест. Рӯйхатҳоро нав карда аз нав санҷед.',teamMutationInvalidRole:'Нақшеро интихоб кунед, ки ин мудир метавонад таъин кунад.',teamMutationRoleConfirm:'Ба ин аъзо нақши интихобшударо таъин мекунед?',teamSelf:'Шумо',teamExpires:'Муҳлат'});
function renderTeam(){
 const allowed=canManageMembers(),current=teamSnapshotCurrent(),status=$('teamListStatus');
 $('teamNav').hidden=!allowed;$('inviteMemberButton').hidden=!allowed;$('refreshTeam').hidden=!allowed;status.hidden=!allowed;
 if(!allowed){status.textContent='';$('teamMembers').innerHTML='';$('invitationList').innerHTML='';return;}
 status.textContent=tr(current?'teamListReceived':'teamListUnavailable');
 if(!current){$('teamMembers').innerHTML='';$('invitationList').innerHTML='';return;}
 const selfId=teamObservation.actor,canAct=validTeamUuid(selfId)&&!activeTeamMutation;
 $('teamMembers').innerHTML=state.members.map(member=>{
  const self=member.id===selfId;
  const actions=self||!canAct?'':'<button class="mini-btn" data-action="change-member-role" data-id="'+escape(member.id)+'" aria-label="'+escape(tr('changeMemberRole')+(member.email?': '+member.email:''))+'">'+escape(tr('changeMemberRole'))+'</button> <button class="mini-btn danger" data-action="remove-member" data-id="'+escape(member.id)+'" aria-label="'+escape(tr('removeMember')+(member.email?': '+member.email:''))+'">'+escape(tr('removeMember'))+'</button>';
  return '<div class="list-row"><div class="list-main"><strong>'+escape(member.email)+'</strong><p>'+escape(tr('memberRole'))+': '+escape(member.role)+(self?' · '+escape(tr('teamSelf')):'')+'</p></div><div class="list-actions">'+actions+'</div></div>';
 }).join('')||'<div class="empty">'+escape(tr('noMembers'))+'</div>';
 $('invitationList').innerHTML=state.invitations.map(invite=>'<div class="list-row"><div class="list-main"><strong>'+escape(invite.email)+'</strong><p>'+escape(tr('memberRole'))+': '+escape(invite.role)+' · '+escape(tr('teamExpires'))+' '+escape(new Date(invite.expires_at).toLocaleString())+'</p></div><div class="list-actions">'+(canAct?'<button class="mini-btn danger" data-action="revoke-invitation" data-id="'+escape(invite.id)+'" aria-label="'+escape(tr('revokeInvitation')+(invite.email?': '+invite.email:''))+'">'+escape(tr('revokeInvitation'))+'</button>':'')+'</div></div>').join('')||'<div class="empty">'+escape(tr('noInvitations'))+'</div>';
}
Object.assign(dict.en,{auditRefresh:'Refresh recent activity',auditPageEmpty:'No activity was returned for this company in this read.',auditPageUnavailable:'No verified activity page is available. Refresh to check the current company.',auditPagePrevious:'Previously received activity is shown. Refresh before loading additional pages.',auditPageChanged:'The next page overlaps earlier activity or is empty after a page reported more. Refresh to restart from the latest records.',auditPageInvalid:'The next page could not be verified. Earlier received activity is retained; refresh before loading more.',auditPageCap:'The API offset limit has been reached. Refresh recent activity; older records may exist.',auditPageObserved:'Activity pages are separate reads, not a fixed snapshot. Records may shift as new activity arrives.',auditPageEnd:'No additional page was reported by this read. Activity can change; this is not proof of complete history.',auditActorUnavailable:'Actor unavailable'});
Object.assign(dict.ru,{auditRefresh:'Обновить недавние действия',auditPageEmpty:'В этом запросе не получено действий компании.',auditPageUnavailable:'Нет проверенной страницы действий. Обновите список текущей компании.',auditPagePrevious:'Показаны ранее полученные действия. Обновите список перед загрузкой следующих страниц.',auditPageChanged:'Следующая страница пересекается с предыдущими или пуста после указания дополнительных записей. Обновите список с последних записей.',auditPageInvalid:'Не удалось проверить следующую страницу. Ранее полученные действия сохранены; обновите список перед продолжением.',auditPageCap:'Достигнут предел смещения API. Обновите недавние действия; более старые записи могут существовать.',auditPageObserved:'Страницы действий получены отдельными запросами, а не единым снимком. Записи могут смещаться при новых событиях.',auditPageEnd:'Этот запрос не сообщил о дополнительной странице. Действия могут меняться; полнота истории не подтверждена.',auditActorUnavailable:'Исполнитель неизвестен'});
Object.assign(dict.tg,{auditRefresh:'Навсозии амалҳои охирин',auditPageEmpty:'Дар ин дархост амале барои ширкат гирифта нашуд.',auditPageUnavailable:'Саҳифаи санҷидашудаи амалҳо дастрас нест. Рӯйхати ширкати ҷориро нав кунед.',auditPagePrevious:'Амалҳои қаблан гирифташуда нишон дода мешаванд. Пеш аз гирифтани саҳифаҳои дигар рӯйхатро нав кунед.',auditPageChanged:'Саҳифаи нав бо амалҳои пешина такрор мешавад ё пас аз хабар дар бораи сабтҳои дигар холӣ аст. Аз сабтҳои охирин навсозӣ кунед.',auditPageInvalid:'Саҳифаи нав санҷида нашуд. Амалҳои қаблан гирифташуда нигоҳ дошта шуданд; пеш аз идома навсозӣ кунед.',auditPageCap:'Ҳадди ҷойивазкунии API расид. Амалҳои охиринро нав кунед; сабтҳои қадимтар метавонанд мавҷуд бошанд.',auditPageObserved:'Саҳифаҳои амалҳо бо дархостҳои ҷудогона гирифта мешаванд, на ҳамчун тасвири ягона. Бо амалҳои нав сабтҳо метавонанд ҷой иваз кунанд.',auditPageEnd:'Ин дархост саҳифаи дигарро хабар надод. Амалҳо метавонанд тағйир ёбанд; пуррагии таърих тасдиқ нашудааст.',auditActorUnavailable:'Иҷрокунанда маълум нест'});
function renderActivity(){
 const allowed=canManageMembers(),display=auditObservationDisplay(),current=auditObservationCurrent(),o=display?auditObservation:null;
 $('activityNav').hidden=!allowed;$('refreshActivity').hidden=!allowed;
 $('loadMoreActivity').hidden=!allowed||!current||!o.hasMore||!!o.blocked||o.offset>5000;
 $('loadMoreActivity').disabled=!auditCanLoad();
 const status=$('auditPageStatus');status.hidden=!allowed;
 if(!allowed){status.textContent='';$('activityList').innerHTML='';return;}
 status.textContent=tr(!display?'auditPageUnavailable':!current?'auditPagePrevious':o.blocked|| (o.hasMore&&o.offset>5000?'auditPageCap':o.hasMore?'auditPageObserved':'auditPageEnd'));
 if(!display){$('activityList').innerHTML='';return;}
 $('activityList').innerHTML=o.rows.map(event=>{
  const details=event.details&&typeof event.details==='object'&&Object.keys(event.details).length?JSON.stringify(event.details):'';
  const when=event.created_at?new Date(event.created_at).toLocaleString():'';
  return '<article class="activity-row"><div class="activity-main"><strong>'+escape(event.action||'Activity')+'</strong><p>'+escape(typeof event.email==='string'&&event.email.trim()?event.email:tr('auditActorUnavailable'))+' · '+escape(event.entity_type||'')+' · '+escape(when)+'</p>'+(details?'<code>'+escape(details.slice(0,320))+'</code>':'')+'</div></article>';
 }).join('')||'<div class="empty">'+escape(tr('auditPageEmpty'))+'</div>';
}
async function loadMoreActivity(){
 const ticket=captureAdminScope();
 if(!ticket||!auditCanLoad())return;
 const observation=auditObservation,operation={ticket,offset:observation.offset,refresh:remoteRefreshSequence,observation};activeAudit=operation;renderActivity();
 const current=()=>activeAudit===operation&&auditObservation===observation&&auditObservationCurrent()&&adminScopeCurrent(ticket)&&operation.refresh===remoteRefreshSequence;
 try{
  const result=await readAuditPage(ticket,operation.refresh,operation.offset);
  if(!current())return;
  const known=new Set(observation.rows.map(e=>e.id));
  if(!result.events.length||result.events.some(e=>known.has(e.id))){
   observation.blocked='auditPageChanged';return;
  }
  state.auditLogs=observation.rows.concat(result.events);state.auditOffset=operation.offset+result.events.length;state.auditHasMore=result.has_more;
  auditObservation={ticket,sequence:operation.refresh,rows:state.auditLogs,offset:state.auditOffset,hasMore:state.auditHasMore,blocked:null};
 }catch(error){
  if(!current())return;
  if(error.status===401||error.status===403){accessDenied();return;}
  observation.blocked='auditPageInvalid';
 }finally{if(activeAudit===operation){activeAudit=null;if(adminScopeCurrent(ticket)&&operation.refresh===remoteRefreshSequence)renderActivity();}}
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
let stationStatusRequestInFlight=null;
async function refreshStations(){
 const scope=captureRemoteScope();
 if(!scope||loadedRemoteCompanyId!==scope.company||
  (stationStatusRequestInFlight&&stationReadCurrent(stationStatusRequestInFlight)))return;
 const ticket=beginStationRead(scope);stationStatusRequestInFlight=ticket;
 renderStations();renderOverview();renderCompanies();
 try{
  const result=await readStationSnapshot(ticket);
  if(!stationReadCurrent(ticket)||loadedRemoteCompanyId!==scope.company)return;
  acceptStationRead(ticket,result);renderStations();renderOverview();renderCompanies();
 }finally{if(stationStatusRequestInFlight===ticket)stationStatusRequestInFlight=null;}
}
let analyticsRequestInFlight=false,analyticsRequestKey=null,analyticsRefreshPending=false;
async function refreshAnalytics(){
 if(!remote)return;
 const scope=captureRemoteScope(),days=analyticsDays,rangeEpoch=analyticsRangeEpoch;
 if(analyticsRequestInFlight){
  if(!sameAdminScope(analyticsRequestKey.scope,scope)||analyticsRequestKey.days!==days||analyticsRequestKey.rangeEpoch!==rangeEpoch)
   analyticsRefreshPending=true;
  return;
 }
 const ticket=beginAnalyticsRead(scope);
 analyticsRequestInFlight=true;analyticsRequestKey=ticket;
 try{
  const result=await readAnalyticsSnapshot(ticket);
  if(!analyticsReadCurrent(ticket))return;
  acceptAnalytics(ticket,result);
  renderAnalytics();
 }catch{if(analyticsReadCurrent(ticket)){failAnalytics(ticket);renderAnalytics();}}
 finally{
  analyticsRequestInFlight=false;analyticsRequestKey=null;
  if(analyticsRefreshPending){
   analyticsRefreshPending=false;
   if(remote&&activePage==='analytics'&&!document.hidden)void refreshAnalytics();
  }
 }
}
function changeAnalyticsRange(value){
 const next=[7,14,30].includes(value)?value:7;
 if(next!==analyticsDays){
  analyticsDays=next;analyticsRangeEpoch++;analyticsObservation=null;state.analytics=null;
  renderAnalytics();
 }
 if(remote)refreshAnalytics();
}
function exportAnalyticsCsv(){
 const data=currentAnalytics(),stations=filteredAnalyticsStations();
 if(!data||!stations.length){toast(tr(data?'noAnalytics':remote?'analyticsUnavailable':'analyticsConnect'));return;}
 const cell=value=>{
  const raw=String(value??'');
  const safe=/^\s*[=+\-@]/.test(raw)?"'"+raw:raw;
  return '"'+safe.replace(/"/g,'""')+'"';
 };
 const selectedStation=$('analyticsStationFilter').value,daily=(Array.isArray(data?.daily)?data.daily:[]).filter(item=>selectedStation==='all'||item.station_id===selectedStation);
 const rows=[['Station','Sessions','Active listeners','Listening seconds','Average session seconds','Sessions in last 24 hours'],...stations.map(s=>[s.name||s.slug,s.sessions,s.active_listeners,s.listening_seconds,s.average_session_seconds,s.sessions_24h]),[],['Daily trend'],['Day','Station','Sessions','Listening seconds'],...daily.map(item=>[item.day,item.station_name,item.sessions,item.listening_seconds]),[],['Interpretation'],['Summary','Completed sessions started in the selected rolling server period.'],['Daily trend','UTC calendar dates including the server’s current date; totals may differ.'],['Active listeners','Reported active sessions, not unique people.']];
 const csv='\uFEFF'+rows.map(row=>row.map(cell).join(',')).join('\r\n');
 const blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');
 link.href=url;link.download='wayline-audience-analytics-'+analyticsDays+'-days-'+new Date().toISOString().slice(0,10)+'.csv';
 document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function filteredAnalyticsStations(){
 const all=currentAnalytics()?.stations||[];
 const select=$('analyticsStationFilter'),selected=select.value;
 select.innerHTML='<option value="all">'+escape(tr('allStations'))+'</option>'+all.map(s=>'<option value="'+escape(s.id)+'">'+escape(s.name||s.slug)+'</option>').join('');
 select.value=all.some(s=>s.id===selected)?selected:'all';
 return select.value==='all'?all:all.filter(s=>s.id===select.value);
}
function renderAnalytics(){
 const data=currentAnalytics(),stations=filteredAnalyticsStations();
 const unavailable=remote?tr('analyticsUnavailable'):tr('analyticsConnect');
 const status=data?tr('analyticsReceived'):unavailable,notice=$('analyticsStatus');
 if(notice.textContent!==status)notice.textContent=status;
 $('analyticsExport').disabled=!analyticsExportReady();
 const total=stations.reduce((sum,s)=>sum+Number(s.sessions||0),0),active=stations.reduce((sum,s)=>sum+Number(s.active_listeners||0),0),seconds=stations.reduce((sum,s)=>sum+Number(s.listening_seconds||0),0),recent=stations.reduce((sum,s)=>sum+Number(s.sessions_24h||0),0);
 $('analyticsSessions').textContent=data?String(total):'—';
 $('analyticsActive').textContent=data?String(active):'—';
 $('analyticsDuration').textContent=data?Math.floor(seconds/3600)+'h '+Math.floor((seconds%3600)/60)+'m':'—';
 $('analyticsRecent').textContent=data?String(recent):'—';
 $('analyticsRows').innerHTML=stations.map(s=>'<tr><td>'+escape(s.name||s.slug)+'</td><td>'+Number(s.sessions||0)+'</td><td>'+Number(s.active_listeners||0)+'</td><td>'+Math.floor(Number(s.listening_seconds||0)/3600)+'h '+Math.floor((Number(s.listening_seconds||0)%3600)/60)+'m</td><td>'+Math.floor(Number(s.average_session_seconds||0)/60)+'m</td><td>'+Number(s.sessions_24h||0)+'</td></tr>').join('')||'<tr><td colspan="6" class="muted">'+escape(data?tr('noAnalytics'):unavailable)+'</td></tr>';
 const selectedStation=$('analyticsStationFilter').value,daily=Array.isArray(data?.daily)?data.daily.filter(item=>selectedStation==='all'||item.station_id===selectedStation):[];
 $('analyticsDailyRows').innerHTML=daily.map(item=>'<tr><td>'+escape(item.day)+'</td><td>'+escape(item.station_name)+'</td><td>'+Number(item.sessions||0)+'</td><td>'+Math.floor(Number(item.listening_seconds||0)/3600)+'h '+Math.floor((Number(item.listening_seconds||0)%3600)/60)+'m</td></tr>').join('')||'<tr><td colspan="4" class="muted">'+escape(data?tr('noAnalytics'):unavailable)+'</td></tr>';
}
function render(){setOptions();renderOverview();renderCompanies();renderStations();renderTracks();renderSources();renderAnnouncements();renderTeam();renderActivity();renderAnalytics();document.documentElement.lang=lang;document.querySelectorAll('[data-i18n]').forEach(el=>{const k=el.dataset.i18n;if(tr(k))el.textContent=tr(k);});document.querySelectorAll('[data-i18n-aria-label]').forEach(el=>{const label=tr(el.dataset.i18nAriaLabel);if(el.getAttribute('aria-label')!==label)el.setAttribute('aria-label',label);});renderLoginNotice();$('pageTitle').textContent=tr(activePage==='library'?'library':activePage);$('languageSelect').value=lang;document.querySelectorAll('[data-action]').forEach(button=>{const action=button.dataset.action,teamAction=['add-invitation','revoke-invitation','remove-member','change-member-role','load-more-activity','refresh-activity','refresh-team'].includes(action),allowed=teamAction?canManageMembers():action==='add-company'?canCreateCompany():action==='export-analytics'?analyticsExportReady():['edit-station','edit-stream'].includes(action)?(!remote||(['editor','company_admin','platform_admin'].includes(currentRole())&&stationObservationCurrent())):canEdit();button.disabled=!allowed||(action==='load-more-activity'&&!auditCanLoad())||(['revoke-invitation','remove-member','change-member-role'].includes(action)&&(!teamSnapshotCurrent()||!!activeTeamMutation));if(action==='add-company')button.hidden=!canCreateCompany();if(!allowed)button.title=action==='add-company'?'Platform administrator role required.':action==='export-analytics'?tr('analyticsUnavailable'):'This account has read-only access.';else button.removeAttribute('title');});if(!remote){$('apiConnect').textContent='Connect API';$('modeLabel').textContent=tr('localMode');$('modeLabel').classList.remove('connected');}updateModeLabels();}
function navigate(page){if((page==='team'||page==='activity')&&!canManageMembers()){toast('Company administrator role required.');return;}if(activePage!==page)stationViewEpoch={};activePage=page;if(page==='analytics'&&remote)refreshAnalytics();if((page==='overview'||page==='stations')&&remote)refreshStations();if(page==='overview'&&remote)refreshHealth();document.querySelectorAll('.page').forEach(p=>p.classList.toggle('hidden',p.id!==page));document.querySelectorAll('.nav-item').forEach(b=>{const active=b.dataset.page===page;b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});$('pageTitle').textContent=tr(page==='library'?'library':page);adminDrawer.close();}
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
let activeTrackCreate=null;
async function addTrack(button){
 const ticket={connection:remote,company:selectedCompany(),epoch:adminScopeEpoch,role:currentRole()},view=stationViewEpoch,section=$('library'),localState=state;
 const scopeCurrent=()=>remote===ticket.connection&&selectedCompany()===ticket.company&&adminScopeEpoch===ticket.epoch&&currentRole()===ticket.role&&canEdit()&&
   (ticket.connection?['editor','company_admin','platform_admin'].includes(ticket.role)&&loadedRemoteCompanyId===ticket.company:ticket.role==='local_admin'&&state===localState);
 const controlCurrent=()=>activePage==='library'&&stationViewEpoch===view&&section===$('library')&&section?.contains(button)&&currentDashboardButton(button)&&button.dataset.action==='add-track';
 if(!ticket.company||!scopeCurrent()||!controlCurrent())return;
 if(activeTrackCreate){toast(tr('trackCreateBusy'));return;}
 activeTrackCreate=ticket;
 const current=()=>activeTrackCreate===ticket&&scopeCurrent()&&controlCurrent();
 try{
  const answers=[];
  for(const key of ['Title','Artist','Composer','Album','Category','License','Source','Proof','Holder','Reference','Commercial','Streaming','Verified','Expiry']){
   if(!current())return;
   const raw=prompt(tr('trackCreate'+key));if(raw===null||typeof raw!=='string'||!current())return;
   if((key==='Title'||key==='Artist')&&!raw.trim())return;
   answers.push(raw);
  }
  const [title,artist,composer,album,categoryRaw,licenseType,licenseSource,licenseProof,rightsHolder,audioUrl,commercialText,streamingText,verification,expires]=answers;
  const categoryInput=categoryRaw.trim(),category=categoryInput.toLowerCase()==='uncategorized'?'':categoryInput,commercialAllowed=commercialText==='YES',streamingAllowed=streamingText==='YES',licenseVerified=verification==='VERIFY';
  const track={title,artist,composer,album,category:category||null,licenseType,licenseSource,licenseProof,rightsHolder,audioUrl,commercialAllowed,streamingAllowed,licenseVerified,expires};
  if(!current())return;
  if(!ticket.connection){
   let id='t-'+Date.now();while(state.tracks.some(t=>t.id===id))id+='-1';
   state.tracks.unshift({id,companyId:ticket.company,...track});
   const persisted=storageSet('localStorage',KEY,JSON.stringify(state));render();
   toast(tr(persisted?'trackCreateDemo':'trackCreateSession'));return;
  }
  const payload={title:title.trim(),artist:artist.trim(),composer:composer.trim(),album:album.trim(),category,license_type:licenseType.trim(),license_source:licenseSource.trim(),license_proof_url:licenseProof.trim(),rights_holder:rightsHolder.trim(),audio_url:audioUrl.trim(),commercial_allowed:commercialAllowed,streaming_allowed:streamingAllowed,license_verified:licenseVerified,license_expires_at:expires.trim()||null};
  const limits={title:200,artist:200,composer:200,album:200,category:80,license_type:80,license_source:500,license_proof_url:1000,rights_holder:200,audio_url:1000};
  const http=value=>{try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)&&!!u.hostname&&!u.username&&!u.password;}catch{return false;}};
  if(!payload.title||!payload.artist||!payload.license_type||Object.entries(limits).some(([key,max])=>payload[key].length>max)||
   (payload.license_proof_url&&!isHttpsUrl(payload.license_proof_url))||(payload.audio_url&&!http(payload.audio_url))||
   (payload.license_expires_at!==null&&!validDateOnly(payload.license_expires_at))){toast(tr('trackCreateInvalid'));return;}
  if(!current())return;
  try{
   const response=await fetch(apiBase()+'/api/v1/admin/tracks',{method:'POST',cache:'no-store',redirect:'error',
    headers:{authorization:'Bearer '+ticket.connection.token,'x-company-id':ticket.company,'content-type':'application/json',accept:'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(35000)});
   const data=await response.json().catch(()=>null),row=data?.track;
   if(!scopeCurrent())return;
   if(response.redirected===false&&(response.status===401||response.status===403)){accessDenied();return;}
   const uuid=value=>typeof value==='string'&&value.length===36&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);
   const named=!!payload.category&&payload.category.toLowerCase()!=='uncategorized';
   const fields=['title','artist','composer','album','license_type','license_source','license_proof_url','rights_holder','commercial_allowed','streaming_allowed','license_verified'];
   const exact=response.status===201&&response.redirected===false&&data&&typeof data==='object'&&!Array.isArray(data)&&Object.hasOwn(data,'track')&&Object.hasOwn(data,'broadcast_eligible')&&data.broadcast_eligible===false&&
    row&&typeof row==='object'&&!Array.isArray(row)&&['id','company_id','category_id','row_version','audio_url','audio_file_path','is_active','license_expires_at',...fields].every(k=>Object.hasOwn(row,k))&&
    uuid(row.id)&&row.company_id===ticket.company&&(!Object.hasOwn(row,'companyId')||row.companyId===ticket.company)&&typeof row.row_version==='string'&&/^[1-9][0-9]{0,9}$/.test(row.row_version)&&Number(row.row_version)<=4294967295&&String(Number(row.row_version))===row.row_version&&
    (named?uuid(row.category_id):row.category_id===null)&&row.audio_url===(payload.audio_url||null)&&row.audio_file_path===null&&row.is_active===true&&
    (row.license_expires_at===null?payload.license_expires_at===null:typeof row.license_expires_at==='string'&&canonicalExpiry(row.license_expires_at)!==null&&canonicalExpiry(row.license_expires_at)===payload.license_expires_at)&&
    fields.every(key=>row[key]===payload[key]);
   if(!exact){toast(tr('trackCreateUnknown'));return;}
   let refreshed=false;try{refreshed=await refreshRemote();}catch{}
   if(scopeCurrent())toast(tr(refreshed?'trackCreateSaved':'trackCreateRefreshFailed'));
  }catch{if(scopeCurrent())toast(tr('trackCreateUnknown'));}
 }finally{if(activeTrackCreate===ticket)activeTrackCreate=null;}
}
Object.assign(dict.en,{sourceCreateName:'Source name:',sourceCreateUrl:'HTTPS RSS/Atom feed URL:',sourceCreateLanguage:'Original language: tg / ru / en',sourceCreateInvalidName:'Enter a source name of 1–120 characters.',sourceCreateInvalidUrl:'Enter an HTTPS feed URL without credentials or a local host.',sourceCreateInvalidLanguage:'Choose tg, ru or en.',sourceCreateConfirm:'Configure this feed for the selected company? The collector may fetch it later; nothing is published automatically.',sourceCreateDemoConfirm:'Save this source in the browser demo only? No collector will run.',sourceCreateBusy:'A source proposal is already being processed.',sourceCreateReview:'This feed was already submitted during this API connection. Refresh the list to check it; no second request was sent.',sourceCreateUnknown:'Could not confirm source creation. Check the configured sources. No automatic retry will be sent.',sourceCreateConflict:'This feed is already configured for the company. Check the source list.',sourceCreateSaved:'Source configuration saved. Collection and publication are not confirmed.',sourceCreateRefreshFailed:'Source configuration saved, but the list could not be refreshed. Collection and publication are not confirmed.',sourceCreateDemo:'Source saved in the browser demo only. No collector is running.',sourceCreateSession:'Source is in this tab only; browser storage is unavailable. No collector is running.'});
Object.assign(dict.ru,{sourceCreateName:'Название источника:',sourceCreateUrl:'HTTPS-адрес RSS/Atom-ленты:',sourceCreateLanguage:'Язык оригинала: tg / ru / en',sourceCreateInvalidName:'Введите название источника от 1 до 120 символов.',sourceCreateInvalidUrl:'Введите HTTPS-адрес ленты без учётных данных и локального хоста.',sourceCreateInvalidLanguage:'Выберите tg, ru или en.',sourceCreateConfirm:'Настроить эту ленту для выбранной компании? Сборщик может обратиться к ней позже; автоматической публикации нет.',sourceCreateDemoConfirm:'Сохранить источник только в демоверсии браузера? Сборщик не запустится.',sourceCreateBusy:'Другой источник уже обрабатывается.',sourceCreateReview:'Эта лента уже отправлялась в текущем подключении API. Обновите список для проверки; повторный запрос не отправлен.',sourceCreateUnknown:'Не удалось подтвердить создание источника. Проверьте настроенные источники. Автоматического повтора не будет.',sourceCreateConflict:'Эта лента уже настроена для компании. Проверьте список источников.',sourceCreateSaved:'Настройка источника сохранена. Сбор и публикация не подтверждены.',sourceCreateRefreshFailed:'Настройка сохранена, но список не обновился. Сбор и публикация не подтверждены.',sourceCreateDemo:'Источник сохранён только в демоверсии браузера. Сборщик не запущен.',sourceCreateSession:'Источник только в этой вкладке; хранилище недоступно. Сборщик не запущен.'});
Object.assign(dict.tg,{sourceCreateName:'Номи манбаъ:',sourceCreateUrl:'Нишонии HTTPS-и RSS/Atom:',sourceCreateLanguage:'Забони аслӣ: tg / ru / en',sourceCreateInvalidName:'Номи манбаъро аз 1 то 120 аломат ворид кунед.',sourceCreateInvalidUrl:'Нишонии HTTPS-и манбаъро бе маълумоти воридшавӣ ва бе мизбони маҳаллӣ ворид кунед.',sourceCreateInvalidLanguage:'tg, ru ё en-ро интихоб кунед.',sourceCreateConfirm:'Ин манбаъро барои ширкати интихобшуда танзим мекунед? Ҷамъовар метавонад дертар онро бихонад; нашри худкор нест.',sourceCreateDemoConfirm:'Манбаъ танҳо дар намоиши браузер сабт шавад? Ҷамъовар фаъол намешавад.',sourceCreateBusy:'Коркарди манбаи дигар идома дорад.',sourceCreateReview:'Ин манбаъ дар пайвасти ҷории API аллакай фиристода шудааст. Рӯйхатро барои санҷиш нав кунед; дархости дуюм фиристода нашуд.',sourceCreateUnknown:'Таъсиси манбаъ тасдиқ нашуд. Манбаъҳои танзимшударо санҷед. Такрори худкор нест.',sourceCreateConflict:'Ин манбаъ аллакай барои ширкат танзим шудааст. Рӯйхати манбаъҳоро санҷед.',sourceCreateSaved:'Танзими манбаъ сабт шуд. Ҷамъоварӣ ва нашр тасдиқ нашудаанд.',sourceCreateRefreshFailed:'Танзим сабт шуд, аммо рӯйхат нав нашуд. Ҷамъоварӣ ва нашр тасдиқ нашудаанд.',sourceCreateDemo:'Манбаъ танҳо дар намоиши браузер сабт шуд. Ҷамъовар фаъол нест.',sourceCreateSession:'Манбаъ танҳо дар ҳамин ҷадвал аст; захираи браузер дастнорас аст. Ҷамъовар фаъол нест.'});
const sourceCreateBarriers=new WeakMap();
let activeSourceCreate=null;
function canonicalSourceUrl(raw){
 try{const u=new URL(raw.trim()),host=u.hostname.toLowerCase().replace(/^\[|\]$/g,'');
  if(u.protocol!=='https:'||u.username||u.password||!host||host==='localhost'||host.endsWith('.localhost')||host.endsWith('.local')||host==='127.0.0.1'||host==='::1')return null;
  return u.toString();
 }catch{return null;}
}
async function addSource(button){
 const ticket={connection:remote,company:selectedCompany(),epoch:adminScopeEpoch,role:currentRole()},view=stationViewEpoch,section=$('information'),localState=state;
 const scopeCurrent=()=>remote===ticket.connection&&selectedCompany()===ticket.company&&adminScopeEpoch===ticket.epoch&&currentRole()===ticket.role&&canEdit()&&
  (ticket.connection?['editor','company_admin','platform_admin'].includes(ticket.role)&&loadedRemoteCompanyId===ticket.company:ticket.role==='local_admin'&&state===localState);
 const controlCurrent=()=>activePage==='information'&&stationViewEpoch===view&&section===$('information')&&section?.contains(button)&&currentDashboardButton(button)&&button.dataset.action==='add-source';
 if(!ticket.company||!scopeCurrent()||!controlCurrent())return;
 if(activeSourceCreate){toast(tr('sourceCreateBusy'));return;}
 activeSourceCreate=ticket;
 const current=()=>activeSourceCreate===ticket&&scopeCurrent()&&controlCurrent();
 try{
  const rawName=prompt(tr('sourceCreateName'));if(rawName===null||!current())return;
  const name=typeof rawName==='string'?rawName.trim():'';
  if(!name||name.length>120){toast(tr('sourceCreateInvalidName'));return;}
  const rawUrl=prompt(tr('sourceCreateUrl'));if(rawUrl===null||!current())return;
  const feed_url=typeof rawUrl==='string'?canonicalSourceUrl(rawUrl):null;
  if(!feed_url){toast(tr('sourceCreateInvalidUrl'));return;}
  const rawLanguage=prompt(tr('sourceCreateLanguage'),'en');if(rawLanguage===null||!current())return;
  const original_language=typeof rawLanguage==='string'?rawLanguage.trim().toLowerCase():'';
  if(!['tg','ru','en'].includes(original_language)){toast(tr('sourceCreateInvalidLanguage'));return;}
  const proposal={name,feed_url,original_language,source_type:'rss'};
  let barriers,key;
  if(ticket.connection){
   barriers=sourceCreateBarriers.get(ticket.connection);if(!barriers){barriers=new Set();sourceCreateBarriers.set(ticket.connection,barriers);}
   key=JSON.stringify([ticket.company,feed_url]);
   if(barriers.has(key)){toast(tr('sourceCreateReview'));try{await refreshRemote();}catch{}return;}
  }
  if(!current()||!confirm(tr(ticket.connection?'sourceCreateConfirm':'sourceCreateDemoConfirm')+'\n\n'+name+'\n'+feed_url+'\n'+original_language.toUpperCase())||!current())return;
  if(!ticket.connection){
   let id='src-'+Date.now();while(state.sources.some(s=>s.id===id))id+='-1';
   state.sources.unshift({id,companyId:ticket.company,name,url:feed_url,language:original_language,enabled:true,createdAt:new Date().toISOString()});
   const persisted=storageSet('localStorage',KEY,JSON.stringify(state));render();
   toast(tr(persisted?'sourceCreateDemo':'sourceCreateSession'));return;
  }
  // One explicit submission per canonical company/feed in this connection.
  // A failed response cannot authorize another POST; checking stays read-only.
  if(barriers.has(key))return;
  barriers.add(key);
  try{
   const response=await fetch(apiBase()+'/api/v1/admin/sources',{method:'POST',cache:'no-store',redirect:'error',
    headers:{authorization:'Bearer '+ticket.connection.token,'x-company-id':ticket.company,'content-type':'application/json',accept:'application/json'},
    body:JSON.stringify(proposal),signal:AbortSignal.timeout(35000)});
   const payload=await response.json().catch(()=>null),row=payload?.source;
   const exact=response.status===201&&response.redirected===false&&payload&&typeof payload==='object'&&!Array.isArray(payload)&&Object.hasOwn(payload,'source')&&row&&typeof row==='object'&&!Array.isArray(row)&&
    ['id','company_id','name','feed_url','source_type','original_language','is_enabled'].every(k=>Object.hasOwn(row,k))&&
    typeof row.id==='string'&&row.id.length===36&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(row.id)&&row.company_id===ticket.company&&(!Object.hasOwn(row,'companyId')||row.companyId===ticket.company)&&
    row.name===name&&row.feed_url===feed_url&&row.source_type==='rss'&&row.original_language===original_language&&row.is_enabled===true;
   if(!scopeCurrent())return;
   if(response.redirected===false&&(response.status===401||response.status===403)){accessDenied();return;}
   if(response.redirected===false&&response.status===409){try{await refreshRemote();}catch{}if(scopeCurrent())toast(tr('sourceCreateConflict'));return;}
   if(!exact){toast(tr('sourceCreateUnknown'));return;}
   let refreshed=false;try{refreshed=await refreshRemote();}catch{}
   if(scopeCurrent())toast(tr(refreshed?'sourceCreateSaved':'sourceCreateRefreshFailed'));
  }catch{if(scopeCurrent())toast(tr('sourceCreateUnknown'));}
 }finally{if(activeSourceCreate===ticket)activeSourceCreate=null;}
}
async function addAnnouncement(){const a={id:'a-'+Date.now(),companyId:selectedCompany(),status:'draft'};for(const l of ['tg','ru','en']){a['title_'+l]=prompt('Title ('+l.toUpperCase()+'):')||'';a['body_'+l]=prompt('Message ('+l.toUpperCase()+'):')||'';}if(remote){try{await api('/api/v1/admin/announcements','POST',a);await refreshRemote();toast('Announcement draft saved');}catch(e){toast(e.message);}return;}state.announcements.unshift(a);save();toast(['tg','ru','en'].every(l=>a['title_'+l].trim()&&a['body_'+l].trim())?'Draft saved':'Draft saved; missing languages prevent approval');}
let activeStationEdit=null;
function currentDashboardButton(button){return !!(button&&button.isConnected&&!button.disabled&&document.contains(button));}
function stationControlCurrent(button,controlRow,id,expectedAction,view){
 return activePage==='stations'&&stationViewEpoch===view&&currentDashboardButton(button)&&
  !!controlRow&&button.closest('tr')===controlRow&&$('stationRows')?.contains(controlRow)&&$('stationRows').contains(button)&&
  controlRow.dataset.stationId===id&&button.dataset.id===id&&button.dataset.action===expectedAction;
}
function validStationEditVersion(value){
 return typeof value==='string'&&/^[1-9][0-9]{0,9}$/.test(value)&&Number(value)<=4294967295;
}
function stationEditScopeCurrent(operation){
 return activeStationEdit===operation&&remote===operation.connection&&selectedCompany()===operation.company&&
  adminScopeEpoch===operation.epoch&&currentRole()===operation.role&&canEdit()&&
  (operation.connection?['editor','company_admin','platform_admin'].includes(operation.role)&&loadedRemoteCompanyId===operation.company:operation.role==='local_admin');
}
function stationEditRowCurrent(operation){
 const rows=state.stations.filter(row=>row.id===operation.id),row=rows.length===1?rows[0]:null;
 return stationControlCurrent(operation.button,operation.controlRow,operation.id,operation.action,operation.view)&&stationEditScopeCurrent(operation)&&(!operation.connection||stationObservationCurrent())&&row===operation.station&&
  Object.keys(operation.reviewed).every(key=>Object.is(row[key],operation.reviewed[key]));
}
function claimStationEdit(id,button,action){
 const controlRow=button?.closest?.('tr'),view=stationViewEpoch;
 if(activeStationEdit||typeof id!=='string'||!id||id.length>128||!stationControlCurrent(button,controlRow,id,action,view))return null;
 const company=selectedCompany(),rows=state.stations.filter(row=>row.id===id),station=rows.length===1?rows[0]:null;
 const role=currentRole();
 if(!station||!company||!canEdit()||(remote?(!['editor','company_admin','platform_admin'].includes(role)||loadedRemoteCompanyId!==company||
  station.company_id!==company||!Object.hasOwn(station,'company_id')||!validStationEditVersion(station.row_version)||
  !['name','description','is_active','stream_url'].every(key=>Object.hasOwn(station,key))||typeof station.name!=='string'||
  !(station.description===null||typeof station.description==='string')||typeof station.is_active!=='boolean'||
  !(station.stream_url===null||typeof station.stream_url==='string')):
  (station.companyId||station.company_id)!==company)||
  (Object.hasOwn(station,'companyId')&&station.companyId!==company)||(Object.hasOwn(station,'company_id')&&station.company_id!==company))return null;
 const reviewed=Object.fromEntries(['id','companyId','company_id','row_version','name','description','is_active','isActive','active','stream_url','streamUrl'].map(key=>[key,station[key]]));
 const operation={connection:remote,company,epoch:adminScopeEpoch,role,id,station,reviewed,button,action,controlRow,view};
 if(remote&&!stationObservationCurrent()&&!stationEditRecoveryNeeded(operation))return null;
 activeStationEdit=operation;return operation;
}
function stationEditBarrierMap(connection){
 let map=stationEditBarriers.get(connection);if(!map){map=new Map();stationEditBarriers.set(connection,map);}return map;
}
async function refreshEditedStationRows(operation,marker){
 if(!stationEditScopeCurrent(operation))return false;
 const before=state.stations,sequence=remoteRefreshSequence,ticket=beginStationRead(captureRemoteScope());
 renderStations();renderOverview();renderCompanies();
 const rows=await readStationSnapshot(ticket);
 if(!stationEditScopeCurrent(operation)||!stationReadCurrent(ticket)||state.stations!==before||remoteRefreshSequence!==sequence)return false;
 if(!acceptStationRead(ticket,rows)){renderStations();renderOverview();renderCompanies();return false;}
 const exact=rows.find(row=>row.id===operation.id);
 marker.verified=exact?{version:exact.row_version,fields:Object.fromEntries(['name','description','is_active','stream_url'].map(k=>[k,exact[k]]))}:null;
 renderStations();renderOverview();renderCompanies();return true;
}
function stationEditRecoveryNeeded(operation){
 if(!operation.connection)return null;
 const marker=stationEditBarrierMap(operation.connection).get(JSON.stringify([operation.company,operation.id]));
 if(!marker)return null;
 const verified=marker.verified;
 if(verified&&operation.station.row_version===verified.version&&Object.keys(verified.fields).every(k=>Object.is(operation.station[k],verified.fields[k])))return null;
 return marker;
}
async function recoverStationEdit(operation){
 const marker=stationEditRecoveryNeeded(operation);if(!marker)return false;
 await refreshEditedStationRows(operation,marker);
 if(stationEditScopeCurrent(operation))toast(tr('stationSettingsStale'));
 return true;
}
async function submitStationEdit(operation,patch){
 if(!stationEditRowCurrent(operation))return;
 const {station,reviewed}=operation;
 if(!operation.connection){
  if(Object.hasOwn(patch,'stream_url'))Object.assign(station,{streamUrl:patch.stream_url||'',stream_url:patch.stream_url});
  else Object.assign(station,{name:patch.name,description:patch.description,isActive:patch.is_active,is_active:patch.is_active,active:patch.is_active});
  save();return;
 }
 const expected={name:reviewed.name,description:reviewed.description,is_active:reviewed.is_active,stream_url:reviewed.stream_url,...patch};
 const map=stationEditBarrierMap(operation.connection),key=JSON.stringify([operation.company,operation.id]);
 const marker={submittedVersion:reviewed.row_version,submittedFields:Object.fromEntries(['name','description','is_active','stream_url'].map(k=>[k,reviewed[k]])),confirmedVersion:null,confirmedFields:null,verified:null};map.set(key,marker);
 let exact=false,conflict=false;
 try{
  const response=await fetch(apiBase()+'/api/v1/admin/stations/'+encodeURIComponent(operation.id),{
   method:'PATCH',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(35000),
   headers:{authorization:'Bearer '+operation.connection.token,'x-company-id':operation.company,'content-type':'application/json',accept:'application/json'},
   body:JSON.stringify({row_version:reviewed.row_version,...patch})
  });
  const payload=await response.json().catch(()=>null),result=payload?.station;
  conflict=response.status===409;
  exact=response.status===200&&response.redirected===false&&payload&&Object.hasOwn(payload,'station')&&
   result&&typeof result==='object'&&!Array.isArray(result)&&
   ['id','company_id','row_version',...Object.keys(expected)].every(key=>Object.hasOwn(result,key))&&
   result.id===operation.id&&result.company_id===operation.company&&(!Object.hasOwn(result,'companyId')||result.companyId===operation.company)&&
   validStationEditVersion(result.row_version)&&result.row_version!==reviewed.row_version&&
   Object.keys(expected).every(key=>Object.is(result[key],expected[key]));
  if(exact){marker.confirmedVersion=result.row_version;marker.confirmedFields=expected;}
  if(!stationEditScopeCurrent(operation))return;
  if(response.status===401||response.status===403){accessDenied();return;}
 }catch{if(!stationEditScopeCurrent(operation))return;}
 // Only a new read, never a mutation replay. Unknown results are not success.
 const refreshed=await refreshEditedStationRows(operation,marker);
 if(stationEditScopeCurrent(operation))toast(tr(exact?(refreshed?'stationSettingsSaved':'stationSettingsRefresh'):conflict?'stationSettingsStale':'stationSettingsUnknown'));
}
async function editStation(id,button){
 const operation=claimStationEdit(id,button,'edit-station');if(!operation)return;
 try{
  if(stationEditRecoveryNeeded(operation)){await recoverStationEdit(operation);return;}
  if(!stationEditRowCurrent(operation))return;
  const station=operation.station;
  const name=prompt(tr('stationNamePrompt'),station.name||'');if(name===null||!stationEditRowCurrent(operation))return;
  const description=prompt(tr('stationDescriptionPrompt'),station.description||'');if(description===null||!stationEditRowCurrent(operation))return;
  const activeDefault=(station.isActive??station.is_active??station.active)!==false?'YES':'NO';
  const activeText=prompt(tr('stationActivePrompt'),activeDefault);if(activeText===null||!stationEditRowCurrent(operation))return;
  if(!name.trim()||name.trim().length>120||description.trim().length>1000||!['YES','NO'].includes(activeText)){toast(tr('stationEditInvalid'));return;}
  const isActive=activeText==='YES';
  await submitStationEdit(operation,{name:name.trim(),description:description.trim(),is_active:isActive});
 }finally{if(activeStationEdit===operation)activeStationEdit=null;}
}
async function editStream(id,button){
 const operation=claimStationEdit(id,button,'edit-stream');if(!operation)return;
 try{
  if(stationEditRecoveryNeeded(operation)){await recoverStationEdit(operation);return;}
  if(!stationEditRowCurrent(operation))return;
  const station=operation.station;
  const value=prompt(tr('stationStreamPrompt'),station.streamUrl||station.stream_url||'');if(value===null||!stationEditRowCurrent(operation))return;
  let stream_url=null;
  if(value.trim()){
   try{const url=new URL(value.trim());if(url.protocol!=='https:'||!url.hostname||url.username||url.password||url.href.length>1000)throw new Error();const host=url.hostname.toLowerCase().replace(/\.$/,'');if(host==='localhost'||host.endsWith('.localhost')||host.endsWith('.local')||(!operation.connection&&(/^\d+(?:\.\d+){3}$/.test(host)||host.startsWith('['))))throw new Error();stream_url=url.href;}
   catch{toast(tr('stationStreamInvalid'));return;}
  }
  await submitStationEdit(operation,{stream_url});
 }finally{if(activeStationEdit===operation)activeStationEdit=null;}
}
let activeTrackEdit=null;
Object.assign(dict.en,{trackEditUnknown:'Could not confirm the track update. Check the library before trying again. No automatic retry was sent.',trackEditConflict:'This track changed. Refresh and review the library before editing again.',trackEditSaved:'Track metadata and category confirmed in the refreshed library. Broadcast is not confirmed.',trackEditRefreshFailed:'A metadata update receipt was received, but the exact refreshed track and category could not be confirmed. Check the library.',trackEditDemo:'Track metadata changed in the browser demo only. Broadcast is not confirmed.',trackEditSession:'Track metadata changed in this tab only; browser storage is unavailable. Broadcast is not confirmed.'});
Object.assign(dict.ru,{trackEditUnknown:'Изменение композиции не подтверждено. Проверьте библиотеку перед новой попыткой. Автоматического повтора нет.',trackEditConflict:'Композиция изменилась. Обновите и проверьте библиотеку перед редактированием.',trackEditSaved:'Метаданные и категория подтверждены в обновлённой библиотеке. Эфир не подтверждён.',trackEditRefreshFailed:'Получен ответ об изменении метаданных, но композиция и категория в обновлённой библиотеке не подтверждены. Проверьте библиотеку.',trackEditDemo:'Метаданные изменены только в демоверсии браузера. Эфир не подтверждён.',trackEditSession:'Метаданные изменены только в этой вкладке; хранилище недоступно. Эфир не подтверждён.'});
Object.assign(dict.tg,{trackEditUnknown:'Тағйири суруд тасдиқ нашуд. Пеш аз кӯшиши нав китобхонаро санҷед. Такрори худкор нест.',trackEditConflict:'Суруд тағйир ёфт. Пеш аз таҳрири нав китобхонаро нав карда санҷед.',trackEditSaved:'Маълумот ва гурӯҳи суруд дар китобхонаи навшуда тасдиқ шуданд. Пахш тасдиқ нашудааст.',trackEditRefreshFailed:'Посухи тағйири маълумот расид, аммо суруд ва гурӯҳ дар китобхонаи навшуда тасдиқ нашуданд. Китобхонаро санҷед.',trackEditDemo:'Маълумоти суруд танҳо дар намоиши браузер тағйир ёфт. Пахш тасдиқ нашудааст.',trackEditSession:'Маълумоти суруд танҳо дар ҳамин ҷадвал тағйир ёфт; захира дастнорас аст. Пахш тасдиқ нашудааст.'});
const trackEditTextFields={title:200,artist:200,composer:200,album:200,license_type:80,license_source:500,license_proof_url:1000,rights_holder:200};
const trackEditBooleans=['commercial_allowed','streaming_allowed','license_verified'];
const trackEditFields=[...Object.keys(trackEditTextFields),...trackEditBooleans,'audio_url','license_expires_at'];
function trackEditUuid(value){return typeof value==='string'&&value.length===36&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);}
function trackEditVersion(value){return typeof value==='string'&&/^[1-9][0-9]{0,9}$/.test(value)&&Number(value)<=4294967295&&String(Number(value))===value;}
async function editTrack(id,button){
 const connection=remote,company=selectedCompany(),epoch=adminScopeEpoch,role=currentRole(),view=stationViewEpoch,section=$('library'),list=$('trackRows'),controlRow=button?.closest?.('tr'),localState=state,actor=connection?.user?.id,token=connection?.token;
 const scopeCurrent=()=>remote===connection&&selectedCompany()===company&&adminScopeEpoch===epoch&&currentRole()===role&&canEdit()&&
  (connection?['editor','company_admin','platform_admin'].includes(role)&&loadedRemoteCompanyId===company&&connection.user?.id===actor&&connection.token===token:role==='local_admin'&&state===localState);
 const viewCurrent=()=>activePage==='library'&&stationViewEpoch===view&&section===$('library')&&list===$('trackRows');
 const controlCurrent=()=>viewCurrent()&&currentDashboardButton(button)&&controlRow&&button.closest('tr')===controlRow&&section?.contains(button)&&list?.contains(controlRow)&&list.contains(button)&&controlRow.dataset.trackId===id&&button.dataset.id===id&&button.dataset.action==='edit-track';
 if(activeTrackEdit||!company||typeof id!=='string'||!id||id.length>128||!scopeCurrent()||!controlCurrent())return;
 const rows=state.tracks.filter(x=>x.id===id),track=rows.length===1?rows[0]:null;
 if(!track||(Object.hasOwn(track,'companyId')&&track.companyId!==company)||(Object.hasOwn(track,'company_id')&&track.company_id!==company)||(track.companyId||track.company_id)!==company)return;
 if(connection&&(!trackEditUuid(id)||typeof actor!=='string'||!actor||typeof token!=='string'||!token||
  !['id','company_id','category_id','category_name','row_version','is_active','audio_file_path',...trackEditFields].every(k=>Object.hasOwn(track,k))||
  track.company_id!==company||!trackEditVersion(track.row_version)||track.is_active!==true||
  (track.category_id===null?track.category_name!==null:!trackEditUuid(track.category_id)||typeof track.category_name!=='string'||!track.category_name)||
  !Object.keys(trackEditTextFields).every(k=>typeof track[k]==='string')||!trackEditBooleans.every(k=>typeof track[k]==='boolean')||
  !(track.audio_url===null||typeof track.audio_url==='string')||!(track.audio_file_path===null||typeof track.audio_file_path==='string')||
  canonicalExpiry(track.license_expires_at)===undefined))return;
 const keys=['id','company_id','companyId','category_id','category_name','category','row_version','is_active','audio_file_path','audioFilePath',...trackEditFields,'licenseType','licenseSource','licenseProof','rightsHolder','audioUrl','expires','commercialAllowed','streamingAllowed','licenseVerified'];
 const reviewed=Object.fromEntries(keys.map(k=>[k,[Object.hasOwn(track,k),track[k]]])),operation={};activeTrackEdit=operation;
 const presentationCurrent=()=>activeTrackEdit===operation&&scopeCurrent()&&viewCurrent();
 const current=()=>presentationCurrent()&&controlCurrent()&&state.tracks.filter(x=>x.id===id).length===1&&state.tracks.find(x=>x.id===id)===track&&keys.every(k=>Object.hasOwn(track,k)===reviewed[k][0]&&Object.is(track[k],reviewed[k][1]));
 const read=(raw,alias=raw)=>connection?reviewed[raw][1]:(reviewed[alias][1]??reviewed[raw][1]);
 const ask=(label,value)=>{if(!current())return null;const input=prompt(tr('trackCreate'+label),value??'');return typeof input==='string'&&current()?input:null;};
 try{
  const title=ask('Title',read('title'));if(title===null)return;
  const artist=ask('Artist',read('artist'));if(artist===null)return;
  const composer=ask('Composer',read('composer'));if(composer===null)return;
  const album=ask('Album',read('album'));if(album===null)return;
  const oldCategory=read('category_name','category')??'',category=ask('Category',oldCategory);if(category===null)return;
  const oldLicenseType=read('license_type','licenseType')??'',licenseType=ask('License',oldLicenseType);if(licenseType===null)return;
  const oldLicenseSource=read('license_source','licenseSource')??'',licenseSource=ask('Source',oldLicenseSource);if(licenseSource===null)return;
  const oldLicenseProof=read('license_proof_url','licenseProof')??'',licenseProof=ask('Proof',oldLicenseProof);if(licenseProof===null)return;
  const oldRightsHolder=read('rights_holder','rightsHolder')??'',rightsHolder=ask('Holder',oldRightsHolder);if(rightsHolder===null)return;
  const audioUrl=ask('Reference',read('audio_url','audioUrl')??'');if(audioUrl===null)return;
  const oldExpiry=String(read('license_expires_at','expires')??'').slice(0,10),expires=ask('Expiry',oldExpiry);if(expires===null)return;
  const oldCommercial=Boolean(read('commercial_allowed','commercialAllowed')),oldStreaming=Boolean(read('streaming_allowed','streamingAllowed'));
  const commercialText=ask('Commercial',oldCommercial?'YES':'NO');if(commercialText===null)return;
  const streamingText=ask('Streaming',oldStreaming?'YES':'NO');if(streamingText===null)return;
  const commercial=commercialText==='YES',streaming=streamingText==='YES';
  if(!title.trim()||!artist.trim()||!licenseType.trim()){toast(tr('trackCreateInvalid'));return;}
  const rightsChanged=licenseType.trim()!==oldLicenseType||licenseSource.trim()!==oldLicenseSource||licenseProof.trim()!==oldLicenseProof||rightsHolder.trim()!==oldRightsHolder||expires.trim()!==oldExpiry||commercial!==oldCommercial||streaming!==oldStreaming;
  const currentVerified=Boolean(read('license_verified','licenseVerified'));
  const verification=ask('Verified',rightsChanged?'':(currentVerified?'VERIFY':''));if(verification===null)return;
  const licenseVerified=verification==='VERIFY';
  if(!current())return;
  if(!connection){
   // Preserve an existing literal legacy category name; new blank/reserved input is unassigned.
   const named=category===oldCategory&&oldCategory?oldCategory:category.trim()&&category.trim().toLowerCase()!=='uncategorized'?category.trim():null;
   Object.assign(track,{title,artist,composer,album,category:named,licenseType,licenseSource,licenseProof,rightsHolder,audioUrl,expires,commercialAllowed:commercial,streamingAllowed:streaming,licenseVerified});
   // Existing demo rows may carry server-shaped aliases; blank answers must not fall back to old values.
   for(const [key,value] of Object.entries({category_name:named,license_type:licenseType,license_source:licenseSource,license_proof_url:licenseProof,rights_holder:rightsHolder,audio_url:audioUrl||null,license_expires_at:expires||null,commercial_allowed:commercial,streaming_allowed:streaming,license_verified:licenseVerified}))if(Object.hasOwn(track,key))track[key]=value;
   const persisted=storageSet('localStorage',KEY,JSON.stringify(state));render();
   if(presentationCurrent())toast(tr(persisted?'trackEditDemo':'trackEditSession'));return;
  }
  const categoryInput=category.trim(),categoryName=categoryInput&&categoryInput.toLowerCase()!=='uncategorized'?categoryInput:null;
  const payload={row_version:reviewed.row_version[1],title:title.trim(),artist:artist.trim(),composer:composer.trim(),album:album.trim(),category:categoryName,license_type:licenseType.trim(),license_source:licenseSource.trim(),license_proof_url:licenseProof.trim(),rights_holder:rightsHolder.trim(),audio_url:audioUrl.trim()||null,license_expires_at:expires.trim()||null,commercial_allowed:commercial,streaming_allowed:streaming,license_verified:licenseVerified};
  const http=value=>{try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)&&!!u.hostname&&!u.username&&!u.password;}catch{return false;}};
  if(Object.entries(trackEditTextFields).some(([key,limit])=>payload[key].length>limit)||categoryInput.length>80||(payload.audio_url&&(payload.audio_url.length>1000||!http(payload.audio_url)))||
   (payload.license_proof_url&&!isHttpsUrl(payload.license_proof_url))||(payload.license_expires_at!==null&&!validDateOnly(payload.license_expires_at))){toast(tr('trackCreateInvalid'));return;}
  if(!current())return;
  const matches=(result,version)=>result&&typeof result==='object'&&!Array.isArray(result)&&
   ['id','company_id','category_id','row_version','is_active','audio_file_path',...trackEditFields].every(k=>Object.hasOwn(result,k))&&
   result.id===id&&result.company_id===company&&(!Object.hasOwn(result,'companyId')||result.companyId===company)&&result.is_active===true&&
   trackEditVersion(result.row_version)&&result.row_version!==payload.row_version&&(!version||result.row_version===version)&&
   (categoryName===null?result.category_id===null:trackEditUuid(result.category_id))&&result.audio_file_path===reviewed.audio_file_path[1]&&
   trackEditFields.every(k=>k==='license_expires_at'?(result[k]===null?payload[k]===null:typeof result[k]==='string'&&canonicalExpiry(result[k])!==null&&canonicalExpiry(result[k])===payload[k]):Object.is(result[k],payload[k]));
  try{
   const response=await fetch(apiBase()+'/api/v1/admin/tracks/'+encodeURIComponent(id),{method:'PATCH',cache:'no-store',redirect:'error',
    headers:{authorization:'Bearer '+token,'x-company-id':company,'content-type':'application/json',accept:'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(35000)});
   const data=await response.json().catch(()=>null),result=data?.track;
   if(!current())return;
   if(response.redirected===false&&(response.status===401||response.status===403)){accessDenied();return;}
   if(response.redirected===false&&response.status===409){
    try{await refreshRemote();}catch{}if(presentationCurrent())toast(tr('trackEditConflict'));return;
   }
   const exact=response.status===200&&response.redirected===false&&data&&typeof data==='object'&&!Array.isArray(data)&&Object.hasOwn(data,'track')&&matches(result);
   if(!exact){toast(tr('trackEditUnknown'));return;}
   let refreshed=false;try{refreshed=await refreshRemote();}catch{}
   if(!presentationCurrent())return;
   const found=state.tracks.filter(x=>x.id===id),fresh=found.length===1?found[0]:null;
   const confirmed=refreshed&&matches(fresh,result.row_version)&&fresh.category_id===result.category_id&&Object.hasOwn(fresh,'category_name')&&fresh.category_name===categoryName;
   toast(tr(confirmed?'trackEditSaved':'trackEditRefreshFailed'));
  }catch{if(current())toast(tr('trackEditUnknown'));}
 }finally{if(activeTrackEdit===operation)activeTrackEdit=null;}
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
function captureTeamRowAction(action,id,button){
 const ticket=captureAdminScope(),observation=teamObservation,view=stationViewEpoch,kind=action==='revoke-invitation'?'invitations':'members';
 if(!ticket||activeTeamMutation||!teamSnapshotCurrent()||!validTeamUuid(observation.actor)||!validTeamUuid(id))return null;
 const listId=kind==='members'?'teamMembers':'invitationList',list=$(listId),row=button?.closest?.('.list-row'),rows=observation[kind];
 const targets=rows.filter(x=>x.id===id),item=targets.length===1?targets[0]:null;
 if(!item||(kind==='members'&&id===observation.actor))return null;
 const exact=Object.fromEntries(Object.keys(item).map(k=>[k,item[k]]));
 const control=()=>activePage==='team'&&stationViewEpoch===view&&list===$(listId)&&row&&button.closest('.list-row')===row&&list.contains(row)&&row.contains(button)&&currentDashboardButton(button)&&button.dataset.action===action&&button.dataset.id===id;
 const scope=()=>adminScopeCurrent(ticket)&&remote?.user?.id===observation.actor;
 const current=()=>scope()&&teamSnapshotCurrent()&&teamObservation===observation&&state[kind]===rows&&rows.find(x=>x.id===id)===item&&
  rows.filter(x=>x.id===id).length===1&&Object.keys(exact).every(k=>item[k]===exact[k])&&control();
 return current()?{ticket,scope,current,kind,item,exact,action,id}:null;
}
async function mutateTeamRow(action,id,button){
 const op=captureTeamRowAction(action,id,button);if(!op)return;
 activeTeamMutation=op;let dispatched=false,verifiedRefresh=false;
 try{
  const {ticket,scope,current,kind,exact}=op;let proposal=null;
  if(action==='change-member-role'){
   const allowed=ticket.role==='platform_admin'?['viewer','editor','company_admin']:['viewer','editor'];
   const raw=prompt(tr('memberRolePrompt')+' ['+allowed.join(', ')+']\n'+exact.email,exact.role);
   if(raw===null||!current())return;
   const role=typeof raw==='string'?raw.trim():'';
   if(!allowed.includes(role)){toast(tr('teamMutationInvalidRole'));return;}
   if(role===exact.role)return;
   proposal={role};
   if(!confirm(tr('teamMutationRoleConfirm')+'\n'+exact.email+'\n'+role)||!current())return;
  }else{
   if(!confirm(tr(action==='revoke-invitation'?'confirmRevokeInvitation':'confirmRemoveMember')+'\n'+exact.email)||!current())return;
  }
  // No server row revision exists. Invalidate local witness before dispatch;
  // no retry from stale or unknown access state.
  if(!current())return;
  teamObservation=null;dispatched=true;
  try{
   const request=fetch(apiBase()+'/api/v1/admin/'+kind+'/'+encodeURIComponent(id),{method:proposal?'PATCH':'DELETE',cache:'no-store',redirect:'error',
    headers:{authorization:'Bearer '+ticket.connection.token,'x-company-id':ticket.company,accept:'application/json',...(proposal?{'content-type':'application/json'}:{})},
    body:proposal?JSON.stringify(proposal):undefined,signal:AbortSignal.timeout(35000)});
   try{renderTeam();}catch{}
   const response=await request;
   const payload=await response.json().catch(()=>null);
   if(!scope())return;
   if(response.redirected===false&&(response.status===401||response.status===403)){accessDenied();return;}
   if(response.redirected===false&&(response.status===404||response.status===409)){try{verifiedRefresh=await refreshRemote()&&scope()&&teamSnapshotCurrent();}catch{}if(scope())toast(tr('teamMutationStale'));return;}
   const exactReceipt=response.status===200&&response.redirected===false&&payload&&typeof payload==='object'&&!Array.isArray(payload)&&Object.hasOwn(payload,'ok')&&payload.ok===true&&
    (!proposal||Object.hasOwn(payload,'role')&&payload.role===proposal.role);
   if(!exactReceipt){toast(tr('teamMutationUnknown'));return;}
   let refreshed=false;try{refreshed=await refreshRemote();}catch{}
   verifiedRefresh=refreshed&&scope()&&teamSnapshotCurrent();
   if(scope())toast(tr(verifiedRefresh?'teamMutationSaved':'teamMutationRefreshFailed'));
  }catch{if(scope())toast(tr('teamMutationUnknown'));}
 }finally{if(activeTeamMutation===op){
  activeTeamMutation=null;
  // A list fetched before this uncertain operation settled is not a recovery
  // witness, even after an observed company/view ABA in the same connection.
  const affected=dispatched&&!verifiedRefresh&&remote===op.ticket.connection&&selectedCompany()===op.ticket.company;
  if(affected)teamObservation=null;
  // Reproject only the current Team state after releasing the exact lease;
  // another company may have completed a valid read while this was active.
  if(affected||dispatched||!op.current())renderTeam();
 }}
}
async function revokeInvitation(id,button){return mutateTeamRow('revoke-invitation',id,button);}
async function removeMember(id,button){return mutateTeamRow('remove-member',id,button);}
async function changeMemberRole(id,button){return mutateTeamRow('change-member-role',id,button);}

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
const announcementExpiryBarriers=new WeakMap();
async function setAnnouncementExpiry(id){
 const ticket={connection:remote,company:selectedCompany(),epoch:adminScopeEpoch,role:currentRole()};
 const scopeCurrent=()=>remote===ticket.connection&&selectedCompany()===ticket.company&&adminScopeEpoch===ticket.epoch&&currentRole()===ticket.role&&canEdit()&&
  (ticket.connection?['editor','company_admin','platform_admin'].includes(ticket.role)&&loadedRemoteCompanyId===ticket.company:ticket.role==='local_admin');
 const witnessed=()=>!ticket.connection||!!announcementReviewWitness&&announcementReviewWitness.sequence===remoteRefreshSequence&&remoteScopeCurrent(announcementReviewWitness.ticket)&&announcementReviewWitness.rows===state.announcements;
 const versionValid=value=>typeof value==='string'&&/^[1-9][0-9]{0,9}$/.test(value)&&Number(value)<=4294967295;
 if(!ticket.company||!scopeCurrent())return;
 const rows=state.announcements.filter(x=>x.id===id),item=rows.length===1?rows[0]:null;
 if(!item||(item.companyId||item.company_id)!==ticket.company||(Object.hasOwn(item,'company_id')&&item.company_id!==ticket.company)||(Object.hasOwn(item,'companyId')&&item.companyId!==ticket.company))return;
 const version=item.row_version,status=item.status,scheduled=item.scheduled_at,previous=item.expires_at;
 if(ticket.connection&&(!Object.hasOwn(item,'company_id')||!versionValid(version)||!['draft','approved','scheduled','cancelled','published'].includes(status)))return;
 const currentItem=()=>scopeCurrent()&&witnessed()&&state.announcements.filter(x=>x.id===id).length===1&&state.announcements.find(x=>x.id===id)===item&&
  (item.companyId||item.company_id)===ticket.company&&(!Object.hasOwn(item,'company_id')||item.company_id===ticket.company)&&(!Object.hasOwn(item,'companyId')||item.companyId===ticket.company)&&
  item.row_version===version&&item.status===status&&item.scheduled_at===scheduled&&item.expires_at===previous;
 let barriers=null,key=null,marker=null;
 const reload=()=>{if(scopeCurrent()){toast(tr('expiryReview'));if(announcementReviewPendingSequence!==remoteRefreshSequence)void refreshRemote();}};
 if(ticket.connection){
  barriers=announcementExpiryBarriers.get(ticket.connection);if(!barriers){barriers=new Map();announcementExpiryBarriers.set(ticket.connection,barriers);}
  key=JSON.stringify([ticket.company,id]);const prior=barriers.get(key);
  if(prior?.settledAt===null){toast(tr('expiryReview'));return;}
  if(!witnessed()||(prior&&(remoteRefreshSequence<=prior.settledAt||item===prior.item||
   (prior.confirmedVersion!==null&&(version===prior.submittedVersion||version===prior.confirmedVersion&&previous!==prior.expectedExpiry))))){reload();return;}
  if(prior)barriers.delete(key);
 }
 const raw=prompt(tr('expiryPrompt'),previous||'');
 if(raw===null||!currentItem())return;
 const value=raw.trim();
 let expiresAt=null;
 if(value){
  const timestamp=exactAnnouncementInstant(value),publication=scheduled===null||scheduled===undefined||scheduled===''?null:exactAnnouncementInstant(scheduled);
  if(timestamp===null||timestamp<=Date.now()||(scheduled!==null&&scheduled!==undefined&&scheduled!==''&&(publication===null||timestamp<=publication))){toast(tr('invalidExpiry'));return;}
  expiresAt=new Date(timestamp).toISOString();if(expiresAt.length!==24||!validDateOnly(expiresAt.slice(0,10))){toast(tr('invalidExpiry'));return;}
 }
 if(!currentItem()||(ticket.connection&&barriers.has(key)))return;
 if(!ticket.connection){item.expires_at=expiresAt;save();return;}
 marker={item,settledAt:null,submittedVersion:version,confirmedVersion:null,expectedExpiry:expiresAt};barriers.set(key,marker);
 const settle=()=>{if(marker.settledAt===null)marker.settledAt=remoteRefreshSequence;};
 try{
  const response=await fetch(apiBase()+'/api/v1/admin/announcements/'+encodeURIComponent(id),{method:'PATCH',cache:'no-store',redirect:'error',
   headers:{authorization:'Bearer '+ticket.connection.token,'x-company-id':ticket.company,'content-type':'application/json',accept:'application/json'},
   body:JSON.stringify({status,expires_at:expiresAt,row_version:version}),signal:AbortSignal.timeout(35000)});
  const payload=await response.json().catch(()=>null),result=payload?.announcement;settle();
  const exact=response.status===200&&response.redirected===false&&payload&&Object.hasOwn(payload,'announcement')&&result&&typeof result==='object'&&!Array.isArray(result)&&
   ['id','company_id','status','expires_at','row_version'].every(k=>Object.hasOwn(result,k))&&result.id===id&&result.company_id===ticket.company&&
   (!Object.hasOwn(result,'companyId')||result.companyId===ticket.company)&&result.status===status&&result.expires_at===expiresAt&&versionValid(result.row_version)&&result.row_version!==version;
  if(exact)marker.confirmedVersion=result.row_version;
  if(!scopeCurrent())return;
  if(response.redirected===false&&(response.status===401||response.status===403)){accessDenied();return;}
  if(response.redirected===false&&response.status===409){reload();return;}
  if(!exact){toast(tr('expiryUnknown'));return;}
  let refreshed=false;try{refreshed=await refreshRemote();}catch{}
  if(scopeCurrent())toast(tr(refreshed?'expiryUpdated':'expirySavedRefresh'));
 }catch{if(scopeCurrent())toast(tr('expiryUnknown'));}
 finally{settle();}
}
let activeAnnouncementApproval=null;
const announcementApprovalBarriers=new WeakMap();
function validAnnouncementVersion(value){
 return typeof value==='string'&&/^[1-9][0-9]{0,9}$/.test(value)&&Number(value)<=4294967295;
}
function validAnnouncementApprovalMetadata(row){
 const timestamp=value=>value===null||typeof value==='string'&&value.length===24&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
 return announcementReviewMetadataKeys.every(key=>Object.hasOwn(row,key))&&Number.isInteger(row.priority)&&row.priority>=0&&row.priority<=5&&timestamp(row.scheduled_at)&&timestamp(row.expires_at);
}
function announcementApprovalScope(ticket){
 return remote===ticket.connection&&selectedCompany()===ticket.company&&adminScopeEpoch===ticket.epoch&&currentRole()===ticket.role&&canEdit()&&
  (ticket.connection?['editor','company_admin','platform_admin'].includes(ticket.role)&&loadedRemoteCompanyId===ticket.company:ticket.role==='local_admin');
}
async function approveAnnouncement(id,button){
 const ticket={connection:remote,company:selectedCompany(),epoch:adminScopeEpoch,role:currentRole()};
 const list=$('announcementList');
 const witnessed=()=>!ticket.connection||!!announcementReviewWitness&&announcementReviewWitness.sequence===remoteRefreshSequence&&remoteScopeCurrent(announcementReviewWitness.ticket)&&announcementReviewWitness.rows===state.announcements;
 if(!ticket.company||!announcementApprovalScope(ticket)||!button||button.disabled||!list?.contains(button)||button.dataset.action!=='approve-announcement'||button.dataset.id!==id)return;
 if(activeAnnouncementApproval){toast(tr('announcementReviewRefresh'));return;}
 if(!witnessed()){
  toast(tr('announcementReviewRefresh'));
  if(announcementReviewPendingSequence!==remoteRefreshSequence)void refreshRemote();
  return;
 }
 const candidates=state.announcements.filter(x=>x.id===id),item=candidates.length===1?candidates[0]:null;
 const version=item?.row_version??'';
 if(!item||item.companyId!==ticket.company||item.status!=='draft'||button.dataset.announcementVersion!==version||
  (ticket.connection?(item.company_id!==ticket.company||!Object.hasOwn(item,'company_id')||!validAnnouncementVersion(version)||!validAnnouncementApprovalMetadata(item)):
  (Object.hasOwn(item,'company_id')&&item.company_id!==ticket.company))){
  toast(tr('announcementReviewStale'));return;
 }
 if(!announcementReviewTextKeys.every(k=>Object.hasOwn(item,k)&&typeof item[k]==='string'&&item[k].trim()&&item[k].length<=(k.startsWith('title_')?300:5000))){toast(tr('announcementReviewIncomplete'));return;}
 const row=button.closest('.list-row'),review=row?.querySelector('details[data-announcement-review]');
 if(!row||!review||!list.contains(row)||!row.contains(button))return;
 let barriers=null,barrierKey=null;
 if(ticket.connection){
  barriers=announcementApprovalBarriers.get(ticket.connection);
  if(!barriers){barriers=new Map();announcementApprovalBarriers.set(ticket.connection,barriers);}
  barrierKey=JSON.stringify([ticket.company,id]);
  const previous=barriers.get(barrierKey);
  if(previous){
   if(previous.settledAt===null||remoteRefreshSequence<=previous.settledAt||item===previous.item||(previous.confirmedVersion!==null&&(version===previous.submittedVersion||version===previous.confirmedVersion))){
    toast(tr('announcementReviewRefresh'));void refreshRemote();return;
   }
   barriers.delete(barrierKey);
  }
 }
 const exactValues=Object.fromEntries(announcementReviewKeys.map(k=>[k,item[k]]));
 const exactDisplay=()=>announcementReviewKeys.every(k=>{
  const fields=review.querySelectorAll('[data-announcement-field="'+k+'"]');
  const expectedLang=announcementReviewTextKeys.includes(k)?k.slice(-2):null;
  return fields.length===1&&fields[0].getAttribute('lang')===expectedLang&&fields[0].textContent===announcementReviewDisplay(item,k);
 });
 if(!exactDisplay()){toast(tr('announcementReviewStale'));return;}
 if(!review.open){review.open=true;review.querySelector('summary')?.focus();toast(tr('announcementReviewOpen'));return;}
 activeAnnouncementApproval=ticket;
 const scopeCurrent=()=>activeAnnouncementApproval===ticket&&announcementApprovalScope(ticket);
 const current=()=>scopeCurrent()&&witnessed()&&list===$('announcementList')&&list.contains(row)&&row.contains(button)&&!button.disabled&&button.dataset.action==='approve-announcement'&&button.dataset.id===id&&button.dataset.announcementVersion===version&&
  row.querySelector('details[data-announcement-review]')===review&&review.open&&state.announcements.filter(x=>x.id===id).length===1&&state.announcements.find(x=>x.id===id)===item&&
  item.companyId===ticket.company&&item.status==='draft'&&(item.row_version??'')===version&&(!Object.hasOwn(item,'company_id')?!ticket.connection:item.company_id===ticket.company)&&announcementReviewKeys.every(k=>Object.is(item[k],exactValues[k]))&&exactDisplay();
 let marker=null;
 function settle(){if(marker&&marker.settledAt===null)marker.settledAt=remoteRefreshSequence;}
 try{
  if(!current())return;
  const accepted=confirm(tr(ticket.connection?'announcementReviewConfirm':'announcementReviewDemoConfirm')+'\n\n'+['tg','ru','en'].map(l=>l.toUpperCase()+': '+exactValues['title_'+l]).join('\n'));
  if(!accepted)return;
  if(!current()){if(scopeCurrent())toast(tr('announcementReviewStale'));return;}
  if(!ticket.connection){item.status='approved';save();return;}
  marker={item,settledAt:null,submittedVersion:version,confirmedVersion:null};barriers.set(barrierKey,marker);
  const response=await fetch(apiBase()+'/api/v1/admin/announcements/'+encodeURIComponent(id),{
   method:'PATCH',cache:'no-store',redirect:'error',headers:{authorization:'Bearer '+ticket.connection.token,'x-company-id':ticket.company,'content-type':'application/json',accept:'application/json'},
   body:JSON.stringify({status:'approved',row_version:version}),signal:AbortSignal.timeout(35000)
  });
  const payload=await response.json().catch(()=>null);
  settle();
  const result=payload?.announcement;
  const exact=response.status===200&&response.redirected!==true&&payload&&Object.hasOwn(payload,'announcement')&&result&&typeof result==='object'&&!Array.isArray(result)&&
   ['id','company_id','status','row_version',...announcementReviewKeys].every(k=>Object.hasOwn(result,k))&&result.id===id&&result.company_id===ticket.company&&(!Object.hasOwn(result,'companyId')||result.companyId===ticket.company)&&
   result.status==='approved'&&validAnnouncementVersion(result.row_version)&&result.row_version!==version&&validAnnouncementApprovalMetadata(result)&&announcementReviewKeys.every(k=>Object.is(result[k],exactValues[k]));
  // Remember the exact captured receipt even if the original UI has been revoked.
  // This marker is scoped to the original connection/company, not a UI publication.
  if(exact)marker.confirmedVersion=result.row_version;
  if(!current())return;
  if(response.status===401||response.status===403){accessDenied();return;}
  if(!exact){toast(tr('announcementReviewUnknown'));return;}
  let refreshed=false;try{refreshed=await refreshRemote();}catch{}
  if(scopeCurrent())toast(tr(refreshed?'announcementReviewSaved':'announcementReviewRefreshFailed'));
 }catch{if(current())toast(tr('announcementReviewUnknown'));}
 finally{settle();if(activeAnnouncementApproval===ticket)activeAnnouncementApproval=null;}
}
const informationReviewBarriers=new WeakMap();
let activeInformationReview=null;
async function reviewInformation(id,action,button){
 const status=action==='approve-info'?'approved':'rejected';
 const ticket={connection:remote,company:selectedCompany(),epoch:adminScopeEpoch,role:currentRole()};
 const scopeCurrent=()=>remote===ticket.connection&&selectedCompany()===ticket.company&&adminScopeEpoch===ticket.epoch&&currentRole()===ticket.role&&canEdit()&&
  (ticket.connection?['editor','company_admin','platform_admin'].includes(ticket.role)&&loadedRemoteCompanyId===ticket.company:ticket.role==='local_admin');
 const list=$('informationList'),row=button?.closest?.('.list-row'),view=stationViewEpoch;
 const controlCurrent=()=>activePage==='information'&&stationViewEpoch===view&&list===$('informationList')&&row&&button.closest('.list-row')===row&&list?.contains(row)&&row.contains(button)&&currentDashboardButton(button)&&button.dataset.action===action&&button.dataset.id===id;
 if(!ticket.company||!scopeCurrent()||!controlCurrent())return;
 if(activeInformationReview){toast(tr('infoReviewReload'));return;}
 const witnessed=()=>!ticket.connection||informationSnapshotCurrent();
 const reload=()=>{if(scopeCurrent()){toast(tr('infoReviewReload'));if(informationReviewPendingSequence!==remoteRefreshSequence)return refreshRemote();}};
 if(!witnessed())return reload();
 const rows=state.items.filter(x=>x.id===id),item=rows.length===1?rows[0]:null;
 if(!item||item.status!=='pending'||(item.companyId||item.company_id)!==ticket.company||(Object.hasOwn(item,'companyId')&&item.companyId!==ticket.company)||(Object.hasOwn(item,'company_id')&&item.company_id!==ticket.company)||
  (ticket.connection&&!validInformationRow(item,ticket.company))||button.dataset.informationVersion!==(item.row_version??''))return;
 const version=item.row_version;
 const reviewed=Object.fromEntries(['id','companyId','company_id','status','row_version','title','body','title_original','body_original','original_language',...informationTextKeys].map(k=>[k,item[k]]));
 const current=()=>activeInformationReview===ticket&&scopeCurrent()&&witnessed()&&controlCurrent()&&button.dataset.informationVersion===(version??'')&&state.items.filter(x=>x.id===id).length===1&&state.items.find(x=>x.id===id)===item&&Object.keys(reviewed).every(k=>Object.is(item[k],reviewed[k]));
 let barriers=null,key=null,marker=null;
 if(ticket.connection){
  barriers=informationReviewBarriers.get(ticket.connection);if(!barriers){barriers=new Map();informationReviewBarriers.set(ticket.connection,barriers);}
  key=JSON.stringify([ticket.company,id]);const prior=barriers.get(key);
  if(prior?.settledAt===null){toast(tr('infoReviewReload'));return;}
  if(prior&&(remoteRefreshSequence<=prior.settledAt||item===prior.item||prior.confirmedVersion!==null&&(version===prior.submittedVersion||version===prior.confirmedVersion)))return reload();
  if(prior)barriers.delete(key);
 }
 activeInformationReview=ticket;
 try{
 const proposal={status};
 if(status==='approved'){
  for(const l of ['tg','ru','en']){
   for(const field of ['title','body']){
    const k=field+'_'+l,original=reviewed.original_language===l;
    const raw=original?reviewed[field]:prompt(tr(field==='title'?'infoReviewTitle':'infoReviewBody')+' ('+l.toUpperCase()+'):',reviewed[k]||'');
    if(raw===null||!current())return;
    const limit=field==='title'?500:5000;
    if(typeof raw!=='string'||!raw.trim()||raw.trim().length>limit){toast(tr('infoReviewIncomplete'));return;}
    proposal[k]=raw.trim();
   }
  }
 }
 if(!current()||!confirm(tr(ticket.connection?(status==='approved'?'infoReviewConfirm':'infoReviewRejectConfirm'):(status==='approved'?'infoReviewDemoConfirm':'infoReviewDemoReject')))||!current()||(ticket.connection&&barriers.has(key)))return;
 if(!ticket.connection){Object.assign(item,proposal);save();return;}
 marker={item,settledAt:null,submittedVersion:version,confirmedVersion:null};barriers.set(key,marker);
 const settle=()=>{if(marker.settledAt===null)marker.settledAt=remoteRefreshSequence;};
 try{
  const response=await fetch(apiBase()+'/api/v1/admin/information/'+encodeURIComponent(id),{method:'PATCH',cache:'no-store',redirect:'error',
   headers:{authorization:'Bearer '+ticket.connection.token,'x-company-id':ticket.company,'content-type':'application/json',accept:'application/json'},body:JSON.stringify({row_version:version,...proposal}),signal:AbortSignal.timeout(35000)});
  const payload=await response.json().catch(()=>null),result=payload?.item;
  const exact=response.status===200&&response.redirected===false&&payload&&Object.hasOwn(payload,'item')&&validInformationRow(result,ticket.company)&&result.id===id&&result.status===status&&result.row_version!==version&&
   ['original_language','title_original','body_original'].every(k=>result[k]===reviewed[k])&&informationTextKeys.every(k=>result[k]===(status==='approved'?proposal[k]:reviewed[k]));
  if(exact)marker.confirmedVersion=result.row_version;
  if(!scopeCurrent())return;
  if(response.redirected===false&&(response.status===401||response.status===403)){accessDenied();return;}
  if(response.redirected===false&&response.status===409){await reload();return;}
  if(!exact){toast(tr('infoReviewUnknown'));return;}
  let refreshed=false;try{refreshed=await refreshRemote();}catch{}
  if(scopeCurrent())toast(tr(refreshed?'infoReviewSaved':'infoReviewSavedRefresh'));
 }catch{if(scopeCurrent())toast(tr('infoReviewUnknown'));}
 finally{settle();}
 }finally{if(activeInformationReview===ticket)activeInformationReview=null;}
}
let activeTrackArchive=null;
async function archiveTrack(id,button){
 const connection=remote,company=selectedCompany(),epoch=adminScopeEpoch,role=currentRole(),view=stationViewEpoch,
  section=$('library'),list=$('trackRows'),controlRow=button?.closest?.('tr'),localState=state,actor=connection?.user?.id,token=connection?.token;
 const scopeCurrent=()=>remote===connection&&selectedCompany()===company&&adminScopeEpoch===epoch&&currentRole()===role&&canEdit()&&
  (connection?['editor','company_admin','platform_admin'].includes(role)&&loadedRemoteCompanyId===company&&connection.user?.id===actor&&connection.token===token:role==='local_admin'&&state===localState);
 const viewCurrent=()=>activePage==='library'&&stationViewEpoch===view&&section===$('library')&&list===$('trackRows');
 const controlCurrent=()=>viewCurrent()&&currentDashboardButton(button)&&controlRow&&button.closest('tr')===controlRow&&section?.contains(button)&&list?.contains(controlRow)&&list.contains(button)&&controlRow.dataset.trackId===id&&button.dataset.id===id&&button.dataset.action==='delete-track';
 if(activeTrackArchive||!company||typeof id!=='string'||!id||id.length>128||!scopeCurrent()||!controlCurrent())return;
 const rows=state.tracks.filter(t=>t.id===id),track=rows.length===1?rows[0]:null;
 if(!track||(Object.hasOwn(track,'companyId')&&track.companyId!==company)||(Object.hasOwn(track,'company_id')&&track.company_id!==company)||(track.companyId||track.company_id)!==company||
    typeof track.title!=='string'||!track.title.trim()||typeof track.artist!=='string')return;
 if(connection&&(!trackEditUuid(id)||typeof actor!=='string'||!actor||typeof token!=='string'||!token||track.company_id!==company||track.is_active!==true||!trackEditVersion(track.row_version)))return;
 const fields=['id','company_id','companyId','row_version','is_active','title','artist'],reviewed=fields.map(k=>[k,Object.hasOwn(track,k),track[k]]),operation={};
 activeTrackArchive=operation;
 const presentationCurrent=()=>activeTrackArchive===operation&&scopeCurrent()&&viewCurrent();
 const current=()=>presentationCurrent()&&controlCurrent()&&state.tracks.filter(t=>t.id===id).length===1&&state.tracks.find(t=>t.id===id)===track&&reviewed.every(([k,own,v])=>Object.hasOwn(track,k)===own&&Object.is(track[k],v));
 try{
  if(!current())return;
  let accepted=false;try{accepted=confirm(tr(connection?'trackArchiveConfirm':'trackArchiveDemoConfirm')+'\n'+track.title+' — '+track.artist)===true;}catch{}
  if(!accepted||!current())return;
  if(!connection){
   state.tracks=state.tracks.filter(t=>t!==track);const persisted=storageSet('localStorage',KEY,JSON.stringify(state));render();
   if(presentationCurrent())toast(tr(persisted?'trackArchiveDemo':'trackArchiveSession'));return;
  }
  // This endpoint has no row-version precondition. The captured version
  // fences the reviewed UI row only; it is not a cross-process CAS.
  let response,payload;
  try{
   response=await fetch(apiBase()+'/api/v1/admin/tracks/'+encodeURIComponent(id),{method:'DELETE',cache:'no-store',redirect:'error',
    headers:{authorization:'Bearer '+token,'x-company-id':company,accept:'application/json'},signal:AbortSignal.timeout(35000)});
   payload=await response.json().catch(()=>null);
  }catch{if(presentationCurrent())toast(tr('trackArchiveUnknown'));return;}
  if(!presentationCurrent())return;
  if(response.redirected===false&&(response.status===401||response.status===403)){accessDenied();return;}
  if(response.status!==200||response.redirected!==false||!payload||typeof payload!=='object'||Array.isArray(payload)||!Object.hasOwn(payload,'ok')||payload.ok!==true){toast(tr('trackArchiveUnknown'));return;}
  const witness={id,confirmed:false};let refreshed=false;try{refreshed=await refreshRemote(witness);}catch{}
  if(presentationCurrent())toast(tr(refreshed&&witness.confirmed&&!state.tracks.some(t=>t.id===id)?'trackArchiveSaved':'trackArchiveRefreshUnconfirmed'));
 }finally{if(activeTrackArchive===operation)activeTrackArchive=null;}
}
async function action(b){const id=b.dataset.id,a=b.dataset.action;if(['add-invitation','revoke-invitation','remove-member','change-member-role'].includes(a)&&!canManageMembers()){toast('Company administrator role required.');return;}if(a==='load-more-activity')return loadMoreActivity();if(a==='refresh-activity'||a==='refresh-team'){if(captureAdminScope())return refreshRemote();return;}if((a==='retry-info-tts'||a==='retry-announcement-tts')&&!canEdit()){toast('This company account is read-only.');return;}if(a==='retry-info-tts')return retryTts(id,'info');if(a==='retry-announcement-tts')return retryTts(id,'announcement');if(a==='add-invitation')return addInvitation();if(a==='revoke-invitation')return revokeInvitation(id,b);if(a==='remove-member')return removeMember(id,b);if(a==='change-member-role')return changeMemberRole(id,b);if(a==='add-company'&&!canCreateCompany()){toast('Platform administrator role required.');return;}if(a!=='add-company'&&a!=='export-analytics'&&!canEdit()){toast('This company account is read-only.');return;}if(a==='export-analytics')return exportAnalyticsCsv();if(a==='add-company')return addCompany();if(a==='add-track')return addTrack(b);if(a==='edit-track')return editTrack(id,b);if(a==='edit-station')return editStation(id,b);if(a==='add-source')return addSource(b);if(a==='add-announcement')return addAnnouncement();if(a==='edit-announcement')return editAnnouncement(id);if(a==='schedule-announcement')return scheduleAnnouncement(id);if(a==='set-announcement-priority')return setAnnouncementPriority(id);if(a==='set-announcement-expiry')return setAnnouncementExpiry(id);if(a==='cancel-announcement')return cancelAnnouncement(id);if(a==='upload-track-audio')return beginTrackAudioUpload(id);if(a==='edit-stream')return editStream(id,b);if(a==='delete-track')return archiveTrack(id,b);if(a==='toggle-source'){const s=state.sources.find(x=>x.id===id);if(!s)return;try{if(remote)await api('/api/v1/admin/sources/'+id,'PATCH',{is_enabled:!s.enabled});else s.enabled=!s.enabled;if(remote)await refreshRemote();else save();}catch(e){toast(e.message);}}if(a==='approve-info'||a==='reject-info')return reviewInformation(id,a,b);if(a==='approve-announcement')return approveAnnouncement(id,b);}
document.addEventListener('click',e=>{const b=e.target?.closest?.('button');if(!currentDashboardButton(b))return;if(b.dataset.page)navigate(b.dataset.page);if(b.dataset.go&&currentDashboardButton(b))navigate(b.dataset.go);if(b.dataset.action&&currentDashboardButton(b))action(b);});
// The narrow sidebar is a non-modal disclosure, not a focus trap. A
// transformed offscreen sidebar must not retain keyboard/AT access.
Object.assign(dict.en,{drawerOpen:'Open menu',drawerClose:'Close menu'});
Object.assign(dict.ru,{drawerOpen:'Открыть меню',drawerClose:'Закрыть меню'});
Object.assign(dict.tg,{drawerOpen:'Кушодани меню',drawerClose:'Пӯшидани меню'});
function createAdminDrawerController(sidebar,menu,media,doc,label=opened=>opened?'Close menu':'Open menu',closeButton=null){
 let open=false,lastInside=null;
 const mobile=()=>media?.matches===true;
 const focusNav=()=> {
  const target=sidebar.querySelector('.nav-item[aria-current="page"]:not([hidden]):not(:disabled)')||
    sidebar.querySelector('.nav-item:not([hidden]):not(:disabled)');
  target?.focus();
 };
 function project(next,{focusEntry=false}={}){
  const narrow=mobile(),wasOpen=open;
  const focus=doc.activeElement;
  const closeHadFocus=!!closeButton&&(closeButton.contains(focus)||
    (!narrow&&wasOpen&&(!focus||focus===doc.body)&&closeButton.contains(lastInside)));
  open=narrow&&next;
  if(narrow&&!open&&sidebar.contains(focus))menu.focus();
  sidebar.classList.toggle('open',open);
  sidebar.inert=narrow&&!open;
  if(closeButton)closeButton.hidden=!open;
  if(narrow&&!open)sidebar.setAttribute('aria-hidden','true');
  else sidebar.removeAttribute('aria-hidden');
  menu.setAttribute('aria-expanded',String(open));
  refreshLabel();
  if(open&&focusEntry)focusNav();
  else if(!narrow&&(focus===menu||closeHadFocus))focusNav();
  if(!open)lastInside=null;
 }
 function refreshLabel(){menu.setAttribute('aria-label',label(open));closeButton?.setAttribute('aria-label',label(true));}
 function close(){project(false);}
 function toggle(){if(mobile())project(!open,{focusEntry:!open});}
 function outside(e){if(open&&!sidebar.contains(e.target)&&!menu.contains(e.target))close();}
 function focusOutside(e){if(sidebar.contains(e.target)){lastInside=e.target;return;}if(open)close();}
 function key(e){
  if(!open||e.key!=='Escape'||e.defaultPrevented||doc.querySelector('dialog[open]'))return;
  const focus=doc.activeElement;
  if(sidebar.contains(focus)||menu.contains(focus)){
   e.preventDefault?.();close();
  }
 }
 function changed(){close();}
 if(media?.addEventListener)media.addEventListener('change',changed);
 else media?.addListener?.(changed);
 close();
 return Object.freeze({close,toggle,outside,focusOutside,key,refreshLabel});
}
const adminDrawer=createAdminDrawerController($('sidebar'),$('menuBtn'),
 typeof window.matchMedia==='function'?window.matchMedia('(max-width:720px)'):null,document,opened=>tr(opened?'drawerClose':'drawerOpen'),$('drawerClose'));
$('menuBtn').addEventListener('click',adminDrawer.toggle);
$('drawerClose')?.addEventListener('click',adminDrawer.close);
document.addEventListener('click',adminDrawer.outside);
document.addEventListener('focusin',adminDrawer.focusOutside);
document.addEventListener('keydown',adminDrawer.key);

$('companySelect').addEventListener('change',()=>{invalidateAdminScope();return remote?refreshRemote():render();});
$('languageSelect').addEventListener('change',e=>{lang=['en','ru','tg'].includes(e.target.value)?e.target.value:'en';storageSet('localStorage','wayline-language',lang);render();adminDrawer.refreshLabel();});
$('trackSearch').addEventListener('input',renderTracks);$('categoryFilter').addEventListener('change',renderTracks);$('analyticsRange').addEventListener('change',e=>{changeAnalyticsRange(Number(e.target.value));});$('analyticsStationFilter').addEventListener('change',renderAnalytics);
Object.assign(dict.en,{trackUploadUnknown:'Could not confirm the audio upload. Check the library before trying again. No automatic retry was sent.',trackUploadSaved:'Audio upload receipt confirmed in the refreshed library. Broadcast is not confirmed.',trackUploadRefreshUnconfirmed:'Audio upload receipt received, but the exact audio could not be confirmed in the refreshed library. Check the library before trying again. Broadcast is not confirmed.'});
Object.assign(dict.ru,{trackUploadUnknown:'Загрузка аудио не подтверждена. Проверьте библиотеку перед новой попыткой. Автоматического повтора нет.',trackUploadSaved:'Загрузка аудио подтверждена в обновлённой библиотеке. Эфир не подтверждён.',trackUploadRefreshUnconfirmed:'Получено подтверждение загрузки аудио, но этот файл не подтверждён в обновлённой библиотеке. Проверьте библиотеку перед новой попыткой. Эфир не подтверждён.'});
Object.assign(dict.tg,{trackUploadUnknown:'Боркунии аудио тасдиқ нашуд. Пеш аз кӯшиши нав китобхонаро санҷед. Такрори худкор нест.',trackUploadSaved:'Боркунии аудио дар китобхонаи навшуда тасдиқ шуд. Пахш тасдиқ нашудааст.',trackUploadRefreshUnconfirmed:'Посухи боркунии аудио расид, аммо ҳамин файл дар китобхонаи навшуда тасдиқ нашуд. Пеш аз кӯшиши нав китобхонаро санҷед. Пахш тасдиқ нашудааст.'});
// The file selection belongs to the connection, company, role and track that opened it.
function uploadScopeCurrent(ticket){
 return uploadContextCurrent(ticket)&&state.tracks.some(t=>t.id===ticket.trackId&&(t.companyId||t.company_id)===ticket.company);
}
function uploadContextCurrent(ticket){
 return remoteScopeCurrent(ticket)&&['platform_admin','company_admin','editor'].includes(ticket.role)&&loadedRemoteCompanyId===ticket.company;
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
 let receiptConfirmed=false;
 try{
  const extension=file.name.split('.').pop().toLowerCase();
  const response=await fetch(apiBase()+'/api/v1/admin/tracks/'+encodeURIComponent(ticket.trackId)+'/audio',{
   method:'POST',cache:'no-store',redirect:'error',headers:{authorization:'Bearer '+ticket.connection.token,'x-company-id':ticket.company,'content-type':file.type||'application/octet-stream','x-audio-filename':'track.'+extension},
   body:file,signal:AbortSignal.timeout(300000)});
  const payload=await response.json().catch(()=>({}));
  if(!remoteScopeCurrent(ticket))return;
  if(response.status===401||response.status===403){accessDenied();return;}
  if(!uploadContextCurrent(ticket))return;
  // The server can commit audio before an audit/response failure; even a
  // non-2xx is not proof that the upload did not happen. Never suggest a retry.
  if(!response.ok){toast(tr('trackUploadUnknown'));return;}
  // A 2xx alone is not a receipt. The upload endpoint returns the updated
  // scoped row and an explicit eligibility report; neither proves broadcast.
  const receipt=payload?.track;
  const receiptFields=['id','company_id','is_active','has_audio_file','audio_file_path'];
  if(response.status!==200||response.redirected===true||!receipt||!receiptFields.every(k=>Object.hasOwn(receipt,k))||
     receipt.id!==ticket.trackId||receipt.company_id!==ticket.company||receipt.is_active!==true||receipt.has_audio_file!==true||
     typeof receipt.audio_file_path!=='string'||!/^uploads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.mp3$/.test(receipt.audio_file_path)||
     !Object.hasOwn(payload,'broadcast_eligible')||typeof payload.broadcast_eligible!=='boolean'){
   toast(tr('trackUploadUnknown'));return;
  }
  receiptConfirmed=true;
  const refreshed=await refreshRemote();
  // Scope retirement and removal from a fresh library are different. A
  // current operator still needs the known receipt / unconfirmed-row notice.
  if(!uploadContextCurrent(ticket))return;
  const rows=state.tracks.filter(t=>t.id===ticket.trackId);
  const matched=refreshed&&rows.length===1&&rows[0].company_id===ticket.company&&rows[0].is_active===true&&
   rows[0].has_audio_file===true&&rows[0].audio_file_path===receipt.audio_file_path;
  toast(tr(matched?'trackUploadSaved':'trackUploadRefreshUnconfirmed'));
 }catch(error){if(uploadContextCurrent(ticket))toast(tr(receiptConfirmed?'trackUploadRefreshUnconfirmed':'trackUploadUnknown'));}
}

function openLoginDialog(){
 const dialog=$('apiLoginDialog');if(!dialog||loginDialogIsOpen())return;
 // A native close event can be queued behind a fresh open. Retire any old
 // attempt now, before its response can establish a session in the new dialog.
 if(pendingLogin)cancelLogin();else{resetLoginNotice();$('apiLoginPassword').value='';}
 if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
 if(loginDialogIsOpen()&&$('apiLoginDialog')===dialog){try{$('apiLoginEmail').focus({preventScroll:true});}catch{}}
}
 $('apiLoginForm').addEventListener('submit',e=>{e.preventDefault();connect($('apiLoginEmail').value.trim(),$('apiLoginPassword').value);});
 $('apiLoginCancel').addEventListener('click',cancelLogin);
 $('apiLoginDialog').addEventListener('click',e=>{if(e.target===$('apiLoginDialog'))cancelLogin();});
 $('apiLoginDialog').addEventListener('cancel',e=>{e.preventDefault();cancelLogin();});
 $('apiLoginDialog').addEventListener('close',handleLoginDialogClose);
 $('apiConnect').addEventListener('click',()=>remote?disconnect():openLoginDialog());
window.setInterval(()=>{if(remote&&activePage==='analytics'&&!document.hidden)refreshAnalytics();},15000);window.setInterval(()=>{if(remote&&!document.hidden&&(activePage==='overview'||activePage==='stations'))refreshStations();},15000);window.setInterval(()=>{if(remote&&!document.hidden&&activePage==='overview')refreshHealth();},15000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&remote){if(activePage==='analytics')refreshAnalytics();if(activePage==='overview'||activePage==='stations')refreshStations();if(activePage==='overview')refreshHealth();}});
window.addEventListener('storage',e=>{if(e.key===KEY&&!remote){state=loadLocal();render();}});
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
render();navigate('overview');if(remote){$('apiConnect').textContent='Disconnect API';$('modeLabel').textContent='CONNECTING API';$('modeLabel').classList.remove('connected');updateModeLabels();$('companySelect').value=remote.companies?.[0]?.id||'';refreshRemote();}
})();