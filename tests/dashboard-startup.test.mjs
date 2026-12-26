import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs';
const source=fs.readFileSync(new URL('../apps/web/js/dashboard.js',import.meta.url),'utf8'),old=fs.readFileSync(new URL('../apps/web/admin.html',import.meta.url),'utf8');
function fixture(html,omit=[]){
 const nodes=new Map(),events={},calls={reads:[],writes:0,fetch:0,timers:0,sw:0},appended=[];
 const el=(id='')=>({id,children:[],style:{},hidden:false,inert:false,disabled:false,value:'',innerHTML:'',textContent:'',dataset:{},attrs:{},events:{},classList:{add(){},remove(){},contains(){return false;},toggle(){}},
  setAttribute(k,v){this.attrs[k]=v;},removeAttribute(k){delete this.attrs[k];},addEventListener(n,f){this.events[n]=f;},appendChild(n){this.children.push(n);},prepend(n){this.children.unshift(n);},focus(){},querySelector(){return null;},querySelectorAll(){return[];},contains(){return false;},close(){this.open=false;}});
 for(const m of html.matchAll(/<([\w-]+)[^>]*\bid="([^"]+)"/g))if(!omit.includes(m[2]))nodes.set(m[2],Object.assign(el(m[2]),{tag:m[1]}));
 const layout=el('layout'),body=el('body'),control=[...nodes.values()].filter(x=>['button','select','input','textarea','fieldset'].includes(x.tag));
 body.prepend=x=>{appended.unshift(x);};body.appendChild=x=>appended.push(x);
 const doc={body,documentElement:{lang:'en'},getElementById:id=>nodes.get(id)||null,querySelector:s=>s==='.layout'?layout:null,querySelectorAll:s=>s==='button,input,select,textarea,fieldset'?control:s==='dialog'?[nodes.get('apiLoginDialog')].filter(Boolean):s==='form'?[nodes.get('apiLoginForm')].filter(Boolean):[],createElement:()=>el(),addEventListener(n,f){events[n]=f;}};
 const store=name=>({getItem(k){calls.reads.push([name,k]);return null;},setItem(){calls.writes++;},removeItem(){calls.writes++;}});
 const window={localStorage:store('local'),sessionStorage:store('session'),addEventListener(n,f){if(n==='load')calls.sw++;},setInterval(){calls.timers++;},matchMedia(){return{matches:false,addEventListener(){}};}};
 const env={window,document:doc,navigator:{serviceWorker:{register(){throw Error('no service worker registration in fixture');}}},fetch:async()=>{calls.fetch++;throw Error('no network')},setTimeout(){return 1;},clearTimeout(){},URL,Blob,console};
 return {run:()=>vm.runInNewContext(source,env),layout,appended,control,calls,nodes,events,doc};
}
test('main old matching exact markup renders local demo without accessing API',()=>{
 const f=fixture(old);assert.doesNotThrow(f.run);assert.ok(f.calls.reads.some(x=>x[0]==='session'));assert.equal(f.calls.fetch,0);
});
test('dashboard membership/access UI role predicate is scoped and fail closed',()=>{
 const role=source.match(/^function currentRole\(\).*$/m)?.[0],guard=source.match(/^function canManageMembers\(\).*$/m)?.[0];
 assert.ok(role&&guard);
 for(const [remote,company,expected] of [
   [null,'a',false],
   [{user:{role:'platform_admin'},companies:[{id:'a'}]},'a',true],
   [{user:{role:'platform_admin'},companies:[{id:'a'}]},'b',false],
   [{user:{role:'user'},companies:[{id:'a',role:'company_admin'},{id:'b',role:'viewer'}]},'a',true],
   [{user:{role:'user'},companies:[{id:'a',role:'company_admin'},{id:'b',role:'viewer'}]},'b',false],
   [{user:{role:'user'},companies:[{id:'a',role:'editor'}]},'a',false],
   [{user:{role:'user'},companies:[{id:'a',role:'broadcaster'}]},'a',false],
   [{user:{role:'user'},companies:[{id:'a',role:'viewer'}]},'a',false],
   [{user:{role:'platform_admin'},companies:null},'a',false]
 ]){
   assert.equal(vm.runInNewContext(role+'\n'+guard+'\ncanManageMembers()',{remote,selectedCompany:()=>company}),expected);
 }
});
