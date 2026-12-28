import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source=fs.readFileSync(process.env.WAYLINE_DASHBOARD_UNDER_TEST||new URL('../apps/web/js/dashboard.js',import.meta.url),'utf8');
const part=(a,b)=>{const start=source.indexOf(a),end=source.indexOf(b,start);assert.ok(start>=0&&end>start);return source.slice(start,end);};
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=uuid(1),created_at='2026-12-27T00:00:00.000Z',expires_at='2027-01-03T00:00:00.000Z';
const unusual='second&"\'<tag>@example.invalid';
const member=(n,email)=>({id:uuid(n),email,role:'viewer',created_at});
const invite=(n,email)=>({...member(n,email),expires_at,accepted_at:null,revoked_at:null});
const labels={en:['Change role','Remove member','Revoke invitation'],ru:['Изменить роль','Удалить участника','Отозвать приглашение'],tg:['Тағйири нақш','Ҳазфи аъзо','Бекор кардани даъват']};
const actions=['change-member-role','remove-member','revoke-invitation'];
const decode=s=>s.replace(/&(amp|lt|gt|quot|#39);/g,(_,k)=>({amp:'&',lt:'<',gt:'>',quot:'"','#39':"'"})[k]);
function fixture(lang){
 const state={members:[member(1,'self@example.invalid'),member(2,'first@example.invalid'),member(3,unusual)],invitations:[invite(4,'invite@example.invalid'),invite(5,unusual)]};
 const nodes=new Map(),$=id=>{if(!nodes.has(id))nodes.set(id,{innerHTML:'',textContent:'',hidden:false});return nodes.get(id);};
 const scope={},connection={user:{id:actor}},ctx={lang,state,$,remote:connection,remoteRefreshSequence:1,loadedRemoteCompanyId:'fiction',
   remoteScopeCurrent:t=>t.company==='fiction'&&t.connection===connection,canManageMembers:()=>scope.allowed!==false,activeTeamMutation:null,
   teamObservation:{ticket:{company:'fiction',connection},sequence:1,actor,members:state.members,invitations:state.invitations}};
 vm.createContext(ctx);
 vm.runInContext(part('const dict=','const base=')+part('const escape=','Object.assign(dict.en,{loginEyebrow:')+part('const tr=','const selectedCompany=')+part('function validTeamList(','// The API returns an offset page')+part('function renderTeam(){','Object.assign(dict.en,{auditRefresh'),ctx);
 assert.equal(ctx.validTeamList({members:state.members},'members'),true);
 assert.equal(ctx.validTeamList({invitations:state.invitations},'invitations'),true);
 return {ctx,scope,state,render(){ctx.renderTeam();return $('teamMembers').innerHTML+$('invitationList').innerHTML;},nodes};
}
function buttons(html){
 return [...html.matchAll(/<button ([^>]+)>([^<]*)<\/button>/g)].map(([,attrs,body])=>{
   const kv=Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)].map(([,k,v])=>[k,decode(v)]));
   // Require all bytes in attributes to be parsed; injected quote/tag is not legitimate markup.
   assert.equal(attrs.replace(/[\w-]+="[^"]*"/g,'').trim(),'');
   return {...kv,body:decode(body)};
 });
}
for(const [lang,names] of Object.entries(labels))for(const [i,action] of actions.entries()){
 test(lang+' '+action+' identifies both already-visible row targets before activation',()=>{
  const html=fixture(lang).render(),rows=buttons(html).filter(b=>b['data-action']===action);
  const emails=i===2?['invite@example.invalid',unusual]:['first@example.invalid',unusual];
  const ids=i===2?[uuid(4),uuid(5)]:[uuid(2),uuid(3)];
  assert.equal(rows.length,2);assert.deepEqual(rows.map(b=>b['data-id']),ids);
  assert.deepEqual(rows.map(b=>b.body),[names[i],names[i]]);
  assert.deepEqual(rows.map(b=>b['aria-label']),emails.map(e=>names[i]+': '+e));
  assert.equal(new Set(rows.map(b=>b['aria-label'])).size,2);
  assert.ok(html.includes('second&amp;&quot;&#39;&lt;tag&gt;@example.invalid'));
  assert.ok(!html.includes('<tag>'));
 });
}
test('existing admitted row shape, self, stale, mutation and role guards remain unchanged',()=>{
 const f=fixture('en');
 assert.equal(f.ctx.validTeamList({members:[member(2,'')]},'members'),false);
 assert.equal(f.ctx.validTeamList({members:[{...member(2,'x'),email:null}]},'members'),false);
 assert.equal(f.ctx.validTeamList({invitations:[invite(4,'')]},'invitations'),false);
 assert.ok(buttons(f.render()).every(b=>b['data-id']!==actor));
 f.ctx.activeTeamMutation={};assert.equal(buttons(f.render()).length,0);
 f.ctx.activeTeamMutation=null;f.ctx.remoteRefreshSequence=2;assert.equal(buttons(f.render()).length,0);
 f.ctx.remoteRefreshSequence=1;f.scope.allowed=false;assert.equal(buttons(f.render()).length,0);
});
// A duplicate visible email is not evidence of a distinct identity; never manufacture one.
test('duplicate visible email retains the exact displayed text, not a hidden ID',()=>{
 const f=fixture('en');f.state.members[2].email=f.state.members[1].email;
 const rows=buttons(f.render()).filter(b=>b['data-action']==='change-member-role');
 assert.deepEqual(rows.map(b=>b['aria-label']),['Change role: first@example.invalid','Change role: first@example.invalid']);
});
