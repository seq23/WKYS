// Reads `supabase status -o env` on stdin and prints the shell exports the acceptance harness needs.
// (Was an inline `node -e` inside "$(...)": bash brace-expanded the code, so it never ran on the Mac.)
let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{
 const v=Object.fromEntries(d.split('\n').map(l=>l.match(/^([A-Z_]+)="?([^"]*)"?$/)).filter(Boolean).map(m=>[m[1],m[2]]));
 const mail=v.MAILPIT_URL||v.INBUCKET_URL;
 for(const x of [v.API_URL,v.ANON_KEY,v.SERVICE_ROLE_KEY,mail,v.DB_URL])if(!x){console.error('supabase status is missing a value');process.exit(1);}
 const q=s=>"'"+s.replace(/'/g,"'\\''")+"'";const local=s=>s.replace('localhost','127.0.0.1');
 console.log('export WKYS_ACCEPTANCE_API_URL='+q(local(v.API_URL))+' WKYS_ACCEPTANCE_PUBLISHABLE_KEY='+q(v.ANON_KEY)+' WKYS_ACCEPTANCE_SERVICE_KEY='+q(v.SERVICE_ROLE_KEY)+' WKYS_ACCEPTANCE_MAILPIT_URL='+q(local(mail)));
});
