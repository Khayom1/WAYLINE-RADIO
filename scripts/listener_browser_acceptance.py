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
    driver.click(".station-entry:nth-child(2) .station-favorite")
    verify(driver.js("return document.querySelector('.station-entry:nth-child(2) .station-favorite').getAttribute('aria-pressed')")== "true", "favorite pressed state")
    expected = json.dumps(["road", "moscow"], separators=(",", ":"))
    verify(driver.js("return JSON.parse(localStorage.getItem(arguments[0]))", KEY)==[expected], "favorite persisted by exact identity")
    driver.js("const e=document.querySelector('#stationSearch');e.value='ҶАҲОН роҳи';e.dispatchEvent(new Event('input',{bubbles:true}))")
    verify(driver.js("return document.querySelectorAll('.station-card').length===1 && document.querySelector('.station-card').innerText.includes('Ҷаҳон FM')"), "actual multilingual search")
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
    driver.click("#favoriteManagerList [data-remove-favorite]")
    verify(driver.js("return JSON.parse(localStorage.getItem(arguments[0]))", KEY)==[], "remove unavailable saved identity")
    verify(driver.js("return document.activeElement.id")=="favoriteManagerSummary", "focus returns to manager summary after removal")
    verify(driver.js("return document.querySelector('#trackName').textContent")==TG["name"], "filter and favorite operations did not switch station")
    for language in ("ru", "tg"):
        driver.js("const e=document.querySelector('#languageSelect');e.value=arguments[0];e.dispatchEvent(new Event('change',{bubbles:true}))", language)
        for width in (320, 360):
            driver.call("POST", "/goog/cdp/execute", {"cmd": "Emulation.setDeviceMetricsOverride",
                "params": {"width": width, "height": 800, "deviceScaleFactor": 1, "mobile": False}})
            dims=driver.js("return {viewport:innerWidth,scroll:document.documentElement.scrollWidth}")
            verify(dims["viewport"]==width and dims["scroll"]<=width, f"{language} at {width}px has no horizontal overflow: {dims}")
    # Selection-only linked stations use the real browser fragment and a fresh public
    # catalog. No click on Play; the fixture refuses every media request.
    driver.js("const e=document.querySelector('#languageSelect');e.value='en';e.dispatchEvent(new Event('change'))")
    alpha={**EN,"stream_url":"/stream/alpha","is_live":True}
    server.stations=[TG,alpha]
    server.announcement_companies.clear()
    saved_favorites=driver.js("return localStorage.getItem(arguments[0])",KEY)
    driver.goto(origin + "/?linked-fixture=1#station=alpha-co/alpha")
    wait_for(lambda: driver.js("return document.querySelector('#trackName').textContent===arguments[0]",EN["name"]),"exact linked station selected")
    wait_for(lambda: ["alpha-co"] in server.announcement_companies,"only selected company announcement requested")
    verify(all(company==["alpha-co"] for company in server.announcement_companies),"linked selection never requested another company")
    verify(driver.js("return document.querySelector('#radioAudio').paused && !document.querySelector('#radioAudio').getAttribute('src') && !document.querySelector('#playButton').disabled"),"linked Play available without attaching media")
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
