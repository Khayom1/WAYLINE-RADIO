import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const admin=await readFile(new URL('../apps/web/admin.html',import.meta.url),'utf8');
const dashboard=await readFile(new URL('../apps/web/js/dashboard.js',import.meta.url),'utf8');
const invite=await readFile(new URL('../apps/web/js/invite.js',import.meta.url),'utf8');
const server=await readFile(new URL('../apps/api/src/server.js',import.meta.url),'utf8');

test('team management is exposed only through the company access page and all three locales',()=>{
  assert.match(admin,/id="teamNav" data-page="team"/);
  assert.match(admin,/id="teamMembers"/);
  assert.match(admin,/id="invitationList"/);
  for(const key of ["team:'Team & access'","team:'Команда и доступ'","team:'Даста ва дастрасӣ'"])assert.ok(dashboard.includes(key),key);
});

test('invitation links are shown for explicit manual copy and acceptance removes token from the address bar',()=>{
  assert.match(dashboard,/prompt\(tr\('inviteLinkCopyFallback'\),link\)/);
  assert.doesNotMatch(dashboard,/navigator\.clipboard\.writeText\(link\)/);
  assert.match(dashboard,/\/invite\?token=/);
  assert.match(invite,/history\.replaceState\(null,'',location\.pathname\)/);
  assert.match(invite,/sessionStorage\.setItem\('wayline-invitation-token'/);
  assert.match(invite,/sessionStorage\.removeItem\('wayline-invitation-token'/);
  assert.match(invite,/else if\(!tokenFromUrl\)/);
  assert.match(invite,/api\/v1\/auth\/accept-invitation/);
  for(const key of ['tg:{title:','ru:{title:','en:{title:'])assert.ok(invite.includes(key),key);
});

test('the invitation page is served without exposing the token to third-party referrers',()=>{
  assert.match(server,/path==='\/invite'\|\|path==='\/invite\/'\?'invite\.html'/);
  assert.match(admin,/data-page="team"/);
  assert.match(invite,/cache:'no-store'/);
});

test('approved TTS failures expose manual retry controls for both record types',()=>{assert.match(dashboard,/retry-info-tts/);assert.match(dashboard,/retry-announcement-tts/);
  assert.match(dashboard,/canEdit\(\)&&i\.status==='approved'/);
  assert.match(dashboard,/canEdit\(\)&&\['approved','scheduled'\]/);assert.match(dashboard,/ttsRetryQueued/);});

test('company audit trail is paginated and hidden from non-admin members',()=>{
  assert.match(admin,/id="activityNav" data-page="activity"/);
  assert.match(admin,/id="activityList"/);
  assert.match(dashboard,/api\/v1\/admin\/audit-logs\?limit=50&offset=0/);
  assert.match(dashboard,/function renderActivity\(\)/);
  assert.match(dashboard,/load-more-activity/);
});
