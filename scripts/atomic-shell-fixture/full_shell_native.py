#!/usr/bin/env python3
"""Native-ready Chromium acceptance: integrity, staged update, local admin and offline shell.

Uses a disposable browser profile and loopback-only immutable graph fixture. No actual
media, providers, user session, credentials, external API, clipboard or deployment.
"""
import pathlib
import tempfile
import time
from driver_support import Driver, cdp, wait_for, verify
from shell_fixture_server import start

ROOT=pathlib.Path(__file__).resolve().parent
def async_js(driver, script):
    return driver.call("POST","/execute/async",{"script":script,"args":[]})
def sw_info(driver):
    return async_js(driver,"""const done=arguments[0];navigator.serviceWorker.getRegistration().then(r=>done({
      active:r?.active?.state||null,installing:r?.installing?.state||null,waiting:r?.waiting?.state||null,
      controlled:!!navigator.serviceWorker.controller,controller:navigator.serviceWorker.controller?.scriptURL||null
    })).catch(e=>done({error:String(e)}))""")
def cache_keys(driver):
    return async_js(driver,"const done=arguments[0];caches.keys().then(done).catch(()=>done([]))")
def current_bundle(driver):
    return driver.js("return [...document.scripts].find(x=>x.src&&(/player\\.|dashboard\\./).test(x.src))?.src||''")
def asset(graph,n):
    return next(p for p in graph["assets"] if n in p)
def admin_ready(driver):
    return driver.js("return document.querySelector('#companySelect')?.options.length>0&&!sessionStorage.getItem('wayline-radio:api-session:v1')&&document.querySelector('#teamNav')?.hidden&&fixtureLoadErrors.length===0")
def listener_ready(driver, offline=False):
    expected = "Could not load stations. Check your connection." if offline else "No stations are available right now."
    return driver.js("""return document.querySelector('#stationCatalogStatus')?.textContent===arguments[0] &&
        document.querySelector('#stationFilters')?.hidden===false && document.querySelector('#playButton')?.disabled &&
        [...document.querySelectorAll('audio')].every(a=>!a.getAttribute('src')) && fixtureLoadErrors.length===0""",expected)
def switch(driver,handle):
    driver.call("POST","/window",{"handle":handle})
def install_observer(driver):
    cdp(driver,"Page.addScriptToEvaluateOnNewDocument",{"source":"""
      window.fixtureLoadErrors=[];
      window.addEventListener('error',e=>fixtureLoadErrors.push(e.target?.src||String(e.message||'error')),true);
    """})
def new_tab(driver):
    result=driver.call("POST","/window/new",{"type":"tab"})
    switch(driver,result["handle"])
    install_observer(driver)
    return result["handle"]
def close_tab(driver,handle):
    switch(driver,handle);driver.call("DELETE","/window")
def update(driver):
    return async_js(driver,"""const done=arguments[0];navigator.serviceWorker.getRegistration().then(r=>r.update()).then(()=>done(true)).catch(()=>done(false))""")
def main():
    srv=start(ROOT)
    a=srv.graphs["fullsafe-a"][0];b=srv.graphs["fullsafe-b"][0]
    try:
        with tempfile.TemporaryDirectory(prefix="wayline-shell-native-") as folder:
            driver=Driver(pathlib.Path(folder))
            try:
                install_observer(driver)
                # Before any service worker controls the origin: wrong active JS SRI
                # must fail without running even the inert marker.
                for route,module in (("/", "/js/player."),("/admin", "/js/dashboard.")):
                    bad=asset(a,module);srv.corrupt=bad
                    previous=len(srv.requests)
                    driver.goto(srv.origin+route)
                    wait_for(lambda:driver.js("return fixtureLoadErrors.some(x=>x.includes(arguments[0]))",bad),"native SRI load error")
                    verify(driver.js("return window.__unexpectedWrongRelease!==true") and
                           not any(p.startswith("/api/") for _,p in srv.requests[previous:]) and
                           not sw_info(driver).get("active"),"wrong first uncontrolled "+module+" bundle blocked by SRI")
                srv.corrupt=None
                before=len(srv.requests)
                driver.goto(srv.origin+"/")
                wait_for(lambda:sw_info(driver).get("active")=="activated","release A activation")
                wait_for(lambda:any(p=="/api/v1/public/stations" for _,p in srv.requests[before:]),"listener startup with empty synthetic catalog")
                driver.goto(srv.origin+"/")
                wait_for(lambda:sw_info(driver).get("controlled"),"A controls reloaded listener")
                wait_for(lambda:listener_ready(driver),"actual A listener catalog rendered")
                verify("/fullsafe-a/" in current_bundle(driver) and sw_info(driver).get("controller")==srv.origin+"/sw.js","actual initialized root alias served coherent A listener")
                verify(not any("announcement-playout." in p or "/js/config." in p for _,p in srv.requests),"no separately loaded JS dependencies")
                verify(driver.js("return [...document.querySelectorAll('a[href]')].every(a=>a.getAttribute('href').startsWith('/'))"),"listener navigation is absolute")
                # Seed inert legacy/unrelated caches to verify they survive activation.
                verify(async_js(driver,"""const done=arguments[0];Promise.all(['wayline-radio-shell-v4','fixture-unrelated'].map(async n=>{
                    const c=await caches.open(n);await c.put('/inert-test-marker',new Response('inert'));})).then(()=>done(true)).catch(()=>done(false));"""),"legacy and unrelated fixture caches seeded")
                old_listener=driver.call("GET","/window")
                old_admin=new_tab(driver)
                driver.goto(srv.origin+"/admin")
                wait_for(lambda:admin_ready(driver) and sw_info(driver).get("controlled"),"separate A dashboard ready and controlled")
                verify("/fullsafe-a/" in current_bundle(driver),"A admin alias uses matching bundled config/dashboard")
                # Corrupt B while A remains active; confirm a request actually hit the bad asset.
                srv.release="fullsafe-b";srv.corrupt=asset(b,"/js/dashboard.")
                begin=len(srv.requests);update(driver)
                wait_for(lambda:any(p==srv.corrupt for _,p in srv.requests[begin:]),"B wrong asset requested")
                wait_for(lambda:not sw_info(driver).get("installing") and not sw_info(driver).get("waiting"),"bad B installation rejected")
                switch(driver,old_listener)
                verify("/fullsafe-a/" in current_bundle(driver) and listener_ready(driver),"wrong HTTP 200 B does not replace open active A listener")
                switch(driver,old_admin)
                # Resume matching descriptor after correct immutable asset becomes available.
                srv.corrupt=None;update(driver)
                wait_for(lambda:sw_info(driver).get("waiting")=="installed","B waits behind old controlled A",seconds=35)
                switch(driver,old_listener)
                verify("/fullsafe-a/" in current_bundle(driver) and listener_ready(driver) and sw_info(driver).get("waiting")=="installed","independent open controlled A listener retains A while B waits")
                switch(driver,old_admin)
                verify("/fullsafe-a/" in current_bundle(driver) and admin_ready(driver) and sw_info(driver).get("waiting")=="installed","independent open controlled A admin retains A while B waits")
                # Keep a never-origin neutral tab, close both actual controlled A clients.
                neutral=new_tab(driver)
                close_tab(driver,old_listener);close_tab(driver,old_admin);switch(driver,neutral)
                def observed_b():
                    nonlocal neutral
                    time.sleep(.6);driver.goto(srv.origin+"/")
                    if "/fullsafe-b/" in current_bundle(driver) and sw_info(driver).get("controlled"):
                        return True
                    prior=neutral;neutral=new_tab(driver);close_tab(driver,prior);switch(driver,neutral)
                    return False
                wait_for(observed_b,"B normally activates after both A clients close",seconds=40)
                wait_for(lambda:listener_ready(driver),"actual B online listener catalog rendered")
                verify(sw_info(driver).get("controller")==srv.origin+"/sw.js","B listener has expected controlled root worker")
                verify(any(k.endswith(":fullsafe-b") for k in cache_keys(driver)) and
                       not any(k.endswith(":fullsafe-a") for k in cache_keys(driver)) and
                       {"wayline-radio-shell-v4","fixture-unrelated"}.issubset(cache_keys(driver)),
                       "normal activation preserves unrelated and legacy but retires prior atomic revision")
                # The new exact linked listener must never choose the first station
                # or attach media merely because a public station fragment is present.
                srv.stations=[
                    {"slug":"other","name":"Other fixture","company_slug":"other-co","company_name":"Other","description":"Synthetic","stream_url":"","is_live":False},
                    {"slug":"linked","name":"Linked fixture","company_slug":"linked-co","company_name":"Linked","description":"Synthetic","stream_url":"/stream/linked","is_live":True}
                ]
                srv.announcement_companies.clear()
                driver.goto(srv.origin+"/#station=linked-co/linked")
                wait_for(lambda:driver.js("return document.querySelector('#trackName').textContent==='Linked fixture' && !document.querySelector('#playButton').disabled"),"B exact linked station")
                wait_for(lambda:["linked-co"] in srv.announcement_companies,"only linked company feed")
                verify(all(x==["linked-co"] for x in srv.announcement_companies) and
                       driver.js("return document.querySelector('#radioAudio').paused && !document.querySelector('#radioAudio').getAttribute('src')"),
                       "B linked selection is exact, company-scoped and media-free")
                driver.js("location.hash='#station=other-co/linked'")
                wait_for(lambda:driver.js("return document.querySelector('#stationCatalogStatus').textContent.includes('unavailable or ambiguous') && document.querySelector('#playButton').disabled"),"B wrong-company link rejected")
                verify(driver.js("return document.querySelector('#radioAudio').paused && !document.querySelector('#radioAudio').getAttribute('src')"),"B wrong-company link never attaches media")
                srv.stations=[]
                driver.goto(srv.origin+"/")
                wait_for(lambda:listener_ready(driver),"B normal empty catalog remains available")
                driver.goto(srv.origin+"/admin")
                wait_for(lambda:admin_ready(driver),"B admin ready")
                verify("/fullsafe-b/" in current_bundle(driver),"B admin source graph is coherent")
                # Real browser offline; no media and no API service.
                cdp(driver,"Network.enable",{})
                cdp(driver,"Network.emulateNetworkConditions",{"offline":True,"latency":0,"downloadThroughput":0,"uploadThroughput":0})
                driver.goto(srv.origin+"/")
                wait_for(lambda:listener_ready(driver,offline=True),"actual B offline listener failure state rendered")
                verify("/fullsafe-b/" in current_bundle(driver) and sw_info(driver).get("controlled"),"B listener initializes offline with visible unavailable state and no media")
                driver.goto(srv.origin+"/admin/")
                wait_for(lambda:admin_ready(driver),"B local demo dashboard offline")
                verify("/fullsafe-b/" in current_bundle(driver),"B admin static shell reloads offline")
                cdp(driver,"Network.emulateNetworkConditions",{"offline":False,"latency":0,"downloadThroughput":-1,"uploadThroughput":-1})
                verify(not any(method not in ("GET","HEAD") or
                   (path.startswith("/api/") and path not in ("/api/v1/public/stations","/api/v1/public/announcements")) or
                   path.startswith(("/stream/","/invite")) or "/audio/" in path
                   for method,path in srv.requests),"only synthetic public read endpoints, zero private API/media/writes")
            finally:
                driver.close()
    finally:
        srv.shutdown();srv.server_close()
if __name__=="__main__":
    main()
