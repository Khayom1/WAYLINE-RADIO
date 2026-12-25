import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as rights from '../apps/worker/src/rights-fence.js';
const source=readFileSync(new URL('../apps/worker/src/broadcaster.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf('const BROADCAST_READINESS'),source.indexOf('let shutdownPromise;'));
function fixture(lossAt=null,mode='loss'){
 const writes=[],renames=[],removes=[],starts=[],messages=[],held=new Set(),jobs=new Map();
 const ctx={...rights,rightsNow:()=>Date.parse('2026-12-25T00:00:00Z'),expiredAtRead:new Map(),catalogEpoch:0,jobs,stopping:false,busy:false,lockLossPromise:null,lockLossDraining:false,PLAYLIST_DIR:'/synthetic',MEDIA_DIR:'/synthetic',randomUUID:()=> 'fixture-uuid-0001',
  pool:{async query(){return {rows:[{station_slug:'fixture',id:'synthetic',company_id:'fixture-owner',audio_file_path:'uploads/11111111-1111-4111-8111-111111111111.mp3',is_active:true,license_verified:true,commercial_allowed:true,streaming_allowed:true,license_type:'Synthetic',license_proof_url:'https://fixture.invalid/proof',rights_holder:'Fixture',license_expires_at:null}]}}},
  safeMount:()=>true,canBroadcastTrack:()=>({allowed:true}),resolveManagedAudioFile:async()=>({file:'opaque'}),
  playlistSignature:()=> 'signature',shuffleTracks:tracks=>tracks,resolve:(d,f)=>d+'/'+f,ffconcatFile:()=> 'synthetic playlist',mkdir:async()=>{},
  lockManager:{lost:false,heldMounts:held,has:s=>held.has(s),verify:async()=>true,acquire:async s=>{held.add(s);return true;},release:async s=>held.delete(s)},
  async writeFile(path){writes.push(path);if(lossAt==='write'){if(mode==='failure')throw Error('write failure');interrupt();}},
  async rename(from,to){renames.push([from,to]);if(lossAt==='rename'){if(mode==='failure')throw Error('rename failure');interrupt();}},
  async rm(path){removes.push(path);},
  startJob(slug,tracks,path,signature){if(lossAt==='spawn'&&mode==='failure')throw Error('spawn failure');starts.push({slug,path,owned:held.has(slug),stopping:ctx.stopping});jobs.set(slug,{playlist:path,signature,installedRights:tracks,rightsGuard:{deadline:null,expired:false,observe(){},tighten(){}},child:{exitCode:null,signalCode:null}});},
  async stopJob(){throw Error('unexpected stop');},
  console:{info(...a){messages.push(a)},error(...a){messages.push(a)}}
 };
 function interrupt(){if(mode==='shutdown')ctx.stopping=true;else{ctx.lockManager.lost=true;held.clear();ctx.lockLossPromise=Promise.resolve();}}
 const tick=vm.runInNewContext(code+'\ntick;',ctx);
 return {tick,writes,renames,removes,starts,messages,held,jobs};
}
test('still-owned mount publishes then starts, unique playlist identity retained',async()=>{const f=fixture();await f.tick();assert.equal(f.starts.length,1);assert.equal(f.starts[0].owned,true);assert.match(f.starts[0].path,/fixture-uuid-0001/);assert.equal(f.renames[0][1],f.starts[0].path);assert.equal(f.removes.length,0);});
for(const step of ['write','rename'])for(const mode of ['loss','shutdown'])test(mode+' during pending '+step+' cannot start a child or remove another owner playlist',async()=>{const f=fixture(step,mode);await f.tick();assert.equal(f.starts.length,0);if(step==='write')assert.equal(f.renames.length,0);else assert.equal(f.renames.length,1);assert.equal(f.jobs.size,0);assert.ok(f.removes.length>=1);assert.ok(f.removes.every(p=>p.includes('fixture-uuid-0001')));assert.ok(!f.removes.includes('/synthetic/fixture.ffconcat'));if(mode==='loss')assert.ok(f.messages.some(a=>String(a[1]).includes('readiness is unknown')));});

for(const step of ['write','rename','spawn'])test('failed '+step+' cleans only candidate path, holds ownership for next poll',async()=>{const f=fixture(step,'failure');await f.tick();assert.equal(f.starts.length,0);assert.equal(f.jobs.size,0);assert.deepEqual([...f.held],['fixture']);assert.equal(f.removes.length,1);assert.match(f.removes[0],/fixture-uuid-0001/);assert.ok(f.messages.some(a=>String(a[1]).includes('readiness is unknown')));});
