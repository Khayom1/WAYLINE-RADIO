"""Native-ready mixed-shell acceptance. Synthetic catalog, no live media."""
import argparse,functools,hashlib,http.server,shutil,tempfile,threading
from pathlib import Path
from listener_browser_acceptance import CatalogHandler,Driver,TG,EN,wait_for,verify
ROOT=Path(__file__).resolve().parent
MESSAGES={
 "en":"The page and player versions do not match. Reload when you are online.",
 "ru":"Версии страницы и плеера не совпадают. Обновите страницу при подключении к интернету.",
 "tg":"Нусхаҳои саҳифа ва плеер мувофиқ нестанд. Ҳангоми пайвастшавӣ ба интернет саҳифаро нав кунед.",
}
def blob(path):
 data=path.read_bytes();return hashlib.sha1(b"blob "+str(len(data)).encode()+b"\0"+data).hexdigest()
def materialize(root,site):
 shutil.copytree(root/"apps"/"web",site)
 assert blob(root/"tests/fixtures/radio-legacy-listener.html")=="cc32809da162bf0afe6c6deb8fa0d4e1e34dd271"
 assert blob(site/"index.html")=="3a49e8a385ef550ef3c80422e68f67bff186f200"
 assert blob(site/"js/player.js")=="c2b3db6e693a033acb1618a8893464990d7fe5f5"
 shutil.copyfile(root/"tests/fixtures/radio-legacy-listener.html",site/"legacy.html")
def check(driver,server,origin):
 driver.call("POST","/goog/cdp/execute",{"cmd":"Network.enable","params":{}})
 driver.call("POST","/goog/cdp/execute",{"cmd":"Network.setBlockedURLs","params":{"urls":["*fonts.googleapis.com*","*fonts.gstatic.com*","*/stream/*","*/audio/*"]}})
 driver.call("POST","/goog/cdp/execute",{"cmd":"Page.addScriptToEvaluateOnNewDocument","params":{"source":"""
 window.fixture={api:0,play:0,writes:0,registration:0,interval:0,errors:0};
 const f=window.fetch;window.fetch=function(...a){if(String(a[0]).startsWith('/api/'))window.fixture.api++;return f.apply(this,a)};
 const set=Storage.prototype.setItem;Storage.prototype.setItem=function(...a){window.fixture.writes++;return set.apply(this,a)};
 const interval=window.setInterval;window.setInterval=function(...a){window.fixture.interval++;return interval.apply(this,a)};
 if(navigator.serviceWorker)Object.defineProperty(navigator.serviceWorker,'register',{configurable:true,value(){window.fixture.registration++;return Promise.resolve({});}});
 HTMLMediaElement.prototype.play=function(){window.fixture.play++;return Promise.reject(new DOMException('Synthetic fixture','NotAllowedError'));};
 window.addEventListener('error',()=>window.fixture.errors++);window.addEventListener('unhandledrejection',()=>window.fixture.errors++);
 """}})
 driver.goto(origin+"/legacy.html")
 wait_for(lambda:driver.js("return document.querySelector('#playerMessage').textContent")==MESSAGES["en"],"old HTML/new JS localized fail-closed warning")
 for lang in ("ru","tg","en"):
  driver.js("const e=document.querySelector('#languageSelect');e.value=arguments[0];e.dispatchEvent(new Event('change',{bubbles:true}));",lang)
  wait_for(lambda:driver.js("return [document.documentElement.lang,document.querySelector('#playerMessage').textContent]")==[lang,MESSAGES[lang]],"language "+lang)
 verify(driver.js("return document.querySelector('#playButton').disabled&&document.querySelector('#announcementAutoPlay').disabled&&document.querySelector('#playerMessage').getAttribute('role')==='status'"),"controls and accessible status")
 verify(driver.js("return window.fixture")==dict(api=0,play=0,writes=0,registration=0,interval=0,errors=0),"incompatible shell initiates no API/media/storage/poll/registration")
 verify(not any(p.startswith('/api/') or p.startswith('/stream/') for p in server.requests),"no server API/stream call in mismatch")
 # New matching shell normal catalog handling, with all synthetic stream URLs empty.
 driver.goto(origin+"/index.html")
 wait_for(lambda:driver.js("return document.querySelectorAll('.station-card').length===2"),"matching markup catalog")
 verify(driver.js("return window.fixture.api>=1&&window.fixture.play===0&&window.fixture.errors===0&&window.fixture.interval===2"),"normal catalog and polling; no media play")
 verify(not any(p.startswith('/stream/') or '/audio/' in p for p in server.requests),"no media transport")
def run(root):
 with tempfile.TemporaryDirectory(prefix="mixed-listener-") as temp:
  work=Path(temp);(work/"downloads").mkdir();materialize(root,work/"site")
  server=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(CatalogHandler,directory=work/"site"));server.requests=[];server.stations=[TG,EN]
  thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start();driver=None
  try:
   driver=Driver(work);check(driver,server,f"http://127.0.0.1:{server.server_port}")
  finally:
   if driver:driver.close()
   server.shutdown();server.server_close();thread.join(timeout=2)
if __name__=="__main__":
 parser=argparse.ArgumentParser();parser.add_argument("root",type=Path);run(parser.parse_args().root)
