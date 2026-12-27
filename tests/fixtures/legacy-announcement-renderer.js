  let announcementListMarkup='',announcementListCompany='';
  async function loadAnnouncements(){
    const requestSequence=++announcementRequestSequence;
    const companySlug=selected?.company_slug||selected?.companySlug||'';
    const companyId=selected?.companyId||selected?.company_id||'';
    const list=$('messageList'), section=$('publicAnnouncements');
    if(!companySlug){
      announcementListMarkup='';announcementListCompany='';
      section.classList.add('hidden');
      $('messageList').innerHTML='';
      return;
    }
    if(companySlug!==announcementListCompany){
      if(announcementListMarkup)list.innerHTML='';
      announcementListMarkup='';announcementListCompany=companySlug;
      section.classList.add('hidden');
    }
    let announcements=[],apiAvailable=false;
    try{
      const response=await fetch('/api/v1/public/announcements?limit=30&company_slug='+encodeURIComponent(companySlug),{
        headers:{accept:'application/json'},
        signal:AbortSignal.timeout(10000)
      });
      if(response.ok){
        const data=await response.json();
        if(Array.isArray(data.announcements)){announcements=data.announcements;apiAvailable=true;}
      }else await cancelResponseBody(response);
    }catch{}
    if(!apiAvailable){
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
    if(apiAvailable&&wantsPlayback&&announcementSessionStartedAt!==null&&autoAnnouncementsEnabled()){
      const seenIds=new Set([...announcementPlayedIds,...announcementQueuedIds]);
      const candidates=selectAnnouncementCandidates(announcements,{language:lang,sessionStartedAt:announcementSessionStartedAt,now:Date.now(),seenIds,limit:20});
      for(const item of candidates){announcementQueue.push({...item,attempts:0,retryAt:0,retrying:false});announcementQueuedIds.add(item.id);}
      void playNextAnnouncement();
    }
    const markup=announcements.slice(0,8).map(a=>{
        const audioLanguages=Array.isArray(a.audio_languages)?a.audio_languages:[];
        const audio=audioLanguages.includes(lang)&&a.id?'<audio controls preload="none" aria-label="'+escape(tx('listenAudio'))+'" src="/api/v1/public/announcements/'+encodeURIComponent(a.id)+'/audio/'+lang+'"></audio>':'';
        return '<article class="message-card"><strong>'+escape(a['title_'+lang]||a.title_en||a.title_ru||a.title_tg)+'</strong><p>'+escape(a['body_'+lang]||a.body_en||a.body_ru||a.body_tg)+'</p><small>'+escape(a.company_name||'')+'</small>'+audio+'</article>';
    }).join('');
    // An identical refresh must not replace a manually playing audio control.
    if(markup!==announcementListMarkup){
      list.innerHTML=markup;announcementListMarkup=markup;
    }
    section.classList[markup?'remove':'add']('hidden');
  }
