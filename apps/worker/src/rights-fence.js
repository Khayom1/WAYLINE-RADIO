import { canBroadcastTrack, isValidDateOnly } from '../../api/src/policy.js';
import { safeMount } from './broadcast-policy.js';

// A local nondecreasing effective wall clock. This protects observed clock
// rollback only within one process; it is not a durable DB or receiver clock.
export function createRightsClock({wall=Date.now,mono=()=>performance.now()}={}){
  let previous=wall(),lastMono=mono();
  let usable=Number.isFinite(previous)&&Number.isFinite(lastMono);
  return ()=>{
    const w=wall(),m=mono();
    if(!usable||!Number.isFinite(w)||!Number.isFinite(m)||m<lastMono){usable=false;return Infinity;}
    previous=Math.max(w,previous+(m-lastMono));lastMono=m;
    return previous;
  };
}

// The SQL projection deliberately distinguishes NULL (no finite date) from
// invalid/out-of-range values; no Date coercion or truncation.
export function rightsCutoff(track){
  const date=track?.license_expires_at;
  if(date===null)return null;
  if(typeof date!=='string'||date.slice(0,4)==='0000'||!isValidDateOnly(date))return -Infinity;
  return Date.parse(date+'T00:00:00.000Z')+86_400_000;
}
export function earliestCutoff(tracks){
  let earliest=null;
  for(const track of tracks){
    const cutoff=track.cutoff;
    if(cutoff!==null)earliest=earliest===null?cutoff:Math.min(earliest,cutoff);
  }
  return earliest;
}
export function cutoffReached(cutoff,now){
  return !Number.isFinite(now)||(cutoff!==null&&(!Number.isFinite(cutoff)||now>=cutoff));
}

const validId=value=>typeof value==='string'&&value.length>0&&value.length<=128;
// A successful, typed catalog read is shared by invalidation and admission.
// Duplicate track IDs in one mount are contradictory; a track may legitimately
// be in multiple mounts for its same company and same path. Cross-scope or
// conflicting identities are quarantined for every affected mount.
export function normalizeRightsSnapshot(rows,now){
  if(!Array.isArray(rows)||!Number.isFinite(now))throw Error('Rights snapshot unavailable');
  const grouped=new Map(),invalid=new Set(),identities=new Map(),companies=new Map(),seen=new Map();
  for(const track of rows){
    if(!track||!safeMount(track.station_slug))continue;
    const slug=track.station_slug;
    if(!validId(track.id)||!validId(track.company_id)){
      invalid.add(slug);continue;
    }
    if(companies.has(slug)&&companies.get(slug)!==track.company_id)invalid.add(slug);
    companies.set(slug,track.company_id);
    const key=JSON.stringify([slug,track.id]);
    if(seen.has(key))invalid.add(slug);
    seen.set(key,true);
    const identity=JSON.stringify([track.company_id,track.audio_file_path,track.is_active,track.license_verified,
      track.commercial_allowed,track.streaming_allowed,track.license_type,track.license_proof_url,track.rights_holder,track.license_expires_at]);
    const prior=identities.get(track.id);
    if(prior){
      prior.mounts.add(slug);
      if(prior.identity!==identity)prior.conflicting=true;
    }else identities.set(track.id,{identity,mounts:new Set([slug]),conflicting:false});
    const cutoff=rightsCutoff(track);
    if(track.is_active!==true||cutoffReached(cutoff,now)||!canBroadcastTrack(track,new Date(now)).allowed)continue;
    if(!grouped.has(slug))grouped.set(slug,[]);
    grouped.get(slug).push({id:track.id,company:track.company_id,audio_file_path:track.audio_file_path,cutoff});
  }
  for(const item of identities.values())if(item.conflicting)for(const slug of item.mounts)invalid.add(slug);
  for(const slug of invalid)grouped.delete(slug);
  return grouped;
}
export function priorStillAuthorized(installed,observed){
  if(!Array.isArray(installed)||!installed.length||!Array.isArray(observed))return false;
  const keys=new Set(observed.map(x=>JSON.stringify([x.id,x.company,x.audio_file_path])));
  return installed.every(x=>keys.has(JSON.stringify([x.id,x.company,x.audio_file_path])));
}

// One job's finite deadline is sticky and cannot be extended in-place.
// Timers are bounded and exact-ticket fenced; a failed stop remains sticky
// and is retried independently of a blocked or failing catalog poll.
export function createDeadlineGuard({cutoff=null,now,isCurrent,onExpire,stop,
  setTimer=setTimeout,clearTimer=clearTimeout,retryMs=1000}){
  let deadline=cutoff,expired=false,closed=false,ticket=null,stopping=false;
  function cancel(){
    if(ticket!==null){const old=ticket;ticket=null;clearTimer(old.id);}
  }
  function schedule(delay,action){
    cancel();const marker={id:null};ticket=marker;
    marker.id=setTimer(()=>{if(ticket!==marker)return;ticket=null;action();},delay);
  }
  function attempt(){
    if(closed||!isCurrent()||stopping)return;
    stopping=true;
    Promise.resolve().then(()=>closed||!isCurrent()?true:stop()).then(ok=>{
      stopping=false;
      if(!ok&&!closed&&isCurrent())schedule(retryMs,attempt);
    },()=>{
      stopping=false;
      if(!closed&&isCurrent())schedule(retryMs,attempt);
    });
  }
  function invalidate(){
    if(closed||!isCurrent())return;
    if(!expired){expired=true;cancel();onExpire();}
    if(!stopping&&ticket===null)attempt();
  }
  function observe(){
    if(closed||!isCurrent())return;
    if(expired){if(!stopping&&ticket===null)attempt();return;}
    const stamp=now();
    if(cutoffReached(deadline,stamp)){
      invalidate();return;
    }
    if(deadline!==null)schedule(Math.max(1,Math.min(60_000,Math.ceil(deadline-stamp))),observe);
  }
  return {
    observe,invalidate,
    tighten(candidate){
      if(closed||expired)return;
      if(candidate!==null)deadline=deadline===null?candidate:Math.min(deadline,candidate);
      observe();
    },
    close(){closed=true;cancel();},
    get expired(){return expired;},
    get deadline(){return deadline;}
  };
}
