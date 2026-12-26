import { createHash } from 'node:crypto';
import { open } from 'node:fs/promises';
import { constants } from 'node:fs';
import { resolve, isAbsolute } from 'node:path';

const PREFIX='/_wayline-shell/';
const files=['index.html','admin.html','css/style.css','css/admin.css','js/player.js','js/announcement-playout.js','js/dashboard.js','js/config.js','manifest.webmanifest','assets/favicon.svg'];
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const mime=p=>p.endsWith('.html')?'text/html; charset=utf-8':p.endsWith('.js')?'text/javascript; charset=utf-8':p.endsWith('.css')?'text/css; charset=utf-8':p.endsWith('.svg')?'image/svg+xml':'application/manifest+json';
const hex=s=>typeof s==='string'&&s.length===64&&/^[a-f0-9]{64}$/.test(s);
// Reviewed selection-only listener contract. Pins are normalized exactly as
// in the graph identity. An independently reviewed future listener/worker
// revision must deliberately update the compatibility set, not just set an
// operator flag. Admin-only graph revisions can retain this listener contract.
const SELECTION_LINK_V1=Object.freeze({
 template:'e3b0240d3af67221a388a35babf2cc337563a9bcc1b7610efdf72072fa11a7a5',
 'index.html':'cb85efa21dbab0050971bffd8296dffd9558b026b6c112105d23efd19dc53641',
 'css/style.css':'e69bfff109b6f7a91bdbbade5d83dd01947267ce8c135a56a138cbb7c3209f1f',
 'js/player.js':'4ce6150bded79f69f9d79988dd6e13b0010a635eefcfa832c59aac067c699a5f',
 'js/announcement-playout.js':'ee39c39a54f20da4bc72849961e1b80af596f7481e1631899590f0b3a2ec1710',
 'manifest.webmanifest':'28f6765a7e05b11d5adee8b0058301e18dd036b2d817a31edd28dddb6e45034e',
 'assets/favicon.svg':'7fbf4bafb1fffa03d0c801f349ae35078e93265b3d3cf30658ff581329951ca7'
});
function expectedAliases(root){
 return {'/':root+'index.html','/index.html':root+'index.html','/admin':root+'admin.html','/admin/':root+'admin.html','/admin.html':root+'admin.html'};
}
function exactKeys(object,keys){
 return object&&typeof object==='object'&&!Array.isArray(object)&&Object.keys(object).length===keys.length&&keys.every(k=>Object.hasOwn(object,k));
}
const MAX_ASSET=2*1024*1024,MAX_RETAINED=3,MAX_TOTAL=32*1024*1024;
// Read no more than the declared budget, including when the file grows during
// read. The package directory and its parent mounts are trusted operator inputs.
async function readBounded(path,max){
 const handle=await open(path,constants.O_RDONLY|constants.O_NONBLOCK|constants.O_NOFOLLOW);
 try{
  const stat=await handle.stat();
  if(!stat.isFile()||stat.size>max)throw Error('Invalid or oversized shell file');
  const bytes=Buffer.alloc(stat.size+1);let used=0;
  while(used<bytes.length){
   const {bytesRead}=await handle.read(bytes,used,bytes.length-used,null);
   if(!bytesRead)break;used+=bytesRead;
  }
  if(used!==stat.size)throw Error('Shell file changed while loading');
  return bytes.subarray(0,used);
 }finally{await handle.close();}
}
export function retainedShellDirectories(value='[]'){
 const dirs=JSON.parse(value);
 if(!Array.isArray(dirs)||dirs.length>MAX_RETAINED||dirs.some(d=>typeof d!=='string'||!isAbsolute(d)||d.length>4096||d.includes('\0'))||new Set(dirs.map(d=>resolve(d))).size!==dirs.length)throw Error('Invalid retained shell directories');
 return dirs;
}
// Load immutable, bounded bytes before opening the HTTP listener. Nothing in
// the request path ever becomes a filesystem path. Never fall back from a
// release-qualified URL to the current release.
async function readPackage(directory){
 const raw=await readBounded(resolve(directory,'graph.json'),16000);
 const envelope=JSON.parse(raw.toString('utf8'));
 if(!exactKeys(envelope,['graph','workerSha256'])||!hex(envelope.workerSha256))throw Error('Invalid shell envelope');
 const data=envelope.graph;
 if(!exactKeys(data,['revision','assets','aliases','descriptor'])||!hex(data.revision)||!hex(data.descriptor))throw Error('Invalid shell descriptor');
 const root=PREFIX+data.revision+'/',urls=files.map(p=>root+p),aliases=expectedAliases(root);
 if(!exactKeys(data.assets,urls)||!exactKeys(data.aliases,Object.keys(aliases))||Object.entries(aliases).some(([k,v])=>data.aliases[k]!==v))throw Error('Unexpected shell graph paths');
 const canonical={revision:data.revision,assets:Object.fromEntries(urls.map(url=>[url,data.assets[url]])),aliases};
 const descriptor=sha(JSON.stringify(canonical));
 if(descriptor!==data.descriptor||JSON.stringify({...canonical,descriptor})!==JSON.stringify(data))throw Error('Shell descriptor mismatch');
 const bodies=new Map();
 for(const url of urls){
  if(!hex(data.assets[url]))throw Error('Invalid shell pin');
  const bytes=await readBounded(resolve(directory,url.slice(1)),MAX_ASSET);
  if(sha(bytes)!==data.assets[url])throw Error('Invalid shell bytes '+url);
  bodies.set(url,bytes);
 }
 const worker=await readBounded(resolve(directory,'sw.js'),128*1024);
 const config='const CONFIG='+JSON.stringify(data)+';';
 const workerText=worker.toString('utf8');
 if(!Buffer.from(workerText).equals(worker)||sha(worker)!==envelope.workerSha256||workerText.split(config).length!==2)throw Error('Worker does not bind shell graph');
 // Recompute the identity using exactly the builder's normalized source
 // representation. A consistently rehashed but renamed package is not valid.
 const template=workerText.replace(config,'const CONFIG=/* CONFIG */;');
 const slot=PREFIX+'__REVISION__/';
 const normalized=files.map(p=>{
  const bytes=bodies.get(root+p);
  if(!/\.(html|webmanifest)$/.test(p))return [p,sha(bytes)];
  const text=bytes.toString('utf8'),normalized=text.replaceAll(root,slot);
  if(!Buffer.from(normalized.replaceAll(slot,root)).equals(bytes))throw Error('Noncanonical shell asset '+p);
  return [p,sha(normalized)];
 });
 if(sha(JSON.stringify(['wayline-shell-graph-v1',sha(template),...normalized]))!==data.revision)throw Error('Shell revision identity mismatch');
 const pins=Object.fromEntries(normalized);
 const stationLinkCompatible=sha(template)===SELECTION_LINK_V1.template&&Object.entries(SELECTION_LINK_V1).every(([name,digest])=>name==='template'||pins[name]===digest);
 return {revision:data.revision,aliases,bodies,worker,stationLinkCompatible};
}
// The archive is captured from a known deployed legacy release; pin its
// manifest independently in deployment configuration. No directory discovery,
// no archive-provided paths, no private invite or API responses.
async function readLegacyArchive(directory,expectedDigest){
 if(!hex(expectedDigest))throw Error('Legacy archive manifest pin required');
 const raw=await readBounded(resolve(directory,'legacy.json'),16000);
 if(sha(raw)!==expectedDigest)throw Error('Legacy archive manifest mismatch');
 const manifest=JSON.parse(raw.toString('utf8'));
 if(!exactKeys(manifest,['schema','assets'])||manifest.schema!==1||!exactKeys(manifest.assets,files))throw Error('Invalid legacy archive');
 const bodies=new Map();
 for(const file of files){
  if(!hex(manifest.assets[file]))throw Error('Invalid legacy archive pin');
  const bytes=await readBounded(resolve(directory,file),MAX_ASSET);
  if(sha(bytes)!==manifest.assets[file])throw Error('Legacy archive byte mismatch '+file);
  bodies.set('/'+file,bytes);
 }
 return bodies;
}
export async function loadStaticShellGraph(directory,{serveAliases=false,retainedDirectories=[],legacyDirectory,legacyManifestSha256,legacyCompatibilityWebRoot,aliasRevision,stationLinkRevision}={}){
 if(typeof serveAliases!=='boolean')throw Error('Invalid shell aliases flag');
 if(serveAliases&&!hex(aliasRevision))throw Error('Alias activation requires exact release pin');
 if(!serveAliases&&aliasRevision!==undefined)throw Error('Alias release pin is only valid during activation');
 if(stationLinkRevision!==undefined&&(!serveAliases||!hex(stationLinkRevision)||!legacyDirectory||!legacyManifestSha256))throw Error('Station link activation requires exact active release and legacy archive pins');
 const dirs=retainedShellDirectories(JSON.stringify(retainedDirectories));
 if(dirs.some(dir=>resolve(dir)===resolve(directory)))throw Error('Active shell directory repeated');
 if(Boolean(legacyDirectory)!==Boolean(legacyManifestSha256))throw Error('Legacy archive requires directory and pin');
 const active=await readPackage(directory),{aliases,worker}=active;
 // Explicit per-release activation only. A stale true flag from a prior
 // deployment must not silently switch the unqualified root HTML.
 if(serveAliases&&aliasRevision!==active.revision)throw Error('Alias activation release pin mismatch');
 if(stationLinkRevision!==undefined&&stationLinkRevision!==active.revision)throw Error('Station link release pin mismatch');
 if(stationLinkRevision!==undefined&&!active.stationLinkCompatible)throw Error('Station link listener compatibility mismatch');
 const stationLinkEntry=stationLinkRevision===undefined?null:aliases['/'];
 const bodies=new Map(active.bodies),revisions=new Set([active.revision]);
 let total=worker.length+[...bodies.values()].reduce((n,b)=>n+b.length,0);
 function account(bytes){total+=bytes.length;if(total>MAX_TOTAL)throw Error('Shell retention exceeds byte budget');}
 for(const dir of dirs){
  const previous=await readPackage(dir);
  if(revisions.has(previous.revision))throw Error('Duplicate shell revision');
  revisions.add(previous.revision);
  for(const [url,bytes] of previous.bodies){account(bytes);bodies.set(url,bytes);}
 }
 const legacy=legacyDirectory?await readLegacyArchive(legacyDirectory,legacyManifestSha256):new Map();
 if(legacyDirectory){
  // The unchanged invitation entry loads the unqualified config.js too.
  // Do not silently redirect its API target with an older archive.
  if(!legacyCompatibilityWebRoot||!legacy.get('/js/config.js').equals(await readBounded(resolve(legacyCompatibilityWebRoot,'js/config.js'),MAX_ASSET)))throw Error('Legacy config incompatible with current invitation entry');
 }
 for(const bytes of legacy.values())account(bytes);
 const legacyAliases={'/':'/index.html','/admin':'/admin.html','/admin/':'/admin.html'};
 function respond(req,res,path){
  const alias=serveAliases&&Object.hasOwn(aliases,path),asset=bodies.has(path),isWorker=path==='/sw.js';
  const legacyPath=Object.hasOwn(legacyAliases,path)?legacyAliases[path]:path;
  const legacyAsset=!alias&&legacy.has(legacyPath);
  if(!alias&&!asset&&!isWorker&&!legacyAsset&&!path.startsWith(PREFIX))return false;
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{'allow':'GET, HEAD','cache-control':'no-store'});res.end();return true;}
  const target=alias?aliases[path]:legacyAsset?legacyPath:path,body=isWorker?worker:legacyAsset?legacy.get(target):bodies.get(target);
  if(!body){res.writeHead(404,{'cache-control':'no-store'});res.end();return true;}
  const headers={'content-type':isWorker?'text/javascript; charset=utf-8':mime(target),'content-length':String(body.length),'cache-control':asset?'public,max-age=31536000,immutable':'no-cache','x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin'};
  if(isWorker)headers['service-worker-allowed']='/';
  res.writeHead(200,headers);res.end(req.method==='HEAD'?undefined:body);return true;
 }
 return Object.freeze({revision:active.revision,stationLinkEntry,retainedRevisions:Object.freeze([...revisions].slice(1)),respond});
}
