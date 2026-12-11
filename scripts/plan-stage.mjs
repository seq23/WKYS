#!/usr/bin/env node
// $0 proof of the decide-first plan stage (server/blueprint-plan.mjs) for every buyer profile: the plan call and its
// free code-check loop on the plan lane (claude -p on her plan; scripts/replay/plan-lane.mjs), never a paid key.
// Run from boss-os: npm run -s vault:run -- node ~/GitHub/.wt-wkys-stable-check/scripts/plan-stage.mjs [--buyers a,b]
// Prints per buyer: findings before and after the loop, held or not, and the hours, costs and value code computed.
// Writes plan.json per buyer under <out>/<buyer>/ (TEST profiles; private, mode 600). Exit 2 when no buyer produced a plan.
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {homedir} from 'node:os';
import {decidePlan} from '../server/blueprint-plan.mjs';
import {intakeFacts} from '../server/assessment-structure.mjs';
import {planLane} from './replay/plan-lane.mjs';
import {bestDraft,evidenceFor,BUYERS,DEFAULT_BATCHES} from './replay/saved-drafts.mjs';
import {profileAnswers,profileById} from './activation/p0-quality-profiles.mjs';
import {pool} from '../server/blueprint-writer.mjs';

const argv=process.argv.slice(2),opt=(f,d)=>{const i=argv.indexOf(f);return i>=0&&argv[i+1]?argv[i+1]:d;};
const base=join(homedir(),'Work/wkys-test-blueprints/2026-12-05'),today=new Date().toISOString().slice(0,10);
const out=opt('--out',join(base,'replays',today+'-plan')),buyers=opt('--buyers',BUYERS.join(',')).split(',');
const lane=planLane({});
const count=f=>{const by={};for(const x of f)by[x.check]=(by[x.check]||0)+1;return Object.entries(by).map(([k,v])=>k+' '+v).join(', ')||'none';};
let made=0;
await pool(buyers,4,async buyer=>{
 const answers=profileAnswers(profileById(buyer)),draft=bestDraft(join(base,'attempts'),DEFAULT_BATCHES,buyer,answers);
 const evidence=draft?(await evidenceFor(draft.dir,answers)).orders[0]:[];
 const dir=join(out,buyer);mkdirSync(dir,{recursive:true,mode:0o700});
 try{
  const r=await decidePlan(lane,answers,evidence,{today,input:JSON.stringify({answers:intakeFacts(answers)})});made++;
  writeFileSync(join(dir,'plan.json'),JSON.stringify(r,null,1)+'\n',{mode:0o600});
  const t=r.computed.totals;
  console.log(`${buyer} rounds ${r.rounds.map(f=>f.length).join('>')} | before: ${count(r.rounds[0])} | after: ${count(r.findings)}${r.held?' | HELD':''} | ${r.plan.workflows.length} workflows, net ${t.net_hours_week} h/wk, setup ${t.setup_hours} h = USD ${t.setup_usd}, monthly ${t.recurring_usd_month==null?'unknown':'USD '+t.recurring_usd_month}, capacity USD ${t.capacity_usd_month}/mo, cash USD ${t.cash_usd_month}/mo, payback ${t.payback_months??'n/a'} mo`);
 }catch(e){writeFileSync(join(dir,'error.txt'),String(e?.stack||e),{mode:0o600});console.log(`${buyer} STOP ${e?.code||''} ${String(e?.message||e).slice(0,200)}`);}
});
console.log(`PLAN STAGE ${made}/${buyers.length} planned, $0 plan lane; results in ${out}`);
if(!made){console.log('NAMED STOP PLAN_STAGE_NOTHING: no buyer produced a plan');process.exit(2);}
