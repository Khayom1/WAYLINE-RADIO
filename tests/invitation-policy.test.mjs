import test from 'node:test';
import assert from 'node:assert/strict';
import { createInvitationToken, hashInvitationToken, normalizeInvitationEmail, normalizeInvitationRole, MAX_PENDING_INVITATIONS } from '../apps/api/src/invitation-policy.js';

test('invitation email is trimmed, lowercased and bounded',()=>{
  assert.equal(normalizeInvitationEmail('  Driver@Example.COM  '),'driver@example.com');
  for(const value of ['', 'missing-at.example.com', 'a@b', 'a..b@example.com', 'x'.repeat(255)+'@example.com', 42, null]) {
    assert.equal(normalizeInvitationEmail(value),null,String(value));
  }
});

test('company administrators cannot grant company-admin or platform-admin privileges',()=>{
  assert.equal(normalizeInvitationRole('editor'),'editor');
  assert.equal(normalizeInvitationRole('viewer'),'viewer');
  assert.equal(normalizeInvitationRole('company_admin'),null);
  assert.equal(normalizeInvitationRole('platform_admin',{allowCompanyAdmin:true}),null);
  assert.equal(normalizeInvitationRole('company_admin',{allowCompanyAdmin:true}),'company_admin');
});

test('invitation tokens have 256 bits of entropy and are stored as SHA-256 digests',()=>{
  const first=createInvitationToken(),second=createInvitationToken();
  assert.match(first,/^[a-f0-9]{64}$/);
  assert.notEqual(first,second);
  assert.match(hashInvitationToken(first),/^[a-f0-9]{64}$/);
  assert.equal(hashInvitationToken(first),hashInvitationToken(first.toUpperCase()));
  assert.notEqual(hashInvitationToken(first),hashInvitationToken(second));
  for(const value of ['', 'not-a-token', 'a'.repeat(63), 'g'.repeat(64), null]) assert.equal(hashInvitationToken(value),null);
});

test('pending invitation storage has a finite per-company bound',()=>{assert.equal(MAX_PENDING_INVITATIONS,50);});
