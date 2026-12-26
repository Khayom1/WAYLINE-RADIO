import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, cp, rm, readFile, writeFile, appendFile, mkdir, symlink, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { createServer } from 'node:http';
import { writeGraph, sha256 } from '../scripts/build-shell-graph.mjs';
import { loadStaticShellGraph, retainedShellDirectories } from '../apps/api/src/static-shell-graph.js';
const source=resolve('apps/web');
const files=['index.html','admin.html','css/style.css','css/admin.css','js/player.js','js/announcement-playout.js','js/dashboard.js','js/config.js','manifest.webmanifest','assets/favicon.svg'];
async function archive(dir,mutate=''){
 await mkdir(dir);
 const assets={};
 for(const p of files){
  const b=await readFile(resolve(source,p)),body=p==='index.html'?Buffer.concat([b,Buffer.from(mutate)]):b;
  await mkdir(dirname(resolve(dir,p)),{recursive:true});
  await writeFile(resolve(dir,p),body,{flag:'wx'});assets[p]=sha256(body);
 }
 const raw=Buffer.from(JSON.stringify({schema:1,assets}));await writeFile(resolve(dir,'legacy.json'),raw,{flag:'wx'});
 return sha256(raw);
}
async function setup(t){
 const dir=await mkdtemp(resolve(tmpdir(),'wayline-retained-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const copy=resolve(dir,'source');await cp(source,copy,{recursive:true});
 const a=resolve(dir,'a'),b=resolve(dir,'b'),c=resolve(dir,'c'),legacy=resolve(dir,'legacy');
 const ma=await writeGraph(copy,a);
 await appendFile(resolve(copy,'js/announcement-playout.js'),'\n// synthetic B\n');
 const mb=await writeGraph(copy,b);
 await appendFile(resolve(copy,'js/announcement-playout.js'),'\n// synthetic C\n');
 const mc=await writeGraph(copy,c);
 const pin=await archive(legacy,'\n<!-- exact synthetic legacy -->\n');
 return {dir,copy,a,b,c,ma,mb,mc,legacy,pin};
}
async function serverFor(t,g){
 const server=createServer((req,res)=>{if(!g.respond(req,res,new URL(req.url,'http://localhost').pathname)){res.writeHead(418);res.end();}});
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 return 'http://127.0.0.1:'+server.address().port;
}
async function checkAsset(origin,path,digest){
 const r=await fetch(origin+path);assert.equal(r.status,200,path);
 assert.equal(sha256(Buffer.from(await r.arrayBuffer())),digest,path);
 assert.equal(r.headers.get('cache-control'),'public,max-age=31536000,immutable');
}
test('three generations survive all cross-replica fetches and rollback with exact previous bytes',async t=>{
 const {a,b,c,ma,mb,mc,legacy,pin}=await setup(t);
 const options={legacyDirectory:legacy,legacyManifestSha256:pin,legacyCompatibilityWebRoot:source};
 // One replica has B active, another C, and a rollback replica uses A.
 // All three must serve every immutable qualified path during transition.
 const ga=await loadStaticShellGraph(a,{...options,retainedDirectories:[b,c]});
 const gb=await loadStaticShellGraph(b,{...options,retainedDirectories:[a,c]});
 const gc=await loadStaticShellGraph(c,{...options,retainedDirectories:[a,b]});
 assert.deepEqual(gc.retainedRevisions,[ma.revision,mb.revision]);
 const origins=await Promise.all([ga,gb,gc].map(g=>serverFor(t,g)));
 for(let i=0;i<origins.length;i++){
  const origin=origins[i];
  for(const m of [ma,mb,mc])for(const [path,digest] of Object.entries(m.assets))await checkAsset(origin,path,digest);
  const sw=await fetch(origin+'/sw.js');
  assert.equal(sha256(Buffer.from(await sw.arrayBuffer())),sha256(await readFile(resolve([a,b,c][i],'sw.js'))));
  assert.equal(sw.headers.get('cache-control'),'no-cache');
  const old=await fetch(origin+'/');assert.equal(old.headers.get('cache-control'),'no-cache');
  assert.equal(sha256(Buffer.from(await old.arrayBuffer())),sha256(await readFile(resolve(legacy,'index.html'))));
  for(const path of ['/api/public/stations','/stream/synthetic','/invite','/invite.html','/js/invite.js','/css/invite.css','/legacy.json'])assert.equal((await fetch(origin+path)).status,418,path);
  assert.equal((await fetch(origin+'/_wayline-shell/'+'0'.repeat(64)+'/index.html')).status,404);
 }
});
test('alias activation is independent; legacy dependencies stay byte-exact and no stale package worker is public',async t=>{
 const {a,b,ma,mb,legacy,pin}=await setup(t);
 const g=await loadStaticShellGraph(b,{serveAliases:true,aliasRevision:mb.revision,retainedDirectories:[a],legacyDirectory:legacy,legacyManifestSha256:pin,legacyCompatibilityWebRoot:source});
 const origin=await serverFor(t,g);
 for(const [path,target] of Object.entries(mb.aliases)){
  const r=await fetch(origin+path);assert.equal(r.headers.get('cache-control'),'no-cache');
  assert.equal(sha256(Buffer.from(await r.arrayBuffer())),mb.assets[target]);
 }
 for(const p of files.filter(p=>!p.endsWith('.html'))){
  const r=await fetch(origin+'/'+p);assert.equal(r.headers.get('cache-control'),'no-cache');
  assert.equal(sha256(Buffer.from(await r.arrayBuffer())),sha256(await readFile(resolve(legacy,p))));
 }
 const head=await fetch(origin+'/js/player.js',{method:'HEAD'});assert.equal(head.status,200);assert.equal(await head.text(),'');
 assert.equal((await fetch(origin+'/js/player.js',{method:'POST'})).status,405);
 assert.equal((await fetch(origin+'/_wayline-shell/'+ma.revision+'/sw.js')).status,404);
});
test('missing, corrupt, repeated or invalid retained graphs fail the entire startup',async t=>{
 const {a,b,mb,dir}=await setup(t);
 await assert.rejects(loadStaticShellGraph(a,{retainedDirectories:[resolve(dir,'missing')]}),{code:'ENOENT'});
 await assert.rejects(loadStaticShellGraph(a,{retainedDirectories:[a]}),/Active shell directory repeated/);
 const clone=resolve(dir,'clone');await cp(b,clone,{recursive:true});
 await assert.rejects(loadStaticShellGraph(a,{retainedDirectories:[b,clone]}),/Duplicate shell revision/);
 const asset=resolve(b,mb.aliases['/'].slice(1));await appendFile(asset,' ');
 await assert.rejects(loadStaticShellGraph(a,{retainedDirectories:[b]}),/Invalid shell bytes/);
 for(const dirs of ['null','{}','"x"','[1]','["relative"]',JSON.stringify([a,a]),JSON.stringify([a,b,clone,dir])])assert.throws(()=>retainedShellDirectories(dirs));
 assert.deepEqual(retainedShellDirectories(JSON.stringify([a,b])),[a,b]);
});
test('legacy archive has independent manifest and byte pins, exact allowlist, no symlink leaf or oversized read',async t=>{
 const {a,legacy,pin}=await setup(t),o={legacyDirectory:legacy,legacyManifestSha256:pin,legacyCompatibilityWebRoot:source};
 await assert.rejects(loadStaticShellGraph(a,{legacyDirectory:legacy}),/requires directory and pin/);
 await assert.rejects(loadStaticShellGraph(a,{...o,legacyManifestSha256:'0'.repeat(64)}),/manifest mismatch/);
 const path=resolve(legacy,'index.html'),original=await readFile(path);
 await appendFile(path,' ');await assert.rejects(loadStaticShellGraph(a,o),/byte mismatch/);
 await writeFile(path,Buffer.alloc(2*1024*1024+1));await assert.rejects(loadStaticShellGraph(a,o),/oversized/);
 await unlink(path);await symlink(resolve(source,'index.html'),path);await assert.rejects(loadStaticShellGraph(a,o),{code:'ELOOP'});
 await unlink(path);await writeFile(path,original);
 const mpath=resolve(legacy,'legacy.json'),m=JSON.parse(await readFile(mpath,'utf8'));
 m.assets['invite.html']='0'.repeat(64);const raw=Buffer.from(JSON.stringify(m));await writeFile(mpath,raw);
 await assert.rejects(loadStaticShellGraph(a,{...o,legacyManifestSha256:sha256(raw)}),/Invalid legacy archive/);
});
test('retained bytes are a startup snapshot; later disk replacement cannot change a served URL',async t=>{
 const {a,b,mb}=await setup(t),g=await loadStaticShellGraph(a,{retainedDirectories:[b]});
 const p=mb.aliases['/'];await appendFile(resolve(b,p.slice(1)),' tamper after startup');
 const origin=await serverFor(t,g);await checkAsset(origin,p,mb.assets[p]);
});
test('a self-consistently rehashed altered graph cannot reuse an existing immutable revision',async t=>{
 const {a,ma}=await setup(t);
 const p=ma.aliases['/'],file=resolve(a,p.slice(1)),manifestPath=resolve(a,'graph.json');
 const original=JSON.parse(await readFile(manifestPath,'utf8')),before=JSON.stringify(original.graph);
 await appendFile(file,'\n<!-- altered but rehashed -->\n');
 original.graph.assets[p]=sha256(await readFile(file));
 const {revision,assets,aliases}=original.graph;
 original.graph.descriptor=sha256(JSON.stringify({revision,assets,aliases}));
 const workerPath=resolve(a,'sw.js'),worker=(await readFile(workerPath,'utf8')).replace(before,JSON.stringify(original.graph));
 original.workerSha256=sha256(worker);
 await writeFile(workerPath,worker);await writeFile(manifestPath,JSON.stringify(original));
 await assert.rejects(loadStaticShellGraph(a),/Shell revision identity mismatch/);
});
test('aggregate retained asset budget fails closed even when each individual file is valid',async t=>{
 const dir=await mkdtemp(resolve(tmpdir(),'wayline-retention-budget-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const copy=resolve(dir,'source');await cp(source,copy,{recursive:true});
 const pad='\n/*'+('x'.repeat(1500000))+'*/\n';
 for(const file of ['css/style.css','css/admin.css','js/player.js','js/announcement-playout.js','js/dashboard.js','js/config.js'])await appendFile(resolve(copy,file),pad);
 // The composed R1 entry carries source SRI. Synthetic padding changes
 // player bytes; prove stale integrity refusal before pinning the fixture.
 const entry=resolve(copy,'index.html'),html=await readFile(entry,'utf8');
 const pin=/src="js\/player\.js" integrity="sha256-([A-Za-z0-9+/=]+)"/;
 if(pin.test(html)){
  await assert.rejects(writeGraph(copy,resolve(dir,'stale-pin')),/Stale source integrity js\/player\.js/);
  const digest=Buffer.from(sha256(await readFile(resolve(copy,'js/player.js'))),'hex').toString('base64');
  await writeFile(entry,html.replace(pin,'src="js/player.js" integrity="sha256-'+digest+'"'));
 }
 const dirs=[];
 for(let i=0;i<4;i++){const d=resolve(dir,'release-'+i);await appendFile(resolve(copy,'js/config.js'),'\n// revision '+i+'\n');await writeGraph(copy,d);dirs.push(d);}
 await assert.rejects(loadStaticShellGraph(dirs[0],{retainedDirectories:dirs.slice(1)}),/exceeds byte budget/);
});

test('legacy config must match current invitation entry even when archive pins are internally valid',async t=>{
 const {a,legacy,pin}=await setup(t);
 await assert.rejects(loadStaticShellGraph(a,{legacyDirectory:legacy,legacyManifestSha256:pin}),/Legacy config incompatible/);
 const file=resolve(legacy,'js/config.js');await appendFile(file,'\n// synthetic incompatible config\n');
 const manifestPath=resolve(legacy,'legacy.json'),manifest=JSON.parse(await readFile(manifestPath,'utf8'));
 manifest.assets['js/config.js']=sha256(await readFile(file));
 const raw=Buffer.from(JSON.stringify(manifest));await writeFile(manifestPath,raw);
 await assert.rejects(loadStaticShellGraph(a,{legacyDirectory:legacy,legacyManifestSha256:sha256(raw),legacyCompatibilityWebRoot:source}),/Legacy config incompatible/);
});
test('a revision cannot be reused with unresolved placeholders or reordered descriptor fields',async t=>{
 const {a,ma}=await setup(t),p=ma.aliases['/'],assetPath=resolve(a,p.slice(1)),manifestPath=resolve(a,'graph.json'),workerPath=resolve(a,'sw.js');
 const base=JSON.parse(await readFile(manifestPath,'utf8')),workerOrig=await readFile(workerPath,'utf8'),assetOrig=await readFile(assetPath,'utf8');
 async function rehash(graph){
  const {revision,assets,aliases}=graph;graph.descriptor=sha256(JSON.stringify({revision,assets,aliases}));
  const worker=workerOrig.replace(JSON.stringify(base.graph),JSON.stringify(graph));
  await writeFile(workerPath,worker);await writeFile(manifestPath,JSON.stringify({graph,workerSha256:sha256(worker)}));
 }
 const altered=structuredClone(base.graph);
 const body=assetOrig.replace('/_wayline-shell/'+ma.revision+'/','/_wayline-shell/__REVISION__/');
 assert.notEqual(body,assetOrig);await writeFile(assetPath,body);altered.assets[p]=sha256(body);await rehash(altered);
 await assert.rejects(loadStaticShellGraph(a),/Noncanonical shell asset/);
 await writeFile(assetPath,assetOrig);
 const reordered=structuredClone(base.graph);
 reordered.assets=Object.fromEntries(Object.entries(reordered.assets).reverse());await rehash(reordered);
 await assert.rejects(loadStaticShellGraph(a),/Shell descriptor mismatch/);
});

test('HTML alias switch requires an explicit matching active graph revision',async t=>{
 const {a,b,ma,mb}=await setup(t);
 await assert.rejects(loadStaticShellGraph(a,{serveAliases:true}),/Alias activation requires exact release pin/);
 await assert.rejects(loadStaticShellGraph(b,{serveAliases:true,aliasRevision:ma.revision}),/Alias activation release pin mismatch/);
 await assert.rejects(loadStaticShellGraph(a,{serveAliases:false,aliasRevision:ma.revision}),/Alias release pin is only valid during activation/);
 await assert.rejects(loadStaticShellGraph(a,{serveAliases:"yes"}),/Invalid shell aliases flag/);
 const g=await loadStaticShellGraph(b,{serveAliases:true,aliasRevision:mb.revision});
 const origin=await serverFor(t,g);const response=await fetch(origin+"/");assert.equal(response.status,200);assert.equal(sha256(Buffer.from(await response.arrayBuffer())),mb.assets[mb.aliases["/"]]);
});
