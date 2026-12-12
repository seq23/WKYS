// Regenerate the rollback-only SQL payload from the existing canonical synthetic sample.
// No provider, credentials or database needed. --check detects fixture drift.
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {financialInputSnapshot} from '../server/assessment-financial.mjs';
import {calculateFinancialModel} from '../assets/assessment-financial.js';
// The payload is a stored publication, so its model is the full stored one; the JSON download drops ROI/payback keys.
import {publicationDetails} from '../server/assessment-qa.mjs';
import assert from 'node:assert/strict';
const dir=mkdtempSync(join(tmpdir(),'wkys-launch-smoke-'));
try {
 execFileSync(process.execPath,['scripts/blueprint-sample-acceptance.mjs',dir],{stdio:'ignore'});
 const sample=JSON.parse(readFileSync(join(dir,'manufacturing/blueprint.json'),'utf8'));
 const answers=JSON.parse(readFileSync(join(dir,'manufacturing/intake.json'),'utf8'));
 assert.equal(publicationDetails(sample.report,answers,[]).report,sample.report);
 const exportData={version:1,report_sha256:sample.report_sha256,sections:sample.sections,financial_model:calculateFinancialModel(answers),financial_inputs:financialInputSnapshot(answers),evidence:[]};
 const quote=(s)=>{assert(!s.includes('$wkysfixture$'));return '$wkysfixture$'+s+'$wkysfixture$';};
 const generated=[' -- BEGIN GENERATED CANONICAL PAYLOAD',` fixture_answers:=${quote(JSON.stringify(answers))}::jsonb;`,` fixture_report:=${quote(sample.report)};`,` fixture_export:=${quote(JSON.stringify(exportData))}::jsonb;`,' -- END GENERATED CANONICAL PAYLOAD'].join('\n');
 const file='supabase/launch-smoke.sql',before=readFileSync(file,'utf8');
 const pattern=/ -- BEGIN GENERATED CANONICAL PAYLOAD[\s\S]*? -- END GENERATED CANONICAL PAYLOAD/;
 assert.match(before,pattern);const after=before.replace(pattern,()=>generated);
 if(process.argv.includes('--check'))assert.equal(before,after,'Canonical SQL payload drift');else writeFileSync(file,after);
 console.log('Canonical launch SQL payload '+(process.argv.includes('--check')?'verified':'regenerated')+'; synthetic source only.');
} finally {rmSync(dir,{recursive:true,force:true});}
