// Throwaway: make one mutation, run one check, and pass only when it ends the expected way.
import {readFileSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';

const LAUNCH='supabase/launch-smoke.sql',WL='supabase/white-label-smoke.sql',SEED='scripts/db-smoke/seed-like-live.sql';
const RUN='scripts/activation/shared-wkys.mjs',LIST='scripts/activation/acceptance-inventory.mjs';
const ROLE="delete from public.spry_ai_model_roles where role='independent_review';\n";
const CODE="update public.spry_commercial_settings set p4_private_code_required=false where id;\n";
const NO_OWNER=[
 [SEED,"insert into public.spry_founders(user_id) values('5eed0000-0000-4000-8000-000000000001');\n",''],
 [SEED,"insert into public.spry_blueprint_owners(user_id) values('5eed0000-0000-4000-8000-000000000001');\n",''],
 [SEED,"\n  or not exists(select 1 from public.spry_blueprint_owners where user_id='5eed0000-0000-4000-8000-000000000001')",''],
];
const SEED_CODE_OFF=[
 [SEED,"p4_private_code_required=true where id;","p4_private_code_required=false where id;"],
 [SEED,"not coalesce((select p4_private_code_required","coalesce((select p4_private_code_required"],
];
// id: [kind, [[file, find, replace]...], expected: 'green' or a text the red output must hold]
const M={
 'db-control':['db',[],'green'],
 'db-unfixed':['db',[[LAUNCH,ROLE,''],[LAUNCH,CODE,''],[WL,CODE,'']],'Isolated acceptance stopped at launch-smoke.sql'],
 'db-no-role-delete':['db',[[LAUNCH,ROLE,'']],'Isolated acceptance stopped at launch-smoke.sql'],
 'db-no-launch-code-off':['db',[[LAUNCH,CODE,'']],'Isolated acceptance stopped at launch-smoke.sql'],
 'db-no-white-label-code-off':['db',[[WL,CODE,'']],'Isolated acceptance stopped at white-label-smoke.sql'],
 'db-seed-does-nothing':['db',[[SEED,"p4_private_code_required=true where id;","p4_private_code_required=false where id;"]],'SEED_NOT_APPLIED'],
 'cause-code-required-without-live-owner':['db',[[LAUNCH,CODE,''],...NO_OWNER],'owner authorization required'],
 'cause-live-owner-without-code-required':['db',[[LAUNCH,CODE,''],[WL,CODE,''],...SEED_CODE_OFF],'green'],
 'js-control':['js',[],'green'],
 'js-error-body-dropped':['js',[[RUN,"{body:await r.text().catch(()=>'')}","{}"]],'launch-smoke.sql'],
 'js-email-not-redacted':['js',[[RUN,".replace(/[^\\s\"'(<]+@[^\\s\"')>]+/g,'[email]')",""]],'[email]'],
 'js-key-not-redacted':['js',[[RUN,".replace(/(?=[A-Za-z0-9_-]*\\d)[A-Za-z0-9_-]{40,}/g,'[long value]')",""]],'[long value]'],
 'js-every-line-printed':['js',[[RUN,".trim().split('\\n')[0]",".trim()"]],'owner authorization required'],
 'js-message-hidden':['js',[[RUN,"/^[A-Z0-9_]+$|^DB_SMOKE_FAILED /","/^[A-Z0-9_]+$/"]],'UNEXPECTED_ERROR'],
 'js-list-drifts':['js',[[LIST,"'white-label-smoke.sql','assessment-job-recovery-smoke.sql'","'assessment-job-recovery-smoke.sql'"]],'white-label-smoke.sql'],
};
const id=process.argv[2];
if(id==='--ids'){console.log(Object.keys(M).join(' '));process.exit(0);}
const [kind,edits,expected]=M[id];
for(const [file,find,replace] of edits){
 const text=readFileSync(file,'utf8'),count=text.split(find).length-1;
 if(count<1){console.log('MUTATION_NOT_APPLIED '+file+' '+find);process.exit(1);}
 // Only the lines this PR added are removed: in the launch and white-label fixtures each appears once.
 if(count>1){console.log('MUTATION_NOT_UNIQUE '+count+' '+file+' '+find);process.exit(1);}
 writeFileSync(file,text.replace(find,()=>replace));
}
const args=kind==='db'?['scripts/stage-a-db-acceptance.mjs','--configured']:['scripts/release-gates-test.mjs'];
const r=spawnSync(process.execPath,args,{encoding:'utf8',maxBuffer:16*1024*1024});
const out=r.stdout+r.stderr;
const said=out.split('\n').filter(x=>/ERROR|AssertionError|Transactional database smoke|stopped at|SEED_NOT/.test(x)).slice(0,5).map(x=>x.slice(0,300)).join('\n');
console.log(id+': exit '+r.status+', passed fixtures '+(out.match(/"status":"passed"/g)||[]).length+'\n'+said);
const good=expected==='green'?r.status===0:r.status!==0&&out.includes(expected);
console.log(good?'AS_EXPECTED':'NOT_AS_EXPECTED (wanted '+expected+')');
process.exit(good?0:1);
