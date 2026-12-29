#!/usr/bin/env python3
"""Actual Chromium DOM and disposable HTTP catalog; no clipboard, sharing or media."""
import argparse, collections, functools, hashlib, http.server, shutil, tempfile, threading
from pathlib import Path
from urllib.parse import urlsplit
from listener_browser_acceptance import CatalogHandler, Driver, TG, EN, wait_for, verify

PLAYER="8155fbda6efa2eca37098a7f33a6802f3cac6e7d"
ENTRY="f117e1ccf9c54936e8706190bbb52583594e515c"

def blob(path):
    body=path.read_bytes()
    return hashlib.sha1(b"blob "+str(len(body)).encode()+b"\0"+body).hexdigest()

FIRST_ENTRY="/_wayline-shell/"+("a"*64)+"/index.html"
NEXT_ENTRY="/_wayline-shell/"+("b"*64)+"/index.html"

class DelayedCatalogHandler(CatalogHandler):
    def end_headers(self):
        if urlsplit(self.path).path=="/api/v1/public/stations" and self.link_entry is not None:
            self.send_header("X-Wayline-Station-Link-Entry",self.link_entry)
        super().end_headers()

    def do_GET(self):
        if urlsplit(self.path).path=="/api/v1/public/stations":
            self.link_entry=self.server.link_entry
            with self.server.gate_lock:
                gate=self.server.gates.popleft() if self.server.gates else None
            if gate:
                self.link_entry=gate["entry"]
                self.server.requests.append("/api/v1/public/stations")
                gate["started"].set()
                if not gate["release"].wait(8):
                    self.send_error(503,"Synthetic fixture timeout");return
                try:
                    self.send_json({"stations":gate["rows"]})
                    gate["responded"].set()
                except (BrokenPipeError,ConnectionResetError):pass
                return
        super().do_GET()

def gate(server,rows):
    item={"started":threading.Event(),"release":threading.Event(),"responded":threading.Event(),"rows":rows,"entry":server.link_entry}
    with server.gate_lock:
        server.gates.append(item)
        server.all_gates.append(item)
    return item

def assert_hidden(driver,label,disabled=None):
    state=driver.js("""const f=document.querySelector('#stationLinkValue'),b=document.querySelector('#showStationLink');
      return {hidden:f.hidden,raw:f.value,label:document.querySelector('#stationLinkLabel').hidden,disabled:b.disabled};""")
    verify(state["hidden"] and state["label"] and state["raw"]=="" and
           (disabled is None or state["disabled"]==disabled),label)

def show(driver,expected):
    driver.click("#showStationLink")
    verify(driver.js("""const field=document.querySelector('#stationLinkValue');
      return !field.hidden&&field.readOnly&&field.value===arguments[0]&&
        document.activeElement===field&&field.selectionStart===0&&field.selectionEnd===field.value.length&&
        document.querySelector('#stationLinkStatus').getAttribute('aria-live')==='polite';
      """,expected),"explicit readonly link, focused and selected for manual copy only")

def outage(driver,server,old,fresh,*,initial=False):
    stale_gate=gate(server,old)
    fresh_gate=gate(server,fresh)
    if initial:
        driver.goto(server.origin+"/?initial-delayed=1")
    else:
        driver.js("document.dispatchEvent(new Event('visibilitychange'))")
    wait_for(stale_gate["started"].is_set,"pre-outage request pending")
    driver.js("window.fixtureOnline=false;window.dispatchEvent(new Event('offline'));")
    assert_hidden(driver,"observed offline clears selection link and disables Show",True)
    driver.js("window.fixtureOnline=true;window.dispatchEvent(new Event('online'));")
    assert_hidden(driver,"online event alone cannot verify link",True)
    stale_gate["release"].set()
    wait_for(fresh_gate["started"].is_set,"post-outage fresh catalog request admitted")
    # Distinguish successful old data processing from a request timeout/abort.
    wait_for(stale_gate["responded"].is_set,"pre-outage response actually sent")
    wait_for(lambda:driver.js("return document.querySelector('#trackName').textContent===arguments[0]",old[0]["name"]),"pre-outage catalog processed while fresh response withheld")
    # Actual response from pre-outage request has settled, but fresh response is withheld.
    assert_hidden(driver,"pre-outage response across offline-online ABA never verifies link",True)
    fresh_gate["release"].set()
    wait_for(lambda:driver.js("return !document.querySelector('#showStationLink').disabled"),"fresh public catalog verifies link")
    wait_for(fresh_gate["responded"].is_set,"fresh response actually sent")
    assert_hidden(driver,"fresh catalog does not automatically reveal link",False)
    wait_for(lambda:driver.js("return document.querySelector('#trackName').textContent===arguments[0]",fresh[0]["name"]),"fresh catalog selected exact expected station")

def run(root):
    with tempfile.TemporaryDirectory(prefix="wayline-link-native-") as temporary:
        work=Path(temporary);(work/"downloads").mkdir()
        shutil.copytree(root/"apps"/"web",work/"site")
        # Synthetic qualified targets, not production descriptor identities.
        for entry in (FIRST_ENTRY,NEXT_ENTRY):
            shutil.copytree(root/"apps"/"web",work/"site"/entry.lstrip("/").rsplit("/",1)[0])
        assert blob(work/"site/index.html")==ENTRY
        assert blob(work/"site/js/player.js")==PLAYER
        server=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(DelayedCatalogHandler,directory=work/"site"))
        server.origin=f"http://127.0.0.1:{server.server_port}"
        server.gate_lock=threading.Lock();server.gates=collections.deque();server.all_gates=[]
        server.stations=[{**TG,"stream_url":"/stream/synthetic-private-address?ignored=1","is_live":True},EN]
        server.requests=[];server.announcement_companies=[];server.catalog_fail=False;server.link_entry=FIRST_ENTRY
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start();driver=None
        try:
            driver=Driver(work)
            driver.call("POST","/goog/cdp/execute",{"cmd":"Network.enable","params":{}})
            driver.call("POST","/goog/cdp/execute",{"cmd":"Network.setBlockedURLs","params":{"urls":["*fonts.googleapis.com*","*fonts.gstatic.com*","*/stream/*","*/audio/*"]}})
            driver.call("POST","/goog/cdp/execute",{"cmd":"Page.addScriptToEvaluateOnNewDocument","params":{"source":"""
              window.fixtureOnline=true;window.fixtureHidden=false;window.fixtureClipboardCalls=0;window.fixtureShareCalls=0;window.fixturePlayCalls=0;
              Object.defineProperty(navigator,'onLine',{configurable:true,get(){return window.fixtureOnline}});
              Object.defineProperty(document,'hidden',{configurable:true,get(){return window.fixtureHidden}});
              Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
                writeText(){window.fixtureClipboardCalls++;return Promise.reject(new Error('clipboard blocked'));},
                readText(){window.fixtureClipboardCalls++;return Promise.reject(new Error('clipboard blocked'));}
              }});
              Object.defineProperty(navigator,'share',{configurable:true,value(){window.fixtureShareCalls++;return Promise.reject(new Error('share blocked'));}});
              HTMLMediaElement.prototype.play=function(){window.fixturePlayCalls++;return Promise.reject(new Error('media blocked'))};
            """}})
            first={**TG,"name":"Fresh Dushanbe before click","stream_url":"/stream/synthetic-private-address?ignored=1","is_live":True}
            other={**EN,"name":"Fresh Alpha"}
            server.stations=[first,other]
            outage(driver,server,[TG,EN],server.stations,initial=True)
            expected=server.origin+FIRST_ENTRY+"#station=road/dushanbe"
            show(driver,expected)
            verify(driver.js("return !document.querySelector('#stationLinkValue').value.includes('private')&&!document.querySelector('#stationLinkValue').value.includes('?')"),"link excludes stream address and query")
            driver.click('[data-slug="alpha"]')
            assert_hidden(driver,"selection change hides previous link",False)
            show(driver,server.origin+FIRST_ENTRY+"#station=alpha-co/alpha")
            # Actual DOM status only: selected fixture Alpha has no source,
            # so locale projection must not produce an intermediate static
            # no-stream rewrite or repeat identical polite text.
            verify(driver.js("""const status=document.querySelector('#playerMessage'),select=document.querySelector('#languageSelect');
              const change=lang=>{select.value=lang;select.dispatchEvent(new Event('change',{bubbles:true}))};
              change('en');const observer=new MutationObserver(()=>{});
              observer.observe(status,{childList:true,characterData:true,subtree:true});
              const checks=[];
              for(const [lang,expected] of [['en','No stream URL configured'],['ru','URL потока не настроен'],['tg','Суроғаи пахш танзим нашудааст']]){
                const before=status.textContent;change(lang);const changed=observer.takeRecords().length;
                checks.push(status.textContent===expected&&changed===(before===expected?0:1));
                change(lang);checks.push(observer.takeRecords().length===0);
              }
              observer.disconnect();
              return checks.every(Boolean)&&!status.hasAttribute('data-i18n')&&status.getAttribute('role')==='status'&&
                document.querySelector('#radioAudio').paused&&!document.querySelector('#radioAudio').hasAttribute('src');
            """),"localized dynamic player status changes once and identical values never rewrite")
            # Existing dialog is localized and must fit 320/360 without overflow.
            for language,label in (("en","Verified public"),("ru","Проверенная публичная"),("tg","Пайванди оммавии")):
                driver.js("const e=document.querySelector('#languageSelect');e.value=arguments[0];e.dispatchEvent(new Event('change',{bubbles:true}))",language)
                verify(driver.js("return document.querySelector('#stationLinkLabel').textContent.includes(arguments[0])",label),"localized link label "+language)
                for width in (320,360):
                    driver.call("POST","/goog/cdp/execute",{"cmd":"Emulation.setDeviceMetricsOverride","params":{"width":width,"height":800,"deviceScaleFactor":1,"mobile":False}})
                    verify(driver.js("""const f=document.querySelector('#stationLinkValue'),r=f.getBoundingClientRect();
                      return innerWidth===arguments[0]&&document.documentElement.scrollWidth<=innerWidth&&r.width>0&&r.left>=0&&r.right<=innerWidth+1;""",width),f"link control fits {width}px {language}")
                    for selector in ("#showStationLink","#stationLinkValue"):
                        target=driver.js("""const e=document.querySelector(arguments[0]);e.scrollIntoView({block:'center',inline:'nearest'});
                          const r=e.getBoundingClientRect(),s=getComputedStyle(e);
                          const points=[[r.left+4,r.top+4],[r.right-4,r.bottom-4],[r.left+r.width/2,r.top+r.height/2]];
                          return {width:r.width,height:r.height,inside:r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1,
                            hits:points.every(([x,y])=>e.contains(document.elementFromPoint(x,y))),enabled:!e.disabled,
                            boundary:s.borderTopColor==='rgb(120, 148, 155)'&&s.borderTopStyle==='solid',
                            idle:!document.querySelector('#radioAudio').getAttribute('src')};""",selector)
                        verify(target["height"]>=44 and target["width"]>=44 and target["inside"] and target["hits"] and target["enabled"] and target["boundary"] and target["idle"],
                               f"selection-only {language} {width}px target {selector}: {target}")

            driver.js("const e=document.querySelector('#languageSelect');e.value='en';e.dispatchEvent(new Event('change'))")
            # Refresh ABA is distinct from first catalog load. Keep selected Alpha first.
            fresh2=[{**other,"name":"Fresh Alpha after outage"},first]
            server.stations=fresh2
            outage(driver,server,[{**other,"name":"Stale Alpha pre-outage response"},first],fresh2)
            show(driver,server.origin+FIRST_ENTRY+"#station=alpha-co/alpha")
            # Synthetic background/page restoration events while actual HTTP
            # replies are gated; these do not claim actual OS/BFCache lifecycle.
            for transition in ("visibility","page"):
                show(driver,server.origin+FIRST_ENTRY+"#station=alpha-co/alpha")
                old=[{**other,"name":"Stale Alpha "+transition},first]
                fresh=[{**other,"name":"Fresh Alpha "+transition},first]
                stale_gate=gate(server,old);fresh_gate=gate(server,fresh)
                driver.js("document.dispatchEvent(new Event('visibilitychange'))")
                wait_for(stale_gate["started"].is_set,"pre-background HTTP request started "+transition)
                if transition=="visibility":
                    driver.js("window.fixtureHidden=true;document.dispatchEvent(new Event('visibilitychange'))")
                    assert_hidden(driver,"background clears exact link",True)
                    driver.js("window.fixtureHidden=false;document.dispatchEvent(new Event('visibilitychange'))")
                else:
                    driver.js("window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))")
                    assert_hidden(driver,"pagehide clears exact link",True)
                    driver.js("window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))")
                assert_hidden(driver,"restoration alone cannot restore link",True)
                stale_gate["release"].set()
                wait_for(stale_gate["responded"].is_set,"stale HTTP response sent "+transition)
                wait_for(fresh_gate["started"].is_set,"post-restoration refresh pending "+transition)
                wait_for(lambda:driver.js("return document.querySelector('#trackName').textContent===arguments[0]",old[0]["name"]),"old response processed before fresh result")
                assert_hidden(driver,"stale response cannot verify link after restoration",True)
                fresh_gate["release"].set()
                wait_for(fresh_gate["responded"].is_set,"post-restoration fresh HTTP response actually sent "+transition)
                wait_for(lambda:driver.js("return document.querySelector('#trackName').textContent===arguments[0]",fresh[0]["name"]),"fresh response selected exact expected station")
                wait_for(lambda:driver.js("return !document.querySelector('#showStationLink').disabled"),"fresh catalog verifies available link")
                assert_hidden(driver,"fresh catalog never reveals link without explicit click",False)
                server.stations=fresh
            # A legacy/API response without explicit compatible entry revokes display,
            # but its valid station list still renders and remains selectable.
            show(driver,server.origin+FIRST_ENTRY+"#station=alpha-co/alpha")
            server.link_entry=NEXT_ENTRY
            server.stations=[{**other,"name":"Alpha focused capability rotation"},first]
            driver.js("document.dispatchEvent(new Event('visibilitychange'))")
            wait_for(lambda:driver.js("return document.querySelector('#trackName').textContent==='Alpha focused capability rotation'"),"new qualified capability while field focused")
            assert_hidden(driver,"new capability retires old value without auto reveal",False)
            verify(driver.js("return document.activeElement===document.querySelector('#showStationLink')"),"visible focused field retirement returns to enabled Show")
            show(driver,server.origin+NEXT_ENTRY+"#station=alpha-co/alpha")
            for capability,label in ((None,"legacy"),("/","unqualified"),(NEXT_ENTRY,"qualified revision change")):
                server.link_entry=capability
                name="Alpha catalog "+label
                server.stations=[{**other,"name":name},first]
                driver.js("document.dispatchEvent(new Event('visibilitychange'))")
                wait_for(lambda:driver.js("return document.querySelector('#trackName').textContent===arguments[0]",name),"fresh catalog processed "+label)
                assert_hidden(driver,"previous link cleared "+label,capability!=NEXT_ENTRY)
                if capability is None:
                    verify(driver.js("return document.activeElement===document.querySelector('#stationSearch')"),"focused field with no replacement capability returns to station search")
            show(driver,server.origin+NEXT_ENTRY+"#station=alpha-co/alpha")
            # The fixture serves a separate synthetic entry directory so that
            # the browser actually opens the qualified route and selects Alpha.
            verify(driver.js("return window.fixtureClipboardCalls===0&&window.fixtureShareCalls===0&&window.fixturePlayCalls===0&&document.querySelector('#radioAudio').paused&&!document.querySelector('#radioAudio').hasAttribute('src')"),"first document has zero clipboard/share/play calls before navigation")
            driver.goto(server.origin+NEXT_ENTRY+"#station=alpha-co/alpha")
            wait_for(lambda:driver.js("return document.querySelector('#trackName').textContent==='Alpha catalog qualified revision change'"),"qualified URL selects exact intended station")
            verify(driver.js("return location.pathname===arguments[0]&&document.querySelector('#radioAudio').paused&&!document.querySelector('#radioAudio').hasAttribute('src')",NEXT_ENTRY),"qualified navigation never starts media")
            assert_hidden(driver,"qualified navigation requires explicit Show",False)
            driver.js("document.querySelector('#showStationLink').focus()")
            verify(driver.js("return document.activeElement===document.querySelector('#showStationLink')"),"synthetic visible Show is focused before failure")
            server.link_entry=FIRST_ENTRY
            server.catalog_fail=True
            driver.js("document.dispatchEvent(new Event('visibilitychange'))")
            wait_for(lambda:driver.js("return document.querySelector('#showStationLink').disabled"),"failed catalog disables link")
            assert_hidden(driver,"catalog failure clears exposed value",True)
            verify(driver.js("return document.activeElement===document.querySelector('#stationSearch')"),"disabled focused Show moves to station search")
            server.catalog_fail=False
            server.stations=[first,{**first,"company_slug":"other"},other]
            # Select a verified unique slug then prove duplicate selected slug disables the link.
            driver.js("document.dispatchEvent(new Event('visibilitychange'))")
            wait_for(lambda:driver.js("return !document.querySelector('#showStationLink').disabled"),"fresh unique selection remains eligible")
            show(driver,server.origin+FIRST_ENTRY+"#station=alpha-co/alpha")
            server.stations=[first,other,{**other,"company_slug":"other"}]
            driver.js("document.dispatchEvent(new Event('visibilitychange'))")
            wait_for(lambda:driver.js("return document.querySelector('#showStationLink').disabled"),"duplicate slug disables link")
            assert_hidden(driver,"ambiguous public identity clears link",True)
            verify(driver.js("""return window.fixtureClipboardCalls===0&&window.fixtureShareCalls===0&&window.fixturePlayCalls===0&&
              document.querySelector('#radioAudio').paused&&!document.querySelector('#radioAudio').getAttribute('src');"""),"no clipboard/share/play API and no media attached")
            verify(not any("/stream/" in p or "/audio/" in p for p in server.requests),"zero media requests to disposable origin")
        finally:
            for item in server.all_gates:item["release"].set()
            if driver:driver.close()
            server.shutdown();server.server_close();thread.join(timeout=2)

if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("root",type=Path);run(p.parse_args().root)
