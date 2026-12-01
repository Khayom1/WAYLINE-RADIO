import test from 'node:test';
import assert from 'node:assert/strict';
import { lstat, mkdtemp, readFile, readdir, rename, rm, stat, writeFile, mkdir, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTtsAudioFiles } from '../apps/worker/src/tts-files.js';

const translations = {
  title_tg: 'Салом', body_tg: 'Радио',
  title_ru: 'Привет', body_ru: 'Радио',
  title_en: 'Hello', body_en: 'Radio'
};
const id = '4d1f4d12-03d6-4c5f-9d4f-5d9c2c9b11a1';
const collector = await readFile(new URL('../apps/worker/src/collector.js', import.meta.url), 'utf8');

async function withTempDirectory(run) {
  const directory = await mkdtemp(join(tmpdir(), 'wayline-tts-'));
  try { await run(directory); } finally { await rm(directory, { recursive: true, force: true }); }
}

async function countFiles(directory) {
  let count = 0;
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    count += entry.isDirectory() ? await countFiles(path) : 1;
  }
  return count;
}

test('TTS files are published only after all three language files are synthesized', async () => {
  await withTempDirectory(async outputDir => {
    const result = await createTtsAudioFiles({
      outputDir, companySlug: 'CNU', recordId: id, content: translations, kind: 'announcement',
      synthesize: async () => Buffer.concat([Buffer.from('ID3'), Buffer.alloc(2045)])
    });
    assert.deepEqual(Object.keys(result), ['tg', 'ru', 'en']);
    for (const language of ['tg', 'ru', 'en']) {
      const path = join(outputDir, result[language]);
      assert.equal((await readFile(path)).length, 2048);
      assert.equal((await stat(path)).mode & 0o777, 0o600);
    }
  });
});

test('a failed language synthesis leaves no partial or temporary TTS files', async () => {
  await withTempDirectory(async outputDir => {
    await assert.rejects(createTtsAudioFiles({
      outputDir, companySlug: 'CNU', recordId: id, content: translations, kind: 'info',
      synthesize: async (_text, language) => {
        if (language === 'ru') throw new Error('provider unavailable');
        return Buffer.concat([Buffer.from('ID3'), Buffer.alloc(2045)]);
      }
    }), /provider unavailable/);
    assert.equal(await countFiles(outputDir), 0);
  });
});

test('shutdown during generation removes staged files', async () => {
  await withTempDirectory(async outputDir => {
    let stop = false;
    await assert.rejects(createTtsAudioFiles({
      outputDir, companySlug: 'CNU', recordId: id, content: translations, kind: 'announcement',
      synthesize: async () => { stop = true; return Buffer.concat([Buffer.from('ID3'), Buffer.alloc(2045)]); },
      shouldStop: () => stop
    }), /Worker is stopping/);
    assert.equal(await countFiles(outputDir), 0);
  });
});

test('TTS generation rejects unsupported record types and invalid IDs', async () => {
  await withTempDirectory(async outputDir => {
    const options = { outputDir, companySlug: 'CNU', recordId: id, content: translations, synthesize: async () => Buffer.alloc(2048) };
    await assert.rejects(createTtsAudioFiles({ ...options, kind: 'track' }), /Unsupported TTS record type/);
    await assert.rejects(createTtsAudioFiles({ ...options, kind: 'info', recordId: '../outside' }), /UUID/);
    assert.equal(await countFiles(outputDir), 0);
  });
});

test('collector delegates file creation to the atomic TTS writer and observes shutdown', () => {
  assert.match(collector, /import \{ createTtsAudioFiles \} from '\.\/tts-files\.js'/);
  assert.match(collector, /shouldStop:\(\)=>stopping/);
});


test('failed TTS publication restores previously generated files for every language', async () => {
  await withTempDirectory(async outputDir => {
    for (const language of ['tg', 'ru', 'en']) {
      const directory = join(outputDir, 'cnu', language);
      await mkdir(directory, { recursive: true });
      await writeFile(join(directory, 'announcement-' + id + '-' + language + '.mp3'), Buffer.from('previous approved audio'));
    }
    let injected = false;
    await assert.rejects(createTtsAudioFiles({
      outputDir, companySlug: 'CNU', recordId: id, content: translations, kind: 'announcement',
      synthesize: async () => Buffer.concat([Buffer.from('ID3'), Buffer.alloc(2045)]),
      renameFile: async (source, target) => {
        if (!injected && source.endsWith('.tmp') && target.endsWith('-ru.mp3')) {
          injected = true;
          throw new Error('simulated publication failure');
        }
        return rename(source, target);
      }
    }), /simulated publication failure/);
    assert.equal(injected, true);
    for (const language of ['tg', 'ru', 'en']) {
      const path = join(outputDir, 'cnu', language, 'announcement-' + id + '-' + language + '.mp3');
      assert.deepEqual(await readFile(path), Buffer.from('previous approved audio'));
    }
    assert.equal(await countFiles(outputDir), 3, 'temporary and backup files must be removed');
  });
});


test('long company slugs remain distinct in tenant-scoped TTS storage', async () => {
  await withTempDirectory(async outputDir => {
    const prefix = 'a'.repeat(60);
    const companyA = prefix + '-north';
    const companyB = prefix + '-south';
    const options = { outputDir, recordId: id, content: translations, kind: 'announcement', synthesize: async () => Buffer.concat([Buffer.from('ID3'), Buffer.alloc(2045)]) };
    const first = await createTtsAudioFiles({ ...options, companySlug: companyA });
    const second = await createTtsAudioFiles({ ...options, companySlug: companyB });
    assert.notEqual(first.tg, second.tg);
    assert.ok(first.tg.startsWith(companyA + '/tg/'));
    assert.ok(second.tg.startsWith(companyB + '/tg/'));
    assert.equal(await countFiles(outputDir), 6);
  });
});

test('TTS writer refuses a company directory symlink that escapes the output root', async () => {
  await withTempDirectory(async outputDir => {
    const outside = await mkdtemp(join(tmpdir(), 'wayline-tts-outside-'));
    try {
      await symlink(outside, join(outputDir, 'cnu'), 'dir');
      await assert.rejects(createTtsAudioFiles({
        outputDir, companySlug: 'CNU', recordId: id, content: translations, kind: 'announcement',
        synthesize: async () => Buffer.concat([Buffer.from('ID3'), Buffer.alloc(2045)])
      }), /symbolic link/);
      assert.deepEqual(await readdir(outside), []);
      assert.equal((await lstat(join(outputDir, 'cnu'))).isSymbolicLink(), true);
    } finally {
      await rm(outside, { recursive: true, force: true });
    }
  });
});

test('TTS writer refuses a language directory symlink before writing audio outside storage', async () => {
  await withTempDirectory(async outputDir => {
    const outside = await mkdtemp(join(tmpdir(), 'wayline-tts-outside-'));
    try {
      await mkdir(join(outputDir, 'cnu'), { recursive: true });
      await symlink(outside, join(outputDir, 'cnu', 'tg'), 'dir');
      await assert.rejects(createTtsAudioFiles({
        outputDir, companySlug: 'CNU', recordId: id, content: translations, kind: 'announcement',
        synthesize: async () => Buffer.concat([Buffer.from('ID3'), Buffer.alloc(2045)])
      }), /symbolic link/);
      assert.deepEqual(await readdir(outside), []);
      assert.equal((await lstat(join(outputDir, 'cnu', 'tg'))).isSymbolicLink(), true);
    } finally {
      await rm(outside, { recursive: true, force: true });
    }
  });
});
