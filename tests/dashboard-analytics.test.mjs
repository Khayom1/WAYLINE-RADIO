import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../apps/web/admin.html', import.meta.url), 'utf8');
const dashboard = await readFile(new URL('../apps/web/js/dashboard.js', import.meta.url), 'utf8');

test('admin navigation exposes an audience analytics page and accessible metric table', () => {
  assert.match(html, /data-page="analytics"/);
  assert.match(html, /id="analytics"/);
  assert.match(html, /id="analyticsRows"/);
  assert.match(html, /id="analyticsActive"/);
});

test('dashboard loads company-scoped analytics from the API and renders translated metrics', () => {
  assert.match(dashboard, /api\('\/api\/v1\/admin\/analytics\?days=7'\)/);
  assert.match(dashboard, /state\.analytics=analytics/);
  assert.match(dashboard, /function renderAnalytics\(\)/);
  assert.match(dashboard, /active_listeners/);
  for (const language of ['Audience analytics','Аналитика аудитории','Таҳлили шунавандагон']) assert.ok(dashboard.includes(language));
});
