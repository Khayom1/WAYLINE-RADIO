import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
const source=readFileSync(new URL('../apps/web/js/dashboard.js',import.meta.url),'utf8');
const slice=(from,to)=>{const a=source.indexOf(from),b=source.indexOf(to,a);assert.ok(a>=0&&b>a);return source.slice(a,b)};
const keys=['tg','ru','en'].flatMap(l=>['title_'+l,'body_'+l]).concat(['priority','scheduled_at','expires_at']);
const initial={id:'ann-1',companyId:'a',company_id:'a',row_version:'103',status:'draft',priority:2,scheduled_at:null,expires_at:'2027-01-01T00:00:00.000Z',
 title_tg:'Салом',body_tg:'Тоҷикӣ <literal>\r\nсатр',title_ru:'Привет',body_ru:'Русский текст',title_en:'Hello',body_en:'English body'};
const receipt={...initial,status:'approved',row_version:'104'};
function fixture({row={...initial},status=200,payload={announcement:{...receipt}},redirected=false,local=false}={}){
 let epoch=1,company='a',role=local?'local_admin':'editor',seq=1,loaded='a',connection=local?null:{token:'synthetic'},confirms=0,refreshes=0,saves=0,denials=0;
 let duringConfirm=null,shouldConfirm=true,refreshReplaces=false,hold=null;
 const requests=[],notices=[],state={announcements:[row]};
 let witness={ticket:{connection,company,epoch,role},sequence:seq,rows:state.announcements},pending=null;
 const review={open:false,focuses:0,querySelector:()=>({focus(){review.focuses++}}),querySelectorAll(selector){
  const key=/data-announcement-field="([^"]+)"/.exec(selector)?.[1];return key&&fields[key]?[fields[key]]:[];}};
 const fields=Object.fromEntries(keys.map(k=>[k,{textContent:row[k]==null||row[k]===''?'—':String(row[k]).replace(/\r\n?/g,'\n'),getAttribute:n=>n==='lang'&&/^(title|body)_/.test(k)?k.slice(-2):null}]));
 const button={disabled:false,dataset:{id:row.id,action:'approve-announcement',announcementVersion:row.row_version??''},closest:()=>element};
 const element={contains:b=>b===button,querySelector:()=>review};
 const list={contains:v=>v===button||v===element};
 const env={AbortSignal, state,get remote(){return connection},selectedCompany:()=>company,get adminScopeEpoch(){return epoch},currentRole:()=>role,canEdit:()=>role!=='viewer',get loadedRemoteCompanyId(){return loaded},get remoteRefreshSequence(){return seq},get announcementReviewWitness(){return witness},get announcementReviewPendingSequence(){return pending},
  remoteScopeCurrent:t=>t.connection===connection&&t.company===company&&t.epoch===epoch&&t.role===role,
  $:id=>id==='announcementList'?list:null,tr:k=>k,escape:v=>String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'),
  toast:m=>notices.push(m),save:()=>{saves++},accessDenied:()=>{denials++},apiBase:()=>'https://example.invalid',
  confirm(){confirms++;duringConfirm?.();return shouldConfirm},
  refreshRemote:async()=>{refreshes++;seq++;witness=null;if(refreshReplaces){state.announcements=[{...row}];witness={ticket:{connection,company,epoch,role},sequence:seq,rows:state.announcements};review.open=false}return refreshReplaces},
  fetch:async(url,opts)=>{requests.push({url,opts});if(hold)await hold;return {status,redirected,json:async()=>payload}}};
 const fragment=slice('const announcementReviewTextKeys=','function renderAnnouncements()')+slice('let activeAnnouncementApproval=','async function action(b)');
 const f=vm.runInNewContext(fragment+'\n({approveAnnouncement,announcementReviewMarkup})',env);
 return {f,button,review,fields,row,state,notices,requests,click:()=>f.approveAnnouncement(row.id,button),counts:()=>({confirms,refreshes,saves,denials}),during(fn){duringConfirm=fn},confirm(v){shouldConfirm=v},scopeChange(){epoch++},hold(p){hold=p},replace(){refreshReplaces=true},manualRefresh(version=row.row_version){seq++;state.announcements=[{...row,row_version:version}];button.dataset.announcementVersion=version??'';review.open=false;witness={ticket:{connection,company,epoch,role},sequence:seq,rows:state.announcements}},pending(){seq++;witness=null;pending=seq},failed(){pending=null;witness=null}};
}
test('first click opens exact multilingual disclosure only; cancel performs no request',async()=>{
 const x=fixture();const html=x.f.announcementReviewMarkup(x.row);
 assert.match(html,/data-announcement-field="body_tg" lang="tg"/);assert.match(html,/&lt;literal&gt;/);
 for(const k of keys)assert.match(html,new RegExp('data-announcement-field="'+k+'"'));
 await x.click();assert.equal(x.review.open,true);assert.equal(x.review.focuses,1);assert.equal(x.counts().confirms,0);assert.equal(x.requests.length,0);
 x.confirm(false);await x.click();assert.equal(x.counts().confirms,1);assert.equal(x.requests.length,0);
});
test('exact HTTP200 receipt confirms only saved approval, with scoped no-store nonredirect PATCH',async()=>{
 const x=fixture();await x.click();await x.click();
 assert.equal(x.requests.length,1);assert.equal(x.counts().confirms,1);assert.equal(x.counts().refreshes,1);
 const {url,opts}=x.requests[0];assert.equal(url,'https://example.invalid/api/v1/admin/announcements/ann-1');assert.equal(opts.cache,'no-store');assert.equal(opts.redirect,'error');
 assert.equal(opts.headers['x-company-id'],'a');assert.deepEqual(JSON.parse(opts.body),{status:'approved',row_version:'103'});
 assert.equal(x.notices.at(-1),'announcementReviewRefreshFailed');
});
test('malformed, redirected, 202 or mismatched receipt never reports saved and stale repeat only refreshes',async()=>{
 for(const opt of [{status:202},{redirected:true},{payload:{announcement:{...receipt,body_tg:'wrong'}}},{payload:{announcement:{...receipt,row_version:'103'}}},{payload:{announcement:{...receipt,companyId:'b'}}}, {payload:{announcement:{...receipt,priority:3}}}]){
  const x=fixture(opt);await x.click();await x.click();assert.equal(x.notices.at(-1),'announcementReviewUnknown');assert.equal(x.counts().refreshes,0);
  await x.click();assert.equal(x.requests.length,1);assert.equal(x.counts().confirms,1);assert.equal(x.counts().refreshes,1);
 }
});
test('exact rendered text or language tamper, missing metadata, and role/scope ABA reject before PATCH',async()=>{
 for(const mutate of [x=>x.fields.body_tg.textContent='changed',x=>x.fields.body_tg.getAttribute=()=> 'ru',x=>x.row.body_tg='changed',x=>x.scopeChange(),x=>x.button.dataset.announcementVersion='104',x=>x.review.open=false]){
  const x=fixture();await x.click();x.during(()=>mutate(x));await x.click();assert.equal(x.requests.length,0);
 }
 const x=fixture({row:{...initial,scheduled_at:undefined}});await x.click();assert.equal(x.counts().confirms,0);
});
test('one active lease across await and scope ABA; stale response does not publish success',async()=>{
 const x=fixture();await x.click();let resume;x.hold(new Promise(r=>resume=r));const inFlight=x.click();
 assert.equal(x.requests.length,1);x.scopeChange();await x.click();assert.equal(x.requests.length,1);assert.equal(x.counts().confirms,1);
 resume();await inFlight;assert.ok(!x.notices.includes('announcementReviewSaved'));assert.ok(!x.notices.includes('announcementReviewRefreshFailed'));
 await x.click();assert.equal(x.requests.length,1);assert.equal(x.counts().refreshes,1);
});
test('verified subsequent snapshot must be a new row; no repeat from old reviewed DOM',async()=>{
 const x=fixture({status:202});await x.click();await x.click();x.manualRefresh();
 // A fresh render closes the disclosure: first action is review-only.
 await x.click();assert.equal(x.requests.length,1);assert.equal(x.counts().confirms,1);
 await x.click();assert.equal(x.requests.length,2);assert.equal(x.counts().confirms,2);
});
test('browser demo uses local save only with complete reviewed languages',async()=>{
 const x=fixture({local:true,row:{...initial}});await x.click();await x.click();assert.equal(x.row.status,'approved');assert.equal(x.counts().saves,1);assert.equal(x.requests.length,0);
});

test('pending or failed ordinary refresh revokes old review even if rows remain displayed',async()=>{
 const x=fixture();await x.click();x.pending();await x.click();
 assert.equal(x.counts().refreshes,0);assert.equal(x.counts().confirms,0);assert.equal(x.requests.length,0);
 x.failed();await x.click();assert.equal(x.counts().refreshes,1);assert.equal(x.counts().confirms,0);assert.equal(x.requests.length,0);
 x.manualRefresh();await x.click();assert.equal(x.requests.length,0);await x.click();assert.equal(x.requests.length,1);
});

test('confirmed receipt fences both submitted and confirmed versions even if a fresh GET reports draft',async()=>{
 for(const version of ['103','104']){
  const x=fixture();await x.click();await x.click();x.manualRefresh(version);
  await x.click();await x.click();assert.equal(x.requests.length,1);assert.equal(x.counts().confirms,1);
 }
});

test('exact held receipt after scope ABA remembers both versions without publishing old success',async()=>{
 for(const version of ['103','104']){
  const x=fixture();await x.click();let release;x.hold(new Promise(r=>release=r));
  const pending=x.click();x.scopeChange();release();await pending;
  assert.ok(!x.notices.includes('announcementReviewSaved'));assert.ok(!x.notices.includes('announcementReviewRefreshFailed'));
  x.manualRefresh(version);
  await x.click();await x.click();assert.equal(x.requests.length,1);assert.equal(x.counts().confirms,1);
 }
});
