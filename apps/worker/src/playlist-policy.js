import { createHash } from 'node:crypto';

export function playlistSignature(tracks) {
  const files = (Array.isArray(tracks) ? tracks : [])
    .map(track => String(track?.id || '') + ':' + String(track?.file || ''))
    .sort();
  return createHash('sha256').update(files.join('\n')).digest('hex');
}

export function shuffleTracks(tracks, random = Math.random) {
  if (!Array.isArray(tracks)) return [];
  if (typeof random !== 'function') throw new TypeError('A random number function is required.');
  const shuffled = tracks.slice();
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const sample = Number(random());
    const normalized = Number.isFinite(sample) ? Math.min(0.9999999999999999, Math.max(0, sample)) : 0;
    const target = Math.floor(normalized * (index + 1));
    [shuffled[index], shuffled[target]] = [shuffled[target], shuffled[index]];
  }
  return shuffled;
}
