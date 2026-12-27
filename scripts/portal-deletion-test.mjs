// The portal's delivery and deletion states (PD66, PD67, PD144, PD147, V24, V27): the dates card copy, the buyer's
// early-delete route through the real funnel handler, and the dates only once the deletion routine is in the database.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {downloadWindowCopy,EARLY_DELETE_BUTTON,SUBMITTED_DELETION_LINE,portalGreeting,sourceLinkLabel} from '../assets/blueprint-view.js';
import {line} from '../server/line-sets.mjs';
const L=Object.fromEntries(['early_delete_tick','early_delete_warning','legal_hold_notice','support_form_deleted_state'].map(k=>[k,line(k)]));

// 1. The copy.
{
 const NOW=Date.parse('2026-12-12T18:00:00Z');
 const w={applies:true,delivered_at:'2026-12-09T15:00:00+00:00',revision_until:'2026-12-16T15:00:00+00:00',files_delete_on:'2026-12-23T15:00:00+00:00',intake_delete_on:'2026-12-16T15:00:00+00:00',intake_deleted_at:null,waiting:null,downloaded_at:null};
 const c=downloadWindowCopy(w,L,NOW);
 assert.equal(c.title,'Save your files by December 23, 2026');
 assert.ok(c.lines.some(l=>/available to download until December 23, 2026/.test(l)&&/only copy/.test(l)));
 // Founder walk item 48: the revision date moved out of the dates card into its own "Need a change? Ask by" block next to the downloads.
 assert.deepEqual(c.revision,{open:true,used:false,date:'December 16, 2026'});assert.ok(!c.lines.some(l=>/free revision/.test(l)),'the dates card no longer carries the revision line');
 assert.ok(c.lines.includes('We delete your intake answers on December 16, 2026.'));
 // The tick and its warning are the pinned PD66 lines (one source), never a copy.
 assert.deepEqual(c.tick,{label:L.early_delete_tick,warning:L.early_delete_warning,button:EARLY_DELETE_BUTTON});
 assert.equal(downloadWindowCopy(w,{},NOW),null,'without the pinned lines there is no card');
 assert.equal(downloadWindowCopy(w,{...L,early_delete_warning:''},NOW),null,'never a tick without its warning');
 const later=downloadWindowCopy({...w,intake_delete_on:null,intake_deleted_at:'2026-12-16T15:00:00+00:00',downloaded_at:'2026-12-10T15:00:00+00:00'},L,Date.parse('2026-12-17T18:00:00Z'));
 assert.deepEqual(later.revision,{open:false,used:false,date:'December 16, 2026'});assert.ok(!later.lines.some(l=>/free-revision/.test(l)));
 assert.ok(later.lines.includes('We deleted your intake answers on December 16, 2026.'));
 assert.ok(later.lines.includes('You downloaded your files on December 10, 2026.'));
 // A hold or dispute: no date is promised and the early delete is not offered (the database refuses it too).
 for(const waiting of ['legal hold','open dispute']){const h=downloadWindowCopy({...w,waiting},L,NOW);
  assert.equal(h.tick,null);assert.ok(!h.lines.join(' ').includes('December 23'),'no deletion date while kept');assert.deepEqual(h.lines,[L.legal_hold_notice]);}
 // One free revision: once a client revision was started, the window reads used and never offers another, even before its date.
 {const u=downloadWindowCopy({...w,revision_used:true},L,NOW);assert.deepEqual(u.revision,{open:false,used:true,date:'December 16, 2026'});}
 const r=downloadWindowCopy({...w,waiting:'revision in progress'},L,NOW);assert.equal(r.tick,null);assert.match(r.lines[0],/its own 14 days/);
 // Earlier terms, no routine yet, or an unreadable answer: no card at all.
 for(const x of [null,undefined,{...w,applies:false},{...w,files_delete_on:null},{}])assert.equal(downloadWindowCopy(x,L,NOW),null);
 assert.equal(SUBMITTED_DELETION_LINE,'We delete your answers 7 days after delivery and your files 14 days after delivery; save your files when they arrive.');
 const ui=readFileSync('assets/funnel-client.js','utf8');
 assert.match(ui,/if\(a\.deletion_live===true\)waitCard\.append\(el\('p',SUBMITTED_DELETION_LINE/,'the submit line waits for the routine');
 assert.match(ui,/go\.disabled=true;tick\.addEventListener\('change',\(\)=>\{go\.disabled=!tick\.checked;\}\)/,'the delete button stays off until the tick');
 assert.match(ui,/a\.deletion_lines\?\.support_form_deleted_state/,'PD147 line on the deleted card, from the pinned line');
 // Founder walk items 37 and 39: the downloads come first and the dates/delete card last; no receipt, no agreement button.
 {const at=t=>{const i=ui.indexOf(t);assert.ok(i>=0,'missing in funnel-client.js: '+t);return i;};
  assert.ok(at("buildDeliveryBar(false),buildChangeBlock(),fold")<at('root.append(policyFoot);'),'downloads and the change ask before the foot');
  assert.ok(at("fold.append(foldSummary,report,buildDeliveryBar(true))")<at("buildDeliveryBar(false),buildChangeBlock(),fold"),'the whole Blueprint sits inside the fold');
  assert.ok(at('root.append(policyFoot);')<at('if(windowBox)root.append(windowBox);'),'the delete card is appended after the downloads and the policy foot');
  assert.ok(!/root\.append\(box\);/.test(ui.slice(at("let windowBox=null;"),at("function makeExportBtn"))),'the card is never appended above the downloads');
  assert.match(ui,/if\(e\.status===404\)hasReceipt=false/,'a 404 receipt probe hides the agreement button');
  assert.match(ui,/if\(hasReceipt&&\(tier==='assessment'\|\|tier==='implementation'\)\)\{const receipt=el\('button','Download your Blueprint agreement'\)/,'the button only exists with a receipt');}
}

// 1b. Founder walk items 51 and 52: the greeting and the source labels (pure helpers; the page is proven in client-portal-browser-test.mjs).
{
 assert.deepEqual(portalGreeting({businessName:'  Acme Bakery ',status:'published'}),{welcome:'Welcome, Acme Bakery.',subtitle:'Your Blueprint is ready'});
 assert.equal(portalGreeting({businessName:'',status:'published'}).welcome,'','no entered name: no greeting of ours, the workspace name stays');
 for(const bad of [null,undefined,{x:1},42])assert.equal(portalGreeting({businessName:bad,status:'published'}).welcome,'');
 assert.equal(portalGreeting({businessName:'A',status:'published',filesDeleted:true}).subtitle,'Your Blueprint was delivered');
 assert.equal(portalGreeting({businessName:'A',status:'review'}).subtitle,'Your Blueprint is in final review');
 assert.equal(portalGreeting({businessName:'A',status:'intake'}).subtitle,'','a Blueprint not made yet is never called ready');
 assert.equal(portalGreeting().welcome,'');
 const L2=(h)=>sourceLinkLabel(h);
 assert.equal(L2('https://help.openai.com/en/articles/6950777-chatgpt-plus'),'help.openai.com: Chatgpt plus');
 assert.equal(L2('https://www.airtable.com/pricing'),'airtable.com: Pricing');
 assert.equal(L2('https://zapier.com/'),'zapier.com: home page');
 assert.equal(L2('https://example.com/pricing.html?x=1#y'),'example.com: Pricing');
 for(const bad of ['not a url','',undefined,null])assert.equal(L2(bad),'Vendor page','an unreadable address is never printed');
 for(const href of ['https://help.openai.com/en/articles/6950777-chatgpt-plus','https://zapier.com/','https://a.example/b/c/d?q=https://evil.test'])assert.ok(!/https?:|\//.test(L2(href)),'no raw URL in the label: '+L2(href));
}

// 2. The real handler: early delete for the account owner only, with both confirmations; the dates only when live.
const client='11111111-1111-4111-8111-111111111111',user='22222222-2222-4222-8222-222222222222',contact='33333333-3333-4333-8333-333333333333';
const env={SPRY_FUNNEL_ENABLED:'true',SPRY_SUPABASE_URL:'https://test.supabase.co',SPRY_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',SPRY_FUNNEL_SERVICE_KEY:'fixture-service-key'};
const {onRequest}=await import('../functions/api/funnel/[[path]].js');
let exportFixture=null,answersFixture={},owner='fixture@example.com',hold=false,status='published',windows={applies:true,files_delete_on:'2026-12-23T15:00:00+00:00'},windowsStatus=200,deletes=[],imports=[],importsStatus=200;
const original=globalThis.fetch;
globalThis.fetch=async(url,opts={})=>{const u=new URL(url),p=u.pathname;
 if(p.endsWith('/auth/v1/user'))return Response.json({id:user,email:'fixture@example.com'});
 if(p.endsWith('/spry_founders'))return Response.json([]);
 if(p.endsWith('/spry_memberships'))return Response.json(u.searchParams.get('client_id')==='eq.'+client?[{client_id:client,user_id:user}]:[]);
 if(p.endsWith('/spry_clients'))return Response.json(u.searchParams.get('id')==='eq.'+client||!u.searchParams.get('id')?[{id:client,service_tier:'assessment',retention_hold:hold}]:[]);
 if(p.endsWith('/spry_assessments'))return Response.json([{client_id:client,status,answers:answersFixture}]);
 if(p.endsWith('/spry_assessment_publications'))return Response.json(status==='published'?[{client_id:client,report:'TEST report',published_at:'2026-12-09T15:00:00+00:00',...(exportFixture?{export_json:exportFixture}:{})}]:[]);
 if(p.endsWith('/spry_contacts'))return Response.json([{id:contact,client_id:client,email:owner,name:'TEST'}]);
 if(p.endsWith('/spry_orders'))return Response.json([]);
 if(p.endsWith('/rpc/spry_restore_gate'))return Response.json({state:'clean'});
 if(p.endsWith('/rpc/spry_order_windows'))return windowsStatus===200?Response.json(windows):new Response('{}',{status:windowsStatus});
 if(p.endsWith('/rpc/spry_delete_delivered_blueprint')){deletes.push(JSON.parse(opts.body));return Response.json({deleted:true,client_id:client,files_deleted_at:'2026-12-12T18:00:00Z'});}
 if(p.endsWith('/spry_privacy_deletion_events'))return Response.json([{}]);
 if(p.endsWith('/spry_diagnostic_imports')){assert.equal(u.searchParams.get('user_id'),'eq.'+user);assert.equal(u.searchParams.get('client_id'),'eq.'+client);return importsStatus===200?Response.json(imports):new Response('{}',{status:importsStatus});}
 throw Error('Unexpected '+p);};
const early=(body)=>onRequest({request:new Request('https://wekeepyouspry.com/api/funnel/assessment/early-delete',{method:'POST',headers:{Authorization:'Bearer mock.jwt.value','Content-Type':'application/json',Origin:'https://wekeepyouspry.com'},body:JSON.stringify({client_id:client,...body})}),env,params:{path:['assessment','early-delete']}});
const view=async()=>(await onRequest({request:new Request('https://wekeepyouspry.com/api/funnel/assessment?client='+client,{headers:{Authorization:'Bearer mock.jwt.value'}}),env,params:{path:['assessment']}})).json();
try{
 // Founder walk item 52: the portal greets the name the buyer typed (enteredName, the same source as the cover); no answer, no name; the value is trimmed text only.
 answersFixture={v2:{c2:'  Acme Bakery  '}};assert.equal((await view()).business_name,'Acme Bakery');
 answersFixture={business_name:'Acme Bakery'};assert.equal((await view()).business_name,'Acme Bakery');
 answersFixture={v2:{c2:{x:1}}};assert.equal((await view()).business_name,'');
 answersFixture={};assert.equal((await view()).business_name,'');
 // Founder walk 56: intake answers deleted, the publication keeps the typed name; the greeting still uses it.
 exportFixture={prepared_for:'Cypress Air Comfort'};answersFixture={};assert.equal((await view()).business_name,'Cypress Air Comfort');
 answersFixture={v2:{c2:'Newer Name'}};assert.equal((await view()).business_name,'Newer Name','the live answer wins while it exists');exportFixture=null;answersFixture={};
 for(const b of [{},{saved_files:true},{no_revision:true},{saved_files:'true',no_revision:true}]){assert.equal((await early(b)).status,409,'both confirmations required: '+JSON.stringify(b));}
 assert.equal(deletes.length,0);
 owner='someone-else@example.com';assert.equal((await early({saved_files:true,no_revision:true})).status,403,'only the account owner');owner='fixture@example.com';
 hold=true;assert.equal((await early({saved_files:true,no_revision:true})).status,409,'a legal hold refuses');hold=false;
 status='submitted';assert.equal((await early({saved_files:true,no_revision:true})).status,409,'nothing delivered, nothing to delete');status='published';
 assert.equal(deletes.length,0,'no refused request reached the erasure');
 const ok=await early({saved_files:true,no_revision:true});assert.equal(ok.status,200);assert.equal((await ok.json()).deleted,true);
 assert.equal(deletes.length,1);assert.equal(deletes[0].p_client,client,'the verified workspace, never another');assert.equal(deletes[0].p_actor,user);assert.match(deletes[0].p_reason,/PD66 early delete/);
 // A forged client id is refused before any erasure (membership is checked on the id in the request).
 const forged=await onRequest({request:new Request('https://wekeepyouspry.com/api/funnel/assessment/early-delete',{method:'POST',headers:{Authorization:'Bearer mock.jwt.value','Content-Type':'application/json',Origin:'https://wekeepyouspry.com'},body:JSON.stringify({client_id:'44444444-4444-4444-8444-444444444444',saved_files:true,no_revision:true})}),env,params:{path:['assessment','early-delete']}});
 assert.notEqual(forged.status,200);assert.equal(deletes.length,1);
 // Diagnostic privacy request: offered only with the switch on, after submission, to a buyer who imported; a failed read hides it.
 {const offered=async()=>(await view()).diagnostic_privacy_request_enabled;status='submitted';imports=[{source_event_id:contact}];
  assert.equal(await offered(),false,'switch off');env.SPRY_DIAGNOSTIC_PRIVACY_REQUEST_ENABLED='true';assert.equal(await offered(),true,'switch on, imported');
  imports=[];assert.equal(await offered(),false,'nothing was imported');imports=[{source_event_id:contact}];
  importsStatus=500;const down=await view();assert.equal(down.status,'submitted','the page still loads');assert.equal(down.diagnostic_privacy_request_enabled,false,'unknown is not offered');
  importsStatus=200;delete env.SPRY_DIAGNOSTIC_PRIVACY_REQUEST_ENABLED;status='published';imports=[];}
 // Dates: live with the routine, absent (and not live) before it.
 let v=await view();assert.deepEqual(v.deletion_lines,L,'the pinned lines come from server/line-sets.mjs');assert.equal(v.deletion_live,true);assert.equal(v.windows.files_delete_on,'2026-12-23T15:00:00+00:00');
 windowsStatus=404;v=await view();assert.equal(v.deletion_live,false);assert.equal(v.windows,null);
 windowsStatus=500;v=await view();assert.equal(v.deletion_live,false,'a failed read never says live');assert.equal(v.windows,null);
}finally{globalThis.fetch=original;}
console.log('PORTAL_DELETION_PASS dates card, early delete for the owner only, dates only once the routine is live');
