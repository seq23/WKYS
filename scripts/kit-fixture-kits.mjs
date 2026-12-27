// The kits of every TEST buyer type (scripts/fixtures/intake-v2/*-v2.json), built the way the download route builds
// them (publicationExport, then handoffZip with its tree check) over the made-up plan of that buyer's own answers.
// No model call. Used by the kit guards, so a fault only one buyer's answers open is still seen. A buyer who bought a
// business and a personal plan gets both kits.
import {readdirSync} from 'node:fs';
import {handoffZip} from '../server/handoff-zip.mjs';
import {renderStructure} from '../server/assessment-structure.mjs';
import {attachFinancialModel,financialInputSnapshot,withPlanFromSections} from '../server/assessment-financial.mjs';
import {calculateFinancialModel} from '../assets/assessment-financial.js';
import {publicationExport} from '../server/assessment-exports.mjs';
import {hash} from '../server/commercial.mjs';
import {isCombined} from '../server/blueprint-lanes.mjs';
import {structureFixtureV3} from './assessment-structure-fixture.mjs';
import {intakeAnswers} from './free-run-v7.mjs';

export const BUYER_FIXTURES=readdirSync(new URL('./fixtures/intake-v2/',import.meta.url)).filter(f=>f.endsWith('-v2.json')).map(f=>f.slice(0,-'-v2.json'.length)).sort();

// An order placed before the three agent questions: no server stamp and none of the new answers.
export function asOldOrder(answers){
 const {agent_quiz,agent_for,agent_when,agent_choice,...rest}=answers;
 if(!rest.v2)return rest;
 const {agent_for:a,agent_when:b,agent_choice:c,...v2}=rest.v2;
 return {...rest,v2};
}
export async function fixtureKits(buyer,{change=doc=>doc,n=3,decisions=undefined,amend=answers=>answers}={}){
 const answers=amend(intakeAnswers(buyer)),built=structureFixtureV3(answers,{n});
 // A combined buyer's plan has both lanes: the plan marks a personal workflow by its hours.
 if(isCombined(answers)){const last=built.sections['Prioritized opportunities'].at(-1);last.hours_week=`${Number.parseFloat(last.hours_week)||1} personal`;}
 const doc=change(built);
 const report=attachFinancialModel(renderStructure(doc),answers,{draft:true}),sha=await hash(report),money=withPlanFromSections(answers,doc.sections);
 const pub={report,report_sha256:sha,published_at:'2026-12-06T00:00:00Z',proposal:'',export_json:{version:1,report_sha256:sha,sections:doc.sections,financial_model:calculateFinancialModel(money),financial_inputs:financialInputSnapshot(money),evidence:[]}};
 const approved=await publicationExport(pub,answers),kits=[];
 for(const lane of isCombined(answers)?['business','personal']:['']){
  const zip=await handoffZip(approved,answers,{preparedFor:String(answers.v2?.c2||''),...(decisions?{decisions}:{}),...(lane?{lane}:{})});
  kits.push({lane,name:zip.name,files:zip.files});
 }
 return {answers,doc,approved,kits};
}
