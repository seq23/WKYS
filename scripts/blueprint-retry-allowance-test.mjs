// A retry after one transient model failure is not refused by the worst cases of calls already billed
// (supabase/blueprint-retry-allowance.sql). The behaviour is proven on PostgreSQL by
// supabase/blueprint-retry-allowance-smoke.sql (CI's rollback-fixture step); this file proves, without a database, that
// the migration applies to the functions as the migrations define them and leaves no budget check on worst cases, and
// that the paid TEST harness uses production's per-Blueprint budget.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {baseMigrations,additiveMigrations,smokeFixtures,schemaProbeSQL,GENEROUS_BUDGET} from './activation/acceptance-inventory.mjs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const migration=read('supabase/blueprint-retry-allowance.sql');
// The swaps exactly as the migration states them: ('signature', $s$old$s$, $s$new$s$).
const swaps=[...migration.matchAll(/\('(public\.[a-z_]+\([^']*\))',\s*\$s\$([\s\S]*?)\$s\$,\s*\$s\$([\s\S]*?)\$s\$\)/g)].map(([,sig,from,to])=>({sig,from,to}));
const fns=['public.spry_reserve_assessment_provider','public.spry_reserve_ai_cloudflare_fallback'];
assert.deepEqual([...new Set(swaps.map(s=>s.sig.split('(')[0]))].sort(),[...fns].sort(),'both Blueprint reservation functions are changed');
// Each function's last full definition, in the order the migrations are applied.
const order=[...baseMigrations,...additiveMigrations.map(([,f])=>f)];
const latest=name=>{let def=null;for(const f of order){const sql=read('supabase/'+f);const re=new RegExp('create (?:or replace )?function '+name.replace('.','\\.')+'\\(','g');let m;while((m=re.exec(sql))){const end=sql.indexOf('end $$;',m.index);def=sql.slice(m.index,end);}}assert.ok(def,name+' defined');return def;};
for(const name of fns){
 let def=latest(name);const mine=swaps.filter(s=>s.sig.startsWith(name+'('));
 // Every budget sum of the function (the daily window and the per-Blueprint total) is swapped, and only those.
 const sums=def.match(/coalesce\(sum\(reserved_microusd\),0\) into (?:used|life) from/g)||[];
 assert.equal(sums.length,2,name+' has a daily and a per-Blueprint budget sum');assert.equal(mine.length,2,name+' gets two swaps');
 for(const s of mine){const hits=def.split(s.from).length-1;assert.equal(hits,1,name+': the migration needs its old text exactly once');def=def.replace(s.from,s.to);}
 assert.doesNotMatch(def,/sum\(reserved_microusd\),0\) into (?:used|life) from/,name+' still budgets on worst cases');
 // Billed amounts count only for a call whose usage the provider reported; every other state keeps its worst case.
 for(const s of mine)assert.match(s.to,/sum\(case when receipt_state='received' and reported_microusd is not null then reported_microusd else reserved_microusd end\),0\) into (used|life) from$/);
}
// Applied in place and re-runnable, like blueprint-richer-limits.sql: rolled back whole when a text is missing.
assert.match(migration,/hits=0 and position\(s\.new_text in def\)>0 then continue/);assert.match(migration,/if hits<>1 then raise exception/);
assert.doesNotMatch(migration.replace(/--.*$/gm,''),/\b(update|delete|insert into public|alter table|drop (?:table|function|column|constraint))\b/i,'no row, table or grant changes');
assert.ok(additiveMigrations.some(([,f])=>f==='blueprint-retry-allowance.sql'));assert.ok(smokeFixtures.includes('blueprint-retry-allowance-smoke.sql'));
assert.match(schemaProbeSQL,/as blueprint_retry_allowance/);
// The smoke replays the failing run: before the fix the retry's first writer call is refused, after it fits, and the
// ceiling still refuses a call that would pass it.
const smoke=read('supabase/blueprint-retry-allowance-smoke.sql');
assert.match(smoke,/assessment_microusd=10000000/);assert.match(smoke,/'retry','MODEL_TRANSIENT'/);assert.match(smoke,/'uncertain',null,null/);
assert.match(smoke,/is null then raise exception 'retry after one transient failure refused/);assert.match(smoke,/is not null then raise exception 'call past the per-Blueprint ceiling reserved'/);
// The paid TEST harness budgets each Blueprint as production does (GENEROUS_BUDGET), not lower.
const harness=/WKYS_ACCEPTANCE_AI_BUDGET_MICROUSD="\$\{WKYS_ACCEPTANCE_AI_BUDGET_MICROUSD:-(\d+)\}"/.exec(read('scripts/e2e/mac-run.sh'));
assert.ok(harness,'mac-run.sh sets a default budget');assert.equal(Number(harness[1]),GENEROUS_BUDGET.blueprint,'TEST harness per-Blueprint budget equals production');
console.log('blueprint retry allowance: PASS');
