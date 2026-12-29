import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const source=await readFile(new URL('../apps/web/js/dashboard.js',import.meta.url),'utf8');
const html=await readFile(new URL('../apps/web/admin.html',import.meta.url),'utf8');

test('operator navigation and selectors have localized accessible labels without repeated unchanged writes',()=>{
 const slice=(start,end)=>{const a=source.indexOf(start),b=source.indexOf(end,a);assert.ok(a>=0&&b>a);return source.slice(a,b);};
 const tags=[/<nav class="nav"[^>]*>/,/<select id="companySelect"[^>]*>/,/<select id="languageSelect"[^>]*>/].map(pattern=>{const match=html.match(pattern);assert.ok(match);return match[0];});
 const nodes=tags.map(tag=>{
  const label=tag.match(/aria-label="([^"]+)"/);assert.ok(label);
  const attrs=new Map([['aria-label',label[1]]]);const key=tag.match(/data-i18n-aria-label="([^"]+)"/)?.[1];
  return {dataset:{i18nAriaLabel:key},value:'company-A',writes:0,getAttribute:k=>attrs.get(k)??null,setAttribute(k,v){assert.equal(k,'aria-label');attrs.set(k,v);this.writes++;}};
 });
 const document={documentElement:{lang:'en'},querySelectorAll(selector){return selector==='[data-i18n-aria-label]'?nodes.filter(n=>n.dataset.i18nAriaLabel):[];}};
 const aux={pageTitle:{},languageSelect:nodes[2]};
 const renderers=['setOptions','renderOverview','renderCompanies','renderStations','renderTracks','renderSources','renderAnnouncements','renderTeam','renderActivity','renderAnalytics','renderLoginNotice','updateModeLabels'];
 const calls=[];
 const run=vm.runInNewContext([
  "let lang='en',activePage='overview',remote={};",
  slice('const dict=','\nObject.assign(dict.en,'),
  slice('const tr=','\nconst selectedCompany'),
  renderers.map(name=>'function '+name+'(){calls.push('+JSON.stringify(name)+');}').join('\n'),
  slice('function render(){','function navigate('),
  '(value)=>{lang=value;render();}'
 ].join('\n'),{document,$:id=>aux[id],calls});
 const expected={en:['Main navigation','Selected company','Language'],ru:['Основная навигация','Выбранная компания','Язык интерфейса'],tg:['Паймоиши асосӣ','Ширкати интихобшуда','Забони интерфейс']};
 let prior='en';
 for(const locale of ['en','ru','ru','tg','tg','en']){
  const before=nodes.map(n=>n.writes);const callBefore=calls.length;
  run(locale);
  assert.deepEqual(nodes.map(n=>n.getAttribute('aria-label')),expected[locale]);
  assert.deepEqual(nodes.map((n,i)=>n.writes-before[i]),Array(3).fill(locale===prior?0:1));
  assert.equal(document.documentElement.lang,locale);
  assert.equal(nodes[1].value,'company-A');
  assert.deepEqual(calls.slice(callBefore),renderers);
  prior=locale;
 }
});
