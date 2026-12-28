import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const source=fs.readFileSync(process.env.WAYLINE_DASHBOARD_UNDER_TEST||new URL('../apps/web/js/dashboard.js',import.meta.url),'utf8');
const markup=fs.readFileSync(new URL('../apps/web/admin.html',import.meta.url),'utf8');
const part=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
function fixture({refresh=true,disconnectDuringRefresh=false,refreshHeld=false,actualToast=false,refreshRawError=false}={}){
 const nodes=new Map(),queue=[],toasts=[],timers=[],stores=[];let active='opener',clears=0,refreshes=0,releaseRefresh;const refreshDone=new Promise(r=>releaseRefresh=r);
 const $=id=>{if(!nodes.has(id))nodes.set(id,{id,open:false,hidden:false,value:'',textContent:'',placeholder:'',classList:{remove(){},add(){}},showModal(){this.open=true;},close(){this.open=false;active='opener';},setAttribute(k){if(k==='open')this.open=true;},hasAttribute(k){return k==='open'&&this.open;},focus(){active=id;}});return nodes.get(id)};
 const ctx={remote:null,loadedRemoteCompanyId:'',remoteRefreshSequence:0,state:{},SESSION:'synthetic',selectedCompany:()=>'a',tr:k=>k,toast:m=>toasts.push(m),$,apiBase:()=>'',AbortSignal,
  fetch:(path,opts)=>new Promise(resolve=>queue.push({path,opts,resolve})),validRemoteSession:d=>!!d?.token&&d.companies?.length>0,
  storageSet:(...args)=>stores.push(args),storageRemove:()=>{clears++},loadLocal:()=>({}),render(){},
  async refreshRemote(){refreshes++;if(disconnectDuringRefresh)ctx.disconnect(false);if(refreshHeld)await refreshDone;if(refreshRawError)ctx.toast('raw synthetic server error');return refresh;},
  toastTimer:0,clearTimeout:()=>{},setTimeout:fn=>{timers.push(fn);return timers.length}
 };
 vm.createContext(ctx);
 vm.runInContext(part('let adminScopeEpoch=','const companyName=')+(actualToast?part('function toast(m)','function save()'):'')+part('async function connect(email,password)','function setOptions(')+part('function openLoginDialog(){'," $('apiLoginForm').addEventListener"),ctx);
 return {ctx,$,queue,toasts,timers,stores,clears:()=>clears,refreshes:()=>refreshes,releaseRefresh,get active(){return active},open:()=>ctx.openLoginDialog(),cancel:()=>ctx.cancelLogin(),send:()=>ctx.connect('synthetic@example.invalid','synthetic-password'),reply:(i,data,status=200)=>queue[i].resolve({status,ok:status>=200&&status<300,json:async()=>data})};
}
const good={token:'not-a-real-token',companies:[{id:'a'}],user:{id:'synthetic'}};
test('current failed login stays visible in modal and never projects raw response or credential-like text',async()=>{
 const f=fixture();f.open();const p=f.send();assert.equal(f.$('apiLoginStatus').textContent,'loginConnecting');
 f.reply(0,{error:'server returned private synthetic-password'},401);await p;
 assert.equal(f.$('apiLoginDialog').open,true);assert.equal(f.$('apiLoginStatus').textContent,'loginRejected');assert.equal(f.toasts.length,0);assert.equal(f.stores.length,0);
});
test('failed tentative company refresh explains failure inside the same dialog after disconnect',async()=>{
 for(const disconnectDuringRefresh of [true,false]){const f=fixture({refresh:false,disconnectDuringRefresh});f.open();const p=f.send();f.reply(0,good);await p;assert.equal(f.ctx.remote,null);assert.equal(f.$('apiLoginDialog').open,true);assert.equal(f.$('apiLoginStatus').textContent,'loginRefreshFailed');assert.equal(f.stores.length,0);}
});
test('superseded or canceled attempt cannot change newer dialog status; exact latest failure only',async()=>{
 const f=fixture();f.open();const a=f.send();f.cancel();f.open();const b=f.send();
 f.reply(0,{error:'old failure'},401);await a;assert.equal(f.$('apiLoginStatus').textContent,'loginConnecting');assert.equal(f.$('apiLoginDialog').open,true);
 f.reply(1,{error:'different'},429);await b;assert.equal(f.$('apiLoginStatus').textContent,'loginRateLimited');assert.equal(f.toasts.length,0);
 f.cancel();assert.equal(f.$('apiLoginStatus').textContent,'');assert.equal(f.$('apiLoginPassword').value,'');
});
test('opening focuses email immediately; canceled dialog cannot leave delayed focus work that steals password focus',()=>{
 const f=fixture();f.open();assert.equal(f.active,'apiLoginEmail');f.cancel();f.open();f.$('apiLoginPassword').focus();for(const fn of f.timers)fn();
 assert.equal(f.active,'apiLoginPassword');assert.equal(f.timers.length,0);
});
test('modal has a persistent live region and localized original labels, title and description',()=>{
 const text=markup.slice(markup.indexOf('<dialog id="apiLoginDialog"'),markup.indexOf('</dialog>'));
 assert.match(text,/id="apiLoginStatus"[^>]*role="status"[^>]*aria-live="polite"[^>]*aria-atomic="true"/);
 assert.match(text,/aria-describedby="apiLoginDescription"/);
 for(const key of ['loginTitle','loginDescription','loginEmailLabel','loginPasswordLabel','loginCancel','loginSubmit'])assert.match(text,new RegExp('data-i18n="'+key+'"'));
});

test('native close and immediate reopen retire the old pending auth before queued close handling',async()=>{
 const f=fixture();f.open();const old=f.send();f.$('apiLoginDialog').close();f.open();
 assert.equal(f.active,'apiLoginEmail');assert.equal(f.$('apiLoginStatus').textContent,'');
 f.reply(0,good);await old;assert.equal(f.ctx.remote,null);assert.equal(f.stores.length,0);assert.equal(f.$('apiLoginStatus').textContent,'');assert.equal(f.$('apiLoginDialog').open,true);
});
test('ordinary successful sign-in clears modal status, closes and persists only validated current session',async()=>{
 const f=fixture();f.open();const p=f.send();f.reply(0,good);await p;
 assert.equal(f.$('apiLoginDialog').open,false);assert.equal(f.$('apiLoginStatus').textContent,'');assert.equal(f.$('apiLoginPassword').value,'');assert.equal(f.stores.length,1);assert.equal(f.ctx.remote.token,good.token);assert.deepEqual(f.toasts,['loginConnected']);
});

test('native close without queued event prevents held auth and tentative refresh from establishing any session or feedback',async()=>{
 const before=fixture();before.open();before.$('apiLoginPassword').value='synthetic';const p=before.send();before.$('apiLoginDialog').close();before.reply(0,good);await p;
 assert.equal(before.ctx.remote,null);assert.equal(before.refreshes(),0);assert.equal(before.stores.length,0);assert.equal(before.toasts.length,0);assert.equal(before.$('apiLoginStatus').textContent,'');assert.equal(before.$('apiLoginPassword').value,'');
 const after=fixture({refreshHeld:true});after.open();after.$('apiLoginPassword').value='synthetic';const q=after.send();after.reply(0,good);await new Promise(setImmediate);
 assert.equal(after.refreshes(),1);assert.equal(after.ctx.remote.token,good.token);
 after.$('apiLoginDialog').close();after.releaseRefresh();await q;
 assert.equal(after.ctx.remote,null);assert.equal(after.stores.length,0);assert.equal(after.toasts.length,0);assert.equal(after.$('apiLoginStatus').textContent,'');assert.equal(after.$('apiLoginPassword').value,'');
});

test('closed modal-origin tentative refresh cannot project raw server toast while exact attempt settles',async()=>{
 const f=fixture({actualToast:true,refreshHeld:true,refresh:false,refreshRawError:true});f.open();f.$('apiLoginPassword').value='synthetic';
 const p=f.send();f.reply(0,good);await new Promise(setImmediate);assert.equal(f.ctx.remote.token,good.token);
 f.$('apiLoginDialog').close();f.releaseRefresh();await p;
 assert.equal(f.ctx.remote,null);assert.equal(f.$('toast').textContent,'');assert.equal(f.$('apiLoginStatus').textContent,'');assert.equal(f.$('apiLoginPassword').value,'');assert.equal(f.timers.length,0);
});

test('settled rejection followed by immediate native close/reopen clears retired password but queued old close cannot wipe new entry',async()=>{
 const f=fixture();f.open();f.$('apiLoginPassword').value='synthetic retired';const p=f.send();f.reply(0,{},401);await p;
 assert.equal(f.$('apiLoginPassword').value,'synthetic retired');
 const dialog=f.$('apiLoginDialog');dialog.close();f.open();assert.equal(f.$('apiLoginPassword').value,'');assert.equal(f.$('apiLoginStatus').textContent,'');
 f.$('apiLoginPassword').value='synthetic fresh';
 f.ctx.handleLoginDialogClose({currentTarget:dialog});
 assert.equal(f.$('apiLoginPassword').value,'synthetic fresh');assert.equal(dialog.open,true);
});
