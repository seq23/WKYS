// SignWell is an optional server-only implementation of the external signature boundary.
// No caller is authorized to infer a signed contract from an embed redirect or a webhook body.
import {HttpError,need,reply,rest,uuid,emailOK} from './funnel.mjs';
import {acceptanceSignwellTestMode,backendAllowed,signwellApiBase} from './checkout-mode.mjs';
const eq=value=>'eq.'+value;
const first=rows=>Array.isArray(rows)?rows[0]:null;
function configured(env){need(env.SIGNWELL_WKYS_ENABLED==='true'&&typeof env.SIGNWELL_WKYS_API_KEY==='string'&&env.SIGNWELL_WKYS_API_KEY.length>=16,503,'Signature provider not enabled.');}
// A 429 means SignWell refused the request without acting on it, so up to two retries are safe. SignWell's documents
// endpoint allows 5 calls a minute and says when the window resets (X-RateLimit-Reset); each retry waits for
// Retry-After, else that reset, else 2 seconds, capped at 30 seconds. Any other failure is not retried.
export function retryWait(headers,now=Date.now()){
 const after=Number(headers.get('Retry-After'));if(headers.get('Retry-After')!==null&&Number.isFinite(after)&&after>=0)return Math.min(after*1000,30000);
 const reset=Date.parse(headers.get('X-RateLimit-Reset')||'');if(Number.isFinite(reset))return Math.min(Math.max(reset-now+250,0),30000);
 return 2000;
}
export async function provider(env,path,method='GET',body){configured(env);need(/^\/(?:documents(?:\/[0-9a-f-]{36})?|document_templates\/documents)\/?$/.test(path),400,'Unsupported signature API endpoint.'); let r;for(let attempt=0;attempt<3;attempt++){r=await fetch(signwellApiBase(env)+path,{method,headers:{'X-Api-Key':env.SIGNWELL_WKYS_API_KEY,Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}) ,redirect:'manual',signal:AbortSignal.timeout(15000)});if(r.status!==429||attempt===2)break;await new Promise(ok=>setTimeout(ok,retryWait(r.headers)));}if(!r.ok)throw new HttpError(r.status===429?429:502,'Signature provider unavailable ('+r.status+').');const data=await r.json();need(data&&typeof data==='object',502,'Invalid signature provider response.');return data;}
// The signed PDF with its audit page, read from the provider (the daily live check reads it the same way).
export async function completedPdf(env,docId){
 configured(env);need(uuid.test(docId),400,'Invalid signature archive target.');
 const r=await fetch(signwellApiBase(env)+'/documents/'+docId+'/completed_pdf?audit_page=true&file_format=pdf',{headers:{'X-Api-Key':env.SIGNWELL_WKYS_API_KEY,Accept:'application/pdf'},redirect:'manual',signal:AbortSignal.timeout(20000)});
 need(r.ok&&r.status===200,502,'Signed PDF not ready; retry verification.');
 const bytes=new Uint8Array(await r.arrayBuffer());need(bytes.length>=100&&bytes.length<=20_000_000&&String.fromCharCode(...bytes.slice(0,5))==='%PDF-',502,'Invalid signed PDF.');
 return bytes;
}
export async function archiveCompleted(env,docId,signatureId){
 configured(env);need(uuid.test(docId)&&uuid.test(signatureId),400,'Invalid signature archive target.');
 const bucket=env.SPRY_SIGNATURE_ARCHIVE_BUCKET;
 need(typeof bucket==='string'&&/^[a-z0-9][a-z0-9-]{2,62}$/.test(bucket),503,'Private signature archive bucket missing.');
 need((acceptanceSignwellTestMode(env)?backendAllowed(env,env.SPRY_SUPABASE_URL):/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(env.SPRY_SUPABASE_URL||''))&&env.SPRY_FUNNEL_SERVICE_KEY,503,'Private storage unavailable.');
 const bytes=await completedPdf(env,docId);
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
 const path='signwell/'+signatureId+'/'+docId+'.pdf';
 const stored=await fetch(env.SPRY_SUPABASE_URL+'/storage/v1/object/'+bucket+'/'+path,{method:'POST',headers:{apikey:env.SPRY_FUNNEL_SERVICE_KEY,Authorization:'Bearer '+env.SPRY_FUNNEL_SERVICE_KEY,'Content-Type':'application/pdf','x-upsert':'false'},body:bytes,redirect:'manual',signal:AbortSignal.timeout(20000)});
 if(!stored.ok){
  need(stored.status===409||stored.status===400,502,'Private signature archive failed.');
  const prior=await fetch(env.SPRY_SUPABASE_URL+'/storage/v1/object/authenticated/'+bucket+'/'+path,{headers:{apikey:env.SPRY_FUNNEL_SERVICE_KEY,Authorization:'Bearer '+env.SPRY_FUNNEL_SERVICE_KEY},redirect:'manual',signal:AbortSignal.timeout(20000)});
  need(prior.ok,502,'Private signature archive could not be verified.');const existing=new Uint8Array(await prior.arrayBuffer());
  const priorDigest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',existing)),x=>x.toString(16).padStart(2,'0')).join('');need(existing.length===bytes.length&&priorDigest===digest,502,'Existing signature archive differs.');
 }
 return {path,bucket,sha256:digest,bytes:bytes.length};
}
export function evidence(document,email){need(document&&uuid.test(document.id||''),502,'Invalid document evidence.');const recipients=document.recipients;need(Array.isArray(recipients)&&recipients.some(r=>r.email?.toLowerCase()===email.toLowerCase()),502,'Document recipient mismatch.');return {id:document.id,status:typeof document.status==='string'?document.status.toLowerCase():'unknown',completed:document.status?.toLowerCase()==='completed'&&recipients.filter(r=>r.email?.toLowerCase()===email.toLowerCase()).every(r=>['signed','completed'].includes(r.status?.toLowerCase()))};}
// Read the original private archive, never a public or caller-supplied storage path.
export async function signedArchiveResponse(env,row){
 need(row?.state==='completed'&&uuid.test(row.id||'')&&uuid.test(row.provider_document_id||'')&&row.verified_at,404,'Signed agreement unavailable.');
 const path='signwell/'+row.id+'/'+row.provider_document_id+'.pdf',bucket=env.SPRY_SIGNATURE_ARCHIVE_BUCKET;
 need(row.archive_path===path&&/^[a-f0-9]{64}$/.test(row.archive_sha256||'')&&Number.isSafeInteger(row.archive_bytes)&&row.archive_bytes>=100&&row.archive_bytes<=20000000,409,'Archive requires reconciliation.');
 need(typeof bucket==='string'&&/^[a-z0-9][a-z0-9-]{2,62}$/.test(bucket)&&(acceptanceSignwellTestMode(env)?backendAllowed(env,env.SPRY_SUPABASE_URL):/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(env.SPRY_SUPABASE_URL||''))&&env.SPRY_FUNNEL_SERVICE_KEY,503,'Private storage unavailable.');
 const r=await fetch(env.SPRY_SUPABASE_URL+'/storage/v1/object/authenticated/'+bucket+'/'+path,{headers:{apikey:env.SPRY_FUNNEL_SERVICE_KEY,Authorization:'Bearer '+env.SPRY_FUNNEL_SERVICE_KEY},redirect:'manual',signal:AbortSignal.timeout(20000)});
 need(r.ok,502,'Private archive unavailable.');
 const bytes=new Uint8Array(await r.arrayBuffer());
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
 need(bytes.length===row.archive_bytes&&digest===row.archive_sha256&&String.fromCharCode(...bytes.slice(0,5))==='%PDF-',409,'Archive integrity mismatch.');
 return new Response(bytes,{headers:{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="SPRY-signed-agreement.pdf"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
}
export async function customerSignedArchive(env,call,clientId,user,id){
 need(uuid.test(id||'')&&user.email_confirmed_at,404,'Signed agreement unavailable.');
 const contact=first(await rest(call,'spry_contacts',{client_id:eq(clientId)}));
 need(contact&&contact.email===user.email?.toLowerCase(),404,'Signed agreement unavailable.');
 const row=first(await rest(call,'spry_external_signatures',{id:eq(id),contact_id:eq(contact.id),kind:'eq.implementation'}));
 need(row&&row.contact_id===contact.id&&row.signer_email===contact.email&&row.kind==='implementation'&&row.acceptance_id,404,'Signed agreement unavailable.');
 return signedArchiveResponse(env,row);
}
export async function signwellAdmin(env,call,path,method,b,user){
 if(path==='admin/signwell/archive'&&method==='POST'){need(uuid.test(b.id||''),400,'Invalid signature request.');return signedArchiveResponse(env,first(await rest(call,'spry_external_signatures',{id:eq(b.id)})));}
 if(path==='admin/signwell'&&method==='GET')return reply({documents:await rest(call,'spry_external_signatures',{select:'id,order_id,kind,provider_document_id,state,created_at,verified_at',order:'created_at.desc',limit:'100'})});
 configured(env);
 if(path==='admin/signwell/create'&&method==='POST')throw new HttpError(409,'Use the customer order-bound signing workflow. Private and agency signing are not enabled.');
 if(path==='admin/signwell/verify'&&method==='POST'){
  need(uuid.test(b.id||''),400,'Invalid signature request.');
  const row=first(await rest(call,'spry_external_signatures',{id:eq(b.id)}));need(row&&uuid.test(row.provider_document_id||''),409,'Provider document needs reconciliation.');
  need(!row.acceptance_id,409,'Use order-bound signature verification.');const doc=await provider(env,'/documents/'+row.provider_document_id);const verified=evidence(doc,row.signer_email);need(verified.id===row.provider_document_id,502,'Document identity mismatch.');
  const archived=verified.completed?await archiveCompleted(env,doc.id,row.id):null;const state=verified.completed?'completed':verified.status==='canceled'||verified.status==='expired'?verified.status:'sent';
  await rest(call,'spry_external_signatures',{id:eq(row.id)},'PATCH',{state,verified_at:new Date().toISOString(),provider_snapshot:{id:doc.id,status:verified.status,recipients:doc.recipients?.map(r=>({email:r.email,status:r.status}))},...(archived?{archive_path:archived.path,archive_sha256:archived.sha256,archive_bytes:archived.bytes}:{})});
  return reply({id:row.id,state,verified:verified.completed});
 }
 throw new HttpError(404,'Unknown signature action.');
}
export async function customerSigning(env,call,clientId,email){configured(env);const contact=first(await rest(call,'spry_contacts',{client_id:eq(clientId)}));need(contact&&contact.email===email?.toLowerCase(),403,'Account owner required.');const rows=await rest(call,'spry_external_signatures',{contact_id:eq(contact.id),select:'id,kind,state,signing_url,verified_at',order:'created_at.desc',limit:'30'});return reply({documents:rows.map(x=>({id:x.id,kind:x.kind,state:x.state,verified_at:x.verified_at,...(x.state==='sent'?{url:x.signing_url}:{})}))});}
