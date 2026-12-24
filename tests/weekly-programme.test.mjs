import test from 'node:test';
import assert from 'node:assert/strict';
import {validateWeeklyProgramme,programmeAt,ProgrammeValidationError} from '../apps/shared/weekly-programme.js';

const scope = {companyId:'company-a',station:{id:'station-a',company_id:'company-a'},
  categories:[{id:'jazz',company_id:'company-a'},{id:'news',company_id:'company-a'},
    {id:'foreign',company_id:'company-b'}],expectedRevision:4};
const rule = (id='r1',weekday=1,startMinute=540,durationMinutes=120,categoryId='jazz',enabled=true)=>
  ({id,weekday,startMinute,durationMinutes,categoryId,enabled});
const draft = (rules=[rule()], timeZone='Asia/Dushanbe') =>
  ({companyId:'company-a',stationId:'station-a',revision:4,timeZone,rules});
const at = (plan,iso)=>programmeAt(plan,Date.parse(iso));
const code = expected => error=>error instanceof ProgrammeValidationError && error.code===expected;

test('Dushanbe weekday and half-open boundaries match actual UTC instants',()=>{
  const plan=validateWeeklyProgramme(draft(),scope);
  for(const [iso,kind,minute] of [
    ['2026-12-21T03:59:59Z','unscheduled',539],
    ['2026-12-21T04:00:00Z','scheduled',540],
    ['2026-12-21T05:59:59Z','scheduled',659],
    ['2026-12-21T06:00:00Z','unscheduled',660],
    ['2026-12-22T04:00:00Z','unscheduled',540]
  ]){
    const result=at(plan,iso);assert.equal(result.kind,kind);assert.equal(result.localMinute,minute);
    assert.equal(result.categoryId,kind==='scheduled'?'jazz':null);
  }
});

test('adjacent, empty and disabled windows are deterministic',()=>{
  const plan=validateWeeklyProgramme(draft([rule(),rule('r2',1,660,30,'news'),rule('disabled',1,540,90,'news',false)]),scope);
  assert.equal(at(plan,'2026-12-21T05:59:00Z').ruleId,'r1');
  assert.equal(at(plan,'2026-12-21T06:00:00Z').ruleId,'r2');
  assert.equal(at(plan,'2026-12-21T06:30:00Z').kind,'unscheduled');
  assert.equal(at(validateWeeklyProgramme(draft([]),scope),'2026-12-21T04:00:00Z').kind,'unscheduled');
  assert.equal(at(validateWeeklyProgramme(draft([rule('off',1,0,1440,'jazz',false)]),scope),'2026-12-21T04:00:00Z').kind,'unscheduled');
});

test('Sunday overnight wraps to Monday, including conflict across the week boundary',()=>{
  const overnight=rule('sun',7,1380,120,'news');
  const plan=validateWeeklyProgramme(draft([overnight],'UTC'),scope);
  for(const [iso,kind] of [
    ['2026-12-20T22:59:00Z','unscheduled'],['2026-12-20T23:00:00Z','scheduled'],
    ['2026-12-21T00:59:59Z','scheduled'],['2026-12-21T01:00:00Z','unscheduled']
  ]) assert.equal(at(plan,iso).kind,kind);
  assert.throws(()=>validateWeeklyProgramme(draft([overnight,rule('mon',1,0,60)]),scope),code('overlapping_windows'));
  assert.doesNotThrow(()=>validateWeeklyProgramme(draft([overnight,rule('mon',1,60,60)]),scope));
});

test('ordinary overnight and full-day windows do not silently extend past their end',()=>{
  const plan=validateWeeklyProgramme(draft([rule('night',2,1380,120),rule('day',4,0,1440,'news')],'UTC'),scope);
  assert.equal(at(plan,'2026-12-22T23:00:00Z').ruleId,'night');
  assert.equal(at(plan,'2026-12-23T00:59:00Z').ruleId,'night');
  assert.equal(at(plan,'2026-12-23T01:00:00Z').kind,'unscheduled');
  assert.equal(at(plan,'2026-12-24T00:00:00Z').ruleId,'day');
  assert.equal(at(plan,'2026-12-24T23:59:00Z').ruleId,'day');
  assert.equal(at(plan,'2026-12-25T00:00:00Z').kind,'unscheduled');
});

test('spring DST gap never invents a nonexistent local minute',()=>{
  const plan=validateWeeklyProgramme(draft([rule('gap',7,120,60)],'America/New_York'),scope);
  assert.equal(at(plan,'2026-03-08T06:59:00Z').localMinute,119);
  assert.equal(at(plan,'2026-03-08T06:59:00Z').kind,'unscheduled');
  assert.equal(at(plan,'2026-03-08T07:00:00Z').localMinute,180);
  assert.equal(at(plan,'2026-03-08T07:00:00Z').kind,'unscheduled');
  const long=validateWeeklyProgramme(draft([rule('bridge',7,90,120)],'America/New_York'),scope);
  assert.equal(at(long,'2026-03-08T06:30:00Z').kind,'scheduled');
  assert.equal(at(long,'2026-03-08T07:29:00Z').kind,'scheduled');
  assert.equal(at(long,'2026-03-08T07:30:00Z').kind,'unscheduled');
});

test('fall DST repeated local hour is evaluated for both real instants without a fake playback event',()=>{
  const plan=validateWeeklyProgramme(draft([rule('repeat',7,60,60)],'America/New_York'),scope);
  const first=at(plan,'2026-11-01T05:30:00Z'),second=at(plan,'2026-11-01T06:30:00Z');
  assert.equal(first.localMinute,90);assert.equal(second.localMinute,90);
  assert.equal(first.ruleId,'repeat');assert.equal(second.ruleId,'repeat');
  assert.notEqual(first.instantMs,second.instantMs);
  assert.equal(at(plan,'2026-11-01T07:00:00Z').kind,'unscheduled');
});

test('tenant scope, category and revision controls fail closed before preview',()=>{
  assert.throws(()=>validateWeeklyProgramme({...draft(),companyId:'company-b'},scope),code('scope_mismatch'));
  assert.throws(()=>validateWeeklyProgramme({...draft(),stationId:'station-else'},scope),code('scope_mismatch'));
  assert.throws(()=>validateWeeklyProgramme({...draft(),revision:3},scope),code('stale_revision'));
  assert.throws(()=>validateWeeklyProgramme(draft([rule('bad',1,0,60,'foreign')]),scope),code('category_outside_scope'));
  assert.throws(()=>validateWeeklyProgramme(draft(),{...scope,station:{...scope.station,company_id:'company-b'}}),code('invalid_scope'));
  assert.throws(()=>validateWeeklyProgramme(draft([rule('missing',1,0,60,'missing')]),scope),code('category_outside_scope'));
});

test('reject invalid windows, duplicates, timezones, and nested overlaps',()=>{
  for(const spec of [rule('x',0),rule('x',8),rule('x',1,-1),rule('x',1,1440),
      rule('x',1,0,0),rule('x',1,0,1441),rule('x',1,0,.5),{...rule(),enabled:'true'}]){
    assert.throws(()=>validateWeeklyProgramme(draft([spec]),scope),code('invalid_rule_window'));
  }
  assert.throws(()=>validateWeeklyProgramme(draft([rule(),rule()]),scope),code('invalid_rule_id'));
  for(const zone of ['','Mars/Station','+05:00','EST']){
    assert.throws(()=>validateWeeklyProgramme(draft([],zone),scope),code('invalid_timezone'));
  }
  assert.throws(()=>validateWeeklyProgramme(draft([rule('broad',1,100,300),rule('inside',1,200,40)]),scope),code('overlapping_windows'));
  assert.throws(()=>validateWeeklyProgramme(draft(Array.from({length:257},(_,i)=>rule('r'+i,1,0,1,'jazz',false))),scope),code('invalid_rules'));
});

test('preview accepts only a validated immutable snapshot and explicit epoch milliseconds',()=>{
  const source=draft(),plan=validateWeeklyProgramme(source,scope);
  source.rules[0].categoryId='foreign';
  assert.equal(at(plan,'2026-12-21T04:00:00Z').categoryId,'jazz');
  assert.ok(Object.isFrozen(plan));assert.ok(Object.isFrozen(plan.rules));assert.ok(Object.isFrozen(plan.rules[0]));
  assert.throws(()=>programmeAt(source,0),code('unvalidated_programme'));
  for(const bad of ['2026-12-21T04:00:00Z',NaN,Infinity,9e15,1.5]){
    assert.throws(()=>programmeAt(plan,bad),code('invalid_instant'));
  }
});
