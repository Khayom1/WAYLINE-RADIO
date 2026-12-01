import test from 'node:test';
import assert from 'node:assert/strict';
import { canBroadcastTrack, isSafeHttpsUrl, isSafeHttpUrl, isValidDateOnly, isValidIsoTimestamp, validateFeedUrl, normalizeInformationTranslations, normalizeAnnouncementTranslations, normalizeTrackUpdate, normalizeStationDescription, normalizeStationName } from '../apps/api/src/policy.js';

const eligible={is_active:true,license_verified:true,commercial_allowed:true,streaming_allowed:true,license_type:'CC BY 4.0',audio_file_path:'uploads/4d1f4d12-03d6-4c5f-9d4f-5d9c2c9b11a1.mp3',license_proof_url:'https://licenses.example.org/proof',rights_holder:'Test Label'};
test('track is eligible only when every rights condition is explicit',()=>{assert.equal(canBroadcastTrack(eligible).allowed,true);});
test('unverified, non-commercial, non-streaming, insecure URLs and expired tracks are blocked',()=>{
  for(const patch of [{license_verified:false},{commercial_allowed:false},{streaming_allowed:false},{license_expires_at:'2000-01-01'},{audio_file_path:null},{audio_file_path:'../../etc/passwd'},{license_proof_url:'http://licenses.example.org/proof'},{license_proof_url:'https://user:pass@licenses.example.org/proof'}])assert.equal(canBroadcastTrack({...eligible,...patch}).allowed,false);
});
test('RSS feed URLs must use HTTPS and public hosts',()=>{
  assert.equal(validateFeedUrl('https://feeds.example.org/rss.xml').valid,true);
  assert.equal(validateFeedUrl('http://feeds.example.org/rss.xml').valid,false);
  assert.equal(validateFeedUrl('https://127.0.0.1/feed').valid,false);
  assert.equal(validateFeedUrl('https://localhost/feed').valid,false);
});
test('feed validation blocks private IPv6 and mapped loopback addresses',()=>{
  assert.equal(validateFeedUrl('https://[::1]/feed').valid,false);
  assert.equal(validateFeedUrl('https://[fd00::1]/feed').valid,false);
  assert.equal(validateFeedUrl('https://[fe80::1]/feed').valid,false);
  assert.equal(validateFeedUrl('https://[::ffff:127.0.0.1]/feed').valid,false);
});
test('feed validation rejects local suffixes and strips embedded credentials',()=>{
  assert.equal(validateFeedUrl('https://router.local/feed').valid,false);
  assert.equal(validateFeedUrl('https://server.localhost/feed').valid,false);
  const safe=validateFeedUrl('https://user:secret@feeds.example.org/rss');
  assert.equal(safe.valid,true);
  assert.equal(new URL(safe.url).username,'');
  assert.equal(new URL(safe.url).password,'');
});

test('license expiry date remains valid through the stated calendar day',()=>{
  const now=new Date('2026-11-10T18:30:00.000Z');
  assert.equal(canBroadcastTrack({...eligible,license_expires_at:'2026-11-10'},now).allowed,true);
  assert.equal(canBroadcastTrack({...eligible,license_expires_at:'2026-11-09'},now).allowed,false);
  assert.equal(canBroadcastTrack({...eligible,license_expires_at:'2026-02-30'},now).allowed,false);
});

test('feed validation blocks reserved IPv4 and special-purpose IPv6 ranges',()=>{
  for(const ip of ['192.0.0.8','192.0.2.10','198.18.0.1','198.51.100.20','203.0.113.9','224.0.0.1']) assert.equal(validateFeedUrl('https://'+ip+'/feed').valid,false,ip);
  for(const ip of ['[2001:db8::1]','[2001:10::1]','[2001:20::1]','[2001:2::1]','[2001:0002::1]','[64:ff9b::1]']) assert.equal(validateFeedUrl('https://'+ip+'/feed').valid,false,ip);
  assert.equal(validateFeedUrl('https://198.51.99.1/feed').valid,true);
});

test('live broadcast requires a normalized managed MP3 upload',()=>{
  assert.equal(canBroadcastTrack(eligible).allowed,true);
  assert.equal(canBroadcastTrack({...eligible,audio_file_path:null,audio_url:'https://cdn.example.org/song.mp3'}).allowed,false);
  assert.equal(canBroadcastTrack({...eligible,audio_file_path:'uploads/4d1f4d12-03d6-4c5f-9d4f-5d9c2c9b11a1.wav'}).allowed,false);
});

test('license expiry parser rejects impossible or non-canonical dates',()=>{assert.equal(isValidDateOnly('2026-11-10'),true);assert.equal(isValidDateOnly('2026-02-30'),false);assert.equal(isValidDateOnly('2026-2-03'),false);assert.equal(isValidDateOnly('2026-01-01T00:00:00Z'),false);assert.equal(isValidDateOnly(null),false);});

test('feed policy blocks additional deprecated IPv4 and IPv6 special-purpose ranges',()=>{
  for(const ip of ['192.88.99.1','192.31.196.1','192.52.193.1','192.175.48.1']) assert.equal(validateFeedUrl('https://'+ip+'/feed').valid,false,ip);
  for(const ip of ['[2002:c000:0201::1]','[3fff:0:0:0::1]']) assert.equal(validateFeedUrl('https://'+ip+'/feed').valid,false,ip);
});

test('announcement timestamps must be canonical ISO values with a valid date and timezone', () => {
  for (const value of [
    '2026-12-01T12:30:00Z',
    '2026-12-01T12:30+05:00',
    '2026-12-01T12:30:00.123456Z',
    '2026-12-01T12:30:00+14:00'
  ]) assert.equal(isValidIsoTimestamp(value), true, value);
  for (const value of [
    '2026-02-30T12:30:00Z',
    '2026-12-01 12:30:00Z',
    '2026-12-01T25:30:00Z',
    '2026-12-01T12:60:00Z',
    '2026-12-01T12:30:61Z',
    '2026-12-01T12:30:00+14:01',
    '2026-12-01T12:30:00',
    'not-a-date'
  ]) assert.equal(isValidIsoTimestamp(value), false, value);
});


test('track URL metadata accepts safe HTTP(S) references and rejects unsafe schemes or credentials', () => {
  assert.equal(isSafeHttpsUrl('https://licenses.example.org/proof'), true);
  assert.equal(isSafeHttpsUrl('http://licenses.example.org/proof'), false);
  assert.equal(isSafeHttpsUrl('https://user:secret@licenses.example.org/proof'), false);
  assert.equal(isSafeHttpUrl('http://audio.example.org/reference'), true);
  assert.equal(isSafeHttpUrl('https://audio.example.org/reference'), true);
  for (const value of ['javascript:alert(1)', 'file:///etc/passwd', 'https://user:secret@audio.example.org/song.mp3', 'not a URL']) {
    assert.equal(isSafeHttpUrl(value), false, value);
  }
});

test('information translation updates are trimmed and bounded to feed field limits', () => {
  const result = normalizeInformationTranslations({
    title_tg: '  ' + 'T'.repeat(600) + '  ',
    body_ru: ' ' + 'B'.repeat(6000) + ' ',
    title_en: ' English title '
  });
  assert.equal(result.valid, true);
  assert.equal(result.values.title_tg.length, 500);
  assert.equal(result.values.body_ru.length, 5000);
  assert.equal(result.values.title_en, 'English title');
  assert.equal(result.values.body_tg, null);
});

test('information translation updates reject non-text values', () => {
  for (const value of [42, {}, ['text'], true]) {
    assert.equal(normalizeInformationTranslations({ title_tg: value }).valid, false);
  }
});

test('station name updates reject blank and non-text values while preserving omitted names', () => {
  assert.deepEqual(normalizeStationName(undefined), { valid: true, value: null });
  assert.deepEqual(normalizeStationName(null), { valid: true, value: null });
  assert.deepEqual(normalizeStationName('  Radio  '), { valid: true, value: 'Radio' });
  assert.equal(normalizeStationName('   ').valid, false);
  assert.equal(normalizeStationName(123).valid, false);
});

test('station name updates are bounded to the database column length', () => {
  assert.equal(normalizeStationName('R'.repeat(150)).value.length, 120);
});

test('announcement translation updates validate text and respect storage limits', () => {
  const result = normalizeAnnouncementTranslations({
    title_tg: '  ' + 'T'.repeat(400) + '  ',
    body_ru: ' ' + 'B'.repeat(6000) + ' ',
    title_en: ' English title '
  });
  assert.equal(result.valid, true);
  assert.equal(result.values.title_tg.length, 300);
  assert.equal(result.values.body_ru.length, 5000);
  assert.equal(result.values.title_en, 'English title');
  assert.equal(Object.hasOwn(result.values, 'body_tg'), false);
});

test('announcement translation updates reject non-text values', () => {
  for (const value of [42, {}, ['text'], true, null]) {
    assert.equal(normalizeAnnouncementTranslations({ title_tg: value }).valid, false);
  }
});

test('track metadata updates are normalized and revoke stale rights verification', () => {
  const result = normalizeTrackUpdate({
    title: ' New title ', artist: ' Performer ', category: ' Jazz ', license_type: 'CC BY 4.0',
    license_proof_url: 'https://licenses.example.org/proof', license_expires_at: '2027-02-28', commercial_allowed: true
  });
  assert.equal(result.valid, true);
  assert.equal(result.values.title, 'New title');
  assert.equal(result.values.category, 'Jazz');
  assert.equal(result.values.license_verified, false);
});

test('track metadata updates preserve explicit verification only when supplied as a boolean', () => {
  assert.equal(normalizeTrackUpdate({ license_proof_url: 'https://licenses.example.org/proof', license_verified: true }).values.license_verified, true);
  assert.equal(normalizeTrackUpdate({ license_verified: 'yes' }).valid, false);
});

test('track metadata updates reject unsafe URLs, invalid expiry dates and missing required values', () => {
  assert.equal(normalizeTrackUpdate({ license_proof_url: 'http://licenses.example.org/proof' }).valid, false);
  assert.equal(normalizeTrackUpdate({ audio_url: 'https://user:secret@audio.example.org/track.mp3' }).valid, false);
  assert.equal(normalizeTrackUpdate({ license_expires_at: '2027-02-30' }).valid, false);
  assert.equal(normalizeTrackUpdate({ title: '   ' }).valid, false);
  assert.equal(normalizeTrackUpdate({}).valid, false);
});


test('station descriptions are normalized and reject non-text values', () => {
  assert.deepEqual(normalizeStationDescription(undefined), { valid: true, value: null });
  assert.deepEqual(normalizeStationDescription(null), { valid: true, value: '' });
  assert.deepEqual(normalizeStationDescription('  Studio One  '), { valid: true, value: 'Studio One' });
  assert.equal(normalizeStationDescription({ text: 'bad' }).valid, false);
  assert.equal(normalizeStationDescription('x'.repeat(1200)).value.length, 1000);
});
