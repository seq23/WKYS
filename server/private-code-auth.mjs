import {db,rest,rpc,publicRate,emailOK,HttpError} from './funnel.mjs';
export const codeAuthEnabled=env=>env.SPRY_PRIVATE_CODE_AUTH_ENABLED==='true';
export async function privateCodeOptions(env){
 const enabled=codeAuthEnabled(env);
 const cfg=(await rest(db(env),'spry_commercial_settings',{id:'eq.true',select:'p4_private_code_required'}))?.[0];
 if(!cfg||typeof cfg.p4_private_code_required!=='boolean'||cfg.p4_private_code_required!==enabled)throw new HttpError(503,'Private sign-in configuration mismatch. Contact SPRY.');
 return {enabled};
}
const generic={ok:true,message:'If this address is authorized, a sign-in code will be sent.'};
export async function privateCodeAuth({request,env,body,upstream,path}){
 if(!codeAuthEnabled(env)||env.SPRY_COMMERCIAL_ENABLED!=='true')throw new HttpError(503,'Private code access is not active.');
 const b=await body(),email=typeof b.email==='string'?b.email.trim().toLowerCase():null;
 if(!emailOK(email)||!['founder','agency'].includes(b.role))throw new HttpError(400,'Enter your authorized email.');
 if(path==='code/verify'&&!/^\d{6}$/.test(b.code||''))throw new HttpError(400,'Enter the six-digit email code.');
 const svc=db(env);await publicRate(env,request,'email_login',svc);
 const allowed=await rpc(svc,'spry_p4_code_email_allowed',{p_email:email,p_role:b.role});
 if(allowed!==true){if(path==='code/send')return generic;throw new HttpError(401,'Sign-in failed. Request a new code or contact SPRY.');}
 if(path==='code/send'){
  const redirectTo=b.role==='founder'?'https://wekeepyouspry.com/founder':'https://wekeepyouspry.com/fulfillment';
  const {res}=await upstream('/auth/v1/otp?'+new URLSearchParams({redirect_to:redirectTo}),{method:'POST',headers:{Authorization:'Bearer '+env.SPRY_SUPABASE_PUBLISHABLE_KEY},body:JSON.stringify({email,create_user:false})});
  if(!res.ok&&res.status===429)throw new HttpError(429,'Too many code requests. Please wait 1 minute and try again.');
  if(!res.ok)throw new HttpError(503,'Code delivery unavailable. Try again later.');
  return generic;
 }
 const {res,data}=await upstream('/auth/v1/verify',{method:'POST',headers:{Authorization:'Bearer '+env.SPRY_SUPABASE_PUBLISHABLE_KEY},body:JSON.stringify({email,token:b.code,type:'email'})});
 if(!res.ok||!data?.access_token||typeof data.user?.email!=='string'||data.user.email.toLowerCase()!==email)throw new HttpError(res.status===429?429:401,'Sign-in failed. Request a new code or contact SPRY.');
 // Recheck live allowlist after verification, including a concurrent membership revocation.
 if(await rpc(svc,'spry_p4_code_email_allowed',{p_email:email,p_role:b.role})!==true)throw new HttpError(401,'Sign-in failed. Request a new code or contact SPRY.');
 return {access_token:data.access_token,expires_in:data.expires_in};
}
