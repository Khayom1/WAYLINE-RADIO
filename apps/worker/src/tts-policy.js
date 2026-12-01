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
