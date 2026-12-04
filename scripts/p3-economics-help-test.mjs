import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {metricHelp,metricDefinition,appendMetricGrid} from '../assets/conversion-metric-help.js';
import {measurementPayload,measurementAdmin} from '../server/conversion-measurement.mjs';
const owner='11111111-1111-4111-8111-111111111111',id='22222222-2222-4222-8222-222222222222',order='33333333-3333-4333-8333-333333333333';
const request={action:'order_cost',id,expected:null,order_id:order,direct_cost:52500,evidence_ref:'Actual cost receipt',reconciled:true};
assert.deepEqual(measurementPayload(request,owner),['spry_p3_record_order_cost',{p_id:id,p_actor:owner,p_expected:null,p_order:order,p_cost:52500,p_ref:'Actual cost receipt'}]);
for(const change of [{direct_cost:-1},{direct_cost:1.5},{reconciled:false},{order_id:'not an order'},{evidence_ref:'https://secret.example'}])assert.throws(()=>measurementPayload({...request,...change},owner));
for(const kind of ['payment_exception','payment_hold','automation_failure','confirmation_failure','backup_failure'])assert.equal(measurementPayload({action:'assign',id,expected:null,kind,target:order,assignee:owner},owner)[1].p_kind,kind);
const env={SPRY_COMMERCIAL_ENABLED:'true',SPRY_P3_CONVERSION_ENABLED:'true',SPRY_P3_MEASUREMENT_ENABLED:'true'};let rpcCalled=0;const db=async(path,method,body)=>{rpcCalled++;assert.ok(path.endsWith('spry_p3_record_order_cost'));assert.equal(body.p_order,order);return true;};
await assert.rejects(measurementAdmin(env,db,async()=>false,{id:owner},'POST',request),e=>e.status===403);assert.equal(rpcCalled,0);
assert.equal((await measurementAdmin(env,db,async()=>true,{id:owner},'POST',request)).ok,true);assert.equal(rpcCalled,1);
const founder=readFileSync('assets/conversion-founder.js','utf8'),measurement=readFileSync('assets/conversion-measurement.js','utf8');
for(const match of (founder+measurement).matchAll(/\[\s*'([^']+)'\s*,\s*(?:usd\(|[crasqmntd]\.\w+|money\(|pct\(|`\$\{|r\.average_score)/g)){assert.ok(metricHelp[match[1]],`missing definition: ${match[1]}`);}
for(const key of ['Customer acquisition cost (CAC)','Blueprint contribution margin','Combined contribution after acquisition','Observed net collected','Reserved ceiling usage','Order-level observed contribution'])assert.ok(metricDefinition(key).length>75);
class Node{constructor(tag){this.tag=tag;this.children=[];this.textContent='';}append(...xs){this.children.push(...xs);}}
globalThis.document={createElement:t=>new Node(t)};const root=new Node('root');appendMetricGrid(root,'Example',[['Customer acquisition cost (CAC)',null],['Blueprint revenue',0]]);const [unknown,zero]=root.children[0].children[1].children;assert.equal(unknown.children[1].textContent,'Not measured');assert.equal(zero.children[1].textContent,'0');assert.equal(unknown.children[2].textContent,metricHelp['Customer acquisition cost (CAC)']);delete globalThis.document;
const sql=readFileSync('supabase/p3-observed-economics.sql','utf8');assert.match(sql,/payment_event_version=payment_reconciled_version/);assert.match(sql,/net\.orders=covered/);assert.match(sql,/e\.event_type='charge\.refunded'/);assert.match(sql,/x\.observed_net_cents-x\.direct_cost_cents/);assert.match(sql,/prev is distinct from p_expected/);assert.match(sql,/revoke all on public\.spry_p3_order_cost_evidence/);
console.log('P3 metric definitions, zero/null rendering, order cost and expanded routing authorization fixtures passed. SQL execution not claimed.');
