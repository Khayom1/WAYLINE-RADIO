#!/usr/bin/env python3
"""Real listener Chromium acceptance against a disposable synthetic catalog; no audio."""
import argparse
import functools
import http.server
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
import threading
import time
import urllib.parse
import urllib.error
import urllib.request


def wait_for(check, label, seconds=20):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        result = check()
        if result:
            return result
        time.sleep(.15)
    raise AssertionError("Timed out: " + label)


def verify(condition, label):
    if not condition:
        raise AssertionError(label)
    print("PASS:", label, flush=True)


class Driver:
    def __init__(self, work):
        self.work = work
        driver = shutil.which("chromedriver")
        if not driver and os.getenv("CHROMEWEBDRIVER"):
            driver = str(Path(os.environ["CHROMEWEBDRIVER"]) / "chromedriver")
        if not driver or not Path(driver).is_file():
            raise RuntimeError("ChromeDriver is required; no download or substitute is attempted")
        chrome = shutil.which("google-chrome") or shutil.which("chromium")
        if not chrome:
            raise RuntimeError("Chrome or Chromium is required")
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            port = s.getsockname()[1]
        self.origin = f"http://127.0.0.1:{port}"
        self.opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        self.log = (work / "driver.log").open("w")
        self.process = subprocess.Popen([driver, f"--port={port}"], stdout=self.log, stderr=subprocess.STDOUT)
        self.session = None
        try:
            def ready():
                if self.process.poll() is not None:
                    raise RuntimeError("ChromeDriver stopped")
                try:
                    return self.request("GET", "/status").get("ready")
                except (OSError, urllib.error.URLError):
                    return False
            wait_for(ready, "ChromeDriver startup")
            payload = self.request("POST", "/session", {"capabilities": {"alwaysMatch": {
                "browserName": "chrome", "goog:chromeOptions": {"binary": chrome,
                "args": ["--headless=new", "--window-size=1280,800", "--no-first-run",
                         "--disable-background-networking", "--disable-sync",
                         "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1",
                         f"--user-data-dir={work / 'profile'}"],
                "prefs": {"download.default_directory": str(work / "downloads"),
                          "download.prompt_for_download": False}},
                "timeouts": {"implicit": 0, "pageLoad": 30000, "script": 30000}
            }}})
            self.session = payload["sessionId"]
            print("Browser:", payload["capabilities"]["browserVersion"], flush=True)
        except BaseException:
            self.close()
            raise

    def request(self, method, path, data=None):
        req = urllib.request.Request(self.origin + path, method=method,
            data=json.dumps(data).encode() if data is not None else None,
            headers={"Content-Type": "application/json"})
        try:
            with self.opener.open(req, timeout=40) as response:
                return json.load(response)["value"]
        except urllib.error.HTTPError as error:
            try:
                failure = json.load(error).get("value", {})
                detail = failure.get("message", "") if isinstance(failure, dict) else str(failure)
            except (ValueError, OSError):
                detail = ""
            raise RuntimeError(f"WebDriver {method} {path}: HTTP {error.code}: {detail[:1000]}") from error

    def call(self, method, path, data=None):
        return self.request(method, f"/session/{self.session}{path}", data)

    def js(self, script, *args):
        return self.call("POST", "/execute/sync", {"script": script, "args": args})

    def goto(self, url):
        self.call("POST", "/url", {"url": url})

    def click(self, selector):
        item = self.call("POST", "/element", {"using": "css selector", "value": selector})
        ident = item["element-6066-11e4-a52e-4f735466cecf"]
        self.call("POST", f"/element/{ident}/click", {})

    def close(self):
        if self.session:
            try:
                self.call("DELETE", "")
            except Exception:
                pass
        self.process.terminate()
        try:
            self.process.wait(timeout=8)
        except subprocess.TimeoutExpired:
            self.process.kill()
            self.process.wait()
        self.log.close()


class CatalogHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_json(self, data):
        raw = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        self.server.requests.append(path)
        if path.startswith("/stream/") or "/audio/" in path:
            self.send_error(403, "Media disabled in this fixture")
        elif path == "/api/v1/public/stations":
            if getattr(self.server, "catalog_fail", False):
                self.send_error(503, "Synthetic catalog outage")
            else:
                self.send_json({"stations": self.server.stations})
        elif path == "/api/v1/public/announcements":
            companies = getattr(self.server, "announcement_companies", None)
            if companies is not None:
                companies.append(urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query).get("company_slug", []))
            self.send_json({"announcements": []})
        elif path.startswith("/api/"):
            self.send_error(404)
        else:
            if path in ("/admin", "/admin/"):
                self.path = "/admin.html"
            super().do_GET()


TG = {"slug": "dushanbe", "name": "Ҷаҳон FM", "company_slug": "road",
      "company_name": "Роҳи Нав", "description": "Радиои тоҷикӣ", "stream_url": "", "is_live": False}
RU = {"slug": "moscow", "name": "Радио Мир", "company_slug": "road",
      "company_name": "Роҳи Нав", "description": "Москва", "stream_url": "", "is_live": False}
EN = {"slug": "alpha", "name": "Alpha FM", "company_slug": "alpha-co",
      "company_name": "Alpha company", "description": "Road music", "stream_url": "", "is_live": False}
KEY = "wayline-station-favorites-v1"


def update_catalog(driver, server, stations, expected_text):
    server.stations = stations
    driver.js("document.dispatchEvent(new Event('visibilitychange'))")
    wait_for(lambda: driver.js("return document.getElementById('stationCards').innerText.includes(arguments[0])", expected_text),
             "catalog refresh: " + expected_text)


def detached_click(driver, container, selector):
    # The click's DOM propagation path is already established before the
    # capturing listener replaces its target with an equivalent fresh button.
    # Native DOM source fixture only; no media action or real stream.
    verify(driver.js("""const [container, selector]=arguments;
      const root=document.querySelector(container),old=root.querySelector(selector);
      let replaced=false;
      root.addEventListener('click',()=>{
        const fresh=old.cloneNode(true);old.replaceWith(fresh);
        replaced=!old.isConnected&&root.contains(fresh)&&fresh.isConnected;
      },{capture:true,once:true});
      old.click();return replaced;""",container,selector),"exact click target detached during capture")


def check_listener(driver, server, origin):
    # Real Chromium, but no external fonts or network media are permitted.
    driver.call("POST", "/goog/cdp/execute", {"cmd": "Network.enable", "params": {}})
    driver.call("POST", "/goog/cdp/execute", {"cmd": "Network.setBlockedURLs",
        "params": {"urls": ["*fonts.googleapis.com*", "*fonts.gstatic.com*"]}})
    driver.goto(origin + "/")
    wait_for(lambda: driver.js("return document.querySelectorAll('.station-card').length===3"), "station catalog")
    verify(driver.js("return document.querySelector('#trackName').textContent")==TG["name"], "default station shown, not playing")
    verify(driver.js("return document.querySelector('#radioAudio').paused && !document.querySelector('#radioAudio').getAttribute('src') && document.querySelector('#playButton').disabled"),
           "no stream URL and no autoplay")
    before_favorites=driver.js("return localStorage.getItem(arguments[0])",KEY)
    # Real WebDriver accessible-name computation, not a screen-reader recording.
    # The visual initial and arrow add no unique station identity or action.
    def computed_label(selector):
        item=driver.call("POST","/element",{"using":"css selector","value":selector})
        ident=item["element-6066-11e4-a52e-4f735466cecf"]
        return driver.call("GET",f"/element/{ident}/computedlabel")
    for station in (TG,RU,EN):
        selector='.station-card[data-slug="'+station["slug"]+'"]'
        expected_label=" ".join((station["name"],station["company_name"],station["description"]))
        actual_label=" ".join(computed_label(selector).split())
        verify(actual_label==expected_label,
               "station computed name retains data without decorative glyphs: "+station["slug"]+" ("+actual_label+")")
    verify(driver.js("""const cards=[...document.querySelectorAll('.station-card')];
      return cards.filter(c=>c.getAttribute('aria-pressed')==='true').length===1&&cards[0].getAttribute('aria-pressed')==='true'&&
        cards.every(c=>['.station-symbol','.station-arrow'].every(selector=>{const el=c.querySelector(selector);return el.getAttribute('aria-hidden')==='true'&&el.textContent.length>0&&el.getClientRects().length>0;}))&&
        [...document.querySelectorAll('.station-favorite')].every(b=>b.getAttribute('aria-pressed')==='false')&&
        document.querySelector('#playButton').disabled&&document.querySelector('#radioAudio').paused&&!document.querySelector('#radioAudio').getAttribute('src')&&localStorage.getItem(arguments[0])===arguments[1];
      """,KEY,before_favorites) and computed_label('.station-entry:has([data-slug="dushanbe"]) .station-favorite')=="Favorite station: "+TG["name"] and
           computed_label(".station-open-player")=="Open player: "+TG["name"] and computed_label("#playButton")=="Play radio",
           "selection, favorite, visual decoration and idle transport stay distinct")
    # Explicit keyboard navigation from selected row; disabled Play is not
    # an action. The heading is programmatically focusable instead.
    item=driver.call("POST","/element",{"using":"css selector","value":".station-open-player"})
    driver.call("POST","/element/"+item["element-6066-11e4-a52e-4f735466cecf"]+"/value",{"text":"\ue007"})
    verify(driver.js("return document.activeElement.id==='trackName'&&!document.querySelector('#radioAudio').getAttribute('src')"),"selected row keyboard Open player reaches idle player heading")
    driver.click("#backToStations")
    verify(driver.js("return document.activeElement.id==='stationSearch'&&!document.querySelector('#radioAudio').getAttribute('src')"),"explicit Back returns to discovery without media")
    detached_click(driver,"#stationCards",".station-open-player")
    verify(driver.js("return document.activeElement.id==='stationSearch'&&!document.querySelector('#radioAudio').getAttribute('src')"),"detached Open player cannot move focus or start playback")
    verify(driver.js("return localStorage.getItem(arguments[0])",KEY)==before_favorites,"navigation does not mutate favorites")
    driver.js("document.querySelector('.station-open-player').focus()")
    renamed={**TG,"name":TG["name"]+" synthetic renamed"}
    update_catalog(driver,server,[renamed,RU,EN],renamed["name"])
    verify(driver.js("return document.activeElement.dataset.playerSelection===arguments[0]&&!document.querySelector('#radioAudio').getAttribute('src')",json.dumps(["road","dushanbe"],separators=(",",":"))),"renamed selected row retains player navigation focus")
    update_catalog(driver,server,[TG,RU,EN],TG["name"])
    wait_for(lambda:driver.js("return document.querySelector('#trackName').textContent===arguments[0]",TG["name"]),"original selected name restored after navigation focus test")
    detached_click(driver,"#stationCards",".station-entry:nth-child(2) .station-card")
    verify(driver.js("return document.querySelector('#trackName').textContent")==TG["name"],"detached card did not switch station")
    detached_click(driver,"#stationCards",".station-entry:nth-child(2) .station-favorite")
    verify(driver.js("return localStorage.getItem(arguments[0])",KEY)==before_favorites,"detached star did not change saved favorites")
    verify(driver.js("return document.querySelector('#radioAudio').paused&&!document.querySelector('#radioAudio').getAttribute('src')"),"detached actions did not initiate media")
    driver.click(".station-entry:nth-child(2) .station-favorite")
    verify(driver.js("return document.querySelector('.station-entry:nth-child(2) .station-favorite').getAttribute('aria-pressed')")== "true", "favorite pressed state")
    expected = json.dumps(["road", "moscow"], separators=(",", ":"))
    verify(driver.js("return JSON.parse(localStorage.getItem(arguments[0]))", KEY)==[expected], "favorite persisted by exact identity")
    driver.js("const e=document.querySelector('#stationSearch');e.value='ҶАҲОН роҳи';e.dispatchEvent(new Event('input',{bubbles:true}))")
    verify(driver.js("return document.querySelectorAll('.station-card').length===1 && document.querySelector('.station-card').innerText.includes('Ҷаҳон FM')"), "actual multilingual search")
    verify(driver.js("""const e=document.querySelector('#stationSearch'),box=document.querySelector('#stationCards'),
      card=box.querySelector('.station-card'),active=document.activeElement,count=document.querySelector('#stationCount').textContent,
      saved=localStorage.getItem(arguments[0]),normalize=String.prototype.normalize;
      let calls=0;
      try{
        String.prototype.normalize=function(...args){calls++;return normalize.apply(this,args);};
        e.dispatchEvent(new Event('input',{bubbles:true}));
      }finally{String.prototype.normalize=normalize;}
      return calls===4&&box.querySelector('.station-card')===card&&document.activeElement===active&&
        document.querySelector('#stationCount').textContent===count&&localStorage.getItem(arguments[0])===saved&&
        !document.querySelector('#radioAudio').getAttribute('src');""",KEY),
        "unchanged multilingual search reuses one complete three-row normalization pass without replacing controls")
    driver.js("const e=document.querySelector('#stationSearch');e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))")
    driver.js("document.querySelector('.station-entry:nth-child(2) .station-favorite').focus()")
    update_catalog(driver, server, [EN, {**RU,"name":"Радио Мир updated"}, TG], "Радио Мир updated")
    verify(driver.js("return document.activeElement.dataset.favorite")==expected, "focus survives catalog reorder and renamed station")
    driver.js("document.querySelector('#stationSearch').focus()")
    update_catalog(driver, server, [TG, EN], "Ҷаҳон FM")
    wait_for(lambda: driver.js("return document.querySelectorAll('.station-card').length===2"), "removed station disappeared")
    verify(driver.js("return document.activeElement.id")=="stationSearch", "polling does not steal outside focus")
    driver.click("#favoriteManagerSummary")
    verify(driver.js("return document.querySelector('#favoriteManagerList').innerText.includes('road / moscow')"), "unavailable saved identity visible in manager")
    before_remove=driver.js("return localStorage.getItem(arguments[0])",KEY)
    detached_click(driver,"#favoriteManagerList","[data-remove-favorite]")
    verify(driver.js("return localStorage.getItem(arguments[0])",KEY)==before_remove,"detached manager button did not remove saved identity")
    driver.click("#favoriteManagerList [data-remove-favorite]")
    verify(driver.js("return JSON.parse(localStorage.getItem(arguments[0]))", KEY)==[], "remove unavailable saved identity")
    verify(driver.js("return document.activeElement.id")=="favoriteManagerSummary", "focus returns to manager summary after removal")
    verify(driver.js("return document.querySelector('#trackName').textContent")==TG["name"], "filter and favorite operations did not switch station")
    # Explicit favorite choices survive ambiguous catalog rows without giving
    # those rows authority to label, filter or mutate the stored identity.
    update_catalog(driver,server,[TG,RU,EN],RU["name"])
    driver.click(".station-entry:has([data-slug='moscow']) .station-favorite")
    ambiguous={**RU,"companySlug":"conflicting-company","name":"Synthetic conflicting favorite"}
    update_catalog(driver,server,[TG,ambiguous,EN],ambiguous["name"])
    verify(driver.js("""const row=document.querySelector('.station-entry:has([data-slug="moscow"])');
        return row.querySelector('.station-card').disabled&&!row.querySelector('[data-favorite]')&&
        document.querySelector('#favoriteManagerList').innerText.includes('road / moscow')&&
        !document.querySelector('#favoriteManagerList').innerText.includes(arguments[0]);""",ambiguous["name"]),"conflicting catalog row cannot claim saved favorite")
    before_ambiguous=driver.js("return localStorage.getItem(arguments[0])",KEY)
    # Inject a synthetic current-container action: even a forged dataset for
    # this ambiguous key must fail the current catalog's admission predicate.
    driver.js("""const button=document.createElement('button');button.dataset.favorite=arguments[0];
        document.querySelector('#stationCards').append(button);button.click();button.remove();""",expected)
    verify(driver.js("return localStorage.getItem(arguments[0])",KEY)==before_ambiguous,"ambiguous attached action cannot remove saved favorite")
    duplicate={**RU,"name":"Synthetic duplicate favorite"}
    update_catalog(driver,server,[TG,RU,duplicate,EN],duplicate["name"])
    verify(driver.js("""const entries=[...document.querySelectorAll('.station-entry:has([data-slug="moscow"])')];
        return entries.length===2&&entries.every(e=>!e.querySelector('[data-favorite]'))&&
        document.querySelector('#favoriteManagerList').innerText.includes('road / moscow');"""),"duplicate coherent identity remains unlisted")
    driver.click("#favoritesOnly")
    verify(driver.js("return !document.querySelector('.station-card')"),"ambiguous saved key is not a filter match")
    driver.click("#favoritesOnly")
    restored={**RU,"name":"Synthetic unique restored favorite"}
    update_catalog(driver,server,[TG,restored,EN],restored["name"])
    verify(driver.js("""return document.querySelector('.station-entry:has([data-slug="moscow"]) [data-favorite]').getAttribute('aria-pressed')==='true'&&
        document.querySelector('#favoriteManagerList').innerText.includes(arguments[0]);""",restored["name"]),"uniquely restored favorite is recognized without storage mutation")
    verify(driver.js("return localStorage.getItem(arguments[0])",KEY)==before_ambiguous,"restored favorite preserves storage")
    driver.click("#favoriteManagerList [data-remove-favorite]")
    update_catalog(driver,server,[TG,EN],EN["name"])
    wait_for(lambda:driver.js("return document.querySelectorAll('.station-card').length===2"),"fixture returns original catalog")
    verify(driver.js("return JSON.parse(localStorage.getItem(arguments[0]))",KEY)==[],"explicit manager removal remains available")
    verify(driver.js("return document.querySelector('#trackName').textContent===arguments[0]&&!document.querySelector('#radioAudio').getAttribute('src')",TG["name"]),"favorite ambiguity never switches or starts playback")
    # The original saved list is empty; exercise real same-origin tab storage events.
    original = driver.call("GET", "/window")
    second = None
    observe = """const key=arguments[0];window.favoriteFixtureEvents=0;
        addEventListener('storage', e => {
          if(e.isTrusted && e.storageArea===localStorage && e.key===key)
            window.favoriteFixtureEvents++;
        });"""
    driver.js(observe, KEY)
    try:
        second = driver.call("POST", "/window/new", {"type": "tab"})["handle"]
        driver.call("POST", "/window", {"handle": second})
        driver.call("POST", "/goog/cdp/execute", {"cmd": "Network.enable", "params": {}})
        driver.call("POST", "/goog/cdp/execute", {"cmd": "Network.setBlockedURLs",
            "params": {"urls": ["*fonts.googleapis.com*", "*fonts.gstatic.com*"]}})
        driver.goto(origin + "/?favorite-tab-fixture=1")
        wait_for(lambda: driver.js("return !!document.querySelector('[data-favorite]') && document.querySelector('#trackName').textContent===arguments[0]", TG["name"]), "second tab catalog is ready")
        driver.js(observe, KEY)
        verify(driver.js("return JSON.parse(localStorage.getItem(arguments[0]))", KEY)==[], "second tab starts from unchanged empty list")
        driver.click(".station-entry:has([data-slug='dushanbe']) .station-favorite")
        exact_tg = json.dumps([TG["company_slug"], TG["slug"]], ensure_ascii=False, separators=(",", ":"))
        verify(driver.js("return JSON.parse(localStorage.getItem(arguments[0]))", KEY)==[exact_tg], "second tab explicitly adds one exact favorite")
        driver.call("POST", "/window", {"handle": original})
        wait_for(lambda: driver.js("return window.favoriteFixtureEvents>=1 && [...document.querySelectorAll('[data-favorite]')].some(e=>e.dataset.favorite===arguments[0]&&e.getAttribute('aria-pressed')==='true')", exact_tg), "original tab receives trusted storage event and displays shared favorite")
        verify(driver.js("return document.querySelector('#trackName').textContent===arguments[0] && !document.querySelector('#radioAudio').getAttribute('src')", TG["name"]), "storage event preserves original selection and idle audio")
        driver.click(".station-entry:has([data-slug='dushanbe']) .station-favorite")
        verify(driver.js("return JSON.parse(localStorage.getItem(arguments[0]))", KEY)==[], "original tab removes the exact favorite")
        driver.call("POST", "/window", {"handle": second})
        wait_for(lambda: driver.js("return window.favoriteFixtureEvents>=1 && [...document.querySelectorAll('[data-favorite]')].some(e=>e.dataset.favorite===arguments[0]&&e.getAttribute('aria-pressed')==='false')", exact_tg), "second tab receives trusted reverse event and clears displayed favorite")
        verify(driver.js("return document.querySelector('#trackName').textContent===arguments[0] && !document.querySelector('#radioAudio').getAttribute('src')", TG["name"]), "reverse event preserves second selection and idle audio")
    finally:
        if second is not None:
            try:
                driver.call("POST", "/window", {"handle": second})
                driver.call("DELETE", "/window")
            finally:
                driver.call("POST", "/window", {"handle": original})
    verify(driver.js("""
        const sheet=[...document.styleSheets].find(s=>s.href && new URL(s.href).pathname.endsWith('/css/style.css'));
        return !!sheet && [...sheet.cssRules].every(r=>r.type!==CSSRule.IMPORT_RULE && r.type!==CSSRule.FONT_FACE_RULE)
            && getComputedStyle(document.body).fontFamily.includes('system-ui')
            && getComputedStyle(document.querySelector('.hero h1')).fontFamily.includes('sans-serif')
            && performance.getEntriesByType('resource').every(e=>!/(fonts\\.googleapis|fonts\\.gstatic)\\.com/.test(e.name));
    """), "listener typography has no remote font stylesheet or resource")
    transparency_labels = {
        "en": "Managed station connections and their timestamps may be recorded for statistics. Connection counts do not establish unique listeners or audible playback. When you play an external station, your browser requests its configured stream directly. Favorites, language and announcement settings use browser-local storage; saving can fail.",
        "ru": "Подключения к управляемым станциям и их временные отметки могут записываться для статистики. Число подключений не подтверждает число уникальных слушателей или то, был ли слышен звук. При воспроизведении внешней станции браузер напрямую запрашивает настроенный поток. Избранное, язык и настройки объявлений используют локальное хранилище браузера; сохранение может не удаться.",
        "tg": "Пайвастҳо ба радиоҳои идорашаванда ва вақтҳои онҳо метавонанд барои омор сабт шаванд. Шумораи пайвастҳо шумораи шунавандагони беназир ё шунида шудани садоро тасдиқ намекунад. Ҳангоми пахши радиои беруна браузер ҷараёни танзимшударо мустақиман дархост мекунад. Дӯстдоштаҳо, забон ва танзими эълонҳо аз захираи маҳаллии браузер истифода мебаранд; захиракунӣ метавонад ноком шавад.",
    }
    for language in ("en", "ru", "tg"):
        driver.js("const e=document.querySelector('#languageSelect');e.value=arguments[0];e.dispatchEvent(new Event('change',{bubbles:true}))", language)
        verify(computed_label("#languageSelect")=={"en":"Language","ru":"Язык интерфейса","tg":"Забони интерфейс"}[language], f"{language} listener language picker computed name")
        for width in (320, 360):
            driver.call("POST", "/goog/cdp/execute", {"cmd": "Emulation.setDeviceMetricsOverride",
                "params": {"width": width, "height": 800, "deviceScaleFactor": 1, "mobile": False}})
            verify(driver.js("""const note=document.querySelector('#listenerPrivacyNotice'),r=note.getBoundingClientRect();
              return note.textContent===arguments[0]&&note.closest('.player-card')&&!note.hidden&&
                getComputedStyle(note).visibility==='visible'&&parseFloat(getComputedStyle(note).fontSize)>=14&&r.width>0&&r.height>0&&r.left>=-1&&r.right<=innerWidth+1&&note.scrollWidth<=note.clientWidth+1;""",
                             transparency_labels[language]), f"{language} at {width}px technical connection and storage notice is visible and wraps")
            for selector in (".brand","#languageSelect",".admin-link","#stationSearch",".favorites-filter",".station-card",".station-favorite",".station-open-player","#backToStations"):
                target=driver.js("""const e=document.querySelector(arguments[0]);e.scrollIntoView({block:'center',inline:'nearest'});
                  const r=e.getBoundingClientRect(),p=[[r.left+4,r.top+4],[r.right-4,r.bottom-4],[r.left+r.width/2,r.top+r.height/2]];
                  return {width:r.width,height:r.height,inside:r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1,
                    hits:p.every(([x,y])=>e.contains(document.elementFromPoint(x,y))),enabled:!e.disabled};""",selector)
                verify(target["height"]>=44 and target["width"]>=44 and target["inside"] and target["hits"] and target["enabled"],
                       f"{language} at {width}px discovery target {selector}: {target}")
            verify(driver.js("""const lum=c=>c.match(/[0-9.]+/g).slice(0,3).map(Number).map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((a,n,i)=>a+n*[.2126,.7152,.0722][i],0);
                const control=['#languageSelect','#stationSearch','.station-card:not(.selected)','.station-favorite:not([aria-pressed=true])'];
                const surfaces=['rgb(9,18,22)','rgb(18,31,37)','rgb(20,37,42)','rgb(20,45,42)'].map(lum);
                return control.every(selector=>{const e=document.querySelector(selector);if(!e)return false;
                  const s=getComputedStyle(e),a=lum(s.borderTopColor);return s.borderTopStyle==='solid'&&parseFloat(s.borderTopWidth)>=1&&surfaces.every(b=>(Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=3);
                });"""), f"{language} at {width}px discovery boundaries contrast")
            expected_jump={"en":"Open player","ru":"Открыть плеер","tg":"Кушодани плеер"}[language]
            verify(driver.js("return document.querySelectorAll('.station-open-player').length===1&&document.querySelector('.station-open-player').textContent===arguments[0]",expected_jump),f"{language} at {width}px selected row exposes one localized player route")
            dims=driver.js("return {viewport:innerWidth,scroll:document.documentElement.scrollWidth}")
            verify(dims["viewport"]==width and dims["scroll"]<=width, f"{language} at {width}px has no horizontal overflow: {dims}")
            label=driver.js("""
                const label=document.querySelector('label[for="announcementAutoPlay"]');
                const input=document.querySelector('#announcementAutoPlay');
                label.scrollIntoView({block:'center',inline:'nearest'});
                const box=label.getBoundingClientRect(), glyph=input.getBoundingClientRect();
                const hits=[box.left+4,box.left+box.width/2,box.right-4].every(x=>{
                    const el=document.elementFromPoint(x,box.top+box.height/2);
                    return el===label || label.contains(el);
                });
                return {height:box.height,width:box.width,glyph:glyph.width,
                    associated:label.control===input,hits,detached:!document.querySelector('#radioAudio').getAttribute('src')};
            """)
            verify(label["height"]>=44 and label["width"]>=44 and label["glyph"]>=18 and label["associated"]
                   and label["hits"] and label["detached"], f"{language} at {width}px announcement touch target: {label}")
    # Selection-only linked stations use the real browser fragment and a fresh public
    # catalog. No click on Play; the fixture refuses every media request.
    driver.js("const e=document.querySelector('#languageSelect');e.value='en';e.dispatchEvent(new Event('change'))")
    # A selected, idle managed station has an enabled Play control without
    # a bound source. Retiring it while focused must leave keyboard discovery
    # reachable, not focus on the body. All rows and media are synthetic.
    focus_station={**TG,"name":TG["name"]+" focus fixture","stream_url":"/stream/synthetic-focus","is_live":True}
    update_catalog(driver,server,[focus_station,EN],focus_station["name"])
    wait_for(lambda:driver.js("return !document.querySelector('#playButton').disabled"),"idle managed Play enabled")
    # A public catalog may contain a valid unbroken multilingual station name.
    # Keep exact selection and the idle transport while verifying actual wrap.
    long_name = "WҶЖ" * 33 + "W"
    long_station = {**focus_station, "name": long_name}
    saved_long_fixture_favorites = driver.js("return localStorage.getItem(arguments[0])", KEY)
    update_catalog(driver, server, [long_station, EN], long_name)
    wait_for(lambda: driver.js("return document.querySelector('#trackName').textContent===arguments[0]", long_name),
             "selected long multilingual station name retained")
    try:
        for language in ("en", "ru", "tg"):
            driver.js("const e=document.querySelector('#languageSelect');e.value=arguments[0];e.dispatchEvent(new Event('change',{bubbles:true}))", language)
            for width, height in ((480,320),(640,360)):
                driver.call("POST", "/goog/cdp/execute", {"cmd": "Emulation.setDeviceMetricsOverride",
                    "params": {"width": width, "height": height, "deviceScaleFactor": 1, "mobile": False}})
                for scale in (1, 2):
                    result=driver.js("""const [name,scale,key,saved]=arguments;
                      const header=document.querySelector('#stationName'),title=document.querySelector('#trackName'),
                        play=document.querySelector('#playButton'),audio=document.querySelector('#radioAudio');
                      const nodes=[header,title],prior=nodes.map(n=>n.style.fontSize);
                      try{
                        if(scale===2)nodes.forEach(n=>{n.style.fontSize=(parseFloat(getComputedStyle(n).fontSize)*2)+'px';});
                        const fits=n=>{const r=n.getBoundingClientRect();return r.width>0&&r.left>=-1&&r.right<=innerWidth+1&&n.scrollWidth<=n.clientWidth+1&&getComputedStyle(n).overflowWrap==='anywhere';};
                        const p=play.getBoundingClientRect();
                        return {names:header.textContent===name.toUpperCase()&&title.textContent===name,
                          wrapped:nodes.every(fits),documentFits:document.documentElement.scrollWidth<=innerWidth+1,
                          idle:!play.disabled&&p.width>=44&&p.height>=44&&audio.paused&&!audio.getAttribute('src'),
                          favorites:localStorage.getItem(key)===saved,
                          viewport:[innerWidth,innerHeight]};
                      }finally{nodes.forEach((n,i)=>n.style.fontSize=prior[i]);}""",long_name,scale,KEY,saved_long_fixture_favorites)
                    verify(result["names"] and result["wrapped"] and result["documentFits"] and result["idle"]
                           and result["favorites"] and result["viewport"]==[width,height],
                           f"{language} {width}x{height} station name at {scale*100}% text scale wraps without changing idle selection or favorites: {result}")
    finally:
        driver.call("POST", "/goog/cdp/execute", {"cmd": "Emulation.setDeviceMetricsOverride",
            "params": {"width": 360, "height": 800, "deviceScaleFactor": 1, "mobile": False}})
        driver.js("const e=document.querySelector('#languageSelect');e.value='en';e.dispatchEvent(new Event('change',{bubbles:true}))")
        update_catalog(driver, server, [focus_station, EN], focus_station["name"])
        wait_for(lambda: driver.js("return document.querySelector('#trackName').textContent===arguments[0]", focus_station["name"]),
                 "original synthetic focused station restored after wrap fixture")
    driver.click(".station-open-player")
    verify(driver.js("return document.activeElement.id==='playButton'&&!document.querySelector('#radioAudio').getAttribute('src')"),"explicit Open player focuses available Play without activating it")
    not_live={**focus_station,"name":focus_station["name"]+" not reported live","is_live":False}
    update_catalog(driver,server,[not_live,EN],not_live["name"])
    wait_for(lambda:driver.js("return document.querySelector('#playButton').disabled"),"managed idle Play retired")
    verify(driver.js("return document.activeElement.id==='stationSearch'&&!document.querySelector('#radioAudio').getAttribute('src')"),"focused idle Play retirement restores discovery focus without playback")
    update_catalog(driver,server,[focus_station,EN],focus_station["name"])
    wait_for(lambda:driver.js("return !document.querySelector('#playButton').disabled"),"managed Play restored")
    driver.js("document.querySelector('#playButton').focus()")
    update_catalog(driver,server,[EN],EN["name"])
    wait_for(lambda:driver.js("return document.querySelector('#trackName').textContent==='Choose a station'&&document.querySelector('#playButton').disabled"),"focused Play selection removed")
    verify(driver.js("return document.activeElement.id==='stationSearch'&&!document.querySelector('#radioAudio').getAttribute('src')"),"removed selected station restores keyboard discovery without playback")
    update_catalog(driver,server,[TG,EN],TG["name"])
    driver.click("[data-slug=dushanbe]")
    # Reusing a selected slug under another company must end selection, not
    # transfer the old selection or keyboard focus to the replacement.
    driver.js("document.querySelector('[data-slug=dushanbe]').focus()")
    replacement={**TG,"company_slug":"replacement","name":"Synthetic replacement company station"}
    server.announcement_companies.clear()
    update_catalog(driver,server,[replacement,EN],replacement["name"])
    verify(driver.js("return document.querySelector('#trackName').textContent==='Choose a station' && document.querySelector('#playButton').disabled && !document.querySelector('.station-card.selected') && document.activeElement.id==='stationSearch'"),"changed company clears exact selection and restores focus outside replacement")
    verify(all(company!=["replacement"] for company in server.announcement_companies),"poll did not request replacement-company announcements")
    update_catalog(driver,server,[TG,EN],TG["name"])
    verify(driver.js("return document.querySelector('#trackName').textContent==='Choose a station' && document.querySelector('#playButton').disabled"),"restored original still requires explicit choice")
    driver.click("[data-slug=dushanbe]")
    verify(driver.js("return document.querySelector('#trackName').textContent===arguments[0] && !document.querySelector('#radioAudio').getAttribute('src')",TG["name"]),"explicit original selection remains idle")
    alpha={**EN,"stream_url":"/stream/alpha","is_live":True}
    server.stations=[TG,alpha]
    server.announcement_companies.clear()
    saved_favorites=driver.js("return localStorage.getItem(arguments[0])",KEY)
    driver.goto(origin + "/?linked-fixture=1#station=alpha-co/alpha")
    wait_for(lambda: driver.js("return document.querySelector('#trackName').textContent===arguments[0]",EN["name"]),"exact linked station selected")
    wait_for(lambda: ["alpha-co"] in server.announcement_companies,"only selected company announcement requested")
    verify(all(company==["alpha-co"] for company in server.announcement_companies),"linked selection never requested another company")
    verify(driver.js("return document.querySelector('#radioAudio').paused && !document.querySelector('#radioAudio').getAttribute('src') && !document.querySelector('#playButton').disabled"),"linked Play available without attaching media")
    driver.click(".station-open-player")
    driver.click("#backToStations")
    verify(driver.js("return location.hash==='#station=alpha-co/alpha'&&document.activeElement.id==='stationSearch'&&!document.querySelector('#radioAudio').getAttribute('src')"),"linked player navigation preserves exact selection-only fragment and no media")
    driver.js("location.hash='#station=road/dushanbe'")
    wait_for(lambda:driver.js("return document.querySelector('#trackName').textContent===arguments[0]",TG["name"]),"same-document fragment reselects exact verified station")
    server.catalog_fail=True
    driver.js("document.dispatchEvent(new Event('visibilitychange'))")
    wait_for(lambda:driver.js("return document.querySelector('#stationCatalogStatus').textContent.includes('Could not verify') && !document.querySelector('.station-card') && document.querySelector('#playButton').disabled"),"linked outage clears selection and disables Play")
    server.catalog_fail=False
    update_catalog(driver,server,[TG,alpha],TG["name"])
    wait_for(lambda:driver.js("return document.querySelector('#trackName').textContent===arguments[0]",TG["name"]),"fresh catalog reselects without audio")
    driver.js("location.hash='#station=other/alpha'")
    wait_for(lambda:driver.js("return document.querySelector('#stationCatalogStatus').textContent.includes('unavailable or ambiguous') && document.querySelector('#playButton').disabled"),"wrong-company link never selects another station")
    driver.click('[data-slug="alpha"]')
    verify(driver.js("return document.querySelector('#trackName').textContent===arguments[0]",EN["name"]),"deliberate verified station choice still works")
    verify(driver.js("return localStorage.getItem(arguments[0])",KEY)==saved_favorites,"links leave favorites unchanged")
    verify(driver.js("return document.querySelector('#radioAudio').paused && !document.querySelector('#radioAudio').getAttribute('src')"), "media remained idle")
    # A malformed ordinary 200 is not a usable catalog observation. First
    # load must fail truthfully; a later response must not poison last-good rows.
    server.stations=[TG,None]
    driver.goto(origin+"/?malformed-catalog-fixture=1")
    driver.js("const e=document.querySelector('#languageSelect');e.value='en';e.dispatchEvent(new Event('change',{bubbles:true}))")
    wait_for(lambda:driver.js("return document.querySelector('#stationCatalogStatus').textContent.includes('Could not load stations')&&!document.querySelector('.station-card')&&document.querySelector('#playButton').disabled"),"malformed ordinary first catalog rejected")
    server.stations=[TG,EN]
    driver.js("document.dispatchEvent(new Event('visibilitychange'))")
    wait_for(lambda:driver.js("return document.querySelectorAll('.station-card').length===2&&document.querySelector('#stationCatalogStatus').textContent===''"),"valid ordinary catalog recovers after malformed initial observation")
    driver.click('[data-slug="dushanbe"]')
    before=driver.js("return {cards:document.querySelector('#stationCards').innerHTML,track:document.querySelector('#trackName').textContent}")
    server.stations=[{**TG,"name":"Unverified replacement"},{**EN,"stream_url":17}]
    driver.js("document.dispatchEvent(new Event('visibilitychange'))")
    wait_for(lambda:driver.js("return document.querySelector('#stationCatalogStatus').textContent.includes('Showing the last available list')"),"malformed ordinary poll leaves last-good list stale")
    verify(driver.js("return {cards:document.querySelector('#stationCards').innerHTML,track:document.querySelector('#trackName').textContent}")==before,"malformed refresh preserves exact rendered catalog and selection")
    server.stations=[TG,EN]
    driver.js("document.dispatchEvent(new Event('visibilitychange'))")
    wait_for(lambda:driver.js("return document.querySelector('#stationCatalogStatus').textContent===''"),"fresh valid ordinary poll clears stale status")
    verify(driver.js("return document.querySelector('#radioAudio').paused&&!document.querySelector('#radioAudio').getAttribute('src')&&localStorage.getItem(arguments[0])===arguments[1]",KEY,saved_favorites),"malformed and recovered catalog did not bind media or change favorites")
    # Capacity is not allowed to hide a failed favorite write. Seed only
    # synthetic browser-local identities; the loopback origin never serves media.
    driver.js("""const key=arguments[0];localStorage.setItem(key,JSON.stringify(Array.from({length:99},(_,i)=>JSON.stringify(['fixture-co','saved-'+i]))));""",KEY)
    driver.goto(origin+"/?favorite-warning-fixture=1")
    wait_for(lambda:driver.js("return document.querySelectorAll('.station-card').length===2&&document.querySelectorAll('#favoriteManagerList .favorite-manager-row').length===99"),"synthetic 99-favorite starting state")
    initial_raw=driver.js("return localStorage.getItem(arguments[0])",KEY)
    driver.js("""const key=arguments[0];window.fixtureFavoriteDescriptor=Object.getOwnPropertyDescriptor(Storage.prototype,'setItem');const original=fixtureFavoriteDescriptor.value;Object.defineProperty(Storage.prototype,'setItem',{...fixtureFavoriteDescriptor,value:function(k,v){if(this===localStorage&&String(k)===key)throw new DOMException('Synthetic favorite write denied','QuotaExceededError');return original.call(this,k,v);}});""",KEY)
    try:
        driver.click('.station-entry:has([data-slug="dushanbe"]) [data-favorite]')
        verify(driver.js("return document.querySelectorAll('#favoriteManagerList .favorite-manager-row').length===100&&document.querySelector('.station-entry:has([data-slug=dushanbe]) [data-favorite]').getAttribute('aria-pressed')==='true'&&localStorage.getItem(arguments[0])===arguments[1]",KEY,initial_raw),"denied add retains exact tab-only 100-favorite state")
        driver.click('.station-entry:has([data-slug="alpha"]) [data-favorite]')
        verify(driver.js("return document.querySelectorAll('#favoriteManagerList .favorite-manager-row').length===100&&document.querySelector('.station-entry:has([data-slug=alpha]) [data-favorite]').getAttribute('aria-pressed')==='false'&&localStorage.getItem(arguments[0])===arguments[1]",KEY,initial_raw),"101st favorite rejected without changing durable data")
        warning_labels=(("en","Favorites could not be saved. Changes apply to this tab only.","You can save up to 100 favorites."),("ru","Не удалось сохранить избранное. Изменения действуют только в этой вкладке.","Можно сохранить до 100 избранных станций."),("tg","Дӯстдоштаҳо захира нашуданд. Тағйирот танҳо дар ҳамин ҷадвал амал мекунад.","То 100 радиои дӯстдоштаро захира кардан мумкин аст."))
        for language,session,limit in warning_labels:
            driver.js("const e=document.querySelector('#languageSelect');e.value=arguments[0];e.dispatchEvent(new Event('change',{bubbles:true}));",language)
            verify(driver.js("return ['stationFilterStatus','favoriteManagerStatus'].every(id=>[arguments[0],arguments[1]].every(t=>document.getElementById(id).textContent.split(t).length===2))",session,limit),"both favorite warnings exactly once in each status "+language)
        verify(driver.js("return document.querySelector('#radioAudio').paused&&!document.querySelector('#radioAudio').getAttribute('src')&&document.querySelector('#trackName').textContent===arguments[0]",TG["name"]),"capacity review does not select or play another station")
    finally:
        driver.js("""Object.defineProperty(Storage.prototype,'setItem',fixtureFavoriteDescriptor);delete window.fixtureFavoriteDescriptor;const key=arguments[0],old=arguments[1];if(old===null)localStorage.removeItem(key);else localStorage.setItem(key,old);const e=document.querySelector('#languageSelect');e.value='en';e.dispatchEvent(new Event('change',{bubbles:true}));""",KEY,saved_favorites)
    # A setItem return alone cannot prove that the same bytes are still
    # stored. Inject an immediate synthetic replacement in the isolated
    # origin; this is not a claim of an atomic cross-tab comparison.
    uncertain_labels=(("en","Could not confirm the saved favorites after this change. This tab keeps your current list; another tab or a later visit may show a different list.","You can save up to 100 favorites."),
                      ("ru","Не удалось подтвердить сохранённое избранное после этого изменения. В этой вкладке остаётся текущий список; в другой вкладке или при следующем посещении список может отличаться.","Можно сохранить до 100 избранных станций."),
                      ("tg","Пас аз ин тағйирот дӯстдоштаҳои захирашуда тасдиқ нашуданд. Рӯйхати ҷорӣ дар ҳамин ҷадвал мемонад; дар ҷадвали дигар ё ҳангоми боздиди нав рӯйхат метавонад фарқ кунад.","То 100 радиои дӯстдоштаро захира кардан мумкин аст."))
    def unknown_visible(text):
        return driver.js("return ['stationFilterStatus','favoriteManagerStatus'].every(id=>{const text=document.getElementById(id).textContent;return text.split(arguments[0]).length===2&&arguments[1].every(old=>!text.includes(old));})",text,[row[1] for row in warning_labels])
    driver.js("""localStorage.setItem(arguments[0],JSON.stringify(Array.from({length:99},(_,i)=>JSON.stringify(['fixture-co','saved-'+i]))));""",KEY)
    driver.goto(origin+"/?favorite-confirmation-fixture=1")
    wait_for(lambda:driver.js("return document.querySelectorAll('.station-card').length===2&&document.querySelectorAll('#favoriteManagerList .favorite-manager-row').length===99"),"synthetic confirmation starting state")
    replacement_raw=driver.js("""const key=arguments[0],other=JSON.stringify([JSON.stringify(['fixture-co','replacement'])]);
      const descriptor=Object.getOwnPropertyDescriptor(Storage.prototype,'setItem');window.fixtureFavoriteDescriptor=descriptor;window.fixtureFavoriteWrites=0;
      Object.defineProperty(Storage.prototype,'setItem',{...descriptor,value:function(k,v){
        if(this===localStorage&&String(k)===key){window.fixtureFavoriteWrites++;descriptor.value.call(this,k,v);descriptor.value.call(this,k,other);return;}
        return descriptor.value.call(this,k,v);
      }});return other;""",KEY)
    try:
        driver.click('.station-entry:has([data-slug="dushanbe"]) [data-favorite]')
        verify(driver.js("return localStorage.getItem(arguments[0])===arguments[1]&&window.fixtureFavoriteWrites===1&&document.querySelectorAll('#favoriteManagerList .favorite-manager-row').length===100&&document.querySelector('.station-entry:has([data-slug=dushanbe]) [data-favorite]').getAttribute('aria-pressed')==='true'",KEY,replacement_raw) and unknown_visible(uncertain_labels[0][1]),"unconfirmed post-write replacement preserves local intention")
        driver.click('.station-entry:has([data-slug="alpha"]) [data-favorite]')
        verify(driver.js("return localStorage.getItem(arguments[0])===arguments[1]&&window.fixtureFavoriteWrites===1&&document.querySelectorAll('#favoriteManagerList .favorite-manager-row').length===100&&document.querySelector('.station-entry:has([data-slug=dushanbe]) [data-favorite]').getAttribute('aria-pressed')==='true'&&document.querySelector('.station-entry:has([data-slug=alpha]) [data-favorite]').getAttribute('aria-pressed')==='false'",KEY,replacement_raw),"unconfirmed list capacity rejection preserves exact local and stored rows")
        for language,uncertain,limit in uncertain_labels:
            driver.js("const e=document.querySelector('#languageSelect');e.value=arguments[0];e.dispatchEvent(new Event('change',{bubbles:true}));",language)
            verify(unknown_visible(uncertain) and driver.js("return ['stationFilterStatus','favoriteManagerStatus'].every(id=>document.getElementById(id).textContent.split(arguments[0]).length===2)",limit),"unconfirmed and capacity warnings exactly once "+language)
        driver.js("const e=document.querySelector('#languageSelect');e.value='en';e.dispatchEvent(new Event('change',{bubbles:true}));window.dispatchEvent(new StorageEvent('storage',{key:arguments[0],storageArea:localStorage}));",KEY)
        verify(unknown_visible(uncertain_labels[0][1]) and driver.js("return localStorage.getItem(arguments[0])===arguments[1]&&window.fixtureFavoriteWrites===1&&document.querySelectorAll('#favoriteManagerList .favorite-manager-row').length===100&&document.querySelector('#trackName').textContent===arguments[2]&&document.querySelector('#radioAudio').paused&&!document.querySelector('#radioAudio').getAttribute('src')",KEY,replacement_raw,TG["name"]),"storage event preserves uncertain local list without replay or media")
        # A deliberate clear now applies only to the local tab; the synthetic
        # confirmation is scoped to this one fixture and records the wording.
        if not driver.js("return document.querySelector('#favoriteManager').open"):
            driver.click("#favoriteManagerSummary")
        driver.js("window.fixtureConfirm=window.confirm;window.fixtureConfirmText='';window.confirm=t=>{window.fixtureConfirmText=t;return true;};")
        try:
            driver.click("#clearFavorites")
            verify(driver.js("return window.fixtureConfirmText==='Clear the favorites in this tab only? Saved browser data and playback will not change.'&&localStorage.getItem(arguments[0])===arguments[1]&&window.fixtureFavoriteWrites===1&&document.querySelectorAll('#favoriteManagerList .favorite-manager-row').length===0&&document.querySelector('#clearFavorites').disabled",KEY,replacement_raw) and unknown_visible(uncertain_labels[0][1]),"uncertain clear remains explicitly tab-only without overwrite")
        finally:
            driver.js("window.confirm=window.fixtureConfirm;delete window.fixtureConfirm;")
    finally:
        driver.js("""Object.defineProperty(Storage.prototype,'setItem',window.fixtureFavoriteDescriptor);delete window.fixtureFavoriteDescriptor;
          const key=arguments[0],old=arguments[1];if(old===null)localStorage.removeItem(key);else localStorage.setItem(key,old);
          const e=document.querySelector('#languageSelect');e.value='en';e.dispatchEvent(new Event('change',{bubbles:true}));""",KEY,saved_favorites)
    # An explicit repair of an invalid stored list may return successfully
    # from setItem but deny its readback. Do not authorize repeat clearing.
    driver.js("localStorage.setItem(arguments[0],'{bad')",KEY)
    driver.goto(origin+"/?favorite-unconfirmed-clear-fixture=1")
    wait_for(lambda:driver.js("return document.querySelectorAll('.station-card').length===2&&!document.querySelector('#clearFavorites').disabled"),"known malformed favorite repair available")
    if not driver.js("return document.querySelector('#favoriteManager').open"):
        driver.click("#favoriteManagerSummary")
    driver.js("""const key=arguments[0],read=Object.getOwnPropertyDescriptor(Storage.prototype,'getItem'),write=Object.getOwnPropertyDescriptor(Storage.prototype,'setItem');
      window.fixtureFavoriteRead=read;window.fixtureFavoriteDescriptor=write;window.fixtureFavoriteWrites=0;
      window.fixtureConfirm=window.confirm;window.fixtureConfirmText='';window.confirm=t=>{window.fixtureConfirmText=t;return true;};
      let denyNext=false;
      Object.defineProperty(Storage.prototype,'getItem',{...read,value:function(k){
        if(this===localStorage&&String(k)===key&&denyNext){denyNext=false;throw new DOMException('Synthetic denied favorite readback','SecurityError');}
        return read.value.call(this,k);
      }});
      Object.defineProperty(Storage.prototype,'setItem',{...write,value:function(k,v){
        if(this===localStorage&&String(k)===key){window.fixtureFavoriteWrites++;write.value.call(this,k,v);denyNext=true;return;}
        return write.value.call(this,k,v);
      }});""",KEY)
    try:
        driver.click("#clearFavorites")
        verify(driver.js("return window.fixtureConfirmText==='Clear all saved favorites in this browser? Playback will not change.'&&window.fixtureFavoriteRead.value.call(localStorage,arguments[0])==='[]'&&window.fixtureFavoriteWrites===1&&document.querySelectorAll('#favoriteManagerList .favorite-manager-row').length===0&&document.querySelector('#favoriteManagerList').textContent.includes('No saved favorites.')&&document.querySelector('#clearFavorites').disabled",KEY) and unknown_visible(uncertain_labels[0][1]),"unconfirmed malformed-list repair disables repeat clear without claiming persistence")
        driver.js("window.dispatchEvent(new StorageEvent('storage',{key:arguments[0],storageArea:localStorage}));document.querySelector('#clearFavorites').click();",KEY)
        verify(driver.js("return window.fixtureFavoriteRead.value.call(localStorage,arguments[0])==='[]'&&window.fixtureFavoriteWrites===1&&document.querySelector('#clearFavorites').disabled&&document.querySelector('#radioAudio').paused&&!document.querySelector('#radioAudio').getAttribute('src')",KEY) and unknown_visible(uncertain_labels[0][1]),"later event and disabled clear do not replay uncertain write")
    finally:
        driver.js("""Object.defineProperty(Storage.prototype,'getItem',window.fixtureFavoriteRead);Object.defineProperty(Storage.prototype,'setItem',window.fixtureFavoriteDescriptor);
          window.confirm=window.fixtureConfirm;delete window.fixtureFavoriteRead;delete window.fixtureFavoriteDescriptor;delete window.fixtureConfirm;
          const key=arguments[0],old=arguments[1];if(old===null)localStorage.removeItem(key);else localStorage.setItem(key,old);""",KEY,saved_favorites)
    # Valid supplementary code points must remain complete in the actual DOM.
    # These inert synthetic stations have no media source; names and scope stay exact.
    unicode_rows = [
        ("unicode-emoji", "Unicode fixture one", "🎵 Radio", "🎵"),
        ("unicode-deseret", "Unicode fixture two", "𐐷 Road", "𐐏"),
        ("unicode-rtl", "Unicode fixture three", "راديو", "ر"),
        ("unicode-escaped", "Unicode fixture four", "<Radio>", "<"),
    ]
    unicode_catalog = [TG] + [
        {"slug": slug, "name": name, "company_slug": "unicode-fixture",
         "company_name": company, "description": "", "stream_url": "", "is_live": False}
        for slug, name, company, symbol in unicode_rows
    ]
    before_unicode_favorites = driver.js("return localStorage.getItem(arguments[0])", KEY)
    update_catalog(driver, server, unicode_catalog, "Unicode fixture four")
    for language in ("en", "ru", "tg"):
        driver.js("const e=document.querySelector('#languageSelect');e.value=arguments[0];e.dispatchEvent(new Event('change',{bubbles:true}));", language)
        verify(driver.js("""return arguments[0].every(([slug,name,company,symbol])=>{
          const card=document.querySelector('.station-card[data-slug="'+slug+'"]');
          return card&&card.querySelector('.station-symbol').textContent===symbol&&card.querySelector('strong').textContent===name&&card.querySelector('small').textContent===company;
        })&&document.querySelectorAll('.station-card').length===5&&document.querySelector('.station-card.selected').dataset.slug==='dushanbe'&&document.querySelector('#radioAudio').paused&&!document.querySelector('#radioAudio').getAttribute('src')&&localStorage.getItem(arguments[1])===arguments[2];""",
                         unicode_rows, KEY, before_unicode_favorites), "complete Unicode station initial, exact labels and selection " + language)
    driver.js("const e=document.querySelector('#languageSelect');e.value='en';e.dispatchEvent(new Event('change',{bubbles:true}));")
    verify(not any(path.startswith("/stream/") or "/audio/" in path for path in server.requests),
           "zero media requests to loopback fixture")


def run(root):
    with tempfile.TemporaryDirectory(prefix="wayline-listener-") as temporary:
        work=Path(temporary)
        (work/"downloads").mkdir()
        # Copy only public static web assets; no database, secrets or server processes.
        shutil.copytree(root/"apps"/"web",work/"site")
        server=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(CatalogHandler,directory=work/"site"))
        server.stations=[TG,RU,EN]
        server.requests=[]
        server.announcement_companies=[]
        server.catalog_fail=False
        thread=threading.Thread(target=server.serve_forever,daemon=True)
        thread.start()
        driver=None
        try:
            driver=Driver(work)
            check_listener(driver,server,f"http://127.0.0.1:{server.server_port}")
        finally:
            if driver:
                driver.close()
            server.shutdown()
            server.server_close()
            thread.join(timeout=5)


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root",type=Path,default=Path(__file__).resolve().parents[1])
    run(parser.parse_args().root.resolve())
