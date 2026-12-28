import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../apps/web/js/dashboard.js',import.meta.url),'utf8');
const part=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const decode=s=>s.replace(/&(amp|lt|gt|quot|#39);/g,(_,v)=>({amp:'&',lt:'<',gt:'>',quot:'"','#39':"'"}[v]));
function fixture(){
 const tracks=[{id:'a1',title:'Literal all',category:'all'},{id:'a2',title:'Missing category'},{id:'a3',title:'Literal uncategorized',category:'Uncategorized'},{id:'a4',title:'Other category',category_name:'custom <&"'},{id:'a5',title:'Ordinary',category:'Pop'},
 {id:'b1',title:'Tenant B all',category:'all',companyId:'b'}].map(t=>({companyId:'a',artist:'Synthetic',...t}));
 const filter={options:[],value:'all',setAttribute(k,v){this[k]=v;},set innerHTML(s){this.options=[...s.matchAll(/<option value="([^"]*)">([^<]*)<\/option>/g)].map(m=>({value:decode(m[1]),label:decode(m[2])}));this.value=this.options[0]?.value||'';}};
 const dom={categoryFilter:filter,trackSearch:{value:'',setAttribute(k,v){this[k]=v;}},trackRows:{},blockedRows:{}};
 const ctx=vm.createContext({state:{tracks},lang:'en',company:'a',remote:null,$:id=>dom[id],selectedCompany:()=>ctx.company,eligible:()=>false,rights:()=> 'rightUnverified'});
 const start=source.includes('function trackInCompany(')?'function trackInCompany(':'function updateCategoryFilter(';
 vm.runInContext(part('const dict={','const base=')+'\n'+part('const escape=','const selectedCompany=')+'\n'+part(start,'function renderSources(')+'\nthis.draw=renderTracks;',ctx);
 const draw=()=>ctx.draw(),choose=label=>{const option=filter.options.find(o=>o.label===label);assert.ok(option,label);filter.value=option.value;draw();};
 return {ctx,dom,filter,draw,choose,rows:()=>dom.trackRows.innerHTML,blocked:()=>dom.blockedRows.innerHTML};
}
test('literal all is not the all-categories sentinel; matching rows and rights table stay company scoped',()=>{
 const f=fixture();f.draw();assert.equal(new Set(f.filter.options.map(o=>o.value)).size,f.filter.options.length);
 f.choose('all');assert.match(f.rows(),/Literal all/);assert.match(f.blocked(),/Literal all/);
 assert.doesNotMatch(f.rows(),/Missing category|Literal uncategorized|Other category|Ordinary|Tenant B/);assert.doesNotMatch(f.blocked(),/Missing category|Tenant B/);
 f.choose('All categories');assert.match(f.rows(),/Ordinary/);assert.doesNotMatch(f.rows(),/Tenant B/);
});
test('uncategorized absence and literal named category have distinct choices',()=>{
 const f=fixture();f.draw();f.choose('No category');assert.match(f.rows(),/Missing category/);assert.doesNotMatch(f.rows(),/Literal uncategorized/);
 f.choose('Uncategorized');assert.match(f.rows(),/Literal uncategorized/);assert.doesNotMatch(f.rows(),/Missing category/);
 f.choose('custom <&"');assert.match(f.rows(),/Other category/);assert.doesNotMatch(f.rows(),/Literal all/);
});
test('language rerender keeps exact selected category and search but company switch resets category',()=>{
 const f=fixture();f.draw();f.choose('all');const selected=f.filter.value;f.dom.trackSearch.value='literal';f.ctx.lang='ru';f.draw();
 assert.equal(f.filter.value,selected);assert.equal(f.dom.trackSearch.value,'literal');assert.equal(f.filter['aria-label'],'Фильтр по категории');assert.equal(f.dom.trackSearch['aria-label'],'Поиск по названию, исполнителю или композитору');assert.equal(f.filter.options[0].label,'Все категории');
 f.ctx.lang='tg';f.draw();assert.equal(f.filter.value,selected);assert.equal(f.filter['aria-label'],'Филтр аз рӯи гурӯҳ');assert.equal(f.filter.options[0].label,'Ҳамаи гурӯҳҳо');
 f.ctx.company='b';f.draw();assert.equal(f.filter.value,'all');assert.equal(f.dom.trackSearch.value,'literal');f.dom.trackSearch.value='';f.draw();assert.match(f.rows(),/Tenant B all/);assert.doesNotMatch(f.rows(),/Literal all/);
 f.ctx.company='a';f.draw();assert.equal(f.filter.value,'all');
});
test('deleted custom category selection falls back without changing search or track state',()=>{
 const f=fixture();f.draw();f.choose('custom <&"');f.dom.trackSearch.value='ordinary';
 f.ctx.state.tracks=f.ctx.state.tracks.filter(t=>t.id!=='a4');f.draw();
 assert.equal(f.filter.value,'all');assert.equal(f.dom.trackSearch.value,'ordinary');assert.match(f.rows(),/Ordinary/);
});

test('remote list projection retains actual absence instead of creating a named category',()=>{
 assert.match(source,/category:t\.category_name\?\?null/);
});
