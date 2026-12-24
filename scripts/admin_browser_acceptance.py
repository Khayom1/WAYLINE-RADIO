#!/usr/bin/env python3
"""Real dashboard Chromium acceptance in an isolated, local-only demo."""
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


def key(driver, value, shift=False):
    actions = []
    if shift:
        actions.append({"type": "keyDown", "value": "\ue008"})
    actions.extend([{"type":"keyDown","value":value},{"type":"keyUp","value":value}])
    if shift:
        actions.append({"type":"keyUp","value":"\ue008"})
    driver.call("POST", "/actions", {"actions":[{"type":"key","id":"keyboard","actions":actions}]})
    driver.call("DELETE", "/actions")


def reset_page(driver, origin):
    driver.goto(origin + "/admin")
    wait_for(lambda:driver.js("return document.querySelector('#companySelect').options.length>0"),
             "local demo initial render")
    verify(driver.js("return !sessionStorage.getItem('wayline-radio:api-session:v1')"), "no API session")


def test_modal(driver, origin):
    reset_page(driver, origin)
    driver.click("#apiConnect")
    wait_for(lambda:driver.js("return document.querySelector('#apiLoginDialog').open && document.activeElement.id==='apiLoginEmail'"),
             "native login dialog and email focus")
    order = ["apiLoginEmail", "apiLoginPassword", "apiLoginCancel", "submit"]
    index = 0
    for reverse in (False, True):
        for _ in range(6):
            key(driver, "\ue004", reverse)
            index = (index + (-1 if reverse else 1)) % len(order)
            focus = driver.js("""const e=document.activeElement;return {inside:document.querySelector('#apiLoginDialog').contains(e),
                focused:document.hasFocus(),name:e.id||e.type||e.tagName}""")
            verify(focus["inside"] and focus["focused"] and focus["name"]==order[index],
                   f"native modal confines keyboard focus in order: expected {order[index]}, got {focus}")
    key(driver, "\ue00c")
    wait_for(lambda:driver.js("return !document.querySelector('#apiLoginDialog').open"), "Escape closes modal")
    verify(driver.js("return document.activeElement.id==='apiConnect'"), "Escape returns focus to Connect API")
    driver.click("#apiConnect")
    wait_for(lambda:driver.js("return document.activeElement.id==='apiLoginEmail'"), "reopened modal focus")
    driver.click("#apiLoginCancel")
    verify(driver.js("return !document.querySelector('#apiLoginDialog').open && document.activeElement.id==='apiConnect'"),
           "Cancel closes dialog and restores opener focus")


def viewport(driver,width):
    driver.call("POST","/goog/cdp/execute",{"cmd":"Emulation.setDeviceMetricsOverride",
        "params":{"width":width,"height":800,"deviceScaleFactor":1,"mobile":False}})


def test_drawer(driver,origin):
    viewport(driver,360)
    reset_page(driver,origin)
    driver.js("document.querySelector('#menuBtn').focus()")
    key(driver,"\ue004",True)
    closed_excluded=driver.js("return !document.querySelector('#sidebar').contains(document.activeElement)")
    print("Closed drawer tab focus:",driver.js("return document.activeElement.id || document.activeElement.className || document.activeElement.tagName"),flush=True)
    driver.click("#menuBtn")
    verify(driver.js("return document.querySelector('#sidebar').classList.contains('open') && document.querySelector('#menuBtn').getAttribute('aria-expanded')==='true'"),
           "drawer opens and reports expanded")
    verify(driver.js("return document.querySelector('#sidebar .nav-item.active')===document.activeElement"),
           "opening drawer focuses current navigation item")
    driver.js("document.querySelector('#sidebar .nav-item[data-page=overview]').focus()")
    verify(driver.js("return document.querySelector('#sidebar').contains(document.activeElement)"),
           "open drawer navigation can receive focus")
    key(driver,"\ue00c")
    verify(driver.js("return !document.querySelector('#sidebar').classList.contains('open') && document.querySelector('#menuBtn').getAttribute('aria-expanded')==='false' && document.activeElement.id==='menuBtn'"),
           "Escape closes drawer and restores menu focus")
    verify(closed_excluded,"closed mobile drawer is excluded from keyboard tab order")
    driver.click("#menuBtn")
    wait_for(lambda:driver.js("return Math.abs(document.querySelector('#sidebar').getBoundingClientRect().left)<1"),
             "drawer opening transition completes")
    driver.click("#sidebar .nav-item[data-page=library]")
    verify(driver.js("return !document.querySelector('#sidebar').classList.contains('open') && document.activeElement.id==='menuBtn' && document.querySelector('#menuBtn').getAttribute('aria-expanded')==='false'"),
           "drawer navigation closes and restores focus")
    driver.click("#menuBtn")
    viewport(driver,1000)
    wait_for(lambda:driver.js("return !document.querySelector('#sidebar').classList.contains('open') && getComputedStyle(document.querySelector('#sidebar')).visibility==='visible'"),
             "desktop sidebar visible without stale open state")
    driver.js("document.querySelector('#sidebar .nav-item.active').focus()")
    verify(driver.js("return document.querySelector('#sidebar').contains(document.activeElement)"),
           "desktop navigation is focusable")
    viewport(driver,360)
    wait_for(lambda:driver.js("return getComputedStyle(document.querySelector('#sidebar')).visibility==='hidden' && document.querySelector('#menuBtn').getAttribute('aria-expanded')==='false'"),
             "resize back to mobile keeps drawer closed")
    verify(driver.js("return !document.querySelector('#sidebar').contains(document.activeElement)"),
           "hidden drawer does not retain focused desktop navigation")


def test_viewports(driver,origin):
    reset_page(driver,origin)
    for lang in ("en","ru","tg"):
        driver.js("const e=document.querySelector('#languageSelect');e.value=arguments[0];e.dispatchEvent(new Event('change',{bubbles:true}))",lang)
        for width in (320,360):
            viewport(driver,width)
            result=driver.js("""const w=innerWidth;return {viewport:w,scroll:document.documentElement.scrollWidth,
                overflowing:[...document.querySelectorAll('main *')].filter(e=>e.getClientRects().length)
                  .map(e=>{const r=e.getBoundingClientRect();return {name:e.id||e.className||e.tagName,left:Math.round(r.left),right:Math.round(r.right)}})
                  .filter(r=>r.left < -1 || r.right > w+1).slice(0,12)}""")
            verify(result["viewport"]==width and result["scroll"]<=width,
                   f"{lang} at {width}px dashboard does not overflow: {result}")
            rect=driver.js("""return ['#menuBtn','#apiConnect','#companySelect','#languageSelect'].map(s=>{
                const r=document.querySelector(s).getBoundingClientRect();return {left:r.left,right:r.right,width:r.width,height:r.height};})""")
            verify(all(r["width"]>0 and r["height"]>0 and r["left"]>=-1 and r["right"]<=width+1 for r in rect),
                   f"{lang} at {width}px all topbar controls reachable")


def run(root):
    with tempfile.TemporaryDirectory(prefix="wayline-admin-") as temporary:
        work=Path(temporary)
        (work/"downloads").mkdir()
        # This fixture never permits an authenticated API request or media access.
        shutil.copytree(root/"apps"/"web",work/"site",ignore=shutil.ignore_patterns("sw.js"))
        server=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(AdminHandler,directory=work/"site"))
        server.requests=[]
        thread=threading.Thread(target=server.serve_forever,daemon=True)
        thread.start()
        driver=None
        failures=[]
        try:
            driver=Driver(work)
            driver.call("POST","/goog/cdp/execute",{"cmd":"Network.enable","params":{}})
            driver.call("POST","/goog/cdp/execute",{"cmd":"Network.setBlockedURLs",
                "params":{"urls":["*fonts.googleapis.com*","*fonts.gstatic.com*"]}})
            origin=f"http://127.0.0.1:{server.server_port}"
            for name,check in (("modal",test_modal),("drawer",test_drawer),("viewports",test_viewports)):
                try:
                    check(driver,origin)
                except AssertionError as error:
                    print("FAIL:",name,str(error),flush=True)
                    failures.append(name)
            verify(not any(method!="GET" or path.startswith(("/api/","/stream/")) or "/audio/" in path
                           for method,path in server.requests), "zero server writes, API or media requests")
            verify(not failures, "all independent native dashboard checks passed: "+str(failures))
        finally:
            if driver:driver.close()
            server.shutdown()
            server.server_close()
            thread.join(timeout=5)


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root",type=Path,default=Path(__file__).resolve().parents[1])
    run(parser.parse_args().root.resolve())
