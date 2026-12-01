import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resolveAnnouncementAudioFile } from '../apps/api/src/announcement-audio.js';

const id = '4d1f4d12-03d6-4c5f-9d4f-5d9c2c9b11a1';
const relative = 'cnu/en/announcement-' + id + '-en.mp3';
const record = { id, company_slug: 'cnu', audio_files: { en: relative } };
const mp3 = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(2045)]);

async function withTempDirectories(run) {
  const root = await mkdtemp(join(tmpdir(), 'wayline-tts-root-'));
  const outside = await mkdtemp(join(tmpdir(), 'wayline-tts-outside-'));
  try { await run(root, outside); } finally {
    await rm(root, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  }
}

test('announcement audio resolves only regular files inside the canonical TTS root', async () => {
  await withTempDirectories(async root => {
    const target = join(root, relative);
    await mkdir(join(root, 'cnu/en'), { recursive: true });
    await writeFile(target, mp3);
    const result = await resolveAnnouncementAudioFile(record, 'en', root);
    assert.equal(result.file, target);
    assert.equal(result.info.size, mp3.length);
  });
});

test('announcement audio rejects symlinks that escape the TTS root', async () => {
  await withTempDirectories(async (root, outside) => {
    const target = join(root, relative);
    const external = join(outside, 'private.mp3');
    await mkdir(join(root, 'cnu/en'), { recursive: true });
    await writeFile(external, mp3);
    await symlink(external, target);
    assert.equal(await resolveAnnouncementAudioFile(record, 'en', root), null);
  });
});

test('announcement audio rejects missing, tiny and oversized files', async () => {
  await withTempDirectories(async root => {
    assert.equal(await resolveAnnouncementAudioFile(record, 'en', root), null);
    const target = join(root, relative);
    await mkdir(join(root, 'cnu/en'), { recursive: true });
    await writeFile(target, Buffer.from('ID3'));
    assert.equal(await resolveAnnouncementAudioFile(record, 'en', root), null);
    await writeFile(target, Buffer.alloc(15_000_001));
    assert.equal(await resolveAnnouncementAudioFile(record, 'en', root), null);
  });
});


test('announcement audio resolves company slugs longer than the old 60-character limit', async () => {
  await withTempDirectories(async root => {
    const companySlug = 'a'.repeat(60) + '-north';
    const longRelative = companySlug + '/en/announcement-' + id + '-en.mp3';
    const longRecord = { id, company_slug: companySlug, audio_files: { en: longRelative } };
    const target = join(root, longRelative);
    await mkdir(join(root, companySlug, 'en'), { recursive: true });
    await writeFile(target, mp3);
    const result = await resolveAnnouncementAudioFile(longRecord, 'en', root);
    assert.equal(result.file, target);
  });
});
