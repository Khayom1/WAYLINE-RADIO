#!/usr/bin/env python3
"""Real Chromium startup and file-picker identity; no real session, media, or network API."""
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



class AdminHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        self.server.requests.append(("GET", path))
        if path.startswith("/api/") or path.startswith("/stream/") or "/audio/" in path:
            self.send_error(403, "API and media are disabled in this fixture")
        else:
            if path in ("/admin", "/admin/"):
                self.path = "/admin.html"
            super().do_GET()

    def do_POST(self):
        self.server.requests.append(("POST", self.path))
        self.send_error(403, "No server writes in the local demo fixture")

    do_PATCH = do_POST
    do_DELETE = do_POST



def cdp(driver, command, params):
    return driver.call("POST", "/goog/cdp/execute", {"cmd":command,"params":params})

def main():
    root = Path(__file__).resolve().parents[1] / "apps/web"
    handler = functools.partial(AdminHandler, directory=str(root))
    server = http.server.ThreadingHTTPServer(("127.0.0.1",0), handler)
    server.requests = []
    worker = threading.Thread(target=server.serve_forever, daemon=True)
    worker.start()
    origin = f"http://127.0.0.1:{server.server_port}"
    try:
        with tempfile.TemporaryDirectory(prefix="wayline-admin-scope-") as folder:
            driver=Driver(Path(folder))
            try:
                cdp(driver,"Page.addScriptToEvaluateOnNewDocument",{"source":r"""
                    window.fixtureErrors=[];window.fixtureCalls=[];window.fixturePickers=[];
                    window.addEventListener('error', e=>fixtureErrors.push(String(e.message)));
                    window.addEventListener('unhandledrejection', e=>fixtureErrors.push(String(e.reason)));
                    if(location.search==='?synthetic=1'){
                      sessionStorage.setItem('wayline-radio:api-session:v1',JSON.stringify({
                        token:'synthetic-not-a-credential',companies:[{id:'fiction',name:'Fixture company',slug:'fixture',role:'company_admin'}],user:{role:'user'}}));
                      const rights={license_verified:true,commercial_allowed:true,streaming_allowed:true,license_type:'Synthetic',license_proof_url:'https://fixture.invalid/proof',rights_holder:'Synthetic',audio_file_path:'uploads/11111111-1111-4111-8111-111111111111.mp3'};
                      const trackOne={id:'one',title:'Fixture one',artist:'Fixture',...rights,license_expires_at:'2090-01-05'};
                      const trackTwo={id:'two',title:'Fixture two',artist:'Fixture',...rights,license_expires_at:'2090-02-30'};
                      const announcement={id:'fixture-notice',status:'draft',row_version:'9',title_tg:'Матн',body_tg:'Намуна',title_ru:'Текст',body_ru:'Пример',title_en:'Text',body_en:'Example'};
                      window.fetch=async (url,options={})=>{
                        const path=new URL(url,location.href).pathname;
                        const method=options.method||'GET';
                        const body=typeof options.body==='string'?JSON.parse(options.body):null;
                        fixtureCalls.push({path,method,company:options.headers?.['x-company-id'],size:options.body?.size,body});
                        if(method==='PATCH'&&path==='/api/v1/admin/announcements/fixture-notice'){
                          Object.assign(announcement,body,{row_version:'10'});
                          return new Response('{}',{status:200});
                        }
                        const payload={
                          '/api/v1/admin/tracks':{tracks:[trackOne,trackTwo]},
                          '/api/v1/admin/stations':{stations:[]},'/api/v1/admin/sources':{sources:[]},
                          '/api/v1/admin/information':{items:[]},'/api/v1/admin/announcements':{announcements:[announcement]},
                          '/api/v1/admin/members':{members:[]},'/api/v1/admin/invitations':{invitations:[]},
                          '/api/v1/admin/audit-logs':{events:[],has_more:false},
                          '/api/v1/health':{ok:true,streaming_ready:true,workers:{collector:{status:'healthy'},broadcaster:{status:'healthy'}}}
                        }[path]||{};
                        // Synthetic transport: never forward a request or transmit a file.
                        return new Response(JSON.stringify(method==='GET'?payload:{error:'Synthetic upload intercepted'}),{status:method==='GET'?200:400});
                      };
                      const nativeClick=HTMLInputElement.prototype.click;
                      HTMLInputElement.prototype.click=function(){
                        if(this.type==='file')fixturePickers.push({node:this,active:navigator.userActivation.isActive,accept:this.accept,hidden:this.hidden});
                        return nativeClick.call(this);
                      };
                    }
                    """})
                driver.goto(origin+"/admin")
                wait_for(lambda:driver.js("return document.querySelector('#companySelect').options.length>0"),"actual full local demo startup")
                verify(driver.js("return fixtureErrors.length===0&&!sessionStorage.getItem('wayline-radio:api-session:v1')&&document.querySelector('#teamNav').hidden"),"matching main markup initializes with no API session and hidden private tools")
                driver.click("#apiConnect")
                wait_for(lambda:driver.js("return document.querySelector('#apiLoginDialog').open"),"explicit login dialog opens")
                driver.click("#apiLoginCancel")
                verify(driver.js("return !document.querySelector('#apiLoginDialog').open && !sessionStorage.getItem('wayline-radio:api-session:v1')"),"Cancel closes without login or credentials")
                driver.goto(origin+"/admin?synthetic=1")
                wait_for(lambda:driver.js("return document.querySelector('#modeLabel').classList.contains('connected')"),"fixture-only company state initialized")
                verify(driver.js("return fixtureErrors.length===0 && !document.querySelector('#teamNav').hidden"),"full synthetic scoped dashboard initializes")
                driver.click('[data-page="library"]')
                wait_for(lambda:driver.js("return document.querySelectorAll('[data-action=upload-track-audio]').length===2"),"synthetic tracks ready")
                verify(driver.js("""const rows=[...document.querySelectorAll('#trackRows tr')];return rows.find(r=>r.innerText.includes('Fixture one')).innerText.includes('Eligible')&&rows.find(r=>r.innerText.includes('Fixture two')).innerText.includes('Blocked');"""),"ordinary valid date and impossible date get distinct rights labels")
                # Verify actual browser DOM wording across the three UI locales.
                driver.click('[data-page="rights"]')
                for lang,reason,badge in (
                    ("en","License expired or invalid expiry date","Blocked"),
                    ("ru","Лицензия истекла или дата недействительна","Заблокировано"),
                    ("tg","Муҳлати иҷозатнома гузаштааст ё сана нодуруст аст","Манъ шудааст")):
                    driver.js("const e=document.querySelector('#languageSelect');e.value=arguments[0];e.dispatchEvent(new Event('change',{bubbles:true}));",lang)
                    verify(driver.js("return document.querySelector('#blockedRows').innerText.includes(arguments[0]) && document.querySelector('#trackRows').innerText.includes(arguments[1])",reason,badge),"localized rights evidence "+lang)
                driver.click('[data-page="overview"]')
                driver.js("const e=document.querySelector('#languageSelect');e.value='en';e.dispatchEvent(new Event('change',{bubbles:true}));")
                wait_for(lambda:driver.js("return document.querySelector('#readinessList').innerText.includes('API responded')"),"synthetic health observation received")
                for lang,labels in (
                    ("en",["API responded","Streaming HTTP reachable","Recent heartbeat","Not checked"]),
                    ("ru",["API ответил","HTTP сервера доступен","Недавний сигнал","Не проверено"]),
                    ("tg",["API ҷавоб дод","HTTP-и сервер дастрас","Сигнали нав","Санҷида нашудааст"])):
                    driver.js("const e=document.querySelector('#languageSelect');e.value=arguments[0];e.dispatchEvent(new Event('change',{bubbles:true}));",lang)
                    verify(driver.js("const text=document.querySelector('#readinessList').innerText;return arguments[0].every(label=>text.includes(label));",labels),"localized health observation without playback claim "+lang)
                driver.js("const e=document.querySelector('#languageSelect');e.value='en';e.dispatchEvent(new Event('change',{bubbles:true}));")
                cdp(driver,"Emulation.setTimezoneOverride",{"timezoneId":"Asia/Dushanbe"})
                driver.click('[data-page="announcements"]')
                wait_for(lambda:driver.js("return !!document.querySelector('[data-action=schedule-announcement][data-id=fixture-notice]')"),"synthetic announcement ready")
                driver.js("window.prompt=()=> '2090-01-05T08:00'")
                driver.click('[data-action="schedule-announcement"][data-id="fixture-notice"]')
                wait_for(lambda:driver.js("return fixtureCalls.filter(x=>x.method==='PATCH').length===1"),"one intercepted synthetic schedule")
                verify(driver.js("""const [p]=fixtureCalls.filter(x=>x.method==='PATCH');return p.path==='/api/v1/admin/announcements/fixture-notice'&&p.company==='fiction'&&p.body.status==='scheduled'&&p.body.row_version==='9'&&p.body.scheduled_at==='2090-01-05T03:00:00.000Z';"""),"device local Dushanbe date maps to exact UTC and scoped row version")
                wait_for(lambda:driver.js("return document.querySelector('#modeLabel').classList.contains('connected')"),"synthetic schedule refresh")
                driver.click('[data-page="library"]')
                wait_for(lambda:driver.js("return document.querySelectorAll('[data-action=upload-track-audio]').length===2"),"synthetic tracks remain ready")
                cdp(driver,"Page.enable",{})
                cdp(driver,"Page.setInterceptFileChooserDialog",{"enabled":True})
                driver.click('[data-action="upload-track-audio"][data-id="one"]')
                driver.click('[data-action="upload-track-audio"][data-id="two"]')
                verify(driver.js("""const [a,b]=fixturePickers;return fixturePickers.length===2&&a.node!==b.node&&
                    !a.node.isConnected&&b.node===document.querySelector('#trackAudioFile')&&a.active&&b.active&&
                    a.hidden&&b.hidden&&a.accept===b.accept&&a.accept.includes('audio/mpeg');"""),"explicit native clicks create distinct hidden file chooser nodes with original accept attribute")
                verify(driver.js("""const [a,b]=fixturePickers;function select(node){const d=new DataTransfer();d.items.add(new File([], 'synthetic.empty',{type:'application/octet-stream'}));node.files=d.files;node.dispatchEvent(new Event('change',{bubbles:true}));}
                    window.fixtureSelect=select;select(a.node);a.node.dispatchEvent(new Event('cancel',{bubbles:true}));
                    return !fixtureCalls.some(x=>x.method==='POST');"""),"stale detached actual DOM change/cancel does not send even synthetic request")
                driver.js("fixtureSelect(fixturePickers[1].node)")
                wait_for(lambda:driver.js("return fixtureCalls.filter(x=>x.method==='POST').length===1"),"current chooser consumes exactly one synthetic request")
                verify(driver.js("""const p=fixtureCalls.filter(x=>x.method==='POST');return p.length===1&&p[0].path==='/api/v1/admin/tracks/two/audio'&&p[0].company==='fiction'&&p[0].size===0;"""),"current exact track/company and zero-byte synthetic object only; no network API")
                driver.js("fixtureSelect(fixturePickers[1].node)")
                verify(driver.js("return fixtureCalls.filter(x=>x.method==='POST').length===1&&fixtureErrors.length===0"),"same chooser cannot consume twice; zero uncaught errors")
                verify(not any(method!="GET" or path.startswith("/api/") or path.startswith("/stream/") or "/audio/" in path for method,path in server.requests),"zero actual API/media requests or writes to loopback server")
            finally:
                driver.close()
    finally:
        server.shutdown();server.server_close();worker.join(timeout=5)

if __name__=="__main__":
    main()
