import { createHash, randomBytes } from 'node:crypto';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TOKEN = /^[a-f0-9]{64}$/i;
export const MAX_PENDING_INVITATIONS = 50;

export function normalizeInvitationEmail(value) {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !EMAIL.test(email) || email.includes('..')) return null;
  const [local, domain] = email.split('@');
  if (!local || local.length > 64 || domain.length > 253 || domain.startsWith('.') || domain.endsWith('.')) return null;
  return email;
}

export function normalizeInvitationRole(value, { allowCompanyAdmin = false } = {}) {
  const allowed = allowCompanyAdmin ? ['company_admin', 'editor', 'viewer'] : ['editor', 'viewer'];
  return typeof value === 'string' && allowed.includes(value) ? value : null;
}

export function createInvitationToken() {
  return randomBytes(32).toString('hex');
}

export function hashInvitationToken(value) {
  if (typeof value !== 'string' || !TOKEN.test(value)) return null;
  return createHash('sha256').update(value.toLowerCase()).digest('hex');
}
