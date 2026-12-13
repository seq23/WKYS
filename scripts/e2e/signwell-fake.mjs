// A local SignWell stand-in for the CI e2e run, so a push never spends one of SignWell's 50 TEST documents a day.
// It answers only the calls the app's signing path makes (server/signwell.mjs, server/implementation-signing.mjs) in
// the shapes of SignWell's API reference (developers.signwell.com/reference: createdocument, createdocumentfromtemplate,
// getdocument, getcompletedpdf), keeps state so a document goes sent -> signed -> completed -> PDF, and refuses a
// malformed call the way SignWell would (401 bad key, 422 invalid data, 404 unknown) instead of accepting anything.
// It also serves the embedded signing page (a test-mode notice, one signature field, AGREE & FINISH) so the e2e signer
// (scripts/e2e/signwell-sign.mjs) still drives the signing flow in Chromium. The real provider is proven once a day by
// .github/workflows/signwell-live-check.yml; production can never reach this (server/checkout-mode.mjs signwellApiBase).
import {createServer} from 'node:http';
import {randomUUID,randomBytes} from 'node:crypto';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const email=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const base64=/^[A-Za-z0-9+/]+={0,2}$/;
const json=(res,status,body)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(body));};
const invalid=(res,errors)=>json(res,422,{errors});

// A minimal valid one-page PDF naming the document, the signer and TEST MODE (the real signed PDF carries a test marker).
export function testPdf(doc){
 const text=('TEST MODE - SignWell stand-in - '+doc.name+' - '+doc.id+' - signed by '+doc.recipients.map(r=>r.email).join(', ')).replace(/[()\\]/g,'');
 const stream='BT /F1 9 Tf 36 760 Td ('+text+') Tj ET';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
 let out='%PDF-1.4\n';const offsets=[];
 objects.forEach((o,i)=>{offsets.push(out.length);out+=(i+1)+' 0 obj\n'+o+'\nendobj\n';});
 const xref=out.length;out+='xref\n0 '+(objects.length+1)+'\n0000000000 65535 f \n'+offsets.map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+(objects.length+1)+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 return Buffer.from(out,'latin1');
}

// Field checks shared by both create calls. Returns a list of errors (empty = valid).
function checkCommon(b,{template}){
 const errors=[];
 if(b.test_mode!==true)errors.push('test_mode must be true on the stand-in: it never accepts a live document');
 if(!Array.isArray(b.recipients)||b.recipients.length===0)errors.push('recipients is required');
 else{
  const ids=new Set();
  for(const r of b.recipients){
   if(!r||typeof r.id!=='string'||!r.id)errors.push('recipient id is required');else if(ids.has(r.id))errors.push('recipient id must be unique');else ids.add(r.id);
   if(typeof r?.email!=='string'||!email.test(r.email))errors.push('recipient email is invalid');
   if(template&&typeof r?.placeholder_name!=='string')errors.push('recipient placeholder_name is required');
  }
 }
 if(b.metadata!==undefined&&(typeof b.metadata!=='object'||b.metadata===null||Array.isArray(b.metadata)))errors.push('metadata must be an object');
 if(b.name!==undefined&&typeof b.name!=='string')errors.push('name must be a string');
 return errors;
}
function checkFiles(b){
 const errors=[];
 if(!Array.isArray(b.files)||b.files.length===0)return ['files is required'];
 for(const f of b.files){
  if(typeof f?.name!=='string'||!f.name)errors.push('file name is required');
  const has64=typeof f?.file_base64==='string',hasURL=typeof f?.file_url==='string';
  if(has64===hasURL)errors.push('each file needs exactly one of file_base64 or file_url');
  else if(has64&&(!base64.test(f.file_base64)||Buffer.from(f.file_base64,'base64').length===0))errors.push('file_base64 is not valid base64');
  else if(hasURL&&!/^https:\/\//.test(f.file_url))errors.push('file_url must be https');
 }
 return errors;
}
function checkTemplate(b){
 const one=typeof b.template_id==='string',many=Array.isArray(b.template_ids);
 if(one===many)return ['exactly one of template_id or template_ids is required'];
 if(one&&!uuid.test(b.template_id))return ['template_id is invalid'];
 if(many&&(b.template_ids.length===0||!b.template_ids.every(x=>typeof x==='string'&&uuid.test(x))))return ['template_ids is invalid'];
 return [];
}

const page=(doc,recipient)=>`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${doc.name.replace(/[<>&"]/g,'')}</title></head><body>
<div id="notice" role="dialog"><p>This document is in test mode (SignWell stand-in).</p><button type="button" id="continue">Continue</button></div>
<main id="doc" hidden><h1>Signing as ${recipient.name?.replace(/[<>&"]/g,'')||'signer'}</h1>
<div id="field" role="button" tabindex="0">Click or Enter to SIGN</div>
<a href="#" id="agree" hidden>AGREE &amp; FINISH</a><p id="error" hidden></p></main>
<script>
document.getElementById('continue').onclick=()=>{document.getElementById('notice').remove();document.getElementById('doc').hidden=false;};
document.getElementById('field').onclick=()=>{const f=document.getElementById('field');f.textContent='Signed: ${(recipient.name||'').replace(/['\\<>&"]/g,'')}';f.dataset.signed='1';document.getElementById('agree').hidden=false;};
document.getElementById('agree').onclick=async e=>{e.preventDefault();if(document.getElementById('field').dataset.signed!=='1')return;
 const r=await fetch('finish',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({signed:true})});
 if(r.ok)document.body.textContent='Document complete! Thanks for signing.';else{const p=document.getElementById('error');p.hidden=false;p.textContent='Signing failed ('+r.status+')';}};
</script></body></html>`;

export async function startSignwellFake({key,port=0}={}){
 if(typeof key!=='string'||key.length<16)throw Error('SIGNWELL_FAKE_KEY_REQUIRED');
 const documents=new Map(),tokens=new Map(),calls=[];
 const make=(b,{template})=>{
  const id=randomUUID(),now=new Date().toISOString();
  const recipients=b.recipients.map((r,i)=>{const token=randomBytes(16).toString('hex');tokens.set(token,{id,recipient:r.id});
   return {id:r.id,name:r.name||'',email:r.email,status:'sent',signing_order:i+1,...(b.embedded_signing===true?{embedded_signing_url:'https://www.signwell.com/docs/'+token+'/'}:{signing_url:null})};});
  const doc={id,test_mode:true,name:b.name||'Untitled',metadata:b.metadata||{},status:'Sent',created_at:now,updated_at:now,embedded_signing:b.embedded_signing===true,with_signature_page:b.with_signature_page===true,allow_reassign:b.allow_reassign!==false,expires_in:b.expires_in??null,reminders:b.reminders!==false,recipients,files:template?[]:b.files.map(f=>({name:f.name,pages_number:1})),...(template?{template_id:b.template_id||null,template_ids:b.template_ids||null}:{})};
  documents.set(id,doc);return doc;
 };
 const server=createServer(async(req,res)=>{
  const u=new URL(req.url,'http://127.0.0.1');const method=req.method;calls.push({method,path:u.pathname});
  let raw='';for await(const c of req)raw+=c;
  try{
   // Embedded signing page (reached through the e2e browser route; no API key, as on SignWell's own page).
   const docPage=u.pathname.match(/^\/docs\/([0-9a-f]{32})\/(finish)?$/);
   if(docPage){
    const t=tokens.get(docPage[1]);const doc=t&&documents.get(t.id);if(!doc)return json(res,404,{errors:{document:['not found']}});
    const recipient=doc.recipients.find(r=>r.id===t.recipient);
    if(!docPage[2]&&method==='GET'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(page(doc,recipient));}
    if(docPage[2]&&method==='POST'){
     let b;try{b=JSON.parse(raw);}catch{return invalid(res,{body:['invalid JSON']});}
     if(b?.signed!==true)return invalid(res,{signature:['signature field not completed']});
     if(doc.status!=='Sent')return invalid(res,{document:['document is '+doc.status.toLowerCase()]});
     recipient.status='completed';const now=new Date().toISOString();doc.updated_at=now;
     if(doc.recipients.every(r=>r.status==='completed')){doc.status='Completed';doc.completed_at=now;}
     return json(res,200,{status:recipient.status});
    }
    return json(res,405,{errors:{method:['not allowed']}});
   }
   if(!u.pathname.startsWith('/api/v1/'))return json(res,404,{errors:{path:['not found']}});
   if(req.headers['x-api-key']!==key)return json(res,401,{error:'Unauthorized: missing or invalid X-Api-Key'});
   const path=u.pathname.slice('/api/v1'.length);
   if((path==='/documents'||path==='/documents/'||path==='/document_templates/documents'||path==='/document_templates/documents/')&&method==='POST'){
    if(!/^application\/json/.test(req.headers['content-type']||''))return invalid(res,{body:['Content-Type must be application/json']});
    let b;try{b=JSON.parse(raw);}catch{return invalid(res,{body:['invalid JSON']});}
    if(!b||typeof b!=='object')return invalid(res,{body:['must be an object']});
    const template=path.startsWith('/document_templates');
    const errors=[...checkCommon(b,{template}),...(template?checkTemplate(b):checkFiles(b))];
    if(errors.length)return invalid(res,{document:errors});
    return json(res,201,make(b,{template}));
   }
   const one=path.match(/^\/documents\/([0-9a-f-]{36})(\/completed_pdf)?\/?$/);
   if(one){
    const doc=documents.get(one[1]);
    if(!doc)return json(res,404,{errors:{document:['not found']}});
    if(!one[2]&&method==='GET')return json(res,200,doc);
    if(one[2]&&method==='GET'){
     // SignWell answers 404 until the completed PDF exists.
     if(doc.status!=='Completed')return json(res,404,{errors:{document:['completed PDF not available']}});
     if(u.searchParams.get('url_only')==='true')return json(res,200,{file_url:'https://www.signwell.com/signed/'+doc.id+'.pdf'});
     const pdf=testPdf(doc);res.writeHead(200,{'Content-Type':'application/pdf','Content-Length':pdf.length});return res.end(pdf);
    }
    return json(res,405,{errors:{method:['not allowed on the stand-in']}});
   }
   return json(res,404,{errors:{path:['not supported by the stand-in']}});
  }catch(e){return json(res,500,{error:'stand-in error: '+String(e.message).slice(0,120)});}
 });
 await new Promise((ok,fail)=>{server.once('error',fail);server.listen(port,'127.0.0.1',ok);});
 const origin='http://127.0.0.1:'+server.address().port;
 return {origin,documents,calls,close:()=>new Promise(ok=>server.close(()=>ok()))};
}

// Sends the browser's SignWell signing-page requests to the stand-in and refuses every other outside request, so a
// stand-in run never reaches the real SignWell (or anything else) from the browser.
export async function routeSigningToFake(context,origin,fetcher=fetch){
 await context.route('**/*',async route=>{
  const req=route.request();const u=new URL(req.url());
  if(u.origin!=='https://www.signwell.com'||!u.pathname.startsWith('/docs/'))return route.abort('blockedbyclient');
  const r=await fetcher(origin+u.pathname+u.search,{method:req.method(),headers:{'Content-Type':req.headers()['content-type']||'text/plain'},...(req.method()==='GET'?{}:{body:req.postDataBuffer()})});
  return route.fulfill({status:r.status,headers:{'Content-Type':r.headers.get('content-type')||'text/plain'},body:Buffer.from(await r.arrayBuffer())});
 });
}
