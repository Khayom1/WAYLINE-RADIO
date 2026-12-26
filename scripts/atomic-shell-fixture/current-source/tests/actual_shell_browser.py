#!/usr/bin/env python3
"""Prepared native Chromium lifecycle through the actual API router.

The stable disposable loopback proxy passes static responses and the explicitly
enabled synthetic public catalog through;
it can inject an inert wrong-byte fault for one immutable asset. Page public
catalog data is synthetic; private API, clipboard/share and all media are denied.
No production Caddy, database, deployment or physical device is used here.
"""
import argparse, contextlib, functools, hashlib, http.client, http.server
import importlib.util, json, pathlib, shutil, socket, tempfile, threading, time
from urllib.parse import urlsplit
from listener_browser_acceptance import Driver, wait_for, verify

HERE=pathlib.Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("actual_router_fixture",HERE/"static-shell-router.py")
router=importlib.util.module_from_spec(spec);spec.loader.exec_module(router)
H=lambda b:hashlib.sha256(b).hexdigest()

class StableProxy(http.server.ThreadingHTTPServer):
    def __init__(self):
        super().__init__(("127.0.0.1",0),ProxyHandler)
        self.upstream=None
        self.catalog_passthrough=False
        self.fault=None
        self.fault_hit=threading.Event()
        self.requests=[]
        self.lock=threading.Lock()
        self.thread=threading.Thread(target=self.serve_forever,daemon=True)
        self.thread.start()
    @property
    def origin(self):return f"http://127.0.0.1:{self.server_port}"
    def finish(self):
        self.shutdown();self.server_close();self.thread.join(timeout=3)

class ProxyHandler(http.server.BaseHTTPRequestHandler):
    def log_message(self,*_):pass
    def respond(self,code,body,mime="text/plain; charset=utf-8"):
        self.send_response(code);self.send_header("Content-Type",mime)
        self.send_header("Content-Length",str(len(body)));self.send_header("Cache-Control","no-store")
        self.end_headers()
        if self.command!="HEAD":
            try:
                self.wfile.write(body);self.wfile.flush()
                return True
            except (BrokenPipeError,ConnectionResetError):return False
        return True
    def do_GET(self):
        path=urlsplit(self.path).path
        with self.server.lock:
            self.server.requests.append((self.command,path))
            upstream=self.server.upstream;fault=self.server.fault;catalog_passthrough=self.server.catalog_passthrough
        if (path.startswith(("/api/","/stream/")) or "/audio/" in path) and not (catalog_passthrough and path=="/api/v1/public/stations" and self.command=="GET" and self.path==path):
            return self.respond(403,b"Fixture denies API and media")
        if path==fault:
            if not path.endswith(".js"):return self.respond(404,b"Fixture missing asset")
            sent=self.respond(200,b"window.__unexpectedWrongRelease=true;", "text/javascript; charset=utf-8")
            if sent and self.command=="GET":self.server.fault_hit.set()
            return
        if upstream is None:return self.respond(503,b"Fixture stage unavailable")
        try:
            with contextlib.closing(http.client.HTTPConnection("127.0.0.1",upstream,timeout=5)) as c:
                c.request(self.command,self.path,headers={"Accept-Encoding":"identity","Host":"localhost"})
                r=c.getresponse()
                data=r.read(3*1024*1024+1)
                if len(data)>3*1024*1024:raise ValueError("Fixture body exceeds limit")
                headers=r.getheaders()
            self.send_response(r.status)
            for key,val in headers:
                if key.lower() not in ("server","date","connection","transfer-encoding","content-length"):
                    self.send_header(key,val)
            length=dict((k.lower(),v) for k,v in headers).get("content-length",str(len(data))) if self.command=="HEAD" else str(len(data))
            self.send_header("Content-Length",length);self.end_headers()
            if self.command!="HEAD": self.wfile.write(data)
        except (BrokenPipeError,ConnectionResetError):pass
        except (OSError,http.client.HTTPException,ValueError):
            self.respond(503,b"Fixture route unavailable")
    do_HEAD=do_GET
    def do_POST(self):
        self.server.requests.append((self.command,urlsplit(self.path).path))
        self.respond(405,b"No writes in fixture")
    do_PUT=do_PATCH=do_DELETE=do_POST

@contextlib.contextmanager
def stage(proxy,root,settings,*,catalog=False):
    if catalog:
        assert settings.get("WAYLINE_STATION_LINK_REVISION"),"Catalog pass-through is explicit"
    with router.local_server(root,settings,catalog_fixture=catalog) as port:
        with proxy.lock:proxy.upstream=port;proxy.catalog_passthrough=catalog
        try:yield
        finally:
            with proxy.lock:proxy.upstream=None;proxy.catalog_passthrough=False

def async_js(driver,script,*args):
    return driver.call("POST","/execute/async",{"script":script,"args":args})
def sw_info(driver):
    return async_js(driver,"""const done=arguments[arguments.length-1];navigator.serviceWorker.getRegistration().then(r=>done({
      active:r?.active?.state||null,installing:r?.installing?.state||null,waiting:r?.waiting?.state||null,
      controlled:!!navigator.serviceWorker.controller
    })).catch(e=>done({error:String(e)}));""")
def cache_keys(driver):
    return async_js(driver,"const done=arguments[arguments.length-1];caches.keys().then(done).catch(()=>done([]));")
def cache_digest(driver,cache,path):
    return async_js(driver,"""const [name,path]=arguments,done=arguments[arguments.length-1];(async()=>{
      if(!(await caches.keys()).includes(name))return done(null);
      const r=await (await caches.open(name)).match(new URL(path,location.origin));
      if(!r)return done(null);
      const digest=await crypto.subtle.digest('SHA-256',await r.arrayBuffer());done([...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join(''));
    })().catch(()=>done(null));""",cache,path)
def worker_key(driver,revision):
    return next((k for k in cache_keys(driver) if k.endswith(":"+revision)),None)
def current_js(driver):
    return driver.js("return [...document.scripts].find(x=>x.src&&['player.js','dashboard.js'].includes(new URL(x.src).pathname.split('/').pop()))?.src||''")
def script_is(driver,revision,file):
    return urlsplit(current_js(driver)).path==f"/_wayline-shell/{revision}/js/{file}.js"
def old_js(driver,file):
    return urlsplit(current_js(driver)).path==f"/js/{file}.js"
def listener_ready(driver):
    return driver.js("""return document.querySelector('#trackName')?.textContent==='Fixture First'&&
      !!document.querySelector('#stationCards')&&[...document.querySelectorAll('audio')].every(a=>!a.getAttribute('src'))&&
      window.fixturePlayCalls===0&&!window.__unexpectedWrongRelease;""")
def admin_ready(driver):
    return driver.js("""return document.querySelector('#companySelect')?.options.length>0&&
      !sessionStorage.getItem('wayline-radio:api-session:v1')&&!window.__unexpectedWrongRelease;""")
def inject(driver):
    driver.call("POST","/goog/cdp/execute",{"cmd":"Network.enable","params":{}})
    driver.call("POST","/goog/cdp/execute",{"cmd":"Network.setBlockedURLs","params":{"urls":["*fonts.googleapis.com*","*fonts.gstatic.com*","*/stream/*","*/audio/*"]}})
    driver.call("POST","/goog/cdp/execute",{"cmd":"Page.addScriptToEvaluateOnNewDocument","params":{"source":"""
      window.fixtureCalls=[];window.fixturePlayCalls=0;window.fixtureClipboardCalls=0;window.fixtureShareCalls=0;
      const nativeFetch=window.fetch.bind(window);
      window.fetch=(input,options)=>{
        const url=new URL(input instanceof Request?input.url:input,location.href);
        const method=String(options?.method||(input instanceof Request?input.method:'GET')).toUpperCase();
        if(url.origin===location.origin&&(url.pathname.startsWith('/api/')||url.pathname.startsWith('/stream/')||url.pathname.includes('/audio/'))){
          window.fixtureCalls.push([method,url.pathname,url.search]);
          if(!navigator.onLine||method!=='GET')return Promise.reject(new Error('Synthetic fixture unavailable'));
          if(url.pathname==='/api/v1/public/stations'&&(location.pathname.startsWith('/_wayline-shell/')||new URL(location.href).searchParams.has('fixture-catalog')))return nativeFetch(input,options);
          if(url.pathname==='/api/v1/public/stations')return Promise.resolve(new Response(JSON.stringify({stations:[
            {slug:'first',name:'Fixture First',company_slug:'first-co',company_name:'First',description:'Synthetic',stream_url:'',is_live:false},
            {slug:'linked',name:'Fixture Linked',company_slug:'linked-co',company_name:'Linked',description:'Synthetic',stream_url:'/stream/linked',is_live:true}
          ]}),{headers:{'content-type':'application/json'}}));
          if(url.pathname==='/api/v1/public/announcements')return Promise.resolve(new Response('{"announcements":[]}',{headers:{'content-type':'application/json'}}));
          return Promise.reject(new Error('Private API/media disabled'));
        }
        return nativeFetch(input,options);
      };
      HTMLMediaElement.prototype.play=function(){window.fixturePlayCalls++;return Promise.reject(new Error('Fixture blocks audio'))};
      Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText(){window.fixtureClipboardCalls++;return Promise.reject(new Error('Clipboard blocked'));},readText(){window.fixtureClipboardCalls++;return Promise.reject(new Error('Clipboard blocked'));}}});
      Object.defineProperty(navigator,'share',{configurable:true,value(){window.fixtureShareCalls++;return Promise.reject(new Error('Share blocked'));}});
    """}})
def switch(driver,handle):driver.call("POST","/window",{"handle":handle})
def new_tab(driver):
    result=driver.call("POST","/window/new",{"type":"tab"});switch(driver,result["handle"]);inject(driver);return result["handle"]
def close_tab(driver,handle):switch(driver,handle);driver.call("DELETE","/window")
def update(driver):
    return async_js(driver,"""const done=arguments[arguments.length-1];navigator.serviceWorker.getRegistration().then(r=>r.update()).then(()=>done(true)).catch(()=>done(false));""")
def root_bytes(proxy,body):
    r,headers,data=router.issue(proxy.server_port,"/")
    verify(r==200 and H(data)==H(body) and headers.get("cache-control")=="no-cache","actual API root alias exact over stable browser origin")
def assert_no_page_side_effects(driver,label):
    verify(driver.js("""return window.fixturePlayCalls===0&&window.fixtureClipboardCalls===0&&window.fixtureShareCalls===0&&
      window.fixtureCalls.every(x=>x[0]==='GET'&&['/api/v1/public/stations','/api/v1/public/announcements'].includes(x[1]))&&
      [...document.querySelectorAll('audio')].every(a=>!a.getAttribute('src'));"""),label)

def wait_active_root(driver,proxy,revision):
    # No claim/skipWaiting: after old controlled tabs close, an initial fresh
    # page can be uncontrolled or still old. Close transitional clients before retry.
    handle=driver.call("GET","/window")
    until=time.monotonic()+45
    while time.monotonic()<until:
        driver.goto(proxy.origin+"/")
        if script_is(driver,revision,"player") and sw_info(driver).get("controlled"):
            return handle
        other=new_tab(driver);close_tab(driver,handle);switch(driver,other);handle=other;time.sleep(.4)
    raise AssertionError("immutable worker never became active: "+revision)

def native(root,legacy_root,packages,archive,pin):
    proxy=StableProxy()
    a,b=packages[-2:];ga,gb=router.graph(a),router.graph(b)
    ra,rb=ga["revision"],gb["revision"]
    old=(legacy_root/"apps/web/index.html").read_bytes()
    opts=lambda p,alias=False:router.settings(p,[q for q in packages if q!=p],archive,pin,alias)
    with tempfile.TemporaryDirectory(prefix="wayline-actual-browser-") as tmp:
        work=pathlib.Path(tmp);(work/"downloads").mkdir();driver=None
        try:
            driver=Driver(work);inject(driver)
            with stage(proxy,legacy_root,{}):
                root_bytes(proxy,old)
                driver.goto(proxy.origin+"/")
                wait_for(lambda:sw_info(driver).get("active")=="activated","actual legacy worker active")
                driver.goto(proxy.origin+"/");wait_for(lambda:sw_info(driver).get("controlled") and listener_ready(driver),"controlled legacy listener")
                legacy_listener=driver.call("GET","/window")
                legacy_admin=new_tab(driver);driver.goto(proxy.origin+"/admin")
                wait_for(lambda:admin_ready(driver) and sw_info(driver).get("controlled"),"controlled legacy admin")
                verify(old_js(driver,"dashboard") and cache_digest(driver,"wayline-radio-shell-v4","/index.html")==H(old),"exact legacy shell cached")
            with stage(proxy,root,opts(a)):
                root_bytes(proxy,old)
                update(driver)
                wait_for(lambda:sw_info(driver).get("waiting")=="installed","A waits behind actual legacy worker")
                key=worker_key(driver,ra);verify(bool(key),"A cache staged")
                for path,digest in ga["assets"].items():
                    verify(cache_digest(driver,key,path)==digest,"A staged native cache exact "+path.rsplit("/",1)[-1])
                switch(driver,legacy_listener);driver.goto(proxy.origin+"/")
                wait_for(lambda:old_js(driver,"player") and listener_ready(driver),"legacy listener reload while A waits")
                verify(sw_info(driver).get("waiting")=="installed","A does not replace open legacy clients")
                switch(driver,legacy_admin);verify(old_js(driver,"dashboard") and admin_ready(driver),"legacy admin remains coherent")
                neutral=new_tab(driver)
                close_tab(driver,legacy_listener);close_tab(driver,legacy_admin);switch(driver,neutral)
                listener_a=wait_active_root(driver,proxy,ra)
                wait_for(lambda:listener_ready(driver),"A active listener ready")
                verify("wayline-radio-shell-v4" in cache_keys(driver),"legacy cache retained on activation")
                root_bytes(proxy,old) # Uncontrolled recipient still sees legacy while staging.
                admin_a=new_tab(driver);driver.goto(proxy.origin+"/admin")
                wait_for(lambda:script_is(driver,ra,"dashboard") and admin_ready(driver),"A immutable admin ready")
            with stage(proxy,root,opts(b)):
                # Wrong bytes are injected in a disposable proxy, not a package.
                # Production loader itself refuses corrupt package startup.
                target=next(p for p in gb["assets"] if p.endswith("/js/dashboard.js"))
                proxy.fault=target;proxy.fault_hit.clear()
                update(driver)
                wait_for(proxy.fault_hit.is_set,"B wrong HTTP 200 bytes actually requested")
                wait_for(lambda:not sw_info(driver).get("installing") and not sw_info(driver).get("waiting"),"B failed install did not wait")
                failedkey=worker_key(driver,rb)
                verify(bool(failedkey) and cache_digest(driver,failedkey,f"/_wayline-shell/{rb}/__cache_complete__") is None,"B failed install never marks complete")
                verify(cache_digest(driver,failedkey,f"/_wayline-shell/{rb}/__cache_descriptor__")==H(gb["descriptor"].encode()) and
                       cache_digest(driver,failedkey,gb["aliases"]["/"])==gb["assets"][gb["aliases"]["/"]],"B failed install retained exact claim and verified earlier entry")
                switch(driver,listener_a)
                verify(script_is(driver,ra,"player") and listener_ready(driver),"A remains active after B failure")
                proxy.fault=None
                update(driver)
                wait_for(lambda:sw_info(driver).get("waiting")=="installed","B verified resume waits",seconds=35)
                bkey=worker_key(driver,rb);verify(bkey==failedkey,"B resumed same exact release cache")
                for path,digest in gb["assets"].items():
                    verify(cache_digest(driver,bkey,path)==digest,"B resumed native cache exact "+path.rsplit("/",1)[-1])
                switch(driver,admin_a);verify(script_is(driver,ra,"dashboard") and admin_ready(driver),"A admin preserved while B waits")
                neutral=new_tab(driver);close_tab(driver,listener_a);close_tab(driver,admin_a);switch(driver,neutral)
                listener_b=wait_active_root(driver,proxy,rb)
                wait_for(lambda:listener_ready(driver),"B online listener ready")
                verify(worker_key(driver,ra) and worker_key(driver,rb) and "wayline-radio-shell-v4" in cache_keys(driver),"A, B and legacy cache retained")
                root_bytes(proxy,old)
            # Only this synthetic fixture demonstrates the separate alias switch.
            with stage(proxy,root,{**opts(b,True),"WAYLINE_STATION_LINK_REVISION":rb},catalog=True):
                root_bytes(proxy,(b/gb["aliases"]["/"].lstrip("/")).read_bytes())
                switch(driver,listener_b)
                assert_no_page_side_effects(driver,"no automatic media or clipboard on B")
                driver.goto(proxy.origin+"/?fixture-catalog=1#station=road/alpha")
                wait_for(lambda:driver.js("return document.querySelector('#trackName')?.textContent==='Synthetic Alpha'&&!document.querySelector('#showStationLink').disabled"),"B exact linked station from actual API catalog header")
                driver.click("#showStationLink")
                qualified=proxy.origin+gb["aliases"]["/"]+"#station=road/alpha"
                verify(driver.js("const e=document.querySelector('#stationLinkValue');return e.readOnly&&e.value===arguments[0]&&document.activeElement===e;",qualified),"immutable qualified selection link after verified fixture opt-in")
                assert_no_page_side_effects(driver,"B link is explicitly selected only")
                driver.goto(qualified)
                wait_for(lambda:script_is(driver,rb,"player") and driver.js("return location.pathname===arguments[0]&&document.querySelector('#trackName')?.textContent==='Synthetic Alpha'&&!document.querySelector('#showStationLink').disabled&&document.querySelector('#stationLinkValue').hidden",gb["aliases"]["/"]),"actual qualified immutable entry resolves exact linked station without revealing link")
                assert_no_page_side_effects(driver,"qualified navigation is media-free")
                # Check actual offline navigation, not simulated navigator events.
                driver.call("POST","/goog/cdp/execute",{"cmd":"Network.emulateNetworkConditions","params":{"offline":True,"latency":0,"downloadThroughput":0,"uploadThroughput":0}})
                driver.goto(qualified.replace("#station=", "?offline=1#station="))
                wait_for(lambda:script_is(driver,rb,"player") and driver.js("""return !navigator.onLine&&
                  document.querySelector('#stationCatalogStatus')?.textContent.includes('Could not verify the linked station')&&
                  document.querySelector('#playButton').disabled&&document.querySelector('#showStationLink').disabled&&
                  document.querySelector('#stationLinkValue').hidden&&document.querySelector('#stationLinkValue').value===''&&
                  !document.querySelector('.station-card');"""),"B actual offline linked selection fails closed after initialization")
                driver.goto(proxy.origin+"/admin/")
                wait_for(lambda:script_is(driver,rb,"dashboard") and admin_ready(driver),"B exact published admin shell initializes offline")
                driver.click('[data-page="analytics"]')
                verify(driver.js("""return document.querySelector('#analyticsRows')?.textContent.includes('Connect the API to view audience analytics.')&&
                  document.querySelector('#analyticsDailyRows')?.textContent.includes('Connect the API to view audience analytics.')&&
                  document.querySelector('#modeLabel')?.textContent.includes('LOCAL DEMO MODE');"""),"published B admin explicitly distinguishes offline demo from connected analytics")
                verify(async_js(driver,"""const done=arguments[arguments.length-1];fetch('/invite').then(()=>done(false)).catch(()=>done(true));"""),"offline private invitation is not served by shell worker")
                assert_no_page_side_effects(driver,"offline admin has no API writes or media")
                # Resume the same immutable generation; then prepare rollback to A.
                driver.call("POST","/goog/cdp/execute",{"cmd":"Network.emulateNetworkConditions","params":{"offline":False,"latency":0,"downloadThroughput":-1,"uploadThroughput":-1}})
                listener_b=driver.call("GET","/window")
            with stage(proxy,root,opts(a,True)):
                root_bytes(proxy,(a/ga["aliases"]["/"].lstrip("/")).read_bytes())
                update(driver)
                wait_for(lambda:sw_info(driver).get("waiting")=="installed","rollback A waits behind B")
                verify(script_is(driver,rb,"dashboard"),"B open admin retained during rollback wait")
                neutral=new_tab(driver);close_tab(driver,listener_b);switch(driver,neutral)
                wait_active_root(driver,proxy,ra)
                wait_for(lambda:listener_ready(driver),"A reactivated on rollback")
                verify(worker_key(driver,ra) and worker_key(driver,rb) and "wayline-radio-shell-v4" in cache_keys(driver),"rollback retains exact immutable/legacy caches")
                assert_no_page_side_effects(driver,"rollback root media-free")
                verify(any(m=="GET" and p=="/api/v1/public/stations" for m,p in proxy.requests),"actual synthetic catalog HTTP request witnessed")
                verify(not any(m not in ("GET","HEAD") or (p.startswith("/api/") and (m!="GET" or p!="/api/v1/public/stations")) or p.startswith("/stream/") or "/audio/" in p for m,p in proxy.requests),"zero private API, writes or media to actual router")
        finally:
            if driver:driver.close()
            proxy.finish()

def main():
    p=argparse.ArgumentParser();p.add_argument("--root",type=pathlib.Path,required=True)
    p.add_argument("--legacy-root",type=pathlib.Path,required=True);p.add_argument("--packages",type=pathlib.Path,nargs="+",required=True)
    args=p.parse_args();root=args.root.resolve();legacy=args.legacy_root.resolve();packages=[p.resolve() for p in args.packages]
    assert len(packages)==4 and len({router.graph(p)["revision"] for p in packages})==4
    with tempfile.TemporaryDirectory(prefix="wayline-browser-archive-") as tmp:
        archive=pathlib.Path(tmp)/"legacy";pin=router.create_archive(legacy/"apps/web",archive)
        native(root,legacy,packages,archive,pin)
if __name__=="__main__":main()
