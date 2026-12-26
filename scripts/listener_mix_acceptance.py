"""Native DOM + synthetic volume capability adapter. No native play or media bytes."""
import argparse, functools, hashlib, http.server, shutil, tempfile, threading
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit
from listener_browser_acceptance import CatalogHandler, Driver, TG, wait_for, verify

class MixHandler(CatalogHandler):
    def do_GET(self):
        path=urlsplit(self.path).path
        if path=="/api/v1/public/announcements":
            self.server.requests.append(path)
            self.send_json({"announcements":[{"id":"synthetic-mix","company_slug":"road","company_name":"Synthetic company","status":"published",
                "title_en":"Manual bulletin","body_en":"Synthetic text only","audio_languages":["en"],"published_at":datetime.now(timezone.utc).isoformat()}]})
        else:
            super().do_GET()

def blob(p):
    b=p.read_bytes();return hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()

def run(root):
    with tempfile.TemporaryDirectory(prefix="wayline-mix-native-") as temporary:
        work=Path(temporary);(work/"downloads").mkdir()
        shutil.copytree(root/"apps"/"web",work/"site")
        assert blob(work/"site/index.html")=="feec12161554742fdb09fbfaebace99312cecc46"
        assert blob(work/"site/js/player.js")=="e89a5368128813b83c4ed8a7f8688cacd57edd64"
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
                const prototype=HTMLMediaElement.prototype;
                Object.defineProperties(prototype,{
                  paused:{configurable:true,get(){return !state.get(this)}},
                  readyState:{configurable:true,get(){return state.get(this)?4:0}},
                  ended:{configurable:true,get(){return false}},
                  error:{configurable:true,get(){return null}},
                  volume:{configurable:true,get(){return this.id==='radioAudio'?window.fixtureMix.volume:1},set(v){
                    if(this.id!=='radioAudio')return;
                    window.fixtureMix.writes++;
                    if(mode==='ignore')return;
                    if(mode==='wrong'&&v===0.22){window.fixtureMix.volume=0.31;return}
                    window.fixtureMix.volume=v;
                  }}
                });
                prototype.load=function(){state.set(this,false)};
                prototype.pause=function(){state.set(this,false)};
                prototype.play=function(){
                  if(this.id==='radioAudio')window.fixtureMix.radio++;
                  else window.fixtureMix.announcement++;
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
                writes=driver.js("return window.fixtureMix.writes")
                driver.js("const a=document.querySelector('#announcementAutoPlay');a.checked=false;a.dispatchEvent(new Event('change'));a.checked=true;a.dispatchEvent(new Event('change'));document.dispatchEvent(new Event('visibilitychange'))")
                verify(driver.js("return window.fixtureMix.writes===arguments[0]&&window.fixtureMix.announcement===0",writes),"preference change cannot retry blocked mix")
                for lang,copy in [("ru","Автоматическое аудио"),("tg","Навозиши худкори")]:
                    driver.js("const el=document.querySelector('#languageSelect');el.value=arguments[0];el.dispatchEvent(new Event('change'))",lang)
                    wait_for(lambda:driver.js("return document.querySelector('#playerMessage').textContent.includes(arguments[0])",copy),"localized unavailable status "+lang)
                driver.js("const el=document.querySelector('#languageSelect');el.value='en';el.dispatchEvent(new Event('change'))")
                driver.click("#playButton")
                verify(driver.js("return document.querySelector('#radioAudio').paused&&window.fixtureMix.announcement===0"),"explicit Pause remains available")
            verify(not any("/stream/" in p or "/audio/" in p for p in server.requests),"zero real media requests")
        finally:
            if driver:driver.close()
            server.shutdown();server.server_close();thread.join(timeout=2)

if __name__=="__main__":
    parser=argparse.ArgumentParser();parser.add_argument("root",type=Path);run(parser.parse_args().root)
