"""Synthetic actual API router, optionally actual Docker API + Caddy.
No database, audio, provider, receiver, or deployment; no real invite token.
The local mode replaces only pg with a strict deny adapter.
"""
import argparse, base64, contextlib, hashlib, http.client, json, os, pathlib, shutil
import socket, subprocess, tempfile, time, uuid

FILES = ("index.html","admin.html","css/style.css","css/admin.css","js/player.js",
         "js/announcement-playout.js","js/dashboard.js","js/config.js",
         "manifest.webmanifest","assets/favicon.svg")
ALIASES = {"/":"index.html","/index.html":"index.html","/admin":"admin.html",
           "/admin/":"admin.html","/admin.html":"admin.html"}
MIME = {".html":"text/html", ".js":"text/javascript", ".css":"text/css",
        ".svg":"image/svg+xml", ".webmanifest":"application/manifest+json"}
H = lambda b: hashlib.sha256(b).hexdigest()

def assert_eq(actual, expected, label):
    if actual != expected:
        raise AssertionError(f"{label}: {actual!r} != {expected!r}")

# Query the exact Caddy container from the isolated API container. Docker
# internal networks need not support host port publication; none is requested.
DOCKER_HTTP = r"""
const http=require('node:http');
const [host,port,path,method,input]=process.argv.slice(1);
const body=input==='-'?null:Buffer.from(input,'base64');
const headers={'Accept-Encoding':'identity','Host':'localhost'};
if(body!==null){headers['Content-Type']='application/json';headers['Content-Length']=body.length;}
const request=http.request({host,port:Number(port),path,method,headers},response=>{
  let size=0;const chunks=[];
  response.on('data',chunk=>{
    size+=chunk.length;
    if(size>3*1024*1024){request.destroy(new Error('Fixture response exceeds bound'));return;}
    chunks.push(chunk);
  });
  response.on('end',()=>process.stdout.write(JSON.stringify([response.statusCode,response.headers,Buffer.concat(chunks).toString('base64')])));
  response.on('error',error=>{console.error(error.message);process.exitCode=1;});
});
request.setTimeout(3000,()=>request.destroy(new Error('Fixture HTTP timed out')));
request.on('error',error=>{console.error(error.message);process.exitCode=1;});
request.end(body);
"""
class DockerEndpoint:
    def __init__(self, client, caddy):
        self.client=client;self.caddy=caddy
    def request(self,path,method,body):
        encoded=base64.b64encode(body).decode() if body is not None else "-"
        result=docker_command("exec",self.client,"node","-e",DOCKER_HTTP,self.caddy,"80",path,method,encoded)
        status,headers,payload=json.loads(result.stdout)
        return status,headers,base64.b64decode(payload,validate=True)

def issue(port, path, method="GET", body=None):
    if isinstance(port,DockerEndpoint):return port.request(path,method,body)
    with contextlib.closing(http.client.HTTPConnection("127.0.0.1",port,timeout=3)) as c:
        headers={"Accept-Encoding":"identity","Host":"localhost"}
        if body is not None: headers["Content-Type"]="application/json"
        c.request(method,path,body,headers)
        r=c.getresponse()
        return r.status, dict((k.lower(),v) for k,v in r.getheaders()), r.read()

def ready(port, timeout=15):
    until=time.monotonic()+timeout
    while time.monotonic()<until:
        try:
            if issue(port,"/")[0]==200: return
        except (OSError,http.client.HTTPException,subprocess.CalledProcessError): pass
        time.sleep(.15)
    raise AssertionError("actual router did not start")

def check_response(port,path,expected,cache,mime,method="GET",caddy=False):
    status,headers,body=issue(port,path,method)
    assert_eq(status,200,path+" status")
    assert_eq(H(body),H(expected if method=="GET" else b""),path+" body "+method)
    assert_eq(headers.get("cache-control"),cache,path+" cache")
    assert_eq(headers.get("content-type","").split(";")[0],mime,path+" content type")
    assert_eq(headers.get("content-length"),str(len(expected)),path+" length")
    assert_eq(headers.get("x-content-type-options"),"nosniff",path+" nosniff")
    assert "default-src 'self'" in headers.get("content-security-policy",""),path+" CSP"
    if caddy:
        assert_eq(headers.get("strict-transport-security"),"max-age=31536000",path+" Caddy HSTS")
        assert_eq(headers.get("referrer-policy"),"strict-origin-when-cross-origin",path+" Caddy referrer policy")
    return headers

def check_denial(port,path,status,method="GET",body=None):
    actual,headers,payload=issue(port,path,method,body)
    assert_eq(actual,status,path+" denial")
    assert_eq(headers.get("cache-control"),"no-store",path+" denial cache")
    assert b"<html" not in payload.lower()
    if status==405: assert_eq(headers.get("allow"),"GET, HEAD",path+" methods")

def graph(path):
    return json.loads((path/"graph.json").read_text())["graph"]

def run_suite(port, mode, active, packages, archive, web, caddy=False):
    staged=mode=="staged"; enabled=mode!="default"
    visible=archive if enabled else web
    total=0
    for alias,relative in ALIASES.items():
        value=(active/graph(active)["aliases"][alias].lstrip("/")).read_bytes() if enabled and not staged else (visible/relative).read_bytes()
        check_response(port,alias,value,"no-cache","text/html",caddy=caddy); total+=1
    for p in FILES[2:]:
        data=(visible/p).read_bytes()
        cache="no-cache" if enabled or pathlib.Path(p).suffix in (".css",".js",".webmanifest") else "public,max-age=3600"
        check_response(port,"/"+p,data,cache,MIME[pathlib.Path(p).suffix],caddy=caddy); total+=1
    worker=(active/"sw.js" if enabled else web/"sw.js").read_bytes()
    heads=check_response(port,"/sw.js",worker,"no-cache","text/javascript",caddy=caddy); total+=1
    if enabled: assert_eq(heads.get("service-worker-allowed"),"/","worker scope")
    for p in packages:
        g=graph(p)
        for url,digest in g["assets"].items():
            if enabled:
                data=(p/url.lstrip("/")).read_bytes()
                assert_eq(H(data),digest,url+" manifest pin")
                check_response(port,url,data,"public,max-age=31536000,immutable",MIME[pathlib.Path(url).suffix],caddy=caddy); total+=1
            else:
                check_denial(port,url,404);total+=1
        first=next(iter(g["assets"]))
        if enabled:
            check_response(port,first,(p/first.lstrip("/")).read_bytes(),"public,max-age=31536000,immutable","text/html","HEAD",caddy);total+=1
            check_denial(port,first,405,"POST");total+=1
        for forbidden in ("sw.js","graph.json","legacy.json","invite.html","js/invite.js"):
            check_denial(port,f"/_wayline-shell/{g['revision']}/{forbidden}",404);total+=1
    check_denial(port,"/_wayline-shell/"+"0"*64+"/index.html",404);total+=1
    for alias,relative in {"/invite":"invite.html","/invite/":"invite.html","/invite.html":"invite.html",
                           "/js/invite.js":"js/invite.js","/css/invite.css":"css/invite.css"}.items():
        # No token or actual acceptance. The private flow is served outside the graph.
        check_response(port,alias,(web/relative).read_bytes(),"no-cache",MIME[pathlib.Path(relative).suffix],caddy=caddy);total+=1
    check_denial(port,"/api/v1/admin/dashboard",401);total+=1
    check_denial(port,"/api/v1/auth/accept-invitation",400,"POST",b"{}");total+=1
    check_denial(port,"/legacy.json",404);total+=1
    check_denial(port,"/graph.json",404);total+=1
    print(f"PASS {mode} actual {'Caddy/API' if caddy else 'API router (deny-pg)'}: {total} response checks")
    return total

@contextlib.contextmanager
def local_server(root, env, *, expected_failure=None, fixed_port=None, catalog_fixture=False):
    # Avoid any inherited real service configuration.
    if fixed_port is None:
        with socket.socket() as s:
            s.bind(("127.0.0.1",0));port=s.getsockname()[1]
    else:port=fixed_port
    base={"PATH":os.environ["PATH"],"NODE_ENV":"production","AUTO_MIGRATE":"false",
          "JWT_SECRET":"synthetic-only-not-a-real-key-"+"x"*32,"PORT":str(port),
          "DATABASE_URL":"postgresql://fixture:fixture@127.0.0.1:1/fixture",
          "ICECAST_INTERNAL_URL":"http://127.0.0.1:1",
          "MEDIA_DIR":str(root/"local-media"),"TTS_OUTPUT_DIR":str(root/"local-tts")}
    with tempfile.TemporaryFile() as log:
        p=subprocess.Popen(["node","--experimental-loader",str(pathlib.Path(__file__).resolve().parent/"router-fixtures"/("catalog-pg-loader.mjs" if catalog_fixture else "deny-pg-loader.mjs")),
                            str(root/"apps/api/src/server.js")],cwd=root,env={**base,**env},stdout=log,stderr=log)
        try:
            if expected_failure:
                assert_eq(p.wait(timeout=10),1,"bad configuration refused")
                log.seek(0);assert ("Startup failed: Error: "+expected_failure).encode() in log.read();yield None
            else:
                ready(port); yield port
        except Exception:
            log.seek(0); print(log.read().decode(errors="replace"));raise
        finally:
            if p.poll() is None:
                p.terminate()
                try:p.wait(timeout=8)
                except subprocess.TimeoutExpired:p.kill();p.wait()
            log.seek(0); assert b"UNEXPECTED fixture database" not in log.read()

def create_archive(web, archive):
    archive.mkdir(); assets={}
    for f in FILES:
        b=(web/f).read_bytes()
        p=archive/f;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(b);assets[f]=H(b)
    raw=json.dumps({"schema":1,"assets":assets},separators=(",",":")).encode()
    (archive/"legacy.json").write_bytes(raw);return H(raw)

def settings(active,others,archive,pin,aliases=False,active_revision=None):
    env={"WAYLINE_SHELL_GRAPH_DIR":str(active),"WAYLINE_SHELL_RETAINED_DIRS":json.dumps([str(p) for p in others]),
            "WAYLINE_SHELL_LEGACY_DIR":str(archive),"WAYLINE_SHELL_LEGACY_SHA256":pin,
            "WAYLINE_SHELL_ALIASES":"true" if aliases else "false"}
    if aliases:env["WAYLINE_SHELL_ALIAS_REVISION"]=active_revision or graph(active)["revision"]
    return env

def local(root, packages, archive, pin):
    total=0
    for mode,active in (("default",packages[0]),("staged",packages[0]),("staged",packages[1]),
                        ("active",packages[-1]),("active",packages[0])):
        env={} if mode=="default" else settings(active,[p for p in packages if p!=active],archive,pin,mode=="active")
        with local_server(root,env) as port:total+=run_suite(port,mode,active,packages,archive,root/"apps/web")
    for env,reason in (({"WAYLINE_SHELL_ALIASES":"true"},"Shell graph options require an active package"),
                (settings(packages[0],packages[1:],archive,"0"*64),"Legacy archive manifest mismatch"),
                (settings(packages[0],[packages[0]],archive,pin),"Active shell directory repeated"),
                ({"WAYLINE_SHELL_ALIASES":"yes"},"Invalid shell aliases flag"),
                ({**settings(packages[0],packages[1:],archive,pin),"WAYLINE_SHELL_ALIASES":"true"},"Alias activation requires exact release pin"),
                ({**settings(packages[0],packages[1:],archive,pin,True),"WAYLINE_SHELL_ALIAS_REVISION":graph(packages[1])["revision"]},"Alias activation release pin mismatch"),
                ({**settings(packages[0],packages[1:],archive,pin),"WAYLINE_SHELL_ALIAS_REVISION":graph(packages[0])["revision"]},"Alias release pin is only valid during activation")):
        with local_server(root,env,expected_failure=reason): pass
        print("PASS invalid startup refused before HTTP")
    print(f"TOTAL {total} actual HTTP response checks; 7 invalid startup checks")


def fleet_preflight(ports, expected_active, packages, archive, *, aliases):
    """Disposable multi-process witness, not an assertion about a real load balancer."""
    g=graph(expected_active);checks=0
    for port in ports:
        # Each replica must possess every qualified retained generation first.
        for package in packages:
            for url,digest in graph(package)["assets"].items():
                body=(package/url.lstrip("/")).read_bytes()
                assert_eq(H(body),digest,"fleet package pin "+url)
                check_response(port,url,body,"public,max-age=31536000,immutable",MIME[pathlib.Path(url).suffix]);checks+=1
    # Every legacy unqualified dependency must match the independently pinned
    # archive bytes, even after alias activation. A self-consistent but
    # different archive on one replica is an unsafe fleet mismatch.
    for port in ports:
        for relative in FILES[2:]:
            code,heads,body=issue(port,"/"+relative)
            assert_eq(code,200,"fleet legacy dependency status "+relative)
            assert_eq(H(body),H((archive/relative).read_bytes()),"fleet legacy dependency mismatch "+relative)
            assert_eq(heads.get("cache-control"),"no-cache","fleet legacy dependency cache")
            checks+=1
    # A byte-identical asset fleet is necessary, but is not sufficient for a
    # coordinated rollout: separately check worker and each unqualified alias.
    for port in ports:
        code,heads,worker=issue(port,"/sw.js")
        assert_eq(code,200,"fleet root worker status")
        assert_eq(H(worker),H((expected_active/"sw.js").read_bytes()),"fleet root worker mismatch")
        assert_eq(heads.get("cache-control"),"no-cache","fleet root worker cache")
        checks+=1
        for path,logical in ALIASES.items():
            expected=(expected_active/g["aliases"][path].lstrip("/")).read_bytes() if aliases else (archive/logical).read_bytes()
            code,heads,body=issue(port,path)
            assert_eq(code,200,"fleet alias status")
            assert_eq(H(body),H(expected),"fleet root alias mismatch "+path)
            assert_eq(heads.get("cache-control"),"no-cache","fleet alias cache")
            checks+=1
    return checks

def fleet_local(root,packages,archive,pin):
    a,b=packages[-2:]
    def env(active,alias=False):
        return settings(active,[p for p in packages if p!=active],archive,pin,alias)
    def expect_mismatch(ports,alias,reason):
        try:fleet_preflight(ports,b,packages,archive,aliases=alias)
        except AssertionError as error:
            if not str(error).startswith(reason):raise
            print("PASS fleet preflight refused "+reason)
        else:raise AssertionError("Fleet preflight accepted unsafe mixed phase")
    with tempfile.TemporaryDirectory(prefix="wayline-fleet-wrong-archive-") as temporary:
        different=pathlib.Path(temporary)/"legacy"
        shutil.copytree(archive,different)
        path=different/"css/style.css";path.write_bytes(path.read_bytes()+b"\n/* synthetic different legacy archive */\n")
        manifest=json.loads((different/"legacy.json").read_text());manifest["assets"]["css/style.css"]=H(path.read_bytes())
        raw=json.dumps(manifest,separators=(",",":")).encode();(different/"legacy.json").write_bytes(raw)
        wrong_env=settings(b,[p for p in packages if p!=b],different,H(raw))
        with local_server(root,env(b)) as first,local_server(root,wrong_env) as second:
            expect_mismatch([first,second],False,"fleet legacy dependency mismatch css/style.css")
    with local_server(root,env(a)) as port_a,local_server(root,env(b)) as port_b:
        expect_mismatch([port_a,port_b],False,"fleet root worker mismatch")
    with local_server(root,env(b)) as staged,local_server(root,env(b,True)) as activated:
        expect_mismatch([staged,activated],True,"fleet root alias mismatch")
    with local_server(root,env(b)) as first,local_server(root,env(b)) as second:
        total=fleet_preflight([first,second],b,packages,archive,aliases=False)
        print("PASS matched staged fleet, "+str(total)+" exact response checks")
    with local_server(root,env(b,True)) as first,local_server(root,env(b,True)) as second:
        total=fleet_preflight([first,second],b,packages,archive,aliases=True)
        print("PASS matched activated fleet, "+str(total)+" exact response checks")

def docker_command(*args, capture=True, check=True):
    return subprocess.run(["docker",*map(str,args)],check=check,text=True,
                          stdout=subprocess.PIPE if capture else None,
                          stderr=subprocess.STDOUT if capture else None)

@contextlib.contextmanager
def docker_router(root, image, caddy_image, network, prefix, packages, archive, env, *, expected_failure=None):
    api=prefix+"-api"; proxy=prefix+"-caddy"; names=[]
    mounts=[]
    for i,p in enumerate(packages):
        mounts.extend(["--mount",f"type=bind,src={p},dst=/fixture/graph-{i},readonly"])
    mounts.extend(["--mount",f"type=bind,src={archive},dst=/fixture/legacy,readonly"])
    base={"NODE_ENV":"production","AUTO_MIGRATE":"false",
          "JWT_SECRET":"synthetic-only-not-a-real-key-"+"x"*32,"PORT":"8080",
          "DATABASE_URL":"postgresql://fixture:fixture@127.0.0.1:1/fixture",
          "ICECAST_INTERNAL_URL":"http://127.0.0.1:1","MEDIA_DIR":"/var/wayline-media",
          "TTS_OUTPUT_DIR":"/var/wayline-tts"}
    opts=[v for k,val in {**base,**env}.items() for v in ("--env",f"{k}={val}")]
    try:
        # Never use a production compose stack, volume, secret or real service.
        docker_command("run","-d","--name",api,"--network",network,"--network-alias","api",
                       "--read-only","--cap-drop","ALL","--security-opt","no-new-privileges",
                       *mounts,*opts,image)
        names.append(api)
        if expected_failure:
            until=time.monotonic()+20
            while time.monotonic()<until:
                state=json.loads(docker_command("inspect","--format","{{json .State}}",api).stdout)
                if not state["Running"]:break
                time.sleep(.2)
            assert_eq(state["Running"],False,"invalid Docker startup not listening")
            assert_eq(state["ExitCode"],1,"invalid Docker startup exit")
            assert "Startup failed: Error: "+expected_failure in docker_command("logs",api).stdout
            yield None
        else:
            # Exact Caddyfile; no host port, no external network.
            docker_command("run","-d","--name",proxy,"--network",network,
                           "--env","PUBLIC_DOMAIN=http://localhost",
                           "--mount",f"type=bind,src={root/'Caddyfile'},dst=/etc/caddy/Caddyfile,readonly",
                           caddy_image)
            names.append(proxy)
            for name in (api,proxy):
                info=json.loads(docker_command("inspect","--format","{{json .HostConfig.PortBindings}}",name).stdout)
                assert not info,"Fixture must not publish any host ports"
            endpoint=DockerEndpoint(api,proxy);ready(endpoint,30)
            yield endpoint
    except Exception:
        for name in names:
            print(docker_command("logs",name,check=False).stdout[-4000:])
        raise
    finally:
        for name in (proxy,api):docker_command("rm","-f","-v",name,check=False)

def native(root, packages, archive, pin):
    prefix="wayline-shell-fixture-"+uuid.uuid4().hex[:12]
    image=prefix+":test";network=prefix
    # A minimal isolated build context contains exact production Dockerfile,
    # application source, package manifest and graph builder. No fixture data
    # or prior artifacts enter the image or any remote registry.
    try:
        with tempfile.TemporaryDirectory(prefix="wayline-shell-build-") as tmp:
            ctx=pathlib.Path(tmp)
            for f in ("Dockerfile","package.json","package-lock.json",".dockerignore"):
                if (root/f).exists():shutil.copy2(root/f,ctx/f)
            for d in ("apps","scripts"):shutil.copytree(root/d,ctx/d)
            docker_command("build","--tag",image,str(ctx),capture=False)
        docker_command("pull","caddy:2-alpine",capture=False)
        caddy_image=docker_command("image","inspect","--format","{{.Id}}","caddy:2-alpine").stdout.strip()
        print("Caddy exact local image:",caddy_image, "repo digests:",
              docker_command("image","inspect","--format","{{json .RepoDigests}}",caddy_image).stdout.strip())
        print("API exact locally built image:",docker_command("image","inspect","--format","{{.Id}}",image).stdout.strip())
        docker_command("network","create","--internal",network)
        assert json.loads(docker_command("network","inspect","--format","{{json .Internal}}",network).stdout) is True
        total=0
        # Directly exercise the baked-in /app-shell-graph in one stage.
        container_paths=[pathlib.Path(f"/fixture/graph-{i}") for i in range(len(packages))]
        legacy=pathlib.Path("/fixture/legacy")
        for mode,i in (("default",0),("staged",0),("staged",1),("active",len(packages)-1),("active",0)):
            active=pathlib.Path("/app-shell-graph") if i==len(packages)-1 else container_paths[i]
            env={} if mode=="default" else settings(active,[p for j,p in enumerate(container_paths) if j!=i],legacy,pin,mode=="active",active_revision=graph(packages[i])["revision"])
            with docker_router(root,image,caddy_image,network,prefix,packages,archive,env) as port:
                total+=run_suite(port,mode,packages[i],packages,archive,root/"apps/web",caddy=True)
        for env,reason in (({"WAYLINE_SHELL_ALIASES":"true"},"Shell graph options require an active package"),
                    (settings(container_paths[0],container_paths[1:],legacy,"0"*64),"Legacy archive manifest mismatch"),
                    (settings(container_paths[0],[container_paths[0]],legacy,pin),"Active shell directory repeated"),
                    ({"WAYLINE_SHELL_ALIASES":"yes"},"Invalid shell aliases flag"),
                    ({**settings(container_paths[0],container_paths[1:],legacy,pin),"WAYLINE_SHELL_ALIASES":"true"},"Alias activation requires exact release pin"),
                    ({**settings(container_paths[0],container_paths[1:],legacy,pin,True,active_revision=graph(packages[0])["revision"]),"WAYLINE_SHELL_ALIAS_REVISION":graph(packages[1])["revision"]},"Alias activation release pin mismatch"),
                    ({**settings(container_paths[0],container_paths[1:],legacy,pin),"WAYLINE_SHELL_ALIAS_REVISION":graph(packages[0])["revision"]},"Alias release pin is only valid during activation")):
            with docker_router(root,image,caddy_image,network,prefix,packages,archive,env,expected_failure=reason):pass
            print("PASS invalid Docker startup refused")
        print(f"TOTAL {total} native Docker/Caddy response checks; 7 invalid startup checks")
    finally:
        docker_command("network","rm",network,check=False)
        docker_command("image","rm",image,check=False)

def main():
    p=argparse.ArgumentParser();p.add_argument("--root",type=pathlib.Path,required=True)
    p.add_argument("--packages",type=pathlib.Path,nargs="+",required=True);p.add_argument("--archive-web",type=pathlib.Path,required=True);p.add_argument("--docker",action="store_true");p.add_argument("--fleet",action="store_true")
    args=p.parse_args();root=args.root.resolve();packages=[p.resolve() for p in args.packages]
    assert 3<=len(packages)<=4 and len({graph(p)["revision"] for p in packages})==len(packages)
    with tempfile.TemporaryDirectory(prefix="wayline-router-") as tmp:
        archive_web=args.archive_web.resolve()
        archive=pathlib.Path(tmp)/"legacy";pin=create_archive(archive_web,archive)
        # Require a genuine old/new mismatch to exercise routing precedence;
        # identical archive and image assets could make substitution invisible.
        changed=[f for f in FILES if (archive/f).read_bytes()!=(root/"apps/web"/f).read_bytes()]
        assert "index.html" in changed and "js/player.js" in changed and "js/dashboard.js" in changed,changed
        assert (archive/"js/config.js").read_bytes()==(root/"apps/web/js/config.js").read_bytes()
        print("Distinct archive/image files:",", ".join(changed))
        if args.fleet:
            assert not args.docker,"Fleet fixture is loopback API only"
            fleet_local(root,packages,archive,pin)
        else:(native if args.docker else local)(root,packages,archive,pin)

if __name__=="__main__":main()
