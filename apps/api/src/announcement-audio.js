import { realpath, stat } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { isUuid } from './identifier-policy.js';

const LANGUAGES = new Set(['tg', 'ru', 'en']);

export function announcementAudioFile(record, language, root) {
  const id = record?.id;
  const lang = String(language || '').toLowerCase();
  if (!isUuid(id) || !LANGUAGES.has(lang)) return null;
  const companySlug = String(record.company_slug || '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'company';
  const relative = companySlug + '/' + lang + '/announcement-' + id + '-' + lang + '.mp3';
  if (record.audio_files?.[lang] !== relative) return null;
  const base = resolve(root);
  const file = resolve(base, relative);
  return file.startsWith(base + sep) ? file : null;
}

export async function resolveAnnouncementAudioFile(record, language, root) {
  const candidate = announcementAudioFile(record, language, root);
  if (!candidate) return null;
  try {
    const [base, file] = await Promise.all([realpath(root), realpath(candidate)]);
    const prefix = base.endsWith(sep) ? base : base + sep;
    if (!file.startsWith(prefix)) return null;
    const info = await stat(file);
    if (!info.isFile() || info.size < 4 || info.size > 15_000_000) return null;
    return { file, info };
  } catch {
    return null;
  }
}
