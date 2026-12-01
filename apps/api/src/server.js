import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, rm, stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { canBroadcastTrack, isSafeHttpsUrl, isSafeHttpUrl, isValidDateOnly, isValidIsoTimestamp, validateFeedUrl, normalizeInformationTranslations, normalizeAnnouncementTranslations, normalizeTrackUpdate, normalizeStationDescription, normalizeStationName } from './policy.js';
import { storeAudio } from './media.js';
import { migrateDatabase } from './migrations.js';
import { LoginThrottle, clientAddress, retryAfterSeconds, readLoginBody } from './login-throttle.js';
import { verifyLoginPassword } from './password.js';
import { CORS_ALLOWED_HEADERS, CORS_ALLOWED_METHODS, CONTENT_SECURITY_POLICY } from './http-policy.js';
import { streamStatus, cancelStreamResponseBody, abortOnClientDisconnect } from './stream-policy.js';
import { closeHttpServer } from './shutdown.js';
import { signSession, verifySession } from './session.js';
import { slugify } from './slug.js';
import { isUuid, uuidPathSegment } from './identifier-policy.js';
import { announcementAudioFile } from './announcement-audio.js';
import { createLiveMountCache } from './live-mount-cache.js';

const ROOT=resolve(fileURLToPath(new URL('../../../',import.meta.url)));
const WEB=resolve(ROOT,'apps/web');
const MEDIA_DIR=resolve(process.env.MEDIA_DIR||resolve(ROOT,'storage/wayline-media'));
const TTS_OUTPUT_DIR=resolve(process.env.TTS_OUTPUT_DIR||resolve(ROOT,'storage/wayline-tts'));
const ICECAST_URL=(process.env.ICECAST_INTERNAL_URL||'http://icecast:8000').replace(/\/$/,'');
const PORT=Number(process.env.PORT||8080);
const JWT_SECRET=process.env.JWT_SECRET||'';
const pool=new Pool({ connectionTimeoutMillis: 5000, idleTimeoutMillis: 30000, statement_timeout: 30000,connectionString:process.env.DATABASE_URL,ssl:process.env.PGSSLMODE==='require'?{rejectUnauthorized:true}:undefined,max:12});
pool.on('error', error => console.error('Unexpected idle PostgreSQL client error:', error));
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.png':'image/png','.ico':'image/x-icon'};
const loginThrottle=new LoginThrottle();
async function loadLiveMounts(){
 const response=await fetch(ICECAST_URL+'/status-json.xsl',{signal:AbortSignal.timeout(2500)});
 if(!response.ok)throw new Error('Icecast status endpoint returned HTTP '+response.status);
 const data=await response.json(),source=data?.icestats?.source,list=Array.isArray(source)?source:(source?[source]:[]);
 return new Set(list.map(item=>{try{const listenUrl=item.listenurl||item.mount||'';return listenUrl.startsWith('/')?listenUrl.slice(1).toLowerCase():new URL(listenUrl).pathname.replace(/^\/+|\/+$/g,'').toLowerCase();}catch{return'';}}).filter(Boolean));
}
const liveMounts=createLiveMountCache(loadLiveMounts,{ttlMs:3000});
function json(res,status,data){res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(JSON.stringify(data));}
function fail(res,status,message){json(res,status,{error:message});}
function sign(payload){return signSession(payload,JWT_SECRET);}
function verify(token){return verifySession(token,JWT_SECRET);}

async function bodyJson(req){const chunks=[];let bytes=0;for await(const chunk of req){bytes+=chunk.length;if(bytes>1_000_000)throw Object.assign(new Error('Request body too large.'),{status:413});chunks.push(chunk);}if(!bytes)return{};try{const value=JSON.parse(Buffer.concat(chunks,bytes).toString('utf8'));if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Expected a JSON object.');return value;}catch{throw Object.assign(new Error('Invalid JSON object.'),{status:400});}}
const text=(v,n=5000)=>String(v??'').trim().slice(0,n);
async function auth(req){const claims=verify(req.headers.authorization?.replace(/^Bearer\s+/i,''));if(!isUuid(claims.sub))throw Object.assign(new Error('Invalid session.'),{status:401});const r=await pool.query('SELECT id,email,role,is_active FROM users WHERE id=$1',[claims.sub]);if(!r.rowCount||!r.rows[0].is_active)throw Object.assign(new Error('Account is disabled.'),{status:401});return r.rows[0];}
async function tenant(req,user){const url=new URL(req.url,'http://local'),id=String(req.headers['x-company-id']||url.searchParams.get('company_id')||'');if(!id)throw Object.assign(new Error('Select a company with X-Company-ID.'),{status:400});if(!isUuid(id))throw Object.assign(new Error('Company ID must be a valid UUID.'),{status:400});if(user.role==='platform_admin'){const r=await pool.query('SELECT 1 FROM companies WHERE id=$1 AND is_active=true',[id]);if(!r.rowCount)throw Object.assign(new Error('Company not found.'),{status:404});return{id,role:'platform_admin'};}const r=await pool.query('SELECT m.role FROM company_memberships m JOIN companies c ON c.id=m.company_id WHERE m.user_id=$1 AND m.company_id=$2 AND c.is_active=true',[user.id,id]);if(!r.rowCount)throw Object.assign(new Error('Company access denied.'),{status:403});return{id,role:r.rows[0].role};}
async function audit(user,companyId,action,type,id=null){await pool.query('INSERT INTO audit_logs(user_id,company_id,action,entity_type,entity_id) VALUES($1,$2,$3,$4,$5)',[user.id,companyId,action,type,id]);}
async function staticFile(req,res,path){
 if(!['GET','HEAD'].includes(req.method)){res.setHeader('allow','GET, HEAD');return fail(res,405,'Method not allowed.');}
 const rel=path==='/'?'index.html':path==='/admin'||path==='/admin/'?'admin.html':path.replace(/^[/]+/,''),target=resolve(WEB,rel);
 if(target!==WEB&&!target.startsWith(WEB+sep))return fail(res,403,'Forbidden');
 try{
  const info=await stat(target);
  if(!info.isFile())return fail(res,404,'Not found');
  const headers={'content-type':mime[extname(target)]||'application/octet-stream','x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin','cache-control':['.html','.js','.css','.webmanifest'].includes(extname(target))?'no-cache':'public,max-age=3600'};
  if(req.method==='HEAD'){
   headers['content-length']=String(info.size);
   res.writeHead(200,headers);
   return res.end();
  }
  const data=await readFile(target);
  headers['content-length']=String(data.length);
  res.writeHead(200,headers);
  res.end(data);
 }catch(error){if(error.code==='ENOENT'||error.code==='ENOTDIR')return fail(res,404,'Not found');throw error;}
}
async function handle(req,res){
 const url=new URL(req.url,'http://localhost'),path=url.pathname;
 const pathStationId=uuidPathSegment(path,'/api/v1/admin/stations/');
 const pathTrackId=uuidPathSegment(path,'/api/v1/admin/tracks/');
 const pathTrackAudioId=uuidPathSegment(path,'/api/v1/admin/tracks/','/audio');
 const pathSourceId=uuidPathSegment(path,'/api/v1/admin/sources/');
 const pathInformationId=uuidPathSegment(path,'/api/v1/admin/information/');
 const pathAnnouncementId=uuidPathSegment(path,'/api/v1/admin/announcements/');
 const publicAnnouncementAudioMatch=path.match(new RegExp('^/api/v1/public/announcements/([0-9a-f-]{36})/audio/(tg|ru|en)
 if(req.method==='GET'&&path==='/api/v1/health'){await pool.query('SELECT 1');let icecast='unavailable';try{const response=await fetch(ICECAST_URL+'/',{signal:AbortSignal.timeout(2500)});if(response.ok)icecast='connected';}catch{}return json(res,icecast==='connected'?200:503,{ok:icecast==='connected',service:'wayline-radio-api',database:'connected',streaming_engine:icecast});}
 if(req.method==='POST'&&path==='/api/v1/auth/login'){
  const ip=clientAddress(req,Number(process.env.TRUST_PROXY_HOPS||0)),now=Date.now(),limit=loginThrottle.check(ip,now);if(!limit.allowed){res.setHeader('retry-after',String(retryAfterSeconds(limit.retryAfterMs)));return fail(res,429,'Too many login attempts.');}
  const d=await readLoginBody(()=>bodyJson(req),loginThrottle,ip,now),email=text(d.email,254).toLowerCase(),password=String(d.password||'');if(!email||password.length<1||password.length>256){loginThrottle.recordFailure(ip,now);return fail(res,401,'Invalid email or password.');}const r=await pool.query('SELECT id,email,password_hash,role,is_active FROM users WHERE email=$1',[email]),u=r.rows[0],passwordValid=await verifyLoginPassword(password,u?.password_hash);
  if(!u||!u.is_active||!passwordValid){loginThrottle.recordFailure(ip,now);return fail(res,401,'Invalid email or password.');}
  loginThrottle.reset(ip);const requestedTtl=Number(process.env.TOKEN_TTL_SECONDS||43200),ttl=Number.isFinite(requestedTtl)?Math.min(86400,Math.max(900,Math.floor(requestedTtl))):43200,token=sign({sub:u.id,exp:Math.floor(Date.now()/1000)+ttl});
  const companies=u.role==='platform_admin'?await pool.query('SELECT id,name,slug,default_language FROM companies WHERE is_active=true ORDER BY name'):await pool.query('SELECT c.id,c.name,c.slug,c.default_language,m.role FROM company_memberships m JOIN companies c ON c.id=m.company_id WHERE m.user_id=$1 AND c.is_active=true ORDER BY c.name',[u.id]);
  return json(res,200,{token,expires_in:ttl,user:{id:u.id,email:u.email,role:u.role},companies:companies.rows});
 }
 if(req.method==='GET'&&path==='/api/v1/public/stations'){const r=await pool.query('SELECT s.name,s.slug,s.description,s.stream_url,c.name AS company_name,c.slug AS company_slug,c.default_language,c.enabled_languages FROM stations s JOIN companies c ON c.id=s.company_id WHERE s.is_active AND c.is_active ORDER BY c.name'),live=await liveMounts();return json(res,200,{stations:r.rows.map(s=>({...s,...streamStatus(s.stream_url,live.has(s.slug.toLowerCase())),stream_url:s.stream_url||('/stream/'+encodeURIComponent(s.slug))}))});}
 if(req.method==='GET'&&path==='/api/v1/public/announcements'){const companySlug=text(url.searchParams.get('company_slug'),80),requestedLimit=Number(url.searchParams.get('limit')||10),limit=Number.isFinite(requestedLimit)?Math.min(30,Math.max(1,Math.floor(requestedLimit))):10;const r=await pool.query("SELECT a.id,a.title_tg,a.body_tg,a.title_ru,a.body_ru,a.title_en,a.body_en,a.audio_files,a.created_at,c.name AS company_name,c.slug AS company_slug FROM announcements a JOIN companies c ON c.id=a.company_id WHERE c.is_active AND a.status IN ('approved','scheduled','published') AND (a.scheduled_at IS NULL OR a.scheduled_at<=NOW()) AND ($2::text IS NULL OR c.slug=$2) ORDER BY COALESCE(a.scheduled_at,a.created_at) DESC LIMIT $1",[limit,companySlug||null]);return json(res,200,{announcements:r.rows.map(a=>{const{audio_files,...announcement}=a;return{...announcement,audio_languages:['tg','ru','en'].filter(language=>typeof audio_files?.[language]==='string')};})});}
 if(['GET','HEAD'].includes(req.method)&&publicAnnouncementAudioMatch&&isUuid(publicAnnouncementAudioMatch[1])){const id=publicAnnouncementAudioMatch[1].toLowerCase(),language=publicAnnouncementAudioMatch[2].toLowerCase(),result=await pool.query("SELECT a.id,a.audio_files,c.slug AS company_slug FROM announcements a JOIN companies c ON c.id=a.company_id WHERE a.id=$1 AND c.is_active AND a.status IN ('approved','scheduled','published') AND (a.scheduled_at IS NULL OR a.scheduled_at<=NOW())",[id]);if(!result.rowCount)return fail(res,404,'Announcement audio not found.');const file=announcementAudioFile(result.rows[0],language,TTS_OUTPUT_DIR);if(!file)return fail(res,404,'Announcement audio not found.');let info;try{info=await stat(file);}catch{return fail(res,404,'Announcement audio not found.');}if(!info.isFile()||info.size<4||info.size>15_000_000)return fail(res,404,'Announcement audio not found.');res.writeHead(200,{'content-type':'audio/mpeg','content-length':String(info.size),'content-disposition':'inline; filename="announcement-'+id+'-'+language+'.mp3"','cache-control':'no-store','x-content-type-options':'nosniff'});if(req.method==='HEAD')return res.end();const audioStream=createReadStream(file);res.on('close',()=>{if(!res.writableEnded)audioStream.destroy();});audioStream.on('error',()=>res.destroy()).pipe(res);return;}
 if(req.method==='GET'&&path.startsWith('/api/v1/public/stations/')){const slug=path.split('/').pop(),r=await pool.query('SELECT s.name,s.slug,s.description,s.stream_url,c.name AS company_name,c.default_language,c.enabled_languages FROM stations s JOIN companies c ON c.id=s.company_id WHERE s.slug=$1 AND s.is_active AND c.is_active',[slug]);if(!r.rowCount)return fail(res,404,'Station not found.');const s=r.rows[0],live=await liveMounts();return json(res,200,{station:{...s,...streamStatus(s.stream_url,live.has(slug.toLowerCase())),stream_url:s.stream_url||('/stream/'+encodeURIComponent(slug))}});}
 const streamMatch=path.match(/^\/stream\/([a-z0-9][a-z0-9-]{0,79})$/i);if(req.method==='GET'&&streamMatch){const slug=streamMatch[1].toLowerCase(),station=await pool.query('SELECT 1 FROM stations s JOIN companies c ON c.id=s.company_id WHERE s.slug=$1 AND s.is_active AND c.is_active',[slug]);if(!station.rowCount)return fail(res,404,'Station not found.');const controller=new AbortController(),releaseClientAbort=abortOnClientDisconnect(req,res,controller),timer=setTimeout(()=>controller.abort(),7000);let upstream;try{upstream=await fetch(ICECAST_URL+'/'+encodeURIComponent(slug),{signal:controller.signal,headers:{'accept':'audio/mpeg'}});}catch{releaseClientAbort();if(req.aborted||res.destroyed)return;return fail(res,503,'Radio stream is offline. Add licensed tracks and wait for the broadcaster to connect.');}finally{clearTimeout(timer);}if(res.destroyed){releaseClientAbort();await cancelStreamResponseBody(upstream);return;}if(!upstream.ok||!upstream.body){releaseClientAbort();await cancelStreamResponseBody(upstream);return fail(res,503,'Radio stream is not broadcasting yet.');}res.writeHead(200,{'content-type':upstream.headers.get('content-type')||'audio/mpeg','cache-control':'no-store','icy-name':'WAYLINE RADIO','x-content-type-options':'nosniff'});const audioStream=Readable.fromWeb(upstream.body);res.on('close',()=>{if(!res.writableEnded)audioStream.destroy();});audioStream.on('error',()=>res.destroy()).pipe(res);return;}
 if(!path.startsWith('/api/v1/admin/'))return staticFile(req,res,path);
 let user,companyId,effectiveRole;try{user=await auth(req);const access=await tenant(req,user);companyId=access.id;effectiveRole=access.role;}catch(e){if(e.status)return fail(res,e.status,e.message);throw e;}if(!['GET','HEAD'].includes(req.method)&&!['platform_admin','company_admin','editor'].includes(effectiveRole))return fail(res,403,'Read-only role cannot modify company data.');
 if(req.method==='GET'&&path==='/api/v1/admin/companies'){const r=user.role==='platform_admin'?await pool.query('SELECT id,name,slug,default_language,enabled_languages,is_active FROM companies ORDER BY name'):await pool.query('SELECT c.id,c.name,c.slug,c.default_language,c.enabled_languages,c.is_active FROM companies c JOIN company_memberships m ON m.company_id=c.id WHERE m.user_id=$1 ORDER BY c.name',[user.id]);return json(res,200,{companies:r.rows});}
 if(req.method==='POST'&&path==='/api/v1/admin/companies'){if(user.role!=='platform_admin')return fail(res,403,'Platform administrator role required.');const d=await bodyJson(req),name=text(d.name,120);if(!name)return fail(res,400,'Company name required.');const slug=slugify(d.slug||name),client=await pool.connect();try{await client.query('BEGIN');const r=await client.query('INSERT INTO companies(name,slug,default_language) VALUES($1,$2,$3) RETURNING *',[name,slug,['tg','ru','en'].includes(d.default_language)?d.default_language:'en']);await client.query('INSERT INTO stations(company_id,name,slug) VALUES($1,$2,$3)',[r.rows[0].id,name+' Radio',slug+'-radio']);for(const category of ['Road & Travel','Country','Pop','Rock','Jazz','Classical','Electronic','Relax'])await client.query('INSERT INTO categories(company_id,name) VALUES($1,$2) ON CONFLICT(company_id,name) DO NOTHING',[r.rows[0].id,category]);await client.query('INSERT INTO audit_logs(user_id,company_id,action,entity_type,entity_id) VALUES($1,$2,$3,$4,$5)',[user.id,r.rows[0].id,'company.created','company',r.rows[0].id]);await client.query('COMMIT');return json(res,201,{company:r.rows[0]});}catch(error){await client.query('ROLLBACK').catch(()=>{});if(error.code==='23505')return fail(res,409,'A company or station with this slug already exists.');throw error;}finally{client.release();}}
 if(req.method==='GET'&&path==='/api/v1/admin/dashboard'){const q=await Promise.all([pool.query('SELECT count(*)::int n FROM tracks WHERE company_id=$1 AND is_active',[companyId]),pool.query('SELECT count(*)::int n FROM information_sources WHERE company_id=$1 AND is_enabled',[companyId]),pool.query("SELECT count(*)::int n FROM information_items WHERE company_id=$1 AND status='pending'",[companyId]),pool.query('SELECT * FROM stations WHERE company_id=$1',[companyId])]);return json(res,200,{tracks:q[0].rows[0].n,sources:q[1].rows[0].n,pending_information:q[2].rows[0].n,station:q[3].rows[0]||null});}
 if(req.method==='GET'&&path==='/api/v1/admin/stations'){const r=await pool.query('SELECT * FROM stations WHERE company_id=$1',[companyId]),live=await liveMounts();return json(res,200,{stations:r.rows.map(s=>({...s,...streamStatus(s.stream_url,live.has(s.slug.toLowerCase()))}))});}
 if(req.method==='PATCH'&&pathStationId){const id=pathStationId,d=await bodyJson(req),stationName=normalizeStationName(d.name),description=normalizeStationDescription(d.description);if(!stationName.valid)return fail(res,400,stationName.reason);if(!description.valid)return fail(res,400,description.reason);if(d.stream_url!==undefined&&d.stream_url!==null&&d.stream_url!==''){const stream=validateFeedUrl(d.stream_url);if(!stream.valid)return fail(res,400,'External stream must use a public HTTPS URL without credentials.');d.stream_url=stream.url;}if(d.is_active!==undefined&&typeof d.is_active!=='boolean')return fail(res,400,'is_active must be a boolean.');const r=await pool.query('UPDATE stations SET name=COALESCE($1,name),description=COALESCE($2,description),stream_url=CASE WHEN $3 THEN $4 ELSE stream_url END,is_active=COALESCE($5,is_active) WHERE id=$6 AND company_id=$7 RETURNING *',[stationName.value,description.value,d.stream_url!==undefined,d.stream_url===''?null:(d.stream_url?text(d.stream_url,1000):null),d.is_active??null,id,companyId]);if(!r.rowCount)return fail(res,404,'Station not found.');await audit(user,companyId,'station.updated','station',id);return json(res,200,{station:r.rows[0]});}
 if(req.method==='GET'&&path==='/api/v1/admin/tracks'){
 const r=await pool.query('SELECT t.*,c.name AS category_name,(t.license_verified AND t.commercial_allowed AND t.streaming_allowed AND (t.license_expires_at IS NULL OR t.license_expires_at>=CURRENT_DATE)) AS broadcast_eligible FROM tracks t LEFT JOIN categories c ON c.id=t.category_id WHERE t.company_id=$1 AND t.is_active ORDER BY t.created_at DESC',[companyId]);
 return json(res,200,{tracks:r.rows.map(t=>({...t,broadcast_eligible:canBroadcastTrack(t).allowed,has_audio_file:Boolean(t.audio_file_path)}))});
}
if(req.method==='PATCH'&&pathTrackId){
 const id=path.split('/').pop(),d=await bodyJson(req),normalized=normalizeTrackUpdate(d);
 if(!normalized.valid)return fail(res,400,normalized.reason);
 const existing=await pool.query('SELECT id FROM tracks WHERE id=$1 AND company_id=$2 AND is_active=true',[id,companyId]);
 if(!existing.rowCount)return fail(res,404,'Track not found.');
 const updates={...normalized.values};
 if(Object.prototype.hasOwnProperty.call(updates,'category')){
  const categoryName=updates.category;delete updates.category;
  if(categoryName){
   const category=await pool.query('INSERT INTO categories(company_id,name) VALUES($1,$2) ON CONFLICT(company_id,name) DO UPDATE SET name=EXCLUDED.name RETURNING id',[companyId,categoryName]);
   updates.category_id=category.rows[0].id;
  }else updates.category_id=null;
 }
 const columns={title:'title',artist:'artist',composer:'composer',album:'album',audio_url:'audio_url',license_type:'license_type',license_source:'license_source',license_proof_url:'license_proof_url',license_expires_at:'license_expires_at',rights_holder:'rights_holder',commercial_allowed:'commercial_allowed',streaming_allowed:'streaming_allowed',license_verified:'license_verified',category_id:'category_id'};
 const params=[],assignments=[];
 for(const [key,value] of Object.entries(updates)){
  const column=columns[key];if(!column)continue;
  params.push(value);assignments.push(column+'=$'+params.length);
 }
 if(!assignments.length)return fail(res,400,'No supported track fields were supplied.');
 params.push(id);const idParam=params.length;params.push(companyId);const companyParam=params.length;
 const updated=await pool.query('UPDATE tracks SET '+assignments.join(',')+' WHERE id=$'+idParam+' AND company_id=$'+companyParam+' AND is_active=true RETURNING *',params);
 if(!updated.rowCount)return fail(res,404,'Track not found.');
 await audit(user,companyId,'track.updated','track',id);
 const policy=canBroadcastTrack(updated.rows[0]);
 return json(res,200,{track:updated.rows[0],broadcast_eligible:policy.allowed,policy_reason:policy.reason});
}
if(req.method==='POST'&&path==='/api/v1/admin/tracks'){
 const d=await bodyJson(req),expiry=d.license_expires_at??null,licenseProof=text(d.license_proof_url,1000),audioUrl=text(d.audio_url,1000);
 if(expiry!==null&&expiry!==''&&!isValidDateOnly(expiry))return fail(res,400,'License expiry must be a real calendar date in YYYY-MM-DD format.');
 if(!text(d.title,200)||!text(d.artist,200)||!text(d.license_type,80))return fail(res,400,'Title, artist and license type are required.');
 if(licenseProof&&!isSafeHttpsUrl(licenseProof))return fail(res,400,'License proof URL must use HTTPS and must not contain credentials.');
 if(audioUrl&&!isSafeHttpUrl(audioUrl))return fail(res,400,'Reference audio URL must use HTTP(S) and must not contain credentials.');
 if(d.category!==undefined&&d.category!==null&&typeof d.category!=='string')return fail(res,400,'Category must be text.');
 const categoryName=text(d.category,80),category=categoryName&&categoryName.toLowerCase()!=='uncategorized'?await pool.query('INSERT INTO categories(company_id,name) VALUES($1,$2) ON CONFLICT(company_id,name) DO UPDATE SET name=EXCLUDED.name RETURNING id',[companyId,categoryName]):{rows:[]};
 const r=await pool.query('INSERT INTO tracks(company_id,category_id,title,artist,composer,album,audio_url,license_type,license_source,license_proof_url,license_expires_at,rights_holder,commercial_allowed,streaming_allowed,license_verified) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *',[companyId,category.rows[0]?.id||null,text(d.title,200),text(d.artist,200),text(d.composer,200),text(d.album,200),audioUrl||null,text(d.license_type,80),text(d.license_source,500),licenseProof,(expiry||null),text(d.rights_holder,200),d.commercial_allowed===true,d.streaming_allowed===true,d.license_verified===true]);
 const policy=canBroadcastTrack(r.rows[0]);await audit(user,companyId,'track.created','track',r.rows[0].id);
 return json(res,201,{track:r.rows[0],broadcast_eligible:policy.allowed,policy_reason:policy.reason});
}
if(req.method==='POST'&&pathTrackAudioId){
 const id=pathTrackAudioId,existing=await pool.query('SELECT audio_file_path FROM tracks WHERE id=$1 AND company_id=$2 AND is_active=true',[id,companyId]);
 if(!existing.rowCount)return fail(res,404,'Track not found.');
 let upload;try{upload=await storeAudio(req,MEDIA_DIR);}catch(error){return fail(res,error.status||400,error.status?error.message:'Audio upload failed.');}
 let updated;try{
  updated=await pool.query('UPDATE tracks SET audio_file_path=$1,audio_mime_type=$2,audio_file_size=$3,audio_url=NULL WHERE id=$4 AND company_id=$5 RETURNING *',[upload.path,upload.mime,upload.size,id,companyId]);
  if(!updated.rowCount)throw Object.assign(new Error('Track not found.'),{status:404});
 }catch(error){await rm(upload.file,{force:true}).catch(()=>{});throw error;}
 await audit(user,companyId,'track.audio_uploaded','track',id);
 if(existing.rows[0].audio_file_path&&existing.rows[0].audio_file_path!==upload.path){const old=resolve(MEDIA_DIR,existing.rows[0].audio_file_path);if(old.startsWith(MEDIA_DIR+sep))await rm(old,{force:true}).catch(()=>{});}
 return json(res,200,{track:{...updated.rows[0],has_audio_file:true},broadcast_eligible:canBroadcastTrack(updated.rows[0]).allowed});
}
if(req.method==='DELETE'&&pathTrackId){
 const id=pathTrackId,r=await pool.query('UPDATE tracks SET is_active=false WHERE id=$1 AND company_id=$2 RETURNING id',[id,companyId]);
 if(!r.rowCount)return fail(res,404,'Track not found.');
 await audit(user,companyId,'track.archived','track',id);return json(res,200,{ok:true});
}
if(req.method==='GET'&&path==='/api/v1/admin/sources'){const r=await pool.query('SELECT * FROM information_sources WHERE company_id=$1 ORDER BY created_at DESC',[companyId]);return json(res,200,{sources:r.rows});}
 if(req.method==='POST'&&path==='/api/v1/admin/sources'){const d=await bodyJson(req),v=validateFeedUrl(d.feed_url);if(!text(d.name,120)||!v.valid)return fail(res,400,v.reason||'Source name required.');let r;try{r=await pool.query('INSERT INTO information_sources(company_id,name,feed_url,source_type,original_language) VALUES($1,$2,$3,$4,$5) RETURNING *',[companyId,text(d.name,120),v.url,d.source_type==='atom'?'atom':'rss',['tg','ru','en'].includes(d.original_language)?d.original_language:'en']);}catch(error){if(error.code==='23505')return fail(res,409,'This feed is already configured for this company.');throw error;}await audit(user,companyId,'source.created','source',r.rows[0].id);return json(res,201,{source:r.rows[0]});}
 if(req.method==='PATCH'&&pathSourceId){const id=pathSourceId,d=await bodyJson(req);if(typeof d.is_enabled!=='boolean')return fail(res,400,'is_enabled must be a boolean.');const r=await pool.query('UPDATE information_sources SET is_enabled=$1 WHERE id=$2 AND company_id=$3 RETURNING *',[d.is_enabled,id,companyId]);if(!r.rowCount)return fail(res,404,'Source not found.');await audit(user,companyId,'source.updated','source',id);return json(res,200,{source:r.rows[0]});}
 if(req.method==='GET'&&path==='/api/v1/admin/information'){const r=await pool.query('SELECT i.*,s.name AS source_name FROM information_items i LEFT JOIN information_sources s ON s.id=i.source_id WHERE i.company_id=$1 ORDER BY i.created_at DESC LIMIT 200',[companyId]);return json(res,200,{items:r.rows});}
 if(req.method==='PATCH'&&pathInformationId){const id=pathInformationId,d=await bodyJson(req),normalized=normalizeInformationTranslations(d);if(!normalized.valid)return fail(res,400,normalized.reason);Object.assign(d,normalized.values);if(!['approved','rejected','queued'].includes(d.status))return fail(res,400,'Invalid status.');if(d.status==='approved'){const old=await pool.query('SELECT * FROM information_items WHERE id=$1 AND company_id=$2',[id,companyId]);if(!old.rowCount)return fail(res,404,'Information item not found.');for(const l of ['tg','ru','en']){const title=d['title_'+l]??old.rows[0]['title_'+l],body=d['body_'+l]??old.rows[0]['body_'+l];if(!String(title||'').trim()||!String(body||'').trim())return fail(res,400,'Complete all three language versions before approval.');}}const r=await pool.query(`UPDATE information_items SET status=$1,audio_files=CASE WHEN $1='approved' THEN '{}'::jsonb ELSE audio_files END,tts_attempts=CASE WHEN $1='approved' THEN 0 ELSE tts_attempts END,tts_retry_at=CASE WHEN $1='approved' THEN NULL ELSE tts_retry_at END,tts_last_error=CASE WHEN $1='approved' THEN NULL ELSE tts_last_error END,title_tg=COALESCE($2,title_tg),body_tg=COALESCE($3,body_tg),title_ru=COALESCE($4,title_ru),body_ru=COALESCE($5,body_ru),title_en=COALESCE($6,title_en),body_en=COALESCE($7,body_en) WHERE id=$8 AND company_id=$9 RETURNING *`,[d.status,d.title_tg??null,d.body_tg??null,d.title_ru??null,d.body_ru??null,d.title_en??null,d.body_en??null,id,companyId]);if(!r.rowCount)return fail(res,404,'Information item not found.');await audit(user,companyId,'information.'+d.status,'information',id);return json(res,200,{item:r.rows[0]});}
 if(req.method==='GET'&&path==='/api/v1/admin/announcements'){const r=await pool.query('SELECT * FROM announcements WHERE company_id=$1 ORDER BY created_at DESC LIMIT 200',[companyId]);return json(res,200,{announcements:r.rows});}
 if(req.method==='POST'&&path==='/api/v1/admin/announcements'){const d=await bodyJson(req),scheduled=d.scheduled_at||null;if(scheduled&&!isValidIsoTimestamp(scheduled))return fail(res,400,'scheduled_at must be an ISO-8601 timestamp with timezone.');const r=await pool.query('INSERT INTO announcements(company_id,title_tg,body_tg,title_ru,body_ru,title_en,body_en,scheduled_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',[companyId,text(d.title_tg,300),text(d.body_tg,5000),text(d.title_ru,300),text(d.body_ru,5000),text(d.title_en,300),text(d.body_en,5000),scheduled]);await audit(user,companyId,'announcement.created','announcement',r.rows[0].id);return json(res,201,{announcement:r.rows[0]});}
 if(req.method==='PATCH'&&pathAnnouncementId){
  const id=pathAnnouncementId,d=await bodyJson(req),normalized=normalizeAnnouncementTranslations(d);
  if(!normalized.valid)return fail(res,400,normalized.reason);
  if(!['draft','approved','scheduled','cancelled','published'].includes(d.status))return fail(res,400,'Invalid announcement status.');
  const old=await pool.query('SELECT * FROM announcements WHERE id=$1 AND company_id=$2',[id,companyId]);
  if(!old.rowCount)return fail(res,404,'Announcement not found.');
  const hasTranslations=Object.keys(normalized.values).length>0;
  if(hasTranslations&&!['draft','cancelled'].includes(old.rows[0].status))return fail(res,409,'Only draft or cancelled announcements can be edited.');
  if(d.status==='draft'&&!['draft','cancelled'].includes(old.rows[0].status))return fail(res,409,'Only draft or cancelled announcements can be returned to draft.');
  const merged={...old.rows[0],...normalized.values};
  if(['approved','scheduled','published'].includes(d.status)&&!['tg','ru','en'].every(l=>String(merged['title_'+l]||'').trim()&&String(merged['body_'+l]||'').trim()))return fail(res,400,'Complete all three language versions before publication.');
  if(d.scheduled_at!==undefined&&d.scheduled_at!==null&&d.scheduled_at!==''&&!isValidIsoTimestamp(d.scheduled_at))return fail(res,400,'scheduled_at must be an ISO-8601 timestamp with timezone.');
  const finalSchedule=d.scheduled_at===undefined?old.rows[0].scheduled_at:(d.scheduled_at||null);
  if(d.status==='scheduled'&&(!finalSchedule||!Number.isFinite(new Date(finalSchedule).getTime())||new Date(finalSchedule)<=new Date()))return fail(res,400,'A future scheduled_at timestamp is required.');
  if(d.status==='published'&&finalSchedule&&new Date(finalSchedule)>new Date())return fail(res,409,'This announcement is scheduled for a future time.');
  const r=await pool.query(`UPDATE announcements SET status=$1,title_tg=COALESCE($2,title_tg),body_tg=COALESCE($3,body_tg),title_ru=COALESCE($4,title_ru),body_ru=COALESCE($5,body_ru),title_en=COALESCE($6,title_en),body_en=COALESCE($7,body_en),audio_files=CASE WHEN $8 OR $1 IN ('approved','scheduled') THEN '{}'::jsonb ELSE audio_files END,tts_attempts=CASE WHEN $8 OR $1 IN ('approved','scheduled') THEN 0 ELSE tts_attempts END,tts_retry_at=CASE WHEN $8 OR $1 IN ('approved','scheduled') THEN NULL ELSE tts_retry_at END,tts_last_error=CASE WHEN $8 OR $1 IN ('approved','scheduled') THEN NULL ELSE tts_last_error END,scheduled_at=CASE WHEN $9 THEN $10::timestamptz ELSE scheduled_at END WHERE id=$11 AND company_id=$12 RETURNING *`,[d.status,normalized.values.title_tg??null,normalized.values.body_tg??null,normalized.values.title_ru??null,normalized.values.body_ru??null,normalized.values.title_en??null,normalized.values.body_en??null,hasTranslations,d.scheduled_at!==undefined,d.scheduled_at||null,id,companyId]);
  await audit(user,companyId,'announcement.'+d.status,'announcement',id);
  return json(res,200,{announcement:r.rows[0]});
 }
 return fail(res,404,'API route not found.');
}
async function start(){if(JWT_SECRET.length<32)throw new Error('Set JWT_SECRET to a random value of at least 32 characters.');if(process.env.AUTO_MIGRATE!=='false')await migrateDatabase(pool,ROOT);await mkdir(MEDIA_DIR,{recursive:true});const server=createServer(async(req,res)=>{res.setHeader('x-frame-options','DENY');res.setHeader('referrer-policy','strict-origin-when-cross-origin');res.setHeader('x-content-type-options','nosniff');res.setHeader('content-security-policy',CONTENT_SECURITY_POLICY);res.setHeader('permissions-policy','camera=(), microphone=(), geolocation=()');const origin=req.headers.origin,allowed=(process.env.CORS_ORIGIN||'').split(',').map(x=>x.trim()).filter(Boolean);if(origin&&allowed.includes(origin)){res.setHeader('access-control-allow-origin',origin);res.setHeader('vary','Origin');}res.setHeader('access-control-allow-headers',CORS_ALLOWED_HEADERS);res.setHeader('access-control-allow-methods',CORS_ALLOWED_METHODS);if(req.method==='OPTIONS'){res.writeHead(204);return res.end();}try{await handle(req,res);}catch(e){console.error(e);if(!res.headersSent)fail(res,e.status||500,process.env.NODE_ENV==='production'&&!e.status?'Internal server error.':e.message);}});server.listen(PORT,'0.0.0.0',()=>console.log('WAYLINE RADIO listening on '+PORT));let stopping=false;const stop=()=>{if(stopping)return;stopping=true;closeHttpServer(server,{graceMs:5000}).then(()=>pool.end()).then(()=>process.exit(0)).catch(error=>{console.error('Graceful shutdown failed:',error);process.exit(1);});};process.on('SIGTERM',stop);process.on('SIGINT',stop);}
start().catch(e=>{console.error('Startup failed:',e);process.exit(1);});
,'i'));
 if(req.method==='GET'&&path==='/api/v1/health'){await pool.query('SELECT 1');let icecast='unavailable';try{const response=await fetch(ICECAST_URL+'/',{signal:AbortSignal.timeout(2500)});if(response.ok)icecast='connected';}catch{}return json(res,icecast==='connected'?200:503,{ok:icecast==='connected',service:'wayline-radio-api',database:'connected',streaming_engine:icecast});}
 if(req.method==='POST'&&path==='/api/v1/auth/login'){
  const ip=clientAddress(req,Number(process.env.TRUST_PROXY_HOPS||0)),now=Date.now(),limit=loginThrottle.check(ip,now);if(!limit.allowed){res.setHeader('retry-after',String(retryAfterSeconds(limit.retryAfterMs)));return fail(res,429,'Too many login attempts.');}
  const d=await readLoginBody(()=>bodyJson(req),loginThrottle,ip,now),email=text(d.email,254).toLowerCase(),password=String(d.password||'');if(!email||password.length<1||password.length>256){loginThrottle.recordFailure(ip,now);return fail(res,401,'Invalid email or password.');}const r=await pool.query('SELECT id,email,password_hash,role,is_active FROM users WHERE email=$1',[email]),u=r.rows[0],passwordValid=await verifyLoginPassword(password,u?.password_hash);
  if(!u||!u.is_active||!passwordValid){loginThrottle.recordFailure(ip,now);return fail(res,401,'Invalid email or password.');}
  loginThrottle.reset(ip);const requestedTtl=Number(process.env.TOKEN_TTL_SECONDS||43200),ttl=Number.isFinite(requestedTtl)?Math.min(86400,Math.max(900,Math.floor(requestedTtl))):43200,token=sign({sub:u.id,exp:Math.floor(Date.now()/1000)+ttl});
  const companies=u.role==='platform_admin'?await pool.query('SELECT id,name,slug,default_language FROM companies WHERE is_active=true ORDER BY name'):await pool.query('SELECT c.id,c.name,c.slug,c.default_language,m.role FROM company_memberships m JOIN companies c ON c.id=m.company_id WHERE m.user_id=$1 AND c.is_active=true ORDER BY c.name',[u.id]);
  return json(res,200,{token,expires_in:ttl,user:{id:u.id,email:u.email,role:u.role},companies:companies.rows});
 }
 if(req.method==='GET'&&path==='/api/v1/public/stations'){const r=await pool.query('SELECT s.name,s.slug,s.description,s.stream_url,c.name AS company_name,c.slug AS company_slug,c.default_language,c.enabled_languages FROM stations s JOIN companies c ON c.id=s.company_id WHERE s.is_active AND c.is_active ORDER BY c.name'),live=await liveMounts();return json(res,200,{stations:r.rows.map(s=>({...s,...streamStatus(s.stream_url,live.has(s.slug.toLowerCase())),stream_url:s.stream_url||('/stream/'+encodeURIComponent(s.slug))}))});}
 if(req.method==='GET'&&path==='/api/v1/public/announcements'){const companySlug=text(url.searchParams.get('company_slug'),80),requestedLimit=Number(url.searchParams.get('limit')||10),limit=Number.isFinite(requestedLimit)?Math.min(30,Math.max(1,Math.floor(requestedLimit))):10;const r=await pool.query("SELECT a.id,a.title_tg,a.body_tg,a.title_ru,a.body_ru,a.title_en,a.body_en,a.created_at,c.name AS company_name,c.slug AS company_slug FROM announcements a JOIN companies c ON c.id=a.company_id WHERE c.is_active AND a.status IN ('approved','scheduled','published') AND (a.scheduled_at IS NULL OR a.scheduled_at<=NOW()) AND ($2::text IS NULL OR c.slug=$2) ORDER BY COALESCE(a.scheduled_at,a.created_at) DESC LIMIT $1",[limit,companySlug||null]);return json(res,200,{announcements:r.rows});}
 if(req.method==='GET'&&path.startsWith('/api/v1/public/stations/')){const slug=path.split('/').pop(),r=await pool.query('SELECT s.name,s.slug,s.description,s.stream_url,c.name AS company_name,c.default_language,c.enabled_languages FROM stations s JOIN companies c ON c.id=s.company_id WHERE s.slug=$1 AND s.is_active AND c.is_active',[slug]);if(!r.rowCount)return fail(res,404,'Station not found.');const s=r.rows[0],live=await liveMounts();return json(res,200,{station:{...s,...streamStatus(s.stream_url,live.has(slug.toLowerCase())),stream_url:s.stream_url||('/stream/'+encodeURIComponent(slug))}});}
 const streamMatch=path.match(/^\/stream\/([a-z0-9][a-z0-9-]{0,79})$/i);if(req.method==='GET'&&streamMatch){const slug=streamMatch[1].toLowerCase(),station=await pool.query('SELECT 1 FROM stations s JOIN companies c ON c.id=s.company_id WHERE s.slug=$1 AND s.is_active AND c.is_active',[slug]);if(!station.rowCount)return fail(res,404,'Station not found.');const controller=new AbortController(),releaseClientAbort=abortOnClientDisconnect(req,res,controller),timer=setTimeout(()=>controller.abort(),7000);let upstream;try{upstream=await fetch(ICECAST_URL+'/'+encodeURIComponent(slug),{signal:controller.signal,headers:{'accept':'audio/mpeg'}});}catch{releaseClientAbort();if(req.aborted||res.destroyed)return;return fail(res,503,'Radio stream is offline. Add licensed tracks and wait for the broadcaster to connect.');}finally{clearTimeout(timer);}if(res.destroyed){releaseClientAbort();await cancelStreamResponseBody(upstream);return;}if(!upstream.ok||!upstream.body){releaseClientAbort();await cancelStreamResponseBody(upstream);return fail(res,503,'Radio stream is not broadcasting yet.');}res.writeHead(200,{'content-type':upstream.headers.get('content-type')||'audio/mpeg','cache-control':'no-store','icy-name':'WAYLINE RADIO','x-content-type-options':'nosniff'});const audioStream=Readable.fromWeb(upstream.body);res.on('close',()=>{if(!res.writableEnded)audioStream.destroy();});audioStream.on('error',()=>res.destroy()).pipe(res);return;}
 if(!path.startsWith('/api/v1/admin/'))return staticFile(req,res,path);
 let user,companyId,effectiveRole;try{user=await auth(req);const access=await tenant(req,user);companyId=access.id;effectiveRole=access.role;}catch(e){if(e.status)return fail(res,e.status,e.message);throw e;}if(!['GET','HEAD'].includes(req.method)&&!['platform_admin','company_admin','editor'].includes(effectiveRole))return fail(res,403,'Read-only role cannot modify company data.');
 if(req.method==='GET'&&path==='/api/v1/admin/companies'){const r=user.role==='platform_admin'?await pool.query('SELECT id,name,slug,default_language,enabled_languages,is_active FROM companies ORDER BY name'):await pool.query('SELECT c.id,c.name,c.slug,c.default_language,c.enabled_languages,c.is_active FROM companies c JOIN company_memberships m ON m.company_id=c.id WHERE m.user_id=$1 ORDER BY c.name',[user.id]);return json(res,200,{companies:r.rows});}
 if(req.method==='POST'&&path==='/api/v1/admin/companies'){if(user.role!=='platform_admin')return fail(res,403,'Platform administrator role required.');const d=await bodyJson(req),name=text(d.name,120);if(!name)return fail(res,400,'Company name required.');const slug=slugify(d.slug||name),client=await pool.connect();try{await client.query('BEGIN');const r=await client.query('INSERT INTO companies(name,slug,default_language) VALUES($1,$2,$3) RETURNING *',[name,slug,['tg','ru','en'].includes(d.default_language)?d.default_language:'en']);await client.query('INSERT INTO stations(company_id,name,slug) VALUES($1,$2,$3)',[r.rows[0].id,name+' Radio',slug+'-radio']);for(const category of ['Road & Travel','Country','Pop','Rock','Jazz','Classical','Electronic','Relax'])await client.query('INSERT INTO categories(company_id,name) VALUES($1,$2) ON CONFLICT(company_id,name) DO NOTHING',[r.rows[0].id,category]);await client.query('INSERT INTO audit_logs(user_id,company_id,action,entity_type,entity_id) VALUES($1,$2,$3,$4,$5)',[user.id,r.rows[0].id,'company.created','company',r.rows[0].id]);await client.query('COMMIT');return json(res,201,{company:r.rows[0]});}catch(error){await client.query('ROLLBACK').catch(()=>{});if(error.code==='23505')return fail(res,409,'A company or station with this slug already exists.');throw error;}finally{client.release();}}
 if(req.method==='GET'&&path==='/api/v1/admin/dashboard'){const q=await Promise.all([pool.query('SELECT count(*)::int n FROM tracks WHERE company_id=$1 AND is_active',[companyId]),pool.query('SELECT count(*)::int n FROM information_sources WHERE company_id=$1 AND is_enabled',[companyId]),pool.query("SELECT count(*)::int n FROM information_items WHERE company_id=$1 AND status='pending'",[companyId]),pool.query('SELECT * FROM stations WHERE company_id=$1',[companyId])]);return json(res,200,{tracks:q[0].rows[0].n,sources:q[1].rows[0].n,pending_information:q[2].rows[0].n,station:q[3].rows[0]||null});}
 if(req.method==='GET'&&path==='/api/v1/admin/stations'){const r=await pool.query('SELECT * FROM stations WHERE company_id=$1',[companyId]),live=await liveMounts();return json(res,200,{stations:r.rows.map(s=>({...s,...streamStatus(s.stream_url,live.has(s.slug.toLowerCase()))}))});}
 if(req.method==='PATCH'&&pathStationId){const id=pathStationId,d=await bodyJson(req),stationName=normalizeStationName(d.name),description=normalizeStationDescription(d.description);if(!stationName.valid)return fail(res,400,stationName.reason);if(!description.valid)return fail(res,400,description.reason);if(d.stream_url!==undefined&&d.stream_url!==null&&d.stream_url!==''){const stream=validateFeedUrl(d.stream_url);if(!stream.valid)return fail(res,400,'External stream must use a public HTTPS URL without credentials.');d.stream_url=stream.url;}if(d.is_active!==undefined&&typeof d.is_active!=='boolean')return fail(res,400,'is_active must be a boolean.');const r=await pool.query('UPDATE stations SET name=COALESCE($1,name),description=COALESCE($2,description),stream_url=CASE WHEN $3 THEN $4 ELSE stream_url END,is_active=COALESCE($5,is_active) WHERE id=$6 AND company_id=$7 RETURNING *',[stationName.value,description.value,d.stream_url!==undefined,d.stream_url===''?null:(d.stream_url?text(d.stream_url,1000):null),d.is_active??null,id,companyId]);if(!r.rowCount)return fail(res,404,'Station not found.');await audit(user,companyId,'station.updated','station',id);return json(res,200,{station:r.rows[0]});}
 if(req.method==='GET'&&path==='/api/v1/admin/tracks'){
 const r=await pool.query('SELECT t.*,c.name AS category_name,(t.license_verified AND t.commercial_allowed AND t.streaming_allowed AND (t.license_expires_at IS NULL OR t.license_expires_at>=CURRENT_DATE)) AS broadcast_eligible FROM tracks t LEFT JOIN categories c ON c.id=t.category_id WHERE t.company_id=$1 AND t.is_active ORDER BY t.created_at DESC',[companyId]);
 return json(res,200,{tracks:r.rows.map(t=>({...t,broadcast_eligible:canBroadcastTrack(t).allowed,has_audio_file:Boolean(t.audio_file_path)}))});
}
if(req.method==='PATCH'&&pathTrackId){
 const id=path.split('/').pop(),d=await bodyJson(req),normalized=normalizeTrackUpdate(d);
 if(!normalized.valid)return fail(res,400,normalized.reason);
 const existing=await pool.query('SELECT id FROM tracks WHERE id=$1 AND company_id=$2 AND is_active=true',[id,companyId]);
 if(!existing.rowCount)return fail(res,404,'Track not found.');
 const updates={...normalized.values};
 if(Object.prototype.hasOwnProperty.call(updates,'category')){
  const categoryName=updates.category;delete updates.category;
  if(categoryName){
   const category=await pool.query('INSERT INTO categories(company_id,name) VALUES($1,$2) ON CONFLICT(company_id,name) DO UPDATE SET name=EXCLUDED.name RETURNING id',[companyId,categoryName]);
   updates.category_id=category.rows[0].id;
  }else updates.category_id=null;
 }
 const columns={title:'title',artist:'artist',composer:'composer',album:'album',audio_url:'audio_url',license_type:'license_type',license_source:'license_source',license_proof_url:'license_proof_url',license_expires_at:'license_expires_at',rights_holder:'rights_holder',commercial_allowed:'commercial_allowed',streaming_allowed:'streaming_allowed',license_verified:'license_verified',category_id:'category_id'};
 const params=[],assignments=[];
 for(const [key,value] of Object.entries(updates)){
  const column=columns[key];if(!column)continue;
  params.push(value);assignments.push(column+'=$'+params.length);
 }
 if(!assignments.length)return fail(res,400,'No supported track fields were supplied.');
 params.push(id);const idParam=params.length;params.push(companyId);const companyParam=params.length;
 const updated=await pool.query('UPDATE tracks SET '+assignments.join(',')+' WHERE id=$'+idParam+' AND company_id=$'+companyParam+' AND is_active=true RETURNING *',params);
 if(!updated.rowCount)return fail(res,404,'Track not found.');
 await audit(user,companyId,'track.updated','track',id);
 const policy=canBroadcastTrack(updated.rows[0]);
 return json(res,200,{track:updated.rows[0],broadcast_eligible:policy.allowed,policy_reason:policy.reason});
}
if(req.method==='POST'&&path==='/api/v1/admin/tracks'){
 const d=await bodyJson(req),expiry=d.license_expires_at??null,licenseProof=text(d.license_proof_url,1000),audioUrl=text(d.audio_url,1000);
 if(expiry!==null&&expiry!==''&&!isValidDateOnly(expiry))return fail(res,400,'License expiry must be a real calendar date in YYYY-MM-DD format.');
 if(!text(d.title,200)||!text(d.artist,200)||!text(d.license_type,80))return fail(res,400,'Title, artist and license type are required.');
 if(licenseProof&&!isSafeHttpsUrl(licenseProof))return fail(res,400,'License proof URL must use HTTPS and must not contain credentials.');
 if(audioUrl&&!isSafeHttpUrl(audioUrl))return fail(res,400,'Reference audio URL must use HTTP(S) and must not contain credentials.');
 if(d.category!==undefined&&d.category!==null&&typeof d.category!=='string')return fail(res,400,'Category must be text.');
 const categoryName=text(d.category,80),category=categoryName&&categoryName.toLowerCase()!=='uncategorized'?await pool.query('INSERT INTO categories(company_id,name) VALUES($1,$2) ON CONFLICT(company_id,name) DO UPDATE SET name=EXCLUDED.name RETURNING id',[companyId,categoryName]):{rows:[]};
 const r=await pool.query('INSERT INTO tracks(company_id,category_id,title,artist,composer,album,audio_url,license_type,license_source,license_proof_url,license_expires_at,rights_holder,commercial_allowed,streaming_allowed,license_verified) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *',[companyId,category.rows[0]?.id||null,text(d.title,200),text(d.artist,200),text(d.composer,200),text(d.album,200),audioUrl||null,text(d.license_type,80),text(d.license_source,500),licenseProof,(expiry||null),text(d.rights_holder,200),d.commercial_allowed===true,d.streaming_allowed===true,d.license_verified===true]);
 const policy=canBroadcastTrack(r.rows[0]);await audit(user,companyId,'track.created','track',r.rows[0].id);
 return json(res,201,{track:r.rows[0],broadcast_eligible:policy.allowed,policy_reason:policy.reason});
}
if(req.method==='POST'&&pathTrackAudioId){
 const id=pathTrackAudioId,existing=await pool.query('SELECT audio_file_path FROM tracks WHERE id=$1 AND company_id=$2 AND is_active=true',[id,companyId]);
 if(!existing.rowCount)return fail(res,404,'Track not found.');
 let upload;try{upload=await storeAudio(req,MEDIA_DIR);}catch(error){return fail(res,error.status||400,error.status?error.message:'Audio upload failed.');}
 let updated;try{
  updated=await pool.query('UPDATE tracks SET audio_file_path=$1,audio_mime_type=$2,audio_file_size=$3,audio_url=NULL WHERE id=$4 AND company_id=$5 RETURNING *',[upload.path,upload.mime,upload.size,id,companyId]);
  if(!updated.rowCount)throw Object.assign(new Error('Track not found.'),{status:404});
 }catch(error){await rm(upload.file,{force:true}).catch(()=>{});throw error;}
 await audit(user,companyId,'track.audio_uploaded','track',id);
 if(existing.rows[0].audio_file_path&&existing.rows[0].audio_file_path!==upload.path){const old=resolve(MEDIA_DIR,existing.rows[0].audio_file_path);if(old.startsWith(MEDIA_DIR+sep))await rm(old,{force:true}).catch(()=>{});}
 return json(res,200,{track:{...updated.rows[0],has_audio_file:true},broadcast_eligible:canBroadcastTrack(updated.rows[0]).allowed});
}
if(req.method==='DELETE'&&pathTrackId){
 const id=pathTrackId,r=await pool.query('UPDATE tracks SET is_active=false WHERE id=$1 AND company_id=$2 RETURNING id',[id,companyId]);
 if(!r.rowCount)return fail(res,404,'Track not found.');
 await audit(user,companyId,'track.archived','track',id);return json(res,200,{ok:true});
}
if(req.method==='GET'&&path==='/api/v1/admin/sources'){const r=await pool.query('SELECT * FROM information_sources WHERE company_id=$1 ORDER BY created_at DESC',[companyId]);return json(res,200,{sources:r.rows});}
 if(req.method==='POST'&&path==='/api/v1/admin/sources'){const d=await bodyJson(req),v=validateFeedUrl(d.feed_url);if(!text(d.name,120)||!v.valid)return fail(res,400,v.reason||'Source name required.');let r;try{r=await pool.query('INSERT INTO information_sources(company_id,name,feed_url,source_type,original_language) VALUES($1,$2,$3,$4,$5) RETURNING *',[companyId,text(d.name,120),v.url,d.source_type==='atom'?'atom':'rss',['tg','ru','en'].includes(d.original_language)?d.original_language:'en']);}catch(error){if(error.code==='23505')return fail(res,409,'This feed is already configured for this company.');throw error;}await audit(user,companyId,'source.created','source',r.rows[0].id);return json(res,201,{source:r.rows[0]});}
 if(req.method==='PATCH'&&pathSourceId){const id=pathSourceId,d=await bodyJson(req);if(typeof d.is_enabled!=='boolean')return fail(res,400,'is_enabled must be a boolean.');const r=await pool.query('UPDATE information_sources SET is_enabled=$1 WHERE id=$2 AND company_id=$3 RETURNING *',[d.is_enabled,id,companyId]);if(!r.rowCount)return fail(res,404,'Source not found.');await audit(user,companyId,'source.updated','source',id);return json(res,200,{source:r.rows[0]});}
 if(req.method==='GET'&&path==='/api/v1/admin/information'){const r=await pool.query('SELECT i.*,s.name AS source_name FROM information_items i LEFT JOIN information_sources s ON s.id=i.source_id WHERE i.company_id=$1 ORDER BY i.created_at DESC LIMIT 200',[companyId]);return json(res,200,{items:r.rows});}
 if(req.method==='PATCH'&&pathInformationId){const id=pathInformationId,d=await bodyJson(req),normalized=normalizeInformationTranslations(d);if(!normalized.valid)return fail(res,400,normalized.reason);Object.assign(d,normalized.values);if(!['approved','rejected','queued'].includes(d.status))return fail(res,400,'Invalid status.');if(d.status==='approved'){const old=await pool.query('SELECT * FROM information_items WHERE id=$1 AND company_id=$2',[id,companyId]);if(!old.rowCount)return fail(res,404,'Information item not found.');for(const l of ['tg','ru','en']){const title=d['title_'+l]??old.rows[0]['title_'+l],body=d['body_'+l]??old.rows[0]['body_'+l];if(!String(title||'').trim()||!String(body||'').trim())return fail(res,400,'Complete all three language versions before approval.');}}const r=await pool.query(`UPDATE information_items SET status=$1,audio_files=CASE WHEN $1='approved' THEN '{}'::jsonb ELSE audio_files END,tts_attempts=CASE WHEN $1='approved' THEN 0 ELSE tts_attempts END,tts_retry_at=CASE WHEN $1='approved' THEN NULL ELSE tts_retry_at END,tts_last_error=CASE WHEN $1='approved' THEN NULL ELSE tts_last_error END,title_tg=COALESCE($2,title_tg),body_tg=COALESCE($3,body_tg),title_ru=COALESCE($4,title_ru),body_ru=COALESCE($5,body_ru),title_en=COALESCE($6,title_en),body_en=COALESCE($7,body_en) WHERE id=$8 AND company_id=$9 RETURNING *`,[d.status,d.title_tg??null,d.body_tg??null,d.title_ru??null,d.body_ru??null,d.title_en??null,d.body_en??null,id,companyId]);if(!r.rowCount)return fail(res,404,'Information item not found.');await audit(user,companyId,'information.'+d.status,'information',id);return json(res,200,{item:r.rows[0]});}
 if(req.method==='GET'&&path==='/api/v1/admin/announcements'){const r=await pool.query('SELECT * FROM announcements WHERE company_id=$1 ORDER BY created_at DESC LIMIT 200',[companyId]);return json(res,200,{announcements:r.rows});}
 if(req.method==='POST'&&path==='/api/v1/admin/announcements'){const d=await bodyJson(req),scheduled=d.scheduled_at||null;if(scheduled&&!isValidIsoTimestamp(scheduled))return fail(res,400,'scheduled_at must be an ISO-8601 timestamp with timezone.');const r=await pool.query('INSERT INTO announcements(company_id,title_tg,body_tg,title_ru,body_ru,title_en,body_en,scheduled_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',[companyId,text(d.title_tg,300),text(d.body_tg,5000),text(d.title_ru,300),text(d.body_ru,5000),text(d.title_en,300),text(d.body_en,5000),scheduled]);await audit(user,companyId,'announcement.created','announcement',r.rows[0].id);return json(res,201,{announcement:r.rows[0]});}
 if(req.method==='PATCH'&&pathAnnouncementId){
  const id=pathAnnouncementId,d=await bodyJson(req),normalized=normalizeAnnouncementTranslations(d);
  if(!normalized.valid)return fail(res,400,normalized.reason);
  if(!['draft','approved','scheduled','cancelled','published'].includes(d.status))return fail(res,400,'Invalid announcement status.');
  const old=await pool.query('SELECT * FROM announcements WHERE id=$1 AND company_id=$2',[id,companyId]);
  if(!old.rowCount)return fail(res,404,'Announcement not found.');
  const hasTranslations=Object.keys(normalized.values).length>0;
  if(hasTranslations&&!['draft','cancelled'].includes(old.rows[0].status))return fail(res,409,'Only draft or cancelled announcements can be edited.');
  if(d.status==='draft'&&!['draft','cancelled'].includes(old.rows[0].status))return fail(res,409,'Only draft or cancelled announcements can be returned to draft.');
  const merged={...old.rows[0],...normalized.values};
  if(['approved','scheduled','published'].includes(d.status)&&!['tg','ru','en'].every(l=>String(merged['title_'+l]||'').trim()&&String(merged['body_'+l]||'').trim()))return fail(res,400,'Complete all three language versions before publication.');
  if(d.scheduled_at!==undefined&&d.scheduled_at!==null&&d.scheduled_at!==''&&!isValidIsoTimestamp(d.scheduled_at))return fail(res,400,'scheduled_at must be an ISO-8601 timestamp with timezone.');
  const finalSchedule=d.scheduled_at===undefined?old.rows[0].scheduled_at:(d.scheduled_at||null);
  if(d.status==='scheduled'&&(!finalSchedule||!Number.isFinite(new Date(finalSchedule).getTime())||new Date(finalSchedule)<=new Date()))return fail(res,400,'A future scheduled_at timestamp is required.');
  if(d.status==='published'&&finalSchedule&&new Date(finalSchedule)>new Date())return fail(res,409,'This announcement is scheduled for a future time.');
  const r=await pool.query(`UPDATE announcements SET status=$1,title_tg=COALESCE($2,title_tg),body_tg=COALESCE($3,body_tg),title_ru=COALESCE($4,title_ru),body_ru=COALESCE($5,body_ru),title_en=COALESCE($6,title_en),body_en=COALESCE($7,body_en),audio_files=CASE WHEN $8 OR $1 IN ('approved','scheduled') THEN '{}'::jsonb ELSE audio_files END,tts_attempts=CASE WHEN $8 OR $1 IN ('approved','scheduled') THEN 0 ELSE tts_attempts END,tts_retry_at=CASE WHEN $8 OR $1 IN ('approved','scheduled') THEN NULL ELSE tts_retry_at END,tts_last_error=CASE WHEN $8 OR $1 IN ('approved','scheduled') THEN NULL ELSE tts_last_error END,scheduled_at=CASE WHEN $9 THEN $10::timestamptz ELSE scheduled_at END WHERE id=$11 AND company_id=$12 RETURNING *`,[d.status,normalized.values.title_tg??null,normalized.values.body_tg??null,normalized.values.title_ru??null,normalized.values.body_ru??null,normalized.values.title_en??null,normalized.values.body_en??null,hasTranslations,d.scheduled_at!==undefined,d.scheduled_at||null,id,companyId]);
  await audit(user,companyId,'announcement.'+d.status,'announcement',id);
  return json(res,200,{announcement:r.rows[0]});
 }
 return fail(res,404,'API route not found.');
}
async function start(){if(JWT_SECRET.length<32)throw new Error('Set JWT_SECRET to a random value of at least 32 characters.');if(process.env.AUTO_MIGRATE!=='false')await migrateDatabase(pool,ROOT);await mkdir(MEDIA_DIR,{recursive:true});const server=createServer(async(req,res)=>{res.setHeader('x-frame-options','DENY');res.setHeader('referrer-policy','strict-origin-when-cross-origin');res.setHeader('x-content-type-options','nosniff');res.setHeader('content-security-policy',CONTENT_SECURITY_POLICY);res.setHeader('permissions-policy','camera=(), microphone=(), geolocation=()');const origin=req.headers.origin,allowed=(process.env.CORS_ORIGIN||'').split(',').map(x=>x.trim()).filter(Boolean);if(origin&&allowed.includes(origin)){res.setHeader('access-control-allow-origin',origin);res.setHeader('vary','Origin');}res.setHeader('access-control-allow-headers',CORS_ALLOWED_HEADERS);res.setHeader('access-control-allow-methods',CORS_ALLOWED_METHODS);if(req.method==='OPTIONS'){res.writeHead(204);return res.end();}try{await handle(req,res);}catch(e){console.error(e);if(!res.headersSent)fail(res,e.status||500,process.env.NODE_ENV==='production'&&!e.status?'Internal server error.':e.message);}});server.listen(PORT,'0.0.0.0',()=>console.log('WAYLINE RADIO listening on '+PORT));let stopping=false;const stop=()=>{if(stopping)return;stopping=true;closeHttpServer(server,{graceMs:5000}).then(()=>pool.end()).then(()=>process.exit(0)).catch(error=>{console.error('Graceful shutdown failed:',error);process.exit(1);});};process.on('SIGTERM',stop);process.on('SIGINT',stop);}
start().catch(e=>{console.error('Startup failed:',e);process.exit(1);});
