import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../apps/web/js/dashboard.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../apps/web/css/admin.css',import.meta.url),'utf8');
const a=source.indexOf('function createAdminDrawerController('),b=source.indexOf('const adminDrawer=',a);
assert.ok(a>=0&&b>a,'actual controller present');
const create=vm.runInNewContext(source.slice(a,b)+'\ncreateAdminDrawerController');
function fixture(mobile=true){
 const doc={activeElement:null,modal:false,querySelector(s){return this.modal&&s==='dialog[open]'?{}:null}};
 const control=()=>({attrs:{},contains(e){return e===this},focus(){doc.activeElement=this},setAttribute(k,v){this.attrs[k]=v},removeAttribute(k){delete this.attrs[k]}});
 const menu=control(),current=control(),other=control(),outside=control(),closeButton=control(),flags=new Set();
 const sidebar={...control(),inert:false,classList:{toggle(k,v){v?flags.add(k):flags.delete(k)}},
  contains(e){return e===current||e===other||e===closeButton||e===this},querySelector(s){return s.includes('aria-current')?current:other}};
 const media={matches:mobile,cb:null,addEventListener(n,f){assert.equal(n,'change');this.cb=f}};
 const ctrl=create(sidebar,menu,media,doc,opened=>opened?"Close menu":"Open menu",closeButton);
 return {ctrl,sidebar,menu,current,other,outside,closeButton,doc,flags,resize(m){media.matches=m;media.cb()}};
}
test('mobile closed drawer hides semantics and keyboard subtree; open sets exact disclosure and focus',()=>{
 const f=fixture();assert.equal(f.sidebar.inert,true);assert.equal(f.sidebar.attrs['aria-hidden'],'true');assert.equal(f.menu.attrs['aria-expanded'],'false');assert.equal(f.menu.attrs['aria-label'],'Open menu');assert.equal(f.closeButton.hidden,true);
 f.menu.focus();f.ctrl.toggle();
 assert.equal(f.sidebar.inert,false);assert.equal(f.sidebar.attrs['aria-hidden'],undefined);assert.equal(f.menu.attrs['aria-expanded'],'true');assert.equal(f.menu.attrs['aria-label'],'Close menu');assert.equal(f.closeButton.hidden,false);assert.equal(f.closeButton.attrs['aria-label'],'Close menu');assert.ok(f.flags.has('open'));assert.equal(f.doc.activeElement,f.current);
 f.ctrl.toggle();assert.equal(f.doc.activeElement,f.menu);assert.equal(f.sidebar.inert,true);assert.ok(!f.flags.has('open'));
});
test('navigation and Escape close only mobile disclosure and return focus from inside',()=>{
 const f=fixture();f.ctrl.toggle();f.other.focus();let prevented=0;
 f.ctrl.key({key:'Escape',preventDefault:()=>prevented++});
 assert.equal(prevented,1);assert.equal(f.doc.activeElement,f.menu);assert.equal(f.sidebar.inert,true);
 f.ctrl.toggle();f.ctrl.close();assert.equal(f.doc.activeElement,f.menu);
 f.ctrl.toggle();f.doc.modal=true;f.ctrl.key({key:'Escape'});assert.equal(f.sidebar.inert,false);
 f.doc.modal=false;f.ctrl.key({key:'Escape',defaultPrevented:true});assert.equal(f.sidebar.inert,false);
});
test('outside click preserves focus on a legitimate external target; inside click does not close',()=>{
 const f=fixture();f.ctrl.toggle();f.ctrl.outside({target:f.other});assert.equal(f.sidebar.inert,false);
 f.outside.focus();f.ctrl.outside({target:f.outside});assert.equal(f.sidebar.inert,true);assert.equal(f.doc.activeElement,f.outside);
});
test('visible drawer close control and focus leaving restore an unobscured target',()=>{
 const f=fixture();f.ctrl.toggle();f.closeButton.focus();f.ctrl.close();
 assert.equal(f.doc.activeElement,f.menu);assert.ok(f.closeButton.hidden);
 f.ctrl.toggle();f.outside.focus();f.ctrl.focusOutside({target:f.outside});
 assert.ok(f.sidebar.inert);assert.equal(f.doc.activeElement,f.outside);
});
test('responsive transition restores desktop access and collapses mobile without hidden focus',()=>{
 const f=fixture(false);assert.equal(f.sidebar.inert,false);assert.equal(f.sidebar.attrs['aria-hidden'],undefined);
 f.current.focus();f.resize(true);assert.equal(f.doc.activeElement,f.menu);assert.equal(f.sidebar.inert,true);
 f.resize(false);assert.equal(f.sidebar.inert,false);assert.equal(f.doc.activeElement,f.current);assert.equal(f.menu.attrs['aria-expanded'],'false');
 f.ctrl.toggle();assert.ok(!f.flags.has('open'));
});
test('desktop resize while mobile close has focus restores visible navigation even after CSS blur',()=>{
 const f=fixture();f.ctrl.toggle();f.closeButton.focus();f.ctrl.focusOutside({target:f.closeButton});
 f.resize(false);assert.equal(f.doc.activeElement,f.current);assert.equal(f.sidebar.inert,false);
 const g=fixture();g.ctrl.toggle();g.closeButton.focus();g.ctrl.focusOutside({target:g.closeButton});
 g.doc.body={};g.doc.activeElement=g.doc.body;g.resize(false);assert.equal(g.doc.activeElement,g.current);
});
test('narrow CSS hides collapsed subtree even before JS and reserves menu/nav target',()=>{
 assert.match(css,/\.sidebar\{width:min\(260px,calc\(100vw - 16px\)\);transform:translateX\(-105%\);visibility:hidden;/);
 assert.match(css,/\.sidebar\.open\{transform:translateX\(0\);visibility:visible\}/);
 assert.match(css,/\.mobile-menu\{display:inline-grid;place-items:center;width:44px;height:44px;/);
 assert.match(css,/\.nav-item\{min-height:44px;min-width:44px;max-width:100%/);
 assert.match(source,/adminDrawer\.close\(\);\}/);
});
test('compact drawer closure does not hide the connection-mode status',()=>{
 const mobile=css.match(/@media\(max-width:720px\)\{[^\n]*?\.mode-label\{([^}]+)\}\}/);
 assert.ok(mobile,'actual compact mode rule present');
 const declarations=Object.fromEntries(mobile[1].split(';').map(s=>s.split(':')));
 assert.equal(declarations.display,'block');
 assert.equal(declarations.flex,'0 0 100%');
 assert.equal(declarations['white-space'],'normal');
 assert.equal(declarations['overflow-wrap'],'anywhere');
 assert.match(css,/\.mode-label\{font-size:8px;letter-spacing:\.7px;color:var\(--amber\);white-space:nowrap\}/);
});
