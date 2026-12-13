import assert from 'node:assert/strict';
import {retryWait,provider,evidence,signwellAdmin,customerSigning,archiveCompleted,signedArchiveResponse,customerSignedArchive} from '../server/signwell.mjs';
import {beginUpgrade,continueUpgrade,agreementHTML,implementationPrice,upgradeStatus,cancelUpgrade,directSigning,verifyImplementation} from '../server/implementation-signing.mjs';
import {hash} from '../server/commercial.mjs';
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const user={id:id(1),email:'buyer@example.com',email_confirmed_at:'2026-01-01'}, contact={id:id(2),client_id:id(3),email:user.email,name:'Buyer <script>'}, a={status:'published',proposal_approved:true,proposal:'Approved scope: implement the agreed workflows.',revision:2}, template={id:id(4),kind:'implementation',version:1,body:'Approved terms & conditions',body_hash:await hash('Approved terms & conditions')}, order={id:id(5),contact_id:contact.id,kind:'implementation',status:'pending',amount:850000,proposal_revision:2};
const env={SPRY_COMMERCIAL_ENABLED:'true',SIGNWELL_WKYS_ENABLED:'true',SIGNWELL_WKYS_API_KEY:'fixture-only-not-a-real-secret',SIGNWELL_WKYS_TEST_MODE:'false',SIGNWELL_WKYS_IMPLEMENTATION_APPROVED:'true',SIGNWELL_WKYS_DAILY_DOCUMENT_LIMIT:'2',SPRY_SIGNATURE_ARCHIVE_BUCKET:'wkyssignatures',SPRY_SUPABASE_URL:'https://example.supabase.co',SPRY_FUNNEL_SERVICE_KEY:'fixture'};
let acceptance,row,doc,creates=0,archiveFails=false,ready=true,providerFails=false,archiveCorrupt=false;
async function db(path,method='GET',body){const t=new URL(path,'https://db.local').pathname.split('/').pop();switch(t){case 'spry_contacts':return [contact];case 'spry_assessments':return [a];case 'spry_commercial_settings':return [{checkout_terms_required:true}];case 'spry_orders':return [order];case 'spry_agreement_templates':return [template];case 'spry_agreement_acceptances':return acceptance?[acceptance]:[];case 'spry_accept_agreement':acceptance={id:id(6),order_id:order.id,contact_id:contact.id,template_id:template.id,signer_name:contact.name,signer_email:contact.email,proposal_snapshot:a.proposal};return true;case 'spry_external_signatures':if(method==='PATCH'){row={...row,...body};return [row];}return row?[row]:[];case 'spry_reserve_implementation_signature':if(row)return {...row,claimed:false};row={id:id(7),order_id:order.id,kind:'implementation',contact_id:contact.id,acceptance_id:body.p_acceptance,source_sha256:body.p_hash,signer_email:contact.email,state:'creating'};return {...row,claimed:true};case 'spry_claim_signature_verification':return true;case 'spry_implementation_signature_ready':return ready;default:throw Error(t);}}
const original=globalThis.fetch;
globalThis.fetch=async(url,opts)=>{if(url.endsWith('/documents')&&opts.method==='POST'){creates++;if(providerFails)return new Response('{}',{status:503});const b=JSON.parse(opts.body);assert.equal(b.test_mode,false);assert.equal(b.recipients[0].email,user.email);assert.match(atob(b.files[0].file_base64),/&lt;script&gt;/);doc={id:id(8),test_mode:false,status:'sent',metadata:b.metadata,recipients:[{email:user.email,status:'pending',embedded_signing_url:'https://www.signwell.com/docs/fixture/'}]};return Response.json(doc);}if(url.includes('/completed_pdf'))return new Response(new Uint8Array([...new TextEncoder().encode('%PDF-1.7\n'),...new Uint8Array(120)]));if(url.includes('/storage/v1/object/authenticated/'))return new Response(archiveCorrupt?new Uint8Array(130):new Uint8Array([...new TextEncoder().encode('%PDF-1.7\n'),...new Uint8Array(120)]),{status:archiveFails?503:200});if(url.includes('/storage/v1/object/'))return new Response('{}',{status:archiveFails?503:200});if(url.endsWith('/documents/'+id(8)))return Response.json(doc);throw Error('unexpected provider URL');};
try{const b={revision:2,accept:true,terms_accept:true,terms_id:template.id};await assert.rejects(()=>beginUpgrade({...env,SIGNWELL_WKYS_TEST_MODE:'true'},db,contact.client_id,user,b),/not open/);await assert.rejects(()=>beginUpgrade(env,db,contact.client_id,{...user,email:'other@example.com'},b),/owner/);await assert.rejects(()=>beginUpgrade(env,db,contact.client_id,user,{...b,revision:1}),/changed/);await assert.rejects(()=>signwellAdmin(env,db,'admin/signwell/create','POST',{},user),/order-bound/);assert.equal((await beginUpgrade(env,db,contact.client_id,user,b)).state,'sent');assert.equal((await beginUpgrade(env,db,contact.client_id,user,b)).state,'sent');assert.equal(creates,1);assert.equal((await continueUpgrade(env,db,contact.client_id,user,b)).result.state,'sent');doc.status='completed';doc.recipients[0].status='signed';doc.metadata.wkys_order=id(99);await assert.rejects(()=>continueUpgrade(env,db,contact.client_id,user,b),/evidence mismatch/);doc.metadata.wkys_order=order.id;archiveFails=true;await assert.rejects(()=>continueUpgrade(env,db,contact.client_id,user,b),/archive failed/);assert.equal(row.state,'sent');archiveFails=false;ready=false;await assert.rejects(()=>continueUpgrade(env,db,contact.client_id,user,b),/not verified/);assert.equal(row.state,'completed');ready=true;archiveCorrupt=true;await assert.rejects(()=>continueUpgrade(env,db,contact.client_id,user,b),/integrity mismatch/);archiveCorrupt=false;archiveFails=true;await assert.rejects(()=>continueUpgrade(env,db,contact.client_id,user,b),/archive unavailable/);archiveFails=false;assert.equal((await continueUpgrade(env,db,contact.client_id,user,b)).order.amount,850000);await assert.rejects(()=>customerSigning(env,db,contact.client_id,'attacker@example.com'),/owner required/);row=undefined;providerFails=true;await assert.rejects(()=>beginUpgrade(env,db,contact.client_id,user,b),/unavailable/);assert.equal(row.state,'needs_review');assert.equal((await beginUpgrade(env,db,contact.client_id,user,b)).state,'needs_review');assert.equal(creates,2);console.log('Order-bound SignWell mock integration passed: owner, revision, test gate, duplicate, unsigned, mismatched metadata, archive failure, database gate, price, ambiguous creation.');}finally{globalThis.fetch=original;}

// Verify archive bytes and authorization independently of the provider being enabled.
const pdf=new Uint8Array([...new TextEncoder().encode('%PDF-1.7\n'),...new Uint8Array(120)]);
const archiveRow={id:id(7),provider_document_id:id(8),kind:'implementation',contact_id:contact.id,signer_email:user.email,acceptance_id:id(6),state:'completed',verified_at:'2026-01-01',archive_path:'signwell/'+id(7)+'/'+id(8)+'.pdf',archive_sha256:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',pdf)),x=>x.toString(16).padStart(2,'0')).join(''),archive_bytes:pdf.length};
try{
 let archiveReads=0;globalThis.fetch=async(url,opts)=>{archiveReads++;assert.match(url,/storage\/v1\/object\/authenticated\/wkyssignatures\/signwell\//);assert.equal(opts.redirect,'manual');return new Response(pdf);};
 const r=await signedArchiveResponse(env,archiveRow);assert.equal(r.headers.get('Cache-Control'),'private, no-store');assert.equal(r.headers.get('Content-Type'),'application/pdf');assert.deepEqual(new Uint8Array(await r.arrayBuffer()),pdf);
 await assert.rejects(signedArchiveResponse(env,{...archiveRow,archive_path:'another/path'}),/reconciliation/);assert.equal(archiveReads,1);
 await assert.rejects(signedArchiveResponse(env,{...archiveRow,archive_sha256:'0'.repeat(64)}),/integrity mismatch/);
 const owned=async(p)=>p.includes('spry_contacts?')?[contact]:[archiveRow];
 await assert.rejects(customerSignedArchive(env,owned,contact.client_id,{...user,email:'other@example.com'},archiveRow.id),/unavailable/);
 await assert.rejects(customerSignedArchive(env,owned,contact.client_id,{...user,email_confirmed_at:null},archiveRow.id),/unavailable/);
 const foreign=async(p)=>p.includes('spry_contacts?')?[contact]:[{...archiveRow,contact_id:id(99)}];
 await assert.rejects(customerSignedArchive(env,foreign,contact.client_id,user,archiveRow.id),/unavailable/);
 assert.equal((await customerSignedArchive(env,owned,contact.client_id,user,archiveRow.id)).status,200);
 console.log('Private signed archive mock tests passed: exact path, byte integrity, confirmed owner and foreign contact rejection.');
}finally{globalThis.fetch=original;}

// Cancellation is deliberately limited to exact, never-attempted orders.
{
 let cancellations=0, eligible=true, signature=null, ownedOrder=order;
 const cancelDB=async(path,method,body)=>{const t=new URL(path,'https://db.local').pathname.split('/').pop();switch(t){
 case 'spry_contacts':return [contact]; case 'spry_assessments':return [a];
 case 'spry_orders':return ownedOrder?[ownedOrder]:[];
 case 'spry_agreement_acceptances':return []; case 'spry_external_signatures':return signature?[signature]:[];
 case 'spry_unattempted_implementation':assert.deepEqual(body,{p_order:order.id});return eligible;
 case 'spry_cancel_unattempted_implementation':cancellations++;assert.deepEqual(body,{p_order:order.id,p_client:contact.client_id,p_actor:user.id,p_email:user.email});return eligible;
 default:throw Error(t);}};
 const b={revision:a.revision,order_id:order.id};
 assert.equal((await upgradeStatus(cancelDB,contact.client_id,user)).cancelable_order,order.id);
 await assert.rejects(cancelUpgrade(cancelDB,contact.client_id,{...user,email:'other@example.com'},b),/owner/);
 await assert.rejects(cancelUpgrade(cancelDB,contact.client_id,{...user,email_confirmed_at:null},b),/owner/);
 await assert.rejects(cancelUpgrade(cancelDB,contact.client_id,user,{...b,revision:0}),/changed/);
 await assert.rejects(cancelUpgrade(cancelDB,contact.client_id,user,{...b,order_id:'invalid'}),/changed/);
 assert.equal(cancellations,0);
 eligible=false;assert.equal((await upgradeStatus(cancelDB,contact.client_id,user)).cancelable_order,undefined);
 await assert.rejects(cancelUpgrade(cancelDB,contact.client_id,user,b),/provider reconciliation/);
 eligible=true;signature={state:'creating',acceptance_id:id(6)};
 assert.equal((await upgradeStatus(cancelDB,contact.client_id,user)).cancelable_order,undefined);
 signature=null;assert.deepEqual(await cancelUpgrade(cancelDB,contact.client_id,user,b),{state:'not_started',canceled:true});
 ownedOrder=null;assert.deepEqual(await upgradeStatus(cancelDB,contact.client_id,user),{state:'not_started'});
 assert.equal(cancellations,2);
 console.log('Unattempted credit cancellation API mock passed: authenticated owner, revision, exact order, provider hold and refresh.');
}

// Price rendering is not order authorization: full-price order creation remains disabled.
assert.equal(implementationPrice(order).amount,850000);
assert.equal(implementationPrice(order).credit,150000);
assert.match(agreementHTML(order,{signer_name:contact.name,signer_email:user.email,proposal_snapshot:a.proposal},template),/Implementation: \$10,000 USD; paid assessment credit: \$1,500 USD; balance: \$8,500 USD\./);
const fullPrice={...order,amount:1000000};
assert.equal(implementationPrice(fullPrice).credit,0);
assert.equal(implementationPrice(fullPrice).label,'SPRY AI Transformation');
assert.match(agreementHTML(fullPrice,{signer_name:contact.name,signer_email:user.email,proposal_snapshot:a.proposal},template),/paid assessment credit: \$0 USD; balance: \$10,000 USD\./);
assert.throws(()=>implementationPrice({...order,amount:1}),/Invalid implementation price/);
assert.throws(()=>implementationPrice({...order,kind:'assessment'}),/Invalid implementation price/);

// Direct order uses the shared provider budget and immutable source binding.
{
 const directEnv={...env,SPRY_DIRECT_TRANSFORMATION_SIGNING_ENABLED:'true'};
 const directContact={...contact,client_id:null},directOrder={...order,amount:1000000};
 const scope={approved_at:'2026-01-01',revision:2,owner_id:user.id};
 const accepted={id:id(6),order_id:order.id,contact_id:contact.id,template_id:template.id,signer_name:contact.name,signer_email:contact.email,proposal_snapshot:'{"deliverables":"Approved direct scope"}',actor:user.id};
 let signature=null,requests=0,document;
 const directDb=async(path,method,body)=>{const u=new URL(path,'https://db.local'),t=u.pathname.split('/').pop();switch(t){
 case 'spry_contacts':return u.searchParams.get('email')==='eq.'+user.email?[directContact]:[];
 case 'spry_direct_transformations':return u.searchParams.get('owner_id')==='eq.'+user.id?[scope]:[];
 case 'spry_orders':return [directOrder];case 'spry_agreement_acceptances':return [accepted];case 'spry_agreement_templates':return [template];case 'spry_commercial_settings':return [{checkout_terms_required:true}];
 case 'spry_external_signatures':if(method==='PATCH'){signature={...signature,...body};return [signature];}return signature?[signature]:[];
 case 'spry_reserve_implementation_signature':assert.equal(body.p_actor,user.id);assert.equal(body.p_order,order.id);assert.equal(body.p_acceptance,accepted.id);signature={id:id(7),order_id:order.id,contact_id:contact.id,kind:'implementation',acceptance_id:accepted.id,source_sha256:body.p_hash,signer_email:user.email,state:'creating'};return {...signature,claimed:true};
 case 'spry_claim_signature_verification':return true;default:throw Error(t);}};
 const payload={action:'start',order_id:order.id,revision:2};
 const bytes=new Uint8Array([...new TextEncoder().encode('%PDF-1.7\n'),...new Uint8Array(120)]);
 try{globalThis.fetch=async(url,opts)=>{if(url.endsWith('/documents')){requests++;const b=JSON.parse(opts.body);assert.match(atob(b.files[0].file_base64),/balance: \$10,000 USD/);document={id:id(8),status:'sent',test_mode:false,metadata:b.metadata,recipients:[{email:user.email,status:'pending',embedded_signing_url:'https://www.signwell.com/docs/direct/'}]};return Response.json(document);}if(url.endsWith('/documents/'+id(8)))return Response.json(document);if(url.includes('/completed_pdf')||url.includes('/object/authenticated/'))return new Response(bytes);if(url.includes('/storage/v1/object/'))return Response.json({});throw Error('Unexpected provider call');};
 await assert.rejects(()=>directSigning(env,directDb,user,'POST',payload),e=>e.status===404);
 await assert.rejects(()=>directSigning(directEnv,directDb,{...user,email_confirmed_at:null},'POST',payload),e=>e.status===403);
 await assert.rejects(()=>directSigning(directEnv,directDb,{...user,id:id(99)},'POST',payload),e=>e.status===409);
 await assert.rejects(()=>directSigning(directEnv,directDb,user,'POST',{...payload,revision:1}),e=>e.status===409);
 assert.equal(requests,0);assert.equal((await directSigning(directEnv,directDb,user,'GET',{})).state,'not_started');
 assert.equal((await directSigning(directEnv,directDb,user,'POST',payload)).state,'sent');assert.equal((await directSigning(directEnv,directDb,user,'POST',payload)).state,'sent');assert.equal(requests,1);
 document.status='completed';document.recipients[0].status='signed';assert.equal((await directSigning(directEnv,directDb,user,'POST',{...payload,action:'verify'})).state,'completed');
 signature.source_sha256='0'.repeat(64);await assert.rejects(()=>directSigning(directEnv,directDb,user,'GET',{}),/binding/);
 console.log('Direct signing mock integration passed: feature gate, owner, stale revision, full price, duplicate initiation, verification and archive integrity.');
 }finally{globalThis.fetch=original;}
}

// Terminal provider evidence must be exact and durably saved, not inferred from a stale row.
{
 const signature={id:id(7),order_id:order.id,kind:'implementation',acceptance_id:id(6),source_sha256:'a'.repeat(64),signer_email:user.email,provider_document_id:id(8),state:'sent'};
 const document={id:id(8),test_mode:false,status:'declined',metadata:{wkys_order:order.id,wkys_acceptance:signature.acceptance_id,wkys_source_sha256:signature.source_sha256},recipients:[{email:user.email,status:'declined'}]};
 let saved,stale=false;
 const call=async(path,method,body)=>{const u=new URL(path,'https://db.local');if(u.pathname.endsWith('spry_claim_signature_verification'))return true;assert.equal(method,'PATCH');assert.equal(u.searchParams.get('state'),'eq.sent');assert.equal(u.searchParams.get('provider_document_id'),'eq.'+signature.provider_document_id);saved=body;return stale?[]:[{...signature,...body}];};
 try{globalThis.fetch=async()=>Response.json(document);const result=await verifyImplementation(env,call,signature);assert.equal(result.state,'canceled');assert.equal(saved.provider_snapshot.status,'declined');assert.equal(saved.signing_url,null);assert.ok(saved.verified_at);stale=true;await assert.rejects(verifyImplementation(env,call,signature),/Signature changed/);document.metadata.wkys_order=id(99);await assert.rejects(verifyImplementation(env,call,signature),/evidence mismatch/);}finally{globalThis.fetch=original;}
 console.log('Terminal signature evidence and stale-write rejection passed.');
}

// A 429 is retried (it was refused, not acted on) and honours Retry-After; a third 429 or any other failure surfaces.
{const saved=globalThis.fetch;try{
 let calls=0;globalThis.fetch=async()=>{calls++;return calls<3?new Response('{}',{status:429,headers:{'Retry-After':'0'}}):new Response('{"id":"ok"}');};
 assert.equal((await provider(env,'/documents')).id,'ok');assert.equal(calls,3,'two 429s are retried, the third call succeeds');
 calls=0;globalThis.fetch=async()=>{calls++;return new Response('{}',{status:429,headers:{'Retry-After':'0'}});};
 await assert.rejects(provider(env,'/documents'),e=>e.status===429);assert.equal(calls,3,'retries stop after three attempts');
 calls=0;globalThis.fetch=async()=>{calls++;return new Response('{}',{status:503});};
 await assert.rejects(provider(env,'/documents'),e=>e.status===502);assert.equal(calls,1,'a non-429 failure is never retried');
 console.log('SignWell 429 retry tests passed.');
}finally{globalThis.fetch=saved;}}
{const H=o=>new Headers(o),now=Date.parse('2026-12-13T07:00:00Z');
 assert.equal(retryWait(H({'Retry-After':'3'}),now),3000,'Retry-After wins');
 assert.equal(retryWait(H({'X-RateLimit-Reset':'2026-12-13T07:00:20+00:00'}),now),20250,'waits until the window resets');
 assert.equal(retryWait(H({'X-RateLimit-Reset':'2026-12-13T07:05:00+00:00'}),now),30000,'never more than 30 seconds');
 assert.equal(retryWait(H({}),now),2000,'2 seconds when SignWell says nothing');
 console.log('SignWell retry wait tests passed.');}
