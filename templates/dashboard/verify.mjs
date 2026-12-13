#!/usr/bin/env node
// Terminal mode only: the four login checks, run without a browser. Usage: node verify.mjs https://founder.example.com [https://my-dashboard.<you>.workers.dev]
// Each check must show the page and the numbers are NOT served without your Access login. Exit 0 only when all pass.
const [site,devUrl]=process.argv.slice(2);
if(!site){console.error('VERIFY_USAGE: node verify.mjs <your dashboard address> [<workers.dev address>]');process.exit(2);}
const served=async u=>{try{const r=await fetch(u,{redirect:'manual'});return {status:r.status,open:r.status===200&&!/cloudflareaccess\.com/.test(r.headers.get('location')||'')};}catch(e){return {status:'unreachable',open:false};}};
const checks=[['the page',site+'/'],['a page file',site+'/app.js'],['the numbers',site+'/api/totals']];
let failed=0;
for(const [what,u] of checks){const r=await served(u);console.log(`${r.open?'FAIL':'PASS'} ${what} without a login: ${r.status}`);if(r.open)failed++;}
if(devUrl){const r=await served(devUrl+'/');console.log(`${r.open?'FAIL':'PASS'} the workers.dev address: ${r.status}`);if(r.open)failed++;}
else{console.log('UNKNOWN the workers.dev address: not given, so not checked (pass it as the second address)');failed++;}
process.exit(failed?1:0);
