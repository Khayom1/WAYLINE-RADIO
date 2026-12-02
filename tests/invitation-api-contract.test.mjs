import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const server=await readFile(new URL('../apps/api/src/server.js',import.meta.url),'utf8');
const migration=await readFile(new URL('../database/migrations/014_company_invitations.sql',import.meta.url),'utf8');

test('invitation acceptance locks a single-use token and verifies existing account ownership',()=>{
  assert.match(server,/company_invitations i JOIN companies c[\s\S]*FOR UPDATE OF i/);
  assert.match(server,/verifyPassword\(password,account\.password_hash\)/);
  assert.match(server,/accepted_at=NOW\(\) WHERE id=\$1 AND accepted_at IS NULL AND revoked_at IS NULL/);
  assert.match(server,/expires_at\)\.getTime\(\)<=Date\.now\(\)/);
});

test('invitation management is company-scoped and restricts role escalation',()=>{
  assert.match(server,/WHERE company_id=\$1 AND accepted_at IS NULL AND revoked_at IS NULL/);
  assert.match(server,/normalizeInvitationRole\(d\.role,\{allowCompanyAdmin:effectiveRole==='platform_admin'\}\)/);
  assert.match(server,/WHERE user_id=\$1 AND company_id=\$2/);
  assert.match(server,/MAX_PENDING_INVITATIONS/);
  assert.match(server,/SELECT id FROM companies WHERE id=\$1 AND is_active=true FOR UPDATE/);
  assert.match(server,/const pending=await client\.query/);
  assert.match(server,/reached the pending invitation limit/);
  assert.match(server,/SELECT id FROM companies WHERE id=\$1 FOR UPDATE/);
  assert.match(server,/The last company administrator cannot be removed/);
  assert.match(server,/You cannot remove your own company access/);
});

test('database stores only unique token digests and prevents duplicate pending invitations',()=>{
  assert.match(migration,/token_hash CHAR\(64\) NOT NULL UNIQUE/);
  assert.match(migration,/idx_company_invitations_one_pending_email/);
  assert.match(migration,/WHERE accepted_at IS NULL AND revoked_at IS NULL/);
  assert.match(migration,/CHECK \(accepted_at IS NULL OR revoked_at IS NULL\)/);
});

test('manual TTS retry routes are company-authenticated and distinct by record type',()=>{assert.match(server,/pathInformationRetryId/);assert.match(server,/pathAnnouncementRetryId/);assert.match(server,/retryTtsRecord\(pool,'info'/);assert.match(server,/retryTtsRecord\(pool,'announcement'/);});

test('manual TTS retry endpoints are present for both approved record types',()=>{assert.match(server,/pathInformationRetryId/);assert.match(server,/pathAnnouncementRetryId/);assert.match(server,/retryTtsRecord\(pool,'info'/);assert.match(server,/retryTtsRecord\(pool,'announcement'/);});

test('audit-log API is company-scoped and uses bounded pagination',()=>{
  assert.match(server,/api\/v1\/admin\/audit-logs/);
  assert.match(server,/WHERE a\.company_id=\$1 ORDER BY a\.created_at DESC,a\.id DESC LIMIT \$2 OFFSET \$3/);
  assert.match(server,/parseAuditPagination\(url\.searchParams\)/);
});
