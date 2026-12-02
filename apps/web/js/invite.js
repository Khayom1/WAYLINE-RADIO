const tokenFromUrl=new URLSearchParams(location.search).get('token')||'';
let token=tokenFromUrl;
if(/^[a-f0-9]{64}$/i.test(token)){try{sessionStorage.setItem('wayline-invitation-token',token);}catch{}history.replaceState(null,'',location.pathname);}
else if(!tokenFromUrl){try{token=sessionStorage.getItem('wayline-invitation-token')||'';}catch{token='';}}
else{try{sessionStorage.removeItem('wayline-invitation-token');}catch{}token='';}
const form=document.getElementById('inviteForm');
const status=document.getElementById('inviteStatus');
const submit=document.getElementById('inviteSubmit');
const adminLink=document.getElementById('adminLink');
const languageSelect=document.getElementById('inviteLanguage');
const apiBase=(window.WAYLINE_CONFIG?.apiBase||'').replace(/\/$/,'');
const messages={
 en:{title:'Accept your invitation',intro:'Use your existing WAYLINE account password, or choose a password of at least 12 characters for a new account.',password:'Account password',confirm:'Confirm password',submit:'Accept invitation',invalidToken:'This invitation link is missing or invalid. Ask the company administrator for a new link.',mismatch:'The passwords do not match.',length:'Use a password between 12 and 256 characters.',validating:'Validating invitation…',success:'Access to {company} was added. Sign in with your email and password.',continue:'Continue to sign in',generic:'Invitation could not be accepted. Check the link and try again.',wrongPassword:'The existing account password is incorrect.',expired:'This invitation has expired or was revoked.',used:'This invitation has already been used.',notFound:'Invitation not found.',disabled:'This account is disabled.'},
 ru:{title:'Принять приглашение',intro:'Введите пароль существующей учётной записи WAYLINE или задайте пароль не короче 12 символов для новой учётной записи.',password:'Пароль учётной записи',confirm:'Подтвердите пароль',submit:'Принять приглашение',invalidToken:'Ссылка приглашения отсутствует или недействительна. Запросите новую ссылку у администратора компании.',mismatch:'Пароли не совпадают.',length:'Пароль должен содержать от 12 до 256 символов.',validating:'Проверка приглашения…',success:'Доступ к компании «{company}» добавлен. Войдите со своим email и паролем.',continue:'Перейти ко входу',generic:'Не удалось принять приглашение. Проверьте ссылку и попробуйте снова.',wrongPassword:'Неверный пароль существующей учётной записи.',expired:'Срок приглашения истёк или оно было отозвано.',used:'Это приглашение уже использовано.',notFound:'Приглашение не найдено.',disabled:'Эта учётная запись отключена.'},
 tg:{title:'Қабули даъват',intro:'Пароли ҳисоби мавҷудаи WAYLINE-ро ворид кунед ё барои ҳисоби нав пароли на камтар аз 12 аломат интихоб кунед.',password:'Пароли ҳисоб',confirm:'Паролро тасдиқ кунед',submit:'Қабули даъват',invalidToken:'Пайванди даъват нест ё нодуруст аст. Аз маъмури ширкат пайванди нав пурсед.',mismatch:'Паролҳо мувофиқат намекунанд.',length:'Парол бояд аз 12 то 256 аломат дошта бошад.',validating:'Санҷиши даъват…',success:'Дастрасӣ ба ширкати «{company}» илова шуд. Бо email ва пароли худ ворид шавед.',continue:'Гузаштан ба воридшавӣ',generic:'Даъват қабул нашуд. Пайвандро санҷида, дубора кӯшиш кунед.',wrongPassword:'Пароли ҳисоби мавҷуда нодуруст аст.',expired:'Муҳлати даъват гузаштааст ё он бекор карда шудааст.',used:'Ин даъват аллакай истифода шудааст.',notFound:'Даъват ёфт нашуд.',disabled:'Ин ҳисоб ғайрифаъол аст.'}
};
function language(){
 let saved='';try{saved=localStorage.getItem('wayline-language')||'';}catch{}
 if(['en','ru','tg'].includes(saved))return saved;
 const browser=String(navigator.language||'').slice(0,2).toLowerCase();
 return ['en','ru','tg'].includes(browser)?browser:'en';
}
let lang=language();
function t(key,values={}){let value=messages[lang]?.[key]||messages.en[key]||key;for(const [name,replacement] of Object.entries(values))value=value.replace('{'+name+'}',String(replacement));return value;}
function show(message,tone=''){status.textContent=message;status.className='status '+tone;}
function applyLanguage(){
 document.documentElement.lang=lang;
 document.getElementById('inviteTitle').textContent=t('title');
 document.querySelector('.intro').textContent=t('intro');
 document.querySelector('label[for="invitePassword"]').textContent=t('password');
 document.querySelector('label[for="inviteConfirm"]').textContent=t('confirm');
 submit.textContent=t('submit');
 adminLink.textContent=t('continue');
 languageSelect.value=lang;
}
languageSelect.addEventListener('change',()=>{
 lang=['en','ru','tg'].includes(languageSelect.value)?languageSelect.value:'en';
 try{localStorage.setItem('wayline-language',lang);}catch{}
 applyLanguage();
});
applyLanguage();
if(!/^[a-f0-9]{64}$/i.test(token)){
 form.hidden=true;
 show(t('invalidToken'),'error');
}
form.addEventListener('submit',async event=>{
 event.preventDefault();
 if(!token)return;
 const password=document.getElementById('invitePassword').value;
 const confirmation=document.getElementById('inviteConfirm').value;
 if(password!==confirmation){show(t('mismatch'),'error');return;}
 if(password.length<12||password.length>256){show(t('length'),'error');return;}
 submit.disabled=true;
 show(t('validating'));
 try{
  const response=await fetch(apiBase+'/api/v1/auth/accept-invitation',{
   method:'POST',
   headers:{'content-type':'application/json',accept:'application/json'},
   body:JSON.stringify({token,password}),
   cache:'no-store',
   signal:AbortSignal.timeout(20000)
  });
  const result=await response.json().catch(()=>({}));
  if(!response.ok){
   const key=response.status===401?'wrongPassword':response.status===404?'notFound':response.status===410?'expired':response.status===409?'used':response.status===403?'disabled':'generic';
   if([404,410].includes(response.status)||(response.status===409&&/already been used/i.test(result.error||''))){try{sessionStorage.removeItem('wayline-invitation-token');}catch{}}
   throw new Error(result.error||t(key));
  }
  try{sessionStorage.removeItem('wayline-invitation-token');}catch{}
  form.hidden=true;
  show(t('success',{company:result.company_name}),'success');
  adminLink.hidden=false;
 }catch(error){
  show(error.message||t('generic'),'error');
 }finally{submit.disabled=false;}
});
