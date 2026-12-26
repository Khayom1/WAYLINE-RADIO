import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, cp, readFile, writeFile, appendFile, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { writeGraph, sha256 } from '../scripts/build-shell-graph.mjs';
import { loadStaticShellGraph } from '../apps/api/src/static-shell-graph.js';

const source=resolve('apps/web');
const files=['index.html','admin.html','css/style.css','css/admin.css','js/player.js','js/announcement-playout.js','js/dashboard.js','js/config.js','manifest.webmanifest','assets/favicon.svg'];

test('an internally valid but unreviewed listener never grants the opt-in station capability',async t=>{
 const dir=await mkdtemp(resolve(tmpdir(),'wayline-unreviewed-listener-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const copy=resolve(dir,'source'),out=resolve(dir,'release'),legacy=resolve(dir,'legacy');
 await cp(source,copy,{recursive:true});
 const player=resolve(copy,'js/player.js'),entry=resolve(copy,'index.html');
 await appendFile(player,'\n// synthetic unreviewed listener revision\n');
 const html=await readFile(entry,'utf8'),integrity=/(src="js\/player\.js" integrity="sha256-)[A-Za-z0-9+/=]+/;
 if(integrity.test(html)){
   const pin=Buffer.from(sha256(await readFile(player)),'hex').toString('base64');
   await writeFile(entry,html.replace(integrity,'$1'+pin));
 }
 const graph=await writeGraph(copy,out);
 const assets={};await mkdir(legacy);
 for(const name of files){
   const data=await readFile(resolve(source,name)),path=resolve(legacy,name);
   await mkdir(dirname(path),{recursive:true});await writeFile(path,data);assets[name]=sha256(data);
 }
 const manifest=Buffer.from(JSON.stringify({schema:1,assets}));
 await writeFile(resolve(legacy,'legacy.json'),manifest);
 const options={legacyDirectory:legacy,legacyManifestSha256:sha256(manifest),legacyCompatibilityWebRoot:source};
 assert.equal((await loadStaticShellGraph(out,options)).stationLinkEntry,null);
 const active={...options,serveAliases:true,aliasRevision:graph.revision};
 assert.equal((await loadStaticShellGraph(out,active)).stationLinkEntry,null);
 await assert.rejects(loadStaticShellGraph(out,{...active,stationLinkRevision:graph.revision}),/Station link listener compatibility mismatch/);
});
