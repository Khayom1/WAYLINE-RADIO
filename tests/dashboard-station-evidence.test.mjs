import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../apps/web/js/dashboard.js',import.meta.url),'utf8');
const part=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
function fixture(lang,connected,known,rows){
 const elements=new Map(),company={id:'a',name:'Alpha',slug:'alpha'},other={id:'b',name:'Beta',slug:'beta'};
 const ctx=vm.createContext({lang,remote:connected?{}:null,state:{companies:[company,other],stations:rows,tracks:[],items:[]},healthObservation:null,stationObservationCurrent:()=>known,observedStationRows:()=>connected&&!known?[]:rows,selectedCompany:()=>'a',currentRole:()=>'editor',companyName:id=>id,eligible:()=>false,remoteScopeCurrent:()=>false,escape:v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),$:id=>{if(!elements.has(id))elements.set(id,{});return elements.get(id)}});
 vm.runInContext(part('const dict={','const base=')+'\nconst tr=k=>dict[lang]?.[k]||dict.en[k]||k;\n'+part('function card(c){','function updateCategoryFilter()')+'\nrenderOverview();renderCompanies();renderStations();',ctx);
 return {cards:elements.get('companyList').innerHTML,overview:elements.get('readinessList').innerHTML,table:elements.get('stationRows').innerHTML};
}
const row=(extra={})=>({id:'a-station',company_id:'a',name:'Synthetic & radio',slug:'a-radio',is_active:true,is_live:false,stream_url:null,...extra});
const labels={
 en:{unknown:'Station observation unavailable.',missing:'Station not configured',reported:'Mount reported by server',unconfirmed:'Mount not confirmed',external:'External URL configured',disabled:'Station disabled (setting)',demo:'Demo — playback not checked',edit:'Edit',stream:'Configure stream'},
 ru:{unknown:'Сведения о станции недоступны.',missing:'Станция не настроена',reported:'Сервер сообщил о потоке',unconfirmed:'Поток не подтверждён',external:'Внешний URL настроен',disabled:'Станция отключена (настройка)',demo:'Демо — воспроизведение не проверено',edit:'Изменить',stream:'Настроить поток'},
 tg:{unknown:'Маълумоти истгоҳ дастрас нест.',missing:'Радио танзим нашудааст',reported:'Сервер аз ҷараён хабар дод',unconfirmed:'Ҷараён тасдиқ нашудааст',external:'URL-и беруна танзим шудааст',disabled:'Радио ғайрифаъол аст (танзимот)',demo:'Намуна — навозиш санҷида нашудааст',edit:'Таҳрир',stream:'Танзими ҷараён'}
};
for(const [lang,l] of Object.entries(labels))test(lang+' exact station status is truthful and localized across surfaces',()=>{
 for(const [connected,known,rows,expected] of [
  [true,false,[row({is_live:true})],l.unknown],
  [true,true,[],l.missing],
  [true,true,[row({is_live:true})],l.reported],
  [true,true,[row()],l.unconfirmed],
  [true,true,[row({stream_url:'https://station.invalid/stream',is_live:null})],l.external],
  [true,true,[row({is_active:false,is_live:true})],l.disabled],
  [false,true,[row({is_live:true})],l.demo]
 ]){
  const v=fixture(lang,connected,known,rows);
  for(const surface of [v.cards,v.overview,v.table])assert.ok(surface.includes(expected),JSON.stringify({lang,connected,known,expected,surface}));
  assert.doesNotMatch(v.cards+v.overview+v.table,/Live on Icecast|Managed mount offline/);
  if(connected&&!known)assert.ok(!v.cards.includes(l.missing),"absence is not known");
  if(connected&&known&&rows.length){assert.ok(v.table.includes(l.edit));assert.ok(v.table.includes(l.stream));assert.match(v.table,/Synthetic &amp; radio/);}
 }
});
