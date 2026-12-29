"""Native DOM + synthetic volume capability adapter. No native play or media bytes."""
import argparse, functools, hashlib, http.server, shutil, tempfile, threading
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlsplit
from listener_browser_acceptance import CatalogHandler, Driver, TG, wait_for, verify

class MixHandler(CatalogHandler):
    def do_GET(self):
        path=urlsplit(self.path).path
        if path=="/api/v1/public/announcements":
            self.server.requests.append(path)
            self.send_json({"announcements":[{"id":"synthetic-mix","company_slug":"road","company_name":"Synthetic company","status":"published",
                "title_en":"Manual bulletin","body_en":"Synthetic text only","audio_languages":["en"],"published_at":datetime.now(timezone.utc).isoformat(),"expires_at":getattr(self.server,"expiry",None)}]})
        else:
            super().do_GET()

def blob(p):
    b=p.read_bytes();return hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()

def run(root):
    with tempfile.TemporaryDirectory(prefix="wayline-mix-native-") as temporary:
        work=Path(temporary);(work/"downloads").mkdir()
        shutil.copytree(root/"apps"/"web",work/"site")
        assert blob(work/"site/index.html")=="f117e1ccf9c54936e8706190bbb52583594e515c"
        assert blob(work/"site/js/player.js")=="8155fbda6efa2eca37098a7f33a6802f3cac6e7d"
        server=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(MixHandler,directory=work/"site"))
        server.stations=[{**TG,"stream_url":"/stream/synthetic-mix","is_live":True}];server.requests=[];server.announcement_queries=[]
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start();driver=None
        try:
            driver=Driver(work)
            driver.call("POST","/goog/cdp/execute",{"cmd":"Network.enable","params":{}})
            driver.call("POST","/goog/cdp/execute",{"cmd":"Network.setBlockedURLs","params":{"urls":["*fonts.googleapis.com*","*fonts.gstatic.com*","*/stream/*","*/audio/*"]}})
            driver.call("POST","/goog/cdp/execute",{"cmd":"Page.addScriptToEvaluateOnNewDocument","params":{"source":"""
                const state=new WeakMap(),mode=new URLSearchParams(location.search).get('mode');
                window.fixtureMix={radio:0,announcement:0,writes:0,volume:0.84};
                if(mode==='reconnect-confirm'||mode==='pending-reselect'){
                  const nativeSet=window.setTimeout.bind(window),nativeClear=window.clearTimeout.bind(window),retries=new Map();let next=0;
                  fixtureMix.retryDelays=[];fixtureMix.ended=false;
                  window.setTimeout=(fn,delay,...args)=>{
                    if(typeof fn==='function'&&delay>=500&&delay<=60000){
                      const id=--next;retries.set(id,()=>fn(...args));fixtureMix.retryDelays.push(delay);return id;
                    }
                    return nativeSet(fn,delay,...args);
                  };
                  window.clearTimeout=id=>{if(retries.has(id))retries.delete(id);else nativeClear(id);};
                  window.fixtureRunRetry=()=>{
                    const entry=retries.entries().next().value;if(!entry)throw Error('No synthetic retry');
                    retries.delete(entry[0]);return entry[1]();
                  };
                  window.fixturePendingRetries=()=>retries.size;
                }
                if(mode==='metadata-locale'){
                  // Inert, page-local metadata sink: no platform Media Session
                  // publication or lock-screen/device integration.
                  Object.defineProperty(navigator,'mediaSession',{configurable:true,value:{
                    metadata:null,playbackState:'none',handlers:{},setActionHandler(name,fn){this.handlers[name]=fn;}
                  }});
                  window.MediaMetadata=class {constructor(data){Object.assign(this,data);}};
                }
                const prototype=HTMLMediaElement.prototype;
                Object.defineProperties(prototype,{
                  paused:{configurable:true,get(){return !state.get(this)}},
                  readyState:{configurable:true,get(){return state.get(this)?(this.id==='announcementAudio'&&Number.isInteger(fixtureMix.announcementReady)?fixtureMix.announcementReady:4):0}},
                  ended:{configurable:true,get(){return mode==='reconnect-confirm'&&this.id==='radioAudio'&&fixtureMix.ended===true}},
                  error:{configurable:true,get(){return mode==='reconnect-confirm'&&this.id==='radioAudio'&&fixtureMix.radioError?{code:2}:null}},
                  volume:{configurable:true,get(){return this.id==='radioAudio'?window.fixtureMix.volume:1},set(v){
                    if(this.id!=='radioAudio')return;
                    window.fixtureMix.writes++;
                    if(mode==='ignore')return;
                    if(mode==='wrong'&&v===0.22){window.fixtureMix.volume=0.31;return}
                    window.fixtureMix.volume=v;
                  }}
                });
                prototype.load=function(){state.set(this,false);if(mode==='reconnect-confirm'&&this.id==='radioAudio')fixtureMix.radioError=false};
                prototype.pause=function(){state.set(this,false)};
                prototype.play=function(){
                  if(this.id==='radioAudio'){
                    window.fixtureMix.radio++;
                    if(mode==='reconnect-confirm'){
                      if(fixtureMix.radio<=3)return Promise.reject(new DOMException('Synthetic network failure','NetworkError'));
                      fixtureMix.ended=false;state.set(this,true);
                      this.dispatchEvent(new Event('playing'));
                      return Promise.resolve();
                    }
                    if(mode==='pending-reselect')return new Promise(resolve=>{
                      window.fixtureResolveRadio=()=>{state.set(this,true);resolve();};
                    });
                  }else window.fixtureMix.announcement++;
                  state.set(this,true);return Promise.resolve();
                };
                """}})
            origin=f"http://127.0.0.1:{server.server_port}"
            for mode in ("ignore","wrong"):
                driver.goto(origin+"/?mode="+mode)
                # Locale storage belongs only to this synthetic origin.
                driver.js("localStorage.setItem('wayline-announcement-autoplay','true');const a=document.querySelector('#announcementAutoPlay');a.checked=true;a.dispatchEvent(new Event('change'))")
                wait_for(lambda:driver.js("return document.querySelectorAll('.station-card').length===1 && !document.querySelector('#playButton').disabled"),"synthetic configured station")
                driver.click("#playButton")
                wait_for(lambda:driver.js("return document.querySelector('#playerMessage').textContent.includes('Automatic announcement audio is unavailable')"),"native DOM reports unsupported mix")
                verify(driver.js("return window.fixtureMix.radio===1&&window.fixtureMix.announcement===0&&window.fixtureMix.volume===0.84&&!document.querySelector('#radioAudio').paused&&!document.querySelector('#announcementAudio').getAttribute('src')"),"readback failure keeps selected radio, restores gain and prevents automatic audio: "+mode)
                verify(driver.js("return document.querySelector('#announcementAutoPlay').checked && !!document.querySelector('#messageList audio') && document.querySelector('#messageList').textContent.includes('Manual bulletin')"),"manual bulletin route and stored preference remain")
                # Current selection is already pressed: a deliberate repeat click
                # is not a station switch and must not reset ongoing playback.
                driver.js("""window.fixtureCurrentCard=document.querySelector('.station-card.selected');
                    window.fixtureCurrentManual=document.querySelector('#messageList audio');
                    window.fixtureCurrentSource=document.querySelector('#radioAudio').getAttribute('src');""")
                driver.click(".station-card.selected")
                verify(driver.js("""const c=document.querySelector('.station-card.selected'),a=document.querySelector('#radioAudio');
                    return c===window.fixtureCurrentCard&&document.activeElement===c&&c.getAttribute('aria-pressed')==='true'&&
                       document.querySelector('#messageList audio')===window.fixtureCurrentManual&&
                       a.getAttribute('src')===window.fixtureCurrentSource&&!a.paused&&fixtureMix.radio===1&&fixtureMix.announcement===0&&
                       fixtureMix.volume===0.84&&document.querySelector('#playerMessage').textContent.includes('Automatic announcement audio is unavailable');"""),
                    "current ordinary card retains actual focus, synthetic playback, manual control and mix state: "+mode)
                writes=driver.js("return window.fixtureMix.writes")
                driver.js("const a=document.querySelector('#announcementAutoPlay');a.checked=false;a.dispatchEvent(new Event('change'));a.checked=true;a.dispatchEvent(new Event('change'));document.dispatchEvent(new Event('visibilitychange'))")
                verify(driver.js("return window.fixtureMix.writes===arguments[0]&&window.fixtureMix.announcement===0",writes),"preference change cannot retry blocked mix")
                for lang,copy in [("ru","Автоматическое аудио"),("tg","Навозиши худкори")]:
                    driver.js("const el=document.querySelector('#languageSelect');el.value=arguments[0];el.dispatchEvent(new Event('change'))",lang)
                    wait_for(lambda:driver.js("return document.querySelector('#playerMessage').textContent.includes(arguments[0])",copy),"localized unavailable status "+lang)
                driver.js("const el=document.querySelector('#languageSelect');el.value='en';el.dispatchEvent(new Event('change'))")
                driver.click("#playButton")
                verify(driver.js("return document.querySelector('#radioAudio').paused&&window.fixtureMix.announcement===0"),"explicit Pause remains available")
            # Deliberate repeat of the exact current card during a synthetic
            # unresolved Play promise; no native playback or media request.
            driver.goto(origin+"/?mode=pending-reselect")
            driver.js("""const l=document.querySelector('#languageSelect');l.value='en';l.dispatchEvent(new Event('change'));
                       const a=document.querySelector('#announcementAutoPlay');a.checked=false;a.dispatchEvent(new Event('change'));""")
            wait_for(lambda:driver.js("return !document.querySelector('#playButton').disabled"),"pending fixture ready")
            driver.click("#playButton")
            wait_for(lambda:driver.js("return fixtureMix.radio===1 && !!window.fixtureResolveRadio && document.querySelector('#playerMessage').textContent==='BUFFERING RADIO'"),"synthetic unresolved play")
            driver.js("window.dispatchEvent(new Event('online'));window.dispatchEvent(new Event('online'))")
            verify(driver.js("return fixtureMix.radio===1&&fixturePendingRetries()===0&&fixtureMix.retryDelays.length===0&&document.querySelector('#playerMessage').textContent==='BUFFERING RADIO'"),"duplicate online preserves the exact unresolved synthetic Play without retry")
            driver.js("window.fixtureCurrentCard=document.querySelector('.station-card.selected');window.fixtureCurrentSource=document.querySelector('#radioAudio').getAttribute('src')")
            driver.click(".station-card.selected")
            verify(driver.js("""const c=document.querySelector('.station-card.selected'),p=document.querySelector('#playButton'),a=document.querySelector('#radioAudio');
                return c===window.fixtureCurrentCard&&document.activeElement===c&&c.getAttribute('aria-pressed')==='true'&&
                    p.getAttribute('aria-label')==='Pause radio'&&!p.disabled&&a.getAttribute('src')===window.fixtureCurrentSource&&
                    fixtureMix.radio===1&&document.querySelector('#playerMessage').textContent==='BUFFERING RADIO';"""),
                "same current card preserves explicitly pending intent and exact synthetic attempt")
            driver.js("window.fixtureResolveRadio();delete window.fixtureResolveRadio")
            wait_for(lambda:driver.js("return fixtureMix.radio===1 && !document.querySelector('#radioAudio').paused && document.querySelector('#playerMessage').textContent==='STREAM PLAYING'"),"original synthetic promise can confirm")
            driver.click("#playButton")
            verify(driver.js("return document.querySelector('#radioAudio').paused&&!document.querySelector('#radioAudio').getAttribute('src')&&fixtureMix.radio===1"),"explicit Pause still stops the current synthetic attempt")
            # Synthetic failed attempts and playing-before-fulfilment. Capture
            # only fake retry timers; no elapsed wait, real media or stream.
            driver.goto(origin+"/?mode=reconnect-confirm")
            driver.js("""const l=document.querySelector('#languageSelect');l.value='en';l.dispatchEvent(new Event('change'));
                const a=document.querySelector('#announcementAutoPlay');a.checked=false;a.dispatchEvent(new Event('change'));""")
            wait_for(lambda:driver.js("return !document.querySelector('#playButton').disabled"),"synthetic reconnect fixture ready")
            driver.click("#playButton")
            wait_for(lambda:driver.js("return fixtureMix.retryDelays.length===1 && fixturePendingRetries()===1"),"first synthetic retry")
            for expected in (2,3):
                driver.js("void fixtureRunRetry()")
                wait_for(lambda:driver.js("return fixtureMix.retryDelays.length===arguments[0] && fixturePendingRetries()===1",expected),"progressive synthetic failure")
                if expected==2:
                    driver.js("window.dispatchEvent(new Event('online'))")
                    verify(driver.js("return fixtureMix.retryDelays.length===2&&fixturePendingRetries()===1&&fixtureMix.radio===2"),"online event keeps already scheduled retry without another attempt")
            verify(driver.js("return fixtureMix.retryDelays.every((d,i)=>d>=500*2**i&&d<1000*2**i)"),"existing retry windows grow during failures despite duplicate online observation")
            driver.js("void fixtureRunRetry()")
            wait_for(lambda:driver.js("return fixtureMix.radio===4&&fixturePendingRetries()===0&&document.querySelector('#playerMessage').textContent==='STREAM PLAYING'"),"synthetic playing event precedes fulfilled successful retry")
            driver.js("window.fixtureHealthySource=document.querySelector('#radioAudio').getAttribute('src');window.dispatchEvent(new Event('online'))")
            verify(driver.js("return fixtureMix.radio===4&&fixtureMix.retryDelays.length===3&&fixturePendingRetries()===0&&!document.querySelector('#radioAudio').paused&&document.querySelector('#radioAudio').getAttribute('src')===fixtureHealthySource&&document.querySelector('#playerMessage').textContent==='STREAM PLAYING'"),"online event does not interrupt exact confirmed synthetic playback")
            driver.js("fixtureMix.ended=true;document.querySelector('#radioAudio').dispatchEvent(new Event('ended'))")
            verify(driver.js("return fixtureMix.radio===4&&fixtureMix.retryDelays.length===4&&fixtureMix.retryDelays[3]>=500&&fixtureMix.retryDelays[3]<1000&&fixturePendingRetries()===1"),"next interruption begins fresh retry window only after confirmed recovery")
            driver.click("#playButton")
            verify(driver.js("return fixturePendingRetries()===0&&fixtureMix.radio===4&&!document.querySelector('#radioAudio').getAttribute('src')"),"explicit Pause cancels the new synthetic retry")
            # A fresh managed catalog still reports live availability; the
            # injected local media error cannot establish a station outage.
            driver.click("#playButton")
            wait_for(lambda:driver.js("return fixtureMix.radio===5&&document.querySelector('#playerMessage').textContent==='STREAM PLAYING'"),"fresh confirmed synthetic radio attempt")
            driver.js("fixtureMix.radioError=true;document.querySelector('#radioAudio').dispatchEvent(new Event('error'))")
            for locale,chip in (("en","PLAYBACK INTERRUPTED"),("ru","ВОСПРОИЗВЕДЕНИЕ ПРЕРВАНО"),("tg","ПАХШ ҚАТЪ ШУД")):
                driver.js("const l=document.querySelector('#languageSelect');l.value=arguments[0];l.dispatchEvent(new Event('change'))",locale)
                verify(driver.js("return document.querySelector('#liveChip span').textContent===arguments[0]&&!document.querySelector('#liveChip').classList.contains('live')&&fixturePendingRetries()===1&&fixtureMix.radio===5&&!document.querySelector('#playButton').disabled",chip),"local media error is not a station outage: "+locale)
            driver.click("#playButton")
            verify(driver.js("return fixturePendingRetries()===0&&fixtureMix.radio===5&&!document.querySelector('#radioAudio').getAttribute('src')"),"explicit Pause cancels local-error retry")
            # Only the synthetic page-local metadata sink is observed.
            # No platform media-session or real play is invoked.
            driver.goto(origin+"/?mode=metadata-locale")
            driver.js("""const l=document.querySelector('#languageSelect');l.value='en';l.dispatchEvent(new Event('change'));
                const a=document.querySelector('#announcementAutoPlay');a.checked=true;a.dispatchEvent(new Event('change'));""")
            wait_for(lambda:driver.js("return !document.querySelector('#playButton').disabled"),"synthetic metadata fixture ready")
            driver.click("#playButton")
            wait_for(lambda:driver.js("return fixtureMix.announcement===1&&navigator.mediaSession.metadata?.album==='WAYLINE RADIO · Announcement'"),"one synthetic announcement with current metadata")
            # Exact synthetic current attempt can buffer after confirmed play;
            # actual DOM and inert metadata must stop advertising it as active.
            for event in ("waiting","stalled"):
                driver.js("fixtureMix.announcementReady=2;document.querySelector('#announcementAudio').dispatchEvent(new Event(arguments[0]))",event)
                verify(driver.js("return document.querySelector('#playerMessage').textContent==='Buffering company announcement'&&navigator.mediaSession.metadata?.album==='WAYLINE RADIO'&&fixtureMix.radio===1&&fixtureMix.announcement===1&&fixtureMix.volume===0.22&&!document.querySelector('#announcementAudio').paused"),"buffered synthetic announcement not advertised as active: "+event)
                if event == "waiting":
                    verify(driver.js("""const p=document.querySelector('#playButton'),a=document.querySelector('#announcementAudio');
                        p.focus();const name=p.getAttribute('aria-label'),icon=p.textContent;
                        const observer=new MutationObserver(()=>{});
                        observer.observe(p,{attributes:true,attributeFilter:['aria-label'],childList:true,subtree:true,characterData:true});
                        for(let i=0;i<6;i++)a.dispatchEvent(new Event('waiting'));
                        const records=observer.takeRecords();observer.disconnect();
                        return records.length===0&&document.activeElement===p&&p.getAttribute('aria-label')===name&&p.textContent===icon&&
                            document.querySelector('#playerMessage').textContent==='Buffering company announcement'&&fixtureMix.radio===1&&fixtureMix.announcement===1&&fixtureMix.volume===0.22;
                    """),"unchanged synthetic waiting updates do not rewrite focused Play/Pause control")
                driver.js("fixtureMix.announcementReady=3;document.querySelector('#announcementAudio').dispatchEvent(new Event('playing'))")
                verify(driver.js("return document.querySelector('#playerMessage').textContent==='Playing company announcement'&&navigator.mediaSession.metadata?.album==='WAYLINE RADIO · Announcement'&&fixtureMix.radio===1&&fixtureMix.announcement===1&&fixtureMix.volume===0.22"),"ready synthetic announcement projection restored without new playback: "+event)
            for lang,suffix in [("ru","Объявление"),("tg","Эълон"),("en","Announcement")]:
                driver.js("const l=document.querySelector('#languageSelect');l.value=arguments[0];l.dispatchEvent(new Event('change'))",lang)
                verify(driver.js("""const m=navigator.mediaSession.metadata;
                    return m?.album==='WAYLINE RADIO · '+arguments[0]&&m.title==='Manual bulletin'&&
                    m.artist===arguments[1]&&fixtureMix.radio===1&&fixtureMix.announcement===1&&navigator.mediaSession.playbackState==='playing';""",suffix,TG["company_name"]),"synthetic metadata follows interface locale with fallback announcement title: "+lang)
            driver.js("const a=document.querySelector('#announcementAutoPlay');a.checked=false;a.dispatchEvent(new Event('change'))")
            verify(driver.js("""const m=navigator.mediaSession.metadata;return m?.album==='WAYLINE RADIO'&&m.title===arguments[0]&&
                fixtureMix.radio===1&&fixtureMix.announcement===1&&!document.querySelector('#radioAudio').paused;""",TG["name"]),"retired announcement restores ordinary station metadata without new synthetic play")
            driver.click("#playButton")
            # Captured synthetic action functions are not originating OS events.
            driver.js("window.retiredActions={...navigator.mediaSession.handlers};window.dispatchEvent(new Event('pagehide'));retiredActions.play()")
            verify(driver.js("return navigator.mediaSession.handlers.play===null&&!document.querySelector('#radioAudio').getAttribute('src')&&fixtureMix.radio===1"),"page retirement rejects old captured play without binding a source")
            driver.js("window.dispatchEvent(new Event('pageshow'));window.retiredActions.play()")
            verify(driver.js("return typeof navigator.mediaSession.handlers.play==='function'&&navigator.mediaSession.handlers.play!==retiredActions.play&&fixtureMix.radio===1"),"restored page has fresh action and no autoplay")
            driver.js("navigator.mediaSession.handlers.play();retiredActions.pause()")
            wait_for(lambda:driver.js("return fixtureMix.radio===2&&!document.querySelector('#radioAudio').paused"),"current synthetic action plays, retired pause cannot cancel")
            driver.js("navigator.mediaSession.handlers.pause()")
            verify(driver.js("return document.querySelector('#radioAudio').paused&&!document.querySelector('#radioAudio').getAttribute('src')"),"current synthetic pause retains existing stop path")
            # Reject only the inert metadata surface while keeping the
            # fake playbackState sink writable; real media remains blocked.
            for reject in ("constructor","setter"):
                prior=driver.js("""const s=navigator.mediaSession;
                    window.fixtureMetadataCtor=window.MediaMetadata;
                    window.fixtureMetadataDescriptor=Object.getOwnPropertyDescriptor(s,'metadata');
                    if(arguments[0]==='constructor')window.MediaMetadata=class {constructor(){throw Error('Synthetic metadata rejection')}};
                    else Object.defineProperty(s,'metadata',{configurable:true,get(){return fixtureMetadataDescriptor.value},
                        set(){throw Error('Synthetic metadata rejection')}});
                    return fixtureMix.radio;""",reject)
                try:
                    driver.js("navigator.mediaSession.handlers.play()")
                    wait_for(lambda:driver.js("return fixtureMix.radio===arguments[0]&&!document.querySelector('#radioAudio').paused",prior+1),"synthetic play while metadata rejects")
                    verify(driver.js("return navigator.mediaSession.playbackState==='playing'"),"declared state survives metadata "+reject+" rejection")
                    driver.js("navigator.mediaSession.handlers.pause()")
                    verify(driver.js("return navigator.mediaSession.playbackState==='paused'&&fixtureMix.radio===arguments[0]&&document.querySelector('#radioAudio').paused&&!document.querySelector('#radioAudio').getAttribute('src')",prior+1),
                           "explicit pause state survives metadata "+reject+" rejection")
                finally:
                    driver.js("""window.MediaMetadata=fixtureMetadataCtor;
                        Object.defineProperty(navigator.mediaSession,'metadata',fixtureMetadataDescriptor);""")
            # Synthetic clock advances to the exact queued expiry, with no
            # media transport or actual wait until the future deadline.
            server.expiry=(datetime.now(timezone.utc)+timedelta(minutes=5)).isoformat(timespec="milliseconds").replace("+00:00","Z")
            driver.goto(origin+"/?mode=expiry")
            driver.js("localStorage.setItem('wayline-announcement-autoplay','true');const a=document.querySelector('#announcementAutoPlay');a.checked=true;a.dispatchEvent(new Event('change'))")
            wait_for(lambda:driver.js("return document.querySelectorAll('.station-card').length===1 && !document.querySelector('#playButton').disabled"),"synthetic expiry station")
            driver.click("#playButton")
            wait_for(lambda:driver.js("return fixtureMix.announcement===1 && !document.querySelector('#announcementAudio').paused"),"one synthetic announcement attempt before deadline")
            driver.js("""const a=document.querySelector('#announcementAutoPlay');a.checked=false;a.dispatchEvent(new Event('change'));
                window.fixtureOriginalNow=Date.now;const deadline=Date.parse(arguments[0]);Date.now=()=>deadline;""",server.expiry)
            try:
                driver.js("const a=document.querySelector('#announcementAutoPlay');a.checked=true;a.dispatchEvent(new Event('change'))")
                verify(driver.js("""return fixtureMix.announcement===1&&fixtureMix.radio===1&&fixtureMix.volume===0.84&&
                  document.querySelector('#announcementAudio').paused&&!document.querySelector('#announcementAudio').getAttribute('src')&&
                  !document.querySelector('#radioAudio').paused;"""),"explicit resume at exact expiry discards queued audio and restores radio gain")
            finally:
                driver.js("Date.now=fixtureOriginalNow;delete window.fixtureOriginalNow;")
            driver.click("#playButton")
            # Actual DOM projection with the existing synthetic media adapter only.
            # No native play, stream response, audio data, or real station is used.
            managed={**TG,"stream_url":"/stream/synthetic-mix","is_live":True}
            server.stations=[managed];server.catalog_fail=False
            driver.goto(origin+"/?mode=managed-wait")
            driver.js("""const l=document.querySelector('#languageSelect');l.value='en';l.dispatchEvent(new Event('change'));
                const a=document.querySelector('#announcementAutoPlay');a.checked=false;a.dispatchEvent(new Event('change'));""")
            wait_for(lambda:driver.js("return !document.querySelector('#playButton').disabled && document.querySelector('#playerMessage').textContent==='STREAM READY'"),"configured managed status")
            driver.click("#playButton")
            wait_for(lambda:driver.js("return fixtureMix.radio===1 && document.querySelector('#playerMessage').textContent==='STREAM PLAYING'"),"synthetic initial playback")
            server.stations=[{**managed,"is_live":False}]
            driver.js("document.dispatchEvent(new Event('visibilitychange'))")
            wait_for(lambda:driver.js("return document.querySelector('#playerMessage').textContent.includes('reports no live stream')"),"known absent live report")
            known={"en":("reports no live stream","NO LIVE STREAM REPORTED","Pause radio"),"ru":("сообщает, что эфира нет","СООБЩАЕТСЯ: ЭФИРА НЕТ","Пауза"),"tg":("хабар медиҳад, ки пахши зинда нест","ГУЗОРИШ: ПАХШ НЕСТ","Таваққуф")}
            unknown={"en":("Live availability is unknown","LIVE AVAILABILITY UNKNOWN"),"ru":("Доступность эфира неизвестна","ДОСТУПНОСТЬ ЭФИРА НЕИЗВЕСТНА"),"tg":("Дастрасии пахши зинда номаълум аст","ДАСТРАСИИ ПАХШ НОМАЪЛУМ АСТ")}
            for lang,(copy,chip,pause) in known.items():
                driver.js("const l=document.querySelector('#languageSelect');l.value=arguments[0];l.dispatchEvent(new Event('change'))",lang)
                verify(driver.js("""const a=document.querySelector('#radioAudio'),p=document.querySelector('#playButton'),c=document.querySelector('#liveChip');
                    return document.querySelector('#playerMessage').textContent.includes(arguments[0])&&c.querySelector('span').textContent===arguments[1]&&
                    !c.classList.contains('live')&&p.getAttribute('aria-label')===arguments[2]&&!p.disabled&&a.paused&&!a.getAttribute('src')&&fixtureMix.radio===1;""",copy,chip,pause),"known unavailable, cancelable intent and no synthetic retry: "+lang)
            server.catalog_fail=True
            driver.js("document.dispatchEvent(new Event('visibilitychange'))")
            wait_for(lambda:driver.js("return document.querySelector('#playerMessage').textContent.includes(arguments[0])",unknown["tg"][0]),"failed catalog changes report to unknown")
            for lang,(copy,chip) in unknown.items():
                driver.js("const l=document.querySelector('#languageSelect');l.value=arguments[0];l.dispatchEvent(new Event('change'))",lang)
                verify(driver.js("""return document.querySelector('#playerMessage').textContent.includes(arguments[0])&&
                    document.querySelector('#liveChip span').textContent===arguments[1]&&!document.querySelector('#playButton').disabled&&
                    !document.querySelector('#radioAudio').getAttribute('src')&&fixtureMix.radio===1;""",copy,chip),"unverified waiting state: "+lang)
            server.catalog_fail=False;server.stations=[{k:v for k,v in managed.items() if k!="is_live"}]
            driver.js("document.dispatchEvent(new Event('visibilitychange'))")
            wait_for(lambda:driver.js("return document.querySelector('#stationCatalogStatus').textContent==='' && document.querySelector('#playerMessage').textContent.includes(arguments[0])",unknown["tg"][0]),"fresh missing live Boolean stays unknown")
            driver.click("#playButton")
            verify(driver.js("return document.querySelector('#playButton').disabled&&fixtureMix.radio===1&&!document.querySelector('#radioAudio').getAttribute('src')"),"explicit cancel while no live evidence")
            driver.js("const l=document.querySelector('#languageSelect');l.value='en';l.dispatchEvent(new Event('change'))")
            server.stations=[managed]
            driver.js("document.dispatchEvent(new Event('visibilitychange'))")
            wait_for(lambda:driver.js("return document.querySelector('#playerMessage').textContent==='STREAM READY' && !document.querySelector('#playButton').disabled"),"station returns after intent canceled")
            verify(driver.js("return fixtureMix.radio===1&&document.querySelector('#radioAudio').paused&&!document.querySelector('#radioAudio').getAttribute('src')"),"no automatic playback after explicit cancel")
            verify(not any("/stream/" in p or "/audio/" in p for p in server.requests),"zero real media requests")
        finally:
            if driver:driver.close()
            server.shutdown();server.server_close();thread.join(timeout=2)

if __name__=="__main__":
    parser=argparse.ArgumentParser();parser.add_argument("root",type=Path);run(parser.parse_args().root)
