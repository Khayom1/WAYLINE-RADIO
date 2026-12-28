import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import vm from "node:vm";
const source=readFileSync(new URL("../apps/web/js/dashboard.js",import.meta.url),"utf8");
const slice=(s,a,b)=>{const start=s.indexOf(a),end=s.indexOf(b,start);assert.ok(start>=0&&end>start);return s.slice(start,end);};
function fixture(data,{status=200,redirected=false,denyJson=false,oldApi=false,changeBeforeJson=false,sequenceBeforeJson=false}={}){
 let sequence=1,epoch=1,accessDenied=0;
 const conn={token:'synthetic'};
 const ticket={company:"company-a",connection:conn,epoch:1,role:"editor"};
 const requests=[];
 const sandbox={AbortSignal,apiBase:()=>'https://radio.invalid',captureRemoteScope:()=>ticket,
   remoteScopeCurrent:t=>t===ticket&&epoch===ticket.epoch,accessDenied:()=>{accessDenied++;},
   get remoteRefreshSequence(){return sequence;},
   fetch:async(url,opts)=>{requests.push({url,opts});
     return {status,ok:status>=200&&status<300,redirected,json:async()=>{
       if(changeBeforeJson)epoch++;
       if(sequenceBeforeJson)sequence++;
       if(denyJson)throw Error("bad JSON");
       return data;
     }};
   }};
 const fragment=slice(source,"async function readAnnouncementSnapshot(","// A failed or superseded render");
 const selected="readAnnouncementSnapshot(captureRemoteScope(),1)";
 const result=vm.runInNewContext(fragment+"\n"+selected,sandbox);
 return {result,requests,denials:()=>accessDenied};
}
const row={id:"ann-1",company_id:"company-a",row_version:"103",status:"draft",title_en:"synthetic"};
test("exact GET admits only verified HTTP200 same-company list with unique versioned rows",async()=>{
 for (const data of [{announcements:[]},{announcements:[row,{...row,id:"ann-2",status:"approved",row_version:"4294967295"}]}]){
  const f=fixture(data);assert.deepEqual(await f.result,data);assert.equal(f.requests.length,1);
  const {url,opts}=f.requests[0];
  assert.equal(url,"https://radio.invalid/api/v1/admin/announcements");
  assert.equal(opts.method,"GET");assert.equal(opts.cache,"no-store");assert.equal(opts.redirect,"error");
  assert.equal(opts.headers["x-company-id"],"company-a");assert.equal(opts.headers.authorization,"Bearer synthetic");
  assert.equal(opts.body,undefined);
 }
});
test("ambiguous HTTP status, redirect, foreign or malformed list is rejected",async()=>{
 const invalid=[
  [{announcements:[]},{status:202}],[{announcements:[]},{status:206}],
  [{announcements:[row]},{redirected:true}],[{announcements:[{...row,company_id:"company-b"}]},{}],
  [{announcements:[{...row,companyId:"company-b"}]},{}],[{announcements:[row,row]},{}],
  [{announcements:[{...row,row_version:"0"}]},{}],[{announcements:[{...row,row_version:"4294967296"}]},{}],
  [{announcements:[{...row,row_version:123}]},{}],[{announcements:[{...row,status:"unknown"}]},{}],
  [{announcements:[{...row,id:""}]},{}],[{announcements:[null]},{}],
  [{announcements:Array.from({length:201},(_,i)=>({...row,id:"ann-"+i}))},{}],
  [{announcements:null},{}],[{},{}],[{announcements:[row]},{denyJson:true}]
 ];
 for(const [data,opts] of invalid){
  const f=fixture(data,opts);await assert.rejects(f.result,/could not be verified/);
  assert.equal(f.requests.length,1);assert.equal(f.denials(),0);
 }
});
test("an obsolete sequence or owner epoch cannot publish or deny a replacement",async()=>{
 for(const opts of [{changeBeforeJson:true},{sequenceBeforeJson:true}]){
  const f=fixture({announcements:[]},{...opts,status:403});
  await assert.rejects(f.result,error=>error.stale===true);
  assert.equal(f.denials(),0);
 }
 const current=fixture({announcements:[]},{status:403});
 await assert.rejects(current.result,error=>error.status===403);
 assert.equal(current.denials(),0); // enclosing current refresh owns denial UI
});
