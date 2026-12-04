// Build test-only RPCs from the exact current live SQL bodies. Never part of the
// migration inventory or provider activation script. Only the guarded local runner
// applies this to an empty, disposable loopback database.
import {readFileSync} from 'node:fs';
const signature='(uuid,text,integer,text,text,text)';
function once(text,old,replacement){if(text.split(old).length!==2)throw Error('Payment SQL source changed; review isolated variant before running');return text.replace(old,replacement);}
function definition(path,name){const sql=readFileSync(new URL('../../supabase/'+path,import.meta.url),'utf8');const re=new RegExp('create(?: or replace)? function public\\.'+name+'\\([^]*?\\nend \\$\\$;','i');const match=sql.match(re);if(!match)throw Error('Missing exact payment RPC definition: '+name);return match[0];}
export function isolatedPaymentSQL(runId){
 if(!/^[a-f0-9]{24}$/.test(runId))throw Error('Invalid isolated run id');
 const live='spry_apply_checkout_event',guard='spry_apply_p0_checkout_event',test='spry_acceptance_apply_checkout_event',testGuard='spry_acceptance_apply_p0_checkout_event';
 const marker=" if not found then raise exception 'unknown order'; end if;";
 const testScope="\n if not ((o.kind='assessment' and o.amount=150000) or (o.kind='implementation' and o.amount in (850000,1000000))) or not exists(select 1 from public.spry_contacts where id=o.contact_id and email='buyer-"+runId+"@example.invalid') then raise exception 'isolated payment scope mismatch'; end if;";
 let core=definition('lean-provider-cancellation.sql',live);
 core=once(core,'public.'+live+'(','public.'+test+'(');core=once(core,'^cs_live_','^cs_test_');core=once(core,marker,marker+testScope);
 let entry=definition('p0-blueprint-activation.sql',guard);
 entry=once(entry,'public.'+guard+'(','public.'+testGuard+'(');entry=once(entry,'^cs_live_','^cs_test_');entry=once(entry,'public.'+live+'(','public.'+test+'(');entry=once(entry,marker,marker+testScope);
 return [core,entry,`revoke all on function public.${test}${signature},public.${testGuard}${signature} from public,anon,authenticated;`,`grant execute on function public.${test}${signature},public.${testGuard}${signature} to service_role;`].join('\n');
}
