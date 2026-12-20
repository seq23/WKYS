import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {onRequest} from '../functions/api/portal/[[path]].js';
const env={SPRY_SUPABASE_URL:'https://test.supabase.co',SPRY_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test'};const origin='https://wekeepyouspry.com';const id='11111111-1111-4111-8111-111111111111';const user='22222222-2222-4222-8222-222222222222';let calls=[];
const run=(path,{method='GET',body,auth=false,otherOrigin=false,config=env}={})=>onRequest({request:new Request(origin+'/api/portal/'+path,{method,headers:{...(auth?{Authorization:'Bearer test.jwt.value'}:{}),...(method==='POST'?{Origin:otherOrigin?'https://other.test':origin,'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})}),env:config,params:{path:[path.split('?')[0]]}});
let denied=false;globalThis.fetch=async(url,opts)=>{calls.push([url,opts]);const u=new URL(url);if(u.pathname==='/auth/v1/token')return Response.json({access_token:'test.jwt.value',refresh_token:'never-return',expires_in:3600});if(u.pathname==='/auth/v1/user')return Response.json({id:user});if(u.pathname==='/auth/v1/logout')return new Response(null,{status:204});if(opts.method==='POST')return new Response(null,{status:denied?403:201});if(u.pathname.endsWith('spry_clients'))return Response.json(denied?[]:[{id,name:'Example'}]);return Response.json([]);};
assert.equal((await run('clients')).status,401);assert.equal(calls.length,0);assert.equal((await run('login',{method:'POST',body:{email:'test@example.com',password:'p'},otherOrigin:true})).status,403);assert.equal((await run('clients',{config:{}})).status,503);
const login=await run('login',{method:'POST',body:{email:'test@example.com',password:'p'}});assert.equal(login.status,200);assert.equal((await login.json()).refresh_token,undefined);assert.equal(login.headers.get('cache-control'),'no-store');assert.equal((await run('clients',{auth:true})).status,200);assert.equal((await run('dashboard?client=bad',{auth:true})).status,400);
assert.equal((await run('dashboard?client='+id,{auth:true})).status,200);assert.ok(calls.some(([u])=>u.includes('approved=eq.true')));denied=true;assert.equal((await run('dashboard?client='+id,{auth:true})).status,404);assert.equal((await run('requests',{auth:true,method:'POST',body:{client_id:id,subject:'Help',message:'Test'}})).status,403);denied=false;
const created=await run('requests',{auth:true,method:'POST',body:{client_id:id,subject:'Help',message:'Test',user_id:id,status:'resolved'}});assert.equal(created.status,201);const payload=JSON.parse(calls.at(-1)[1].body);assert.equal(payload.user_id,user);assert.equal(payload.status,undefined);assert.equal((await run('logout',{auth:true,method:'POST',body:{}})).status,200);
const html=await readFile('client.html','utf8');assert.match(html,/noindex,nofollow/);const js=await readFile('assets/client.js','utf8');assert.doesNotMatch(js,/\.innerHTML\s*=|localStorage|refresh_token[^']*sessionStorage/);
// Refresh keeps her signed in (19 Dec 2026): only the access token and its expiry, in this tab's sessionStorage, under one key;
// sign-out and expiry (clear() without keep) remove it; the page-hide clear keeps it so a refresh survives.
for(const m of js.matchAll(/sessionStorage\.\w+\(([^,)]*)/g))assert.equal(m[1],'SESSION_KEY','browser storage holds only the one session key');
assert.match(js,/sessionStorage\.setItem\(SESSION_KEY,JSON\.stringify\(\{t:token,exp:Date\.now\(\)\+ttlMs\}\)\)/,'only the access token and expiry are stored');
assert.match(js,/function clear\(keep\)\{if\(keep!==true\)forgetSession\(\);/,'sign-out and expiry forget the stored session');
// Founder page, same rule (her ask 20 Dec 2026: "why should it sign me out after i refresh?"): only the token from a finished
// sign-in (openFounder runs after the authenticator step), under its own key; a refresh restores it, sign-out forgets it.
{const f=await readFile('assets/founder.js','utf8');assert.doesNotMatch(f,/localStorage|refresh_token/);
for(const m of f.matchAll(/sessionStorage\.\w+\(([^,)]*)/g))assert.equal(m[1],'SESSION_KEY','founder storage holds only the one session key');
assert.match(f,/const SESSION_KEY='wkys\.founder\.session'/);
assert.match(f,/sessionStorage\.setItem\(SESSION_KEY,JSON\.stringify\(\{t:token,exp:Date\.now\(\)\+ttlMs\}\)\)/);
assert.match(f,/async function openFounder\(a\)\{[^}]*rememberSession\(ttlMs\)/,'stored only once the full founder sign-in has finished');
assert.doesNotMatch(f.match(/async function mfa\(a\)\{.*/)[0],/rememberSession/,'never stored before the authenticator step');
assert.match(f,/function clear\(keep\)\{if\(keep!==true\)forgetSession\(\);/);
assert.match(f,/addEventListener\('pagehide',\(\)=>clear\(true\)\)/,'a refresh keeps the founder signed in');
assert.match(f,/storedSession\(\);if\(v\)openFounder\(/,'a refresh restores the founder session');
// The sign-in email's button must sign the founder in (walk 20 Dec 2026), through the authenticator step, with the fragment wiped.
{const fn=f.match(/function emailLinkSession\(\)\{[\s\S]*?\n/)[0];
const calls=[];const ctx={location:{hash:'#access_token=abc.def-1&expires_in=900&type=magiclink',pathname:'/founder',search:''},history:{replaceState:(a,b,u)=>calls.push(u)},notice:m=>calls.push('N:'+m),URLSearchParams};
const run=new Function(...Object.keys(ctx),fn+'return emailLinkSession();');
assert.deepEqual(run(...Object.values(ctx)),{access_token:'abc.def-1',expires_in:900});assert.deepEqual(calls,['/founder'],'fragment wiped from the address bar');
calls.length=0;ctx.location.hash='#error=access_denied&error_code=otp_expired';assert.equal(run(...Object.values(ctx)),null);assert.match(calls[1],/expired or was already used/);
calls.length=0;ctx.location.hash='';assert.equal(run(...Object.values(ctx)),null);assert.deepEqual(calls,[]);
assert.match(f,/const link=emailLinkSession\(\);if\(link\)mfa\(link\)/,'a link goes through the authenticator step, like a code');}}
console.log('Portal gateway mock tests passed (auth, origin, configuration, scoped access, request validation, no refresh token, logout). Real RLS tests still required.');
