import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../apps/web/js/dashboard.js',import.meta.url),'utf8');
const part=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const epoch=Date.parse('2027-01-01T00:00:00Z');
class Clock extends Date {constructor(...args){super(...(args.length?args:[epoch]));}static now(){return epoch;}}
const base={id:'track',companyId:'a',title:'Synthetic <track>',artist:'Synthetic artist',category:'My category',license_verified:true,commercial_allowed:true,streaming_allowed:true,license_type:'Synthetic',license_proof_url:'https://fixture.invalid/proof',rights_holder:'Synthetic',audio_file_path:'uploads/11111111-1111-4111-8111-111111111111.mp3',license_expires_at:'2027-01-01'};
const cases=[
 ['rightUnverified',{license_verified:false}],
 ['rightCommercial',{commercial_allowed:false}],
 ['rightStreaming',{streaming_allowed:false}],
 ['rightType',{license_type:''}],
 ['rightProof',{license_proof_url:'http://fixture.invalid/proof'}],
 ['rightHolder',{rights_holder:''}],
 ['rightExpiry',{license_expires_at:'2026-12-31'}],
 ['rightManaged',{audio_file_path:'unmanaged.mp3'}],
 ['',{}]];
const labels={
 en:['License not verified','Commercial permission missing','Streaming permission missing','License type missing','Valid HTTPS license proof missing','Rights holder missing','License expired or invalid expiry date','Normalized managed MP3 upload required','Eligible','Blocked','Audio path recorded','No audio path','Edit','Archive'],
 ru:['Лицензия не проверена','Нет разрешения на коммерческое использование','Нет разрешения на интернет-вещание','Тип лицензии не указан','Нет действительной ссылки HTTPS на подтверждение лицензии','Правообладатель не указан','Лицензия истекла или дата недействительна','Требуется управляемый нормализованный MP3','Допущено','Заблокировано','Путь к аудио записан','Нет пути к аудио','Изменить','В архив'],
 tg:['Иҷозатнома санҷида нашудааст','Иҷозати истифодаи тиҷоратӣ нест','Иҷозати пахши интернетӣ нест','Навъи иҷозатнома нишон дода нашудааст','Истиноди дурусти HTTPS ба далели иҷозатнома нест','Соҳиби ҳуқуқ нишон дода нашудааст','Муҳлати иҷозатнома гузаштааст ё сана нодуруст аст','Боргузории MP3-и идорашаванда ва меъёрӣ лозим аст','Иҷозат дорад','Манъ шудааст','Масири аудио сабт шудааст','Масири аудио нест','Таҳрир','Бойгонӣ']};
function fixture(lang){
 const dom={trackSearch:{value:''},categoryFilter:{value:'all'},trackRows:{},blockedRows:{}};
 const state={tracks:cases.map(([_,change],i)=>({...base,...change,id:'track-'+i}))};
 state.tracks.push({...base,companyId:'b',title:'Other company'}, {...base,id:'missing-media',audio_file_path:''});
 const ctx=vm.createContext({lang,state,remote:null,URL,Date:Clock,$:id=>dom[id],selectedCompany:()=> 'a',updateCategoryFilter(){}});
 const code=part('const dict={','const base=')+'\n'+part('const escape=','const selectedCompany=')+'\n'+part('function isHttpsUrl','function apiBase')+'\n'+part('function trackInCompany(','let categoryFilterCompany=')+'\n'+part('function renderTracks','function renderSources')+'\nthis.rights=rights;this.eligible=eligible;this.draw=renderTracks;';
 vm.runInContext(code,ctx);return {ctx,dom};
}
test('nine verdicts and precedence remain invariant under locale',()=>{
 for(const locale of Object.keys(labels)){
  const {ctx}=fixture(locale);
  for(let i=0;i<cases.length;i++){
   const [reason,change]=cases[i];assert.equal(ctx.rights({...base,...change}),reason);assert.equal(ctx.eligible({...base,...change}),reason==='');
   if(i<8){const later=Object.assign({},...cases.slice(i+1,8).map(x=>x[1]));assert.equal(ctx.rights({...base,...later,...change}),reason);}
  }
 }
});
for(const [locale,expected] of Object.entries(labels)){
 test(locale+' control-panel rendering localizes eight reasons and adjacent actions without changing rows',()=>{
  const {ctx,dom}=fixture(locale);ctx.draw();
  for(const reason of expected.slice(0,8))assert.ok(dom.blockedRows.innerHTML.includes(reason),reason);
  for(const label of expected.slice(8))assert.ok(dom.trackRows.innerHTML.includes(label),label);
  assert.doesNotMatch(dom.trackRows.innerHTML,/Other company|Synthetic <track>/);
  assert.match(dom.trackRows.innerHTML,/Synthetic &lt;track&gt;/);
  assert.match(dom.trackRows.innerHTML,/My category/);assert.equal((dom.blockedRows.innerHTML.match(/<tr>/g)||[]).length,9);
  dom.trackSearch.value='no such synthetic';ctx.draw();assert.match(dom.trackRows.innerHTML,/colspan="6"/);assert.match(dom.blockedRows.innerHTML,/colspan="3"/);
 });
}
