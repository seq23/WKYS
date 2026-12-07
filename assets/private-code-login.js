// Shared founder / partner login; no persistent tokens, registration or role switch.
export async function configurePrivateLogin(form,role,{open,clear,notice,legacy}){
 let codeMode=null, sent=false;
 const email=form.elements.email,password=form.elements.password,submit=form.querySelector('button');
 const label=document.createElement('label');label.textContent='Email verification code';
 const code=document.createElement('input');code.name='code';code.inputMode='numeric';code.autocomplete='one-time-code';code.pattern='[0-9]{6}';code.maxLength=6;code.disabled=true;label.hidden=true;label.append(code);submit.before(label);
 const resend=document.createElement('button');resend.type='button';resend.textContent='Request a new code';resend.hidden=true;submit.after(resend);
 const call=async(path,body)=>{const r=await fetch('/api/portal/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});const data=await r.json();if(!r.ok)throw Error(data.error||'Sign-in failed.');return data;};
 const reset=()=>{sent=false;email.readOnly=false;code.value='';code.disabled=true;code.required=false;label.hidden=true;resend.hidden=true;submit.textContent=codeMode?'Send login code':'Sign in';};
 form.addEventListener('reset',reset);
 resend.addEventListener('click',()=>{reset();notice('Request a new code when ready.');email.focus();});
 submit.disabled=true;
 form.addEventListener('submit',async e=>{e.preventDefault();if(codeMode===null||submit.disabled)return;submit.disabled=true;try{
  if(!codeMode){await open(await legacy(Object.fromEntries(new FormData(form))));return;}
  if(!sent){await call('code/send',{role,email:email.value});sent=true;email.readOnly=true;code.disabled=false;code.required=true;label.hidden=false;resend.hidden=false;submit.textContent='Verify and sign in';notice('If authorized, check your inbox for your six-digit code.');code.focus();return;}
  const verified=await call('code/verify',{role,email:email.value,code:code.value});try{await open(verified);}catch(err){clear();throw err;}code.value='';notice('');
 }catch(err){if(!codeMode)clear();else code.value='';notice(err.message);}finally{submit.disabled=false;}});
 // Clean collapsed backup password sign-in on /founder when email code sign-in is active
 let backupDetails=null;
 if(role==='founder'&&typeof legacy==='function'){
  backupDetails=document.createElement('details');backupDetails.className='founder-backup-login';backupDetails.hidden=true;backupDetails.open=true;
  const sum=document.createElement('summary');sum.textContent='Backup password sign-in';
  const bForm=document.createElement('form');bForm.className='panel';
  const bEmailLbl=document.createElement('label');bEmailLbl.textContent='Email';
  const bEmail=document.createElement('input');bEmail.name='email';bEmail.type='email';bEmail.required=true;bEmail.autocomplete='username';
  bEmailLbl.append(bEmail);
  const bPassLbl=document.createElement('label');bPassLbl.textContent='Password';
  const bPass=document.createElement('input');bPass.name='password';bPass.type='password';bPass.required=true;bPass.autocomplete='current-password';
  bPassLbl.append(bPass);
  const bBtn=document.createElement('button');bBtn.textContent='Sign in with password';
  bForm.append(bEmailLbl,bPassLbl,bBtn);
  backupDetails.append(sum,bForm);
  form.after(backupDetails);
  bForm.addEventListener('submit',async e=>{
   e.preventDefault();if(bBtn.disabled)return;bBtn.disabled=true;
   try{const session=await legacy(Object.fromEntries(new FormData(bForm)));bForm.reset();await open(session);}
   catch(err){clear();notice(err.message);}
   finally{bBtn.disabled=false;}
  });
 }
 try{const r=await fetch('/api/portal/code/options',{cache:'no-store'});const d=await r.json();if(!r.ok||typeof d.enabled!=='boolean')throw Error('Private sign-in configuration unavailable.');codeMode=d.enabled;password.disabled=codeMode;password.required=!codeMode;password.closest('label').hidden=codeMode;if(backupDetails)backupDetails.hidden=!codeMode;reset();submit.disabled=false;return codeMode;}
 catch{notice('Private sign-in configuration unavailable. Reload to retry.');return null;}
}
