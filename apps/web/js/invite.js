let token=new URLSearchParams(location.search).get('token')||'';
if(/^[a-f0-9]{64}$/i.test(token)){try{sessionStorage.setItem('wayline-invitation-token',token);}catch{}history.replaceState(null,'',location.pathname);}
else{try{token=sessionStorage.getItem('wayline-invitation-token')||'';}catch{token='';}}
const form=document.getElementById('inviteForm');
const status=document.getElementById('inviteStatus');
const submit=document.getElementById('inviteSubmit');
const adminLink=document.getElementById('adminLink');
const apiBase=(window.WAYLINE_CONFIG?.apiBase||'').replace(/\/$/,'');
function show(message,tone=''){status.textContent=message;status.className='status '+tone;}
if(!/^[a-f0-9]{64}$/i.test(token)){
  form.hidden=true;
  show('This invitation link is missing or invalid. Ask the company administrator for a new link.','error');
}else{
  history.replaceState(null,'',location.pathname);
}
form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!token)return;
  const password=document.getElementById('invitePassword').value;
  const confirmation=document.getElementById('inviteConfirm').value;
  if(password!==confirmation){show('The passwords do not match.','error');return;}
  if(password.length<12||password.length>256){show('Use a password between 12 and 256 characters.','error');return;}
  submit.disabled=true;
  show('Validating invitation…');
  try{
    const response=await fetch(apiBase+'/api/v1/auth/accept-invitation',{
      method:'POST',
      headers:{'content-type':'application/json',accept:'application/json'},
      body:JSON.stringify({token,password}),
      cache:'no-store',
      signal:AbortSignal.timeout(20000)
    });
    const result=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(result.error||'Invitation could not be accepted ('+response.status+').');
    try{sessionStorage.removeItem('wayline-invitation-token');}catch{}
    form.hidden=true;
    show('Access to '+result.company_name+' was added. Sign in with your email and password.','success');
    adminLink.hidden=false;
  }catch(error){
    show(error.message||'Invitation could not be accepted.','error');
  }finally{submit.disabled=false;}
});
