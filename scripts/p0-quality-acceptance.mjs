#!/usr/bin/env node
// Offline review preparation and aggregation; never calls providers or mutates a database.
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {rubric,inspectActualReceipt,reviewTemplate,verifySuite} from './activation/p0-quality-rubric.mjs';
import {releaseProfiles} from './activation/p0-quality-profiles.mjs';
const [mode,...args]=process.argv.slice(2);
const emit=v=>console.log(JSON.stringify(v,null,2));
try{
 if(mode==='--plan'&&!args.length){emit({profiles:releaseProfiles.map(p=>({id:p.id,buyer:p.buyer,company:p.company})),rubric,prepare:'node scripts/p0-quality-acceptance.mjs --prepare RECEIPT SOURCE_SHA REVIEW_JSON',verify:'node scripts/p0-quality-acceptance.mjs --verify SOURCE_SHA APPROVED_SUITE_MICROUSD RECEIPTS_DIR REVIEWS_DIR OUTPUT_JSON',pass:'All five actual provider runs; each criterion 2/2; no critical findings; budgets satisfied.'});}
 else if(mode==='--prepare'&&args.length===3){const proof=inspectActualReceipt(args[0],args[1]);writeFileSync(args[2],JSON.stringify(reviewTemplate(proof),null,2)+'\n',{flag:'wx',mode:0o600});emit({profileId:proof.profileId,checks:proof.checks,review:args[2],status:'awaiting independent rubric assessment'});}
 else if(mode==='--verify'&&args.length===5){const [sha,cap,receipts,reviews,out]=args;if(!/^[1-9]\d{0,9}$/.test(cap))throw Error('Provide approved total suite cap in microUSD');const inputs=readdirSync(receipts).filter(f=>/^payment-[a-f0-9]{24}\.json$/.test(f));const proofs=inputs.map(f=>inspectActualReceipt(resolve(receipts,f),sha));const scores=readdirSync(reviews).filter(f=>f.endsWith('.json')).map(f=>JSON.parse(readFileSync(resolve(reviews,f),'utf8')));const result=verifySuite(proofs,scores,Number(cap));writeFileSync(out,JSON.stringify(result,null,2)+'\n',{flag:'wx',mode:0o600});emit(result);if(!result.passed)process.exitCode=1;}
 else throw Error('Use --plan, --prepare RECEIPT SOURCE_SHA REVIEW_JSON or --verify SOURCE_SHA APPROVED_SUITE_MICROUSD RECEIPTS_DIR REVIEWS_DIR OUTPUT_JSON');
}catch(e){console.error('Quality acceptance failed: '+e.message);process.exitCode=1;}
