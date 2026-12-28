// P5 founder cockpit digest (frozen v7 PD20, PD49, PD85, PD147; plan row P5). The plan's three checks:
//  A. a flagged order can be one-click approved -> red;  B. digest content kept after delivery -> red;
//  C. a figure with no source is not flagged -> red.
// The database half (the approval trigger, the purge at delivery, privileges) runs on a real Postgres in the CI database
// job: supabase/unapplied/blueprint-digest-v7-smoke.sql.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {heldFindings,reviewFlags} from '../assets/held-findings.js';
import {buildDigest,holdsApproval,traceFigures,figureRole,stuckQueue,replyDue,heldClock,VENDOR_STALE_DAYS} from '../server/blueprint-founder-digest.mjs';
import {blueprintFounder} from '../server/blueprint-founder.mjs';
import {digestHeadline,batchEligible,renderDigestCard,renderStuckQueue,digestCountsLine} from '../assets/blueprint-founder.js';

const client='11111111-1111-4111-8111-111111111111',sha='a'.repeat(64),dsha='d'.repeat(64);
const records={flags:[],asks_heard:[{ask:'TEST cut quoting time',landed:'Prioritized opportunities'}],money_rows:{printed:3,from_buyer:2},legal_lines:{fired:{money:1},expected:['money']}};
const candidate=(over={})=>({client_id:client,revision:2,assessment_revision:0,state:'ready_for_founder_review',intake:{budget_usd:'2000',notes:'we spend $450 a month on software'},
 export_json:{report_sha256:sha,sections:{Notes:[{text:'TEST budget of $2,000 and $450 of software'}]},evidence:[],render_records:records},...over});
const ids=d=>d.blocking.map(b=>b.kind),noted=d=>d.advisory.map(b=>b.kind);

// H. Every finding that held a draft shows to the founder by section and issue (class H, 16 Dec 2026). A draft held by a
// code finding alone (the checker passed it) showed no flag: qa_findings carries only the checker's stored verdict.
{const code={section:'Build specifications',issue:'W2 never gives the office manager the editor role in HubSpot.'},check={section:'Executive summary',issue:'The pass bar reads 4 of 5 here.'};
 const held=over=>candidate({state:'needs_qa',qa_findings:[check],ai_review:JSON.stringify({version:1,verdict:'fail',findings:[code,check,{section:'Global',sections:['Architecture','Learning curriculum'],issue:'Two pass bars.'}],report_sha256:sha}),...over});
 assert.deepEqual(heldFindings(held()).map(f=>f.section),['Build specifications','Executive summary','Global'],'the code finding shows beside the checker finding, once each');
 assert.deepEqual(heldFindings(held()).at(-1).sections,['Architecture','Learning curriculum'],'a Global finding keeps every section it names');
 assert.deepEqual(heldFindings(held({ai_review:JSON.stringify({version:1,verdict:'fail',findings:[code],report_sha256:'b'.repeat(64)})})),[check],'a review written for another draft adds nothing');
 assert.deepEqual(heldFindings(held({ai_review:JSON.stringify({version:1,verdict:'pass',findings:[],report_sha256:sha}),qa_findings:[]})),[],'a passing review holds nothing');
 assert.deepEqual(heldFindings(held({qa_findings:[],ai_review:{version:1,verdict:'fail',findings:[code],report_sha256:sha}})),[code],'a draft held by a code finding alone shows that finding');
 const d=buildDigest(held());assert.equal(d.one_click,false);
 assert.deepEqual(d.blocking.filter(b=>b.kind==='held_finding').map(b=>[b.where,b.text]),[[code.section,code.issue],[check.section,check.issue],['Global','Two pass bars.']],'the digest lists each finding as a flag with its section and issue');
 const ui=readFileSync(new URL('../assets/blueprint-founder.js',import.meta.url),'utf8');assert.match(ui,/const findings=\[\.\.\.heldFindings\(c\),\.\.\.reviewFlags\(c\)/,'the Reviewer Flags panel reads the same lists');
 // Three levels (her words 18 Dec 2026): a checker flag on a passing draft does not hold it, and it still reaches her
 // as a digest flag to clear before approval; a flag from another draft adds nothing.
 const minor={section:'Architecture',issue:'Week 3 is labelled the second sampled week.'};
 const passed=candidate({state:'ready_for_founder_review',qa_findings:[],ai_review:JSON.stringify({version:1,verdict:'pass',findings:[],flagged:[minor],report_sha256:sha})});
 assert.deepEqual(heldFindings(passed),[],'a flag never holds');assert.deepEqual(reviewFlags(passed),[minor]);
 const pd=buildDigest(passed);assert.equal(pd.one_click,true,'a minor reviewer flag is noted, never a lock');assert.deepEqual(pd.blocking,[]);
 assert.deepEqual(pd.advisory.filter(b=>b.kind==='review_flag').map(b=>[b.where,b.text]),[[minor.section,minor.issue]],'the digest lists the flag');
 assert.deepEqual(reviewFlags(candidate({ai_review:JSON.stringify({version:1,verdict:'pass',findings:[],flagged:[minor],report_sha256:'b'.repeat(64)})})),[],'a flag from another draft adds nothing');}

// A correction a check left out is a note to the founder, never a lock (read, 28 Dec 2026).
{const d=buildDigest(candidate({ai_review:JSON.stringify({version:1,verdict:'pass',findings:[],edits_left_out:[{stage:'repair',at:'Architecture#1',field:'data_flow',why:'TEST reason'}],report_sha256:sha})}));
 assert.equal(d.one_click,true,'a left-out correction never locks approval');assert.deepEqual(d.notes.map(n=>n.where),['Architecture']);assert.match(d.notes[0].text,/Architecture#1 data_flow was left out by a check, so the earlier text stands: TEST reason/);}

// A counsel stop a repair narrowed reaches the founder's notes, never a lock.
{const d=buildDigest(candidate({ai_review:JSON.stringify({version:1,verdict:'pass',findings:[],legal_stops_narrowed:[{workflow_id:'W1',name:'TEST calls',question:'TEST may we text?'}],report_sha256:sha})}));
 assert.equal(d.one_click,true,'a narrowed stop never locks approval');assert.deepEqual(d.notes.map(n=>n.where),['Legal stop']);assert.match(d.notes[0].text,/W1 TEST calls from the whole workflow to only the AI step, so now only the AI step waits\. Question: TEST may we text\?/);}

// A seat taken as paid on no answer, and a repair that changed who sees what, reach the founder's notes, never a lock.
{const d=buildDigest(candidate({ai_review:JSON.stringify({version:1,verdict:'pass',findings:[],seats_unconfirmed:[{tool:'TEST Drive',count:2}],record_changes:['TEST Sam was given access to TEST Drive as edits'],report_sha256:sha})}));
 assert.equal(d.one_click,true,'neither note locks approval');assert.deepEqual(d.notes.map(n=>n.where),['Seats','Decided record']);
 assert.match(d.notes[0].text,/2 TEST Drive seats as already paid for/);assert.match(d.notes[1].text,/A repair changed it: TEST Sam was given access/);}

// Small differences the checks let ship reach the founder's notes, one a section, never a lock.
{const small=[{section:'Architecture',issue:'TEST first small difference here.',note:true},{section:'Architecture',issue:'TEST second small difference here.'},{section:'Architecture',issue:'TEST third small difference here.'},{section:'Notes',issue:'TEST other section difference.'}];
 const d=buildDigest(candidate({ai_review:JSON.stringify({version:1,verdict:'pass',findings:[],cleanup:small,report_sha256:sha})}));
 assert.equal(d.one_click,true,'a small difference never locks approval');assert.deepEqual(d.notes.map(n=>n.where),['Architecture','Notes']);
 assert.match(d.notes[0].text,/TEST first small difference here\. \| TEST second small difference here\. and 1 more$/);
 assert.deepEqual(buildDigest(candidate({ai_review:JSON.stringify({version:1,verdict:'pass',findings:[],cleanup:small,report_sha256:'b'.repeat(64)})})).notes,[],'another report\'s differences are not shown');}

// C. Figures: every figure the model wrote has a source, or it is flagged.
{
 const clean=buildDigest(candidate());
 assert.equal(clean.one_click,true,'complete records and sourced figures: one-click allowed: '+JSON.stringify(clean.blocking));
 assert.equal(clean.numbers.total,2);assert.deepEqual(clean.numbers.flagged,[]);
 const unsourced=buildDigest(candidate({export_json:{...candidate().export_json,sections:{Notes:[{text:'TEST saves $9,999 a year'}]}}}));
 assert.equal(unsourced.one_click,true,'an unsourced figure is noted, never a lock');assert.deepEqual(noted(unsourced),['figure_unsourced']);
 assert.match(unsourced.advisory[0].where,/^Notes › row 1 › text$/);
 // Sources: intake field (bare _usd number too), library price line, the code money block, shown arithmetic.
 const t=traceFigures({S:[{a:'$2,000',b:'$19 per seat',c:'25%',d:'$2,000 + $450 = $2,450',e:'$7 + $8 = $15'}]},{budget_usd:'2000',x:'spend $450'},[{id:'ev1',price_lines:['Plan: $19 per seat']}],'Payback 25%');
 const by=k=>t.filter(f=>f.where.endsWith(k));
 assert.deepEqual(by('› a').map(f=>[f.status,f.sources[0].kind,f.sources[0].ref]),[['sourced','intake','budget_usd']]);
 assert.equal(by('› b')[0].sources[0].ref,'ev1');assert.equal(by('› c')[0].sources[0].kind,'computed');
 assert.deepEqual(by('› d').map(f=>f.status),['sourced','sourced','sourced']);assert.equal(by('› d')[2].sources[0].kind,'arithmetic');
 assert.deepEqual(by('› e').map(f=>f.status),['unsourced','unsourced','unsourced'],'arithmetic on unsourced operands is not a source');
 // A seat total is sourced at any company size, with or without the comma in the count.
 for(const line of ['7,393 ChatGPT seats at USD 20 each: USD 147,860 a month','12500 ChatGPT seats at USD 20 each: USD 250,000 a month'])assert.deepEqual(traceFigures({S:[{a:line}]},{},[{id:'ev1',price_lines:['Plan: USD 20 per seat']}],'').map(f=>f.status),['sourced','sourced'],line);
 assert.equal(traceFigures({S:[{a:'Source E7 for ChatGPT seats at USD 20 each: USD 140'}]},{},[{id:'ev1',price_lines:['Plan: USD 20 per seat']}],'').at(-1).status,'unsourced','an evidence number is not a seat count');
 // A percentage with no source, and a writer-named field that does not hold the figure (mismatch), are flagged.
 assert.equal(traceFigures({S:[{x:'grows 40%'}]},{})[0].status,'unsourced');
 // A workflow's own pass bar, said again as "under 90%" in its stop rule, is not a new claim; another percent still is.
 const bar=traceFigures({A:[{workflow_id:'W2',acceptance:'Passes when at least 90% of claims pass.'}],B:[{workflow_id:'W2',stop_rule:'If B9 reads under 90% twice, stop.',note:'Teams like yours lose under 85% of them.'}],C:[{workflow_id:'W3',stop_rule:'If B9 reads under 90% twice, stop.'}]},{});
 assert.deepEqual(bar.map(f=>f.status),['sourced','sourced','unsourced','unsourced']);
 const mm=traceFigures({S:[{x:'$2,000'}]},{budget_usd:'2000',other_usd:'5'},[],'',[{where:'S › row 1 › x',figure:'$2,000',field:'other_usd'}]);
 assert.equal(mm[0].status,'mismatched');
 // T2: "USD n" is traced, and a total equal to seat count x a sourced unit price in the same text is sourced; any other total is not.
 const seat=traceFigures({S:[{x:'Slack Pro for 5 named seats at USD 25 each is USD 125 a month',y:'5 seats at USD 25 is USD 120'}]},{},[{id:'ev1',price_lines:['Slack Pro: USD 25 per seat']}]);
 const at=(k,f)=>seat.find(r=>r.where.endsWith('› '+k)&&r.figure===f);
 assert.equal(at('x','USD 125').status,'sourced','seat count x sourced unit price is a source');
 assert.equal(at('y','USD 120').status,'unsourced','a total that is not seats x unit price stays flagged');
 assert.equal(traceFigures({S:[{x:'costs USD 40'}]},{})[0].status,'unsourced','USD figures are traced, not skipped');
 // Multi-venture: each venture's figure is traced separately; only the unsourced one is flagged.
 const mv=buildDigest(candidate({export_json:{...candidate().export_json,sections:{Ventures:[{venture:'TEST Bakery',text:'$2,000'},{venture:'TEST Studio',text:'$3,100'}]}}}));
 assert.deepEqual(mv.advisory.filter(b=>b.kind==='figure_unsourced').map(b=>b.where),['Ventures › TEST Studio › text']);
 // Numbers default view shows only flagged figures; the full trace is kept one click away (PD85).
 assert.equal(mv.numbers.flagged.length,1);assert.equal(mv.numbers.all.length,2);
}

// Fit checks one-click rests on (PD85, g9 S3) and the other flags (PD20, PD49).
{
 const none=buildDigest(candidate({export_json:{...candidate().export_json,render_records:undefined}}));
 assert.equal(none.one_click,false);assert.ok(ids(none).includes('fit_check_missing'),'no writer records: refused, never clean');
 const noAsks=buildDigest(candidate({export_json:{...candidate().export_json,render_records:{...records,asks_heard:undefined}}}));assert.ok(ids(noAsks).includes('fit_check_missing'));
 const noSections=buildDigest(candidate({export_json:{...candidate().export_json,sections:{}}}));assert.ok(ids(noSections).includes('fit_check_missing'));
 const r=(extra)=>buildDigest(candidate({export_json:{...candidate().export_json,render_records:{...records,...extra}}}));
 assert.deepEqual(noted(r({flags:[{kind:'repair',section:'Notes',text:'TEST repaired'}]})),['flag']);
 assert.deepEqual(noted(r({contradictions:[{where:'tile 1 vs G2',a:'TEST 10 h',b:'TEST 12 h'}]})),['contradiction']);
 assert.deepEqual(r({contradictions:[{where:'x',a:'TEST A',b:'TEST B'}]}).advisory[0].a,'TEST A','both sentences side by side');
 assert.deepEqual(ids(r({held:[{section:'Notes',text:'TEST held'}]})),['held']);
 assert.deepEqual(ids(r({legal_lines:{fired:{},expected:['R5']}})),['legal_set_missing']);
 assert.deepEqual(noted(r({money_rows:{printed:0,from_buyer:0}})),['money_rows_zero']);
 assert.deepEqual(noted(r({money_rows:undefined})),['money_rows_zero'],'Money rows unknown is flagged, never clean');
 // Listed for her eye, never a block: low-confidence items and star legal calls.
 const long=r({flags:[{kind:'warning',section:'Blueprint',text:'MAIN_READ_LONG'}]});assert.equal(long.one_click,true,'length alone never locks approval');assert.equal(long.notes.length,1);assert.equal(r({flags:[{kind:'RED',section:'Blueprint',text:'MAIN_READ_LONG'}]}).one_click,false,'a red flag always locks');
 const eye=r({low_confidence:[{where:'card 3',text:'TEST unsure'}],legal_calls:[{where:'card 2',text:'TEST legal call'}]});
 assert.equal(eye.one_click,true);assert.equal(eye.low_confidence.length,1);assert.equal(eye.legal_calls.length,1);
 // The AI-call count is the real used count; the DB caps it, so the digest shows no invented 30 / 15 limit (20 Dec 2026).
 // A draft-attempt counter (assessment_revision 23) is never a customer revision; only a 'Client revision requested' change note is.
 const c12=r({calls_used:12}).calls;assert.equal(c12.used,12);assert.equal(c12.limit,null);assert.equal(c12.left,null);
 assert.equal(buildDigest(candidate({assessment_revision:23})).revision_block,null);
 const rev=buildDigest(candidate({assessment_revision:0,change_note:'Client revision requested: please shorten the plan'})).revision_block;assert.equal(rev.revision_used,true);assert.match(rev.note,/shorten the plan/);
 // Vendor rows: only a price or plan row older than 180 days blocks; a "to confirm" row is one line, never a block.
 const now=new Date('2026-12-12T15:00:00Z'),ago=n=>new Date(Date.parse('2026-12-12T00:00:00Z')-n*86400000).toISOString();
 const v=(e)=>buildDigest(candidate({export_json:{...candidate().export_json,evidence:[e]}}),{now});
 assert.equal(v({id:'v1',product:'TEST CRM',price_lines:['$9 a seat'],checked_at:ago(VENDOR_STALE_DAYS)}).one_click,true,'exactly 180 days: allowed');
 assert.deepEqual(noted(v({id:'v1',product:'TEST CRM',price_lines:['$9 a seat'],checked_at:ago(VENDOR_STALE_DAYS+1)})),['vendor_stale']);
 assert.equal(v({id:'v1',product:'TEST CRM',price_lines:['$9 a seat'],checked_at:ago(400),status:'to_confirm'}).one_click,true);
 assert.equal(v({id:'v1',product:'TEST CRM',price_lines:['$9 a seat'],checked_at:ago(400),status:'to_confirm'}).low_confidence.length,1);
 // Deterministic: the same records give the same digest and the same flag ids (the database hashes the content).
 assert.equal(JSON.stringify(buildDigest(candidate(),{now})),JSON.stringify(buildDigest(candidate(),{now})));
 const a=r({flags:[{kind:'soft',section:'Notes',text:'TEST one'}]}),b=r({flags:[{kind:'soft',section:'Notes',text:'TEST one'}]});
 assert.deepEqual(a.advisory.map(x=>x.id),b.advisory.map(x=>x.id));assert.match(a.advisory[0].id,/^[a-z0-9_]{1,40}:[a-f0-9]{8}$/,'ids fit the database check');
}

// What holds approval, and what is only noted (28 Dec 2026: a small AI difference is flagged and shipped; harm stays held).
{const held=['red_flag','held','held_finding','fit_check_missing','legal_set_missing','trade_safety_line_missing','trade_no_rule_rows'];
 for(const kind of held)assert.equal(holdsApproval({kind,text:'TEST'}),true,kind+' holds approval');
 for(const kind of ['review_flag','flag','contradiction','money_rows_zero','figure_unsourced','figure_mismatch','vendor_stale','trade_low_confidence','trade_pack_mismatch'])assert.equal(holdsApproval({kind,text:'TEST'}),false,kind+' is noted');
 assert.equal(holdsApproval({kind:'flag',text:'unlabelled customer text: TEST'}),true,'unlabelled text holds');
 const g=extra=>buildDigest(candidate({export_json:{...candidate().export_json,render_records:{...records,...extra}}}));
 const mixed=g({flags:[{section:'Global',kind:'RED: still open after three tries',text:'TEST a tool that does not exist'},{section:'Global',kind:'still open after three tries',text:'TEST a week label'}]});
 assert.deepEqual([mixed.one_click,ids(mixed),noted(mixed)],[false,['red_flag'],['flag']],'the red list holds; the small one is noted beside it');
 const small=g({contradictions:[{where:'x',a:'TEST A',b:'TEST B'}]});
 assert.deepEqual([small.one_click,small.blocking.length,small.advisory.length,small.counts.flags],[true,0,1,0],'a noted item never counts as a flag to clear');}

// PD49 Trade block: every normaliser field with what it switched on, and the four flags that stop one-click.
{
 const trade={c1b_line:'TEST we tow cars',normaliser:{trade_noun:'towing',closest_pack:'other',fits_pack:'adjacent',confidence:'high',regulated_acts:[],safety_flag:false,unit_noun:'tow'},
  inserted:{unit_noun:['UNIT_WORD = tow']},questions:{asked:4,answered:3,refused:[{question:'TEST q',reason:'asked already'}]},research:{admitted:{rule:2,price:1},oldest_as_of:'2026-11-01'}};
 const t=(n,extra={})=>buildDigest(candidate({export_json:{...candidate().export_json,render_records:{...records,trade:{...trade,...extra,normaliser:{...trade.normaliser,...n}}}}}));
 const ok=t({});assert.equal(ok.one_click,true);assert.equal(ok.trade.fields.length,14);
 assert.deepEqual(ok.trade.fields.find(f=>f.field==='unit_noun').inserted,['UNIT_WORD = tow']);
 assert.equal(ok.trade.questions.refused[0].reason,'asked already');
 assert.deepEqual(ids(t({regulated_acts:['release_property']},{research:{admitted:{rule:0}}})),['trade_no_rule_rows']);
 assert.deepEqual(noted(t({confidence:'low'})),['trade_low_confidence']);
 assert.deepEqual(noted(t({fits_pack:'no'})),['trade_pack_mismatch']);assert.match(t({fits_pack:'no'}).trade.pack_label,/^pack: dynamic \(towing\)$/);
 assert.deepEqual(ids(t({safety_flag:true,closest_pack:'other'})),['trade_safety_line_missing']);
 assert.equal(t({safety_flag:true,closest_pack:'home_services'}).one_click,true);
 assert.equal(t({safety_flag:true,closest_pack:'other'},{inserted:{safety_flag:['danger_911']}}).one_click,true);
 const lost=buildDigest(candidate({intake:{...candidate().intake,v2:{trade:{c1b:'TEST'}}}}));assert.ok(ids(lost).includes('fit_check_missing'),'trade ran but no record: flagged');
}

// Routes. ownerRpc is the founder's JWT; serviceRpc stores the digest. Every approval path checks the digest.
const harness=({cand=candidate(),put,stuck=[],dbDigest=null}={})=>{
 const calls=[];
 const ownerRpc=async(fn,args)=>{calls.push([fn,args]);if(fn==='spry_blueprint_owner_allowed')return true;if(fn==='spry_blueprint_get')return cand;
  if(fn==='spry_blueprint_stuck_queue')return stuck;if(fn==='spry_blueprint_digest_get')return dbDigest;if(fn==='spry_blueprint_queue')return [{client_id:client,revision:cand.revision,state:cand.state}];
  if(fn==='spry_blueprint_policy')return {};return {ok:true};};
 const serviceRpc=async(path,method,body)=>{calls.push(['service:'+path.split('/').pop(),body]);if(put instanceof Error)throw put;return put?put(body):{digest_sha256:dsha,flag_count:body.p_content.blocking.length,cleared:false};};
 const go=(path,method,body={},query=new URLSearchParams())=>blueprintFounder({path:'admin/blueprints'+path,method,body,query,ownerRpc,serviceRpc,env:{},user:{id:'u'}});
 return {calls,go,approved:()=>calls.filter(c=>['spry_blueprint_approve','spry_blueprint_approve_batch','spry_blueprint_schedule_release'].includes(c[0])).length};
};
const flaggedCand=candidate({export_json:{...candidate().export_json,sections:{Notes:[{text:'TEST saves $9,999'}]},render_records:{...records,legal_lines:{fired:{},expected:['R5']}}}});
const item={client_id:client,revision:2,report_sha256:sha,reviewed:true};

// A. A flagged order cannot be approved in one click, by any path.
{
 for(const action of ['approve','approve_and_release']){const h=harness({cand:flaggedCand});
  await assert.rejects(h.go('/action','POST',{client_id:client,revision:2,action}),e=>e.status===409&&/flag/.test(e.message));assert.equal(h.approved(),0,action+' refused');}
 const hb=harness({cand:flaggedCand});await assert.rejects(hb.go('/batch','POST',{items:[item],release:false}),e=>e.status===409);assert.equal(hb.approved(),0,'batch refused');
 const hbc=harness({cand:flaggedCand,put:b=>({digest_sha256:dsha,flag_count:b.p_content.blocking.length,cleared:true})});
 await assert.rejects(hbc.go('/batch','POST',{items:[item],release:false}),e=>e.status===409);assert.equal(hbc.approved(),0,'a batch never carries a flagged order, even cleared');
 const hs=harness({cand:flaggedCand});await assert.rejects(hs.go('/schedule','POST',{client_id:client,revision:2,report_sha256:sha,release_at:'2026-12-13T12:00:00Z'}),e=>e.status===409);assert.equal(hs.approved(),0,'schedule refused');
 // Two steps: after the clearance is recorded, the single approve goes through.
 const two=harness({cand:flaggedCand,put:b=>({digest_sha256:dsha,flag_count:b.p_content.blocking.length,cleared:true})});
 await two.go('/action','POST',{client_id:client,revision:2,action:'approve'});assert.equal(two.approved(),1);
 // A clean order approves in one click, single or batch.
 const clean=harness();await clean.go('/batch','POST',{items:[item],release:true});assert.equal(clean.approved(),1);
 // Outage: the digest cannot be stored, or the store answers with a different flag count -> refused, never approved.
 for(const put of [new Error('network down'),()=>null,b=>({digest_sha256:dsha,flag_count:0,cleared:true,_:b})]){
  const h=harness({cand:flaggedCand,put});await assert.rejects(h.go('/action','POST',{client_id:client,revision:2,action:'approve'}),e=>e.status===503);assert.equal(h.approved(),0);
  if(put instanceof Error||put({p_content:{blocking:[]}})===null){const hc=harness({put});await assert.rejects(hc.go('/batch','POST',{items:[item],release:false}),e=>e.status===503);assert.equal(hc.approved(),0,'clean batch with no stored digest refused');}
 }
}

// Step one: clearing flags needs every tick, the current digest hash and a note.
{
 const d=buildDigest(flaggedCand),all=d.blocking.map(b=>b.id),body={client_id:client,revision:2,digest_sha256:dsha,flag_ids:all,note:'TEST checked the $9,999 figure'};
 const h=()=>harness({cand:flaggedCand});
 await assert.rejects(h().go('/digest/clear','POST',{...body,digest_sha256:'e'.repeat(64)}),e=>e.status===409);
 await assert.rejects(h().go('/digest/clear','POST',{...body,flag_ids:all.slice(1)}),e=>e.status===400);
 await assert.rejects(h().go('/digest/clear','POST',{...body,flag_ids:[...all,'flag:00000000']}),e=>e.status===400);
 await assert.rejects(h().go('/digest/clear','POST',{...body,note:'ok'}),e=>e.status===400);
 const ok=h();await ok.go('/digest/clear','POST',body);
 const sent=ok.calls.find(c=>c[0]==='spry_blueprint_digest_clear')[1];
 assert.deepEqual(sent.p_flag_ids,all);assert.equal(sent.p_digest_sha256,dsha,'the stored hash, never the browser\'s');
 await assert.rejects(harness({cand:{...flaggedCand,state:'published'}}).go('/digest/clear','POST',body),e=>e.status===409);
}

// A red flag (red list, still open after three tries; root fix 19 Dec 2026) is listed first and clears only with a reason
// as long as the override button's (12 characters); a plain flag keeps the 8-character note.
{
 const redCand=candidate({export_json:{...candidate().export_json,render_records:{...records,flags:[{section:'Global',kind:'still open after three tries',text:'TEST a note'},{section:'Global',kind:'RED: still open after three tries',text:'TEST a tool that does not exist'}]}}});
 const d=buildDigest(redCand),all=d.blocking.map(b=>b.id);
 assert.equal(d.blocking[0].kind,'red_flag','the red flag is listed first');assert.ok(d.advisory.some(b=>b.kind==='flag'),'a plain flag stays a flag, noted beside the red one');assert.ok(!all.some(id=>id.startsWith('flag:')),'a noted flag is never asked to be cleared');
 const body={client_id:client,revision:2,digest_sha256:dsha,flag_ids:all};
 await assert.rejects(harness({cand:redCand}).go('/digest/clear','POST',{...body,note:'TEST ok now'}),e=>e.status===400&&/red flag/.test(e.message),'an 11-character note does not clear a red flag');
 const ok=harness({cand:redCand});await ok.go('/digest/clear','POST',{...body,note:'TEST checked the tool exists'});assert.ok(ok.calls.some(c=>c[0]==='spry_blueprint_digest_clear'));
 const plain=candidate({export_json:{...candidate().export_json,render_records:{...records,legal_lines:{fired:{},expected:['R5']},flags:[{section:'Global',kind:'still open after three tries',text:'TEST a note'}]}}});
 const pd=buildDigest(plain);const hp=harness({cand:plain});await hp.go('/digest/clear','POST',{client_id:client,revision:2,digest_sha256:dsha,flag_ids:pd.blocking.map(b=>b.id),note:'TEST ok now'});
}

// B. After delivery the cockpit shows counts only, never content, even if a stale row still held some.
{
 const leaked={revision:2,content:{blocking:[{text:'TEST buyer detail'}]},counts:{flags:2},content_deleted_at:null};
 for(const state of ['releasing','published']){
  const out=await harness({cand:{...candidate(),state},dbDigest:leaked}).go('/digest','GET',{},new URLSearchParams({client}));
  assert.equal(out.delivered,true);assert.equal(out.digest,null);assert.ok(!JSON.stringify(out).includes('TEST buyer detail'),state+': no content');assert.deepEqual(out.counts,{flags:2});
 }
 const del=await harness({cand:{...candidate(),state:'approved'},dbDigest:{...leaked,content:null,content_deleted_at:'2026-12-12T00:00:00Z'}}).go('/digest','GET',{},new URLSearchParams({client}));
 assert.equal(del.digest,null);
 // Before delivery the digest is built and stored, never served from the browser.
 const pre=await harness({cand:flaggedCand}).go('/digest','GET',{},new URLSearchParams({client}));
 assert.equal(pre.approvable,false);assert.equal(pre.digest.blocking.length,1);assert.equal(pre.digest_sha256,dsha);
 const down=await harness({cand:candidate(),put:new Error('down')}).go('/digest','GET',{},new URLSearchParams({client}));
 assert.equal(down.stored,false);assert.equal(down.approvable,false,'a digest that could not be stored is never approvable');
 // The migration deletes content at delivery and refuses a rewrite after it (proven live by the CI smoke).
 const sql=readFileSync('supabase/unapplied/blueprint-digest-v7.sql','utf8');
 assert.match(sql,/after update of state on public\.spry_blueprint_revisions[\s\S]{0,200}'releasing','published'/);
 assert.match(sql,/set content=null,content_deleted_at=now\(\)/);assert.match(sql,/before insert on public\.spry_blueprint_approvals/);
 assert.match(sql,/c\.cleared_at<now\(\)/,'a clearance counts only from an earlier request');
 assert.doesNotMatch(readFileSync('scripts/activation/acceptance-inventory.mjs','utf8'),/blueprint-digest-v7/,'the migration stays unapplied');
 assert.match(readFileSync('.github/workflows/ci.yml','utf8'),/supabase\/unapplied\/blueprint-digest-v7-smoke\.sql/,'CI runs the database fixture');
}

// Queue: each ready order carries its digest state; a failed store is unknown and never one-click.
{
 const q=await harness().go('','GET');assert.equal(q.queue[0].digest.one_click,true);assert.equal(q.stuck_count,0);
 const qf=await harness({cand:flaggedCand}).go('','GET');assert.deepEqual([qf.queue[0].digest.one_click,qf.queue[0].digest.flag_count],[false,1]);
 const qd=await harness({put:new Error('down')}).go('','GET');assert.equal(qd.queue[0].digest.one_click,false);
}

// PD147 Stuck queue and PD85 clocks.
{
 const day=s=>new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',weekday:'short'}).format(new Date(s));
 assert.equal(day(replyDue('2026-12-11T23:00:00Z')),'Mon','Friday 5 pm Central: due Monday');
 assert.equal(day(replyDue('2026-12-12T16:00:00Z')),'Mon','Saturday: due Monday');
 assert.equal(day(replyDue('2026-12-14T16:00:00Z')),'Tue','Monday: due Tuesday');
 assert.equal(day(replyDue('2026-10-31T15:00:00Z')),'Mon','across the clock change (1 Nov 2026): still Monday');
 assert.equal(replyDue('nope'),null);
 const rows=[{id:'1',client_id:client,customer:'TEST Co',subject:'Step 4: connector failed',message:'TEST unauthorised',status:'open',created_at:'2026-12-14T15:00:00Z'},
  {id:'2',subject:'TEST billing question',message:'x',status:'open',created_at:'2026-12-14T15:00:00Z'},
  {id:'3',subject:'step 2 again',message:'TEST',status:'resolved',created_at:'2026-12-14T15:00:00Z'}];
 const s=stuckQueue(rows,new Date('2026-12-15T12:00:00Z'));
 assert.deepEqual(s.map(x=>[x.id,x.step,x.reason,x.near,x.overdue]),[['1','Step 4','TEST unauthorised',true,false]]);
 assert.equal(stuckQueue(rows,new Date('2026-12-15T16:00:00Z'))[0].overdue,true);
 assert.deepEqual(stuckQueue([]),[]);
 const h=heldClock({ready_at:'2026-12-10T00:00:00Z'},new Date('2026-12-12T00:00:00Z'));assert.deepEqual(h,{hours:48,banner:true,target_email_due:false});
 assert.equal(heldClock({ready_at:'2026-12-10T00:00:00Z'},new Date('2026-12-12T12:00:00Z')).target_email_due,true);
 assert.equal(heldClock({ready_at:'2026-12-10T00:00:01Z'},new Date('2026-12-12T00:00:00Z')).banner,false,'47.99 h: no banner');
}

// Cockpit screen: one-click only for zero-flag orders; a flagged order's Clear button waits for every tick and a note.
{
 const q=[{client_id:'a',state:'ready_for_founder_review',digest:{one_click:true}},{client_id:'b',state:'ready_for_founder_review',digest:{one_click:false,flag_count:2}},
  {client_id:'c',state:'ready_for_founder_review',digest:{unknown:true,one_click:false}},{client_id:'d',state:'ready_for_founder_review'}];
 assert.deepEqual(batchEligible(q,{}).map(r=>r.client_id),['a'],'the batch lists only zero-flag orders with a saved digest');
 assert.deepEqual(batchEligible(q,{global_pause:true}),[]);
 assert.equal(digestHeadline({error:'x'}).tone,'red');assert.equal(digestHeadline(null).tone,'red');
 const mk=tag=>{const n={tagName:tag,textContent:'',children:[],attrs:{},dataset:{},listeners:{},value:'',checked:false,disabled:false,hidden:false,
  append(...k){this.children.push(...k);},setAttribute(k,v){this.attrs[k]=v;},addEventListener(e,f){(this.listeners[e]||=[]).push(f);},fire(e){for(const f of this.listeners[e]||[])f();}};return n;};
 const prev=globalThis.document;globalThis.document={createElement:mk};
 try{
  const walk=(n,out=[])=>{out.push(n);for(const k of n.children||[])walk(k,out);return out;};
  const text=n=>walk(n).map(x=>x.textContent).join(' ');
  const d=buildDigest(candidate({export_json:{...candidate().export_json,sections:{Notes:[{text:'TEST saves $9,999'},{text:'TEST and 40% more'}]},render_records:{...records,legal_lines:{fired:{},expected:['R5']},held:[{section:'Notes',text:'TEST held'}]}}}));
  assert.deepEqual([d.blocking.length,d.advisory.length],[2,2]);
  let sent=null;const card=renderDigestCard({digest:d,stored:true,cleared:false,digest_sha256:dsha,approvable:false},{onClear:async(ids,note,sha)=>{sent={ids,note,sha};}});
  const nodes=walk(card),boxes=nodes.filter(n=>n.tagName==='input'&&n.type==='checkbox'),btn=nodes.find(n=>n.tagName==='button'),note=nodes.find(n=>n.tagName==='textarea');
  assert.equal(boxes.length,2,'only the holding flags have a box to tick');assert.equal(btn.disabled,true);assert.match(text(card),/Noted, nothing to clear \(2\)/);assert.match(text(card),/\$9,999/);
  assert.ok(nodes.some(n=>n.tagName==='legend')&&nodes.some(n=>n.tagName==='label'&&n.children.includes(note)),'checkboxes sit in a fieldset with a legend; the note has a label');
  assert.equal(nodes.find(n=>n.attrs.role==='status')?.textContent,digestHeadline({digest:d,stored:true}).text);
  boxes[0].checked=true;boxes[0].fire('change');note.value='TEST checked both figures';note.fire('input');assert.equal(btn.disabled,true,'one flag unticked: locked');
  boxes[1].checked=true;boxes[1].fire('change');assert.equal(btn.disabled,false);
  btn.fire('click');await new Promise(r=>setTimeout(r,0));assert.deepEqual(sent,{ids:d.blocking.map(b=>b.id),note:'TEST checked both figures',sha:dsha});
  assert.match(text(card),/\$9,999/);
  const after=renderDigestCard({delivered:true,digest:null,counts:{flags:2,unsourced:2}});
  assert.ok(!/\$9,999|TEST/.test(text(after)),'after delivery the screen shows counts only');assert.match(text(after),/flags: 2/);
  const clean=renderDigestCard({digest:buildDigest(candidate()),stored:true,cleared:false,approvable:true},{onClear:()=>{}});
  assert.ok(!walk(clean).some(n=>n.tagName==='button'),'a clean order has no clear step');
  const st=renderStuckQueue(stuckQueue([{id:'1',customer:'TEST Co',subject:'Step 3: login',message:'TEST it says denied',status:'open',created_at:'2026-12-14T15:00:00Z'}],new Date('2026-12-15T13:00:00Z')));
  assert.match(text(st),/Stuck queue · 1 open[\s\S]*Step 3 · TEST Co[\s\S]*due soon[\s\S]*TEST it says denied/);
  assert.match(text(renderStuckQueue(null)),/unavailable/,'an unreadable queue says so, never "No open stuck requests"');
 }finally{globalThis.document=prev;}
}

// Rollout: before supabase/unapplied/blueprint-digest-v7.sql is applied the store function is missing (PostgREST 404).
// The digest is shown, approval works as before and the screen says the gate is off. Any other failure refuses.
{
 const missing=new Error('Provider request failed (404).'),down=new Error('Provider request failed (502).');
 const h=harness({cand:flaggedCand,put:missing});await h.go('/action','POST',{client_id:client,revision:2,action:'approve'});assert.equal(h.approved(),1,'unmigrated: approval as before');
 const hb=harness({cand:flaggedCand,put:missing});await hb.go('/batch','POST',{items:[item],release:false});assert.equal(hb.approved(),1);
 const h5=harness({cand:flaggedCand,put:down});await assert.rejects(h5.go('/action','POST',{client_id:client,revision:2,action:'approve'}),e=>e.status===503);assert.equal(h5.approved(),0,'a 502 is an outage, never "not migrated"');
 const g=await harness({cand:flaggedCand,put:missing}).go('/digest','GET',{},new URLSearchParams({client}));
 assert.deepEqual([g.gate_off,g.approvable,g.digest.blocking.length],[true,true,1]);
 assert.equal(digestHeadline(g).tone,'amber');assert.match(digestHeadline(g).text,/gate is off/);
 await assert.rejects(harness({cand:flaggedCand,put:missing}).go('/digest/clear','POST',{client_id:client,revision:2,digest_sha256:dsha,flag_ids:g.digest.blocking.map(b=>b.id),note:'TEST checked the figure'}),e=>e.status===409);
 const q=await harness({cand:flaggedCand,put:missing}).go('','GET');assert.equal(q.queue[0].digest.gate_off,true);
 assert.deepEqual(batchEligible(q.queue,{}).length,1,'unmigrated: the batch drawer lists orders as before');
}
// Owner run 20 Dec 2026: 28 of 37 flags were the tracer's own misses. Each case below is from that Blueprint.
{
 const {traceFigures:tf,figuresIn:fi,buildDigest:bd}=await import('../server/blueprint-founder-digest.mjs');
 // A spreadsheet cell reference is not money.
 assert.deepEqual(fi('=MAX(0,Holidays!$A$2:$A$5)=INT(B2)').map(f=>f.raw),[],'$A$2 is a cell, not $2');
 assert.deepEqual(fi('Budget $5 a month').map(f=>f.raw),['$5'],'real money still counts');
 assert.deepEqual(fi('It costs US$5 a month, or C$20 in Canada').map(f=>f.raw),['$5','$20'],'US$ and C$ are money, not cells');
 assert.deepEqual(fi('=SUM(B$2:B$9)').map(f=>f.raw),[],'a mixed reference range is a cell');
 // The buyer typed a bare 500 in the field the writer named: $500 is sourced, not "does not hold it".
 const s1=tf({'Finished work':[{workflow_id:'W8',prompt:'Ask before any spend over $500.'}]},{v2:{c5_spend_over:'500'}},[],'',[{where:'Finished work › W8 › prompt',figure:'$500',field:'v2.c5_spend_over'}]);
 assert.equal(s1[0].status,'sourced',JSON.stringify(s1));
 const s1b=tf({'Finished work':[{workflow_id:'W8',prompt:'Ask before any spend over $600.'}]},{v2:{c5_spend_over:'500'}},[],'',[{where:'Finished work › W8 › prompt',figure:'$600',field:'v2.c5_spend_over'}]);
 assert.notEqual(s1b[0].status,'sourced','a different number in that field still flags');
 // A total built on an earlier arithmetic result shown in the same text is sourced.
 const ev=[{id:'E1',price_lines:['USD 25 per user per month','USD 20 per user per month billed annually']}];
 const s2=tf({'Cost assumptions':[{workflow_id:'W3',verification:'The five seats cost 5 seats x USD 25 = USD 125 a month. The annual plan would be 5 seats x USD 20 x 12 = USD 1200 paid up front.'}]},{},ev);
 assert.deepEqual(s2.map(f=>f.status),['sourced','sourced','sourced','sourced'],JSON.stringify(s2));
 // The math is worked: a wrong total after "=" stays unsourced even when every input is sourced.
 const bad=tf({'Cost assumptions':[{workflow_id:'W3',verification:'5 seats x USD 20 x 12 = USD 9999 a year.'}]},{},ev);
 assert.equal(bad.at(-1).status,'unsourced',JSON.stringify(bad));
 // Sim replay 20 Dec 2026, texts from the recorded buyers. A chain: each link worked, the last a quotient.
 const chain=tf({'Cost assumptions':[{workflow_id:'W2',verification:'80 seats x USD 30 = USD 2,400 a month; USD 2,400 x 12 = USD 28,800 a year; USD 28,800 / 20,400 = 1.41 times.'}]},{},[{id:'E',price_lines:['USD 30 per seat','USD 20,400 a year']}]);
 assert.deepEqual(chain.map(f=>f.status).slice(0,3),['sourced','sourced','sourced'],JSON.stringify(chain));
 const rep=tf({'Cost assumptions':[{workflow_id:'W2',verification:'4 workshops x USD 500 = USD 2,000 in total. Plan on USD 2,000 for the pilot.'}]},{},[{id:'E',price_lines:['USD 500 per workshop']}]);
 assert.deepEqual(rep.map(f=>f.status).slice(-2),['sourced','sourced'],'a worked result named again is the same figure: '+JSON.stringify(rep));
 const repOther=tf({'Cost assumptions':[{workflow_id:'W2',verification:'4 workshops x USD 500 = USD 2,000 in total. Plan on USD 2,500 for the pilot.'}]},{},[{id:'E',price_lines:['USD 500 per workshop']}]);
 assert.equal(repOther.at(-1).status,'unsourced','a different figure is not carried');
 const wrongLink=tf({'Cost assumptions':[{workflow_id:'W2',verification:'80 seats x USD 30 = USD 2,400 a month; USD 2,400 x 12 = USD 29,900 a year.'}]},{},[{id:'E',price_lines:['USD 30 per seat']}]);
 assert.equal(wrongLink.at(-1).status,'unsourced','a wrong link in the chain still flags');
 // Owner run: "4 seats times USD 20 times 12 = USD 960" is the multiplication written in words.
 const times=tf({'Cost assumptions':[{workflow_id:'W1',verification:'the annual line is 4 seats times USD 20 times 12 = USD 960, billed up front.'}]},{},[{id:'E',price_lines:['USD 20 per user per month']}]);
 assert.equal(times.at(-1).status,'sourced',JSON.stringify(times));
 const timesBad=tf({'Cost assumptions':[{workflow_id:'W1',verification:'the annual line is 4 seats times USD 20 times 12 = USD 990, billed up front.'}]},{},[{id:'E',price_lines:['USD 20 per user per month']}]);
 assert.equal(timesBad.at(-1).status,'unsourced','a wrong total after "times" flags');
 // A seat count with a digit-led product name between the number and "seats".
 const seats=tf({S:[{x:'USD 100 a month: 5 Microsoft 365 Copilot seats at USD 20 per user per month'}]},{},[{id:'E',price_lines:['Copilot: USD 20 per user per month']}]);
 assert.equal(seats[0].status,'sourced',JSON.stringify(seats));
 const seatsBad=tf({S:[{x:'USD 130 a month: 5 Microsoft 365 Copilot seats at USD 20 per user per month'}]},{},[{id:'E',price_lines:['Copilot: USD 20 per user per month']}]);
 assert.equal(seatsBad[0].status,'unsourced','a wrong seat total still flags');
 // A variance percent worked from the numbers shown beside it (a spreadsheet check in the Learning curriculum).
 const v=tf({'Three quick wins':[{workflow_id:'W1',verification:'Plan 3.5; Actual 4.4; Variance 0.9; Variance % 25.7%.'}]},{});
 assert.equal(v.at(-1).status,'sourced',JSON.stringify(v));
 const v2=tf({S:[{x:'1,140.0 against budget 1,250.0 (-8.8%)'}]},{});assert.equal(v2.at(-1).status,'sourced',JSON.stringify(v2));
 const vBad=tf({S:[{x:'1,140.0 against budget 1,250.0 (-9.9%)'}]},{});assert.equal(vBad.at(-1).status,'unsourced','a wrong variance flags');
 const whole=tf({S:[{x:'Plan 3.5 and Actual 4.4, a 5% rise'}]},{});assert.equal(whole.at(-1).status,'unsourced','a whole percent is not derived by chance');
 const far=tf({'Three quick wins':[{workflow_id:'W1',verification:'typing Actual 4.4 turns them into 0.9 and 25.7%.'}],'Finished work':[{workflow_id:'W1',example_input:'Scrap %; Plan 3.5; Actual 4.4; Variance 0.9; Variance % 25.7%'}]},{});
 assert.deepEqual(far.map(f=>f.status).slice(-2),['sourced','sourced'],'the same worked percent written in another section: '+JSON.stringify(far));
 const farBad=tf({'Three quick wins':[{workflow_id:'W1',verification:'typing Actual 4.4 turns them into 0.9 and 26.9%.'}],'Finished work':[{workflow_id:'W1',example_input:'Scrap %; Plan 3.5; Actual 4.4; Variance 0.9; Variance % 25.7%'}]},{});
 assert.equal(farBad.find(f=>f.figure==='26.9%').status,'unsourced','another percent is not carried');
 // A decimal read as a percent: "0.3 ... reads 30%".
 const dec=tf({'Finished work':[{workflow_id:'W6',expected_output:'F6 shows 0.3 (3 / 10 = 0.3), which reads 30% in percent format.'}]},{});
 assert.equal(dec.at(-1).status,'sourced',JSON.stringify(dec));
 const decBad=tf({'Finished work':[{workflow_id:'W6',expected_output:'F6 shows 0.3 (3 / 10 = 0.3), which reads 35% in percent format.'}]},{});
 assert.equal(decBad.at(-1).status,'unsourced','a decimal that is not that percent flags');
 // The "%" in a quoted number format is a layout code, not a figure.
 assert.deepEqual(fi('=TEXT(F6,"+0.0%;-0.0%")').map(f=>f.raw),[],'a TEXT() format is not a percent');
 assert.deepEqual(fi('grows 40% a year').map(f=>f.raw),['40%'],'a real percent still counts');
 // Technology run: a model-call cost is token counts times the price per million tokens written in the same text.
 const price='Price read on the AWS Bedrock pricing page: USD 2.20 per million input tokens and USD 11 per million output tokens. Cost of one run: W1: 40,000 input and 4,000 output tokens a run = USD 0.132; W2: 6,000 input and 800 output tokens a run = USD 0.022';
 const tok=tf({'For your situation':[{body:price}]},{});assert.deepEqual(tok.filter(f=>/0\.\d+$/.test(f.figure)).map(f=>f.status),['sourced','sourced'],JSON.stringify(tok));
 const tokBad=tf({'For your situation':[{body:price.replace('USD 0.132','USD 0.133')}]},{});assert.equal(tokBad.find(f=>f.figure==='USD 0.133').status,'unsourced','a wrong token cost flags');
 // One flag per figure: the same unsourced $777 in three sections is one flag naming the other places.
 const many=bd({client_id:'c',revision:1,intake:{},export_json:{sections:{A:[{workflow_id:'W1',x:'Pay $777 now.'}],B:[{workflow_id:'W2',y:'Pay $777 now.'}],C:[{workflow_id:'W3',z:'Pay $777.'}]}}});
 const f777=many.advisory.filter(b=>/\$777/.test(b.text));assert.equal(f777.length,1,JSON.stringify(f777));assert.match(f777[0].where,/and 2 more places/);
 // Item 28 (WKYS batch B): a target, a pass bar or a sample value the plan sets itself is not an unsourced claim; a claim still is.
 const st=t=>traceFigures({S:[{x:t}]},{})[0].status;
 for(const t of ['at least 90% of the escalations are routed','KPIs at 5% or more off budget','The 5% commentary threshold is proposed.','with the threshold at 5%, enter rows','Expected: 4110 gives 122,000, 9.8%, Explain; 7015 gives -8,000, -8.3%, Explain.','Changeover hours rose 25.0% (planted error: 18 over 120 is 15.0%)','Case 1: timeline "09:10 alert, payments-api 5xx over 5%, P2 opened"'])assert.equal(st(t),'sourced','target or sample: '+t);
 for(const t of ['Revenue grew 5% last year','Checking 40% of buyers said yes','saves up to 40% a month','Our churn is 12% and the pass bar was missed'])assert.equal(st(t),'unsourced','a claim about the world: '+t);
 assert.equal(figureRole('Pay $500 target','Pay '.length,'$500'),'','a dollar figure is never read as a target');
 assert.equal(traceFigures({S:[{x:'at least $5,000 in savings'}]},{})[0].status,'unsourced','a dollar figure beside a threshold word stays unsourced');
 // Paid run 3e81cc9 (20 Dec 2026): a made-up sample digest and a 'starting at 5%' setting were 5 of the division's 7 flags.
 {const t=traceFigures({'Finished work':[{workflow_id:'W1',example_input:'Scrap %: Actual 4.1, Plan 3.0',expected_output:'Ohio plant: Scrap was 4.1% against 3.0%.'}],'Build specifications':[{workflow_id:'W3',steps:'Add a threshold block, starting at 5% for the absolute Variance %.'}]},{});
  assert.ok(t.length&&t.every(f=>f.status==='sourced'),'sample-field percents and a starting-at setting are not unsourced claims: '+JSON.stringify(t));
  assert.equal(traceFigures({S:[{workflow_id:'W1',expected_output:'Saves $4,000 a month.'}]},{})[0].status,'unsourced','a dollar figure in a sample field still needs a source');
  assert.equal(traceFigures({S:[{x:'Churn fell 12% last year.'}]},{})[0].status,'unsourced','a plain percent claim stays unsourced');}
 // A model's mark ({where, figure, role}) wins over the word read; an unknown role or another place is ignored (refused, never passed).
 const mk=(roles)=>traceFigures({S:[{x:'We expect 7% later.'}]},{},[],'',[],roles)[0].status;
 assert.equal(mk([{where:'S › row 1 › x',figure:'7%',role:'target'}]),'sourced');
 assert.equal(mk([{where:'S › row 1 › x',figure:'7%',role:'fact'}]),'unsourced');assert.equal(mk([{where:'S › row 2 › x',figure:'7%',role:'target'}]),'unsourced');assert.equal(mk('garbage'),'unsourced');
}
// Item 61: kept counts in plain words; a stale "revision used" is never shown.
{const line=digestCountsLine({flags:2,unsourced:0,calls_used:null,revision_used:true});
 assert.equal(line,'flags: 2 · figures with no source: 0 · AI calls: not recorded');assert.ok(!/revision/.test(line));}
console.log('BLUEPRINT_FOUNDER_DIGEST_TEST_PASS one-click refused when flagged (action, batch, schedule, outage), two-step approve, figure trace, fit checks, trade block, vendor 180 days, no content after delivery, stuck queue clocks.');
