"""Verify the actual narrow graph checkout without either dependent draft."""
import argparse, pathlib, runpy, tempfile
here=pathlib.Path(__file__).resolve().parent
router=runpy.run_path(str(here/"static-shell-router.py"))
links=runpy.run_path(str(here/"static-shell-link-router.py"))
graph,settings,create_archive,local_server,run_suite=[router[k] for k in ("graph","settings","create_archive","local_server","run_suite")]
catalog=links["catalog"]

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--root",type=pathlib.Path,required=True)
    p.add_argument("--archive-web",type=pathlib.Path,required=True)
    p.add_argument("--package",type=pathlib.Path,required=True)
    a=p.parse_args();root=a.root.resolve();web=a.archive_web.resolve();package=a.package.resolve()
    revision=graph(package)["revision"]
    # This test is deliberately bound to the existing main listener bytes.
    assert revision=="48cbeeba3e49428f47c3a16a46264383915ba03fc6757aa9251c0918f870aef8"
    with tempfile.TemporaryDirectory(prefix="wayline-standalone-") as tmp:
        archive=pathlib.Path(tmp)/"legacy";pin=create_archive(web,archive)
        total=0
        enabled=settings(package,[],archive,pin,True)
        for mode,env in (("default",{}),("staged",settings(package,[],archive,pin)),("active",enabled)):
            with local_server(root,env,catalog_fixture=True) as port:
                total+=run_suite(port,mode,package,[package],archive,root/"apps/web")
                catalog(port,None)
                print("PASS standalone "+mode+" omits station link capability")
        with local_server(root,{**enabled,"WAYLINE_STATION_LINK_REVISION":revision},
                          expected_failure="Station link listener compatibility mismatch",catalog_fixture=True):pass
        print(f"TOTAL {total} standalone HTTP response checks, three capability omissions and one incompatible opt-in refusal")
if __name__=="__main__":
    main()
