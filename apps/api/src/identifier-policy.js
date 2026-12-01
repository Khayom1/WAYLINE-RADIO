const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value) {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

export function uuidPathSegment(path, prefix, suffix = '') {
  if (typeof path !== 'string' || typeof prefix !== 'string' || !path.startsWith(prefix) || !path.endsWith(suffix)) {
    return null;
  }
  const end = suffix ? path.length - suffix.length : path.length;
  const segment = path.slice(prefix.length, end);
  return isUuid(segment) ? segment : null;
}
