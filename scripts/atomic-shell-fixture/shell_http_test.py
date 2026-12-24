import hashlib, pathlib, urllib.request, urllib.error
from shell_fixture_server import start,MIME
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
srv=start(pathlib.Path(__file__).resolve().parent)
def get(path):
    with opener.open(srv.origin+path,timeout=3) as r:return r.read(),r.headers
def denied(path,code):
    try:get(path)
    except urllib.error.HTTPError as e:assert e.code==code
    else:raise AssertionError(path)
try:
    for rev in ("fullsafe-a","fullsafe-b"):
        srv.release=rev;graph,sw=srv.graphs[rev]
        for url,digest in graph["assets"].items():
            data,headers=get(url);assert hashlib.sha256(data).hexdigest()==digest
            assert headers["Content-Type"]==MIME[pathlib.PurePosixPath(url).suffix]
            assert "immutable" in headers["Cache-Control"]
        for route,url in graph["aliases"].items():
            data,headers=get(route);assert data==srv.assets[url] and headers["Cache-Control"]=="no-store"
        data,headers=get("/sw.js");assert data==sw and headers["Service-Worker-Allowed"]=="/" and headers["Cache-Control"]=="no-store"
    print("PASS: 16 exact immutable assets, 10 aliases, two worker responses, correct MIME and cache control")
    b=srv.graphs["fullsafe-b"][0];js=next(x for x in b["assets"] if "/js/player." in x)
    srv.corrupt=js;data,h=get(js);assert hashlib.sha256(data).hexdigest()!=b["assets"][js] and h["Cache-Control"]=="no-store"
    srv.corrupt=None;srv.missing=js;denied(js,404);srv.missing=None
    for path in ("/api/v1/admin/tracks","/invite?token=inert","/stream/test","/api/v1/public/announcements/inert/audio/en"):denied(path,403)
    denied("/other",404)
    try:opener.open(urllib.request.Request(srv.origin+"/api/v1/auth/login",data=b"{}",method="POST"))
    except urllib.error.HTTPError as e:assert e.code==403
    else:raise AssertionError("write admitted")
    print("PASS: wrong-200, missing, private API, invite, media, unknown and write fail controls")
finally:
    srv.shutdown();srv.server_close()
