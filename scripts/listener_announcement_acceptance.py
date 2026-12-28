"""Native DOM language-of-parts acceptance; only synthetic text, no media or live requests."""
import argparse
import functools
import hashlib
import http.server
import json
from pathlib import Path
import shutil
import tempfile
import threading
from urllib.parse import urlsplit, parse_qs
from listener_browser_acceptance import CatalogHandler, Driver, TG, EN, wait_for, verify

ROOT = Path(__file__).resolve().parent
ROW = {"id": "lang-fixture", "company_name": "Synthetic company", "company_slug":"road",
       "title_en": "Synthetic <title>", "body_ru": "Синтетический текст",
       "audio_languages": ["tg"]}
EMPTY = {"id": "empty-fixture", "company_name": "Synthetic company", "company_slug":"road",
         "title_en": "", "body_ru": "", "audio_languages": []}
OTHER = {"id":"other-fixture", "company_slug":"alpha-co", "title_en":"Other company", "body_en":"Private scope fixture",
         "audio_languages":[]}
MISSING = {"id":"missing-fixture","title_en":"Missing scope","audio_languages":["tg"]}
CONFLICT = {"id":"conflict-fixture","company_slug":"road","companySlug":"alpha-co", "title_en":"Conflicting scope","audio_languages":["tg"]}
ID_CONFLICT = {"id":"conflicting-id","company_slug":"road","company_id":"a","companyId":"b","title_en":"Conflicting database evidence","audio_languages":["tg"]}
LABEL = {"tg":"Гӯш кардани эълон", "ru":"Прослушать объявление", "en":"Listen to announcement"}


class AnnouncementHandler(CatalogHandler):
    def do_GET(self):
        url = urlsplit(self.path)
        if url.path == "/api/v1/public/announcements":
            slug = parse_qs(url.query).get("company_slug", [""])[0]
            self.server.requests.append(url.path)
            self.server.announcement_queries.append(slug)
            self.send_json({"announcements": {"road":self.server.road_rows,"alpha-co":[ROW,OTHER,MISSING]}.get(slug,[])})
        else:
            super().do_GET()


def git_blob(path):
    data = path.read_bytes()
    return hashlib.sha1(b"blob "+str(len(data)).encode()+b"\0"+data).hexdigest()


def set_language(driver, lang):
    before=driver.js("return window.fixtureReads")
    driver.js("const e=document.querySelector('#languageSelect');e.value=arguments[0];e.dispatchEvent(new Event('change',{bubbles:true}));",lang)
    wait_for(lambda:driver.js("return document.documentElement.lang") == lang,"locale")
    wait_for(lambda:driver.js("return window.fixtureReads")>before,"localized announcement response")


def snap(driver):
    return driver.js("""return [...document.querySelectorAll('#messageList article')].map(card=>{
        let title=card.querySelector('strong'),body=card.querySelector('p'),media=card.querySelector('audio');
        return {title:title.textContent,titleLang:title.getAttribute('lang'),
          body:body.textContent,bodyLang:body.getAttribute('lang'),
          audio:!!media,label:media?.getAttribute('aria-label')??null,
          source:media?.getAttribute('src')??null,paused:media?.paused??true,
          injected:!!card.querySelector('title,img,script')};});""")


def check(driver, server, origin):
    driver.call("POST","/goog/cdp/execute",{"cmd":"Network.enable","params":{}})
    driver.call("POST","/goog/cdp/execute",{"cmd":"Network.setBlockedURLs",
        "params":{"urls":["*fonts.googleapis.com*","*fonts.gstatic.com*","*/stream/*","*/audio/*"]}})
    # Observe actual fetch JSON completion; do not alter returned data. Any
    # attempt to call native play is a failure, rather than synthesize audio.
    driver.call("POST","/goog/cdp/execute",{"cmd":"Page.addScriptToEvaluateOnNewDocument","params":{"source":"""
      window.fixtureReads=0; window.fixtureMediaAttempts=0;
      const original=window.fetch;
      window.fetch=async function(...args){
        const response=await original.apply(this,args);
        if(String(args[0]).startsWith('/api/v1/public/announcements?')){
          const json=response.json.bind(response);
          response.json=async()=>{const data=await json();setTimeout(()=>window.fixtureReads++,0);return data};
        }
        return response;
      };
      HTMLMediaElement.prototype.play=function(){window.fixtureMediaAttempts++;const key='wayline-fixture-media-attempts';sessionStorage.setItem(key,String(Number(sessionStorage.getItem(key)||'0')+1));return Promise.reject(new DOMException('Media not allowed in fixture','NotAllowedError'))};
    """}})
    driver.goto(origin+"/")
    wait_for(lambda:driver.js("return document.querySelectorAll('.station-card').length===2"),"catalog")
    set_language(driver,"tg")
    wait_for(lambda:len(snap(driver))==2 and snap(driver)[0]["label"]==LABEL["tg"],"TG announcement response")
    first,empty=snap(driver)
    verify(first=={"title":ROW["title_en"],"titleLang":"en","body":ROW["body_ru"],"bodyLang":"ru",
       "audio":True,"label":LABEL["tg"],"source":"/api/v1/public/announcements/lang-fixture/audio/tg",
       "paused":True,"injected":False},"actual mixed-language DOM and selected audio control, paused; foreign/missing/conflicting rows excluded")
    verify(empty["titleLang"] is None and empty["bodyLang"] is None and not empty["audio"],"empty fields have no fabricated language")
    driver.js("""window.fixtureAudio=document.querySelector('#messageList audio');
      window.fixtureCard=document.querySelector('#messageList article');
      document.querySelector('#stationSearch').focus();""")
    before=driver.js("return window.fixtureReads")
    driver.js("document.dispatchEvent(new Event('visibilitychange'))")
    wait_for(lambda:driver.js("return window.fixtureReads")>before,"actual repeated announcement response")
    verify(driver.js("""return window.fixtureAudio===document.querySelector('#messageList audio')&&
      window.fixtureCard===document.querySelector('#messageList article')&&document.activeElement.id==='stationSearch'"""),
      "identical refresh retains native element identity and outside keyboard focus")
    # A second bulletin changes without touching the current manual control.
    # Focus the actual native audio element only; playback remains forbidden.
    driver.js("window.fixtureAudio.tabIndex=0;window.fixtureAudio.focus()")
    verify(driver.js("return document.activeElement===window.fixtureAudio"),"manual audio keyboard focus")
    server.road_rows=[ROW,OTHER,MISSING,CONFLICT,ID_CONFLICT,{**EMPTY,"title_en":"Unrelated update"}]
    before=driver.js("return window.fixtureReads")
    driver.js("document.dispatchEvent(new Event('visibilitychange'))")
    wait_for(lambda:driver.js("return window.fixtureReads")>before and len(snap(driver))==2 and snap(driver)[1]["title"]=="Unrelated update","second bulletin updated")
    verify(driver.js("""return window.fixtureAudio===document.querySelector('#messageList audio')&&
       window.fixtureCard===document.querySelector('#messageList article')&&document.activeElement===window.fixtureAudio&&window.fixtureAudio.paused"""),
       "unchanged manual control/card and keyboard focus retained despite unrelated change")
    # A material change to the same ID must retire the former control.
    server.road_rows=[{**ROW,"title_en":"Changed first"},EMPTY]
    before=driver.js("return window.fixtureReads")
    driver.js("document.dispatchEvent(new Event('visibilitychange'))")
    wait_for(lambda:driver.js("return window.fixtureReads")>before and snap(driver)[0]["title"]=="Changed first","changed first bulletin")
    verify(driver.js("""return !window.fixtureAudio.isConnected&&window.fixtureAudio.paused&&
       !window.fixtureAudio.hasAttribute('src')&&window.fixtureAudio!==document.querySelector('#messageList audio')"""),
       "changed manual control explicitly detached before replacement")
    server.road_rows=[ROW,ROW,EMPTY]
    before=driver.js("return window.fixtureReads")
    driver.js("document.dispatchEvent(new Event('visibilitychange'))")
    wait_for(lambda:driver.js("return window.fixtureReads")>before and len(snap(driver))==3 and not any(x["audio"] for x in snap(driver)),"duplicate IDs suppress ambiguous manual controls")
    server.road_rows=[ROW,OTHER,MISSING,CONFLICT,ID_CONFLICT,EMPTY]
    before=driver.js("return window.fixtureReads")
    driver.js("document.dispatchEvent(new Event('visibilitychange'))")
    wait_for(lambda:driver.js("return window.fixtureReads")>before and len(snap(driver))==2 and snap(driver)[0]["audio"],"restore fixture")
    # Synthetic page transition events exercise the actual lifecycle handlers;
    # this is not a claim of native back/forward-cache admission.
    driver.js("window.fixtureBeforeHide=document.querySelector('#messageList audio');window.dispatchEvent(new Event('pagehide'))")
    verify(driver.js("""return !window.fixtureBeforeHide.isConnected&&window.fixtureBeforeHide.paused&&
        !window.fixtureBeforeHide.hasAttribute('src')&&!document.querySelector('#messageList audio')"""),
        "pagehide synchronously retires explicit manual control")
    before=driver.js("return window.fixtureReads")
    driver.js("window.dispatchEvent(new Event('pageshow'))")
    wait_for(lambda:driver.js("return window.fixtureReads")>before and len(snap(driver))==2 and snap(driver)[0]["audio"],"restored manual feed")
    verify(driver.js("return window.fixtureBeforeHide!==document.querySelector('#messageList audio')&&window.fixtureMediaAttempts===0"),
        "pageshow restores idle new manual control without play")
    for lang in ("ru","en"):
        set_language(driver,lang)
        wait_for(lambda:len(snap(driver))==2 and not snap(driver)[0]["audio"],"nonselected audio removed")
        got=snap(driver)[0]
        verify(got["titleLang"]=="en" and got["bodyLang"]=="ru" and got["title"]==ROW["title_en"] and not got["injected"],
          "fallback text retains actual language in "+lang)
    set_language(driver,"tg")
    wait_for(lambda:len(snap(driver))==2 and snap(driver)[0]["audio"],"TG audio returns only when selected")
    # Select the second station through actual DOM, not an internal app function.
    driver.click('.station-card[data-slug="alpha"]')
    wait_for(lambda:len(snap(driver))==1 and snap(driver)[0]["title"]==OTHER["title_en"],"company switches")
    verify("road" in server.announcement_queries and "alpha-co" in server.announcement_queries,"company queries scoped")
    # Deliberate changes remain effective in this session if browser storage
    # denies only the preference write; do not claim the setting was saved.
    set_language(driver,"en")
    initial=driver.js("""const key='wayline-announcement-autoplay', box=document.querySelector('#announcementAutoPlay');
      const prior=localStorage.getItem(key), descriptor=Object.getOwnPropertyDescriptor(Storage.prototype,'setItem');
      window.fixturePreferenceDescriptor=descriptor;
      Object.defineProperty(Storage.prototype,'setItem',{...descriptor,value:function(k,v){
        if(this===localStorage&&String(k)===key)throw new DOMException('Synthetic denied write','QuotaExceededError');
        return descriptor.value.apply(this,[k,v]);}});
      return {checked:box.checked,raw:prior};""")
    warnings={"en":"Could not save this change. Check this setting when you reopen the listener.",
              "ru":"Не удалось сохранить изменение. Проверьте эту настройку при повторном открытии плеера.",
              "tg":"Ин тағйирот захира нашуд. Ҳангоми боз кардани радио ин танзимро санҷед."}
    def preference():
        return driver.js("""const box=document.querySelector('#announcementAutoPlay'), status=document.querySelector('#announcementPreferenceStatus');
          return {checked:box.checked,raw:localStorage.getItem('wayline-announcement-autoplay'),text:status.textContent,
            marker:status.getAttribute('data-i18n'),described:box.getAttribute('aria-describedby'),
            role:status.getAttribute('role'),live:status.getAttribute('aria-live'),atomic:status.getAttribute('aria-atomic')};""")
    try:
        for checked in (not initial["checked"],initial["checked"]):
            driver.click("#announcementAutoPlay")
            got=preference()
            verify(got=={"checked":checked,"raw":initial["raw"],"text":warnings["en"],"marker":"announcementPreferenceUnsaved",
                "described":"announcementPreferenceStatus","role":"status","live":"polite","atomic":"true"},
                "denied preference write shows accessible warning without changing stored value")
        for lang in ("ru","tg","en"):
            set_language(driver,lang)
            got=preference()
            verify(got["text"]==warnings[lang] and got["raw"]==initial["raw"] and got["checked"]==initial["checked"],
                   "unsaved preference warning follows locale "+lang)
        driver.js("Object.defineProperty(Storage.prototype,'setItem',window.fixturePreferenceDescriptor)")
        driver.click("#announcementAutoPlay")
        got=preference()
        verify(got["checked"]!=initial["checked"] and got["raw"]==str(got["checked"]).lower() and got["text"]=="" and got["marker"] is None,
               "explicit successful preference write clears warning")
    finally:
        driver.js("""Object.defineProperty(Storage.prototype,'setItem',window.fixturePreferenceDescriptor);
          const key='wayline-announcement-autoplay';
          if(arguments[0]===null)localStorage.removeItem(key);else localStorage.setItem(key,arguments[0]);
          document.querySelector('#announcementAutoPlay').checked=arguments[1];""",initial["raw"],initial["checked"])
    # The stored value can also be unavailable at startup. Preserve the
    # established default and confirm that the warning is distinct from the
    # earlier explicit-save failure; the fixture never plays or fetches media.
    unknown_warnings={"en":"Could not restore the saved announcement setting. Auto-play is on for now; check this setting before listening.",
                      "ru":"Не удалось восстановить сохранённую настройку объявлений. Автовоспроизведение пока включено; проверьте настройку перед прослушиванием.",
                      "tg":"Танзими захирашудаи эълонҳо барқарор нашуд. Пахши худкор ҳоло фаъол аст; пеш аз гӯш кардан ин танзимро санҷед."}
    def verify_idle():
        verify(driver.js("return window.fixtureMediaAttempts===0&&Number(sessionStorage.getItem('wayline-fixture-media-attempts')||'0')===0&&document.querySelector('#radioAudio').paused&&document.querySelector('#announcementAudio').paused"),
               "no play attempt before preference reload")
    def verify_unknown(lang, raw):
        got=driver.js("""const box=document.querySelector('#announcementAutoPlay'), status=document.querySelector('#announcementPreferenceStatus');
          const descriptor=window.fixturePreferenceReadDescriptor||Object.getOwnPropertyDescriptor(Storage.prototype,'getItem');
          return {checked:box.checked,raw:descriptor.value.call(localStorage,'wayline-announcement-autoplay'),text:status.textContent,
            marker:status.getAttribute('data-i18n'),described:box.getAttribute('aria-describedby'),
            role:status.getAttribute('role'),live:status.getAttribute('aria-live'),atomic:status.getAttribute('aria-atomic')};""")
        verify(got=={"checked":True,"raw":raw,"text":unknown_warnings[lang],"marker":"announcementPreferenceUnknown",
                    "described":"announcementPreferenceStatus","role":"status","live":"polite","atomic":"true"},
               "unknown saved preference is visible and stored value unchanged in "+lang)
    read_script=None
    try:
        verify_idle()
        driver.js("localStorage.setItem('wayline-announcement-autoplay','FALSE')")
        driver.goto(origin+"/")
        wait_for(lambda:driver.js("return document.querySelectorAll('.station-card').length===2"),"catalog after malformed preference")
        verify_unknown("en","FALSE")
        driver.click("#announcementAutoPlay")
        got=preference()
        verify(got["checked"] is False and got["raw"]=="false" and got["text"]=="" and got["marker"] is None,
               "explicit correction of malformed preference saves and clears warning")
        verify_idle()
        # Block only the initial preference read in the next document. All
        # other keys and all explicit writes keep their original behavior.
        read_script=driver.call("POST","/goog/cdp/execute",{"cmd":"Page.addScriptToEvaluateOnNewDocument","params":{"source":"""
          const descriptor=Object.getOwnPropertyDescriptor(Storage.prototype,'getItem');
          window.fixturePreferenceReadDescriptor=descriptor;
          Object.defineProperty(Storage.prototype,'getItem',{...descriptor,value:function(key){
            if(this===localStorage&&String(key)==='wayline-announcement-autoplay')throw new DOMException('Synthetic denied read','SecurityError');
            return descriptor.value.call(this,key);
          }});
        """}})["identifier"]
        driver.goto(origin+"/")
        wait_for(lambda:driver.js("return document.querySelectorAll('.station-card').length===2"),"catalog after denied preference read")
        verify_unknown("en","false")
        for lang in ("ru","tg","en"):
            set_language(driver,lang)
            verify_unknown(lang,"false")
        verify_idle()
        driver.call("POST","/goog/cdp/execute",{"cmd":"Page.removeScriptToEvaluateOnNewDocument","params":{"identifier":read_script}})
        read_script=None
        driver.js("Object.defineProperty(Storage.prototype,'getItem',window.fixturePreferenceReadDescriptor);delete window.fixturePreferenceReadDescriptor;")
        driver.click("#announcementAutoPlay")
        got=preference()
        verify(got["checked"] is False and got["raw"]=="false" and got["text"]=="" and got["marker"] is None,
               "explicit successful preference save clears unknown warning")
        verify_idle()
        driver.goto(origin+"/")
        wait_for(lambda:driver.js("return document.querySelectorAll('.station-card').length===2"),"catalog after confirmed preference reload")
        got=preference()
        verify(got["checked"] is False and got["raw"]=="false" and got["text"]=="" and got["marker"] is None,
               "confirmed opt-out reloads without unknown warning")
    finally:
        if read_script is not None:
            driver.call("POST","/goog/cdp/execute",{"cmd":"Page.removeScriptToEvaluateOnNewDocument","params":{"identifier":read_script}})
        driver.js("""if(window.fixturePreferenceReadDescriptor){Object.defineProperty(Storage.prototype,'getItem',window.fixturePreferenceReadDescriptor);delete window.fixturePreferenceReadDescriptor;}
          const key='wayline-announcement-autoplay';
          if(arguments[0]===null)localStorage.removeItem(key);else localStorage.setItem(key,arguments[0]);
          document.querySelector('#announcementAutoPlay').checked=arguments[1];""",initial["raw"],initial["checked"])
    verify(driver.js("return window.fixtureMediaAttempts===0&&Number(sessionStorage.getItem('wayline-fixture-media-attempts')||'0')===0&&document.querySelector('#radioAudio').paused&&document.querySelector('#announcementAudio').paused"),"no play attempt")
    verify(not any(path.startswith("/stream/") or "/audio/" in path for path in server.requests),"zero media requests to isolated server")


def run(root):
    with tempfile.TemporaryDirectory(prefix="wayline-lang-native-") as temporary:
        work=Path(temporary);(work/"downloads").mkdir()
        shutil.copytree(root/"apps"/"web",work/"site")
        assert git_blob(work/"site/index.html")=="5c1429ddced5e3066a323800821deb333329b150"
        assert git_blob(work/"site/js/player.js")=="6e670bd8e7cd5d7280fc8cdf35323ef10e142cf3"
        server=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(AnnouncementHandler,directory=work/"site"))
        server.stations=[TG,EN];server.requests=[];server.announcement_queries=[];server.road_rows=[ROW,OTHER,MISSING,CONFLICT,ID_CONFLICT,EMPTY]
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start();driver=None
        try:
            driver=Driver(work);check(driver,server,f"http://127.0.0.1:{server.server_port}")
        finally:
            if driver:driver.close()
            server.shutdown();server.server_close();thread.join(timeout=2)


if __name__=="__main__":
    parser=argparse.ArgumentParser();parser.add_argument("root",type=Path);run(parser.parse_args().root)
