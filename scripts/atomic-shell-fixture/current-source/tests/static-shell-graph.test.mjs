import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, cp, rm, readFile, writeFile, appendFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { createServer } from 'node:http';
import { buildGraph, writeGraph, sha256 } from '../scripts/build-shell-graph.mjs';
import { loadStaticShellGraph } from '../apps/api/src/static-shell-graph.js';
const source=resolve('apps/web');
async function setup(t){
 const dir=await mkdtemp(resolve(tmpdir(),'wayline-shell-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const copy=resolve(dir,'source');await cp(source,copy,{recursive:true});
 return {dir,copy};
}
test('exact main creates deterministic graph, unchanged relative import, SRI and complete offline tuple',async()=>{
 const a=await buildGraph(source),b=await buildGraph(source),p='/_wayline-shell/'+a.manifest.revision+'/';
 assert.deepEqual(a,b);assert.equal(a.output.size,10);assert.equal(Object.keys(a.manifest.aliases).length,5);
 assert.match(a.output.get(p+'index.html').toString(),new RegExp('src="'+p+'js/player.js" integrity="sha256-'));
 assert.match(a.output.get(p+'admin.html').toString(),new RegExp('src="'+p+'js/config.js" integrity="sha256-'));
 assert.match(a.output.get(p+'js/player.js').toString(),/from '\.\/announcement-playout\.js'/);
 assert.equal(JSON.parse(a.output.get(p+'manifest.webmanifest')).icons[0].src,p+'assets/favicon.svg');
 assert.equal(a.output.get(p+'css/style.css').includes(Buffer.from('fonts.googleapis.com')),false);
 assert.equal(a.output.get(p+'js/dashboard.js').includes(Buffer.from("register('sw.js')")),false);
 for(const [url,bytes] of a.output) assert.equal(sha256(bytes),a.manifest.assets[url]);
 assert.ok(a.worker.includes(Buffer.from(JSON.stringify(a.manifest))));
 assert.ok([...a.output.keys()].every(url=>!url.includes('invite')));
});
test('changing only a transitive dependency changes entire graph identity without mixing bytes',async t=>{
 const {copy}=await setup(t);const a=await buildGraph(copy);
 await appendFile(resolve(copy,'js/announcement-playout.js'),'\n// synthetic revision B\n');
 const b=await buildGraph(copy);assert.notEqual(a.manifest.revision,b.manifest.revision);
 assert.equal([...a.output.keys()].some(p=>b.output.has(p)),false);
 assert.notEqual(a.output.get(a.manifest.aliases['/']).toString(),b.output.get(b.manifest.aliases['/']).toString());
});
test('unknown module, font or HTML dependency fails package creation',async t=>{
 const {copy}=await setup(t),p=resolve(copy,'js/player.js'),original=await readFile(p);
 await appendFile(p,"\nimport './unknown.js';");await assert.rejects(buildGraph(copy),/Unknown player module/);
 await writeFile(p,original);
 const css=resolve(copy,'css/admin.css'),old=await readFile(css);await appendFile(css,'\n@import "unknown.css";');
 await assert.rejects(buildGraph(copy),/Unexpected CSS dependency/);await writeFile(css,old);
 await appendFile(resolve(copy,'index.html'),'<script src="/other.js"></script>');await assert.rejects(buildGraph(copy),/Unknown HTML asset/);
});
test('existing output cannot be reassigned and startup refuses altered graph/worker bytes',async t=>{
 const {dir,copy}=await setup(t);const destination=resolve(dir,'release');
 const data=await writeGraph(copy,destination);await assert.rejects(writeGraph(copy,destination),{code:'EEXIST'});
 const path=resolve(destination,data.aliases['/'].slice(1)),b=await readFile(path);
 await appendFile(path,' ');await assert.rejects(loadStaticShellGraph(destination),/Invalid shell bytes/);await writeFile(path,b);
 await appendFile(resolve(destination,'sw.js'),'\n// tamper');await assert.rejects(loadStaticShellGraph(destination),/Worker does not bind/);
});
test('actual HTTP route serves correct immutable graph, aliases, HEAD, method guards; no API/invite interception or cross-version fallback',async t=>{
 const {dir,copy}=await setup(t),out=resolve(dir,'release');
 const data=await writeGraph(copy,out),graph=await loadStaticShellGraph(out,{serveAliases:true,aliasRevision:data.revision});
 const server=createServer((req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname;if(!graph.respond(req,res,pathname)){res.writeHead(418);res.end();}});
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const origin='http://127.0.0.1:'+server.address().port;
 const home=await fetch(origin+'/');assert.equal(home.status,200);assert.equal(home.headers.get('cache-control'),'no-cache');
 const asset=await fetch(origin+data.aliases['/']);assert.equal(asset.status,200);assert.equal(asset.headers.get('cache-control'),'public,max-age=31536000,immutable');
 assert.equal(await home.text(),await asset.text());
 const headers=await fetch(origin+data.aliases['/'],{method:'HEAD'});assert.equal(headers.status,200);assert.equal(await headers.text(),'');assert.equal(headers.headers.get('content-length'),asset.headers.get('content-length'));
 const sw=await fetch(origin+'/sw.js');assert.equal(sw.headers.get('service-worker-allowed'),'/');assert.equal(sw.headers.get('cache-control'),'no-cache');
 const no=(await fetch(origin+data.aliases['/'].replace(data.revision,'0'.repeat(64))));assert.equal(no.status,404);assert.equal(no.headers.get('cache-control'),'no-store');
 assert.equal((await fetch(origin+'/_wayline-shell/'+data.revision+'/not-an-asset.js')).status,404);
 assert.equal((await fetch(origin+'/_wayline-shell/'+data.revision+'/graph.json')).status,404);
 assert.equal((await fetch(origin+'/api/v1/public/stations')).status,418);
 assert.equal((await fetch(origin+'/invite?token=synthetic')).status,418);
 assert.equal((await fetch(origin+'/stream/synthetic')).status,418);
 const post=await fetch(origin+'/',{method:'POST'});assert.equal(post.status,405);assert.equal(post.headers.get('allow'),'GET, HEAD');
});

test('staging default serves only graph/SW and leaves legacy aliases to the actual static handler',async t=>{
 const {dir,copy}=await setup(t),out=resolve(dir,'stage');const data=await writeGraph(copy,out),graph=await loadStaticShellGraph(out);
 const res={writeHead(){throw Error('legacy alias must not be intercepted')},end(){}};
 for(const path of ['/', '/index.html','/admin','/admin/','/admin.html','/js/player.js','/css/style.css','/invite'])assert.equal(graph.respond({method:'GET'},res,path),false);
 const headers={};let body;assert.equal(graph.respond({method:'GET'},{writeHead(status,h){headers.status=status;Object.assign(headers,h)},end(b){body=b}},data.aliases['/']),true);
 assert.equal(headers.status,200);assert.equal(sha256(body),data.assets[data.aliases['/']]);
});
