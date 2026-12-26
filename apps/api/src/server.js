import { createServer } from 'node:http';
import { createListenerTracker } from './listener-tracker.js';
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
import { hashPassword, verifyLoginPassword, verifyPassword } from './password.js';
import { createInvitationToken, hashInvitationToken, normalizeInvitationEmail, normalizeInvitationRole, MAX_PENDING_INVITATIONS } from './invitation-policy.js';
import { retryTtsRecord } from './tts-retry.js';
import { parseAuditPagination } from './audit-pagination.js';
import { CORS_ALLOWED_HEADERS, CORS_ALLOWED_METHODS, CORS_EXPOSED_HEADERS, CONTENT_SECURITY_POLICY } from './http-policy.js';
import { streamStatus, cancelStreamResponseBody, abortOnClientDisconnect } from './stream-policy.js';
import { closeHttpServer } from './shutdown.js';
import { signSession, verifySession } from './session.js';
import { slugify } from './slug.js';
import { isUuid, uuidPathSegment } from './identifier-policy.js';
import { resolveAnnouncementAudioFile } from './announcement-audio.js';
import { parseSingleByteRange } from './audio-range.js';
import { createLiveMountCache } from './live-mount-cache.js';
import { apiErrorResponse } from './api-error-policy.js';
import { loadStaticShellGraph, retainedShellDirectories } from './static-shell-graph.js';

const ROOT=resolve(fileURLToPath(new URL('../../../',import.meta.url)));
const WEB=resolve(ROOT,'apps/web');
let shellGraph=null;
const MEDIA_DIR=resolve(process.env.MEDIA_DIR||resolve(ROOT,'storage/wayline-media'));
const TTS_OUTPUT_DIR=resolve(process.env.TTS_OUTPUT_DIR||resolve(ROOT,'storage/wayline-tts'));
const ICECAST_URL=(process.env.ICECAST_INTERNAL_URL||'http://icecast:8000').replace(/\/$/,'');
const PORT=Number(process.env.PORT||8080);
const JWT_SECRET=process.env.JWT_SECRET||'';
const pool=new Pool({ connectionTimeoutMillis: 5000, idleTimeoutMillis: 30000, statement_timeout: 30000,connectionString:process.env.DATABASE_URL,ssl:process.env.PGSSLMODE==='require'?{rejectUnauthorized:true}:undefined,max:12});
pool.on('error', error => console.error('Unexpected idle PostgreSQL client error:', error));
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.png':'image/png','.ico':'image/x-icon'};
const loginThrottle=new LoginThrottle();
const activeListeners=createListenerTracker();
const activeListenerSessions=new Set();
let listenerHeartbeatTimer=null;
function ensureListenerHeartbeat(){
 if(listenerHeartbeatTimer)return;
 listenerHeartbeatTimer=setInterval(()=>{
  const ids=[...activeListenerSessions];
  if(!ids.length){clearInterval(listenerHeartbeatTimer);listenerHeartbeatTimer=null;return;}
  pool.query('UPDATE station_listen_sessions SET last_seen_at=NOW() WHERE id=ANY($1::uuid[]) AND ended_at IS NULL',[ids])
   .catch(error=>console.error('Unable to refresh listener session heartbeat:',error.message));
 },5*60*1000);
 listenerHeartbeatTimer.unref?.();
}
async function loadLiveMounts(){
 const response=await fetch(ICECAST_URL+'/status-json.xsl',{signal:AbortSignal.timeout(2500)});
 if(!response.ok){await cancelStreamResponseBody(response);throw new Error('Icecast status endpoint returned HTTP '+response.status);}
 const data=await response.json(),source=data?.icestats?.source,list=Array.isArray(source)?source:(source?[source]:[]);
 return new Set(list.map(item=>{try{const listenUrl=item.listenurl||item.mount||'';return listenUrl.startsWith('/')?listenUrl.slice(1).toLowerCase():new URL(listenUrl).pathname.replace(/^\/+|\/+$/g,'').toLowerCase();}catch{return'';}}).filter(Boolean));
}
const liveMounts=createLiveMountCache(loadLiveMounts,{ttlMs:3000});
function json(res,status,data){res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(JSON.stringify(data));}
function publicStationsJson(res,data){
 const payload=JSON.stringify(data);
 const headers={'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'};
 if(shellGraph?.stationLinkEntry)headers['X-Wayline-Station-Link-Entry']=shellGraph.stationLinkEntry;
 res.writeHead(200,headers);res.end(payload);
}
function fail(res,status,message){json(res,status,{error:message});}
function sign(payload){return signSession(payload,JWT_SECRET);}
function verify(token){return verifySession(token,JWT_SECRET);}

async function bodyJson(req){const chunks=[];let bytes=0;for await(const chunk of req){bytes+=chunk.length;if(bytes>1_000_000)throw Object.assign(new Error('Request body too large.'),{status:413});chunks.push(chunk);}if(!bytes)return{};try{const value=JSON.parse(Buffer.concat(chunks,bytes).toString('utf8'));if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Expected a JSON object.');return value;}catch{throw Object.assign(new Error('Invalid JSON object.'),{status:400});}}
const text=(v,n=5000)=>String(v??'').trim().slice(0,n);
async function auth(req){const claims=verify(req.headers.authorization?.replace(/^Bearer\s+/i,''));if(!isUuid(claims.sub))throw Object.assign(new Error('Invalid session.'),{status:401});const r=await pool.query('SELECT id,email,role,is_active FROM users WHERE id=$1',[claims.sub]);if(!r.rowCount||!r.rows[0].is_active)throw Object.assign(new Error('Account is disabled.'),{status:401});return r.rows[0];}
async function tenant(req,user){const url=new URL(req.url,'http://local'),id=String(req.headers['x-company-id']||url.searchParams.get('company_id')||'');if(!id)throw Object.assign(new Error('Select a company with X-Company-ID.'),{status:400});if(!isUuid(id))throw Object.assign(new Error('Company ID must be a valid UUID.'),{status:400});if(user.role==='platform_admin'){const r=await pool.query('SELECT 1 FROM companies WHERE id=$1 AND is_active=true',[id]);if(!r.rowCount)throw Object.assign(new Error('Company not found.'),{status:404});return{id,role:'platform_admin'};}const r=await pool.query('SELECT m.role FROM company_memberships m JOIN companies c ON c.id=m.company_id WHERE m.user_id=$1 AND m.company_id=$2 AND c.is_active=true',[user.id,id]);if(!r.rowCount)throw Object.assign(new Error('Company access denied.'),{status:403});return{id,role:r.rows[0].role};}
async function audit(user,companyId,action,type,id=null){await pool.query('INSERT INTO audit_logs(user_id,company_id,action,entity_type,entity_id) VALUES($1,$2,$3,$4,$5)',[user.id,companyId,action,type,id]);}
async function staticFile(req,res,path){
 if(shellGraph?.respond(req,res,path))return;
 if(!['GET','HEAD'].includes(req.method)){res.setHeader('allow','GET, HEAD');return fail(res,405,'Method not allowed.');}
 const rel=path==='/'?'index.html':path==='/admin'||path==='/admin/'?'admin.html':path==='/invite'||path==='/invite/'?'invite.html':path.replace(/^[/]+/,''),target=resolve(WEB,rel);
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
  const pathInformationRetryId=uuidPathSegment(path,'/api/v1/admin/information/','/retry-tts');
 const pathAnnouncementId=uuidPathSegment(path,'/api/v1/admin/announcements/');
  const pathAnnouncementRetryId=uuidPathSegment(path,'/api/v1/admin/announcements/','/retry-tts');
 const pathInvitationId=uuidPathSegment(path,'/api/v1/admin/invitations/');
 const pathMemberId=uuidPathSegment(path,'/api/v1/admin/members/');
 const publicAnnouncementAudioMatch=path.match(new RegExp('^/api/v1/public/announcements/([0-9a-f-]{36})/audio/(tg|ru|en)$','i'));
 if(req.method==='GET'&&path==='/api/v1/health'){
  await pool.query('SELECT 1');
  let icecast='unavailable';
  try{const response=await fetch(ICECAST_URL+'/',{signal:AbortSignal.timeout(2500)});if(response.ok)icecast='connected';await cancelStreamResponseBody(response);}catch{}
  const workers={collector:{status:'missing',last_seen_at:null,age_seconds:null},broadcaster:{status:'missing',last_seen_at:null,age_seconds:null}};
  try{
   const heartbeatRows=await pool.query("SELECT worker_name,last_seen_at,GREATEST(0,FLOOR(EXTRACT(EPOCH FROM (NOW()-last_seen_at))))::int AS age_seconds FROM worker_heartbeats WHERE worker_name=ANY($1::text[])",[['collector','broadcaster']]);
   for(const row of heartbeatRows.rows){
    if(!Object.hasOwn(workers,row.worker_name))continue;
    const age=Number(row.age_seconds);
    workers[row.worker_name]={status:Number.isFinite(age)&&age<=90?'healthy':'stale',last_seen_at:row.last_seen_at,age_seconds:Number.isFinite(age)?age:null};
   }
  }catch(error){
   workers.collector={status:'unknown',last_seen_at:null,age_seconds:null};
   workers.broadcaster={status:'unknown',last_seen_at:null,age_seconds:null};
  }
  const workers_ready=workers.collector.status==='healthy'&&workers.broadcaster.status==='healthy';
  return json(res,200,{ok:true,service:'wayline-radio-api',database:'connected',streaming_engine:icecast,streaming_ready:icecast==='connected',workers,workers_ready});
 }
 if(req.method==='POST'&&path==='/api/v1/auth/login'){
  const ip=clientAddress(req,Number(process.env.TRUST_PROXY_HOPS||0)),now=Date.now(),limit=loginThrottle.check(ip,now);if(!limit.allowed){res.setHeader('retry-after',String(retryAfterSeconds(limit.retryAfterMs)));return fail(res,429,'Too many login attempts.');}
  const d=await readLoginBody(()=>bodyJson(req),loginThrottle,ip,now),email=text(d.email,254).toLowerCase(),password=String(d.password||'');if(!email||password.length<1||password.length>256){loginThrottle.recordFailure(ip,now);return fail(res,401,'Invalid email or password.');}const r=await pool.query('SELECT id,email,password_hash,role,is_active FROM users WHERE email=$1',[email]),u=r.rows[0],passwordValid=await verifyLoginPassword(password,u?.password_hash);
  if(!u||!u.is_active||!passwordValid){loginThrottle.recordFailure(ip,now);return fail(res,401,'Invalid email or password.');}
  loginThrottle.reset(ip);const requestedTtl=Number(process.env.TOKEN_TTL_SECONDS||43200),ttl=Number.isFinite(requestedTtl)?Math.min(86400,Math.max(900,Math.floor(requestedTtl))):43200,token=sign({sub:u.id,exp:Math.floor(Date.now()/1000)+ttl});
  const companies=u.role==='platform_admin'?await pool.query('SELECT id,name,slug,default_language FROM companies WHERE is_active=true ORDER BY name'):await pool.query('SELECT c.id,c.name,c.slug,c.default_language,m.role FROM company_memberships m JOIN companies c ON c.id=m.company_id WHERE m.user_id=$1 AND c.is_active=true ORDER BY c.name',[u.id]);
  return json(res,200,{token,expires_in:ttl,user:{id:u.id,email:u.email,role:u.role},companies:companies.rows});
 }
 if(req.method==='POST'&&path==='/api/v1/auth/accept-invitation'){
  const d=await bodyJson(req),tokenHash=hashInvitationToken(d.token),password=String(d.password||'');
  if(!tokenHash)return fail(res,400,'A valid invitation token is required.');
  if(password.length>256)return fail(res,400,'Password is too long.');
  const client=await pool.connect();
  try{
   await client.query('BEGIN');
   const found=await client.query("SELECT i.*,c.name AS company_name,c.is_active AS company_active FROM company_invitations i JOIN companies c ON c.id=i.company_id WHERE i.token_hash=$1 FOR UPDATE OF i",[tokenHash]);
   if(!found.rowCount){await client.query('ROLLBACK');return fail(res,404,'Invitation not found.');}
   const invitation=found.rows[0];
   if(invitation.revoked_at){await client.query('ROLLBACK');return fail(res,410,'This invitation has been revoked.');}
   if(invitation.accepted_at){await client.query('ROLLBACK');return fail(res,409,'This invitation has already been used.');}
   if(new Date(invitation.expires_at).getTime()<=Date.now()||!invitation.company_active){await client.query("UPDATE company_invitations SET revoked_at=NOW() WHERE id=$1 AND revoked_at IS NULL",[invitation.id]);await client.query('COMMIT');return fail(res,410,'This invitation has expired or its company is inactive.');}
   const existing=await client.query('SELECT id,password_hash,is_active FROM users WHERE lower(email)=$1 FOR UPDATE',[invitation.email]);
   let userId;
   if(existing.rowCount){
    const account=existing.rows[0];
    if(!account.is_active){await client.query('ROLLBACK');return fail(res,403,'This account is disabled.');}
    if(!password||!await verifyPassword(password,account.password_hash)){await client.query('ROLLBACK');return fail(res,401,'The existing account password is incorrect.');}
    userId=account.id;
   }else{
    if(password.length<12){await client.query('ROLLBACK');return fail(res,400,'New account passwords must contain at least 12 characters.');}
    const created=await client.query('INSERT INTO users(email,password_hash,role) VALUES($1,$2,$3) RETURNING id',[invitation.email,hashPassword(password),invitation.role]);
    userId=created.rows[0].id;
   }
   const membership=await client.query('SELECT 1 FROM company_memberships WHERE user_id=$1 AND company_id=$2',[userId,invitation.company_id]);
   if(membership.rowCount){await client.query('ROLLBACK');return fail(res,409,'This account already belongs to the invited company.');}
   await client.query('INSERT INTO company_memberships(user_id,company_id,role) VALUES($1,$2,$3)',[userId,invitation.company_id,invitation.role]);
   const accepted=await client.query('UPDATE company_invitations SET accepted_at=NOW() WHERE id=$1 AND accepted_at IS NULL AND revoked_at IS NULL RETURNING id',[invitation.id]);
   if(!accepted.rowCount){await client.query('ROLLBACK');return fail(res,409,'This invitation is no longer available.');}
   await client.query("INSERT INTO audit_logs(user_id,company_id,action,entity_type,entity_id) VALUES($1,$2,'invitation.accepted','invitation',$3)",[userId,invitation.company_id,invitation.id]);
   await client.query('COMMIT');
   return json(res,201,{ok:true,company_name:invitation.company_name,role:invitation.role});
  }catch(error){
   await client.query('ROLLBACK').catch(()=>{});
   if(error.code==='23505')return fail(res,409,'An account or membership with this email already exists.');
   throw error;
  }finally{client.release();}
 }
 if(req.method==='GET'&&path==='/api/v1/public/stations'){const r=await pool.query('SELECT s.name,s.slug,s.description,s.stream_url,c.name AS company_name,c.slug AS company_slug,c.default_language,c.enabled_languages FROM stations s JOIN companies c ON c.id=s.company_id WHERE s.is_active AND c.is_active ORDER BY c.name'),live=await liveMounts();return publicStationsJson(res,{stations:r.rows.map(s=>({...s,...streamStatus(s.stream_url,live.has(s.slug.toLowerCase())),stream_url:s.stream_url||('/stream/'+encodeURIComponent(s.slug))}))});}
 if(req.method==='GET'&&path==='/api/v1/public/announcements'){const companySlug=text(url.searchParams.get('company_slug'),80),requestedLimit=Number(url.searchParams.get('limit')||10),limit=Number.isFinite(requestedLimit)?Math.min(30,Math.max(1,Math.floor(requestedLimit))):10;const r=await pool.query("SELECT a.id,a.title_tg,a.body_tg,a.title_ru,a.body_ru,a.title_en,a.body_en,a.priority,a.expires_at,a.audio_files,a.created_at,a.scheduled_at,a.published_at,c.name AS company_name,c.slug AS company_slug FROM announcements a JOIN companies c ON c.id=a.company_id WHERE c.is_active AND a.status IN ('approved','scheduled','published') AND (a.scheduled_at IS NULL OR a.scheduled_at<=NOW()) AND (a.expires_at IS NULL OR a.expires_at>NOW()) AND ($2::text IS NULL OR c.slug=$2) ORDER BY a.priority DESC,COALESCE(a.scheduled_at,a.published_at,a.created_at) ASC LIMIT $1",[limit,companySlug||null]);return json(res,200,{announcements:r.rows.map(a=>{const{audio_files,...announcement}=a;return{...announcement,audio_languages:['tg','ru','en'].filter(language=>typeof audio_files?.[language]==='string')};})});}
 if(['GET','HEAD'].includes(req.method)&&publicAnnouncementAudioMatch&&isUuid(publicAnnouncementAudioMatch[1])){
  const id=publicAnnouncementAudioMatch[1].toLowerCase(),language=publicAnnouncementAudioMatch[2].toLowerCase();
  const result=await pool.query("SELECT a.id,a.audio_files,c.slug AS company_slug FROM announcements a JOIN companies c ON c.id=a.company_id WHERE a.id=$1 AND c.is_active AND a.status IN ('approved','scheduled','published') AND (a.scheduled_at IS NULL OR a.scheduled_at<=NOW()) AND (a.expires_at IS NULL OR a.expires_at>NOW())",[id]);
  if(!result.rowCount)return fail(res,404,'Announcement audio not found.');
  const resolvedAudio=await resolveAnnouncementAudioFile(result.rows[0],language,TTS_OUTPUT_DIR);
  if(!resolvedAudio)return fail(res,404,'Announcement audio not found.');
  const {file,info}=resolvedAudio;
  const range=parseSingleByteRange(req.headers.range,info.size);
  if(range?.unsatisfiable){
   res.writeHead(416,{'content-range':'bytes */'+info.size,'accept-ranges':'bytes','cache-control':'no-store','x-content-type-options':'nosniff'});
   return res.end();
  }
  const start=range?.start??0,end=range?.end??info.size-1;
  const headers={'content-type':'audio/mpeg','content-length':String(end-start+1),'content-disposition':'inline; filename="announcement-'+id+'-'+language+'.mp3"','cache-control':'no-store','accept-ranges':'bytes','x-content-type-options':'nosniff'};
  if(range)headers['content-range']='bytes '+start+'-'+end+'/'+info.size;
  res.writeHead(range?206:200,headers);
  if(req.method==='HEAD')return res.end();
  const audioStream=createReadStream(file,{start,end});
  res.on('close',()=>{if(!res.writableEnded)audioStream.destroy();});
  audioStream.on('error',()=>res.destroy()).pipe(res);
  return;
 }
 if(req.method==='GET'&&path.startsWith('/api/v1/public/stations/')){const slug=path.split('/').pop(),r=await pool.query('SELECT s.name,s.slug,s.description,s.stream_url,c.name AS company_name,c.default_language,c.enabled_languages FROM stations s JOIN companies c ON c.id=s.company_id WHERE s.slug=$1 AND s.is_active AND c.is_active',[slug]);if(!r.rowCount)return fail(res,404,'Station not found.');const s=r.rows[0],live=await liveMounts();return json(res,200,{station:{...s,...streamStatus(s.stream_url,live.has(slug.toLowerCase())),stream_url:s.stream_url||('/stream/'+encodeURIComponent(slug))}});}
 const streamMatch=path.match(/^\/stream\/([a-z0-9][a-z0-9-]{0,79})$/i);if(req.method==='GET'&&streamMatch){const slug=streamMatch[1].toLowerCase(),station=await pool.query('SELECT s.id FROM stations s JOIN companies c ON c.id=s.company_id WHERE s.slug=$1 AND s.is_active AND c.is_active',[slug]);if(!station.rowCount)return fail(res,404,'Station not found.');const controller=new AbortController(),releaseClientAbort=abortOnClientDisconnect(req,res,controller),timer=setTimeout(()=>controller.abort(),7000);let upstream;try{upstream=await fetch(ICECAST_URL+'/'+encodeURIComponent(slug),{signal:controller.signal,headers:{'accept':'audio/mpeg'}});}catch{releaseClientAbort();if(req.aborted||res.destroyed)return;return fail(res,503,'Radio stream is offline. Add licensed tracks and wait for the broadcaster to connect.');}finally{clearTimeout(timer);}if(res.destroyed){releaseClientAbort();await cancelStreamResponseBody(upstream);return;}if(!upstream.ok||!upstream.body){releaseClientAbort();await cancelStreamResponseBody(upstream);return fail(res,503,'Radio stream is not broadcasting yet.');}
 let sessionId=null;
 try{
  const tracked=await pool.query('INSERT INTO station_listen_sessions(station_id) VALUES($1) RETURNING id',[station.rows[0].id]);
  sessionId=tracked.rows[0]?.id||null;
 }catch(error){console.error('Unable to record listener session:',error.message);}
 if(res.destroyed){
  if(sessionId)await pool.query('UPDATE station_listen_sessions SET ended_at=NOW() WHERE id=$1 AND ended_at IS NULL',[sessionId]).catch(error=>console.error('Unable to close listener session:',error.message));
  releaseClientAbort();
  await cancelStreamResponseBody(upstream);
  return;
 }
 if(sessionId){activeListenerSessions.add(sessionId);ensureListenerHeartbeat();}
 const releaseListener=activeListeners.start(station.rows[0].id);
 let listenerFinalized=false;
 const finalizeListener=()=>{
  if(listenerFinalized)return;
  listenerFinalized=true;
  releaseListener();
  if(sessionId){
   activeListenerSessions.delete(sessionId);
   pool.query('UPDATE station_listen_sessions SET ended_at=NOW() WHERE id=$1 AND ended_at IS NULL',[sessionId]).catch(error=>console.error('Unable to close listener session:',error.message));
  }
  if(!activeListenerSessions.size&&listenerHeartbeatTimer){clearInterval(listenerHeartbeatTimer);listenerHeartbeatTimer=null;}
 };
 res.once('close',finalizeListener);
 res.once('finish',finalizeListener);
 res.writeHead(200,{'content-type':upstream.headers.get('content-type')||'audio/mpeg','cache-control':'no-store','icy-name':'WAYLINE RADIO','x-content-type-options':'nosniff'});const audioStream=Readable.fromWeb(upstream.body);res.on('close',()=>{if(!res.writableEnded)audioStream.destroy();});audioStream.on('error',()=>res.destroy()).pipe(res);return;}
 if(!path.startsWith('/api/v1/admin/'))return staticFile(req,res,path);
 let user,companyId,effectiveRole;try{user=await auth(req);const access=await tenant(req,user);companyId=access.id;effectiveRole=access.role;}catch(e){if(e.status)return fail(res,e.status,e.message);throw e;}if(!['GET','HEAD'].includes(req.method)&&!['platform_admin','company_admin','editor'].includes(effectiveRole))return fail(res,403,'Read-only role cannot modify company data.');
 if(req.method==='GET'&&path==='/api/v1/admin/companies'){const r=user.role==='platform_admin'?await pool.query('SELECT id,name,slug,default_language,enabled_languages,is_active FROM companies ORDER BY name'):await pool.query('SELECT c.id,c.name,c.slug,c.default_language,c.enabled_languages,c.is_active FROM companies c JOIN company_memberships m ON m.company_id=c.id WHERE m.user_id=$1 ORDER BY c.name',[user.id]);return json(res,200,{companies:r.rows});}
 if(req.method==='POST'&&path==='/api/v1/admin/companies'){if(user.role!=='platform_admin')return fail(res,403,'Platform administrator role required.');const d=await bodyJson(req),name=text(d.name,120);if(!name)return fail(res,400,'Company name required.');const slug=slugify(d.slug||name),client=await pool.connect();try{await client.query('BEGIN');const r=await client.query('INSERT INTO companies(name,slug,default_language) VALUES($1,$2,$3) RETURNING *',[name,slug,['tg','ru','en'].includes(d.default_language)?d.default_language:'en']);await client.query('INSERT INTO stations(company_id,name,slug) VALUES($1,$2,$3)',[r.rows[0].id,name+' Radio',slug+'-radio']);for(const category of ['Road & Travel','Country','Pop','Rock','Jazz','Classical','Electronic','Relax'])await client.query('INSERT INTO categories(company_id,name) VALUES($1,$2) ON CONFLICT(company_id,name) DO NOTHING',[r.rows[0].id,category]);await client.query('INSERT INTO audit_logs(user_id,company_id,action,entity_type,entity_id) VALUES($1,$2,$3,$4,$5)',[user.id,r.rows[0].id,'company.created','company',r.rows[0].id]);await client.query('COMMIT');return json(res,201,{company:r.rows[0]});}catch(error){await client.query('ROLLBACK').catch(()=>{});if(error.code==='23505')return fail(res,409,'A company or station with this slug already exists.');throw error;}finally{client.release();}}
  if(req.method==='GET'&&path==='/api/v1/admin/audit-logs'){
  if(!['platform_admin','company_admin'].includes(effectiveRole))return fail(res,403,'Company administrator role required.');
  const pagination=parseAuditPagination(url.searchParams);
  if(!pagination.valid)return fail(res,400,pagination.reason);
  const r=await pool.query('SELECT a.id,a.action,a.entity_type,a.entity_id,a.details,a.created_at,u.email FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id WHERE a.company_id=$1 ORDER BY a.created_at DESC,a.id DESC LIMIT $2 OFFSET $3',[companyId,pagination.limit+1,pagination.offset]);
  const hasMore=r.rows.length>pagination.limit;
  return json(res,200,{events:r.rows.slice(0,pagination.limit),limit:pagination.limit,offset:pagination.offset,has_more:hasMore});
 }
if(req.method==='GET'&&path==='/api/v1/admin/members'){
  if(!['platform_admin','company_admin'].includes(effectiveRole))return fail(res,403,'Company administrator role required.');
  const r=await pool.query('SELECT u.id,u.email,m.role,u.created_at FROM company_memberships m JOIN users u ON u.id=m.user_id WHERE m.company_id=$1 AND u.is_active=true ORDER BY m.role,u.email',[companyId]);
  return json(res,200,{members:r.rows});
 }
 if(req.method==='GET'&&path==='/api/v1/admin/invitations'){
  if(!['platform_admin','company_admin'].includes(effectiveRole))return fail(res,403,'Company administrator role required.');
  const r=await pool.query("SELECT id,email,role,expires_at,accepted_at,revoked_at,created_at FROM company_invitations WHERE company_id=$1 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>NOW() ORDER BY created_at DESC LIMIT 100",[companyId]);
  return json(res,200,{invitations:r.rows});
 }
 if(req.method==='POST'&&path==='/api/v1/admin/invitations'){
  if(!['platform_admin','company_admin'].includes(effectiveRole))return fail(res,403,'Company administrator role required.');
  const d=await bodyJson(req),email=normalizeInvitationEmail(d.email),role=normalizeInvitationRole(d.role,{allowCompanyAdmin:effectiveRole==='platform_admin'});
  if(!email)return fail(res,400,'Enter a valid email address.');
  if(!role)return fail(res,400,'This administrator cannot assign the requested role.');
  const existing=await pool.query('SELECT 1 FROM users u JOIN company_memberships m ON m.user_id=u.id WHERE m.company_id=$1 AND lower(u.email)=$2',[companyId,email]);
  if(existing.rowCount)return fail(res,409,'This user already belongs to the selected company.');
  const token=createInvitationToken(),tokenHash=hashInvitationToken(token),expiresAt=new Date(Date.now()+7*24*60*60*1000);
  const client=await pool.connect();
  try{
   await client.query('BEGIN');
   const lockedCompany=await client.query('SELECT id FROM companies WHERE id=$1 AND is_active=true FOR UPDATE',[companyId]);
   if(!lockedCompany.rowCount){await client.query('ROLLBACK');return fail(res,404,'Company not found.');}
   await client.query("UPDATE company_invitations SET revoked_at=NOW() WHERE company_id=$1 AND lower(email)=$2 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at<=NOW()",[companyId,email]);
   const pending=await client.query("SELECT COUNT(*)::int AS count FROM company_invitations WHERE company_id=$1 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>NOW()",[companyId]);
   if(Number(pending.rows[0].count)>=MAX_PENDING_INVITATIONS){await client.query('ROLLBACK');return fail(res,429,'This company has reached the pending invitation limit. Revoke or accept an invitation before creating another.');}
   const created=await client.query('INSERT INTO company_invitations(company_id,email,role,token_hash,invited_by,expires_at) VALUES($1,$2,$3,$4,$5,$6) RETURNING id,email,role,expires_at,created_at',[companyId,email,role,tokenHash,user.id,expiresAt]);
   await client.query("INSERT INTO audit_logs(user_id,company_id,action,entity_type,entity_id) VALUES($1,$2,'invitation.created','invitation',$3)",[user.id,companyId,created.rows[0].id]);
   await client.query('COMMIT');
   return json(res,201,{invitation:{...created.rows[0],token}});
  }catch(error){
   await client.query('ROLLBACK').catch(()=>{});
   if(error.code==='23505')return fail(res,409,'A pending invitation already exists for this email.');
   throw error;
  }finally{client.release();}
 }
 if(req.method==='DELETE'&&pathInvitationId){
  if(!['platform_admin','company_admin'].includes(effectiveRole))return fail(res,403,'Company administrator role required.');
  const r=await pool.query("UPDATE company_invitations SET revoked_at=NOW() WHERE id=$1 AND company_id=$2 AND accepted_at IS NULL AND revoked_at IS NULL RETURNING id",[pathInvitationId,companyId]);
  if(!r.rowCount)return fail(res,404,'Pending invitation not found.');
  await audit(user,companyId,'invitation.revoked','invitation',pathInvitationId);
  return json(res,200,{ok:true});
 }
 if(req.method==='PATCH'&&pathMemberId){
  if(pathMemberId===user.id)return fail(res,409,'You cannot change your own company role.');
  if(!['platform_admin','company_admin'].includes(effectiveRole))return fail(res,403,'Company administrator role required.');
  const d=await bodyJson(req),role=normalizeInvitationRole(d.role,{allowCompanyAdmin:effectiveRole==='platform_admin'});
  if(!role)return fail(res,400,'This administrator cannot assign the requested role.');
  const client=await pool.connect();
  try{
   await client.query('BEGIN');
   await client.query('SELECT id FROM companies WHERE id=$1 FOR UPDATE',[companyId]);
   const current=await client.query('SELECT role FROM company_memberships WHERE user_id=$1 AND company_id=$2 FOR UPDATE',[pathMemberId,companyId]);
   if(!current.rowCount){await client.query('ROLLBACK');return fail(res,404,'Company member not found.');}
   if(current.rows[0].role==='company_admin'&&role!=='company_admin'){
    const admins=await client.query("SELECT COUNT(*)::int AS count FROM company_memberships WHERE company_id=$1 AND role='company_admin'",[companyId]);
    if(Number(admins.rows[0].count)<=1){await client.query('ROLLBACK');return fail(res,409,'The last company administrator cannot be demoted.');}
   }
   await client.query('UPDATE company_memberships SET role=$1 WHERE user_id=$2 AND company_id=$3',[role,pathMemberId,companyId]);
   await client.query("INSERT INTO audit_logs(user_id,company_id,action,entity_type,entity_id,details) VALUES($1,$2,'member.role_updated','user',$3,$4::jsonb)",[user.id,companyId,pathMemberId,JSON.stringify({role})]);
   await client.query('COMMIT');
   return json(res,200,{ok:true,role});
  }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}finally{client.release();}
 }
 if(req.method==='DELETE'&&pathMemberId){
  if(!['platform_admin','company_admin'].includes(effectiveRole))return fail(res,403,'Company administrator role required.');
  if(pathMemberId===user.id)return fail(res,409,'You cannot remove your own company access.');
  const client=await pool.connect();
  try{
   await client.query('BEGIN');
   await client.query('SELECT id FROM companies WHERE id=$1 FOR UPDATE',[companyId]);
   const current=await client.query('SELECT role FROM company_memberships WHERE user_id=$1 AND company_id=$2 FOR UPDATE',[pathMemberId,companyId]);
   if(!current.rowCount){await client.query('ROLLBACK');return fail(res,404,'Company member not found.');}
   if(current.rows[0].role==='company_admin'){
    const admins=await client.query("SELECT COUNT(*)::int AS count FROM company_memberships WHERE company_id=$1 AND role='company_admin'",[companyId]);
    if(Number(admins.rows[0].count)<=1){await client.query('ROLLBACK');return fail(res,409,'The last company administrator cannot be removed.');}
   }
   await client.query('DELETE FROM company_memberships WHERE user_id=$1 AND company_id=$2',[pathMemberId,companyId]);
   await client.query("INSERT INTO audit_logs(user_id,company_id,action,entity_type,entity_id) VALUES($1,$2,'member.removed','user',$3)",[user.id,companyId,pathMemberId]);
   await client.query('COMMIT');
   return json(res,200,{ok:true});
  }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}finally{client.release();}
 }
 if(req.method==='GET'&&path==='/api/v1/admin/analytics'){
 const requestedDays=Number(url.searchParams.get('days')||7),days=Number.isFinite(requestedDays)?Math.min(30,Math.max(1,Math.floor(requestedDays))):7;
 const [r,daily]=await Promise.all([
  pool.query(
   "WITH active_sessions AS (SELECT station_id,COUNT(*)::int AS active_listeners FROM station_listen_sessions WHERE ended_at IS NULL AND last_seen_at>=NOW()-INTERVAL '15 minutes' GROUP BY station_id) SELECT s.id,s.name,s.slug,COALESCE(active_sessions.active_listeners,0)::int AS active_listeners,COUNT(ls.id)::int AS sessions,COALESCE(SUM(EXTRACT(EPOCH FROM (ls.ended_at-ls.started_at))),0)::bigint AS listening_seconds,COALESCE(AVG(EXTRACT(EPOCH FROM (ls.ended_at-ls.started_at))),0)::int AS average_session_seconds,COUNT(ls.id) FILTER (WHERE ls.started_at>=NOW()-INTERVAL '24 hours')::int AS sessions_24h FROM stations s LEFT JOIN station_listen_sessions ls ON ls.station_id=s.id AND ls.ended_at IS NOT NULL AND ls.started_at>=NOW()-($2::int*INTERVAL '1 day') LEFT JOIN active_sessions ON active_sessions.station_id=s.id WHERE s.company_id=$1 GROUP BY s.id,active_sessions.active_listeners ORDER BY s.name",
   [companyId,days]
  ),
  pool.query(
   "WITH date_range AS (SELECT generate_series(((NOW() AT TIME ZONE 'UTC')::date-($2::int-1))::timestamp,(NOW() AT TIME ZONE 'UTC')::date::timestamp,INTERVAL '1 day')::date AS day) SELECT s.id AS station_id,s.name AS station_name,TO_CHAR(d.day,'YYYY-MM-DD') AS day,COUNT(ls.id)::int AS sessions,COALESCE(SUM(EXTRACT(EPOCH FROM (ls.ended_at-ls.started_at))),0)::bigint AS listening_seconds FROM stations s CROSS JOIN date_range d LEFT JOIN station_listen_sessions ls ON ls.station_id=s.id AND ls.ended_at IS NOT NULL AND (ls.started_at AT TIME ZONE 'UTC')::date=d.day WHERE s.company_id=$1 GROUP BY s.id,s.name,d.day ORDER BY d.day,s.name",
   [companyId,days]
  )
 ]);
 return json(res,200,{days,stations:r.rows.map(station=>({...station,active_listeners:Math.max(Number(station.active_listeners||0),activeListeners.count(station.id))})),daily:daily.rows});
}
if(req.method==='GET'&&path==='/api/v1/admin/dashboard'){const q=await Promise.all([pool.query('SELECT count(*)::int n FROM tracks WHERE company_id=$1 AND is_active',[companyId]),pool.query('SELECT count(*)::int n FROM information_sources WHERE company_id=$1 AND is_enabled',[companyId]),pool.query("SELECT count(*)::int n FROM information_items WHERE company_id=$1 AND status='pending'",[companyId]),pool.query('SELECT * FROM stations WHERE company_id=$1',[companyId])]);return json(res,200,{tracks:q[0].rows[0].n,sources:q[1].rows[0].n,pending_information:q[2].rows[0].n,station:q[3].rows[0]||null});}
 if(req.method==='GET'&&path==='/api/v1/admin/stations'){const r=await pool.query('SELECT *,xmin::text AS row_version FROM stations WHERE company_id=$1',[companyId]),live=await liveMounts();return json(res,200,{stations:r.rows.map(s=>({...s,...streamStatus(s.stream_url,live.has(s.slug.toLowerCase()))}))});}
 if(req.method==='PATCH'&&pathStationId){
 const id=pathStationId,d=await bodyJson(req),stationName=normalizeStationName(d.name),description=normalizeStationDescription(d.description);
 if(!stationName.valid)return fail(res,400,stationName.reason);
 if(!description.valid)return fail(res,400,description.reason);
 if(d.stream_url!==undefined&&d.stream_url!==null&&d.stream_url!==''){
  const stream=validateFeedUrl(d.stream_url);
  if(!stream.valid)return fail(res,400,'External stream must use a public HTTPS URL without credentials.');
  d.stream_url=stream.url;
 }
 if(d.is_active!==undefined&&typeof d.is_active!=='boolean')return fail(res,400,'is_active must be a boolean.');
 const existing=await pool.query('SELECT xmin::text AS row_version FROM stations WHERE id=$1 AND company_id=$2',[id,companyId]);
 if(!existing.rowCount)return fail(res,404,'Station not found.');
 const expectedVersion=String(existing.rows[0].row_version);
 if(d.row_version!==undefined&&String(d.row_version)!==expectedVersion)return fail(res,409,'Station changed since it was loaded. Reload and try again.');
 const updated=await pool.query('UPDATE stations SET name=COALESCE($1,name),description=COALESCE($2,description),stream_url=CASE WHEN $3 THEN $4 ELSE stream_url END,is_active=COALESCE($5,is_active) WHERE id=$6 AND company_id=$7 AND xmin::text=$8 RETURNING *,xmin::text AS row_version',[stationName.value,description.value,d.stream_url!==undefined,d.stream_url===''?null:(d.stream_url?text(d.stream_url,1000):null),d.is_active??null,id,companyId,expectedVersion]);
 if(!updated.rowCount)return fail(res,409,'Station changed while this edit was being saved. Reload and try again.');
 await audit(user,companyId,'station.updated','station',id);
 return json(res,200,{station:updated.rows[0]});
}
 if(req.method==='GET'&&path==='/api/v1/admin/tracks'){
 const r=await pool.query('SELECT t.*,t.xmin::text AS row_version,c.name AS category_name,(t.license_verified AND t.commercial_allowed AND t.streaming_allowed AND (t.license_expires_at IS NULL OR t.license_expires_at>=CURRENT_DATE)) AS broadcast_eligible FROM tracks t LEFT JOIN categories c ON c.id=t.category_id WHERE t.company_id=$1 AND t.is_active ORDER BY t.created_at DESC',[companyId]);
 return json(res,200,{tracks:r.rows.map(t=>({...t,broadcast_eligible:canBroadcastTrack(t).allowed,has_audio_file:Boolean(t.audio_file_path)}))});
}
if(req.method==='PATCH'&&pathTrackId){
 const id=path.split('/').pop(),d=await bodyJson(req),normalized=normalizeTrackUpdate(d);
 if(!normalized.valid)return fail(res,400,normalized.reason);
 const existing=await pool.query('SELECT id,xmin::text AS row_version FROM tracks WHERE id=$1 AND company_id=$2 AND is_active=true',[id,companyId]);
 if(!existing.rowCount)return fail(res,404,'Track not found.');
 const expectedVersion=String(existing.rows[0].row_version);
 if(d.row_version!==undefined&&String(d.row_version)!==expectedVersion)return fail(res,409,'Track changed since it was loaded. Reload and try again.');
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
 params.push(id);const idParam=params.length;params.push(companyId);const companyParam=params.length;params.push(expectedVersion);const versionParam=params.length;
 const updated=await pool.query('UPDATE tracks SET '+assignments.join(',')+' WHERE id=$'+idParam+' AND company_id=$'+companyParam+' AND is_active=true AND xmin::text=$'+versionParam+' RETURNING *,xmin::text AS row_version',params);
 if(!updated.rowCount)return fail(res,409,'Track changed while this edit was being saved. Reload and try again.');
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
 const r=await pool.query('INSERT INTO tracks(company_id,category_id,title,artist,composer,album,audio_url,license_type,license_source,license_proof_url,license_expires_at,rights_holder,commercial_allowed,streaming_allowed,license_verified) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *,xmin::text AS row_version',[companyId,category.rows[0]?.id||null,text(d.title,200),text(d.artist,200),text(d.composer,200),text(d.album,200),audioUrl||null,text(d.license_type,80),text(d.license_source,500),licenseProof,(expiry||null),text(d.rights_holder,200),d.commercial_allowed===true,d.streaming_allowed===true,d.license_verified===true]);
 const policy=canBroadcastTrack(r.rows[0]);await audit(user,companyId,'track.created','track',r.rows[0].id);
 return json(res,201,{track:r.rows[0],broadcast_eligible:policy.allowed,policy_reason:policy.reason});
}
if(req.method==='POST'&&pathTrackAudioId){
 const id=pathTrackAudioId,existing=await pool.query('SELECT audio_file_path FROM tracks WHERE id=$1 AND company_id=$2 AND is_active=true',[id,companyId]);
 if(!existing.rowCount)return fail(res,404,'Track not found.');
 let upload;try{upload=await storeAudio(req,MEDIA_DIR);}catch(error){if(Number.isInteger(error.retryAfterSeconds)&&error.retryAfterSeconds>0)res.setHeader('retry-after',String(error.retryAfterSeconds));return fail(res,error.status||400,error.status?error.message:'Audio upload failed.');}
 let updated;try{
  updated=await pool.query('UPDATE tracks SET audio_file_path=$1,audio_mime_type=$2,audio_file_size=$3,audio_url=NULL WHERE id=$4 AND company_id=$5 AND is_active=true AND audio_file_path IS NOT DISTINCT FROM $6 RETURNING *',[upload.path,upload.mime,upload.size,id,companyId,existing.rows[0].audio_file_path??null]);
  if(!updated.rowCount)throw Object.assign(new Error('Track changed while audio was uploading. Reload and retry.'),{status:409});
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
 if(req.method==='GET'&&path==='/api/v1/admin/information'){const r=await pool.query('SELECT i.*,i.xmin::text AS row_version,s.name AS source_name FROM information_items i LEFT JOIN information_sources s ON s.id=i.source_id WHERE i.company_id=$1 ORDER BY i.created_at DESC LIMIT 200',[companyId]);return json(res,200,{items:r.rows});}
   if(req.method==='POST'&&pathInformationRetryId){
   const result=await retryTtsRecord(pool,'info',{id:pathInformationRetryId,companyId,userId:user.id});
   if(result.status==='not_found')return fail(res,404,'Information item not found.');
   if(result.status==='in_progress')return fail(res,409,'TTS generation is still active. Wait for its lease to finish before retrying.');
   if(result.status==='ready')return fail(res,409,'All language audio files are already ready.');
   if(result.status!=='queued')return fail(res,409,'Only approved information can be retried.');
   return json(res,202,{ok:true,status:'queued'});
  }
  if(req.method==='POST'&&pathAnnouncementRetryId){
   const result=await retryTtsRecord(pool,'announcement',{id:pathAnnouncementRetryId,companyId,userId:user.id});
   if(result.status==='not_found')return fail(res,404,'Announcement not found.');
   if(result.status==='in_progress')return fail(res,409,'TTS generation is still active. Wait for its lease to finish before retrying.');
   if(result.status==='ready')return fail(res,409,'All language audio files are already ready.');
   if(result.status!=='queued')return fail(res,409,'Only approved or scheduled announcements can be retried.');
   return json(res,202,{ok:true,status:'queued'});
  }
if(req.method==='PATCH'&&pathInformationId){
  const id=pathInformationId,d=await bodyJson(req),normalized=normalizeInformationTranslations(d);
  if(!normalized.valid)return fail(res,400,normalized.reason);
  Object.assign(d,normalized.values);
  if(!['approved','rejected','queued'].includes(d.status))return fail(res,400,'Invalid status.');
  const old=await pool.query('SELECT *,xmin::text AS row_version FROM information_items WHERE id=$1 AND company_id=$2',[id,companyId]);
  if(!old.rowCount)return fail(res,404,'Information item not found.');
  if(d.row_version!==undefined&&String(d.row_version)!==old.rows[0].row_version)return fail(res,409,'Information item changed since it was loaded. Reload and try again.');
  const translationsChanged=['title_tg','body_tg','title_ru','body_ru','title_en','body_en'].some(key=>normalized.values[key]!==null&&normalized.values[key]!==old.rows[0][key]);
  const nextStatus=d.status==='queued'&&translationsChanged?'approved':d.status;
  const resetTts=d.status==='approved'||translationsChanged;
  if(nextStatus==='approved'){
   for(const l of ['tg','ru','en']){
    const title=d['title_'+l]??old.rows[0]['title_'+l],body=d['body_'+l]??old.rows[0]['body_'+l];
    if(!String(title||'').trim()||!String(body||'').trim())return fail(res,400,'Complete all three language versions before approval.');
   }
  }
  const r=await pool.query(`UPDATE information_items SET status=$1,audio_files=CASE WHEN $2 THEN '{}'::jsonb ELSE audio_files END,tts_attempts=CASE WHEN $2 THEN 0 ELSE tts_attempts END,tts_retry_at=CASE WHEN $2 THEN NULL ELSE tts_retry_at END,tts_last_error=CASE WHEN $2 THEN NULL ELSE tts_last_error END,title_tg=COALESCE($3,title_tg),body_tg=COALESCE($4,body_tg),title_ru=COALESCE($5,title_ru),body_ru=COALESCE($6,body_ru),title_en=COALESCE($7,title_en),body_en=COALESCE($8,body_en) WHERE id=$9 AND company_id=$10 AND xmin::text=$11 RETURNING *,xmin::text AS row_version`,[nextStatus,resetTts,d.title_tg??null,d.body_tg??null,d.title_ru??null,d.body_ru??null,d.title_en??null,d.body_en??null,id,companyId,old.rows[0].row_version]);
  if(!r.rowCount)return fail(res,409,'Information item changed while this update was being saved. Reload and try again.');
  await audit(user,companyId,'information.'+nextStatus,'information',id);
  return json(res,200,{item:r.rows[0]});
}
 if(req.method==='GET'&&path==='/api/v1/admin/announcements'){const r=await pool.query('SELECT *,xmin::text AS row_version FROM announcements WHERE company_id=$1 ORDER BY created_at DESC LIMIT 200',[companyId]);return json(res,200,{announcements:r.rows});}
 if(req.method==='POST'&&path==='/api/v1/admin/announcements'){
  const d=await bodyJson(req),scheduled=d.scheduled_at||null,priority=d.priority===undefined?0:Number(d.priority),expiresAt=d.expires_at||null;
  if(!Number.isInteger(priority)||priority<0||priority>5)return fail(res,400,'priority must be an integer from 0 to 5.');
  if(scheduled&&!isValidIsoTimestamp(scheduled))return fail(res,400,'scheduled_at must be an ISO-8601 timestamp with timezone.');
  if(expiresAt&&!isValidIsoTimestamp(expiresAt))return fail(res,400,'expires_at must be an ISO-8601 timestamp with timezone.');
  if(expiresAt&&new Date(expiresAt).getTime()<=Math.max(Date.now(),scheduled?new Date(scheduled).getTime():0))return fail(res,400,'expires_at must be later than the current time and scheduled publication time.');
  const r=await pool.query('INSERT INTO announcements(company_id,title_tg,body_tg,title_ru,body_ru,title_en,body_en,scheduled_at,priority,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *',[companyId,text(d.title_tg,300),text(d.body_tg,5000),text(d.title_ru,300),text(d.body_ru,5000),text(d.title_en,300),text(d.body_en,5000),scheduled,priority,expiresAt]);
  await audit(user,companyId,'announcement.created','announcement',r.rows[0].id);
  return json(res,201,{announcement:r.rows[0]});
 }
 if(req.method==='PATCH'&&pathAnnouncementId){
  const id=pathAnnouncementId,d=await bodyJson(req),normalized=normalizeAnnouncementTranslations(d);
  if(!normalized.valid)return fail(res,400,normalized.reason);
  if(!['draft','approved','scheduled','cancelled','published'].includes(d.status))return fail(res,400,'Invalid announcement status.');
  const old=await pool.query('SELECT *,xmin::text AS row_version FROM announcements WHERE id=$1 AND company_id=$2',[id,companyId]);
  if(!old.rowCount)return fail(res,404,'Announcement not found.');
  if(d.row_version!==undefined&&String(d.row_version)!==old.rows[0].row_version)return fail(res,409,'Announcement changed since it was loaded. Reload and try again.');
  const hasTranslations=Object.keys(normalized.values).length>0,requestedPriority=d.priority===undefined?Number(old.rows[0].priority||0):Number(d.priority);if(!Number.isInteger(requestedPriority)||requestedPriority<0||requestedPriority>5)return fail(res,400,'priority must be an integer from 0 to 5.');
  if(hasTranslations&&!['draft','cancelled'].includes(old.rows[0].status))return fail(res,409,'Only draft or cancelled announcements can be edited.');
  if(d.status==='draft'&&!['draft','cancelled'].includes(old.rows[0].status))return fail(res,409,'Only draft or cancelled announcements can be returned to draft.');
  const merged={...old.rows[0],...normalized.values};
  if(['approved','scheduled','published'].includes(d.status)&&!['tg','ru','en'].every(l=>String(merged['title_'+l]||'').trim()&&String(merged['body_'+l]||'').trim()))return fail(res,400,'Complete all three language versions before publication.');
  if(d.scheduled_at!==undefined&&d.scheduled_at!==null&&d.scheduled_at!==''&&!isValidIsoTimestamp(d.scheduled_at))return fail(res,400,'scheduled_at must be an ISO-8601 timestamp with timezone.');
  const finalSchedule=d.scheduled_at===undefined?old.rows[0].scheduled_at:(d.scheduled_at||null);
  if(d.status==='scheduled'&&(!finalSchedule||!Number.isFinite(new Date(finalSchedule).getTime())||new Date(finalSchedule)<=new Date()))return fail(res,400,'A future scheduled_at timestamp is required.');
  if(d.status==='published'&&finalSchedule&&new Date(finalSchedule)>new Date())return fail(res,409,'This announcement is scheduled for a future time.');
  if(d.expires_at!==undefined&&d.expires_at!==null&&d.expires_at!==''&&!isValidIsoTimestamp(d.expires_at))return fail(res,400,'expires_at must be an ISO-8601 timestamp with timezone.');
  const finalExpiry=d.expires_at===undefined?old.rows[0].expires_at:(d.expires_at||null);
  if((d.expires_at!==undefined||d.scheduled_at!==undefined)&&finalExpiry&&new Date(finalExpiry).getTime()<=Math.max(Date.now(),finalSchedule?new Date(finalSchedule).getTime():0))return fail(res,400,'expires_at must be later than the current time and scheduled publication time.');
  const rebuildTts=hasTranslations||(!['approved','scheduled'].includes(old.rows[0].status)&&['approved','scheduled'].includes(d.status));
  const r=await pool.query(`UPDATE announcements SET status=$1,priority=$13,expires_at=CASE WHEN $15 THEN $16::timestamptz ELSE expires_at END,title_tg=COALESCE($2,title_tg),body_tg=COALESCE($3,body_tg),title_ru=COALESCE($4,title_ru),body_ru=COALESCE($5,body_ru),title_en=COALESCE($6,title_en),body_en=COALESCE($7,body_en),published_at=CASE WHEN $17 IN ('approved','scheduled','published') THEN NOW() ELSE NULL END,audio_files=CASE WHEN $14 THEN '{}'::jsonb ELSE audio_files END,tts_attempts=CASE WHEN $14 THEN 0 ELSE tts_attempts END,tts_retry_at=CASE WHEN $14 THEN NULL ELSE tts_retry_at END,tts_last_error=CASE WHEN $14 THEN NULL ELSE tts_last_error END,scheduled_at=CASE WHEN $8 THEN $9::timestamptz ELSE scheduled_at END WHERE id=$10 AND company_id=$11 AND xmin::text=$12 RETURNING *,xmin::text AS row_version`,[d.status,normalized.values.title_tg??null,normalized.values.body_tg??null,normalized.values.title_ru??null,normalized.values.body_ru??null,normalized.values.title_en??null,normalized.values.body_en??null,d.scheduled_at!==undefined,d.scheduled_at||null,id,companyId,old.rows[0].row_version,requestedPriority,rebuildTts,d.expires_at!==undefined,finalExpiry,d.status]);
  if(!r.rowCount)return fail(res,409,'Announcement changed while this update was being saved. Reload and try again.');
  const expiryOnly=d.expires_at!==undefined&&d.priority===undefined&&!hasTranslations&&d.scheduled_at===undefined;
  const auditAction=expiryOnly?'announcement.expiry_updated':d.priority!==undefined&&!hasTranslations&&d.scheduled_at===undefined?'announcement.priority_updated':'announcement.'+d.status;
  await audit(user,companyId,auditAction,'announcement',id);
  return json(res,200,{announcement:r.rows[0]});
 }
 return fail(res,404,'API route not found.');
}
async function start(){const aliasFlag=process.env.WAYLINE_SHELL_ALIASES,aliasRevision=process.env.WAYLINE_SHELL_ALIAS_REVISION,stationLinkRevision=process.env.WAYLINE_STATION_LINK_REVISION;if(aliasFlag!==undefined&&aliasFlag!=='true'&&aliasFlag!=='false')throw Error('Invalid shell aliases flag');if(process.env.WAYLINE_SHELL_GRAPH_DIR){const legacyDirectory=process.env.WAYLINE_SHELL_LEGACY_DIR,legacyManifestSha256=process.env.WAYLINE_SHELL_LEGACY_SHA256;if(!legacyDirectory||!legacyManifestSha256)throw Error('Shell graph requires a pinned deployed legacy archive');shellGraph=await loadStaticShellGraph(resolve(process.env.WAYLINE_SHELL_GRAPH_DIR),{serveAliases:aliasFlag==='true',aliasRevision,stationLinkRevision,retainedDirectories:retainedShellDirectories(process.env.WAYLINE_SHELL_RETAINED_DIRS),legacyDirectory,legacyManifestSha256,legacyCompatibilityWebRoot:WEB});}else if(process.env.WAYLINE_SHELL_RETAINED_DIRS||process.env.WAYLINE_SHELL_LEGACY_DIR||process.env.WAYLINE_SHELL_LEGACY_SHA256||aliasFlag==='true'||aliasRevision!==undefined||stationLinkRevision!==undefined)throw Error('Shell graph options require an active package');if(JWT_SECRET.length<32)throw new Error('Set JWT_SECRET to a random value of at least 32 characters.');if(process.env.AUTO_MIGRATE!=='false')await migrateDatabase(pool,ROOT);await mkdir(MEDIA_DIR,{recursive:true});const server=createServer(async(req,res)=>{res.setHeader('x-frame-options','DENY');res.setHeader('referrer-policy','strict-origin-when-cross-origin');res.setHeader('x-content-type-options','nosniff');res.setHeader('content-security-policy',CONTENT_SECURITY_POLICY);res.setHeader('permissions-policy','camera=(), microphone=(), geolocation=()');const origin=req.headers.origin,allowed=(process.env.CORS_ORIGIN||'').split(',').map(x=>x.trim()).filter(Boolean);if(origin&&allowed.includes(origin)){res.setHeader('access-control-allow-origin',origin);res.setHeader('vary','Origin');}res.setHeader('access-control-allow-headers',CORS_ALLOWED_HEADERS);res.setHeader('access-control-allow-methods',CORS_ALLOWED_METHODS);res.setHeader('access-control-expose-headers',CORS_EXPOSED_HEADERS);if(req.method==='OPTIONS'){res.writeHead(204);return res.end();}try{await handle(req,res);}catch(e){console.error(e);if(Number.isInteger(e.retryAfterSeconds)&&e.retryAfterSeconds>0)res.setHeader('Retry-After',String(e.retryAfterSeconds));if(!res.headersSent){const failure=apiErrorResponse(e,{production:process.env.NODE_ENV==='production'});fail(res,failure.status,failure.message);}else if(!res.writableEnded&&!res.destroyed)res.destroy();}});server.listen(PORT,'0.0.0.0',()=>console.log('WAYLINE RADIO listening on '+PORT));let stopping=false;const stop=()=>{if(stopping)return;stopping=true;closeHttpServer(server,{graceMs:5000}).then(()=>pool.end()).then(()=>process.exit(0)).catch(error=>{console.error('Graceful shutdown failed:',error);process.exit(1);});};process.on('SIGTERM',stop);process.on('SIGINT',stop);}
start().catch(e=>{console.error('Startup failed:',e);process.exit(1);});
