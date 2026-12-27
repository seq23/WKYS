// PD35 / PD46 / PD82 / PD45: the trade endpoint (server/trade-route.mjs). Stub providers only: no paid call in tests.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {HttpError} from '../server/funnel.mjs';
import {keyFingerprint,PAID_GEMINI_FINGERPRINT} from '../server/client-text-lanes.mjs';
import {line} from '../server/line-sets.mjs';
import {runTradeStep,loadTradeSets,tradeRoutes,openRoutes,MIGRATION_ABSENT} from '../server/trade-route.mjs';
import {validateTradeAnswers,MAX_SETS} from '../server/trade-step.mjs';

const ANTH='sk-ant-'+'a'.repeat(40),PAID='AIza'+'p'.repeat(35),FREE='AIza'+'f'.repeat(35);
const paidEnv={ANTHROPIC_API_KEY:ANTH,GEMINI_API_KEY:PAID,[PAID_GEMINI_FINGERPRINT]:await keyFingerprint(PAID)};
const CLIENT='11111111-1111-4111-8111-111111111111';
const v2={c1:'owner',c1b:'other',c1b_line:'bail bonds',c3_country:'US',c3_region:'Texas',o1_size:'s2_5',
 workflows:[{name:'SECRET-WORKFLOW-TEXT'}],final_notes:'SECRET-NOTE-TEXT',o1_does:'SECRET-DOES-TEXT'};
const intake=(over={})=>({status:'intake',answers:{intake_version:2,v2:{...v2,...over}}});

// A PostgREST stand-in over one in-memory table; absent=true answers like a database without the migration.
function store({absent=false}={}){
 const rows=[];let n=0;const calls=[];
 const call=async(path,method='GET',body)=>{
  calls.push({path,method});
  if(absent&&path.includes('spry_trade_sets'))throw new HttpError(502,'Provider request failed (404).');
  // The usage receipts are database functions, not this table: here as on a database without them, they answer 404.
  if(path.includes('/rpc/'))throw new HttpError(502,'Provider request failed (404).');
  const u=new URL('http://x'+path),q=Object.fromEntries(u.searchParams);
  const match=r=>Object.entries(q).filter(([k])=>k!=='select').every(([k,val])=>String(r[k])===val.replace(/^eq\./,''));
  if(method==='GET')return rows.filter(match);
  if(method==='POST'){if(rows.some(r=>r.client_id===body.client_id&&r.block===body.block&&r.attempt===body.attempt))throw new HttpError(502,'Provider request failed (409).');const r={id:'set-'+(++n),state:'writing',questions:[],...body};rows.push(r);return [r];}
  if(method==='PATCH'){for(const r of rows.filter(match))Object.assign(r,body);return null;}
  throw new Error('unexpected '+method);
 };
 return {call,rows,calls};
}
// A provider stand-in: answers the normaliser call, then the question call; records every request body.
const NORM={trade_noun:'bail bonds',closest_pack:'bail_bonds',fits_pack:'yes',confidence:'high',unit_noun:'bond written',regulated_acts:['write_bond'],counterparties:['government_courts'],constraint:'role',capacity_role:'office',roles:['bail agent']};
const QS={questions:[{label:'Bonds written per month',format:'number',unit:'bonds'},{label:'Surety companies you write for',format:'pick',options:['One','Two or three','Four or more']},{label:'How court-date reminders go out today',format:'multi',options:['Text','Call','Mail','None']},{label:'Pick one',format:'pick',options:['<img src=x onerror=alert(1)>','Fine']},{label:"The defendant's charge",format:'line'}],
 starters:['Court-date reminder texts','Forfeiture date tracker','Payment plan reminders','New bond intake checklist','Collateral receipt log','Indemnitor paperwork packet','Weekly bond report','Surety remittance summary'],kpis:['Bonds written per month','Forfeiture rate']};
function provider({fail=[],answers=[NORM,QS]}={}){
 const requests=[];let i=0;
 const fetcher=async(url,init)=>{
  const host=new URL(url).host;requests.push({host,body:init.body});
  if(fail.includes(host))return new Response('{"error":{}}',{status:500});
  const out=JSON.stringify(answers[Math.min(i++,answers.length-1)]);
  if(host==='api.anthropic.com')return Response.json({content:[{type:'text',text:out}]});
  return Response.json({candidates:[{content:{parts:[{text:out}]}}]});
 };
 return {fetcher,requests};
}
const status=async p=>{try{await p;return 200;}catch(e){return e?.status??500;}};
const logs=[];const log=e=>logs.push(e);

// 1. No tap, no call: the request is refused before any read, route or provider request (PD35).
{
 const s=store(),p=provider();
 for(const body of [{block:'main'},{block:'main',tap:'true'},{block:'main',tap:1}])
  assert.equal(await status(runTradeStep({env:paidEnv,call:s.call,clientId:CLIENT,assessment:intake(),body,fetcher:p.fetcher,log})),400,'no tap: '+JSON.stringify(body));
 assert.equal(p.requests.length,0,'no provider request without the tap');
 assert.equal(s.calls.length,0,'nothing is even read without the tap');
}
// 2. The tap: one normaliser and one question call on the Anthropic coach route; the set is stored server-side.
{
 const s=store(),p=provider();
 const r=await runTradeStep({env:paidEnv,call:s.call,clientId:CLIENT,assessment:intake(),body:{block:'main',tap:true},fetcher:p.fetcher,log,now:()=>new Date('2026-12-12T10:00:00Z')});
 assert.deepEqual(p.requests.map(x=>x.host),['api.anthropic.com','api.anthropic.com']);
 assert.equal(r.questions.length,3,'the hostile question and the <img> option are dropped');
 assert.ok(!JSON.stringify(r).includes('<img'),'the <img> option never reaches the screen');
 assert.deepEqual(r.questions.map(q=>q.id),['tq1','tq2','tq3']);
 assert.equal(r.noun,'bail bonds');assert.equal(r.rewrites_left,MAX_SETS-1);
 assert.equal(s.rows.length,1);assert.equal(s.rows[0].state,'ready');assert.equal(s.rows[0].consented_at,'2026-12-12T10:00:00.000Z');
 assert.match(s.rows[0].consent_text_sha256,/^[0-9a-f]{64}$/);
 assert.equal(s.rows[0].normaliser.unit_noun,'bond written');
 const sent=p.requests.map(x=>x.body).join('\n');
 for(const secret of ['SECRET-WORKFLOW-TEXT','SECRET-NOTE-TEXT','SECRET-DOES-TEXT'])assert.ok(!sent.includes(secret),'workflow text and notes never leave: '+secret);
 assert.ok(sent.includes('bail bonds')&&sent.includes('Texas'),'the industry words and the state are what is sent');
 // The question writer is shown what is asked after it, so it can say what a question repeats; unread ones are logged.
 const ask=JSON.parse(p.requests[1].body);
 assert.match(ask.system,/"repeats"/);assert.ok(JSON.parse(ask.messages[0].content).asked_next.includes('The software that runs your day'));
 assert.ok(logs.some(e=>e.event==='TRADE_REPEATS_WORD_LIST'&&e.questions>0),'questions the model did not read are counted in the log');
 // PD45: the stored set is what answers are checked against; a forged set id is a 400.
 const sets=await loadTradeSets(s.call,CLIENT,log);
 assert.deepEqual(Object.keys(sets),[r.set_id]);
 assert.ok(validateTradeAnswers({blocks:{main:{set_id:r.set_id,answers:{tq1:12}}}},{v:intake().answers.v2,sets}));
 assert.throws(()=>validateTradeAnswers({blocks:{main:{set_id:'forged',answers:{tq1:12}}}},{v:intake().answers.v2,sets}),e=>e.status===400);
 // PD82: three sets per block, counting the retry; a fourth tap is refused with no provider request.
 await runTradeStep({env:paidEnv,call:s.call,clientId:CLIENT,assessment:intake(),body:{block:'main',tap:true},fetcher:p.fetcher,log});
 await runTradeStep({env:paidEnv,call:s.call,clientId:CLIENT,assessment:intake(),body:{block:'main',tap:true},fetcher:p.fetcher,log});
 const before=p.requests.length;
 assert.equal(await status(runTradeStep({env:paidEnv,call:s.call,clientId:CLIENT,assessment:intake(),body:{block:'main',tap:true},fetcher:p.fetcher,log})),429,'a fourth tap is refused');
 assert.equal(p.requests.length,before,'the fourth tap makes no provider request');
}
// 3. Routes: a free or training route is never chosen for client text; the router fails closed (private-data-routes).
{
 assert.deepEqual((await openRoutes({GEMINI_API_KEY:FREE,[PAID_GEMINI_FINGERPRINT]:await keyFingerprint(PAID)},log)).length,0,'a free-tier Gemini key is refused');
 assert.deepEqual((await openRoutes({GEMINI_API_KEY:PAID},log)).length,0,'no recorded fingerprint: Gemini is refused');
 assert.deepEqual(tradeRoutes({SPRY_AI_KEY:'x'.repeat(40),CLOUDFLARE_API_TOKEN:'y'.repeat(40)}),[],'no other provider is ever a trade route');
 const s=store(),p=provider();
 const r=await runTradeStep({env:{GEMINI_API_KEY:FREE,[PAID_GEMINI_FINGERPRINT]:await keyFingerprint(PAID)},call:s.call,clientId:CLIENT,assessment:intake(),body:{block:'main',tap:true},fetcher:p.fetcher,log});
 assert.deepEqual([r.fallback,r.reason,r.message],[true,'route',line('trade_failure')],'no open route: the seven fixed questions only');
 assert.equal(r.fixed.length,8,'the seven plus the unpacked-trade volume count');
 assert.equal(p.requests.length,0,'no request is built for a refused route');
 assert.equal(s.rows.length,0,'a refused route spends no attempt');
 assert.ok(logs.some(e=>e.event==='TRADE_ROUTE_REFUSED'&&e.provider==='gemini'));
 // Anthropic down: the billed Gemini key answers. Both down: fixed questions only, the attempt is counted.
 const s2=store(),p2=provider({fail:['api.anthropic.com']});
 const r2=await runTradeStep({env:paidEnv,call:s2.call,clientId:CLIENT,assessment:intake(),body:{block:'main',tap:true},fetcher:p2.fetcher,log});
 assert.equal(r2.questions.length,3);assert.ok(p2.requests.some(x=>x.host==='generativelanguage.googleapis.com'));
 const s3=store(),p3=provider({fail:['api.anthropic.com','generativelanguage.googleapis.com']});
 const r3=await runTradeStep({env:paidEnv,call:s3.call,clientId:CLIENT,assessment:intake(),body:{block:'main',tap:true},fetcher:p3.fetcher,log});
 assert.deepEqual([r3.fallback,r3.reason,r3.rewrites_left],[true,'call',MAX_SETS-1]);
 assert.equal(s3.rows[0].state,'failed');
}
// 4. Migration absent: a named log line, the fixed questions, and no model call (nothing could check the answers).
{
 const s=store({absent:true}),p=provider();logs.length=0;
 const r=await runTradeStep({env:paidEnv,call:s.call,clientId:CLIENT,assessment:intake(),body:{block:'main',tap:true},fetcher:p.fetcher,log});
 assert.deepEqual([r.fallback,r.reason],[true,'store']);
 assert.equal(p.requests.length,0,'no provider request without the store');
 assert.ok(logs.some(e=>e.event===MIGRATION_ABSENT),'TRADE_MIGRATION_ABSENT is logged');
 assert.deepEqual(await loadTradeSets(s.call,CLIENT,log),{},'answers validation sees no sets');
}
// 5. Refusals: a submitted intake, an unknown block, an individual buyer.
{
 const s=store(),p=provider();
 assert.equal(await status(runTradeStep({env:paidEnv,call:s.call,clientId:CLIENT,assessment:{...intake(),status:'submitted'},body:{block:'main',tap:true},fetcher:p.fetcher,log})),409);
 assert.equal(await status(runTradeStep({env:paidEnv,call:s.call,clientId:CLIENT,assessment:intake(),body:{block:'mv:4',tap:true},fetcher:p.fetcher,log})),400);
 assert.equal(await status(runTradeStep({env:paidEnv,call:s.call,clientId:CLIENT,assessment:intake({c1:'individual'}),body:{block:'main',tap:true},fetcher:p.fetcher,log})),400,'an individual has no trade step');
 assert.equal(p.requests.length,0);
}
// 6. The route is wired behind the workspace membership check, and the door runs before every provider call.
{
 const route=readFileSync(new URL('../functions/api/funnel/[[path]].js',import.meta.url),'utf8');
 assert.match(route,/path==='assessment\/trade'&&method==='POST'\)return reply\(await \(b&&b\.view===true\?viewTrade\(\{call,clientId:id,assessment:a,body:b\}\):runTradeStep\(\{env,request,call,clientId:id,assessment:a,body:b\}\)\)\)/,'a tap reaches runTradeStep; only view:true reads the screen (no model call)');
 const src=readFileSync(new URL('../server/trade-route.mjs',import.meta.url),'utf8');
 assert.ok(src.indexOf('await assertClientTextRoute(route,env);\n   const raw=await callCoachProvider')>-1,'the client-text door runs right before each provider call');
}
console.log('Trade route: tap-only, coach route behind the client-text door, 3 sets per block, server-side sets, fails closed, migration-absent log');
