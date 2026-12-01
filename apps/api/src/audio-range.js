export function parseSingleByteRange(header, size) {
  if (header === undefined || header === null || String(header).trim() === '') return null;
  if (!Number.isSafeInteger(size) || size < 0) throw new RangeError('Audio size must be a non-negative safe integer.');

  const value = String(header).trim();
  if (value.length > 128) return { unsatisfiable: true };
  const match = /^bytes=(\d*)-(\d*)$/i.exec(value);
  if (!match || (!match[1] && !match[2])) return { unsatisfiable: true };

  const total = BigInt(size);
  if (match[1]) {
    const startValue = BigInt(match[1]);
    const requestedEnd = match[2] ? BigInt(match[2]) : total - 1n;
    if (startValue >= total || requestedEnd < startValue) return { unsatisfiable: true };
    const start = Number(startValue);
    const end = Number(requestedEnd > total - 1n ? total - 1n : requestedEnd);
    return { start, end, length: end - start + 1 };
  }

  const suffixLength = BigInt(match[2]);
  if (suffixLength <= 0n || size === 0) return { unsatisfiable: true };
  const start = Number(suffixLength >= total ? 0n : total - suffixLength);
  return { start, end: size - 1, length: size - start };
}
