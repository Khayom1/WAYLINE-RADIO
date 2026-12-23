import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
if (process.argv.includes('--timezone-fixture')) {
  await verifyTimeZone();
} else {
  for (const timezone of ['Asia/Dushanbe', 'UTC']) {
    test('announcement scheduler displays local time and submits UTC in ' + timezone, () => {
      const child=spawnSync(process.execPath,[fileURLToPath(import.meta.url),'--timezone-fixture'],{
        env:{...process.env,TZ:timezone},encoding:'utf8',timeout:5000,
      });
      assert.equal(child.status,0,child.stderr || child.error?.message || child.stdout);
    });
  }
}

async function verifyTimeZone() {
  const src=fs.readFileSync(new URL('../apps/web/js/dashboard.js',import.meta.url),'utf8');
  const i=src.indexOf('async function scheduleAnnouncement('), j=src.indexOf('async function cancelAnnouncement(',i);
  assert.ok(i>=0&&j>i);
  const dhu=process.env.TZ==='Asia/Dushanbe';
  const initial=dhu?'2027-01-03T00:20':'2027-01-02T19:20';
  const change=dhu?'2027-01-03T00:25':'2027-01-02T19:25';
  const keys=['title_tg','title_ru','title_en','body_tg','body_ru','body_en'];
  const item={id:'fixture',status:'scheduled',scheduled_at:'2027-01-02T19:20:00.000Z',row_version:'fixture-version',...Object.fromEntries(keys.map(key=>[key,'sample']))};
  async function run(input,message,expected) {
      const events=[],toasts=[];
      const method=vm.runInNewContext(src.slice(i,j)+'\nscheduleAnnouncement',{
        state:{announcements:[item]},remote:{},Date:class extends Date{static now(){return Date.parse('2026-12-23T05:00:00Z');}},
        async api(path,verb,payload){events.push([path,verb,JSON.stringify(payload)]);},
        async refreshRemote(){events.push('refresh');},toast(m){toasts.push(m);},
        prompt(label,seed){assert.match(label,/^Local date and time/);assert.equal(seed,initial);return input;},
      });
      await method(item.id);
      if(expected)assert.deepEqual(events,[['/api/v1/admin/announcements/fixture','PATCH',JSON.stringify({status:'scheduled',scheduled_at:expected,row_version:item.row_version})],'refresh']);
      else assert.deepEqual(events,[]);
      assert.deepEqual(toasts,message?[message]:[]);
  }
  await run(initial,'Announcement scheduled','2027-01-02T19:20:00.000Z');
  await run(change,'Announcement scheduled','2027-01-02T19:25:00.000Z');
  await run(null,null,null);
  await run('2027-02-30T10:20','Enter a valid local date and time.',null);
  await run('2026-12-20T10:20','Choose a future date and time.',null);
  assert.equal(item.scheduled_at,'2027-01-02T19:20:00.000Z');
  console.log(process.env.TZ,initial,'=>',item.scheduled_at,'(5 checks passed)');
}
