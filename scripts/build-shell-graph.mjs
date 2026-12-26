import { createHash } from 'node:crypto';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';

const SLOT='/_wayline-shell/__REVISION__/';
const shellFiles=['index.html','admin.html','css/style.css','css/admin.css','js/player.js','js/announcement-playout.js','js/dashboard.js','js/config.js','manifest.webmanifest','assets/favicon.svg'];
const entryRefs={
 'index.html':[['href','manifest.webmanifest'],['href','assets/favicon.svg'],['href','css/style.css'],['src','js/player.js']],
 'admin.html':[['href','/manifest.webmanifest'],['href','/assets/favicon.svg'],['href','/css/admin.css'],['src','/js/config.js'],['src','/js/dashboard.js']],
};
export const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
const sri=bytes=>'sha256-'+createHash('sha256').update(bytes).digest('base64');
function once(s,from,to){
 if(s.split(from).length!==2)throw Error('Expected one reference: '+from);
 return s.replace(from,to);
}
function entryTransform(html,refs,files){
 for(const [attr,old] of refs){
  const logical=old.replace(/^\//,''),b=files.get(logical);
  const literal=attr+'="'+old+'"';
  // The R1 candidate may already include exact SRI. Replace and validate it,
  // rather than retaining an old integrity attribute on a rewritten URL.
  const tail=html.slice(html.indexOf(literal)+literal.length);
  const prior=tail.match(/^ integrity="([^"]+)" crossorigin="anonymous"/);
  if(prior&&prior[1]!==sri(b))throw Error('Stale source integrity '+logical);
  const attrValue=literal+(prior?prior[0]:'');
  const integrity=/\.(js|css)$/.test(logical)?' integrity="'+sri(b)+'" crossorigin="anonymous"':'';
  html=once(html,attrValue,attr+'="'+SLOT+logical+'"'+integrity);
 }
 // Only declared script and stylesheet URLs; reject unrecognized dependencies.
 for(const tag of html.matchAll(/<(?:script|link)\b[^>]*>/gi)){
  const p=tag[0].match(/\b(?:src|href)="([^"]+)"/);
  if(p&&!p[1].startsWith(SLOT))throw Error('Unknown HTML asset '+p[1]);
 }
 return html;
}
export async function buildGraph(source){
 const workerTemplate=await readFile(new URL('./shell-worker-template.js',import.meta.url),'utf8');
 if(workerTemplate.split('/* CONFIG */').length!==2)throw Error('Invalid worker template');
 const bytes=new Map();
 for(const p of shellFiles)bytes.set(p,await readFile(resolve(source,p)));
 for(const p of ['css/style.css','css/admin.css']){
  let css=bytes.get(p).toString('utf8');
  if(p==='css/style.css'){
   const font="@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap');";
   if(css.includes(font))css=once(css,font,'');
   css=css.replace(/'DM Sans'|'Space Grotesk'/g,'system-ui');
  }
  if(/@import\b|url\s*\(/i.test(css))throw Error('Unexpected CSS dependency '+p);
  bytes.set(p,Buffer.from(css));
 }
 // Preserve native ES-module resolution under a common immutable graph prefix.
 const player=bytes.get('js/player.js').toString('utf8');
 const expected="import { announcementRetryDelayMs, selectAnnouncementCandidates } from './announcement-playout.js';";
 if(!player.startsWith(expected)||player.split(expected).length!==2||/(?:^|\n)\s*(?:import\s|export\s.*\sfrom\s)/m.test(player.slice(expected.length))||/\bimport\s*\(/.test(player))
  throw Error('Unknown player module dependency');
 for(const p of ['js/announcement-playout.js','js/config.js','js/dashboard.js']){
  if(/(?:^|\n)\s*(?:import\s|export\s.*\sfrom\s)|\bimport\s*\(/m.test(bytes.get(p).toString('utf8')))throw Error('Unknown module dependency '+p);
 }
 const dashboard=bytes.get('js/dashboard.js').toString('utf8');
 if(!dashboard.includes("serviceWorker.register('/sw.js')"))throw Error('Missing root worker registration');
 // Dashboard currently has a redundant relative SW registration; root aliases
 // and immutable HTML paths must both keep the worker anchored at the root.
 const duplicate="if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));";
 if(dashboard.includes(duplicate))bytes.set('js/dashboard.js',Buffer.from(once(dashboard,duplicate,'')));
 const manifest=JSON.parse(bytes.get('manifest.webmanifest'));
 if(manifest.start_url!=='/'||manifest.icons?.length!==1||manifest.icons[0].src!=='/assets/favicon.svg')throw Error('Unexpected manifest dependencies');
 manifest.icons[0].src=SLOT+'assets/favicon.svg';bytes.set('manifest.webmanifest',Buffer.from(JSON.stringify(manifest)));
 for(const [file,refs] of Object.entries(entryRefs)){
  let html=entryTransform(bytes.get(file).toString('utf8'),refs,bytes);
  if(file==='index.html'){
   html=once(html,'href="index.html"','href="/index.html"');
   if(html.split('href="admin.html"').length!==3)throw Error('Unexpected listener links');
   html=html.replaceAll('href="admin.html"','href="/admin.html"');
  }
  bytes.set(file,Buffer.from(html));
 }
 // Identity binds transformed template bytes, names and schema (no self-hash).
 const revision=sha256(JSON.stringify(['wayline-shell-graph-v1',sha256(workerTemplate),...shellFiles.map(p=>[p,sha256(bytes.get(p))])]));
 const prefix='/_wayline-shell/'+revision+'/';
 const assets={},output=new Map();
 for(const p of shellFiles){
  const normalized=bytes.get(p);
  const b=/\.(html|webmanifest)$/.test(p)?Buffer.from(normalized.toString('utf8').replaceAll(SLOT,prefix)):normalized;
  const url=prefix+p;
  assets[url]=sha256(b);output.set(url,b);
 }
 const aliases={'/':prefix+'index.html','/index.html':prefix+'index.html','/admin':prefix+'admin.html','/admin/':prefix+'admin.html','/admin.html':prefix+'admin.html'};
 const manifestData={revision,assets,aliases};
 manifestData.descriptor=sha256(JSON.stringify(manifestData));
 const worker=Buffer.from(workerTemplate.replace('/* CONFIG */',JSON.stringify(manifestData)));
 return {manifest:manifestData,output,worker};
}
export async function writeGraph(source,destination){
 const graph=await buildGraph(source);
 // Exclusive creation. A release is never overwritten, even if interrupted.
 await mkdir(destination);
 for(const [url,b] of graph.output){
  const target=resolve(destination,url.slice(1));
  await mkdir(dirname(target),{recursive:true});
  await writeFile(target,b,{flag:'wx'});
 }
 await writeFile(resolve(destination,'sw.js'),graph.worker,{flag:'wx'});
 await writeFile(resolve(destination,'graph.json'),JSON.stringify({graph:graph.manifest,workerSha256:sha256(graph.worker)},null,2)+'\n',{flag:'wx'});
 return graph.manifest;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 if(process.argv.length!==4)throw Error('Usage: node scripts/build-shell-graph.mjs SOURCE DESTINATION');
 console.log((await writeGraph(resolve(process.argv[2]),resolve(process.argv[3]))).revision);
}
