import test from 'node:test';
import assert from 'node:assert/strict';
import { previewPlayout, QueuePreviewError } from '../apps/worker/src/queue-preview.js';

const time = Date.parse('2026-12-24T12:00:00Z');
const scope = {company:{id:'a',is_active:true},station:{id:'station-a',company_id:'a',slug:'station-a',is_active:true},
  revision:7,categories:[{id:'news-free',company_id:'a'},{id:'other',company_id:'a'},{id:'foreign',company_id:'b'}]};
const demand=(instantMs=time,overrides={})=>({companyId:'a',stationId:'station-a',revision:7,instantMs,
  kind:'scheduled',ruleId:'rule-1',categoryId:'news-free',...overrides});
const track=(id,overrides={})=>({id,company_id:'a',category_id:'news-free',title:'Track '+id,artist:'Artist '+id,
  is_active:true,license_verified:true,commercial_allowed:true,streaming_allowed:true,license_type:'fixture',
  license_proof_url:'https://rights.invalid/proof',rights_holder:'Synthetic fixture',
  audio_file_path:'uploads/00000000-0000-0000-0000-'+String(id).padStart(12,'0')+'.mp3',...overrides});
const uploads=tracks=>new Map(tracks.map(x=>[x.id,x.audio_file_path]));
const preview=(tracks, overrides={})=>previewPlayout({scope,demands:[demand()],tracks,
  verifiedUploads:uploads(tracks),...overrides});

test('scope, revision and explicit category request fail closed; unscheduled never guesses',()=>{
  const t=[track('1')];
  for(const d of [demand(time,{companyId:'b'}),demand(time,{stationId:'other'}),
    demand(time,{revision:6}),demand(time,{categoryId:'foreign'}),demand(time,{categoryId:'unknown'})]){
    assert.throws(()=>preview(t,{demands:[d]}),QueuePreviewError);
  }
  assert.throws(()=>preview(t,{scope:{...scope,station:{...scope.station,is_active:false}}}),/invalid_scope/);
  const x=preview(t,{demands:[demand(time,{kind:'unscheduled',ruleId:null,categoryId:null})]});
  assert.deepEqual([x.entries[0].kind,x.entries[0].reason,x.entries[0].trackId],['standby','unscheduled',null]);
});

test('rights metadata, tenant and category, managed path and actual file evidence gate every candidate',()=>{
  const tracks=[track('1'),track('2',{company_id:'b'}),track('3',{category_id:'other'}),
    track('4',{category_id:'foreign'}),track('5',{license_verified:false}),track('6',{commercial_allowed:false}),
    track('7',{streaming_allowed:false}),track('8',{is_active:false}),track('9',{license_proof_url:'http://rights.invalid'}),
    track('10',{audio_file_path:'../unsafe.mp3'}),track('11',{rights_holder:''}),track('12',{license_type:''}),
    track('13',{license_expires_at:'2026-12-23'}),track('14',{license_expires_at:'2026-02-30'}),track('15')];
  const evidence=uploads(tracks);evidence.delete('15');
  const result=preview(tracks,{verifiedUploads:evidence});
  assert.equal(result.entries[0].trackId,'1');
  assert.equal(preview(tracks.slice(1),{verifiedUploads:evidence}).entries[0].reason,'no_eligible_track');
  evidence.set('1',track('99').audio_file_path);
  assert.equal(preview(tracks,{verifiedUploads:evidence}).entries[0].kind,'standby');
  assert.equal(preview([track('1'),track('1',{license_verified:false})]).entries[0].kind,'standby');
});

test('UTC expiry is inclusive through the licensed date and rechecked at every intended start',()=>{
  const tracks=[track('1',{license_expires_at:'2026-12-24'})];
  const times=[Date.parse('2026-12-24T23:59:59Z'),Date.parse('2026-12-25T00:00:00Z')];
  const p=preview(tracks,{demands:times.map(t=>demand(t))});
  assert.deepEqual(p.entries.map(e=>[e.kind,e.trackId]),[['planned_track','1'],['standby',null]]);
  assert.throws(()=>preview(tracks,{demands:[demand(time),demand(time)]}),/unordered/);
});

test('avoid repeated track, artist and title where feasible; explicit fallback never relaxes rights or category',()=>{
  const a=track('1',{artist:' Artist  A ',title:'Song A'}),
    b=track('2',{artist:'artist a',title:'Song B'}),
    c=track('3',{artist:'Other',title:'song a'}),
    d=track('4',{artist:'Fresh',title:'Fresh'});
  const history=[{kind:'played',companyId:'a',stationId:'station-a',trackId:'1',artist:'Artist A',title:'Song A',instantMs:time-100}];
  assert.equal(preview([a,b,c,d],{history}).entries[0].trackId,'4');
  const relaxed=preview([a,b,c],{history}).entries[0];
  assert.ok(['2','3'].includes(relaxed.trackId));assert.equal(relaxed.reason,'artist_or_title_repeat_relaxed');
  const last=preview([a],{history}).entries[0];assert.equal(last.trackId,'1');assert.equal(last.reason,'track_repeat_relaxed');
  const denied=preview([{...a,streaming_allowed:false}],{history}).entries[0];assert.equal(denied.kind,'standby');
});

test('foreign, future and nonplayed history cannot influence preview selection',()=>{
  const tracks=[track('1'),track('2')];
  const baseline=preview(tracks);
  const history=[
    {kind:'played',companyId:'b',stationId:'station-a',trackId:'1',artist:'Artist 1',title:'Track 1',instantMs:time-1},
    {kind:'preview',companyId:'a',stationId:'station-a',trackId:'2',artist:'Artist 2',title:'Track 2',instantMs:time-1},
    {kind:'played',companyId:'a',stationId:'station-a',trackId:'1',artist:'Artist 1',title:'Track 1',instantMs:time+1},
    {kind:'played',companyId:'a',stationId:'station-b',trackId:'2',artist:'Artist 2',title:'Track 2',instantMs:time-1}
  ];
  assert.deepEqual(preview(tracks,{history}),baseline);
});

test('deterministic across inventory order with ordered instant/revision signature and no raw proof or file names',()=>{
  const tracks=[track('1'),track('2'),track('3'),track('4')],demands=[demand(),demand(time+60_000)];
  const result=preview(tracks,{demands});
  assert.deepEqual(preview([...tracks].reverse(),{demands}),result);
  assert.notEqual(result.signature,preview(tracks,{demands:[demand(time+1),demand(time+60_001)]}).signature);
  assert.notEqual(result.signature,preview(tracks,{scope:{...scope,revision:8},demands:demands.map(x=>({...x,revision:8}))}).signature);
  assert.notEqual(result.entries[0].trackId,result.entries[1].trackId);
  assert.equal(result.kind,'preview');assert.ok(Object.isFrozen(result.entries));
  assert.doesNotMatch(JSON.stringify(result),/rights\.invalid|uploads\/|https:/);
});

test('1,000 deterministic planned selections never escape rights, company, category or repeat window when feasible',()=>{
  const valid=Array.from({length:8},(_,i)=>track(String(i+1)));
  const all=[...valid,track('90',{company_id:'b'}),track('91',{category_id:'other'}),track('92',{license_verified:false}),
    track('93',{license_expires_at:'2026-12-23'}),track('94')];
  const evidence=uploads(all);evidence.delete('94');
  for(let seed=0;seed<10;seed++){
    const demands=Array.from({length:100},(_,i)=>demand(time+i*60_000));
    const p=preview(all,{demands,verifiedUploads:evidence,seed:String(seed)});
    const output=p.entries.map(x=>x.trackId);
    assert.equal(output.length,100);
    for(let i=0;i<output.length;i++){
      assert.ok(valid.some(x=>x.id===output[i]));
      assert.ok(!output.slice(Math.max(0,i-3),i).includes(output[i]));
      assert.equal(p.entries[i].reason,'repeat_window_respected');
    }
  }
});

test('bounds, invalid instants and malformed inputs reject without partial output',()=>{
  const tracks=[track('1')];
  assert.throws(()=>preview(tracks,{demands:Array(257).fill(demand())}),/invalid_preview_input/);
  assert.throws(()=>preview(tracks,{demands:[demand(NaN)]}),/invalid_or_unordered_instant/);
  assert.throws(()=>preview(tracks,{repeatWindow:0}),/invalid_preview_input/);
  assert.throws(()=>preview(tracks,{verifiedUploads:{}}),/invalid_preview_input/);
});
