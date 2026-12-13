// Low-fidelity local SignWell stand-in for the CI e2e, so a push spends none of SignWell's 50 TEST documents a day.
// It answers only the calls the app's signing path makes (server/signwell.mjs, server/implementation-signing.mjs) with
// only the fields they read, keeps documents in memory, and serves a bare signing page for scripts/e2e/signwell-sign.mjs.
// Fidelity to the real API is the daily .github/workflows/signwell-live-check.yml; production can never reach this
// (server/checkout-mode.mjs signwellApiBase).
import {createServer} from 'node:http';
import {randomUUID,randomBytes} from 'node:crypto';

const json=(res,status,body)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(body));};
const PAGE=`<!doctype html><title>TEST signing</title>
<div id="notice"><p>Test mode (stand-in).</p><button id="go">Continue</button></div>
<main hidden><div id="field" role="button">Click or Enter to SIGN</div><a href="#" id="agree" hidden>AGREE &amp; FINISH</a></main>
<script>
go.onclick=()=>{notice.remove();document.querySelector('main').hidden=false;};
field.onclick=()=>{field.textContent='Signed';agree.hidden=false;};
agree.onclick=async e=>{e.preventDefault();const r=await fetch('finish',{method:'POST'});document.body.textContent=r.ok?'Document complete!':'Signing failed '+r.status;};
</script>`;

export async function startSignwellFake({key,port=0}={}){
 if(typeof key!=='string'||key.length<16)throw Error('SIGNWELL_FAKE_KEY_REQUIRED');
 const documents=new Map(),tokens=new Map();
 const server=createServer(async(req,res)=>{
  const u=new URL(req.url,'http://127.0.0.1');let raw='';for await(const c of req)raw+=c;
  // Signing page and its finish call (the browser reaches these through routeSigningToFake).
  const page=u.pathname.match(/^\/docs\/([0-9a-f]{32})\/(finish)?$/),signing=page&&documents.get(tokens.get(page[1]));
  if(page&&!signing)return json(res,404,{error:'not found'});
  if(page&&!page[2]&&req.method==='GET'){res.writeHead(200,{'Content-Type':'text/html'});return res.end(PAGE);}
  if(page&&page[2]&&req.method==='POST'){
   if(signing.status!=='Sent')return json(res,422,{error:'document is '+signing.status});
   signing.status='Completed';signing.recipients[0].status='completed';return json(res,200,{status:'completed'});
  }
  if(!req.headers['x-api-key']||req.headers['x-api-key']!==key)return json(res,401,{error:'Unauthorized'});
  if(u.pathname==='/api/v1/documents'&&req.method==='POST'){
   let b;try{b=JSON.parse(raw);}catch{return json(res,422,{errors:{body:['invalid JSON']}});}
   if(b?.test_mode!==true)return json(res,422,{errors:{test_mode:['must be true on the stand-in']}});
   if(!Array.isArray(b.recipients)||b.recipients.length!==1||!b.recipients[0]?.email)return json(res,422,{errors:{recipients:['one recipient with an email is required']}});
   const id=randomUUID(),token=randomBytes(16).toString('hex');tokens.set(token,id);
   const doc={id,name:b.name,test_mode:true,metadata:b.metadata||{},status:'Sent',recipients:[{email:b.recipients[0].email,status:'sent',embedded_signing_url:'https://www.signwell.com/docs/'+token+'/'}]};
   documents.set(id,doc);return json(res,201,doc);
  }
  const one=u.pathname.match(/^\/api\/v1\/documents\/([0-9a-f-]{36})(\/completed_pdf)?$/),doc=one&&documents.get(one[1]);
  if(doc&&req.method==='GET'&&!one[2])return json(res,200,doc);
  if(doc&&req.method==='GET'&&doc.status==='Completed'){
   const pdf=Buffer.from('%PDF-1.4\n% TEST MODE SignWell stand-in '+doc.id+' signed by '+doc.recipients[0].email+'\n'+'%'.repeat(64)+'\n%%EOF\n');
   res.writeHead(200,{'Content-Type':'application/pdf'});return res.end(pdf);
  }
  return json(res,404,{error:'not supported by the stand-in'});
 });
 await new Promise((ok,fail)=>{server.once('error',fail);server.listen(port,'127.0.0.1',ok);});
 return {origin:'http://127.0.0.1:'+server.address().port,documents,close:()=>new Promise(ok=>server.close(()=>ok()))};
}

// The browser's SignWell signing-page requests go to the stand-in; every other outside request is refused.
export async function routeSigningToFake(context,origin,fetcher=fetch){
 await context.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.origin!=='https://www.signwell.com'||!u.pathname.startsWith('/docs/'))return route.abort('blockedbyclient');
  const r=await fetcher(origin+u.pathname,{method:req.method()});
  return route.fulfill({status:r.status,headers:{'Content-Type':r.headers.get('content-type')||'text/plain'},body:Buffer.from(await r.arrayBuffer())});
 });
}
