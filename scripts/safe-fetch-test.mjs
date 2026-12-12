// PD151 / PD83: the research fetch never reaches an internal, metadata or off-allowlist address, at any redirect hop.
import assert from 'node:assert/strict';
import {safeFetch,isBlockedAddress,isRuleHost,GROUNDING_REDIRECT_HOST,MAX_HOPS} from '../server/safe-fetch.mjs';

// Every special-purpose range is refused; plain public unicast is not.
for(const ip of ['169.254.169.254','10.0.0.1','172.16.5.4','172.31.255.255','192.168.0.1','127.0.0.1','127.8.8.8','0.0.0.0','100.64.1.1','198.18.0.1','224.0.0.1','255.255.255.255','192.0.2.1',
 '::','::1','fe80::1','fc00::1','fd00:ec2::254','::ffff:169.254.169.254','::ffff:10.0.0.1','64:ff9b::a9fe:a9fe','2002:a9fe:a9fe::1','2001:db8::1','ff02::1','not-an-ip',''])
 assert.equal(isBlockedAddress(ip),true,ip+' must be refused');
for(const ip of ['8.8.8.8','1.1.1.1','172.32.0.1','100.128.0.1','2606:4700:4700::1111','2600:1f18::1'])assert.equal(isBlockedAddress(ip),false,ip+' is public');

// The rule allowlist: government suffixes and the named code libraries only; a lookalike is not on it.
for(const h of ['www.ecfr.gov','sos.state.mn.us','law.cornell.edu','library.municode.com','ecode360.com','naic.org','www.naic.org'])assert.ok(isRuleHost(h),h);
for(const h of ['evilgov.com','gov','ecfr.gov.evil.com','notnaic.org','cornell.edu','example.com'])assert.ok(!isRuleHost(h),h);

// A fake web: each URL maps to a response; the DNS map gives each host its addresses. Every request is recorded.
function web(pages,dns){
 const requested=[],resolved=[],logs=[];
 const fetcher=async(url,init)=>{
  requested.push(url);
  assert.equal(init.redirect,'manual','redirects are never followed by the platform');
  const p=pages[url];if(!p)return new Response('nope',{status:404,headers:{'content-type':'text/plain'}});
  if(p.redirect)return new Response(null,{status:302,headers:{location:p.redirect}});
  return new Response(p.body??'ok',{status:200,headers:{'content-type':p.type||'text/html; charset=utf-8'}});
 };
 const resolve=async host=>{resolved.push(host);if(!(host in dns))return [];return dns[host];};
 return {fetcher,resolve,log:e=>logs.push(e),requested,resolved,logs};
}
const PUBLIC=['93.184.216.34'];

// 1. A model-supplied .gov URL that redirects to the metadata address is refused before any request to it.
{
 const w=web({'https://www.example-state.gov/rule':{redirect:'http://169.254.169.254/latest/meta-data/'}},{'www.example-state.gov':PUBLIC});
 const r=await safeFetch('https://www.example-state.gov/rule',w);
 assert.equal(r.ok,false);
 assert.ok(['not_https','ip_literal'].includes(r.reason),r.reason);
 assert.ok(!w.requested.some(u=>u.includes('169.254')),'the metadata address is never requested');
 assert.equal(w.logs.at(-1).event,'SAFE_FETCH_REFUSED','the refusal is logged');
}
// 1b. Same over https and in decimal form: still an IP literal, still refused.
for(const loc of ['https://169.254.169.254/latest/meta-data/','https://2852039166/','https://[::ffff:a9fe:a9fe]/','https://[fd00:ec2::254]/']){
 const w=web({'https://www.example-state.gov/rule':{redirect:loc}},{'www.example-state.gov':PUBLIC});
 const r=await safeFetch('https://www.example-state.gov/rule',w);
 assert.equal(r.ok,false,loc);assert.equal(r.reason,'ip_literal',loc);
 assert.equal(w.requested.length,1,'only the first, allowed hop was requested: '+loc);
}
// 2. An allowlisted name that RESOLVES to a private or link-local address is refused at that hop (DNS rebinding).
for(const addrs of [['169.254.169.254'],['10.0.0.7'],['93.184.216.34','127.0.0.1'],['fe80::1']]){
 const w=web({'https://www.example-state.gov/rule':{redirect:'https://records.county.us/x'},'https://records.county.us/x':{body:'secret'}},{'www.example-state.gov':PUBLIC,'records.county.us':addrs});
 const r=await safeFetch('https://www.example-state.gov/rule',w);
 assert.equal(r.ok,false);assert.equal(r.reason,'private_address');
 assert.deepEqual(w.requested,['https://www.example-state.gov/rule'],'the private hop is resolved, never requested');
 assert.deepEqual(w.resolved,['www.example-state.gov','records.county.us'],'every hop is resolved');
}
// 3. A redirect to a host off the allowlist is refused (strict mode) and never requested.
{
 const w=web({'https://www.example-state.gov/a':{redirect:'https://attacker.example.net/b'}},{'www.example-state.gov':PUBLIC,'attacker.example.net':PUBLIC});
 const r=await safeFetch('https://www.example-state.gov/a',w);
 assert.equal(r.ok,false);assert.equal(r.reason,'host_not_allowed');
 assert.ok(!w.requested.includes('https://attacker.example.net/b'));
}
// 4. The grounding redirect host is allowed only as the first hop; resolve-only mode returns the foreign URL unrequested.
{
 const g='https://'+GROUNDING_REDIRECT_HOST+'/grounding-api-redirect/abc';
 const w=web({[g]:{redirect:'https://www.vendor-site.com/pricing'}},{[GROUNDING_REDIRECT_HOST]:['142.250.1.1']});
 const r=await safeFetch(g,{...w,firstHop:h=>h===GROUNDING_REDIRECT_HOST,stopAtForeign:true});
 assert.deepEqual({ok:r.ok,final_url:r.final_url,fetched:r.fetched},{ok:true,final_url:'https://www.vendor-site.com/pricing',fetched:false});
 assert.deepEqual(w.requested,[g],'the vendor page is never requested in resolve-only mode');
 // A later hop on the grounding host is not allowed (it is first-hop only).
 const w2=web({'https://www.example-state.gov/a':{redirect:g}},{'www.example-state.gov':PUBLIC,[GROUNDING_REDIRECT_HOST]:['142.250.1.1']});
 const r2=await safeFetch('https://www.example-state.gov/a',{...w2,firstHop:h=>h===GROUNDING_REDIRECT_HOST});
 assert.equal(r2.reason,'host_not_allowed');
 // The grounding host answering 200 instead of redirecting is refused in resolve-only mode (nothing read from it).
 const w3=web({[g]:{body:'<html>'}},{[GROUNDING_REDIRECT_HOST]:['142.250.1.1']});
 assert.equal((await safeFetch(g,{...w3,firstHop:h=>h===GROUNDING_REDIRECT_HOST,stopAtForeign:true})).reason,'no_redirect_from_resolver');
}
// 5. Hop limit, non-https, userinfo, port, unresolved names, non-text bodies and oversize bodies are refused.
{
 const pages={};for(let i=0;i<=MAX_HOPS+1;i++)pages['https://a.gov/'+i]={redirect:'https://a.gov/'+(i+1)};
 assert.equal((await safeFetch('https://a.gov/0',web(pages,{'a.gov':PUBLIC}))).reason,'too_many_hops');
 const w=web({},{});
 assert.equal((await safeFetch('http://a.gov/x',w)).reason,'not_https');
 assert.equal((await safeFetch('https://user:pw@a.gov/x',w)).reason,'userinfo');
 assert.equal((await safeFetch('https://a.gov:8443/x',w)).reason,'port');
 assert.equal((await safeFetch('https://a.gov/x',w)).reason,'dns_unresolved');
 assert.equal((await safeFetch('https://intranet.local/x',w)).reason,'internal_name');
 assert.equal((await safeFetch('https://a.gov/x',{...w,resolve:async()=>{throw new Error('down');}})).reason,'dns_failed','a DNS outage refuses, never passes');
 assert.equal((await safeFetch('https://a.gov/p',web({'https://a.gov/p':{body:'%PDF',type:'application/pdf'}},{'a.gov':PUBLIC}))).reason,'not_text');
 assert.equal((await safeFetch('https://a.gov/big',{...web({'https://a.gov/big':{body:'x'.repeat(2000)}},{'a.gov':PUBLIC}),maxBytes:1000})).reason,'too_large');
 assert.equal((await safeFetch('https://a.gov/x',{...web({},{'a.gov':PUBLIC}),fetcher:async()=>{throw new Error('net');}})).reason,'fetch_failed','a network failure refuses');
}
// 6. The happy path: an allowlisted page over allowlisted hops is read as text, with its final URL.
{
 const w=web({'https://www.a.gov/r':{redirect:'/rules/bail'},'https://www.a.gov/rules/bail':{body:'<p>Commercial bail is not permitted.</p>'}},{'www.a.gov':PUBLIC});
 const r=await safeFetch('https://www.a.gov/r',w);
 assert.deepEqual({ok:r.ok,final_url:r.final_url,hops:r.hops},{ok:true,final_url:'https://www.a.gov/rules/bail',hops:1});
 assert.match(r.text,/not permitted/);
}
console.log('Safe fetch: every hop allowlisted and resolved; private, link-local, metadata and IP-literal hosts refused and logged');
