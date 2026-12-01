import test from 'node:test';
import assert from 'node:assert/strict';
import { announcementAudioFile } from '../apps/api/src/announcement-audio.js';

const id = '4d1f4d12-03d6-4c5f-9d4f-5d9c2c9b11a1';
const record = {
  id,
  company_slug: 'CNU',
  audio_files: {
    tg: 'cnu/tg/announcement-' + id + '-tg.mp3',
    ru: 'cnu/ru/announcement-' + id + '-ru.mp3',
    en: 'cnu/en/announcement-' + id + '-en.mp3'
  }
};

test('announcement audio resolves only the matching company, record and language file', () => {
  assert.equal(announcementAudioFile(record, 'tg', '/var/wayline-tts'),
    '/var/wayline-tts/cnu/tg/announcement-' + id + '-tg.mp3');
  assert.equal(announcementAudioFile(record, 'RU', '/var/wayline-tts'),
    '/var/wayline-tts/cnu/ru/announcement-' + id + '-ru.mp3');
  assert.equal(announcementAudioFile(record, 'en', '/var/wayline-tts'),
    '/var/wayline-tts/cnu/en/announcement-' + id + '-en.mp3');
});

test('announcement audio rejects traversal, wrong company paths, unknown languages and invalid IDs', () => {
  assert.equal(announcementAudioFile({ ...record, audio_files: { ...record.audio_files, en: '../../secret.mp3' } }, 'en', '/var/wayline-tts'), null);
  assert.equal(announcementAudioFile({ ...record, audio_files: { ...record.audio_files, en: 'other/en/announcement-' + id + '-en.mp3' } }, 'en', '/var/wayline-tts'), null);
  assert.equal(announcementAudioFile(record, 'fr', '/var/wayline-tts'), null);
  assert.equal(announcementAudioFile({ ...record, id: '---' }, 'en', '/var/wayline-tts'), null);
  assert.equal(announcementAudioFile({ ...record, audio_files: {} }, 'en', '/var/wayline-tts'), null);
});
