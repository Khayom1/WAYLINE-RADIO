import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,mkdirSync,copyFileSync,rmSync,existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('..',import.meta.url));
const helper=path.join(root,'scripts/ci-compose.sh');
const smoke=readFileSync(path.join(root,'scripts/ci-smoke.sh'),'utf8');
const overlay=readFileSync(path.join(root,'docker-compose.ci.yml'),'utf8');

function checkBinding(binding,project='wayline-ci-abcdefgh'){
  const script='set -eu; source "$1"; CI_PROJECT="$2"; CI_ENV="/fixture dir/fixture.env"; CI_REPO_ROOT="/fixture repo"; docker(){ printf "%s\\n" "$@" >&2; printf "%s\\n" "$FIXTURE_BINDING"; }; ci_api_base_url';
  return spawnSync('bash',['-c',script,'ci-check',helper,project],{encoding:'utf8',env:{...process.env,FIXTURE_BINDING:binding}});
}

test('CI port discovery accepts only a single actual loopback mapping and scopes Compose',()=>{
  const r=checkBinding('127.0.0.1:32768');
  assert.equal(r.status,0,r.stderr);
  assert.equal(r.stdout.trim(),'http://127.0.0.1:32768');
  assert.deepEqual(r.stderr.trim().split('\n'),['compose','--project-name','wayline-ci-abcdefgh',
    '--env-file','/fixture dir/fixture.env','-f','/fixture repo/docker-compose.yml',
    '-f','/fixture repo/docker-compose.ci.yml','port','--protocol','tcp','api','8080']);
  for(const bad of ['0.0.0.0:443','::1:32768','127.0.0.1:0','127.0.0.1:65536',
    '127.0.0.1:8080\n127.0.0.1:8081','127.0.0.1:1/path','localhost:8080','']){
    const r=checkBinding(bad); assert.notEqual(r.status,0,bad); assert.equal(r.stdout,'');
  }
  assert.notEqual(checkBinding('127.0.0.1:12345','wayline-radio').status,0);
});

test('CI overlay replaces fixed API bind and removes Caddy host ports, without removing services',()=>{
  assert.match(overlay,/api:\s*\n\s*ports: !override\s*\n\s*- target: 8080\s*\n\s*host_ip: 127\.0\.0\.1/);
  assert.match(overlay,/caddy:\s*\n\s*ports: !reset \[\]/);
  assert.doesNotMatch(overlay,/published:|profiles:|command:|image:/);
  assert.match(smoke,/ci_compose config --quiet\s*\nci_validate_port_config\s*\nci_compose up --build -d\s*\nAPI_BASE="\$\(ci_api_base_url\)"/);
  assert.doesNotMatch(smoke,/http:\/\/127\.0\.0\.1:8080|'\$\{API_BASE\}/);
  assert.doesNotMatch(smoke,/cat > \.env\b|docker compose (?:down|up|exec)/);
});

test('startup failure uses allocated port, fixture-only project and environment; leaves existing .env intact',t=>{
  const dir=mkdtempSync(path.join(tmpdir(),'wayline-smoke-test-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const bin=path.join(dir,'bin'),temp=path.join(dir,'temporary');
  mkdirSync(bin);mkdirSync(temp);mkdirSync(path.join(dir,'scripts'));
  for(const file of ['docker-compose.yml','docker-compose.ci.yml','scripts/ci-smoke.sh','scripts/ci-compose.sh']){
    copyFileSync(path.join(root,file),path.join(dir,file));
  }
  writeFileSync(path.join(dir,'.env'),'DO_NOT_CHANGE=fixture\n');
  const log=path.join(dir,'commands.log');
  // Fake all container and HTTP interactions. The invalid health response
  // deliberately stops before any media fixture or further workflow.
  writeFileSync(path.join(bin,'docker'), '#!/usr/bin/env bash\nprintf "docker %s\\n" "$*" >> "$FIXTURE_LOG"\nif [[ "$*" == *" port --protocol tcp api 8080" ]]; then printf "127.0.0.1:38429\\n"; elif [[ "$*" == *" config --format json" ]]; then printf "%s\\n" "$FIXTURE_CONFIG"; fi\n',{mode:0o755});
  writeFileSync(path.join(bin,'curl'),'#!/usr/bin/env bash\nprintf "curl %s\\n" "$*" >> "$FIXTURE_LOG"\nprintf "{}\\n"\n',{mode:0o755});
  const r=spawnSync('bash',['scripts/ci-smoke.sh'],{cwd:dir,encoding:'utf8',timeout:15000,
    env:{...process.env,PATH:bin+':'+process.env.PATH,FIXTURE_LOG:log,RUNNER_TEMP:temp,
      POSTGRES_PASSWORD:'synthetic',JWT_SECRET:'synthetic',ICECAST_SOURCE_PASSWORD:'synthetic',ICECAST_ADMIN_PASSWORD:'synthetic',FIXTURE_CONFIG:JSON.stringify({services:{api:{ports:[{target:8080,host_ip:"127.0.0.1",protocol:"tcp"}]},caddy:{}}})}});
  assert.notEqual(r.status,0,'invalid health must never pass');
  assert.equal(readFileSync(path.join(dir,'.env'),'utf8'),'DO_NOT_CHANGE=fixture\n');
  const commands=readFileSync(log,'utf8').trim().split('\n');
  assert.ok(commands.some(line=>line==='curl -fsS http://127.0.0.1:38429/api/v1/health'));
  const compose=commands.filter(line=>line.startsWith('docker '));
  assert.ok(compose.some(line=>line.endsWith('down -v --remove-orphans')));
  assert.ok(compose.every(line=>/docker compose --project-name wayline-ci-[a-z0-9]{8} --env-file /.test(line)));
  assert.ok(compose.every(line=>line.includes('docker-compose.ci.yml')));
  const projects=new Set(compose.map(line=>line.match(/--project-name (wayline-ci-[a-z0-9]{8})/)[1]));
  assert.equal(projects.size,1);
  const envPath=compose[0].match(/--env-file (.*?\/fixture\.env) -f /)[1];
  assert.equal(existsSync(envPath),false);
  assert.equal(existsSync(path.dirname(envPath)),false);
  assert.doesNotMatch(commands.join('\n'),/docker run|http:\/\/127\.0\.0\.1:8080\/api/);
});


test('merged Compose JSON must actually have one dynamic loopback API port and no Caddy host ports',()=>{
  const script='set -euo pipefail; source "$1"; CI_PROJECT=wayline-ci-abcdefgh; CI_ENV=/tmp/fixture.env; CI_REPO_ROOT=/tmp; docker(){ printf "%s\n" "$FIXTURE_CONFIG"; }; ci_validate_port_config';
  const good={services:{api:{ports:[{target:8080,host_ip:'127.0.0.1',protocol:'tcp'}]},caddy:{}}};
  const outcomes=[
    [good,0],
    [{services:{api:{ports:[{target:8080,host_ip:'127.0.0.1',published:'0'}]},caddy:{ports:[]}}},0],
    [{services:{api:good.services.api,caddy:{ports:[{target:443,published:'443'}]}}},1],
    [{services:{api:{ports:[{target:8080,host_ip:'0.0.0.0'}]},caddy:{}}},1],
    [{services:{api:{ports:[{target:8080,host_ip:'127.0.0.1',published:'8080'}]},caddy:{}}},1],
    [{services:{api:{ports:[{target:8080,host_ip:'127.0.0.1'},{target:80,host_ip:'127.0.0.1'}]},caddy:{}}},1],
    [{services:{api:good.services.api}},1]
  ];
  for(const [config,expected] of outcomes){
    const r=spawnSync('bash',['-c',script,'ci-check',helper],{encoding:'utf8',
      env:{...process.env,FIXTURE_CONFIG:JSON.stringify(config)}});
    assert.equal(r.status,expected,r.stderr);
    assert.doesNotMatch(r.stdout,/services|host_ip/);
  }
});
