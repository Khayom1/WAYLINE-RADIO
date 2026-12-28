import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const source=fs.readFileSync(process.env.WAYLINE_DASHBOARD_UNDER_TEST||new URL('../apps/web/js/dashboard.js',import.meta.url),'utf8');
const part=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const actor='00000000-0000-4000-8000-000000000001',id='00000000-0000-4000-8000-000000000002',inviteId='00000000-0000-4000-8000-000000000003';
const member={id,email:'synthetic@example.invalid',role:'viewer',created_at:'2026-12-27T00:00:00.000Z'};
const invitation={id:inviteId,email:'invite@example.invalid',role:'editor',created_at:'2026-12-27T00:00:00.000Z',expires_at:'2027-01-03T00:00:00.000Z',accepted_at:null,revoked_at:null};
function fixture({action='remove-member',change=null,response=null,role='company_admin',answer='editor',refresh=true,witness=true,confirmation=true,refreshWitness=false}={}){
 let company='a',epoch=1,seq=1,view={},page='team',connection={token:'synthetic',user:{id:actor,role:'user'}},currentRole=role;
 const state={members:[{...member}],invitations:[{...invitation}]},calls=[],messages=[],pending=[],nodes=new Map();
 const list={contains:n=>n===row},otherList={contains:n=>n===row},row={contains:b=>b===button};let currentRow=row,currentList=list;
 const button={dataset:{action,id:action==='revoke-invitation'?inviteId:id},disabled:false,isConnected:true,closest:()=>currentRow};
 const $=k=>{if(k==='teamMembers')return currentList;if(k==='invitationList')return currentList;if(!nodes.has(k))nodes.set(k,{hidden:false,disabled:false,innerHTML:'',textContent:''});return nodes.get(k)};
 list.innerHTML='';otherList.innerHTML='';
 const ticket=()=>({connection,company,epoch,role:currentRole});
 const live=t=>t&&t.connection===connection&&t.company===company&&t.epoch===epoch&&t.role===currentRole;
 const controls={rotate(){epoch++},refresh(){seq++},navigateABA(){page='library';view={};page='team';view={}},detach(){button.isConnected=false},reparent(){currentRow={contains:b=>b===button}},replaceList(){currentList=otherList},replaceRows(){state.members=state.members.map(x=>({...x}));state.invitations=state.invitations.map(x=>({...x}))},changeRole(){currentRole='viewer'},changeActor(){connection.user.id=id}};
 const ctx={state,get remote(){return connection},get remoteRefreshSequence(){return seq},get loadedRemoteCompanyId(){return company},get activePage(){return page},get stationViewEpoch(){return view},activeTeamMutation:null,teamObservation:null,
  selectedCompany:()=>company,captureRemoteScope:ticket,captureAdminScope:()=>['company_admin','platform_admin'].includes(currentRole)?ticket():null,remoteScopeCurrent:live,adminScopeCurrent:live,
  canManageMembers:()=>['company_admin','platform_admin'].includes(currentRole),canEdit:()=>true,currentDashboardButton:b=>b===button&&b.isConnected&&!b.disabled,$,tr:k=>k,toast:m=>messages.push(m),escape:s=>String(s??''),AbortSignal,Date,
  confirm(){change?.(controls);return confirmation},prompt(){change?.(controls);return answer},apiBase:()=>'',accessDenied(){calls.push({denied:true})},
  async api(path,method,data){calls.push({path,method,data,company});return {}},
  async fetch(path,options){calls.push({path,options});if(options.method==='GET')return new Promise(resolve=>pending.push(resolve));const body=options.body?JSON.parse(options.body):null;
   const exact=body?{ok:true,role:body.role}:{ok:true};return response?response(exact,controls):{status:200,redirected:false,json:async()=>exact};},
  async refreshRemote(){calls.push({refresh:true});seq++;if(refreshWitness)setWitness();return refresh}
 };
 vm.createContext(ctx);
 const helpers=source.includes('function validTeamList(')?part('function validTeamList(','function validAuditPage('):'';
 const mutations=source.includes('function captureTeamRowAction(')?part('function captureTeamRowAction(','async function scheduleAnnouncement('):part('async function revokeInvitation(','async function scheduleAnnouncement(');
 vm.runInContext(helpers+part('function renderTeam(){','Object.assign(dict.en,{auditRefresh')+mutations,ctx);
 const setWitness=()=>{ctx.teamObservation={ticket:ticket(),sequence:seq,members:state.members,invitations:state.invitations,actor:connection.user.id}};controls.refreshWitness=()=>{seq++;setWitness()};controls.abaWitness=()=>{epoch+=2;seq+=2;setWitness()};controls.otherCompanyWitness=()=>{company='b';epoch++;seq++;state.members=[{...member,email:'company-b-member@example.invalid'}];state.invitations=[{...invitation,email:'company-b-invite@example.invalid'}];setWitness();ctx.renderTeam();};
 if(helpers&&witness)setWitness();
 const run=()=>action==='revoke-invitation'?ctx.revokeInvitation(inviteId,button):action==='change-member-role'?ctx.changeMemberRole(id,button):ctx.removeMember(id,button);
 return {ctx,state,calls,messages,controls,button,list,nodes,pending,run,render:()=>ctx.renderTeam(),reply:(payload,status=200,redirected=false)=>pending.shift()({status,redirected,ok:status>=200&&status<300,json:async()=>payload})};
}
test('new refresh and malformed team observations do not project private old rows as actionable',()=>{
 const f=fixture();f.render();assert.match(f.list.innerHTML,/data-action="revoke-invitation"/);
 f.controls.refresh();f.render();assert.doesNotMatch(f.list.innerHTML,/invite@example.invalid|data-action=/);assert.match(f.nodes.get('teamListStatus').textContent,/teamListUnavailable/);
});
test('observed scope, Team view ABA, row detach/reparent/replacement or actor change during modal never mutates',async()=>{
 for(const action of ['remove-member','change-member-role','revoke-invitation'])for(const move of ['rotate','refresh','navigateABA','detach','reparent','replaceList','replaceRows','changeRole','changeActor']){
  const f=fixture({action,change:c=>c[move]()});await f.run();assert.equal(f.calls.length,0,action+' '+move);
 }
});
test('missing current list and invalid role never dispatch access mutation',async()=>{
 for(const action of ['remove-member','change-member-role','revoke-invitation']){const f=fixture({action,witness:false});await f.run();assert.equal(f.calls.length,0);}
 for(const answer of ['platform_admin','company_admin','',null]){const f=fixture({action:'change-member-role',answer});await f.run();assert.equal(f.calls.length,0);}
});
test('exact scoped access receipt distinguishes refresh failed from ambiguous success and fences repeat',async()=>{
 for(const action of ['remove-member','change-member-role','revoke-invitation']){
  const malformed=fixture({action,response:()=>({status:202,redirected:false,json:async()=>({ok:true})})});await malformed.run();assert.equal(malformed.calls.length,1);assert.equal(malformed.messages.at(-1),'teamMutationUnknown');await malformed.run();assert.equal(malformed.calls.length,1);
  const f=fixture({action,refresh:false});await f.run();assert.equal(f.calls.length,2);assert.equal(f.calls[0].options.cache,'no-store');assert.equal(f.calls[0].options.redirect,'error');assert.equal(f.messages.at(-1),'teamMutationRefreshFailed');
 }
});
test('exact scoped team GET rejects old-generation denial and malformed or duplicate rows',async()=>{
 const f=fixture();assert.equal(typeof f.ctx.readTeamList,'function');
 let p=f.ctx.readTeamList(f.ctx.captureRemoteScope(),1,'members');f.reply({members:[member]});assert.equal((await p).length,1);
 p=f.ctx.readTeamList(f.ctx.captureRemoteScope(),1,'members');f.controls.refresh();f.reply({},403);await assert.rejects(p,e=>e.stale===true);
 for(const [kind,body] of [['members',{members:[member,member]}],['members',{members:[{...member,role:'platform_admin'}]}],['invitations',{invitations:[{...invitation,accepted_at:'2026-12-27T00:00:00.000Z'}]}]]){
  const h=fixture();const q=h.ctx.readTeamList(h.ctx.captureRemoteScope(),1,kind);h.reply(body);await assert.rejects(q);
 }
});

test('cancel and self/role restrictions preserve existing exact controls; known receipt plus verified refresh acknowledges only scoped effect',async()=>{
 for(const action of ['remove-member','change-member-role','revoke-invitation']){const f=fixture({action,confirmation:false});await f.run();assert.equal(f.calls.length,0);assert.equal(f.button.isConnected,true);}
 const f=fixture({action:'change-member-role',refreshWitness:true});await f.run();assert.equal(f.messages.at(-1),'teamMutationSaved');
 const wrong=fixture({action:'change-member-role',response:()=>({status:200,redirected:false,json:async()=>({ok:true,role:'viewer'})})});await wrong.run();assert.equal(wrong.messages.at(-1),'teamMutationUnknown');
});
test('uncertain settlement invalidates earlier same-company refreshed witness, including observed scope ABA',async()=>{
 for(const move of ['refreshWitness','abaWitness']){
  const f=fixture({response:(_,c)=>{c[move]();return {status:202,redirected:false,json:async()=>({ok:true})}}});
  await f.run();assert.equal(f.ctx.teamObservation,null);await f.run();assert.equal(f.calls.length,1);
 }
});

test('settling a retired-company operation restores current other-company controls without using old status or payload',async()=>{
 let during=false;
 const f=fixture({response:(_,c)=>{c.otherCompanyWitness();during=!f.list.innerHTML.includes('data-action=');return {status:202,redirected:false,json:async()=>({ok:true})}}});
 await f.run();assert.equal(during,true);assert.equal(f.ctx.teamObservation.ticket.company,'b');assert.match(f.list.innerHTML,/company-b-invite@example.invalid/);assert.match(f.list.innerHTML,/data-action="revoke-invitation"/);assert.equal(f.messages.length,0);
});
