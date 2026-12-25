// "Suggest a workflow" on /directory: the server gates, the page script, the founder queue and its portal routes.
// The database rules (limits, who can read) are proven by supabase/directory-suggestions-smoke.sql and, against a real
// local Supabase, by scripts/directory-suggest-real-path.mjs.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {directorySuggest,THANKS,NOT_SAVED,LIMITED} from '../server/directory-suggest.mjs';
import {onRequest} from '../functions/api/portal/[[path]].js';
import {hubBody} from '../site/directory.mjs';
import {renderSuggestions,UNREAD} from '../assets/directory-suggestions-founder.js';
import {additiveMigrations,smokeFixtures,schemaProbeSQL} from './activation/acceptance-inventory.mjs';

const origin='https://wekeepyouspry.com',id='11111111-1111-4111-8111-111111111111';
const env={SPRY_FUNNEL_ENABLED:'true',SPRY_COMMERCIAL_ENABLED:'true',SPRY_AUTOMATION_TOKEN:'t'.repeat(40)};
const good={id,suggestion:'Chasing unpaid invoices every Friday',email:''};
let calls=[],answer='saved';
const deps={db:()=>async(path,method,body)=>{calls.push({path,method,body});if(answer instanceof Error)throw answer;return answer;}};
const send=async(body,{host=origin,from=host,method='POST',type='application/json',config=env,raw,ip='203.0.113.9'}={})=>{
  const headers={'CF-Connecting-IP':ip,...(method==='POST'?{Origin:from,'Content-Type':type}:{})};
  const r=await directorySuggest(new Request(host+'/api/directory-suggest',{method,headers,...(method==='POST'?{body:raw??JSON.stringify(body)}:{})}),config,deps);
  return {status:r.status,...await r.json(),cache:r.headers.get('cache-control')};
};
const fresh=(a='saved')=>{calls=[];answer=a;};

// Gates: nothing reaches the database.
fresh();
assert.equal((await send(good,{method:'GET'})).status,405);
assert.equal((await send(good,{from:'https://evil.example'})).status,403);
assert.equal((await send(good,{type:'text/plain'})).status,415);
assert.equal((await send(null,{raw:'{'})).status,400);
assert.equal((await send(null,{raw:'null'})).status,400);
assert.equal((await send({...good,suggestion:'x'.repeat(5000)})).status,413,'an oversized body is refused');
for(const [bad,why] of [[{suggestion:'ab'},'two characters'],[{suggestion:'    '},'spaces'],[{suggestion:7},'not text'],[{suggestion:'x'.repeat(601)},'601 characters'],[{email:'not-an-email'},'bad email'],[{email:'a'.repeat(250)+'@b.co'},'long email'],[{id:'1'},'bad id'],[{id:undefined},'no id']])
  assert.equal((await send({...good,...bad})).status,400,why);
const bot=await send({...good,'bot-field':'http://spam.example'});
assert.equal(bot.status,200,'a bot is told it worked');
assert.equal(calls.length,0,'and nothing was stored, for the bot or any refusal above');

// Exactly the edges are accepted.
for(const suggestion of ['abc','x'.repeat(600)]){fresh();assert.equal((await send({...good,suggestion})).status,200);assert.equal(calls[0].body.p_text,suggestion);}

// What is stored: the words as typed (markup stays characters), control characters gone, email lowercased, keyed visitor.
fresh();
await send({...good,suggestion:'  <script>alert(1)</script>\r\nhttp://x.example\u0000 ',email:' Me@Example.COM '});
assert.equal(calls[0].path,'/rest/v1/rpc/spry_directory_suggest');
assert.equal(calls[0].body.p_text,'<script>alert(1)</script>\nhttp://x.example');
assert.equal(calls[0].body.p_email,'me@example.com');
assert.match(calls[0].body.p_key,/^[0-9a-f]{64}$/,'the address is never sent, only its keyed hash');
assert.doesNotMatch(JSON.stringify(calls[0].body),/203\.0\.113\.9/);
assert.equal(calls[0].body.p_test,false,'the live site is not a test');
for(const host of ['https://feat-suggest-workflow.wkys-ejt.pages.dev','http://127.0.0.1:8788']){fresh();await send(good,{host});assert.equal(calls[0].body.p_test,true,host+' is marked TEST');}

// Thanks only when the database says saved.
fresh();let r=await send(good);assert.deepEqual([r.status,r.ok,r.message,r.cache],[200,true,THANKS,'no-store']);
fresh('limited');r=await send(good);assert.deepEqual([r.status,r.ok,r.message],[429,false,LIMITED]);
for(const a of [null,'',{},true,'SAVED',new Error('database down')]){
  fresh(a);r=await send(good);
  assert.deepEqual([r.status,r.ok,r.message],[502,false,NOT_SAVED],'never thanks on '+String(a));
}
for(const config of [{...env,SPRY_FUNNEL_ENABLED:'false'},{...env,SPRY_COMMERCIAL_ENABLED:'false'},{...env,SPRY_AUTOMATION_TOKEN:''},{}]){
  fresh();r=await send(good,{config});
  assert.deepEqual([r.status,r.ok,r.message],[503,false,NOT_SAVED]);
  assert.equal(calls.length,0,'no save without its protections');
}

// The page: the form, its limits and its privacy words are on the hub.
const hub=hubBody();
assert.match(hub,/<form data-dir-suggest novalidate>/);
assert.match(hub,/<textarea name="suggestion" rows="3" maxlength="600"/);
assert.match(hub,/Email is optional: we use it only to reply about your suggestion/);
assert.match(hub,/name="bot-field"/);
assert.match(hub,/<button class="dir-btn lime" type="submit" disabled>/,'dead until the script runs; the noscript email covers that');
assert.match(hub,/<noscript><p>[^<]*<a href="mailto:hello@wekeepyouspry\.com">/);
assert.equal(hub.split('href="#suggest"').length-1,2,'reachable from the top of the list and from an empty search');

// The page script, run against a stand-in form: the words are cleared only when the server saved them.
const script=await readFile('assets/directory.js','utf8');
async function submit(reply,{text='Chasing unpaid invoices',email=''}={}){
  const out={textContent:''},button={disabled:true},sent=[];let handler,resets=0;
  const form={suggestion:{value:text,focus(){}},email:{value:email,focus(){}},'bot-field':{value:''},
    querySelector:s=>s==='button'?button:out,addEventListener:(type,fn)=>{if(type==='submit')handler=fn;},reset(){resets++;}};
  vm.runInNewContext(script,{document:{querySelector:s=>s==='[data-dir-suggest]'?form:null,querySelectorAll:()=>[]},crypto:{randomUUID:()=>id},
    fetch:async(url,o)=>{sent.push({url,body:JSON.parse(o.body)});if(reply instanceof Error)throw reply;return reply;}});
  assert.equal(button.disabled,false,'the script switches the button on');
  await handler({preventDefault(){}});
  return {message:out.textContent,resets,sent,disabled:button.disabled};
}
let p=await submit(new Response(JSON.stringify({ok:true,message:THANKS}),{status:200}));
assert.deepEqual([p.message,p.resets,p.disabled,p.sent[0].url],[THANKS,1,false,'/api/directory-suggest']);
assert.equal(p.sent[0].body.suggestion,'Chasing unpaid invoices');
for(const reply of [new Response(JSON.stringify({ok:false,message:NOT_SAVED}),{status:502}),new Response('<html>not found</html>',{status:404}),new Response('{}',{status:200}),new Response('<html></html>',{status:200}),new Error('offline')]){
  p=await submit(reply);
  assert.match(p.message,/could not confirm/,'a failed save says so, and never claims either way');
  assert.doesNotMatch(p.message,/thank/i);
  assert.equal(p.resets,0,'and keeps the words');
}
for(const bad of [{text:'ab'},{email:'nope'}]){p=await submit(new Error('unused'),bad);assert.equal(p.sent.length,0);assert.equal(p.resets,0);}

// The founder queue: visitor words are text only, a test says TEST, and an unread queue is not an empty one.
const node=tag=>({tag,children:[],textContent:'',style:{},listeners:{},set innerHTML(v){throw Error('innerHTML used for '+v);},
  append(...n){this.children.push(...n);},replaceChildren(...n){this.children=n;},setAttribute(){},addEventListener(t,fn){this.listeners[t]=fn;}});
globalThis.document={createElement:node};
const walk=n=>[n,...n.children.flatMap(walk)],words=root=>walk(root).map(n=>n.textContent).join('\n');
const nasty='<img src=x onerror=alert(1)> http://spam.example';
const posted=[];let asked=0,yes=false;globalThis.confirm=()=>{asked++;return yes;};
let root=node('section');
await renderSuggestions(root,async(path,body)=>{if(body){posted.push([path,body]);return {ok:true};}return {suggestions:[{id,suggestion:nasty,email:'me@example.com',is_test:true,status:'new',created_at:'2026-12-25T12:00:00Z'}]};},()=>true);
assert.match(words(root),/TEST: <img src=x onerror=alert\(1\)> http:\/\/spam\.example/);
assert.equal(walk(root).filter(n=>n.tag==='a'||n.tag==='img'||n.tag==='script').length,0,'nothing from a visitor becomes an element');
const button=label=>walk(root).find(n=>n.tag==='button'&&n.textContent===label);
await button('Delete').listeners.click();assert.equal(posted.length,0,'no delete without a yes');assert.equal(asked,1);
await button('Mark done').listeners.click();await new Promise(done=>setTimeout(done,0));
assert.deepEqual(posted,[['admin/directory-suggestions',{id,action:'done'}]]);
yes=true;await button('Delete').listeners.click();await new Promise(done=>setTimeout(done,0));
assert.deepEqual(posted[1][1],{id,action:'delete'});
for(const api of [async()=>{throw Error('down');},async()=>({})]){
  root=node('section');await renderSuggestions(root,api,()=>true);
  assert.ok(words(root).includes(UNREAD));assert.doesNotMatch(words(root),/No suggestions yet/);
}
root=node('section');await renderSuggestions(root,async()=>({suggestions:[]}),()=>true);assert.match(words(root),/No suggestions yet/);

// The portal routes: founders only, one row or an error.
let founder=true,rowsBack=[{id}],portal=[];
globalThis.fetch=async(url,o)=>{const u=new URL(url);portal.push({u,method:o.method||'GET',headers:o.headers,body:o.body});
  if(u.pathname==='/auth/v1/user')return Response.json({id:'22222222-2222-4222-8222-222222222222'});
  if(u.pathname==='/rest/v1/spry_founders')return Response.json(founder?[{user_id:'x'}]:[]);
  return Response.json(rowsBack);};
const config={SPRY_SUPABASE_URL:'https://test.supabase.co',SPRY_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test'};
const admin=async(method='GET',body,auth=true)=>{portal=[];const res=await onRequest({env:config,params:{path:['admin','directory-suggestions']},request:new Request(origin+'/api/portal/admin/directory-suggestions',{method,headers:{...(auth?{Authorization:'Bearer test.jwt.value'}:{}),Origin:origin,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})})});return {status:res.status,data:await res.json(),table:portal.filter(c=>c.u.pathname==='/rest/v1/spry_directory_suggestions')};};
assert.equal((await admin('GET',null,false)).status,401);
founder=false;for(const x of [await admin(),await admin('POST',{id,action:'delete'})]){assert.equal(x.status,403);assert.equal(x.table.length,0);}
founder=true;let a=await admin();assert.equal(a.status,200);assert.deepEqual(a.data.suggestions,[{id}]);
assert.equal(a.table[0].u.searchParams.get('order'),'status.desc,created_at.desc');
assert.equal(a.table[0].headers.Authorization,'Bearer test.jwt.value','read as the signed-in founder, so the database rule applies');
a=await admin('POST',{id,action:'done'});assert.deepEqual([a.status,a.table[0].method,a.table[0].u.search,JSON.parse(a.table[0].body)],[200,'PATCH','?id=eq.'+id,{status:'done'}]);
a=await admin('POST',{id,action:'delete'});assert.deepEqual([a.status,a.table[0].method,a.table[0].u.search],[200,'DELETE','?id=eq.'+id]);
for(const body of [{id:'eq.x&or=(status.eq.new)',action:'delete'},{action:'delete'},{id,action:'publish'}]){a=await admin('POST',body);assert.equal(a.status,400);assert.equal(a.table.length,0,'no write on a bad request');}
rowsBack=[];assert.equal((await admin('POST',{id,action:'delete'})).status,404,'nothing changed is not a success');
assert.match(await readFile('founder.html','utf8'),/<section id="area-today" hidden>.*?<section id="suggestions-panel" class="panel"><\/section>/);
assert.match(await readFile('assets/founder.js','utf8'),/void renderSuggestions\(\$\('suggestions-panel'\),api,/);

// The migration is listed, smoked and probed, so production is known to have it or not.
assert.ok(additiveMigrations.some(([k,f])=>k==='directory_suggest'&&f==='directory-suggestions.sql'));
assert.ok(smokeFixtures.includes('directory-suggestions-smoke.sql'));
assert.ok(schemaProbeSQL.includes("migration='directory-suggestions') as directory_suggest"));
assert.match(await readFile('supabase/directory-suggestions.sql','utf8'),/values\('directory-suggestions'\)/);

// The privacy notice covers this form: who reads it, what for, how to have it deleted. No timer deletes rows, so no period is claimed.
{const para=(await readFile('privacy.html','utf8')).split('<h2>Suggest a workflow</h2>')[1]?.split('<h2')[0]||'';
assert.match(para,/your email address/,'privacy: says the email is collected');assert.match(para,/only our team reads it/i,'privacy: who reads it');
assert.match(para,/only to review your idea and to reply/i,'privacy: what for');assert.match(para,/never publish/i,'privacy: never published');
assert.match(para,/deleted, email <a href="mailto:hello@wekeepyouspry\.com"/,'privacy: how to delete');assert.doesNotMatch(para,/\d+ (hours|days|months|years)/i,'privacy: no period that no code keeps');}

console.log('directory suggest: ok');
