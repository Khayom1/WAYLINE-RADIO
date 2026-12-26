import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,cp,readFile,writeFile,appendFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,dirname} from 'node:path';
import {writeGraph,sha256} from '../scripts/build-shell-graph.mjs';
import {loadStaticShellGraph} from '../apps/api/src/static-shell-graph.js';
const source=resolve('apps/web');
const files=['index.html','admin.html','css/style.css','css/admin.css','js/player.js','js/announcement-playout.js','js/dashboard.js','js/config.js','manifest.webmanifest','assets/favicon.svg'];
async function fixture(t){
 const dir=await mkdtemp(resolve(tmpdir(),'wayline-qualified-link-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const a=resolve(dir,'a'),b=resolve(dir,'b'),legacy=resolve(dir,'legacy'),copy=resolve(dir,'source');
 const ma=await writeGraph(source,a);
 await cp(source,copy,{recursive:true});
 // A different, internally valid release is not a reviewed selection client.
 const player=resolve(copy,'js/player.js'),entry=resolve(copy,'index.html');
 await appendFile(player,'\n// different unreviewed synthetic listener\n');
 const pin=Buffer.from(sha256(await readFile(player)),'hex').toString('base64');
 await writeFile(entry,(await readFile(entry,'utf8')).replace(/(src="js\/player\.js" integrity="sha256-)[A-Za-z0-9+/=]+/, '$1'+pin));
 const mb=await writeGraph(copy,b);
 await mkdir(legacy);const assets={};
 for(const f of files){const p=resolve(legacy,f),bytes=await readFile(resolve(source,f));await mkdir(dirname(p),{recursive:true});await writeFile(p,bytes);assets[f]=sha256(bytes);}
 const manifest=Buffer.from(JSON.stringify({schema:1,assets}));await writeFile(resolve(legacy,'legacy.json'),manifest);
 return {a,b,ma,mb,options:{legacyDirectory:legacy,legacyManifestSha256:sha256(manifest),legacyCompatibilityWebRoot:source}};
}
test('capability is opt-in on exact approved active immutable graph; no root or staged advertisement',async t=>{
 const {a,b,ma,mb,options}=await fixture(t);
 assert.equal((await loadStaticShellGraph(a,options)).stationLinkEntry,null);
 assert.equal((await loadStaticShellGraph(a,{...options,serveAliases:true,aliasRevision:ma.revision})).stationLinkEntry,null);
 const active=await loadStaticShellGraph(a,{...options,serveAliases:true,aliasRevision:ma.revision,stationLinkRevision:ma.revision,retainedDirectories:[b]});
 assert.equal(active.stationLinkEntry,ma.aliases['/']);
 assert.equal(active.stationLinkEntry,'/_wayline-shell/'+ma.revision+'/index.html');
 assert.ok(!Object.values(mb.aliases).includes(active.stationLinkEntry));
});
test('invalid, stale, retained-only, staged, or unreviewed active opt-in is rejected',async t=>{
 const {a,b,ma,mb,options}=await fixture(t);
 const activated={...options,serveAliases:true,aliasRevision:ma.revision};
 for(const pin of ['', 'true','A'.repeat(64),ma.revision+'\n','0'.repeat(64),mb.revision]){
  await assert.rejects(loadStaticShellGraph(a,{...activated,stationLinkRevision:pin,retainedDirectories:[b]}),/Station link/);
 }
 await assert.rejects(loadStaticShellGraph(a,{...options,stationLinkRevision:ma.revision}),/Station link/);
 await assert.rejects(loadStaticShellGraph(a,{serveAliases:true,aliasRevision:ma.revision,stationLinkRevision:ma.revision}),/Station link/);
 await assert.rejects(loadStaticShellGraph(b,{...options,serveAliases:true,aliasRevision:mb.revision,stationLinkRevision:mb.revision,retainedDirectories:[a]}),/Station link listener compatibility mismatch/);
});
