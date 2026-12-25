import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {EventEmitter} from 'node:events';
import { resolve } from 'node:path';
import {canBroadcastTrack} from '../apps/api/src/policy.js';
import {safeMount} from '../apps/worker/src/broadcast-policy.js';
import * as fence from '../apps/worker/src/rights-fence.js';

const cutoff=Date.parse('2030-01-02T00:00:00Z');
const source=fs.readFileSync(new URL('../apps/worker/src/broadcaster.js',import.meta.url),'utf8');
// Exact historical #12 broadcaster, kept as inert test text (never imported).
const originalBytes=fs.readFileSync(new URL('./fixtures/broadcaster-before-rights.txt',import.meta.url));
assert.equal(createHash('sha1').update('blob '+originalBytes.length+'\0').update(originalBytes).digest('hex'),'dcf65714d387f9a84c5c9094fbe5fb44cf54713d');
const original=originalBytes.toString('utf8');
const idA='11111111-1111-4111-8111-111111111111',idB='22222222-2222-4222-8222-222222222222';
const row=(id=idA,slug='a',company='tenant-a',date='2030-01-01')=>({id,station_slug:slug,company_id:company,is_active:true,license_verified:true,
 commercial_allowed:true,streaming_allowed:true,license_type:'Synthetic permission',license_proof_url:'https://fixture.invalid/proof',rights_holder:'Synthetic',
 audio_file_path:`uploads/${id}.mp3`,license_expires_at:date});
function harness(raw=source,initial=cutoff-2000){
 let wall=initial,mono=0,id=0,now=0,readError=false,rows=[],stopAllowed=true,holdFile=null,holdRename=null,holdStop=null,holdQuery=null;
 const timers=new Map(),jobs=new Map(),heldMounts=new Set(),expiredAtRead=new Map(),calls=[],events=[];
 const rightsNow=fence.createRightsClock({wall:()=>wall,mono:()=>mono});
 const setTimer=(fn,ms)=>{timers.set(++id,{fn,due:mono+ms});return id;},clearTimer=x=>timers.delete(x);
 const child=()=>{const c=new EventEmitter();c.stdout=new EventEmitter();c.stdout.setEncoding=()=>{};c.exitCode=null;c.signalCode=null;return c;};
 const scope={
  ...fence,rightsNow,createDeadlineGuard:options=>fence.createDeadlineGuard({...options,setTimer,clearTimer}),jobs,expiredAtRead,canBroadcastTrack,safeMount,
  busy:false,stopping:false,lockLossPromise:null,lockLossDraining:false,catalogEpoch:0,
  lockManager:{heldMounts,lost:false,has:slug=>heldMounts.has(slug),async acquire(slug){heldMounts.add(slug);return true;},async release(slug){heldMounts.delete(slug);calls.push('release:'+slug);},async verify(){return true;}},
  pool:{async query(){calls.push('query');const captured=rows;if(holdQuery)await holdQuery;if(readError)throw Error('synthetic catalog error');return {rows:captured};}},
  mkdir:async()=>{},resolve,MEDIA_DIR:'/inert',PLAYLIST_DIR:'/inert',ffconcatFile:()=>'',randomUUID:()=>String(++now),
  async resolveManagedAudioFile(path){calls.push('file:'+path);if(holdFile&&path.includes(holdFile.id))await holdFile.promise;return {file:'/inert/'+path};},
  async writeFile(){calls.push('write');},async rename(){calls.push('rename');if(holdRename)await holdRename;},async rm(){},
  playlistSignature:tracks=>JSON.stringify(tracks.map(x=>[x.id,x.file])),shuffleTracks:tracks=>tracks,
  async stopChild(c){calls.push('stop');if(holdStop)await holdStop;if(!stopAllowed)return false;c.exitCode=0;c.emit('exit',0,null);return true;},
  spawn(){calls.push('spawn');return child();},process:{env:{}},ICECAST_HOST:'fixture.invalid',ICECAST_PORT:8000,SOURCE_PASSWORD:'synthetic',BITRATE:'128k',
  PROGRESS_STATS_PERIOD_SECONDS:5,PROGRESS_TIMEOUT_MS:45000,
  createFfmpegProgressMonitor:()=>({start(){},stop(){},write(){}}),nextBroadcastRestartAttempt:x=>x+1,broadcastRestartDelayMs:()=>1000,
  icecastOutputArgs:()=>[],Date:class extends Date{static now(){return wall;}},console:{log(){},info(...x){events.push(x.join(' '));},error(){},warn(){}},
  async drainLostMounts(){throw Error('unexpected lock-loss test');}
 };
 const body=raw.slice(raw.indexOf('function requestStalledChildStop'),raw.indexOf('let shutdownPromise;'));
 const tick=vm.runInNewContext(body+'\ntick',scope);
 const settle=async()=>{for(let i=0;i<6;i++)await new Promise(setImmediate);};
 return {jobs,calls,events,heldMounts,tick,timers,settle,setRows:x=>{rows=x;},failRead:x=>{readError=x;},stopAllowed:x=>{stopAllowed=x;},
  holdFile(id,promise){holdFile={id,promise};},unholdFile(){holdFile=null;},holdRename(promise){holdRename=promise;},holdStop(promise){holdStop=promise;},holdQuery(promise){holdQuery=promise;},jump(ms){mono+=ms;wall+=ms;},
  async advance(ms,wallDelta=ms){mono+=ms;wall+=wallDelta;for(let j=0;j<50;j++){const due=[...timers].filter(([,t])=>t.due<=mono);if(!due.length)break;for(const [k,t] of due)if(timers.delete(k))t.fn();await settle();}},
  active:slug=>Boolean(jobs.get(slug)?.child&&jobs.get(slug).child.exitCode===null)};
}
function deferred(){let resolve;const promise=new Promise(r=>{resolve=r});return {promise,resolve};}

test('original source witnesses date-object rejection and known expiry loop surviving failed query',async()=>{
 const date=new Date('2030-01-01T00:00:00Z');
 assert.equal(canBroadcastTrack({...row(),license_expires_at:date},new Date(cutoff-10)).allowed,false);
 const f=harness(original);f.setRows([row()]);await f.tick();assert.equal(f.active('a'),true);
 f.failRead(true);await f.advance(3000);await f.tick();assert.equal(f.active('a'),true);
});
test('strict canonical date projection source and UTC inclusive expiry, invalid dates not perpetual',()=>{
 assert.match(source,/CASE WHEN t\.license_expires_at IS NULL THEN NULL WHEN t\.license_expires_at BETWEEN DATE '0001-01-01' AND DATE '9999-12-31' THEN to_char\(t\.license_expires_at,'YYYY-MM-DD'\) ELSE 'invalid' END AS license_expires_at/);
 assert.equal(fence.rightsCutoff(row()),cutoff);
 for(const date of ['2030-02-30','0000-01-01','infinity','2030-01-01junk',new Date(),undefined,''])assert.equal(fence.rightsCutoff({...row(),license_expires_at:date}),-Infinity);
 assert.equal(fence.rightsCutoff(row(idA,'a','tenant-a',null)),null);
 assert.equal(fence.normalizeRightsSnapshot([row()],cutoff-1).size,1);assert.equal(fence.normalizeRightsSnapshot([row()],cutoff).size,0);
});
test('known finite deadline independently stops while query fails, retains lock until positive stop',async()=>{
 const f=harness();f.setRows([row()]);await f.tick();assert.equal(f.active('a'),true);
 f.failRead(true);f.stopAllowed(false);await f.advance(3000);await f.tick();
 assert.equal(f.active('a'),true);assert.equal(f.heldMounts.has('a'),true);assert.ok(f.calls.includes('stop'));assert.ok(f.jobs.get('a').rightsGuard.expired);
 f.stopAllowed(true);await f.advance(1000);assert.equal(f.jobs.has('a'),false);assert.equal(f.heldMounts.has('a'),false);
 f.failRead(false);await f.tick();assert.equal(f.calls.filter(x=>x==='spawn').length,1);
});
test('known deadline is not extended by healthy new metadata, actual monotonic rollback still cuts off',async()=>{
 const f=harness();f.setRows([row()]);await f.tick();f.setRows([row(idA,'a','tenant-a','2030-01-03')]);await f.tick();
 assert.equal(f.jobs.get('a').rightsGuard.deadline,cutoff);await f.advance(3000,-100000);
 assert.equal(f.active('a'),false);await f.tick();assert.equal(f.active('a'),true);
});
test('expiry crossing while resolving file or publishing playlist cannot start stale snapshot',async()=>{
 for(const phase of ['file','rename']){
  const f=harness();const gate=deferred();f.setRows([row()]);if(phase==='file')f.holdFile(idA,gate.promise);else f.holdRename(gate.promise);
  const poll=f.tick();await f.settle();await f.advance(3000);gate.resolve();await poll;assert.equal(f.calls.filter(x=>x==='spawn').length,0);
 }
});
test('observed revoked/missing/path/tenant changes stop prior loop before unrelated slow file resolution',async()=>{
 for(const replacement of [
  [row(idB,'b','tenant-b',null)],
  [{...row(),license_verified:false},row(idB,'b','tenant-b',null)],
  [{...row(),audio_file_path:`uploads/${idB}.mp3`},row(idB,'b','tenant-b',null)],
  [row(idA,'a','tenant-b',null),row(idB,'b','tenant-b',null)]
 ]){
  const f=harness();f.setRows([row(idA,'a','tenant-a',null)]);await f.tick();assert.equal(f.active('a'),true);
  const gate=deferred();f.holdFile(idB,gate.promise);f.setRows(replacement);const poll=f.tick();await f.settle();
  assert.ok(f.calls.includes('stop'));assert.equal(f.active('a'),false);gate.resolve();await poll;
 }
});
test('same mount duplicates and cross-scope identity contradiction quarantined; same-scope multi-mount allowed',()=>{
 const now=cutoff-1,first=row();
 assert.equal(fence.normalizeRightsSnapshot([first,{...first,license_verified:false}],now).size,0);
 assert.equal(fence.normalizeRightsSnapshot([first,row(idA,'b','different','2030-01-01')],now).size,0);
 assert.equal(fence.normalizeRightsSnapshot([first,{...row(idA,'b'),license_verified:false}],now).size,0);
 assert.equal(fence.normalizeRightsSnapshot([first,row(idA,'b')],now).size,2);
});
test('malformed successful result cannot remove finite existing guard; clock rollback cannot reduce local time',()=>{
 let wall=1000,mono=0;const now=fence.createRightsClock({wall:()=>wall,mono:()=>mono});assert.equal(now(),1000);wall=100;mono=50;assert.equal(now(),1050);
 mono=20;assert.equal(now(),Infinity);assert.throws(()=>fence.normalizeRightsSnapshot(null,5));assert.throws(()=>fence.normalizeRightsSnapshot([],Infinity));
});

test('cutoff crossing during an already owned same-read revocation stop fences that read',async()=>{
 const f=harness();f.setRows([row()]);await f.tick();assert.equal(f.active('a'),true);
 const gate=deferred();f.holdStop(gate.promise);f.setRows([row(idB,'a','tenant-a',null)]);
 const poll=f.tick();await f.settle();assert.ok(f.calls.includes('stop'));
 // Model a delayed timer callback; stop confirmation must itself observe.
 f.jump(3000);gate.resolve();await poll;
 assert.equal(f.calls.filter(x=>x==='spawn').length,1);assert.equal(f.active('a'),false);
 await f.tick();assert.equal(f.calls.filter(x=>x==='spawn').length,2);assert.equal(f.active('a'),true);
});

test('query dispatched before installed cutoff cannot authorize a replacement after its delayed response',async()=>{
 const f=harness();f.setRows([row()]);await f.tick();assert.equal(f.active('a'),true);
 const gate=deferred();f.setRows([row(idA,'a','tenant-a','2030-01-03')]);f.holdQuery(gate.promise);
 const pending=f.tick();await f.settle();await f.advance(3000);assert.equal(f.active('a'),false);
 gate.resolve();await pending;assert.equal(f.calls.filter(x=>x==='spawn').length,1);
 f.holdQuery(null);await f.tick();assert.equal(f.calls.filter(x=>x==='spawn').length,2);
});
test('observed revocation of perpetual installed job owns an independent stop retry despite failed polls',async()=>{
 const f=harness();f.setRows([row(idA,'a','tenant-a',null)]);await f.tick();assert.equal(f.active('a'),true);
 f.stopAllowed(false);f.setRows([{...row(idA,'a','tenant-a',null),license_verified:false}]);await f.tick();
 assert.equal(f.active('a'),true);assert.equal(f.heldMounts.has('a'),true);assert.ok(f.jobs.get('a').rightsGuard.expired);
 f.failRead(true);f.stopAllowed(true);await f.advance(1000);await f.tick();
 assert.equal(f.jobs.has('a'),false);assert.equal(f.heldMounts.has('a'),false);assert.equal(f.calls.filter(x=>x==='spawn').length,1);
});
