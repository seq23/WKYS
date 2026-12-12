// The buyer-email templates after supabase/email-claims-v7.sql (PD101, 12 Dec 2026): its guarded
// replace(col,'old','new') swaps, parsed in order, so tests can read what a template says once it has run.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
const root = new URL('..', import.meta.url).pathname;
export const sqlLit=s=>s.replace(/''/g,"'");
export function emailSwaps(base=root){
  const sql=readFileSync(join(base,'supabase','email-claims-v7.sql'),'utf8');
  return [...sql.matchAll(/replace\((?:body|subject|replace\(body,'(?:[^']|'')*','(?:[^']|'')*'\)),'((?:[^']|'')*)','((?:[^']|'')*)'\)/g)].map(m=>[sqlLit(m[1]),sqlLit(m[2])])
    .concat([...sql.matchAll(/replace\(replace\(body,'((?:[^']|'')*)','((?:[^']|'')*)'\)/g)].map(m=>[sqlLit(m[1]),sqlLit(m[2])]));
}
export const afterSwaps=(text,swaps)=>swaps.reduce((t,[a,b])=>t.split(a).join(b),text);
