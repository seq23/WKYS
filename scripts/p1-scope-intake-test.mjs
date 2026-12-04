import assert from 'node:assert/strict';
import {taxonomy} from '../server/targeting-taxonomy.mjs';
import {scopes,buyers,questions,modules,intakeQuestions,missingIntake,allowedIntakeKeys,validScopeSelection,optionalIntakeQuestions} from '../assets/assessment-questions.js';
import {intakeFacts} from '../server/assessment-structure.mjs';
import {validateIntakeSafety} from '../server/assessment-qa.mjs';
assert.deepEqual(Object.keys(scopes).sort(),Object.keys(taxonomy.scopes).sort());
assert.deepEqual(Object.keys(buyers).filter(k=>k!=='unknown').sort(),Object.keys(taxonomy.buyers).sort());
const legacy={tracks:['personal'],...Object.fromEntries([...questions,modules.personal].map(([k])=>[k,'Example answer']))};
assert.deepEqual(missingIntake(legacy),[]);
for(const automation_scope of Object.keys(scopes)){
 const a={...legacy,automation_scope,buyer_family:'unknown'};
 assert.ok(missingIntake(a).some(([k])=>k==='scope_boundary'));
 for(const [k] of intakeQuestions(a))if(!a[k])a[k]='Redacted example answer';
 assert.deepEqual(missingIntake(a),[]);assert.equal(intakeFacts(a).automation_scope,automation_scope);assert.ok(allowedIntakeKeys(a).has('approval_boundary'));
 assert.ok(allowedIntakeKeys(a).has('customer_notes'));
 assert.ok(optionalIntakeQuestions(a).some(([k])=>k==='customer_notes'));
 const note='Priority: draft-only customer handover. Do not connect our live accounts. Please explain the training steps.';
 assert.equal(intakeFacts({...a,customer_notes:note}).customer_notes,note);
 assert.deepEqual(missingIntake({...a,customer_notes:''}),[]);
 validateIntakeSafety({...a,customer_notes:note});
 assert.throws(()=>validateIntakeSafety({...a,customer_notes:'password: exampleSecret123'}),/CREDENTIAL_PATTERN/);
 assert.throws(()=>validateIntakeSafety({...a,approval_boundary:'password: exampleSecret123'}));
 assert.equal(allowedIntakeKeys(a).has('venture_2'),automation_scope==='multi_venture');
 assert.equal(allowedIntakeKeys(a).has('corporate_approvals'),['department','division','initiative','portfolio_company'].includes(automation_scope));
 assert.ok(missingIntake({...a,buyer_family:'invalid'}).length);
}
assert.equal(validScopeSelection({automation_scope:'invalid'}),false);
assert.equal(validScopeSelection({buyer_family:'individual'}),false);
console.log('P1.2 eight scope cases and legacy compatibility passed');
// Authenticated route integration with mocked transport; no external provider or DB.
const {onRequest}=await import('../functions/api/funnel/[[path]].js');
const id='11111111-1111-4111-8111-111111111111',uid='22222222-2222-4222-8222-222222222222';
const env={SPRY_FUNNEL_ENABLED:'true',SPRY_SUPABASE_URL:'https://test.supabase.co',SPRY_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',SPRY_FUNNEL_SERVICE_KEY:'test-service-key'};
let stored={},member=true,revision=0,writes=0;const original=globalThis.fetch;
const request=(answers,extra={})=>onRequest({request:new Request('https://wekeepyouspry.com/api/funnel/assessment',{method:'POST',headers:{Authorization:'Bearer mock.jwt.value','Content-Type':'application/json',Origin:'https://wekeepyouspry.com'},body:JSON.stringify({client_id:id,revision,answers,submit:true,ai_consent:true,...extra})}),env,params:{path:['assessment']}});
const fixture=(scope,buyer='unknown')=>{const a={...legacy,automation_scope:scope,buyer_family:buyer};for(const [key] of intakeQuestions(a))if(!a[key])a[key]='Redacted synthetic example';return a;};
try{
 globalThis.fetch=async(url,opt)=>{const p=new URL(url).pathname.split('/').at(-1);if(p==='user')return Response.json({id:uid,email:'owner@example.com'});if(p==='spry_founders')return Response.json([]);if(p==='spry_memberships')return Response.json(member?[{client_id:id,user_id:uid}]:[]);if(p==='spry_clients')return Response.json([{id,service_tier:'assessment'}]);if(p==='spry_assessments')return Response.json([{client_id:id,status:'intake',revision,answers:stored}]);if(p==='spry_save_p0_intake'){const b=JSON.parse(opt.body);assert.equal(b.p_client,id);assert.equal(b.p_user,uid);assert.equal(b.p_revision,revision);stored=b.p_answers;writes++;return Response.json({revision:revision+1,status:b.p_submit?'submitted':'intake'});}throw Error('Unexpected endpoint '+p);};
 assert.equal((await request(legacy)).status,400);assert.equal(writes,0);
 const personal=fixture('personal','individual');assert.equal((await request({...personal,finance_hourly_value_usd:'100'})).status,400);assert.equal((await request({...personal,venture_1:'stale other-scope field'})).status,400);assert.equal((await request({...personal,buyer_family:'invalid'})).status,400);
 assert.equal((await request(personal,{ai_consent:false})).status,400);member=false;assert.equal((await request(personal)).status,404);member=true;assert.equal(writes,0);
 assert.equal((await request(personal,{submit:false})).status,200);assert.equal(writes,1);revision++;
 const withNotes={...personal,customer_notes:'Most important: staff should own the workflows and audit all drafts before any action.'};
 assert.equal((await request(withNotes,{submit:false})).status,200);assert.equal(stored.customer_notes,withNotes.customer_notes);revision++;
 assert.equal((await request({...withNotes,customer_notes:'api_key: exampleSecret123456789'})).status,400);
 assert.equal((await request({...withNotes,customer_notes:'x'.repeat(4001)})).status,400);
 const changedScope=fixture('business','owner');changedScope.customer_notes=withNotes.customer_notes;
 assert.equal((await request(changedScope,{submit:false})).status,200);assert.equal(stored.customer_notes,withNotes.customer_notes);revision++;
 assert.equal((await request(legacy,{submit:false})).status,400);assert.equal((await request(personal,{revision:0})).status,409);
 for(const scope of Object.keys(scopes)){const a=fixture(scope);assert.equal((await request(a)).status,200,scope);assert.deepEqual(stored,a);revision++;}
 const multi=fixture('multi_venture','multi_venture');multi.additional_ventures='Venture C, out of scope';assert.equal((await request(multi)).status,200);assert.equal(stored.additional_ventures,multi.additional_ventures);revision++;
 assert.equal((await request({...multi,additional_ventures:'password: exampleSecret123'})).status,400);
 const numericPersonal={...personal,personal_total_hours_week:'20',personal_eligible_hours_week:'10',personal_setup_usd:'0'};assert.equal((await request(numericPersonal)).status,200);assert.deepEqual(stored,numericPersonal);revision++;
 assert.equal((await request({...numericPersonal,personal_eligible_hours_week:'21'})).status,400);assert.equal((await request({...numericPersonal,venture1_finance_setup_usd:'10'})).status,400);
 const numericMulti={...multi,venture1_finance_setup_usd:'500',venture2_finance_setup_usd:'300'};assert.equal((await request(numericMulti)).status,200);assert.deepEqual(stored,numericMulti);revision++;assert.equal((await request({...numericMulti,finance_setup_usd:'800'})).status,400);
 console.log('P1.2 mocked authenticated API: all eight scopes, draft persistence, consent, stale revisions, tenant denial, invalid scope, stale scope fields, personal financial restriction and optional venture safety passed');
}finally{globalThis.fetch=original;}
