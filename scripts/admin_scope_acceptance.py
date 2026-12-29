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
                        token:'synthetic-not-a-credential',companies:[{id:'fiction',name:'Fixture company',slug:'fixture',role:'company_admin'},{id:'fiction-b',name:'Second fixture company',slug:'fixture-b',role:'company_admin'}],user:{role:'user',id:'00000000-0000-4000-8000-000000000001'}}));
                      const rights={license_verified:true,commercial_allowed:true,streaming_allowed:true,license_type:'Synthetic',license_proof_url:'https://fixture.invalid/proof',rights_holder:'Synthetic',audio_file_path:'uploads/11111111-1111-4111-8111-111111111111.mp3'};
                      const trackOne={id:'6d8ab062-0f16-4fa9-ae27-cdd3be0039a0',company_id:'fiction',row_version:'55',title:'Fixture one',artist:'Fixture',composer:'',album:'',category_name:'all',category_id:'7d8ab062-0f16-4fa9-ae27-cdd3be0039a0',license_source:'',audio_url:null,is_active:true,broadcast_eligible:true,...rights,license_expires_at:'2090-01-05'};window.fixtureTrackEdit={kind:'unknown',row:trackOne};
                      const trackTwo={id:'two',company_id:'fiction',is_active:true,broadcast_eligible:false,title:'Fixture two',artist:'Fixture',category_name:null,...rights,license_expires_at:'2090-02-30'};
                      const announcement={id:'fixture-notice',company_id:'fiction',status:'draft',row_version:'9',priority:2,scheduled_at:null,expires_at:null,title_tg:'Матн',body_tg:'Намуна',title_ru:'Текст',body_ru:'Пример',title_en:'Text',body_en:'Example'};
                      window.fixtureNotice=announcement;
                      window.fixtureInfo={id:'fixture-info',company_id:'fiction',row_version:'17',status:'pending',original_language:'en',
                        title_original:'Original title',body_original:'Original body',title_tg:'',body_tg:'',title_ru:'',body_ru:'',title_en:'',body_en:'',source_name:'Synthetic source',source_url:'https://fixture.invalid/entry',audio_files:{}};
                      const reviewRow={...announcement,id:'fixture-review',row_version:'103',priority:4,expires_at:'2090-12-31T00:00:00.000Z',
                        body_tg:'Сатри аввал <literal>\r\nСатри дуюм',body_ru:'Первая строка\nВторая строка',body_en:'First line\nSecond line'};
                      window.fixtureReview={row:reviewRow,kind:'unknown',confirms:[],accept:false,release:null,settled:false,bodyTaskComplete:false};
                      window.fixtureAnalytics={hold30:false,release:null,partial:false};
                      window.fixtureSources={mode:'unknown',rows:[]};
                      window.fixtureUploadMode='unknown';window.fixtureArchiveMode='unknown';window.fixtureArchived=false;
                      window.fixtureAudit={mode:'overlap',reads:[]};
                      window.fixtureTeam={mode:'exact',reads:[],members:[
                        {id:'00000000-0000-4000-8000-000000000001',email:'self@example.invalid',role:'company_admin',created_at:'2026-12-27T00:00:00.000Z'},
                        {id:'00000000-0000-4000-8000-000000000002',email:'member@example.invalid',role:'viewer',created_at:'2026-12-27T00:00:00.000Z'},
                        {id:'00000000-0000-4000-8000-000000000004',email:'other-member@example.invalid',role:'editor',created_at:'2026-12-27T00:00:00.000Z'}],
                        invitations:[{id:'00000000-0000-4000-8000-000000000003',email:'invite@example.invalid',role:'editor',created_at:'2026-12-27T00:00:00.000Z',expires_at:'2027-01-03T00:00:00.000Z',accepted_at:null,revoked_at:null},
                        {id:'00000000-0000-4000-8000-000000000005',email:'other-invite@example.invalid',role:'viewer',created_at:'2026-12-27T00:00:00.000Z',expires_at:'2027-01-03T00:00:00.000Z',accepted_at:null,revoked_at:null}]};
                      window.fixtureStation={kind:'unknown',row:{id:'fixture-station',company_id:'fiction',row_version:'20',name:'Fixture station',slug:'fixture-station',description:'Synthetic station',is_active:true,stream_url:null,is_live:false}};

                      window.confirm=message=>{fixtureReview.confirms.push(message);return fixtureReview.accept};
                      window.fetch=async (url,options={})=>{
                        const path=new URL(url,location.href).pathname;
                        const method=options.method||'GET';
                        const body=typeof options.body==='string'?JSON.parse(options.body):null;
                        fixtureCalls.push({path,method,company:options.headers?.['x-company-id'],size:options.body?.size,body,cache:options.cache,redirect:options.redirect});
                        if(method==='GET'&&(path==='/api/v1/admin/members'||path==='/api/v1/admin/invitations')){
                          const kind=path.endsWith('/members')?'members':'invitations',scoped=options.headers?.['x-company-id']==='fiction';
                          fixtureTeam.reads.push({kind,company:options.headers?.['x-company-id'],cache:options.cache,redirect:options.redirect});
                          if(fixtureTeam.mode==='invalid'&&kind==='invitations')return new Response('{}',{status:206});
                          return new Response(JSON.stringify({[kind]:scoped?fixtureTeam[kind]:[]}),{status:200});
                        }
                        if(method==='PATCH'&&path==='/api/v1/admin/members/00000000-0000-4000-8000-000000000002'){
                          if(options.headers?.['x-company-id']!=='fiction'||body.role!=='editor')return new Response('{}',{status:403});
                          fixtureTeam.members[1].role=body.role;return new Response(JSON.stringify({ok:true,role:body.role}),{status:200});
                        }
                        if(method==='GET'&&path==='/api/v1/admin/audit-logs'){
                          const query=new URL(url,location.href).searchParams,limit=Number(query.get('limit')),offset=Number(query.get('offset'));
                          fixtureAudit.reads.push({limit,offset,company:options.headers?.['x-company-id'],cache:options.cache,redirect:options.redirect});
                          const row=id=>({id:String(id),action:'Synthetic audit '+id,entity_type:'fixture',entity_id:null,details:{},created_at:'2026-12-27T00:00:00.000Z',email:id===99?'':id===98?' \t ':id===97?'fixture<&@example.invalid':null});
                          const scoped=options.headers?.['x-company-id']==='fiction';
                          const events=!scoped?[]:offset===0?Array.from({length:50},(_,i)=>row(100-i)):fixtureAudit.mode==='overlap'?[row(51),row(50)]:[row(50)];
                          return new Response(JSON.stringify({events,limit,offset,has_more:scoped&&offset===0}),{status:200});
                        }
                        if(method==='POST'&&path==='/api/v1/admin/sources'){
                          if(options.headers?.['x-company-id']!=='fiction')return new Response('{}',{status:403});
                          if(fixtureSources.mode==='unknown')return new Response('{}',{status:202});
                          const row={id:'6d8ab062-0f16-4fa9-ae27-cdd3be0039a0',company_id:'fiction',...body,is_enabled:true,last_checked_at:null,last_error:null};
                          fixtureSources.rows.push(row);
                          return new Response(JSON.stringify({source:row}),{status:201});
                        }
                        if(method==='PATCH'&&path==='/api/v1/admin/stations/fixture-station'){
                          if(options.headers?.['x-company-id']!=='fiction')return new Response('{}',{status:403});
                          if(fixtureStation.kind==='unknown')return new Response('{}',{status:202});
                          if(body.row_version!==fixtureStation.row.row_version)return new Response('{}',{status:409});
                          const {row_version,...fields}=body;
                          fixtureStation.row={...fixtureStation.row,...fields,row_version:String(Number(row_version)+1)};
                          fixtureStation.row.is_live=fixtureStation.row.stream_url?null:false;
                          return new Response(JSON.stringify({station:fixtureStation.row}),{status:200});
                        }
                        if(method==='PATCH'&&path==='/api/v1/admin/tracks/'+trackOne.id){
                          if(options.headers?.['x-company-id']!=='fiction')return new Response('{}',{status:403});
                          if(fixtureTrackEdit.kind==='unknown')return new Response('{}',{status:202});
                          if(body.row_version!==trackOne.row_version)return new Response('{}',{status:409});
                          const {row_version,category,...fields}=body;
                          Object.assign(trackOne,fields,{row_version:String(Number(row_version)+1),category_name:category,category_id:category?'7d8ab062-0f16-4fa9-ae27-cdd3be0039a0':null});
                          const {category_name,...track}=trackOne;
                          return new Response(JSON.stringify({track,broadcast_eligible:false,policy_reason:'synthetic'}),{status:200});
                        }
                        if(method==='PATCH'&&path==='/api/v1/admin/information/fixture-info'){
                          if(options.headers?.['x-company-id']!=='fiction')return new Response('{}',{status:403});
                          if(body.row_version!==fixtureInfo.row_version)return new Response('{}',{status:409});
                          const {row_version,...fields}=body;Object.assign(fixtureInfo,fields,{row_version:String(Number(row_version)+1)});
                          return new Response(JSON.stringify({item:fixtureInfo}),{status:200});
                        }
                        if(method==='PATCH'&&path==='/api/v1/admin/announcements/fixture-notice'){
                          Object.assign(announcement,body,{row_version:String(Number(announcement.row_version)+1)});
                          return new Response(JSON.stringify({announcement}),{status:200});
                        }
                        if(method==='PATCH'&&path==='/api/v1/admin/announcements/fixture-review'){
                          if(options.headers?.['x-company-id']!=='fiction')return new Response('{}',{status:403});
                          if(fixtureReview.kind==='unknown')return new Response('{}',{status:202});
                          const row={...fixtureReview.row,status:'approved',row_version:String(Number(fixtureReview.row.row_version)+1)};
                          const held=fixtureReview.kind==='held';
                          if(held){
                            await new Promise(resolve=>{fixtureReview.release=resolve});
                            fixtureReview.settled=true;
                          }else if(fixtureReview.kind==='exact'){fixtureReview.row=row}
                          const response=new Response(JSON.stringify({announcement:row}),{status:200});
                          if(held){
                            // Observe the real response body and a subsequent browser task.
                            // The application lease is lexical/private, not a Window property.
                            const readJson=response.json.bind(response);
                            response.json=async()=>{
                              const payload=await readJson();
                              setTimeout(()=>{fixtureReview.bodyTaskComplete=true},0);
                              return payload;
                            };
                          }
                          return response;
                        }
                        if(method==='GET'&&path==='/api/v1/admin/analytics'){
                          const days=Number(new URL(url,location.href).searchParams.get('days')||7);
                          if(days===30&&fixtureAnalytics.hold30)await new Promise(resolve=>{fixtureAnalytics.release=resolve});
                          return new Response(JSON.stringify({days,stations:[{id:'synthetic-station',name:'Synthetic station',
                            sessions:days,active_listeners:0,listening_seconds:'120',average_session_seconds:10,sessions_24h:0}],
                            daily:Array.from({length:fixtureAnalytics.partial?days-1:days},(_,i)=>({station_id:'synthetic-station',station_name:'Synthetic station',day:new Date(Date.UTC(2026,11,27-days+1+i)).toISOString().slice(0,10),sessions:i===days-1?days:0,listening_seconds:i===days-1?'120':'0'}))}),{status:200});
                        }
                        if(method==='POST'&&path==='/api/v1/admin/tracks/two/audio'){
                          if(options.headers?.['x-company-id']!=='fiction')return new Response('{}',{status:403});
                          if(fixtureUploadMode==='unknown')return new Response('{}',{status:202});
                          if(fixtureUploadMode==='http')return new Response(JSON.stringify({error:'Synthetic audit after commit failed'}),{status:503});
                          if(fixtureUploadMode==='transport')throw new TypeError('Synthetic response lost');
                          trackTwo.audio_file_path='uploads/22222222-2222-4222-8222-222222222222.mp3';trackTwo.has_audio_file=true;
                          return new Response(JSON.stringify({track:{...trackTwo},broadcast_eligible:false}),{status:200});
                        }
                        if(method==='DELETE'&&path==='/api/v1/admin/tracks/'+trackOne.id){
                          if(options.headers?.['x-company-id']!=='fiction')return new Response('{}',{status:403});
                          if(fixtureArchiveMode==='unknown')return new Response('{}',{status:202});
                          if(fixtureArchiveMode==='malformed-list')return new Response(JSON.stringify({ok:true}),{status:200});
                          fixtureArchived=true;return new Response(JSON.stringify({ok:true}),{status:200});
                        }
                        if(method==='GET'&&path==='/api/v1/admin/tracks'&&fixtureArchiveMode==='malformed-list')return new Response('{}',{status:200});
                        const payload={
                          '/api/v1/admin/tracks':{tracks:(fixtureUploadMode==='missing'?[trackOne]:[trackOne,trackTwo]).filter(t=>!fixtureArchived||t!==trackOne)},
                          '/api/v1/admin/stations':{stations:options.headers?.['x-company-id']==='fiction'?[{...fixtureStation.row}]:[]},'/api/v1/admin/sources':{sources:options.headers?.['x-company-id']==='fiction'?fixtureSources.rows:[]},
                          '/api/v1/admin/information':{items:options.headers?.['x-company-id']==='fiction'?[{...fixtureInfo}]:[]},'/api/v1/admin/announcements':{announcements:options.headers?.['x-company-id']==='fiction'?[announcement,{...fixtureReview.row}]:[]},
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
                # Actual local-demo DOM drawer behavior: no account or API.
                def drawer_key(key):
                    driver.call("POST","/actions",{"actions":[{"type":"key","id":"drawer-keys","actions":[{"type":"keyDown","value":key},{"type":"keyUp","value":key}]}]})
                for language,open_label,close_label,navigation_label,company_label,language_label in (
                    ("en","Open menu","Close menu","Main navigation","Selected company","Language"),
                    ("ru","Открыть меню","Закрыть меню","Основная навигация","Выбранная компания","Язык интерфейса"),
                    ("tg","Кушодани меню","Пӯшидани меню","Паймоиши асосӣ","Ширкати интихобшуда","Забони интерфейс")):
                    driver.js("window.fixtureNavigationCompany=document.querySelector('#companySelect').value;const e=document.querySelector('#languageSelect');e.value=arguments[0];e.dispatchEvent(new Event('change',{bubbles:true}));",language)
                    verify(driver.js("""const c=document.querySelector('#companySelect'),l=document.querySelector('#languageSelect');
                      return document.documentElement.lang===arguments[0]&&document.querySelector('nav.nav').getAttribute('aria-label')===arguments[1]&&c.getAttribute('aria-label')===arguments[2]&&l.getAttribute('aria-label')===arguments[3]&&c.value===fixtureNavigationCompany&&fixtureCalls.length===0;""",language,navigation_label,company_label,language_label),"localized navigation and selector labels preserve demo scope "+language)
                    for width in (320,360):
                        cdp(driver,"Emulation.setDeviceMetricsOverride",{"width":width,"height":800,"deviceScaleFactor":1,"mobile":False})
                        wait_for(lambda:driver.js("""const s=document.querySelector('#sidebar'),b=document.querySelector('#menuBtn');
                          return s.inert&&s.getAttribute('aria-hidden')==='true'&&getComputedStyle(s).visibility==='hidden'&&b.getAttribute('aria-expanded')==='false'&&b.getAttribute('aria-label')===arguments[0];""",open_label),"collapsed mobile disclosure "+language+str(width))
                        verify(driver.js("""const m=document.querySelector('#modeLabel'),s=document.querySelector('#sidebarMode'),t=document.querySelector('.topbar'),r=m.getBoundingClientRect(),b=t.getBoundingClientRect(),style=getComputedStyle(m);
                          const controls=['#apiConnect','#companySelect','#languageSelect','#menuBtn'].map(id=>document.querySelector(id).getBoundingClientRect());
                          return style.display!=='none'&&style.visibility==='visible'&&r.width>0&&r.height>0&&r.left>=0&&r.right<=innerWidth+1&&r.top>=b.top-1&&r.bottom<=b.bottom+1&&t.scrollWidth<=t.clientWidth+1&&m.textContent===s.textContent&&m.textContent.trim().length>0&&controls.every(c=>c.width>0&&c.height>0&&(r.right<=c.left+1||r.left>=c.right-1||r.bottom<=c.top+1||r.top>=c.bottom-1))&&document.querySelector('#sidebar').inert&&!document.querySelector('#overview').classList.contains('hidden')&&document.querySelector('#companySelect').value===fixtureNavigationCompany&&fixtureCalls.length===0;"""),"mobile mode status visible without controls overlap or scope change "+language+str(width))
                        verify(driver.js("""const b=document.querySelector('#menuBtn');b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect();
                          return r.width>=44&&r.height>=44&&b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));"""),"mobile menu 44px target "+language+str(width))
                        driver.click("#menuBtn")
                        wait_for(lambda:driver.js("const s=document.querySelector('#sidebar');return !s.inert&&s.getBoundingClientRect().left>=-1"),"opened drawer settles on-screen")
                        verify(driver.js("""const s=document.querySelector('#sidebar'),b=document.querySelector('#menuBtn');
                          return !s.inert&&!s.hasAttribute('aria-hidden')&&b.getAttribute('aria-expanded')==='true'&&b.getAttribute('aria-label')===arguments[0]&&document.activeElement===s.querySelector('[aria-current=page]');""",close_label),"opened menu focuses actual current navigation "+language+str(width))
                        verify(driver.js("""const b=document.querySelector('#drawerClose'),r=b.getBoundingClientRect();return !b.hidden&&b.getAttribute('aria-label')===arguments[0]&&r.width>=44&&r.height>=44&&b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));""",close_label),"actual visible drawer-close target")
                        driver.click("#drawerClose")
                        verify(driver.js("return document.activeElement===document.querySelector('#menuBtn')&&document.querySelector('#sidebar').inert"),"pointer close restores toggle focus")
                        driver.click("#menuBtn")
                        wait_for(lambda:driver.js("const s=document.querySelector('#sidebar');return !s.inert&&s.getBoundingClientRect().left>=-1"),"opened drawer settles on-screen")
                        drawer_key("\ue00c")
                        verify(driver.js("return document.activeElement===document.querySelector('#menuBtn')&&document.querySelector('#sidebar').inert"),"Escape restores toggle focus")
                        drawer_key("\ue004")
                        verify(driver.js("return !document.querySelector('#sidebar').contains(document.activeElement)"),"Tab skips closed drawer")
                        driver.click("#menuBtn")
                        wait_for(lambda:driver.js("const s=document.querySelector('#sidebar');return !s.inert&&s.getBoundingClientRect().left>=-1"),"opened drawer settles on-screen")
                        driver.click('[data-page="announcements"]')
                        verify(driver.js("return !document.querySelector('#announcements').classList.contains('hidden')&&document.querySelector('#sidebar').inert&&document.activeElement===document.querySelector('#menuBtn')"),"mobile navigation closes disclosure without hidden focus")
                        driver.click("#menuBtn")
                        wait_for(lambda:driver.js("const s=document.querySelector('#sidebar');return !s.inert&&s.getBoundingClientRect().left>=-1"),"opened drawer settles before overview")
                        driver.click('[data-page="overview"]')
                        verify(driver.js("return !document.querySelector('#overview').classList.contains('hidden')&&document.querySelector('#sidebar').inert"),"overview restored in local demo")
                driver.click("#menuBtn")
                wait_for(lambda:driver.js("const s=document.querySelector('#sidebar');return !s.inert&&s.getBoundingClientRect().left>=-1"),"drawer visible for desktop resize")
                driver.js("document.querySelector('#drawerClose').focus()")
                verify(driver.js("return document.activeElement===document.querySelector('#drawerClose')"),"actual close control focused before desktop resize")
                cdp(driver,"Emulation.clearDeviceMetricsOverride",{})
                wait_for(lambda:driver.js("""const s=document.querySelector('#sidebar');return !s.inert&&!s.hasAttribute('aria-hidden')&&getComputedStyle(s).visibility==='visible'&&document.activeElement===s.querySelector('[aria-current=page]');"""),"desktop navigation access and visible focus restored")
                verify(driver.js("""const m=document.querySelector('#modeLabel'),style=getComputedStyle(m),r=m.getBoundingClientRect();return r.width>0&&r.height>0&&style.visibility==='visible'&&style.fontSize==='8px'&&style.whiteSpace==='nowrap'&&m.textContent===document.querySelector('#sidebarMode').textContent&&fixtureCalls.length===0;"""),"desktop mode status retains original presentation")
                driver.js("const e=document.querySelector('#languageSelect');e.value='en';e.dispatchEvent(new Event('change',{bubbles:true}));")
                verify(driver.js("return fixtureCalls.length===0&&fixtureErrors.length===0"),"drawer navigation sends no private requests")
                driver.click("#apiConnect")
                wait_for(lambda:driver.js("return document.querySelector('#apiLoginDialog').open"),"explicit login dialog opens")
                driver.click("#apiLoginCancel")
                verify(driver.js("return !document.querySelector('#apiLoginDialog').open && !sessionStorage.getItem('wayline-radio:api-session:v1')"),"Cancel closes without login or credentials")
                # Synthetic auth transport is installed before any form submit.
                # No raw password/body is retained by the fixture or forwarded.
                driver.js("""window.fixtureLogin={original:window.fetch,requests:[],pending:[],unexpected:[]};
                  window.fetch=(url,options={})=>{const path=new URL(url,location.href).pathname;
                    if(path!=='/api/v1/auth/login'||options.method!=='POST'){fixtureLogin.unexpected.push(path);throw new Error('Unexpected fixture login transport');}
                    fixtureLogin.requests.push({path,method:options.method});
                    return new Promise(resolve=>fixtureLogin.pending.push(resolve));};""")
                try:
                    for locale,title,notice in (
                        ("en","Connect to WAYLINE API","Sign-in could not be verified. Check your email, password and access."),
                        ("ru","Подключение к WAYLINE API","Не удалось подтвердить вход. Проверьте почту, пароль и доступ."),
                        ("tg","Пайвастшавӣ ба WAYLINE API","Воридшавӣ тасдиқ нашуд. Почта, рамз ва дастрасиро санҷед."),
                    ):
                        driver.js("const e=document.querySelector('#languageSelect');e.value=arguments[0];e.dispatchEvent(new Event('change',{bubbles:true}));",locale)
                        driver.click("#apiConnect")
                        verify(driver.js("return document.querySelector('#apiLoginDialog').open&&document.activeElement.id==='apiLoginEmail'&&document.querySelector('#apiLoginTitle').textContent===arguments[0]",title),"localized native modal and immediate visible email focus "+locale)
                        driver.js("""document.querySelector('#apiLoginEmail').value='synthetic@example.invalid';
                          document.querySelector('#apiLoginPassword').value='not-a-credential';
                          document.querySelector('#apiLoginForm').requestSubmit();""")
                        wait_for(lambda:driver.js("return fixtureLogin.pending.length===1&&document.querySelector('#apiLoginStatus').textContent.length>0"),"latest synthetic sign-in busy status")
                        driver.js("fixtureLogin.pending.shift()(new Response(JSON.stringify({error:'Synthetic private error marker'}),{status:401}))")
                        wait_for(lambda:driver.js("return document.querySelector('#apiLoginDialog').open&&document.querySelector('#apiLoginStatus').textContent===arguments[0]",notice),"persistent actual modal sign-in error "+locale)
                        verify(driver.js("return document.querySelector('#apiLoginStatus').getAttribute('role')==='status'&&document.querySelector('#apiLoginStatus').getBoundingClientRect().height>0&&!document.querySelector('#apiLoginStatus').textContent.includes('Synthetic private error marker')&&!sessionStorage.getItem('wayline-radio:api-session:v1')"),"in-dialog visible live status, no raw server text or stored session")
                        if locale=="en":
                            driver.js("document.querySelector('#apiLoginDialog').close();document.querySelector('#apiConnect').click()")
                            verify(driver.js("return document.querySelector('#apiLoginDialog').open&&document.querySelector('#apiLoginPassword').value===''"),"fresh reopen clears settled retired password")
                            driver.js("document.querySelector('#apiLoginPassword').value='fresh-synthetic-value'")
                            verify(driver.js("return document.querySelector('#apiLoginPassword').value==='fresh-synthetic-value'"),"queued previous close does not clear reopened entry")
                        driver.click("#apiLoginCancel")
                        verify(driver.js("return !document.querySelector('#apiLoginDialog').open&&document.querySelector('#apiLoginStatus').textContent===''&&document.querySelector('#apiLoginPassword').value===''"),"Cancel clears dialog status and password")
                    driver.js("const e=document.querySelector('#languageSelect');e.value='en';e.dispatchEvent(new Event('change',{bubbles:true}));")
                    driver.click("#apiConnect")
                    driver.js("""document.querySelector('#apiLoginEmail').value='synthetic@example.invalid';
                      document.querySelector('#apiLoginPassword').value='not-a-credential';
                      document.querySelector('#apiLoginForm').requestSubmit();""")
                    wait_for(lambda:driver.js("return fixtureLogin.pending.length===1"),"old intercepted sign-in held")
                    driver.js("""document.querySelector('#apiLoginDialog').close();document.querySelector('#apiConnect').click();
                      document.querySelector('#apiLoginPassword').focus();
                      fixtureLogin.pending.shift()(new Response(JSON.stringify({token:'synthetic-not-a-real-token',companies:[{id:'fiction'}],user:{role:'user'}}),{status:200}));""")
                    verify(driver.js("return document.querySelector('#apiLoginDialog').open&&document.activeElement.id==='apiLoginPassword'&&document.querySelector('#apiLoginStatus').textContent===''&&!sessionStorage.getItem('wayline-radio:api-session:v1')&&fixtureLogin.requests.length===4&&fixtureLogin.unexpected.length===0"),"native close/reopen retires old auth and never steals new password focus")
                    driver.click("#apiLoginCancel")
                    driver.click("#apiConnect")
                    driver.js("""document.querySelector('#apiLoginEmail').value='synthetic@example.invalid';
                      document.querySelector('#apiLoginPassword').value='not-a-credential';
                      document.querySelector('#apiLoginForm').requestSubmit();""")
                    wait_for(lambda:driver.js("return fixtureLogin.pending.length===1"),"second old intercepted sign-in held")
                    driver.js("""document.querySelector('#apiLoginDialog').close();
                      fixtureLogin.pending.shift()(new Response(JSON.stringify({token:'synthetic-not-a-real-token',companies:[{id:'fiction'}],user:{role:'user'}}),{status:200}));""")
                    wait_for(lambda:driver.js("return !document.querySelector('#apiLoginDialog').open&&document.querySelector('#apiLoginStatus').textContent===''"),"native close-only retires held auth before queued handling")
                    verify(driver.js("return fixtureLogin.requests.length===5&&fixtureLogin.unexpected.length===0&&document.querySelector('#apiLoginPassword').value===''&&!sessionStorage.getItem('wayline-radio:api-session:v1')"),"closed modal cannot establish tentative private connection")
                finally:
                    driver.js("window.fetch=fixtureLogin.original")
                driver.goto(origin+"/admin?synthetic=1")
                wait_for(lambda:driver.js("return document.querySelector('#modeLabel').classList.contains('connected')"),"fixture-only company state initialized")
                verify(driver.js("return fixtureErrors.length===0 && !document.querySelector('#teamNav').hidden"),"full synthetic scoped dashboard initializes")
                driver.click('[data-page="team"]')
                member_change='[data-action="change-member-role"][data-id="00000000-0000-4000-8000-000000000002"]'
                wait_for(lambda:driver.js("return !!document.querySelector(arguments[0])&&document.querySelector('#teamMembers').innerText.includes('self@example.invalid')&&document.querySelector('#invitationList').innerText.includes('invite@example.invalid')",member_change),"exact scoped synthetic Team lists")
                verify(driver.js("return !document.querySelector(arguments[0])",'[data-id="00000000-0000-4000-8000-000000000001"][data-action]'),"self membership has no change or remove control")
                # No activation: check the actual computed accessible names and focus on the scoped fake rows.
                team_actions=("change-member-role","remove-member","revoke-invitation")
                team_targets=((("002","member@example.invalid"),("004","other-member@example.invalid")),
                              (("002","member@example.invalid"),("004","other-member@example.invalid")),
                              (("003","invite@example.invalid"),("005","other-invite@example.invalid")))
                requests_before=driver.js("return fixtureCalls.length")
                try:
                    for language,labels in (("en",("Change role","Remove member","Revoke invitation")),
                                            ("ru",("Изменить роль","Удалить участника","Отозвать приглашение")),
                                            ("tg",("Тағйири нақш","Ҳазфи аъзо","Бекор кардани даъват"))):
                        driver.js("const e=document.querySelector('#languageSelect');e.value=arguments[0];e.dispatchEvent(new Event('change',{bubbles:true}));",language)
                        for width in (320,360):
                            cdp(driver,"Emulation.setDeviceMetricsOverride",{"width":width,"height":800,"deviceScaleFactor":1,"mobile":False})
                            wait_for(lambda:driver.js("return window.innerWidth===arguments[0]&&!document.querySelector('#team').classList.contains('hidden')",width),"compact synthetic Team "+language+str(width))
                            for action,label,targets in zip(team_actions,labels,team_targets):
                                names=[]
                                for suffix,email in targets:
                                    selector=f'[data-action="{action}"][data-id="00000000-0000-4000-8000-000000000{suffix}"]'
                                    item=driver.call("POST","/element",{"using":"css selector","value":selector})
                                    ident=item["element-6066-11e4-a52e-4f735466cecf"]
                                    computed=driver.call("GET",f"/element/{ident}/computedlabel")
                                    names.append(computed)
                                    verify(computed==label+": "+email,"contextual computed name "+language+str(width)+action+suffix)
                                    verify(driver.js("const b=document.querySelector(arguments[0]);b.focus();return document.activeElement===b&&b.textContent===arguments[1]&&b.closest('.list-row').querySelector('strong').textContent===arguments[2]",selector,label,email),"focusable action and unchanged visible row "+suffix)
                                verify(len(set(names))==2,"distinct contextual names "+action)
                    verify(driver.js("return fixtureCalls.length===arguments[0]",requests_before),"context review emits no synthetic API requests")
                finally:
                    cdp(driver,"Emulation.clearDeviceMetricsOverride",{})
                    driver.js("const e=document.querySelector('#languageSelect');e.value='en';e.dispatchEvent(new Event('change',{bubbles:true}));")
                driver.js("window.fixtureTeamPrompt=window.prompt;window.fixtureTeamConfirm=window.confirm;window.confirm=()=>true;window.prompt=()=>{document.querySelector('[data-page=library]').click();document.querySelector('[data-page=team]').click();return 'editor'}")
                driver.click(member_change)
                verify(driver.js("return !fixtureCalls.some(c=>c.method==='PATCH'&&c.path.includes('/admin/members/'))"),"observed Team navigation ABA during role prompt sends no mutation")
                driver.js("fixtureTeam.mode='invalid'")
                driver.click('#refreshTeam')
                wait_for(lambda:driver.js("return document.querySelector('#teamListStatus').textContent.includes('could not be verified')&&!document.querySelector(arguments[0])&&document.querySelector('#modeLabel').classList.contains('connected')",member_change),"malformed invitation read removes stale Team controls without false empty")
                verify(driver.js("return !document.querySelector('#teamMembers').innerText.includes('member@example.invalid')&&!document.querySelector('#invitationList').innerText.includes('invite@example.invalid')"),"no stale private rows projected")
                driver.js("fixtureTeam.mode='exact';window.prompt=()=> 'editor'")
                driver.click('#refreshTeam')
                wait_for(lambda:driver.js("return !!document.querySelector(arguments[0])&&!document.querySelector(arguments[0]).disabled&&document.querySelector('#modeLabel').classList.contains('connected')",member_change),"explicit fresh exact Team list restores controls")
                driver.click(member_change)
                wait_for(lambda:driver.js("return fixtureTeam.members[1].role==='editor'&&document.querySelector('#teamMembers').innerText.includes('editor')&&document.querySelector('#toast').textContent.includes('server acknowledged the access change')"),"exact intercepted role receipt and new verified Team lists")
                verify(driver.js("return fixtureCalls.filter(c=>c.method==='PATCH'&&c.path.includes('/admin/members/')).length===1&&fixtureCalls.filter(c=>c.method==='PATCH'&&c.path.includes('/admin/members/')).every(c=>c.company==='fiction'&&c.cache==='no-store'&&c.redirect==='error'&&c.body.role==='editor')&&fixtureTeam.reads.every(r=>r.company==='fiction'&&r.cache==='no-store'&&r.redirect==='error')"),"one scoped synthetic member change; all Team reads exact")
                driver.js("window.prompt=fixtureTeamPrompt;window.confirm=fixtureTeamConfirm")
                driver.click('[data-page="activity"]')
                wait_for(lambda:driver.js("return document.querySelectorAll('#activityList .activity-row').length===50&&!document.querySelector('#loadMoreActivity').disabled&&!document.querySelector('#loadMoreActivity').hidden"),"verified first synthetic audit page and scoped continuation")
                audit_calls=driver.js("return fixtureCalls.length")
                for language,label,unknown in (("en","not a fixed snapshot","Actor unavailable"),("ru","не единым снимком","Исполнитель неизвестен"),("tg","на ҳамчун тасвири ягона","Иҷрокунанда маълум нест")):
                    driver.js("const e=document.querySelector('#languageSelect');e.value=arguments[0];e.dispatchEvent(new Event('change',{bubbles:true}));",language)
                    verify(driver.js("return document.querySelector('#auditPageStatus').textContent.includes(arguments[0])",label),"localized separate-read caveat "+language)
                    verify(driver.js("""const rows=[...document.querySelectorAll('#activityList .activity-row')].slice(0,4);return rows.length===4&&rows.slice(0,3).every(r=>r.querySelector('p').textContent.startsWith(arguments[0]+' · '))&&rows[3].querySelector('p').textContent.startsWith('fixture<&@example.invalid · ')&&rows[3].querySelector('p').children.length===0&&rows.every((r,i)=>r.querySelector('strong').textContent==='Synthetic audit '+(100-i))""",unknown),"truthful localized missing audit actor, escaped visible actor and unchanged action codes "+language)
                verify(driver.js("return fixtureCalls.length===arguments[0]",audit_calls),"audit language switch does not request a new page")
                driver.js("const e=document.querySelector('#languageSelect');e.value='en';e.dispatchEvent(new Event('change',{bubbles:true}));")
                driver.click('#loadMoreActivity')
                wait_for(lambda:driver.js("return document.querySelector('#auditPageStatus').textContent.includes('overlaps earlier activity')&&document.querySelector('#loadMoreActivity').hidden"),"overlapping synthetic next page blocks further pagination")
                verify(driver.js("return document.querySelectorAll('#activityList .activity-row').length===50&&fixtureAudit.reads.filter(r=>r.offset===50).length===1"),"overlap preserves the original activity rows and one next-page request")
                driver.js("fixtureAudit.mode='exact';window.fixtureAuditFirstBefore=fixtureAudit.reads.filter(r=>r.offset===0).length")
                driver.click('#refreshActivity')
                wait_for(lambda:driver.js("return fixtureAudit.reads.filter(r=>r.offset===0).length>fixtureAuditFirstBefore&&!document.querySelector('#loadMoreActivity').hidden&&!document.querySelector('#loadMoreActivity').disabled&&document.querySelector('#modeLabel').classList.contains('connected')"),"explicit read-only refresh establishes a new first-page witness")
                verify(driver.js("return fixtureAudit.reads.filter(r=>r.offset===50).length===1"),"refresh does not automatically request the next page")
                driver.click('#loadMoreActivity')
                wait_for(lambda:driver.js("return document.querySelectorAll('#activityList .activity-row').length===51&&document.querySelector('#loadMoreActivity').hidden&&document.querySelector('#auditPageStatus').textContent.includes('not proof of complete history')"),"exact distinct final page, no complete-history claim")
                verify(driver.js("return fixtureAudit.reads.every(r=>r.limit===50&&r.cache==='no-store'&&r.redirect==='error'&&r.company==='fiction')"),"all synthetic audit pages use exact scoped no-store nonredirecting request")
                driver.click('[data-page="analytics"]')
                wait_for(lambda:driver.js("return document.querySelector('#analyticsSessions').textContent==='7'&&!document.querySelector('#analyticsExport').disabled"),"exact synthetic seven-day observation")
                driver.js("fixtureAnalytics.hold30=true;const e=document.querySelector('#analyticsRange');e.value='30';e.dispatchEvent(new Event('change',{bubbles:true}));")
                wait_for(lambda:driver.js("return typeof fixtureAnalytics.release==='function'"),"30-day fixture response held")
                for lang,label in (("en","No current data for this company and period."),("ru","Нет актуальных данных для этой компании и периода."),("tg","Барои ин ширкат ва давра маълумоти ҷорӣ нест.")):
                    driver.js("const e=document.querySelector('#languageSelect');e.value=arguments[0];e.dispatchEvent(new Event('change',{bubbles:true}));",lang)
                    verify(driver.js("return document.querySelector('#analyticsSessions').textContent==='—'&&document.querySelector('#analyticsExport').disabled&&document.querySelector('#analyticsStatus').textContent===arguments[0]",label),"pending exact range never shows old metrics/export "+lang)
                driver.js("""window.fixtureAnalyticsExports=0;const original=URL.createObjectURL;
                    URL.createObjectURL=()=>{fixtureAnalyticsExports++;throw Error('Unexpected synthetic export')};
                    try{document.querySelector('#analyticsExport').dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}))}finally{URL.createObjectURL=original;}""")
                verify(driver.js("return fixtureAnalyticsExports===0"),"disabled stale export activation produces no blob")
                driver.js("fixtureAnalytics.hold30=false;fixtureAnalytics.release();fixtureAnalytics.release=null;")
                wait_for(lambda:driver.js("return document.querySelector('#analyticsSessions').textContent==='30'&&!document.querySelector('#analyticsExport').disabled"),"exact current 30-day result enables export")
                driver.js("const l=document.querySelector('#languageSelect');l.value='en';l.dispatchEvent(new Event('change',{bubbles:true}));const e=document.querySelector('#analyticsRange');e.value='7';e.dispatchEvent(new Event('change',{bubbles:true}));")
                wait_for(lambda:driver.js("return document.querySelector('#analyticsSessions').textContent==='7'"),"restore fresh seven-day observation")
                verify(driver.js("return document.querySelectorAll('#analyticsDailyRows tr').length===7"),"all UTC date rows including zero buckets presented")
                for language,note in (("en","UTC calendar dates"),("ru","календарные даты UTC"),("tg","санаҳои тақвимии UTC")):
                    driver.js("const e=document.querySelector('#languageSelect');e.value=arguments[0];e.dispatchEvent(new Event('change',{bubbles:true}));",language)
                    verify(driver.js("return document.querySelector('#analyticsWindowNote').textContent.includes(arguments[0])",note),"truthful localized analytics window "+language)
                driver.js("const e=document.querySelector('#languageSelect');e.value='en';e.dispatchEvent(new Event('change',{bubbles:true}));fixtureAnalytics.partial=true")
                driver.click('[data-page="analytics"]')
                wait_for(lambda:driver.js("return document.querySelector('#analyticsSessions').textContent==='—'&&document.querySelector('#analyticsExport').disabled"),"truncated grid revokes metric and export witness")
                driver.js("fixtureAnalytics.partial=false")
                driver.click('[data-page="analytics"]')
                wait_for(lambda:driver.js("return document.querySelector('#analyticsSessions').textContent==='7'&&document.querySelectorAll('#analyticsDailyRows tr').length===7"),"complete fresh grid restores analytics")
                driver.click('[data-page="information"]')
                source_add='[data-action="add-source"]'
                driver.js("window.fixtureSourcePrompts=0;window.fixtureSourceConfirm=window.confirm;window.confirm=()=>true;window.prompt=()=>['Synthetic feed','https://fixture.invalid/unknown',null][fixtureSourcePrompts++]")
                driver.click(source_add)
                verify(driver.js("return fixtureSourcePrompts===3&&!fixtureCalls.some(c=>c.method==='POST'&&c.path.endsWith('/sources'))"),"source language Cancel cannot configure a feed")
                driver.js("fixtureSourcePrompts=0;window.prompt=()=>['Synthetic feed','https://fixture.invalid/unknown','en'][fixtureSourcePrompts++]")
                driver.click(source_add)
                wait_for(lambda:driver.js("return fixtureCalls.filter(c=>c.method==='POST'&&c.path.endsWith('/sources')).length===1&&document.querySelector('#toast').textContent.includes('Could not confirm source creation')"),"ambiguous synthetic 202 never confirms source creation")
                driver.js("fixtureSourcePrompts=0;window.fixtureSourceReadsBefore=fixtureCalls.filter(c=>c.method==='GET'&&c.path.endsWith('/sources')).length;window.prompt=()=>['Synthetic feed','https://FIXTURE.invalid:443/unknown','en'][fixtureSourcePrompts++]")
                driver.click(source_add)
                wait_for(lambda:driver.js("return fixtureCalls.filter(c=>c.method==='GET'&&c.path.endsWith('/sources')).length>fixtureSourceReadsBefore&&document.querySelector('#modeLabel').classList.contains('connected')"),"repeated canonical feed checks via read-only refresh")
                verify(driver.js("return fixtureCalls.filter(c=>c.method==='POST'&&c.path.endsWith('/sources')).length===1"),"same uncertain source not submitted twice")
                driver.js("fixtureSources.mode='exact';fixtureSourcePrompts=0;window.prompt=()=>[' Synthetic exact ','https://FIXTURE.invalid:443/exact','RU'][fixtureSourcePrompts++]")
                driver.click(source_add)
                wait_for(lambda:driver.js("return document.querySelector('#sourceList').innerText.includes('Synthetic exact')&&document.querySelector('#modeLabel').classList.contains('connected')&&document.querySelector('#toast').textContent.includes('Source configuration saved')"),"exact synthetic 201 configuration observed, without collector or publication")
                verify(driver.js('''const posts=fixtureCalls.filter(c=>c.method==='POST'&&c.path.endsWith('/sources'));return posts.length===2&&posts[1].company==='fiction'&&posts[1].cache==='no-store'&&posts[1].redirect==='error'&&posts[1].body.name==='Synthetic exact'&&posts[1].body.feed_url==='https://fixture.invalid/exact'&&posts[1].body.original_language==='ru'&&posts[1].body.source_type==='rss';'''),"source proposal exact normalization and scoped receipt")
                driver.js("window.confirm=fixtureSourceConfirm")
                info_approve='[data-action="approve-info"][data-id="fixture-info"]'
                wait_for(lambda:driver.js("return !!document.querySelector(arguments[0])",info_approve),"synthetic exact information review row")
                driver.js("window.fixtureInfoPrompts=0;window.prompt=()=>++fixtureInfoPrompts===1?'TG title':null")
                driver.click(info_approve)
                verify(driver.js("return fixtureInfoPrompts===2&&fixtureInfo.status==='pending'&&fixtureInfo.title_tg===''&&!fixtureCalls.some(c=>c.method==='PATCH'&&c.path.endsWith('/fixture-info'))"),"translation Cancel stops immediately and never sends partial review")
                driver.js("window.fixtureInfoPrompts=0;window.prompt=()=>['TG title','TG body','RU title','RU body'][fixtureInfoPrompts++];window.fixtureOldConfirm=window.confirm;window.confirm=()=>true")
                driver.click(info_approve)
                driver.js("window.confirm=fixtureOldConfirm")
                wait_for(lambda:driver.js("return fixtureCalls.filter(c=>c.method==='PATCH'&&c.path.endsWith('/fixture-info')).length===1"),"one synthetic approved information commit")
                verify(driver.js("""const [p]=fixtureCalls.filter(c=>c.method==='PATCH'&&c.path.endsWith('/fixture-info'));return fixtureInfoPrompts===4&&p.company==='fiction'&&p.cache==='no-store'&&p.redirect==='error'&&p.body.row_version==='17'&&p.body.status==='approved'&&p.body.title_tg==='TG title'&&p.body.body_tg==='TG body'&&p.body.title_ru==='RU title'&&p.body.body_ru==='RU body'&&p.body.title_en==='Original title'&&p.body.body_en==='Original body';"""),"approved information has all exact translations and captured scoped revision")
                wait_for(lambda:driver.js("return fixtureInfo.row_version==='18'&&!document.querySelector(arguments[0])&&document.querySelector('#informationList').innerText.includes('approved')&&document.querySelector('#modeLabel').classList.contains('connected')",info_approve),"exact synthetic information receipt refreshed")
                verify(driver.js("return fixtureCalls.filter(c=>c.method==='GET'&&c.path.endsWith('/information')).every(c=>c.cache==='no-store'&&c.redirect==='error')"),"information list reads are nonredirecting and uncached")
                driver.click('[data-page="library"]')
                wait_for(lambda:driver.js("return document.querySelectorAll('[data-action=upload-track-audio]').length===2"),"synthetic tracks ready")
                verify(driver.js("""const rows=[...document.querySelectorAll('#trackRows tr')];return rows.find(r=>r.innerText.includes('Fixture one')).innerText.includes('Server metadata passed (last report)')&&rows.find(r=>r.innerText.includes('Fixture two')).innerText.includes('Blocked');"""),"ordinary valid date and impossible date get distinct rights labels")
                # Synthetic read-only library filter: real DOM option identity, no request.
                driver.js("window.fixtureLibraryCalls=fixtureCalls.length;const e=document.querySelector('#categoryFilter'),o=[...e.options].find(x=>x.parentElement.tagName==='OPTGROUP'&&x.textContent==='all');window.fixtureLibraryCategory=o.value;e.value=o.value;e.dispatchEvent(new Event('change',{bubbles:true}));")
                verify(driver.js("""const e=document.querySelector('#categoryFilter'),rows=document.querySelector('#trackRows').innerText,blocked=document.querySelector('#blockedRows').innerText;return new Set([...e.options].map(o=>o.value)).size===e.options.length&&e.value===fixtureLibraryCategory&&rows.includes('Fixture one')&&!rows.includes('Fixture two')&&!blocked.includes('Fixture two');"""),"literal all category is distinct from all-categories sentinel")
                for lang,all_label,filter_label in (("en","All categories","Filter tracks by category"),("ru","Все категории","Фильтр по категории"),("tg","Ҳамаи гурӯҳҳо","Филтр аз рӯи гурӯҳ")):
                    driver.js("const e=document.querySelector('#languageSelect');e.value=arguments[0];e.dispatchEvent(new Event('change',{bubbles:true}));",lang)
                    verify(driver.js("""const e=document.querySelector('#categoryFilter');return e.value===fixtureLibraryCategory&&e.options[0].textContent===arguments[0]&&e.getAttribute('aria-label')===arguments[1]&&document.querySelector('#trackRows').innerText.includes('Fixture one')&&!document.querySelector('#trackRows').innerText.includes('Fixture two');""",all_label,filter_label),"same exact category survives language change "+lang)
                driver.js("const e=document.querySelector('#categoryFilter');e.value='unassigned';e.dispatchEvent(new Event('change',{bubbles:true}));")
                verify(driver.js("return document.querySelector('#trackRows').innerText.includes('Fixture two')&&!document.querySelector('#trackRows').innerText.includes('Fixture one')&&document.querySelector('#blockedRows').innerText.includes('Fixture two')"),"unassigned category selects only actual missing category")
                driver.js("const e=document.querySelector('#categoryFilter');e.value='all';e.dispatchEvent(new Event('change',{bubbles:true}));")
                verify(driver.js("return document.querySelectorAll('#trackRows [data-action=upload-track-audio]').length===2&&fixtureCalls.length===fixtureLibraryCalls"),"return all tracks; filter and locale did not invoke API")
                # Track intake is synthetic; every actual Cancel terminates the existing chain.
                driver.js("window.fixtureTrackPriorPrompt=window.prompt;window.fixtureTrackBefore=fixtureCalls.length;window.fixtureTrackAnswers=['Fixture title','Fixture artist','','','all','Synthetic agreement','','https://fixture.invalid/proof','Synthetic holder','','YES','NO','VERIFY','']")
                for cancel in range(14):
                    driver.js("window.fixtureTrackCount=0;window.prompt=()=>{const i=fixtureTrackCount++;return i===arguments[0]?null:fixtureTrackAnswers[i]}",cancel)
                    driver.click('[data-action="add-track"]')
                    verify(driver.js("return fixtureTrackCount===arguments[0]+1&&fixtureCalls.length===fixtureTrackBefore&&document.querySelectorAll('#trackRows [data-action=upload-track-audio]').length===2",cancel),"track proposal Cancel before any write at step "+str(cancel+1))
                driver.js("window.fixtureTrackCount=0;window.prompt=()=>{const i=fixtureTrackCount++;if(i===7){document.querySelector('[data-page=rights]').click();document.querySelector('[data-page=library]').click()}return fixtureTrackAnswers[i]}")
                driver.click('[data-action="add-track"]')
                verify(driver.js("return fixtureTrackCount===8&&fixtureCalls.length===fixtureTrackBefore&&document.querySelectorAll('#trackRows [data-action=upload-track-audio]').length===2"),"retired library view cannot admit staged rights metadata")
                driver.js("window.prompt=fixtureTrackPriorPrompt")
                # Metadata edit uses the same intercepted synthetic transport, never a real API.
                edit_track='[data-action="edit-track"][data-id="6d8ab062-0f16-4fa9-ae27-cdd3be0039a0"]'
                driver.js("window.fixtureEditAnswers=['Fixture one','Fixture','Fixture composer','','all','Synthetic','','https://fixture.invalid/proof','Synthetic','','2090-01-05','YES','YES','VERIFY'];window.fixtureEditBefore=fixtureCalls.length;document.querySelector('#languageSelect').value='en';document.querySelector('#languageSelect').dispatchEvent(new Event('change',{bubbles:true}));")
                for cancel in range(14):
                    driver.js("window.fixtureEditCount=0;window.prompt=()=>{const i=fixtureEditCount++;return i===arguments[0]?null:fixtureEditAnswers[i]}",cancel)
                    driver.click(edit_track)
                    verify(driver.js("return fixtureEditCount===arguments[0]+1&&fixtureCalls.length===fixtureEditBefore",cancel),"track editor Cancel at step "+str(cancel+1))
                driver.js("fixtureEditCount=0;window.prompt=()=>{const i=fixtureEditCount++;if(i===13){document.querySelector('[data-page=rights]').click();document.querySelector('[data-page=library]').click()}return fixtureEditAnswers[i]}")
                driver.click(edit_track)
                verify(driver.js("return fixtureEditCount===14&&fixtureCalls.length===fixtureEditBefore"),"final VERIFY from retired library view cannot submit")
                driver.js("fixtureEditCount=0;window.prompt=()=>fixtureEditAnswers[fixtureEditCount++]")
                driver.click(edit_track)
                wait_for(lambda:driver.js("return fixtureCalls.filter(c=>c.method==='PATCH'&&c.path.endsWith('/'+fixtureTrackEdit.row.id)).length===1&&document.querySelector('#toast').textContent.includes('Could not confirm the track update')"),"synthetic HTTP202 cannot confirm metadata")
                driver.js("fixtureTrackEdit.kind='exact';fixtureEditCount=0")
                driver.click(edit_track)
                wait_for(lambda:driver.js("return fixtureCalls.filter(c=>c.method==='PATCH'&&c.path.endsWith('/'+fixtureTrackEdit.row.id)).length===2&&document.querySelector('#toast').textContent.includes('Track metadata and category confirmed')"),"exact synthetic PATCH plus refreshed category/version confirmed")
                verify(driver.js("const p=fixtureCalls.filter(c=>c.method==='PATCH'&&c.path.endsWith('/'+fixtureTrackEdit.row.id));return p.every(c=>c.company==='fiction'&&c.cache==='no-store'&&c.redirect==='error'&&c.body.row_version==='55'&&c.body.category==='all'&&c.body.composer==='Fixture composer'&&c.body.license_verified===true)&&fixtureTrackEdit.row.row_version==='56'"),"exact captured version and scoped metadata proposal; no media action")
                driver.js("window.prompt=fixtureTrackPriorPrompt")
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
                wait_for(lambda:driver.js("return fixtureCalls.filter(x=>x.method==='PATCH'&&x.path.endsWith('/fixture-notice')).length===1"),"one intercepted synthetic schedule")
                verify(driver.js("""const [p]=fixtureCalls.filter(x=>x.method==='PATCH'&&x.path.endsWith('/fixture-notice'));return p.path==='/api/v1/admin/announcements/fixture-notice'&&p.company==='fiction'&&p.body.status==='scheduled'&&p.body.row_version==='9'&&p.body.scheduled_at==='2090-01-05T03:00:00.000Z';"""),"device local Dushanbe date maps to exact UTC and scoped row version")
                wait_for(lambda:driver.js("const b=document.querySelector('[data-action=schedule-announcement][data-id=fixture-notice]'),r=b?.closest('.list-row');return document.querySelector('#modeLabel').classList.contains('connected')&&fixtureNotice.row_version==='10'&&b?.textContent==='Reschedule'&&r?.querySelector('[data-announcement-field=scheduled_at]')?.textContent==='2090-01-05T03:00:00.000Z'"),"exact synthetic schedule refresh")
                expiry='[data-action="set-announcement-expiry"][data-id="fixture-notice"]'
                expiry_before=driver.js("return fixtureCalls.filter(c=>c.method==='PATCH').length")
                driver.js("window.prompt=()=> '2090-02-30T12:00:00Z'")
                driver.click(expiry)
                verify(driver.js("return fixtureCalls.filter(c=>c.method==='PATCH').length===arguments[0]",expiry_before),"impossible expiry date sends no synthetic write")
                driver.js("window.prompt=()=> '2090-01-05T08:00:01+05:00'")
                driver.click(expiry)
                wait_for(lambda:driver.js("return fixtureCalls.filter(c=>c.method==='PATCH').length===arguments[0]+1",expiry_before),"valid expiry sends one synthetic write")
                verify(driver.js("const p=fixtureCalls.filter(c=>c.method==='PATCH').at(-1);return p.company==='fiction'&&p.body.row_version==='10'&&p.body.status==='scheduled'&&p.body.expires_at==='2090-01-05T03:00:01.000Z'"),"expiry is exact UTC after publication and uses captured row version")
                wait_for(lambda:driver.js("const b=document.querySelector('[data-action=set-announcement-expiry][data-id=fixture-notice]'),r=b?.closest('.list-row');return document.querySelector('#modeLabel').classList.contains('connected')&&fixtureNotice.row_version==='11'&&r?.querySelector('[data-announcement-field=expires_at]')?.textContent==='2090-01-05T03:00:01.000Z'"),"synthetic expiry refresh")
                # The unchanged scheduling test now serves a valid scoped row above.
                # Review uses real DOM buttons; every transport remains intercepted.
                approve='[data-action="approve-announcement"][data-id="fixture-review"]'
                wait_for(lambda:driver.js("return !!document.querySelector(arguments[0])",approve),"approval draft present")
                for language,label in (
                    ("ru","Проверить все три языковые версии"),
                    ("tg","Баррасии ҳар се нусхаи забонӣ"),
                    ("en","Review all three language versions")):
                    driver.js("const e=document.querySelector('#languageSelect');e.value=arguments[0];e.dispatchEvent(new Event('change',{bubbles:true}));",language)
                    verify(driver.js("return document.querySelector(arguments[0]).closest('.list-row').querySelector('summary').textContent===arguments[1]",approve,label),"localized announcement disclosure "+language)
                driver.click(approve)
                verify(driver.js("""const b=document.querySelector(arguments[0]),d=b.closest('.list-row').querySelector('details');
                    return d.open&&document.activeElement===d.querySelector('summary')&&fixtureReview.confirms.length===0&&
                    !fixtureCalls.some(c=>c.method==='PATCH'&&c.path.endsWith('/fixture-review'));""",approve),"first approval click only opens and focuses review")
                verify(driver.js(r"""const d=document.querySelector(arguments[0]).closest('.list-row').querySelector('details');
                    return ['tg','ru','en'].every(l=>['title','body'].every(k=>{
                        const f=d.querySelector('[data-announcement-field="'+k+'_'+l+'"]');
                        return f.lang===l&&f.textContent===fixtureReview.row[k+'_'+l].replace(/\r\n?/g,'\n')&&getComputedStyle(f).whiteSpace==='pre-wrap'&&getComputedStyle(f).overflowWrap==='anywhere';
                    }))&&d.querySelector('[data-announcement-field=priority]').textContent==='4'&&
                    d.querySelector('[data-announcement-field=scheduled_at]').textContent==='—'&&
                    d.querySelector('[data-announcement-field=expires_at]').textContent==='2090-12-31T00:00:00.000Z';""",approve),"exact complete TG/RU/EN fields, literal text and metadata")
                driver.click(approve)
                verify(driver.js("return fixtureReview.confirms.length===1&&!fixtureCalls.some(c=>c.method==='PATCH'&&c.path.endsWith('/fixture-review'))"),"cancelled confirmation performs no write")
                driver.js("fixtureReview.accept=true")
                driver.click(approve)
                wait_for(lambda:driver.js("return document.querySelector('#toast').textContent.includes('Could not confirm announcement approval')"),"HTTP202 remains unknown")
                verify(driver.js("""const p=fixtureCalls.filter(c=>c.method==='PATCH'&&c.path.endsWith('/fixture-review'));
                  return p.length===1&&p[0].company==='fiction'&&p[0].cache==='no-store'&&p[0].redirect==='error'&&
                         p[0].body.status==='approved'&&p[0].body.row_version==='103';"""),"one exact scoped nonredirected approval PATCH")
                # Supply a fresh distinct draft version only through a later scoped GET.
                driver.js("fixtureReview.row.row_version='104';fixtureReview.kind='held'")
                driver.click(approve)
                wait_for(lambda:driver.js("return document.querySelector(arguments[0])?.dataset.announcementVersion==='104'&&document.querySelector('#modeLabel').classList.contains('connected')",approve),"unknown write triggers refresh-only newer render")
                verify(driver.js("return fixtureReview.confirms.length===2&&fixtureCalls.filter(c=>c.method==='PATCH'&&c.path.endsWith('/fixture-review')).length===1"),"refresh-only action neither confirms nor replays")
                driver.click(approve)
                driver.click(approve)
                wait_for(lambda:driver.js("return typeof fixtureReview.release==='function'"),"second exact approval held before response")
                def switch_company(company):
                    driver.js("const e=document.querySelector('#companySelect');e.value=arguments[0];e.dispatchEvent(new Event('change',{bubbles:true}));",company)
                    wait_for(lambda:driver.js("return document.querySelector('#companySelect').value===arguments[0]&&document.querySelector('#modeLabel').classList.contains('connected')",company),"fresh company render "+company)
                switch_company("fiction-b")
                verify(driver.js("return !document.querySelector(arguments[0])",approve),"other company contains no first-company review")
                switch_company("fiction")
                wait_for(lambda:driver.js("return !!document.querySelector(arguments[0])",approve),"original company new DOM")
                driver.click(approve)
                verify(driver.js("return fixtureReview.confirms.length===3&&fixtureCalls.filter(c=>c.method==='PATCH'&&c.path.endsWith('/fixture-review')).length===2"),"active old lease blocks replacement view")
                driver.js("fixtureReview.release()")
                wait_for(lambda:driver.js("return fixtureReview.settled"),"held exact response released")
                wait_for(lambda:driver.js("return fixtureReview.bodyTaskComplete"),"held response body consumed and subsequent task completed")
                # Settlement is proven through the following actual DOM actions:
                # an uncleared active lease would block them without the required
                # refresh GETs. No private dashboard variable is read here.
                verify(driver.js("return !document.querySelector('#toast').textContent.includes('Announcement approval saved')"),"late receipt does not publish stale success")
                # Both contradictory submitted and confirmed versions are fenced.
                for version in ("104","105"):
                    driver.js("fixtureReview.row.row_version=arguments[0];",version)
                    switch_company("fiction-b")
                    switch_company("fiction")
                    wait_for(lambda:driver.js("return document.querySelector(arguments[0])?.dataset.announcementVersion===arguments[1]",approve,version),"contradictory draft snapshot "+version)
                    prior=driver.js("return fixtureCalls.filter(c=>c.method==='GET'&&c.path.endsWith('/announcements')).length")
                    driver.click(approve)
                    wait_for(lambda:driver.js("return fixtureCalls.filter(c=>c.method==='GET'&&c.path.endsWith('/announcements')).length>arguments[0]&&document.querySelector('#modeLabel').classList.contains('connected')",prior),"known receipt fence refresh-only "+version)
                    verify(driver.js("return fixtureReview.confirms.length===3&&fixtureCalls.filter(c=>c.method==='PATCH'&&c.path.endsWith('/fixture-review')).length===2"),"known receipt version never replays "+version)
                driver.js("fixtureReview.row.row_version='106';fixtureReview.kind='exact'")
                switch_company("fiction-b")
                switch_company("fiction")
                wait_for(lambda:driver.js("return document.querySelector(arguments[0])?.dataset.announcementVersion==='106'",approve),"distinct fresh review revision")
                driver.click(approve)
                verify(driver.js("return fixtureReview.confirms.length===3&&fixtureCalls.filter(c=>c.method==='PATCH'&&c.path.endsWith('/fixture-review')).length===2"),"fresh revision still requires separate review and confirmation")
                driver.click(approve)
                wait_for(lambda:driver.js("return document.querySelector('#toast').textContent==='Announcement approval saved. This does not confirm audio generation or broadcast.'&&!document.querySelector(arguments[0])",approve),"current exact HTTP200 confirms saved approval only")
                verify(driver.js("return fixtureReview.confirms.length===4&&fixtureCalls.filter(c=>c.method==='PATCH'&&c.path.endsWith('/fixture-review')).length===3&&fixtureReview.row.row_version==='107'"),"exact fresh revision approved once")
                verify(driver.js("return fixtureCalls.filter(c=>c.method==='GET'&&c.path.endsWith('/announcements')).every(c=>c.cache==='no-store'&&c.redirect==='error'&&['fiction','fiction-b'].includes(c.company))"),"all announcement reads are scoped and nonredirecting")
                driver.click('[data-page="stations"]')
                station_edit='[data-action="edit-stream"][data-id="fixture-station"]'
                wait_for(lambda:driver.js("return !!document.querySelector(arguments[0])",station_edit),"exact synthetic station edit row")
                verify(driver.js("""const selector=arguments[0],old=document.querySelector(selector);
                    let prompted=0,replaced=false;window.prompt=()=>{prompted++;return 'https://fixture.invalid/stale'};
                    document.addEventListener('click',()=>{const fresh=old.cloneNode(true);old.replaceWith(fresh);
                      replaced=!old.isConnected&&fresh.isConnected;},{capture:true,once:true});
                    old.click();return replaced&&prompted===0;""",station_edit),"detached capture-phase station action never opens a prompt")
                verify(driver.js("return !fixtureCalls.some(c=>c.method==='PATCH'&&c.path.endsWith('/fixture-station'))"),"detached station click did not write")
                driver.js("""const selector=arguments[0];window.fixtureDetachedPrompt=0;
                    window.prompt=()=>{window.fixtureDetachedPrompt++;const old=document.querySelector(selector);
                      old.replaceWith(old.cloneNode(true));return 'https://fixture.invalid/stale';};""",station_edit)
                driver.click(station_edit)
                verify(driver.js("""return fixtureDetachedPrompt===1&&!fixtureCalls.some(c=>c.method==='PATCH'&&c.path.endsWith('/fixture-station'));"""),
                       "same-version control detached while prompt was open cannot write")
                verify(driver.js("""const selector=arguments[0],old=document.querySelector(selector);
                    let prompted=0,stillAttached=false;window.prompt=()=>{prompted++;return 'https://fixture.invalid/stale'};
                    document.addEventListener('click',()=>{document.querySelector('[data-page="library"]').click();
                      stillAttached=old.isConnected;},{capture:true,once:true});
                    old.click();return stillAttached&&prompted===0&&document.querySelector('#stations').classList.contains('hidden');""",
                    station_edit),"hidden station action after capture navigation never prompts")
                driver.click('[data-page="stations"]')
                wait_for(lambda:driver.js("return !!document.querySelector(arguments[0])&&!document.querySelector(arguments[0]).disabled",station_edit),"current station view restored")
                driver.js("""const selector=arguments[0];window.fixtureMovedPrompt=0;
                    window.prompt=()=>{window.fixtureMovedPrompt++;const old=document.querySelector(selector),parent=old.parentNode;
                      const row=old.closest('tr').cloneNode(false),cell=document.createElement('td');
                      row.append(cell);parent.closest('tbody').append(row);cell.append(old);
                      window.fixtureMoveUndo=()=>{parent.append(old);row.remove();};return 'https://fixture.invalid/stale';};""",station_edit)
                driver.click(station_edit)
                verify(driver.js("""return fixtureMovedPrompt===1&&typeof fixtureMoveUndo==='function'&&!fixtureCalls.some(c=>c.method==='PATCH'&&c.path.endsWith('/fixture-station'));"""),
                       "connected button reparented to different station row cannot submit")
                driver.js("fixtureMoveUndo()")
                driver.js("window.prompt=()=>null")
                driver.click(station_edit)
                verify(driver.js("return !fixtureCalls.some(c=>c.method==='PATCH'&&c.path.endsWith('/fixture-station'))"),"cancelled station URL prompt does not write")
                driver.js("window.prompt=()=> 'https://fixture.invalid/synthetic-stream'")
                driver.click(station_edit)
                wait_for(lambda:driver.js("return document.querySelector('#toast').textContent==='The save was not confirmed. Review current settings before trying again.'"),"HTTP202 not reported as saved")
                verify(driver.js("""const p=fixtureCalls.filter(c=>c.method==='PATCH'&&c.path.endsWith('/fixture-station'));
                    return p.length===1&&p[0].company==='fiction'&&p[0].body.row_version==='20'&&p[0].body.stream_url==='https://fixture.invalid/synthetic-stream'&&p[0].cache==='no-store'&&p[0].redirect==='error'&&fixtureStation.row.row_version==='20';"""),"first synthetic PATCH captures original version and scope with no replay")
                driver.js("fixtureStation.kind='exact'")
                driver.click(station_edit)
                wait_for(lambda:driver.js("return document.querySelector('#toast').textContent==='Station settings saved. Playback has not been tested.'&&document.querySelector('#stationRows').innerText.includes('https://fixture.invalid/synthetic-stream')"),"exact HTTP200 fresh receipt shows saved config only")
                verify(driver.js("return fixtureCalls.filter(c=>c.method==='PATCH'&&c.path.endsWith('/fixture-station')).length===2&&fixtureStation.row.row_version==='21'"),"one explicit fresh station edit succeeded")
                verify(driver.js("return fixtureCalls.filter(c=>c.method==='GET'&&c.path.endsWith('/admin/stations')).length>0&&fixtureCalls.filter(c=>c.method==='GET'&&c.path.endsWith('/admin/stations')).every(c=>c.cache==='no-store'&&c.redirect==='error'&&['fiction','fiction-b'].includes(c.company))"),"station list and recovery reads use exact scoped nonredirect transport")
                for language, label, edit, stream in (
                    ("en", "External URL configured", "Edit", "Configure stream"),
                    ("ru", "Внешний URL настроен", "Изменить", "Настроить поток"),
                    ("tg", "URL-и беруна танзим шудааст", "Таҳрир", "Танзими ҷараён"),
                ):
                    driver.js("const e=document.querySelector('#languageSelect');e.value=arguments[0];e.dispatchEvent(new Event('change',{bubbles:true}));",language)
                    wait_for(lambda:driver.js("""const rows=document.querySelector('#stationRows');
                        return rows.innerText.includes(arguments[0])&&
                        rows.querySelector('[data-action="edit-station"]')?.textContent===arguments[1]&&
                        rows.querySelector('[data-action="edit-stream"]')?.textContent===arguments[2]&&
                        !rows.innerText.includes('Live on Icecast');""",label,edit,stream),"localized configuration evidence without playback claim "+language)
                driver.js("const e=document.querySelector('#languageSelect');e.value='en';e.dispatchEvent(new Event('change',{bubbles:true}));")
                driver.click('[data-page="library"]')
                wait_for(lambda:driver.js("return document.querySelectorAll('[data-action=upload-track-audio]').length===2"),"synthetic tracks remain ready")
                cdp(driver,"Page.enable",{})
                cdp(driver,"Page.setInterceptFileChooserDialog",{"enabled":True})
                driver.click('[data-action="upload-track-audio"][data-id="6d8ab062-0f16-4fa9-ae27-cdd3be0039a0"]')
                driver.click('[data-action="upload-track-audio"][data-id="two"]')
                verify(driver.js("""const [a,b]=fixturePickers;return fixturePickers.length===2&&a.node!==b.node&&
                    !a.node.isConnected&&b.node===document.querySelector('#trackAudioFile')&&a.active&&b.active&&
                    a.hidden&&b.hidden&&a.accept===b.accept&&a.accept.includes('audio/mpeg');"""),"explicit native clicks create distinct hidden file chooser nodes with original accept attribute")
                verify(driver.js("""const [a,b]=fixturePickers;function select(node){const d=new DataTransfer();d.items.add(new File([], 'synthetic.empty',{type:'application/octet-stream'}));node.files=d.files;node.dispatchEvent(new Event('change',{bubbles:true}));}
                    window.fixtureSelect=select;select(a.node);a.node.dispatchEvent(new Event('cancel',{bubbles:true}));
                    return fixtureCalls.filter(x=>x.method==='POST').length===2&&!fixtureCalls.some(x=>x.method==='POST'&&x.path.startsWith('/api/v1/admin/tracks/')&&x.path.endsWith('/audio'));"""),"stale detached actual DOM change/cancel does not send even synthetic request")
                driver.js("fixtureSelect(fixturePickers[1].node)")
                wait_for(lambda:driver.js("return fixtureCalls.filter(x=>x.method==='POST').length===3&&fixtureCalls.filter(x=>x.method==='POST'&&x.path.startsWith('/api/v1/admin/tracks/')&&x.path.endsWith('/audio')).length===1"),"current chooser consumes exactly one synthetic request")
                verify(driver.js("""const p=fixtureCalls.filter(x=>x.method==='POST'&&x.path.startsWith('/api/v1/admin/tracks/')&&x.path.endsWith('/audio'));return fixtureCalls.filter(x=>x.method==='POST').length===3&&p.length===1&&p[0].path==='/api/v1/admin/tracks/two/audio'&&p[0].company==='fiction'&&p[0].size===0;"""),"current exact track/company and zero-byte synthetic object only; no network API")
                driver.js("fixtureSelect(fixturePickers[1].node)")
                verify(driver.js("return fixtureCalls.filter(x=>x.method==='POST').length===3&&fixtureCalls.filter(x=>x.method==='POST'&&x.path.startsWith('/api/v1/admin/tracks/')&&x.path.endsWith('/audio')).length===1&&fixtureErrors.length===0"),"same chooser cannot consume twice; zero uncaught errors")
                wait_for(lambda:driver.js("return document.querySelector('#toast').textContent.includes('Could not confirm the audio upload')"),"ambiguous synthetic 202 is not upload receipt or broadcast")
                for mode,language,notice in (
                    ("http","ru","Загрузка аудио не подтверждена. Проверьте библиотеку перед новой попыткой. Автоматического повтора нет."),
                    ("transport","tg","Боркунии аудио тасдиқ нашуд. Пеш аз кӯшиши нав китобхонаро санҷед. Такрори худкор нест."),
                ):
                    driver.js("fixtureUploadMode=arguments[0];const l=document.querySelector('#languageSelect');l.value=arguments[1];l.dispatchEvent(new Event('change'))",mode,language)
                    driver.click('[data-action="upload-track-audio"][data-id="two"]')
                    driver.js("fixtureSelect(fixturePickers.at(-1).node)")
                    wait_for(lambda:driver.js("return document.querySelector('#toast').textContent===arguments[0]",notice),"uncertain synthetic HTTP/transport failure: "+language)
                driver.js("fixtureUploadMode='exact';const l=document.querySelector('#languageSelect');l.value='en';l.dispatchEvent(new Event('change'))")
                driver.click('[data-action="upload-track-audio"][data-id="two"]')
                driver.js("fixtureSelect(fixturePickers.at(-1).node)")
                wait_for(lambda:driver.js("return document.querySelector('#toast').textContent.includes('Audio upload receipt confirmed in the refreshed library. Broadcast is not confirmed.')"),"exact synthetic receipt and matching row, rights false, no broadcast claim")
                driver.js("fixtureUploadMode='missing'")
                driver.click('[data-action="upload-track-audio"][data-id="two"]')
                driver.js("fixtureSelect(fixturePickers.at(-1).node)")
                wait_for(lambda:driver.js("return document.querySelector('#toast').textContent.includes('Audio upload receipt received, but the exact audio could not be confirmed')&&!document.querySelector('[data-action=upload-track-audio][data-id=two]')"),"known synthetic receipt with row omitted from same-company refresh")
                verify(driver.js("return fixtureCalls.filter(x=>x.method==='POST'&&x.path.endsWith('/tracks/two/audio')).length===5&&fixtureCalls.filter(x=>x.method==='POST'&&x.path.endsWith('/tracks/two/audio')).every(x=>x.size===0&&x.cache==='no-store'&&x.redirect==='error')"),"five explicit synthetic selections only; no automatic retry")
                driver.js("window.fixtureArchivePriorConfirm=window.confirm;window.confirm=()=>{document.querySelector('[data-page=rights]').click();document.querySelector('[data-page=library]').click();return true}")
                driver.click('[data-action="delete-track"][data-id="6d8ab062-0f16-4fa9-ae27-cdd3be0039a0"]')
                verify(driver.js("return !fixtureCalls.some(c=>c.method==='DELETE')"),"archive confirmation from retired library view cannot submit")
                driver.js("window.confirm=message=>{window.fixtureArchivePrompt=message;return true}")
                driver.click('[data-action="delete-track"][data-id="6d8ab062-0f16-4fa9-ae27-cdd3be0039a0"]')
                wait_for(lambda:driver.js("return document.querySelector('#toast').textContent.includes('Could not confirm the track archive')"),"ambiguous synthetic archive receipt")
                verify(driver.js("return fixtureArchivePrompt.includes('Fixture one')||fixtureArchivePrompt.includes('Fixture title')"),"archive prompt identifies synthetic track")
                driver.js("fixtureArchiveMode='malformed-list'")
                driver.click('[data-action="delete-track"][data-id="6d8ab062-0f16-4fa9-ae27-cdd3be0039a0"]')
                wait_for(lambda:driver.js("return document.querySelector('#toast').textContent.includes('The server acknowledged the archive, but the refreshed library could not confirm the removal')"),"exact synthetic archive receipt with malformed tracks list stays unconfirmed")
                verify(driver.js("return !!document.querySelector('[data-action=delete-track]')"),"malformed refreshed list does not replace current library")
                driver.js("fixtureArchiveMode='exact'")
                driver.click('[data-action="delete-track"][data-id="6d8ab062-0f16-4fa9-ae27-cdd3be0039a0"]')
                wait_for(lambda:driver.js("return document.querySelector('#toast').textContent.includes('The server acknowledged the archive')&&!document.querySelector('[data-action=delete-track]')"),"exact archive receipt and synthetic refreshed list removal")
                verify(driver.js("return fixtureCalls.filter(c=>c.method==='DELETE').length===3&&fixtureCalls.filter(c=>c.method==='DELETE').every(c=>c.company==='fiction'&&c.cache==='no-store'&&c.redirect==='error'&&c.body===null)"),"only three explicit synthetic archive attempts, no auto retry")
                driver.js("window.confirm=fixtureArchivePriorConfirm")
                verify(not any(method!="GET" or path.startswith("/api/") or path.startswith("/stream/") or "/audio/" in path for method,path in server.requests),"zero actual API/media requests or writes to loopback server")
            finally:
                driver.close()
    finally:
        server.shutdown();server.server_close();worker.join(timeout=5)

if __name__=="__main__":
    main()
