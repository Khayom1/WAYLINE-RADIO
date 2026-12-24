import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';
const expected={'index.html':'3a49e8a385ef550ef3c80422e68f67bff186f200','css/style.css':'0bd395835459eca316fa20fbc7d04438738fb103','assets/favicon.svg':'08ccb60b480637c9534cbf8dfbd7a2a81dbfd1b7','manifest.webmanifest':'cdc36d85e5acd69c5015718d89b37979f3257a00','js/announcement-playout.js':'b913b51031277d1190ff97bf2bb9c3c70116ab85','js/player.js':'c2b3db6e693a033acb1618a8893464990d7fe5f5','admin.html':'d3ead8dd5bf3b05a47b2516d13ad426c78db14c7','css/admin.css':'e323ac971f6f7cf182852494fc9e9cf255971a61','js/config.js':'e16ac7a0c7c00bd4a1fc8fb7d452742e52c110bb','js/dashboard.js':'bb7a60feb2ed4307ecd882fb212d98ad49a3733e'};
const git=b=>crypto.createHash('sha1').update(Buffer.from('blob '+b.length+'\0')).update(b).digest('hex');
const read=p=>{const b=fs.readFileSync('source/'+p);if(git(b)!==expected[p])throw Error('Unexpected source '+p);return b;};
const revision=process.argv[2];if(!/^[a-z0-9-]+$/.test(revision||''))throw Error('invalid release');
const prefix='/_wayline-shell/'+revision+'/',out='build-'+revision,pins={},refs={};
const sha=b=>crypto.createHash('sha256').update(b).digest('hex'),sri=b=>'sha256-'+crypto.createHash('sha256').update(b).digest('base64');
function write(logical,bytes){
 const b=Buffer.from(bytes),ext=path.extname(logical),name=logical.slice(0,-ext.length)+'.'+sha(b).slice(0,16)+ext;
 const url=prefix+name,destination=out+url;fs.mkdirSync(path.dirname(destination),{recursive:true});fs.writeFileSync(destination,b);
 pins[url]=sha(b);refs[logical]={url,sri:sri(b)};return refs[logical];
}
function exactReplace(s,from,to){if(s.split(from).length!==2)throw Error('Unexpected byte contract '+from);return s.replace(from,to);}
function localFonts(p){
 let css=read(p).toString();
 if(p==='css/style.css')css=exactReplace(css,"@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap');\n","");
 css=css.replace(/'DM Sans'|'Space Grotesk'/g,'system-ui');
 if(/@import\b|url\s*\(/i.test(css))throw Error('Unexpected external or nested CSS dependency');
 return css;
}
write('assets/favicon.svg',read('assets/favicon.svg'));write('css/style.css',localFonts('css/style.css'));write('css/admin.css',localFonts('css/admin.css'));
const player=read('js/player.js').toString(),dep=read('js/announcement-playout.js').toString();
const importLine="import { announcementRetryDelayMs, selectAnnouncementCandidates } from './announcement-playout.js';";
if(!player.startsWith(importLine)||player.split(importLine).length!==2||(dep.match(/^export function /gm)||[]).length!==2||/^import\b/m.test(dep))throw Error('Unexpected exact module contract');
const playerBundle="const { announcementRetryDelayMs, selectAnnouncementCandidates } = (() => {\n"+dep.replace(/^export function /gm,'function ')+"\nreturn { announcementRetryDelayMs, selectAnnouncementCandidates };\n})();"+player.slice(importLine.length);
write('js/player.js',playerBundle);
const configJs=read('js/config.js').toString(),dash=read('js/dashboard.js').toString();
const duplicate="if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));\n";
const adminBundle=configJs+"\n"+exactReplace(dash,duplicate,"");
if((adminBundle.match(/serviceWorker\.register\('/g)||[]).length!==1||!adminBundle.includes("serviceWorker.register('/sw.js')"))throw Error('Unexpected registration');
write('js/dashboard.js',adminBundle);
const manifest=JSON.parse(read('manifest.webmanifest'));manifest.icons=manifest.icons.map(i=>({...i,src:refs['assets/favicon.svg'].url}));write('manifest.webmanifest',JSON.stringify(manifest));
function replace(html,attr,old,logical,integrity=false){
 const r=refs[logical];return exactReplace(html,attr+'="'+old+'"',attr+'="'+r.url+'"'+(integrity?' integrity="'+r.sri+'" crossorigin="anonymous"':''));
}
let index=read('index.html').toString();
index=exactReplace(index,'href="index.html"','href="/index.html"');
if(index.split('href="admin.html"').length!==3)throw Error('Unexpected listener links');
index=index.replaceAll('href="admin.html"','href="/admin.html"');
for(const [attr,old,logical,sriOn]of [['href','manifest.webmanifest','manifest.webmanifest',false],['href','assets/favicon.svg','assets/favicon.svg',false],['href','css/style.css','css/style.css',true],['src','js/player.js','js/player.js',true]])index=replace(index,attr,old,logical,sriOn);
let admin=read('admin.html').toString();
admin=exactReplace(admin,'<script src="/js/config.js"></script>','');
for(const [attr,old,logical,sriOn]of [['href','/manifest.webmanifest','manifest.webmanifest',false],['href','/assets/favicon.svg','assets/favicon.svg',false],['href','/css/admin.css','css/admin.css',true],['src','/js/dashboard.js','js/dashboard.js',true]])admin=replace(admin,attr,old,logical,sriOn);
const listener=write('index.html',index),control=write('admin.html',admin);
const config={revision,assets:pins,aliases:{"/":listener.url,"/index.html":listener.url,"/admin":control.url,"/admin/":control.url,"/admin.html":control.url}};
config.descriptor=sha(Buffer.from(JSON.stringify(config)));fs.writeFileSync(out+'/manifest.json',JSON.stringify(config,null,2)+'\n');
fs.writeFileSync(out+'/sw.js',fs.readFileSync('worker-template.js','utf8').replace('/* CONFIG */',JSON.stringify(config)));
