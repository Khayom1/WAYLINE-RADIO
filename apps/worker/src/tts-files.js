import { randomUUID } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';

const LANGUAGES = ['tg', 'ru', 'en'];

function companyDirectory(value) {
  return String(value || 'company').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'company';
}

export async function createTtsAudioFiles({ outputDir, companySlug, recordId, content, kind, synthesize, shouldStop = () => false, renameFile = rename }) {
  if (!['info', 'announcement'].includes(kind)) throw new TypeError('Unsupported TTS record type.');
  if (typeof synthesize !== 'function') throw new TypeError('A TTS synthesis function is required.');
  if (typeof renameFile !== 'function') throw new TypeError('A file rename function is required.');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(recordId || ''))) {
    throw new TypeError('TTS record ID must be a UUID.');
  }

  const root = resolve(outputDir);
  const rootPrefix = root.endsWith(sep) ? root : root + sep;
  const company = companyDirectory(companySlug);
  const staged = [];
  const published = [];
  const backups = [];
  const result = {};
  const translations = LANGUAGES.map(language => [language, content?.['title_' + language], content?.['body_' + language]]);

  try {
    for (const [language, title, body] of translations) {
      if (shouldStop()) throw new Error('Worker is stopping.');
      const text = [title, body].filter(Boolean).join('. ').trim();
      if (!text) throw new Error('Missing ' + language + ' translation');
      const filename = kind + '-' + recordId + '-' + language + '.mp3';
      const directory = resolve(root, company, language);
      const target = resolve(directory, filename);
      if (!directory.startsWith(rootPrefix) || !target.startsWith(rootPrefix)) throw new Error('Generated TTS path escaped its output directory.');
      await mkdir(directory, { recursive: true });
      const temporary = target + '.' + randomUUID() + '.tmp';
      staged.push({ language, relative: company + '/' + language + '/' + filename, temporary, target });
      await writeFile(temporary, await synthesize(text, language), { flag: 'wx', mode: 0o600 });
    }

    for (const file of staged) {
      if (shouldStop()) throw new Error('Worker is stopping.');
      const backup = file.target + '.' + randomUUID() + '.bak';
      try {
        await renameFile(file.target, backup);
        backups.push({ target: file.target, backup });
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
      await renameFile(file.temporary, file.target);
      published.push(file.target);
      result[file.language] = file.relative;
    }
    await Promise.all(backups.map(file => rm(file.backup, { force: true }).catch(() => {})));
    return result;
  } catch (error) {
    await Promise.all(staged.map(file => rm(file.temporary, { force: true }).catch(() => {})));
    await Promise.all(published.map(file => rm(file, { force: true }).catch(() => {})));
    const restoreErrors = [];
    for (const file of backups.reverse()) {
      try {
        await renameFile(file.backup, file.target);
      } catch (restoreError) {
        restoreErrors.push(restoreError);
      }
    }
    if (restoreErrors.length) throw new AggregateError([error, ...restoreErrors], 'TTS publish failed and rollback could not restore every previous file.');
    throw error;
  }
}
