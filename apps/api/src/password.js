import { randomBytes, scrypt, scryptSync, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + scryptSync(String(password), salt, 64).toString('hex');
}

const DUMMY_PASSWORD_HASH = hashPassword(randomBytes(32).toString('hex'));

export async function verifyLoginPassword(password, stored) {
  const validHash = typeof stored === 'string' && /^[a-f0-9]{32}:[a-f0-9]{128}$/i.test(stored);
  const matches = await verifyPassword(password, validHash ? stored : DUMMY_PASSWORD_HASH);
  return validHash && matches;
}

export async function verifyPassword(password, stored) {
  try {
    const [salt, hash] = String(stored || '').split(':');
    if (!/^[a-f0-9]{32}$/i.test(salt || '') || !/^[a-f0-9]{128}$/i.test(hash || '')) return false;
    const actual = await scryptAsync(String(password), salt, 64);
    const expected = Buffer.from(hash, 'hex');
    return expected.length === actual.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}
