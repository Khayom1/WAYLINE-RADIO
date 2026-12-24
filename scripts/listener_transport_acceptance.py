#!/usr/bin/env python3
"""Browser-ready configured-stream cancellation check; zero audio bytes, loopback only."""
import argparse
from contextlib import contextmanager
import functools
import http.server
from pathlib import Path
import select
import shutil
import socket
import tempfile
import threading
import time

from listener_browser_acceptance import Driver, CatalogHandler, TG, RU, EN, wait_for, verify

A = "/stream/synthetic-a"
B = "/stream/synthetic-b"
OFF = "/stream/synthetic-offline"
HOLD = {A, B}
MEDIA = HOLD | {OFF}

class Ledger:
    def __init__(self):
        self.lock = threading.Lock()
        self.events = []
        self.next_id = 0

    def started(self, path):
        with self.lock:
            self.next_id += 1
            n = self.next_id
            self.events.append(("start", n, path))
            return n

    def finished(self, n, path, outcome):
        with self.lock:
            self.events.append((outcome, n, path))

    def snapshot(self):
        with self.lock:
            return list(self.events)

    def starts(self, path=None):
        return [e for e in self.snapshot() if e[0] == "start" and (path is None or e[2] == path)]

    def disconnected(self, ids):
        gone = {e[1] for e in self.snapshot() if e[0] == "peer_closed"}
        return bool(ids) and set(ids) <= gone

class HoldingHandler(CatalogHandler):
    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path not in MEDIA:
            return super().do_GET()
        self.server.requests.append(path)
        n = self.server.ledger.started(path)
        outcome = "unexpected"
        try:
            if path == OFF:
                self.send_response(403)
                self.send_header("Content-Length", "0")
                self.end_headers()
                outcome = "offline_requested"
                return
            # No status line, headers, or body ever sent for the two pending media URLs.
            # A real cancellation is an observable peer EOF/reset, not a guessed UI state.
            deadline = time.monotonic() + self.server.hold_seconds
            while not self.server.stop_holds.is_set() and time.monotonic() < deadline:
                readable, _, _ = select.select([self.connection], [], [], .05)
                if not readable:
                    continue
                try:
                    data = self.connection.recv(4096, socket.MSG_PEEK)
                except (ConnectionResetError, BrokenPipeError):
                    outcome = "peer_closed"
                    return
                if not data:
                    outcome = "peer_closed"
                    return
                # Browser should not pipeline extra data on a withheld media request.
                outcome = "unexpected_peer_data"
                return
            outcome = "fixture_shutdown" if self.server.stop_holds.is_set() else "hold_timeout"
        finally:
            self.close_connection = True
            self.server.ledger.finished(n, path, outcome)

@contextmanager
def origin_for(site, hold_seconds=20):
    server = http.server.ThreadingHTTPServer(("127.0.0.1",0),
        functools.partial(HoldingHandler, directory=site))
    server.stations = [
        {**TG, "stream_url": A, "is_live": True},
        {**RU, "stream_url": B, "is_live": True},
        {**EN, "stream_url": OFF, "is_live": False},
    ]
    server.requests = []
    server.ledger = Ledger()
    server.stop_holds = threading.Event()
    server.hold_seconds = hold_seconds
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()
    try:
        yield server, "http://127.0.0.1:" + str(server.server_port)
    finally:
        server.stop_holds.set()
        server.shutdown()
        server.server_close()
        t.join(timeout=5)

def browser_state(driver):
    return driver.js("""const e=document.querySelector('#radioAudio'), b=document.querySelector('#playButton');
      return {src:e.getAttribute('src'),paused:e.paused,ready:e.readyState,
      disabled:b.disabled,label:b.getAttribute('aria-label'),
      message:document.querySelector('#playerMessage').textContent,
      station:document.querySelector('#trackName').textContent};""")

def idle(driver, station, disabled=False):
    s = browser_state(driver)
    return s["station"] == station and s["src"] is None and s["paused"] and s["disabled"] == disabled

def observe_quiet(server, expected, seconds=2.7):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        assert server.ledger.starts() == expected, "unexpected new media request"
        time.sleep(.05)

def pending_ids(server, path, before):
    previous = {e[1] for e in before}
    return [e[1] for e in server.ledger.starts(path) if e[1] not in previous]

def check_transport(driver, server, origin):
    driver.call("POST","/goog/cdp/execute",{"cmd":"Network.enable","params":{}})
    driver.call("POST","/goog/cdp/execute",{"cmd":"Network.setBlockedURLs","params":{
        "urls":["*fonts.googleapis.com*","*fonts.gstatic.com*"]}})
    driver.goto(origin + "/")
    wait_for(lambda:driver.js("return document.querySelectorAll('.station-card').length===3"),"configured catalog")
    verify(idle(driver,TG["name"]), "configured initial selection has no bound audio source")
    # Exercise existing search/favorite/polling/language without remote media.
    driver.click(".station-entry:nth-child(2) .station-favorite")
    driver.js("const e=document.querySelector('#stationSearch');e.value='Ҷаҳон';e.dispatchEvent(new Event('input',{bubbles:true}))")
    driver.js("const e=document.querySelector('#stationSearch');e.value='';e.dispatchEvent(new Event('input',{bubbles:true}))")
    server.stations = [{**server.stations[0], "name":"Ҷаҳон FM updated"}, *server.stations[1:]]
    driver.js("document.dispatchEvent(new Event('visibilitychange'))")
    wait_for(lambda: idle(driver,"Ҷаҳон FM updated"),"configured catalog poll")
    for lang in ("ru","tg","en"):
        driver.js("const e=document.querySelector('#languageSelect');e.value=arguments[0];e.dispatchEvent(new Event('change',{bubbles:true}))",lang)
        verify(idle(driver,"Ҷаҳон FM updated"),"idle after language "+lang)
    observe_quiet(server,[])
    verify(not server.ledger.starts(),"no configured stream request before deliberate play")

    driver.click("#playButton")
    wait_for(lambda:server.ledger.starts(A),"first intentional loopback HTTP request")
    s=browser_state(driver)
    verify(s["label"]=="Pause radio" and s["ready"]<3 and s["message"]!="STREAM PLAYING" and not s["disabled"],
           "pending play is cancellable and is not confirmed playback")
    driver.click("#playButton")
    wait_for(lambda:idle(driver,"Ҷаҳон FM updated"),"explicit pause detaches source")
    snapshot=server.ledger.starts()
    verify(all(e[2]==A for e in snapshot),"only requested station was contacted")
    wait_for(lambda:server.ledger.disconnected([e[1] for e in snapshot]),"peer closed after Pause",seconds=8)
    observe_quiet(server,snapshot)
    verify(idle(driver,"Ҷаҳон FM updated"),"no late play state or retry after Pause")

    driver.click("#playButton")
    wait_for(lambda:pending_ids(server,A,snapshot),"new deliberate pending start")
    driver.click('.station-card[data-slug="moscow"]')
    wait_for(lambda:idle(driver,RU["name"]),"switch detaches A and selects idle B")
    second=server.ledger.starts()
    verify(all(e[2]==A for e in second),"switch did not contact B automatically")
    wait_for(lambda:server.ledger.disconnected([e[1] for e in second]),"peer closed after station switch",seconds=8)
    observe_quiet(server,second)
    verify(idle(driver,RU["name"]),"stale A event did not play B")

    driver.click("#playButton")
    wait_for(lambda:pending_ids(server,B,second),"B explicit request")
    driver.click('.station-card[data-slug="alpha"]')
    wait_for(lambda:idle(driver,EN["name"],True),"offline station is not playable")
    third=server.ledger.starts()
    wait_for(lambda:server.ledger.disconnected([e[1] for e in third]),"peer closed on offline selection",seconds=8)
    observe_quiet(server,third)
    verify(not server.ledger.starts(OFF),"offline station never contacted")
    verify(not [e for e in server.ledger.snapshot() if e[0] in ("hold_timeout","unexpected_peer_data","fixture_shutdown","offline_requested")],
           "all intentional pending sockets ended by peer cancellation, not timeout")
    verify(not any("/audio/" in p for p in server.requests),"no announcement or additional audio request")
    print("Transport events:",server.ledger.snapshot(),flush=True)

def run(root):
    with tempfile.TemporaryDirectory(prefix="wayline-transport-") as temp:
        work=Path(temp)
        (work/"downloads").mkdir()
        shutil.copytree(root/"apps"/"web",work/"site")
        with origin_for(work/"site") as (server,origin):
            driver=None
            try:
                driver=Driver(work)
                check_transport(driver,server,origin)
            finally:
                if driver:
                    driver.close()

if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root",type=Path,required=True)
    run(parser.parse_args().root.resolve())
