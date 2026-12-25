"""Loopback-only release graph fixture; no real API, accounts, media or credentials."""
import json
import http.server
import pathlib
import threading
import urllib.parse
import hashlib

MIME = {".html":"text/html; charset=utf-8", ".js":"text/javascript; charset=utf-8",
        ".css":"text/css; charset=utf-8", ".svg":"image/svg+xml",
        ".webmanifest":"application/manifest+json; charset=utf-8"}

class Server(http.server.ThreadingHTTPServer):
    def __init__(self, root):
        super().__init__(("127.0.0.1", 0), Handler)
        self.graphs = {}
        self.assets = {}
        self.requests = []
        self.stations = []
        self.announcement_companies = []
        self.release = "fullsafe-a"
        self.corrupt = None
        self.missing = None
        for rev in ("fullsafe-a", "fullsafe-b"):
            directory = pathlib.Path(root) / ("build-" + rev)
            graph = json.loads((directory / "manifest.json").read_text())
            assert graph["revision"] == rev
            assert len(graph["assets"]) == 8
            for url,digest in graph["assets"].items():
                assert url.startswith("/_wayline-shell/"+rev+"/") and ".." not in url
                data = (directory / url.lstrip("/")).read_bytes()
                assert hashlib.sha256(data).hexdigest() == digest
                self.assets[url] = data
            self.graphs[rev] = (graph,(directory/"sw.js").read_bytes())
    @property
    def origin(self):
        return f"http://127.0.0.1:{self.server_port}"

class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass
    def respond(self, status, data, mime="text/plain; charset=utf-8", cache="no-store", worker=False):
        self.send_response(status)
        self.send_header("Content-Type",mime)
        self.send_header("Cache-Control",cache)
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("Content-Length",str(len(data)))
        if worker:self.send_header("Service-Worker-Allowed","/")
        self.end_headers()
        if self.command != "HEAD":self.wfile.write(data)
    def do_GET(self):
        path=urllib.parse.urlsplit(self.path).path
        self.server.requests.append((self.command,path))
        graph,worker=self.server.graphs[self.server.release]
        if path=="/sw.js":
            return self.respond(200,worker,MIME[".js"],worker=True)
        if path in ("/api/v1/public/stations","/api/v1/public/announcements"):
            if path.endswith("announcements"):
                self.server.announcement_companies.append(urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query).get("company_slug", []))
            data=json.dumps({"stations":self.server.stations} if path.endswith("stations") else {"announcements":[]}).encode()
            return self.respond(200,data,"application/json")
        if path.startswith(("/api/","/stream/","/invite")) or "/audio/" in path:
            return self.respond(403,b"Fixture denies all private API, invite and media.")
        alias=path in graph["aliases"]
        asset=graph["aliases"].get(path,path)
        if asset==self.server.missing:return self.respond(404,b"Fixture missing immutable asset")
        if asset in self.server.assets:
            data=self.server.assets[asset]
            if asset==self.server.corrupt:
                # Valid inert executable JS wrong-content control; a blocked SRI load never sets the flag.
                data=b"window.__unexpectedWrongRelease=true;" if asset.endswith(".js") else b"wrong immutable bytes"
            suffix=pathlib.PurePosixPath(asset).suffix
            cache="no-store" if alias or asset==self.server.corrupt else "public,max-age=31536000,immutable"
            return self.respond(200,data,MIME[suffix],cache)
        return self.respond(404,b"Unknown fixture path")
    do_HEAD=do_GET
    def do_POST(self):
        self.server.requests.append((self.command,urllib.parse.urlsplit(self.path).path))
        self.respond(403,b"No writes in fixture")
    do_PATCH=do_DELETE=do_PUT=do_POST

def start(root):
    server=Server(root)
    thread=threading.Thread(target=server.serve_forever,daemon=True)
    thread.start()
    return server
