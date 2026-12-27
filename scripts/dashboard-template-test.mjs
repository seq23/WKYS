import assert from 'node:assert/strict';
// P6 (design v7 PD118 case a, PD120, PD121, PD153, PD156): the private dashboard template and the kit's dashboard/ folder.
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {handoffZipFiles,MODE_HEADING,TERMINAL_SAFETY,dashboardFiles,recommendMode} from '../server/handoff-zip.mjs';
import {DASHBOARD_TEMPLATE} from '../server/dashboard-template.mjs';
import {fixturePublication,fixtureAnswers} from './render-fixture-data.mjs';

// The kit ships exactly templates/dashboard/ (no drift between the public template and the zip).
execFileSync(process.execPath,['scripts/dashboard-template.mjs','--check'],{stdio:'pipe'});

// The template: private by default, no secrets, the login check before any page file.
const cfg=JSON.parse(DASHBOARD_TEMPLATE['wrangler.jsonc'].replace(/^\s*\/\/.*$/gm,''));
assert.equal(cfg.workers_dev,false);assert.equal(cfg.preview_urls,false);assert.equal(cfg.assets.run_worker_first,true,'the Worker runs before any page file');
assert.ok(cfg.triggers.crons.length===1&&cfg.d1_databases[0].binding==='DB'&&cfg.kv_namespaces[0].binding==='LATEST');
for(const [n,t] of Object.entries(DASHBOARD_TEMPLATE))assert.doesNotMatch(t,/sk-[A-Za-z0-9]{10}|BEGIN [A-Z ]*PRIVATE KEY|@wekeepyouspry|seq23|cryptoclearr/i,n+' carries no secret, owner address or owner name');
// PD153: numbers as text in tiles and a table with headers, a polite live region, readable at 320 px.
{const h=DASHBOARD_TEMPLATE['public/index.html'],c=DASHBOARD_TEMPLATE['public/style.css'],j=DASHBOARD_TEMPLATE['public/app.js'];
 assert.match(h,/name="viewport"/);assert.match(h,/aria-live="polite"/);assert.match(h,/<caption/);assert.match(h,/noindex/);
 assert.match(j,/scope='col'/);assert.match(j,/textContent/);assert.doesNotMatch(j,/innerHTML/,'buyer data is never parsed as HTML');
 assert.match(c,/prefers-color-scheme:dark/);assert.match(c,/minmax\(140px,1fr\)/,'tiles wrap at 320 px');}

// The Worker, with jose replaced by a stand-in: a missing setting, token or a bad token gets 403 and never a page file;
// a valid one gets the page; posted totals are numbers only; the daily job writes nothing when nothing was posted.
{const fake=`export const createRemoteJWKSet=u=>({url:String(u)});export async function jwtVerify(t,k,o){globalThis.__seen={t,k,o};if(t!=='good')throw new Error('bad');return {payload:{}};}`;
 const src=DASHBOARD_TEMPLATE['src/worker.js'].replace("from 'jose'",`from 'data:text/javascript;base64,${Buffer.from(fake).toString('base64')}'`);
 const w=(await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'))).default;
 const kv=new Map(),rows=[];let assets=0;
 const env={TEAM_DOMAIN:'https://team.cloudflareaccess.com/',POLICY_AUD:'aud-1',ASSETS:{fetch:async()=>{assets++;return new Response('page');}},
  LATEST:{get:async(k)=>kv.has(k)?JSON.parse(kv.get(k)):null,put:async(k,v)=>kv.set(k,v)},
  DB:{prepare:sql=>({all:async()=>({results:rows}),bind:(...a)=>({run:async()=>{rows.push({day:a[0],totals:a[1]});}})})}};
 const req=(path,tok,init={})=>new Request('https://founder.example.com'+path,{...init,headers:{...(tok?{'cf-access-jwt-assertion':tok}:{}),...(init.headers||{})}});
 for(const [what,r,e] of [['no token',req('/'),env],['bad token',req('/','forged'),env],['no team setting',req('/','good'),{...env,TEAM_DOMAIN:''}],['no AUD setting',req('/app.js','good'),{...env,POLICY_AUD:undefined}],['numbers, no token',req('/api/totals'),env]])
  {const res=await w.fetch(r,e);assert.equal(res.status,403,what+' is refused');}
 assert.equal(assets,0,'no page file is served before the login check passes');
 assert.equal((await w.fetch(req('/','good'),env)).status,200);assert.equal(assets,1);
 assert.equal(globalThis.__seen.o.issuer,'https://team.cloudflareaccess.com');assert.equal(globalThis.__seen.o.audience,'aud-1');assert.equal(globalThis.__seen.k.url,'https://team.cloudflareaccess.com/cdn-cgi/access/certs');
 // Card N (16 Dec 2026): no number without its source; a total sent with no source, an empty one or a long one refuses the post.
 for(const bad of [{totals:{a:'1'},sources:{a:'x'}},{totals:{},sources:{}},{totals:[1],sources:{}},{x:1},{totals:Object.fromEntries(Array.from({length:41},(_,i)=>['m'+i,i])),sources:Object.fromEntries(Array.from({length:41},(_,i)=>['m'+i,'s']))},
  {totals:{'Calls answered':12}},{totals:{'Calls answered':12},sources:{}},{totals:{'Calls answered':12},sources:{'Calls answered':'  '}},{totals:{'Calls answered':12},sources:{'Calls answered':'x'.repeat(121)}},
  {totals:{'Calls answered':12,'New leads':3},sources:{'Calls answered':'Phone system daily report'}}])
  assert.equal((await w.fetch(req('/api/totals','good',{method:'POST',body:JSON.stringify(bad)}),env)).status,400,'refused: '+JSON.stringify(bad).slice(0,40));
 await w.scheduled({scheduledTime:Date.parse('2026-12-14T06:00:00Z')},env);assert.equal(rows.length,0,'nothing posted: no daily row');
 assert.equal((await w.fetch(req('/api/totals','good',{method:'POST',body:JSON.stringify({totals:{'Calls answered':12},sources:{'Calls answered':'Phone system daily report'}})}),env)).status,200);
 await w.scheduled({scheduledTime:Date.parse('2026-12-14T06:00:00Z')},env);assert.deepEqual(rows,[{day:'2026-12-14',totals:'{"Calls answered":{"value":12,"source":"Phone system daily report"}}'}]);
 // A day written before sources were required comes back with no source, so the page leaves its number out.
 rows.push({day:'2026-12-13',totals:'{"Calls answered":9}'});
 const got=await (await w.fetch(req('/api/totals','good'),env)).json();assert.equal(got.latest.totals['Calls answered'],12);assert.equal(got.latest.sources['Calls answered'],'Phone system daily report');
 assert.equal(got.days.length,2);assert.deepEqual(got.days[0],{day:'2026-12-14',totals:{'Calls answered':12},sources:{'Calls answered':'Phone system daily report'}});assert.deepEqual(got.days[1],{day:'2026-12-13',totals:{'Calls answered':9},sources:{}});}
// The page: the number first, then its source; a number with no source prints a dash, never the number.
{const j=DASHBOARD_TEMPLATE['public/app.js'];
 assert.match(j,/cell\('strong',fmt\(value\)\),cell\('small','Source: '\+from\[name\]\)/,'tile: number first, then its source');
 assert.match(j,/!d\.sources\?\.\[n\]\?'—'/,'table: no source, no number');assert.match(DASHBOARD_TEMPLATE['public/index.html'],/<tfoot>/);
 assert.match(DASHBOARD_TEMPLATE['README.md'],/No number without its source/);}

// The page run on a small stand-in document: amber at 7 days and not before, one section per venture (Decisions 6 and 13).
{const h=DASHBOARD_TEMPLATE['public/index.html'];assert.match(h,/id="stale"[^>]*hidden/);assert.match(h,/id="ventures"/);
 const el=tag=>({tag,textContent:'',className:'',hidden:false,kids:[],append(...k){this.kids.push(...k);}});
 const real=globalThis.fetch;let run=0;
 const page=async(latest,days=[])=>{const ids={status:el(),stale:Object.assign(el(),{hidden:true}),tiles:el(),ventures:el(),days:{tHead:el(),tFoot:el(),tBodies:[el()]}};
  globalThis.document={getElementById:id=>ids[id],createElement:el};globalThis.fetch=async()=>({ok:true,json:async()=>({latest,days})});
  await import('data:text/javascript,'+encodeURIComponent(DASHBOARD_TEMPLATE['public/app.js']+'\n//'+ ++run));await new Promise(r=>setImmediate(r));return ids;};
 const ago=ms=>new Date(Date.now()-ms).toISOString(),day=864e5,one={totals:{Leads:1},sources:{Leads:'CRM'}};
 assert.equal((await page({...one,at:ago(7*day-60000)})).stale.hidden,true,'under 7 days: not amber');
 const old=await page({...one,at:ago(7*day+60000)});assert.equal(old.stale.hidden,false,'7 days: amber');assert.match(old.stale.textContent,/No new numbers for 7 days/);
 assert.equal((await page({...one,at:'not a time'})).stale.hidden,false,'an unreadable time is never shown as fresh');
 assert.equal((await page(null)).stale.hidden,true,'nothing posted yet: the status line says so');
 const names=['Acme | Leads','Bold | Leads','Acme | Calls','Cash','| Odd'];
 const two=await page({totals:Object.fromEntries(names.map((n,i)=>[n,i+1])),sources:Object.fromEntries(names.map(n=>[n,'src'])),at:ago(0)});
 const tile=list=>list.kids.map(li=>li.kids[0].textContent),v=two.ventures.kids;
 assert.deepEqual([v[0].textContent,tile(v[1]),v[2].textContent,tile(v[3]),v.length],['Acme',['Leads','Calls'],'Bold',['Leads'],4],'one section per venture, nothing mixed');
 assert.deepEqual(tile(two.tiles),['Cash','| Odd'],'names with no venture stay in the first list');
 const table=await page(null,[{day:'2026-12-14',totals:{'Acme | Leads':1,Cash:2},sources:{}}]);assert.deepEqual(table.days.tHead.kids[0].kids.map(c=>c.textContent),['Day','Acme: Leads','Cash'],'no raw separator in the history table');
 globalThis.fetch=real;delete globalThis.document;}

// The kit: the owner gets dashboard/ with SETUP.md in all three modes, the recommended one first; web and desktop steps
// are clicks only (PD120 hard check); the terminal guide and its prompt file carry the four pinned safety lines.
const {data,answers:asked}=await fixturePublication(),answers={...asked,daily_how:['own_site']};
// A buyer who never asked for a page gets no dashboard/ and no sign-up for one (a GitHub account for their own files may stay) (ed3: a household and a
// "Daily view: not sure" studio were sent through D1, KV and Zero Trust for a page that could never show a number).
{const none=handoffZipFiles(data,{...asked,dash_home:undefined,daily_how:['morning_email']},{preparedFor:'Brightline Studio (TEST)'}).files;
 assert.ok(!Object.keys(none).some(k=>k.startsWith('dashboard/')),'no page asked: no dashboard/');
 const signUps=none['GATHER-FIRST.md'].split('\n## What you\'ll sign up for, and what may cost money')[1];
 assert.ok(signUps,'the sign-up list is read');assert.doesNotMatch(signUps,/Cloudflare|dashboard/i,'no page asked: no Cloudflare sign-up and no account for a dashboard');}
const kit=handoffZipFiles(data,answers,{preparedFor:'Brightline Studio (TEST)'}).files,setup=kit['dashboard/SETUP.md'];
assert.ok(setup,'owner kit carries dashboard/SETUP.md');
for(const k of Object.keys(DASHBOARD_TEMPLATE))assert.ok(kit['dashboard/'+k],'kit ships dashboard/'+k);
const rec=recommendMode(answers),order=Object.values(MODE_HEADING).map(h=>setup.indexOf(h));
assert.ok(order.every(i=>i>0),'all three modes');assert.equal(Math.min(...order),setup.indexOf(MODE_HEADING[rec.mode]),'the recommended mode comes first');
const section=m=>{const i=setup.indexOf(MODE_HEADING[m]),rest=Object.values(MODE_HEADING).map(h=>setup.indexOf(h)).filter(x=>x>i);return setup.slice(i,rest.length?Math.min(...rest):undefined);};
for(const m of ['web','desktop'])assert.doesNotMatch(section(m),/\bwrangler\b|\bgit (?:clone|push|commit)\b|\bnpx?\b|```|\bnode\b/,m+' mode is clicks only');
for(const l of TERMINAL_SAFETY){assert.ok(section('terminal').includes(l),'terminal guide: '+l);assert.ok(kit['dashboard/terminal-mode/SETUP-PROMPT.md'].includes(l),'prompt file: '+l);}
assert.match(section('terminal'),/SETUP-PROMPT\.md/);assert.match(section('terminal'),/verify\.mjs/);
// Only case a gets the dashboard: no inside-company, phone-only or personal-lane kit carries it.
assert.deepEqual(dashboardFiles(recommendMode({...fixtureAnswers,buyer_family:'functional'}),{...fixtureAnswers,buyer_family:'functional'}),{},'inside-company: company tools instead');
assert.deepEqual(dashboardFiles(recommendMode(answers),{...answers,device:'phone only'}),{},'phone or tablet: no page');
assert.deepEqual(dashboardFiles(recommendMode(answers),answers,'personal'),{},'personal lane follows PD125');
console.log('DASHBOARD_TEMPLATE_TEST_PASS: template private by default (Access before any file, no workers.dev or previews), numbers as text, Worker fails closed; kit ships the template and SETUP.md in three modes, clicks-only web/desktop, four terminal safety lines; case a only');
