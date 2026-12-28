import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import vm from 'node:vm';
const original=readFileSync(new URL('./fixtures/legacy-announcement-renderer.js',import.meta.url),'utf8'),candidate=readFileSync(new URL('../apps/web/js/player.js',import.meta.url),'utf8');
function extract(s){return s.slice(s.indexOf("  function announcementScope(){"),s.indexOf("  function announcementEligibleNow("))+"\n"+s.slice(s.indexOf("  let announcementListMarkup="),s.indexOf("  $('announcementAudio').addEventListener('ended'"));}
assert.ok(original.startsWith('  let announcementListMarkup='));
function fixture(src,lang,announcements){
 let markup='',writes=0,audio=null,card=null,fetches=[];
 const list={get children(){return card?[card]:[];},get innerHTML(){return markup},set innerHTML(value){markup=value;writes++;audio=value.includes('<audio')?{identity:writes,playing:false}:null;card=value?{querySelectorAll:()=>audio?[audio]:[]}:null;}};
 const section={classList:{add(){},remove(){}}};
 const sandbox={lang,selected:{company_slug:'fixture',company_id:'fixture-id',slug:'fixture-station'},announcementRequestSequence:0,wantsPlayback:false,stationHint:null,
 announcementSessionStartedAt:null,KEY:'fixture',localStorage:{getItem(){throw Error('no demo reads')}},
 $:name=>name==='messageList'?list:section,tx:()=>({tg:'Гӯш кардан',ru:'Слушать',en:'Listen'})[lang],
 escape:s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),
 AbortSignal,fetch:async url=>{fetches.push(url);assert.ok(url.startsWith('/api/v1/public/announcements?'));return {ok:true,json:async()=>({announcements})};}};
 const run=vm.runInNewContext((src===original?src:extract(src))+'\nloadAnnouncements;',sandbox);
 return {run,get html(){return markup},get writes(){return writes},get audio(){return audio},fetches};
}
const rows=[
 ['tg',{title_en:'English',body_ru:'Русский',audio_languages:['tg']},'en','ru'],
 ['ru',{title_ru:'Название',body_ru:'Текст',audio_languages:['ru']},'ru','ru'],
 ['en',{title_en:'A title',body_tg:'Матн',audio_languages:['tg']},'en','tg'],
 ['tg',{title_tg:'Сарлавҳа',body_en:'Body'},'tg','en'],
 ['en',{title_ru:'Title ru',body_ru:'Body ru'},'ru','ru'],
 ['ru',{title_tg:'Сарлавҳа',body_en:'Body'},'tg','en'],
 ['tg',{title_en:'',title_ru:'',title_tg:'',body_ru:'<b> & body',audio_languages:['en']},null,'ru'],
 ['en',{title_en:'<img src=x onerror=x>',body_en:'',audio_languages:['en']},'en',null]
];
const strip=x=>x.replace(/(<(?:strong|p)) lang="(?:en|ru|tg)"/g,'$1');
for(let i=0;i<rows.length;i++){const [lang,data,title,body]=rows[i];test('field-specific language '+i,async()=>{
 const row={id:'fixture',company_name:'Fixture',company_slug:'fixture',...data},old=fixture(original,lang,[row]),next=fixture(candidate,lang,[row]);
 await old.run();await next.run();
 assert.equal(next.html.match(/<strong(?: lang="([^"]+)")?>/)[1]??null,title);
 assert.equal(next.html.match(/<p(?: lang="([^"]+)")?>/)[1]??null,body);
 assert.equal(strip(next.html),old.html,'only language attrs, identical escaped text and audio markup');
 if(row.audio_languages?.includes(lang)){assert.ok(next.audio);next.audio.playing=true;const retained=next.audio,writes=next.writes;await next.run();assert.equal(next.audio,retained);assert.equal(next.audio.playing,true);assert.equal(next.writes,writes);assert.equal(next.fetches.length,2)}
 else assert.equal(next.audio,null);
});}
