import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const server = await readFile(new URL('../apps/api/src/server.js', import.meta.url), 'utf8');
const dashboard = await readFile(new URL('../apps/web/js/dashboard.js', import.meta.url), 'utf8');

test('track metadata updates are company-scoped and use a fixed SQL column allowlist', () => {
  assert.match(server, /normalizeTrackUpdate\(d\)/);
  assert.match(server, /WHERE id=\$'\+idParam\+' AND company_id=\$'\+companyParam\+' AND is_active=true AND xmin::text=\$'\+versionParam\+' RETURNING \*,xmin::text AS row_version/);
  assert.match(server, /const columns=\{title:'title',artist:'artist'/);
  assert.match(server, /track\.updated/);
});

test('track editing is available in the admin UI and collects the original license source', () => {
  assert.match(dashboard, /data-action.*edit-track/);
  assert.match(dashboard, /async function editTrack\(id\)/);
  assert.match(dashboard, /if\(a==='edit-track'\)return editTrack\(id\)/);
  assert.match(dashboard, /Original license\/source URL or agreement reference/);
  assert.match(dashboard, /license_source:licenseSource/);
});

test('rights changes require explicit re-verification in the track editor', () => {
  assert.match(dashboard, /const rightsChanged=licenseType\.trim\(\)!==oldLicenseType/);
  assert.match(dashboard, /Type VERIFY only after checking the current rights document/);
  assert.match(dashboard, /license_verified:licenseVerified/);
});


test('track metadata edits reject stale row versions from the administration UI', () => {
  assert.ok(server.includes('SELECT t.*,t.xmin::text AS row_version'));
  assert.ok(server.includes('SELECT id,xmin::text AS row_version FROM tracks'));
  assert.ok(server.includes('Track changed since it was loaded'));
  assert.ok(server.includes('Track changed while this edit was being saved'));
  assert.ok(dashboard.includes('row_version:track.row_version'));
});
