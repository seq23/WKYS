// A D1 stand-in on real SQLite (node:sqlite), so the budget SQL is run, not imagined.
import {DatabaseSync} from 'node:sqlite';
export function fakeD1({failWith}={}){
 const db=new DatabaseSync(':memory:');
 const wrap=sql=>{
  const run=args=>{if(failWith)throw new Error(failWith);return db.prepare(sql);};
  const make=args=>({
   bind:(...a)=>make(a),
   async run(){const s=run();s.run(...args);return {success:true};},
   async first(){const s=run();return s.get(...args)??null;},
   async all(){const s=run();return {results:s.all(...args)};}
  });
  return make([]);
 };
 return {prepare:wrap,raw:db};
}
