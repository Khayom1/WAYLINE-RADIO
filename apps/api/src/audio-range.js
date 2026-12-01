export function parseSingleByteRange(header, size) {
  if (header === undefined || header === null || String(header).trim() === '') return null;
  if (!Number.isSafeInteger(size) || size < 0) throw new RangeError('Audio size must be a non-negative safe integer.');

  const match = /^bytes=(\\d*)-(\\d*)$/i.exec(String(header).trim());
  if (!match || (!match[1] && !match[2])) return { unsatisfiable: true };

  if (match[1]) {
    const start = Number(match[1]);
    const requestedEnd = match[2] ? Number(match[2]) : size - 1;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(requestedEnd) || start < 0 || requestedEnd < start || start >= size) {
      return { unsatisfiable: true };
    }
    const end = Math.min(requestedEnd, size - 1);
    return { start, end, length: end - start + 1 };
  }

  const suffixLength = Number(match[2]);
  if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0 || size === 0) return { unsatisfiable: true };
  const start = Math.max(0, size - suffixLength);
  return { start, end: size - 1, length: size - start };
}
