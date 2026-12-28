import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { canBroadcastTrack } from '../apps/api/src/policy.js';
import { planOfflineRundown } from '../apps/worker/src/offline-rundown-plan.js';

const uuid = n => '00000000-0000-4000-8000-' + n.toString(16).padStart(12, '0');
const COMPANY = uuid(1), FOREIGN = uuid(2);
const STATION = 'fixture-radio';
const START = Date.parse('2026-12-26T23:50:00.000Z');
const MINUTE = 60_000;
const track = (n, overrides={}) => ({
  id: uuid(n), company_id: COMPANY, station_slug: STATION,
  title: 'Synthetic title ' + n, artist: 'Synthetic artist ' + n,
  is_active: true, license_verified: true, commercial_allowed: true, streaming_allowed: true,
  license_type: 'Synthetic fixture', license_proof_url: 'https://fixture.invalid/proof',
  license_expires_at: null, rights_holder: 'Synthetic holder',
  audio_file_path: 'uploads/' + uuid(n) + '.mp3', duration_ms: MINUTE, ...overrides
});
const request = (inventory, overrides={}) => ({
  scope: { company_id: COMPANY, station_slug: STATION, company_active: true, station_active: true },
  as_of_ms: START - MINUTE, start_ms: START, end_ms: START + 10 * MINUTE,
  schedule_revision: 'schedule-1', inventory_revision: 'inventory-1', inventory, ...overrides
});
const ids = plan => plan.entries.map(row => row.track_id);
const reasons = plan => plan.entries.map(row => row.reason);
const normalize = value => value.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu, ' ');
function assertPlanBoundary(plan, input) {
  assert.equal(plan.mode,'simulation-only');
  assert.equal(plan.company_id, input.scope.company_id);
  assert.equal(plan.station_slug, input.scope.station_slug);
  assert.equal(plan.window.start_ms,input.start_ms);
  assert.equal(plan.window.end_ms,input.end_ms);
  assert.match(plan.fingerprint,/^[a-f0-9]{64}$/);
  const rows = new Map(input.inventory.map(row=>[row.id,row]));
  let cursor=input.start_ms;
  for (const entry of plan.entries) {
    assert.deepEqual(Object.keys(entry).sort(),['end_ms','reason','start_ms','track_id']);
    const row=rows.get(entry.track_id);
    assert.ok(row);
    assert.equal(row.company_id, COMPANY);
    assert.equal(row.is_active,true);
    assert.equal(entry.start_ms,cursor);
    assert.equal(entry.end_ms-entry.start_ms,row.duration_ms);
    assert.ok(entry.end_ms<=input.end_ms);
    assert.ok(canBroadcastTrack(row,new Date(entry.start_ms)).allowed);
    assert.ok(canBroadcastTrack(row,new Date(entry.end_ms-1)).allowed);
    cursor=entry.end_ms;
  }
  assert.equal(new Set(ids(plan)).size,plan.entries.length);
  for(const exclusion of plan.exclusions) {
    assert.deepEqual(Object.keys(exclusion).sort(),['reason','track_id']);
    assert.ok(rows.has(exclusion.track_id));
    assert.ok(!ids(plan).includes(exclusion.track_id));
  }
  assert.equal(new Set(plan.exclusions.map(row=>row.track_id)).size,plan.exclusions.length);
  if(cursor===input.end_ms)assert.equal(plan.standby,null);
  else {
    assert.equal(plan.standby.start_ms,cursor);
    assert.equal(plan.standby.end_ms,input.end_ms);
    assert.ok(plan.standby.reason);
  }
  assert.ok(plan.entries.length<=(input.max_entries??256));
}
function frozen(value) {
  if(value&&typeof value==='object'){for(const child of Object.values(value))frozen(child);Object.freeze(value);}return value;
}

test('explicit order is deterministic, adjacent equivalent artist/title avoided when possible',()=>{
  const rows=[track(10,{artist:' ArtIst A ',title:'Title one'}),track(11,{artist:'artist a',title:'Title two'}),
    track(12,{artist:'Other artist',title:'title one'}),track(13,{artist:'Third artist',title:'Third song'})];
  const input=frozen(request(rows,{track_ids:[uuid(10),uuid(11),uuid(12),uuid(13)]}));
  const a=planOfflineRundown(input), b=planOfflineRundown(input);
  assert.deepEqual(a,b);
  assert.deepEqual(ids(a),[uuid(10),uuid(13),uuid(11),uuid(12)]);
  assert.deepEqual(reasons(a),['first_eligible','different_artist_and_title','different_artist_and_title','different_artist_and_title']);
  assert.equal(a.standby.reason,'inventory_exhausted');
  assertPlanBoundary(a,input);
});
test('fallback is explicit only when no different artist and title are available',()=>{
  const input=request([track(10,{artist:'ＡＲＴＩＳＴ',title:'one'}),track(11,{artist:'artist',title:'two'})]);
  const p=planOfflineRundown(input);
  assert.deepEqual(ids(p),[uuid(10),uuid(11)]);
  assert.deepEqual(reasons(p),['first_eligible','repeat_unavoidable']);
  assertPlanBoundary(p,input);
});
test('default sorted UUID order ignores inventory arrival order, explicit reorder changes ordered signature',()=>{
  const rows=[track(13),track(11),track(12)];
  const a=planOfflineRundown(request(rows));
  const b=planOfflineRundown(request([...rows].reverse()));
  assert.deepEqual(a,b);
  const c=planOfflineRundown(request(rows,{track_ids:[uuid(13),uuid(12),uuid(11)]}));
  assert.deepEqual(ids(c),[uuid(13),uuid(12),uuid(11)]);
  assert.notEqual(a.fingerprint,c.fingerprint);
});
test('schedule, inventory revision, window and considered metadata change the plan fingerprint',()=>{
  const rows=[track(10),track(11)];
  const base=planOfflineRundown(request(rows));
  const variants=[request(rows,{schedule_revision:'schedule-2'}),request(rows,{inventory_revision:'inventory-2'}),
    request(rows,{start_ms:START+1}),request(rows,{as_of_ms:START-10}),
    request([{...rows[0],license_proof_url:'https://fixture.invalid/other-proof'},rows[1]])];
  for(const variant of variants)assert.notEqual(planOfflineRundown(variant).fingerprint,base.fingerprint);
  const output=JSON.stringify(base);
  for(const secret of [rows[0].title,rows[0].artist,rows[0].license_proof_url,rows[0].audio_file_path,rows[0].rights_holder])assert.ok(!output.includes(secret));
});
test('foreign scope, conflicting aliases and malformed or duplicate identities reject the entire snapshot',()=>{
  for(const rows of [
    [track(10),track(11,{company_id:FOREIGN})],
    [track(10,{companyId:FOREIGN})],
    [track(10,{station_slug:'other-radio'})],
    [track(10,{stationSlug:'other-radio'})],
    [track(10),track(10)],
    [track(10),track(11,{audio_file_path:'uploads/'+uuid(10)+'.mp3'})],
    [track(10,{id:uuid(10)+'\n'})],
    [track(10,{id:'not-a-uuid'})],
    [track(10),null],
    new Array(1)
  ]) assert.throws(()=>planOfflineRundown(request(rows)),TypeError);
  for(const scope of [
    {company_id:COMPANY+'\n',station_slug:STATION,company_active:true,station_active:true},
    {company_id:COMPANY,station_slug:STATION+'\n',company_active:true,station_active:true},
    {company_id:COMPANY,station_slug:STATION,company_active:1,station_active:true},
    {company_id:COMPANY,companyId:FOREIGN,station_slug:STATION,company_active:true,station_active:true},
    {company_id:COMPANY,station_slug:STATION,stationSlug:'other-radio',company_active:true,station_active:true},
    {company_id:COMPANY,station_slug:STATION,company_active:true,companyActive:false,station_active:true},
    {company_id:COMPANY,station_slug:STATION,company_active:true,station_active:true,stationActive:false},
    {company_id:COMPANY,station_slug:STATION,company_active:true,station_active:true,stationId:'unexpected'}
  ])assert.throws(()=>planOfflineRundown(request([],{scope})),TypeError);
  for(const track_ids of [[uuid(10),uuid(10)],[uuid(20)],[uuid(10)+'\n'],new Array(1)]){
    assert.throws(()=>planOfflineRundown(request([track(10)],{track_ids})),TypeError);
  }
});
test('explicit empty order and inactive scopes yield standby, never auto-fill or attach media',()=>{
  const rows=[track(10)];
  const empty=planOfflineRundown(request(rows,{track_ids:[]}));
  assert.deepEqual(empty.entries,[]);assert.equal(empty.standby.reason,'playlist_empty');
  for(const flags of [{company_active:false,station_active:true},{company_active:true,station_active:false}]){
    const input=request(rows,{scope:{company_id:COMPANY,station_slug:STATION,...flags}});
    const p=planOfflineRundown(input);assert.deepEqual(p.entries,[]);assert.equal(p.standby.reason,flags.company_active?'station_inactive':'company_inactive');assertPlanBoundary(p,input);
  }
});
test('rights evaluated at slot start and final millisecond, UTC date-inclusive boundary',()=>{
  const start=Date.parse('2026-12-26T23:59:00.000Z');
  const rows=[track(10,{license_expires_at:'2026-12-26'}),track(11,{license_expires_at:'2026-12-26'}),
    track(12,{license_expires_at:'2026-12-27'})];
  const input=request(rows,{start_ms:start,end_ms:start+2*MINUTE});
  const p=planOfflineRundown(input);
  assert.deepEqual(ids(p),[uuid(10),uuid(12)]);
  assert.deepEqual(p.exclusions,[{track_id:uuid(11),reason:'rights_not_confirmed_for_slot'}]);
  assert.equal(p.entries[0].end_ms,Date.parse('2026-12-27T00:00:00.000Z'));
  assertPlanBoundary(p,input);
  const crossing=request([track(10,{duration_ms:MINUTE+1,license_expires_at:'2026-12-26'}),track(11)],{start_ms:start,end_ms:start+2*MINUTE});
  const c=planOfflineRundown(crossing);
  assert.deepEqual(ids(c),[uuid(11)]);
  assert.deepEqual(c.exclusions,[{track_id:uuid(10),reason:'rights_not_confirmed_for_slot'}]);
  assert.equal(c.standby.reason,'no_eligible_track_fits');
  assertPlanBoundary(c,crossing);
});
test('invalid, missing and unverified runtime metadata fail closed, no silent duration inference',()=>{
  const rows=[
    track(10,{is_active:false}),track(11,{is_active:'true'}),track(12,{duration_ms:undefined,audio_file_size:100000}),
    track(13,{duration_ms:0}),track(14,{duration_ms:NaN}),track(15,{duration_ms:1.5}),
    track(16,{duration_ms:6*3600000+1}),track(17,{license_expires_at:'2026-11-31'}),track(18,{license_expires_at:undefined}),
    track(19,{license_verified:false}),track(20,{commercial_allowed:false}),track(21,{streaming_allowed:false}),
    track(22,{license_proof_url:'http://fixture.invalid/rights'}),track(23,{license_proof_url:'https://user@fixture.invalid/rights'}),
    track(24,{audio_file_path:'uploads/'+uuid(24)+'.mp3\n'}),track(25,{audio_file_path:'uploads/'+'-'.repeat(36)+'.mp3'}),
    track(26,{artist:'\ud800'}),track(27,{title:' '.repeat(1)}),track(28,{license_proof_url:'x'.repeat(1001)}),
    track(29,{rights_holder:''}),
    track(31,{licenseVerified:false}),track(32,{durationMs:MINUTE+1}),track(33,{isActive:false}),
    track(34,{licenseProof:'https://fixture.invalid/other'}),track(30)
  ];
  const p=planOfflineRundown(request(rows));
  assert.deepEqual(ids(p),[uuid(30)]);
  assert.equal(p.exclusions.length,24);
  assertPlanBoundary(p,request(rows));
});
test('explicit missing durations and oversized horizon/limits reject or standby without looping',()=>{
  const rows=[track(10,{duration_ms:2*MINUTE})];
  const p=planOfflineRundown(request(rows,{end_ms:START+MINUTE}));
  assert.deepEqual(p.entries,[]);assert.equal(p.exclusions[0].reason,'window_too_short');
  assert.equal(p.standby.reason,'no_eligible_track_fits');
  for (const input of [
    request(new Array(513)),request(rows,{end_ms:START+24*3600000+1}),
    request(rows,{max_entries:257}),request(rows,{max_entries:0}),request(rows,{as_of_ms:START+1}),
    request(rows,{end_ms:START}),request(rows,{schedule_revision:'revision\n'}),request(rows,{inventory_revision:''}),
    request(rows,{start_ms:NaN}),request(rows,{end_ms:Infinity}),request(rows,{trackIds:[uuid(10)]})
  ])assert.throws(()=>planOfflineRundown(input),TypeError);
});
test('bounded maximum candidate inventory and entry cap terminate explicitly',t=>{
  const input=request(Array.from({length:512},(_,n)=>track(100+n,{duration_ms:1000})),{end_ms:START+24*3600000});
  const before=performance.now(),p=planOfflineRundown(input),elapsed=performance.now()-before;
  assert.equal(p.entries.length,256);assert.equal(p.standby.reason,'entry_limit');
  assertPlanBoundary(p,input);
  t.diagnostic('512 candidates, 256 planned entries, '+elapsed.toFixed(1)+'ms host engine only');
});

// Independent synthetic scenario oracle: valid-shaped records only. It uses
// the actual rights policy and validates both interval endpoints and priority
// against all remaining explicitly ordered candidates. No external media.
test('1000 seeded schedule simulations: scoped eligibility, exact order, repeat preference and bounded output',t=>{
  let planned=0,standby=0,excluded=0;
  for(let seed=1;seed<=1000;seed++){
    let rng=seed>>>0;
    const rand=n=>{rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng%n;};
    const start=Date.parse('2026-12-26T23:55:00.000Z')+rand(12)*MINUTE;
    const rows=Array.from({length:12},(_,i)=>track(100+i,{
      artist:'Synthetic artist '+rand(4),title:'Synthetic title '+rand(5),duration_ms:(rand(5)+1)*MINUTE,
      license_verified:rand(7)!==0,commercial_allowed:rand(6)!==0,streaming_allowed:rand(6)!==0,
      is_active:rand(8)!==0,license_expires_at:[null,'2026-12-26','2026-12-27','2026-12-25'][rand(4)]
    }));
    const order=rows.map(row=>row.id);
    for(let i=order.length-1;i>0;i--){const j=rand(i+1);[order[i],order[j]]=[order[j],order[i]];}
    const input=frozen(request(rows,{track_ids:order,start_ms:start,end_ms:start+(rand(20)+1)*MINUTE,max_entries:rand(8)+1}));
    const p=planOfflineRundown(input);
    assert.deepEqual(p,planOfflineRundown(input));
    assertPlanBoundary(p,input);
    let cursor=input.start_ms,previous=null;
    const remaining=order.map(id=>rows.find(row=>row.id===id));
    for(const entry of p.entries){
      const eligible=remaining.filter(row=>row.is_active &&
        cursor+row.duration_ms<=input.end_ms&&canBroadcastTrack(row,new Date(cursor)).allowed&&canBroadcastTrack(row,new Date(cursor+row.duration_ms-1)).allowed);
      const different=previous&&eligible.find(row=>normalize(row.artist)!==normalize(previous.artist)&&normalize(row.title)!==normalize(previous.title));
      const expected=different||eligible[0];
      assert.equal(entry.track_id,expected.id,'seed '+seed);
      assert.equal(entry.reason,previous?(different?'different_artist_and_title':'repeat_unavoidable'):'first_eligible');
      cursor=entry.end_ms;previous=expected;remaining.splice(remaining.indexOf(expected),1);
    }
    if(cursor<input.end_ms&&p.entries.length<input.max_entries){
      assert.equal(remaining.some(row=>row.is_active&&cursor+row.duration_ms<=input.end_ms&&canBroadcastTrack(row,new Date(cursor)).allowed&&canBroadcastTrack(row,new Date(cursor+row.duration_ms-1)).allowed),false,'seed '+seed+' must not skip feasible candidates');
    }
    planned+=p.entries.length;standby+=Number(p.standby!==null);excluded+=p.exclusions.length;
  }
  assert.ok(planned>1000);
  t.diagnostic('1000 exact seeded plans, '+planned+' planned entries, '+standby+' standby windows, '+excluded+' exclusions');
});
