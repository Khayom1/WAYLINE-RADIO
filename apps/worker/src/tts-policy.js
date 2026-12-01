export function validateTtsEndpoint(value) {
  if (!value) return '';
  let url;
  try { url = new URL(value); }
  catch { throw new Error('TTS_API_URL must be a valid HTTPS URL.'); }
  if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) {
    throw new Error('TTS_API_URL must use HTTPS and must not contain embedded credentials.');
  }
  return url.toString();
}

export function validateTtsAudio(contentType, audio) {
  const mime = String(contentType || '').split(';', 1)[0].trim().toLowerCase();
  if (!['audio/mpeg', 'audio/mp3', 'audio/x-mpeg'].includes(mime)) {
    throw new Error('TTS provider must return an MP3 audio response.');
  }
  if (!Buffer.isBuffer(audio) || audio.length < 1024) {
    throw new Error('TTS audio response is empty or too small.');
  }
  const header = audio.subarray(0, 16);
  const hasMp3Signature = header.subarray(0, 3).toString() === 'ID3' ||
    (header[0] === 0xff && (header[1] & 0xe0) === 0xe0);
  if (!hasMp3Signature) throw new Error('TTS provider response does not contain an MP3 signature.');
  return audio;
}

export async function cancelTtsResponseBody(response) {
  try { await response?.body?.cancel(); }
  catch { /* Preserve the primary provider or size-limit error. */ }
}

export function ttsRetryDelayMs(attempts) {
  const count = Number.isFinite(Number(attempts)) ? Math.max(0, Math.floor(Number(attempts))) : 0;
  return Math.min(60, 2 ** Math.min(count, 6)) * 60_000;
}
