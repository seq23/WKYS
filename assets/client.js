import {renderCorporateProcurement,renderPaidPartnershipAgreements} from './corporate-procurement.js';
import {directAvailable,renderDirectCustomer} from './direct-transformation.js';
import {checkoutRecoveryToken} from './checkout-recovery.js';
import {renderFulfillment,clearFulfillment} from './fulfillment.js';
import {funnelRequest,renderAssessment,resetAssessment,hasUnsavedIntake,saveIntakeNow} from './funnel-client.js';
import {journeyProgress} from './journey.js';
const $=id=>document.getElementById(id);let token=null,active=null,data=null,generation=0,expiryTimer,expiryWarnTimer;
const noticeEl=()=>!$('login').hidden&&$('login-notice')?$('login-notice'):$('notice');
const notice=s=>{const target=noticeEl(),other=target===$('notice')?$('login-notice'):$('notice');if(other)other.textContent='';target.textContent=s;};
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
function getValidEmail(){const input=$('login-form').elements.email;const email=(input?.value||'').trim();if(!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){notice('Enter your email address above first.');input?.focus();return null;}return email;}
// Staying signed in after a refresh (her ask 19 Dec 2026): only the short-lived access token, only in this tab's
// sessionStorage (gone when the tab closes), with its expiry; never a refresh token, client data or a password.
// Sign-out, expiry and any failed sign-in remove it.
const SESSION_KEY='wkys.portal.session';
function rememberSession(ttlMs){try{if(token)sessionStorage.setItem(SESSION_KEY,JSON.stringify({t:token,exp:Date.now()+ttlMs}));}catch{}}
function forgetSession(){try{sessionStorage.removeItem(SESSION_KEY);}catch{}}
function storedSession(){try{const v=JSON.parse(sessionStorage.getItem(SESSION_KEY)||'null');if(v&&typeof v.t==='string'&&/^[A-Za-z0-9._-]+$/.test(v.t)&&Number(v.exp)>Date.now()+60000)return v;}catch{}forgetSession();return null;}
function scheduleSessionTimers(expiresIn){
 clearTimeout(expiryTimer);clearTimeout(expiryWarnTimer);
 const ttlMs=Math.max(1,Math.min(Number(expiresIn)||3600,3600))*1000;
 rememberSession(ttlMs);
 const warnLeadMs=5*60*1000;
 if(ttlMs>warnLeadMs){
  expiryWarnTimer=setTimeout(()=>{
   if(!token)return;
   notice('Your session expires in 5 minutes. Save your work now so nothing is lost.');
   if($('assessment-panel')?.classList.contains('has-intake')||hasUnsavedIntake()){
    const saveBtn=el('button','Save my work now');saveBtn.type='button';saveBtn.className='notice-action-btn';
    saveBtn.addEventListener('click',async()=>{
     saveBtn.disabled=true;
     const ok=await saveIntakeNow();
     if(token)notice(ok?'Work saved. Request a fresh sign-in link when you are ready to continue.':'Could not save automatically — click Save and resume later in the form.');
    });
    noticeEl().append(document.createTextNode(' '),saveBtn);
   }
  },ttlMs-warnLeadMs);
 }
 expiryTimer=setTimeout(()=>{
  if(hasUnsavedIntake())void saveIntakeNow({keepalive:true});
  clear();
  notice('Session expired. Enter your email below to get a fresh sign-in link.');
 },ttlMs);
}
async function api(path,body){const res=await fetch('/api/portal/'+path,{method:body===undefined?'GET':'POST',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),cache:'no-store'});let out;try{out=await res.json()}catch{throw Error('Portal service unavailable.');}if(!res.ok){if(res.status===401&&token)clear();throw Error(out.error||'Request failed.');}return out;}
function clear(keep){if(keep!==true)forgetSession();$('direct-transformation-panel').replaceChildren();clearFulfillment();resetAssessment();clearTimeout(expiryTimer);clearTimeout(expiryWarnTimer);generation++;token=null;active=null;data=null;$('workspace').hidden=true;$('logout').hidden=true;$('login').hidden=false;$('login-form').reset();$('request-form').reset();$('search').value='';for(const id of ['metrics','projects','system-list','training','guides','roadmap-list','request-list','client-select'])$(id).replaceChildren();$('welcome').textContent='';$('dates').textContent='';for(const id of ['phase','objectives','scope','next-step','progress-label'])$(id).textContent='';$('progress').value=0;}
function cards(id,items,make){const n=$(id);n.replaceChildren(...items.map(make));if(!items.length)n.append(el('p','Nothing here yet.','muted'));}
function card(item){const n=el('article',undefined,'card');n.append(el('h3',item.title||item.subject),el('span',(item.status||'').replaceAll('_',' '),'status'));if(item.description||item.message)n.append(el('p',item.description||item.message));if(item.due_date||item.created_at)n.append(el('p',item.due_date?'Target: '+item.due_date:'Submitted: '+item.created_at.slice(0,10),'muted'));if(item.start_date)n.append(el('p','Starts: '+item.start_date,'muted'));if(item.founder_response)n.append(el('h4','SPRY response'),el('p',item.founder_response));if(item.kind&&item.percent_complete!==null&&item.percent_complete!==undefined)n.append(el('p','Completion: '+(item.status==='complete'?100:item.status==='planned'?0:item.percent_complete)+'%'));if(item.resource_url){try{const u=new URL(item.resource_url);if(u.protocol==='https:'&&!u.username&&!u.password){const a=el('a','Open your system ↗');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';n.append(a);}}catch{}}return n;}
function guides(){if(!data)return;const q=$('search').value.toLowerCase().trim();cards('guides',data.guides.filter(g=>(g.title+' '+g.body).toLowerCase().includes(q)),g=>{const d=el('details');d.append(el('summary',g.title+' · v'+g.version),el('p',g.body,'guide-body'));return d;});}
function tab(name){document.querySelectorAll('.tab').forEach(n=>n.hidden=n.id!==name);document.querySelectorAll('[data-tab]').forEach(n=>{if(n.dataset.tab===name)n.setAttribute('aria-current','page');else n.removeAttribute('aria-current');});}
async function load(id){const mine=++generation;active=id;data=null;$('workspace').hidden=true;clearFulfillment();const d=await api('dashboard?client='+encodeURIComponent(id));if(mine!==generation||!token)return;data=d;$('welcome').textContent='Welcome, '+d.client.name+'.';$('dates').textContent=[d.client.start_date?'Starts '+d.client.start_date:'',d.client.end_date?'Target graduation '+d.client.end_date:''].filter(Boolean).join(' · ')||'Your personalized engagement';const p=journeyProgress(d.client,d.milestones);$('progress').value=p.percent;$('progress-label').textContent=p.percent+'% complete · '+p.mode;for(const [id,key] of [['phase','phase'],['objectives','objectives'],['scope','scope'],['next-step','next_step']])$(id).textContent=d.client[key]||'Not yet published.';const installed=d.systems.filter(s=>['installed','handed_over'].includes(s.status)).length;const complete=d.milestones.filter(m=>m.status==='complete').length;$('metrics').replaceChildren(...[[installed+' / '+d.systems.length,'Systems installed'],[complete+' / '+d.milestones.length,'Milestones complete'],[d.guides.length,'Approved guides']].map(([v,t])=>{const n=el('div');n.append(el('strong',v),el('span',t));return n;}));cards('projects',d.milestones.filter(m=>m.kind==='project'),card);cards('system-list',d.systems,card);cards('training',d.milestones.filter(m=>m.kind==='training'),card);cards('roadmap-list',d.milestones.filter(m=>['roadmap','graduation'].includes(m.kind)),card);cards('request-list',d.requests,card);guides();const assessmentOnly=d.client.service_tier==='assessment';$('implementation-journey').hidden=assessmentOnly;$('metrics').hidden=assessmentOnly;document.querySelectorAll('[data-tab]').forEach(n=>n.hidden=assessmentOnly&&n.dataset.tab!=='concierge');if(assessmentOnly)tab('concierge');$('workspace').hidden=false;await renderAssessment(token,id,d.client.service_tier,()=>mine===generation&&!!token);await renderFulfillment(token,'client',()=>mine===generation&&!!token,id,{assessmentOnly});if(mine===generation&&token){const panel=$('direct-transformation-panel');panel.replaceChildren();if(!assessmentOnly)await renderPaidPartnershipAgreements(panel,token,()=>mine===generation&&!!token);}}
$('login-form').addEventListener('submit',async e=>{e.preventDefault();const f=e.currentTarget,details=f.querySelector('.password-login'),pwd=f.elements.password?.value||'';if((!details?.open&&!pwd)||(!pwd&&e.submitter!==f.querySelector('button[type="submit"]'))){$('email-login').click();return;}const email=getValidEmail();if(!email)return;if(!pwd){notice('Enter your password or request a sign-in link above.');f.elements.password?.focus();return;}const b=e.submitter||f.querySelector('button[type="submit"]');b.disabled=true;notice('Signing in…');try{const auth=await api('login',{email,password:pwd});token=auth.access_token;scheduleSessionTimers(auth.expires_in);f.reset();$('logout').hidden=false;try{await funnelRequest(token,'claim',{});}catch(err){if(err.status!==503)throw err;}const {clients}=await api('clients');if(!clients.length){offerCheckoutRecovery();return;}$('client-select').replaceChildren(...clients.map(c=>{const o=el('option',c.name);o.value=c.id;return o;}));$('switcher').hidden=clients.length<2;$('login').hidden=true;await load(clients[0].id);tab(data?.client?.service_tier==='assessment'?'concierge':'overview');notice('');}catch(err){clear();notice(err.message);}finally{b.disabled=false;}});
$('logout').addEventListener('click',async()=>{const old=token;clear();notice('Signed out.');if(old){try{const r=await fetch('/api/portal/logout',{method:'POST',headers:{Authorization:'Bearer '+old,'Content-Type':'application/json'},body:'{}',cache:'no-store'});if(!r.ok)notice('Signed out locally. Server logout could not be confirmed.');}catch{notice('Signed out locally. Server logout could not be confirmed.');}}});
$('client-select').addEventListener('change',async e=>{try{$('request-form').reset();$('search').value='';await load(e.target.value);tab(data?.client?.service_tier==='assessment'?'concierge':'overview');notice('');}catch(err){clear();notice(err.message);}});
$('tabs').addEventListener('click',e=>{if(e.target.dataset.tab)tab(e.target.dataset.tab);});$('search').addEventListener('input',guides);
$('request-form').addEventListener('submit',async e=>{e.preventDefault();const b=e.submitter,f=e.currentTarget;b.disabled=true;const id=active;try{await api('requests',{...Object.fromEntries(new FormData(f)),client_id:id});f.reset();if(token&&active===id){await load(id);tab('concierge');notice('Your request was saved.');}}catch(err){notice(err.message);}finally{b.disabled=false;}});
// No refresh token, client data or credentials in browser storage; only the tab-scoped access token above.
window.addEventListener('pagehide',e=>{if(hasUnsavedIntake()){void saveIntakeNow({keepalive:true});if(e.persisted)return;}clear(true);});

$('email-login').addEventListener('click',async e=>{const email=getValidEmail();if(!email)return;const btn=e.currentTarget;btn.disabled=true;notice('Sending sign-in link…');try{await funnelRequest(null,'email-login',{email});notice('If you have an existing account or eligible pending or paid purchase, check your email for a sign-in link (check Spam/Promotions; links expire after 1 hour). Press its button, or type its 6-digit code below.');$('code-login').hidden=false;}catch(err){notice(err.message);}finally{btn.disabled=false;}});
// Supabase invitation/magic-link fragment is ephemeral: remove it before further navigation.
function offerCheckoutRecovery(){
 $('login').hidden=true;$('logout').hidden=false;
 const activeToken=token;renderDirectCustomer($('direct-transformation-panel'),activeToken,()=>token===activeToken);renderCorporateProcurement($('direct-transformation-panel'),activeToken,()=>token===activeToken);notice('No paid workspace is assigned yet. If you previously started a Blueprint purchase, you can recover the pending checkout using this verified account.');
 const button=el('button','Recover pending checkout');button.type='button';$('notice').append(document.createTextNode(' '),button);
 button.addEventListener('click',async()=>{if(!token||token!==activeToken)return;button.disabled=true;try{await funnelRequest(token,'checkout-recovery',{checkout_recovery_token:checkoutRecoveryToken()});if(token!==activeToken)return;clear();location.assign('/blueprint#buy');}catch(err){notice(err.message+' Sign out to try another account, or contact SPRY.');}});
}
async function acceptEmailLink(){
 let fragment=new URLSearchParams(location.hash.slice(1));
 // "Open your Blueprint" email button (/client#open=<one-time token>): the secret is in the fragment, so no server or scanner saw it.
 // Strip it at once, trade it on our server for a short session, and on any failure land on the sign-in page with the address filled in.
 const open=fragment.get('open');
 if(open){
  history.replaceState(null,'',location.pathname+location.search);
  let out=null;
  try{out=await funnelRequest(null,'open-link',{token:open});}catch{out=null;}
  if(out?.state==='ok'&&typeof out.access_token==='string')fragment=new URLSearchParams({access_token:out.access_token,expires_in:String(out.expires_in||3600)});
  else{
   const email=out&&typeof out.email==='string'?out.email:'';
   const input=$('login-form').elements.email;if(input&&email)input.value=email;
   notice(out?.state==='used'?'This Blueprint link was already used. Press "Email me a sign-in link" and your Blueprint opens from the new email.':out?.state==='expired'?'This Blueprint link has expired. Press "Email me a sign-in link" and your Blueprint opens from the new email.':'We could not open your Blueprint from that link. Enter your email to get a fresh sign-in link.');
   (email?$('email-login'):input)?.focus();
   return;
  }
 }
 const errCode=fragment.get('error_code')||fragment.get('error')||'';
 const errDesc=fragment.get('error_description')||'';
 const access=fragment.get('access_token');
 if(!access){
  if(errCode||errDesc){
   history.replaceState(null,'',location.pathname+location.search);
   const isExpired=/expired|otp_expired|invalid/i.test(errCode+' '+errDesc);
   notice(isExpired?'This sign-in link expired — enter your email below to get a fresh one.':'This sign-in link could not be verified — enter your email below to get a fresh one.');
   $('login-form').elements.email?.focus();
  }
  return;
 }
 history.replaceState(null,'',location.pathname+location.search);
 if(!/^[A-Za-z0-9._-]+$/.test(access))return;
 await openWithToken(access,fragment.get('expires_in'));
}
async function openWithToken(access,expiresIn){
 try{token=access;scheduleSessionTimers(expiresIn);await funnelRequest(token,'claim',{});const {clients}=await api('clients');if(!clients.length){offerCheckoutRecovery();return;}$('client-select').replaceChildren(...clients.map(c=>{const o=el('option',c.name);o.value=c.id;return o;}));$('switcher').hidden=clients.length<2;$('login').hidden=true;$('logout').hidden=false;await load(clients[0].id);tab(data?.client?.service_tier==='assessment'?'concierge':'overview');notice('');}catch(err){clear();notice(err.message);}
}
$('code-verify').addEventListener('click',async e=>{const email=getValidEmail();if(!email)return;const input=$('login-form').elements.code,code=(input.value||'').replace(/\s+/g,'');if(!/^\d{6}$/.test(code)){notice('Enter the 6-digit code from the email.');input.focus();return;}const btn=e.currentTarget;btn.disabled=true;notice('Checking the code…');try{const r=await funnelRequest(null,'email-code',{email,code});input.value='';await openWithToken(r.access_token,r.expires_in);}catch(err){notice(err.message);}finally{btn.disabled=false;}});
$('login-form').elements.code.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('code-verify').click();}});
acceptEmailLink().then(async()=>{if(token)return;const v=storedSession();if(!v)return;try{token=v.t;scheduleSessionTimers((v.exp-Date.now())/1000);const {clients}=await api('clients');if(!clients.length){offerCheckoutRecovery();return;}$('client-select').replaceChildren(...clients.map(c=>{const o=el('option',c.name);o.value=c.id;return o;}));$('switcher').hidden=clients.length<2;$('login').hidden=true;$('logout').hidden=false;await load(clients[0].id);tab(data?.client?.service_tier==='assessment'?'concierge':'overview');notice('');}catch(err){clear();notice('Please sign in again.');}});

const directLogin=$('direct-transformation-login');
directAvailable().then(enabled=>{directLogin.hidden=!enabled;});
directLogin.addEventListener('click',async()=>{const email=getValidEmail();if(!email)return;directLogin.disabled=true;try{await funnelRequest(null,'email-login',{email,direct_transformation:true});notice('Check your email for a secure sign-in link to request a Transformation scope.');}catch(e){notice(e.message);}finally{directLogin.disabled=false;}});

const corporateLogin=$('corporate-request-login');
fetch('/api/funnel/corporate-request/availability',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(d=>{corporateLogin.hidden=!d?.enabled;}).catch(()=>{corporateLogin.hidden=true;});
corporateLogin.addEventListener('click',async()=>{const email=getValidEmail();if(!email)return;corporateLogin.disabled=true;try{await funnelRequest(null,'email-login',{email,corporate_request:true});notice('If eligible, a secure sign-in link will arrive by email. Verify it before requesting corporate purchasing review.');}catch(e){notice(e.message);}finally{corporateLogin.disabled=false;}});
