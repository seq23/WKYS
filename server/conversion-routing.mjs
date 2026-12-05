import {rpc,rest,uuid} from './funnel.mjs';
import {conversionEnabled} from './conversion-operations.mjs';
const kinds=new Set(['assessment_exception','strategy_consultation','payment_exception','payment_hold','automation_failure','confirmation_failure','backup_failure','service_delivery_failure','marketing_delivery_failure','editorial_hold']);
export function routingPolicy(raw){
 if(typeof raw!=='string'||raw.length>2000)return null;
 try{const p=JSON.parse(raw);if(!p||Array.isArray(p)||typeof p!=='object'||!uuid.test(p.owner||'')||!p.routes||Array.isArray(p.routes)||typeof p.routes!=='object'||!Object.entries(p.routes).every(([k,v])=>kinds.has(k)&&typeof v==='string'&&uuid.test(v)))return null;return p;}catch{return null;}
}
// Automatic routing never replaces an explicit assignment, even an explicit unassignment.
// Existing assignment RPC checks owner enrollment, current assignee and target eligibility atomically.
export async function routeExceptions(env,call,{makeId=()=>crypto.randomUUID()}={}){
 if(!conversionEnabled(env)||env.SPRY_P3_MEASUREMENT_ENABLED!=='true'||env.SPRY_P3_AUTO_ROUTE_ENABLED!=='true')return {state:'disabled',assigned:0};
 const policy=routingPolicy(env.SPRY_P3_ROUTING_POLICY);if(!policy)return {state:'invalid_policy',assigned:0};
 const ops=await rest(call,'spry_automation_settings',{id:'eq.true',select:'paused',limit:'1'});if(ops?.length!==1||ops[0].paused!==false)return {state:'paused_or_unavailable',assigned:0};
 const rows=await rpc(call,'spry_p3_worklist',{});if(!Array.isArray(rows))return {state:'unavailable',assigned:0};
 let assigned=0,attempted=0;
 for(const item of rows){
  if(attempted>=5)break;
  if(item.assignment_id!==null||item.assignee!==null||item.assignee_revoked||!kinds.has(item.kind)||typeof item.target!=='string'||! /^[A-Za-z0-9_-]{1,200}$/.test(item.target)||!Object.hasOwn(policy.routes,item.kind))continue;
  attempted++;
  const ok=await rpc(call,'spry_p3_assign',{p_id:makeId(),p_actor:policy.owner,p_kind:item.kind,p_target:item.target,p_assignee:policy.routes[item.kind],p_expected:null});
  if(ok===true)assigned++;
 }
 return {state:'observed',assigned,attempted};
}
