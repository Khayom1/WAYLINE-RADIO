"""Actual API, synthetic catalog SQL fixture only; no database or media."""
import argparse, json, pathlib, runpy, tempfile
m=runpy.run_path(str(pathlib.Path(__file__).with_name("static-shell-router.py")))
graph,local_server,settings,create_archive,issue,check_response,check_denial,H,MIME,assert_eq=[m[n] for n in ("graph","local_server","settings","create_archive","issue","check_response","check_denial","H","MIME","assert_eq")]
HEADER="x-wayline-station-link-entry"
CATALOG="/api/v1/public/stations"

def catalog(port,entry,status=200):
    code,heads,body=issue(port,CATALOG)
    assert_eq(code,status,"actual public catalog status")
    assert_eq(heads.get("cache-control"),"no-store","actual catalog private cache policy")
    assert_eq(heads.get(HEADER),entry,"exact station link capability")
    assert "location" not in heads
    if status==200:
        rows=json.loads(body)["stations"]
        assert_eq(len(rows),1,"synthetic catalog length")
        assert_eq((rows[0]["company_slug"],rows[0]["slug"]),("road","alpha"),"ordinary public identity")
    return heads

def fleet_link_preflight(ports,package):
    expected=graph(package)["aliases"]["/"]
    # Verify qualified assets on every direct replica before checking its
    # catalog advertisement. This is necessary but not real LB/deploy proof.
    for port in ports:
        for url,digest in graph(package)["assets"].items():
            body=(package/url.lstrip("/")).read_bytes()
            assert_eq(H(body),digest,"independent graph pin")
            check_response(port,url,body,"public,max-age=31536000,immutable",MIME[pathlib.Path(url).suffix])
    for port in ports:catalog(port,expected)

def run(root,active,old,archive,pin):
    expected=graph(active)["aliases"]["/"]
    active_env=settings(active,[old],archive,pin,True)
    staged=settings(active,[old],archive,pin)
    old_env=settings(old,[active],archive,pin,True)
    enabled={**active_env,"WAYLINE_STATION_LINK_REVISION":graph(active)["revision"]}
    # No configured capability for disabled, staged, activated by default, or rollback.
    for label,env in (("disabled",{}),("staged",staged),("active-without-opt-in",active_env),("rollback",old_env)):
        with local_server(root,env,catalog_fixture=True) as port:
            catalog(port,None)
            print("PASS missing capability: "+label)
    with local_server(root,enabled,catalog_fixture=True) as first,local_server(root,enabled,catalog_fixture=True) as second:
        fleet_link_preflight((first,second),active)
        for port in (first,second):
            assert_eq(issue(port,"/")[1].get(HEADER),None,"root does not leak capability")
            assert_eq(issue(port,expected)[1].get(HEADER),None,"static target does not leak capability")
            check_denial(port,"/_wayline-shell/"+"0"*64+"/index.html",404)
        print("PASS two actual opted-in routers: 20 exact qualified asset responses and catalog header isolation")
    with local_server(root,enabled,catalog_fixture=True) as first,local_server(root,active_env,catalog_fixture=True) as second:
        try:fleet_link_preflight((first,second),active)
        except AssertionError as error:
            assert str(error).startswith("exact station link capability"),str(error)
            print("PASS mixed capability fleet rejected after all 20 qualified assets")
        else:raise AssertionError("Mixed capability fleet accepted")
    with local_server(root,enabled,catalog_fixture=True) as first,local_server(root,{},catalog_fixture=True) as second:
        try:fleet_link_preflight((first,second),active)
        except AssertionError as error:
            assert str(error).startswith(expected+" status"),str(error)
            print("PASS older no-graph replica rejected on exact qualified target")
        else:raise AssertionError("Older no-graph replica accepted")
    # During rollback, retention still resolves copied old paths to the original package.
    with local_server(root,old_env,catalog_fixture=True) as port:
        catalog(port,None)
        body=(active/expected.lstrip("/")).read_bytes()
        check_response(port,expected,body,"public,max-age=31536000,immutable","text/html")
    with local_server(root,settings(old,[],archive,pin,True),catalog_fixture=True) as port:
        catalog(port,None);check_denial(port,expected,404)
        print("PASS retained link exact, retired link 404; no legacy route fallback")
    with local_server(root,{**enabled,"WAYLINE_SYNTHETIC_CATALOG_FAIL":"true"},catalog_fixture=True) as port:
        catalog(port,None,500)
        print("PASS catalog failure sends no capability")
    rejected=[
        ({"WAYLINE_STATION_LINK_REVISION":graph(active)["revision"]},"Shell graph options require an active package"),
        ({**staged,"WAYLINE_STATION_LINK_REVISION":graph(active)["revision"]},"Station link activation requires exact active release and legacy archive pins"),
        ({**active_env,"WAYLINE_STATION_LINK_REVISION":graph(old)["revision"]},"Station link release pin mismatch"),
        ({**active_env,"WAYLINE_STATION_LINK_REVISION":"true"},"Station link activation requires exact active release and legacy archive pins"),
        ({**old_env,"WAYLINE_STATION_LINK_REVISION":graph(old)["revision"]},"Station link listener compatibility mismatch"),
    ]
    for env,reason in rejected:
        with local_server(root,env,expected_failure=reason,catalog_fixture=True):pass
        print("PASS startup refused: "+reason)

if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--root",type=pathlib.Path,required=True);p.add_argument("--active",type=pathlib.Path,required=True);p.add_argument("--old",type=pathlib.Path,required=True);p.add_argument("--archive-web",type=pathlib.Path,required=True)
    a=p.parse_args()
    with tempfile.TemporaryDirectory(prefix="wayline-qualified-http-") as temporary:
        archive=pathlib.Path(temporary)/"legacy";pin=create_archive(a.archive_web.resolve(),archive)
        run(a.root.resolve(),a.active.resolve(),a.old.resolve(),archive,pin)
