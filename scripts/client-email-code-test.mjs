// The sign-in email's backup code must sign a client in on /client (walk 20 Dec 2026: the email offered a code the page had no box for).
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {onRequest} from '../functions/api/funnel/[[path]].js';
const env={SPRY_FUNNEL_ENABLED:'true',SPRY_COMMERCIAL_ENABLED:'false',SPRY_SUPABASE_URL:'https://mock.supabase.co',SPRY_FUNNEL_SERVICE_KEY:'fixture-service',SPRY_SUPABASE_PUBLISHABLE_KEY:'fixture-public'};
let verifyOk=true,seen=[];
globalThis.fetch=async(url,o)=>{const u=new URL(url);seen.push(u.pathname);assert.equal(u.pathname,'/auth/v1/verify');const b=JSON.parse(o.body);assert.deepEqual(b,{email:'buyer@example.invalid',token:'123456',type:'email'});return verifyOk?Response.json({access_token:'tok.en-1',expires_in:900,user:{email:'Buyer@example.invalid'}}):Response.json({error:'otp_expired'},{status:403});};
const run=body=>onRequest({request:new Request('https://wekeepyouspry.com/api/funnel/email-code',{method:'POST',headers:{Origin:'https://wekeepyouspry.com','Content-Type':'application/json'},body:JSON.stringify(body)}),env,params:{path:['email-code']}});
let r=await run({email:'buyer@example.invalid',code:' 123 456 '});
assert.equal(r.status,200,await r.clone().text());assert.deepEqual(await r.json(),{access_token:'tok.en-1',expires_in:900});
verifyOk=false;r=await run({email:'buyer@example.invalid',code:'123456'});assert.equal(r.status,401);assert.match((await r.json()).error,/did not work/);
seen=[];r=await run({email:'buyer@example.invalid',code:'12'});assert.equal(r.status,400);assert.deepEqual(seen,[],'a malformed code never reaches Supabase');
const html=await readFile(new URL('../client.html',import.meta.url),'utf8'),js=await readFile(new URL('../assets/client.js',import.meta.url),'utf8');
assert.match(html,/id="code-login"[^>]*>[\s\S]*?name="code"[\s\S]*?id="code-verify"/,'the client page has a box for the email code');
assert.match(js,/funnelRequest\(null,'email-code',\{email,code\}\)[\s\S]{0,80}openWithToken\(r\.access_token,r\.expires_in\)/,'a good code opens the workspace the same way the link does');
assert.doesNotMatch(html,/type="password"|password-login/,'clients sign in by email only: no password box');
assert.doesNotMatch(js,/api\('login'/,'the client page never posts a password');
// #260: Enter in the email or code box signs in like the button. The page's own handler runs against a stand-in form.
const line=js.split('\n').find(l=>l.startsWith("$('login-form').addEventListener('keydown'"));assert.ok(line,'Enter is handled on the sign-in form');
let onKey,sent=0;const loginForm={addEventListener:(type,f)=>{assert.equal(type,'keydown');onKey=f;},requestSubmit:()=>{sent++;}};
new Function('$',line)(()=>loginForm);
const press=(key,tag,isComposing=false)=>{let stopped=false;onKey({key,isComposing,currentTarget:loginForm,target:{matches:s=>s===tag},preventDefault:()=>{stopped=true;}});return stopped;};
assert.equal(press('Enter','input'),true);assert.equal(sent,1,'Enter in a box submits once');
press('a','input');press('Enter','button');press('Enter','input',true);assert.equal(sent,1,'typing, a focused button and an unfinished character never submit twice');
console.log('client-email-code-test: PASS');
