import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const dashboard = await readFile(new URL('../apps/web/js/dashboard.js', import.meta.url), 'utf8');

test('announcement workflow explains browser-side TTS playback accurately in all three languages', () => {
  assert.match(dashboard, /announcementsDesc:'Prepare company messages in all three languages\. The listener PWA can play TTS overlays; direct Icecast stays music-only\.'/);
  assert.match(dashboard, /announcementsDesc:'Готовьте объявления на трёх языках\. PWA слушателя воспроизводит TTS поверх музыки; прямой Icecast остаётся музыкальным\.'/);
  assert.match(dashboard, /announcementsDesc:'Эълонҳои ширкатро бо се забон омода кунед\. PWA-и шунаванда TTS-ро болои мусиқӣ пахш мекунад; Icecast мустақим танҳо мусиқӣ мемонад\.'/);
  assert.equal((dashboard.match(/announcementApproved:'/g) || []).length, 3);
  assert.match(dashboard, /toast\(tr\(refreshed\?'announcementReviewSaved':'announcementReviewRefreshFailed'\)\)/);
  assert.equal((dashboard.match(/announcementReviewSaved\"?:/g) || []).length, 3);
  assert.doesNotMatch(dashboard, /It appears in listener updates; it is not inserted into the live music stream/);
});
