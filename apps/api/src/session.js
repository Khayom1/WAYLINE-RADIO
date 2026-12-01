import { createHmac, timingSafeEqual } from 'node:crypto';

function invalidToken(message = 'Invalid token.') {
  return Object.assign(new Error(message), { status: 401 });
}

export function signSession(payload, secret) {
  if (typeof secret !== 'string' || secret.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters.');
  }
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = createHmac('sha256', secret).update(body).digest('base64url');
  return body + '.' + signature;
}

export function verifySession(token, secret, now = Date.now()) {
  if (typeof secret !== 'string' || secret.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters.');
  }
  const parts = String(token || '').split('.');
  if (parts.length !== 2 || parts.some(part => !part || !/^[A-Za-z0-9_-]+$/.test(part))) {
    throw invalidToken();
  }

  const [body, signature] = parts;
  const expected = createHmac('sha256', secret).update(body).digest();
  const actual = Buffer.from(signature, 'base64url');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    throw invalidToken();
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    throw invalidToken();
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) ||
      !Number.isFinite(payload.exp) || payload.exp <= Math.floor(now / 1000)) {
    throw invalidToken('Session expired.');
  }
  return payload;
}
