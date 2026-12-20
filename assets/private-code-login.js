// Shared founder / partner login; no persistent tokens, registration or role switch.
export async function configurePrivateLogin(form,role,{open,clear,notice,legacy}){
 let codeMode=null, sent=false;
 const email=form.elements.email,password=form.elements.password,submit=form.querySelector('button');
 const passwordLabel=password?.closest('label');
 if(password){password.disabled=true;password.required=false;}
 if(passwordLabel)passwordLabel.hidden=true;
 const label=document.createElement('label');label.textContent='Email verification code';
 const code=document.createElement('input');code.name='code';code.inputMode='numeric';code.autocomplete='one-time-code';code.pattern='[0-9]{6}';code.maxLength=12;code.disabled=true;label.hidden=true;label.append(code);submit.before(label);
 code.addEventListener('input',()=>{const cleaned=code.value.replace(/\s+/g,'');if(cleaned!==code.value)code.value=cleaned;});
 const resend=document.createElement('button');resend.type='button';resend.className='quiet';resend.textContent='Request a new code';resend.hidden=true;submit.after(resend);
 const changeEmail=document.createElement('button');changeEmail.type='button';changeEmail.className='quiet';changeEmail.textContent='Change email';changeEmail.hidden=true;resend.after(changeEmail);
 const call=async(path,body)=>{const r=await fetch('/api/portal/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});const data=await r.json();if(!r.ok)throw Error(data.error||'Sign-in failed.');return data;};
 const reset=()=>{sent=false;email.readOnly=false;code.value='';code.disabled=true;code.required=false;label.hidden=true;resend.hidden=true;changeEmail.hidden=true;submit.textContent=codeMode?'Send login code':'Sign in';};
 form.addEventListener('reset',reset);
 resend.addEventListener('click',async()=>{if(!codeMode||resend.disabled||submit.disabled)return;const addr=email.value.trim();if(!addr){reset();notice('Enter your email address, then request a code.');email.focus();return;}resend.disabled=true;submit.disabled=true;notice('Sending a new code…');try{await call('code/send',{role,email:addr});code.value='';notice('If authorized, a new 6-digit code has been sent. Check your inbox (and spam/junk folder). Codes expire shortly after they are sent.');code.focus();}catch(err){notice(err.message);}finally{resend.disabled=false;submit.disabled=false;}});
 changeEmail.addEventListener('click',()=>{reset();notice('Enter your email address to request a login code.');email.focus();});
 submit.disabled=true;
 form.addEventListener('submit',async e=>{e.preventDefault();if(codeMode===null||submit.disabled)return;submit.disabled=true;try{
  if(!codeMode){notice('Signing in…');await open(await legacy(Object.fromEntries(new FormData(form))));return;}
  const addr=email.value.trim();
  if(!sent){email.value=addr;notice('Sending login code…');await call('code/send',{role,email:addr});sent=true;email.readOnly=true;code.disabled=false;code.required=true;label.hidden=false;resend.hidden=false;changeEmail.hidden=false;submit.textContent='Verify and sign in';notice('If authorized, check your inbox (and spam/junk folder) for your 6-digit code. Codes expire shortly after they are sent.');code.focus();return;}
  const cleanedCode=code.value.trim().replace(/\s+/g,'');code.value=cleanedCode;
  notice('Verifying code…');
  const verified=await call('code/verify',{role,email:addr,code:cleanedCode});try{await open(verified);}catch(err){clear();throw err;}code.value='';notice('');
 }catch(err){if(!codeMode)clear();else{code.value='';if(sent)code.focus();}notice(err.message);}finally{submit.disabled=false;}});
 // Backup password sign-in on /founder when email code sign-in is active
 let backupDetails=null;
 if(role==='founder'&&typeof legacy==='function'){
  backupDetails=document.createElement('details');backupDetails.className='founder-backup-login';backupDetails.hidden=true;backupDetails.open=false;
  const sum=document.createElement('summary');sum.textContent='Backup password sign-in';
  const bForm=document.createElement('form');bForm.className='founder-backup-form';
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
   e.preventDefault();if(bBtn.disabled)return;bBtn.disabled=true;notice('Signing in…');
   try{const session=await legacy(Object.fromEntries(new FormData(bForm)));bForm.reset();await open(session);}
   catch(err){clear();notice(err.message);}
   finally{bBtn.disabled=false;}
  });
 }
 try{const r=await fetch('/api/portal/code/options',{cache:'no-store'});const d=await r.json();if(!r.ok||typeof d.enabled!=='boolean')throw Error('Private sign-in configuration unavailable.');codeMode=d.enabled;if(password){password.disabled=codeMode;password.required=!codeMode;}if(passwordLabel)passwordLabel.hidden=codeMode;if(backupDetails)backupDetails.hidden=!codeMode;reset();submit.disabled=false;return codeMode;}
 catch{notice('Private sign-in configuration unavailable. Reload to retry.');return null;}
}
