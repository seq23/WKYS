// PD151 / PD83: the only way the trade research lane reads a page from the web. Every caller is treated as lying: a
// model-supplied URL, a grounding redirect and every Location header are checked hop by hop, never only at the end.
//   - https only; no user, password or port; no IP-literal host (a decimal or hex host parses to an IP and is refused);
//   - the host must be on the allowlist at EVERY hop (the grounding redirect host only as the first hop);
//   - every hop's host is resolved (A and AAAA over DNS-over-HTTPS) and any private, loopback, link-local, metadata or
//     reserved answer refuses the fetch, as does a name that does not resolve;
//   - at most 5 hops, 10 seconds per request, body at most 2 MB, text only, nothing executed.
// A refusal is a value ({ok:false, reason}), never a throw past this module, and it is logged as one JSON line holding
// the event, the reason and the host (public source hosts only; no buyer text ever reaches this module).
//
// Why the address check is written here and not imported: this Pages project ships no runtime npm dependency, and the
// Workers runtime offers no DNS or address-range API. The classifier below covers the IANA special-purpose registries
// (RFC 6890 and its updates); scripts/safe-fetch-test.mjs pins every range it refuses.

export const MAX_HOPS=5;
export const FETCH_TIMEOUT_MS=10000;
export const MAX_BODY_BYTES=2*1024*1024;
export const DOH_URL='https://cloudflare-dns.com/dns-query';
// Gemini grounding returns its sources as redirect links on this host (Gemini API docs, Grounding with Google Search,
// groundingMetadata.groundingChunks[].web.uri, read 12 Dec 2026). It is allowed only as the first hop.
export const GROUNDING_REDIRECT_HOST='vertexaisearch.cloud.google.com';
// PD42 / PD83 rule allowlist: government and official domains, the named legal-code libraries and Cornell LII.
export const RULE_HOST_SUFFIXES=Object.freeze(['.gov','.us','.mil']);
export const RULE_HOSTS=Object.freeze(['ecfr.gov','naic.org','law.cornell.edu','library.municode.com','codelibrary.amlegal.com','ecode360.com']);
const TEXT_TYPES=/^(?:text\/(?:html|plain|xml)|application\/(?:xhtml\+xml|xml))\b/i;

export function isRuleHost(host){
 const h=String(host||'').toLowerCase().replace(/\.$/,'');
 if(!h||!h.includes('.'))return false;
 return RULE_HOSTS.some(x=>h===x||h.endsWith('.'+x))||RULE_HOST_SUFFIXES.some(s=>h.endsWith(s)&&h.length>s.length);
}

// ---- address classification -------------------------------------------------------------------------------------
function v4Parts(ip){const m=/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);if(!m)return null;const p=m.slice(1).map(Number);return p.every(n=>n<=255)?p:null;}
function v4Blocked(p){
 const n=((p[0]<<24)>>>0)+(p[1]<<16)+(p[2]<<8)+p[3];
 const ranges=[['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.88.99.0',24],['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',4],['240.0.0.0',4]];
 return ranges.some(([base,bits])=>{const b=v4Parts(base);const bn=((b[0]<<24)>>>0)+(b[1]<<16)+(b[2]<<8)+b[3];const mask=bits===0?0:(~0<<(32-bits))>>>0;return ((n&mask)>>>0)===((bn&mask)>>>0);});
}
function v6Words(ip){
 let s=String(ip).toLowerCase().replace(/^\[|\]$/g,'').split('%')[0];
 // A dotted IPv4 tail (::ffff:1.2.3.4) becomes its two hex words before parsing.
 const v4=/(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/.exec(s);
 if(v4){const p=v4Parts(v4[1]);if(!p)return null;s=s.slice(0,-v4[1].length)+((p[0]<<8)+p[1]).toString(16)+':'+((p[2]<<8)+p[3]).toString(16);}
 const halves=s.split('::');if(halves.length>2)return null;
 const parse=x=>x?x.split(':').map(h=>/^[0-9a-f]{1,4}$/.test(h)?parseInt(h,16):NaN):[];
 const head=parse(halves[0]),rest=halves.length===2?parse(halves[1]):[];
 const fill=8-head.length-rest.length;
 if(halves.length===1?fill!==0:fill<1)return null;
 const w=[...head,...Array(halves.length===2?fill:0).fill(0),...rest];
 return w.length===8&&w.every(x=>Number.isInteger(x))?w:null;
}
/** True when the address must never be fetched: anything that is not plain public unicast. Unparseable = blocked. */
export function isBlockedAddress(ip){
 const s=String(ip||'').trim();
 const p4=v4Parts(s);if(p4)return v4Blocked(p4);
 const w=v6Words(s);if(!w)return true;
 const embedded=(a,b)=>v4Blocked([a>>8,a&255,b>>8,b&255]);
 if(w.every(x=>x===0))return true;                                   // :: unspecified
 if(w.slice(0,7).every(x=>x===0)&&w[7]===1)return true;              // ::1 loopback
 if(w.slice(0,5).every(x=>x===0)&&w[5]===0xffff)return embedded(w[6],w[7]); // ::ffff:a.b.c.d mapped
 // Only 2000::/3 is global unicast: this alone refuses unique local fc00::/7, link-local fe80::/10, multicast ff00::/8,
 // NAT64 64:ff9b::/96, the discard prefix and every other v4-embedding form; inside it, three blocks are carved out.
 if((w[0]&0xe000)!==0x2000)return true;
 if(w[0]===0x2001&&w[1]===0x0db8)return true;                        // 2001:db8::/32 documentation
 if(w[0]===0x2001&&w[1]<0x0200)return true;                          // 2001::/23 IETF protocol (Teredo, ORCHID...)
 if(w[0]===0x2002)return true;                                       // 2002::/16 6to4 (embeds any v4)
 return false;
}
export const isIpLiteral=host=>{const h=String(host||'').replace(/^\[|\]$/g,'');return !!v4Parts(h)||h.includes(':');};

// ---- DNS ----------------------------------------------------------------------------------------------------------
/** Resolves A and AAAA over DNS-over-HTTPS (Cloudflare 1.1.1.1 JSON API). Returns the address list; [] = unresolved. */
export async function dohResolve(host,fetcher=globalThis.fetch){
 const out=[];
 for(const type of ['A','AAAA']){
  const r=await fetcher(DOH_URL+'?name='+encodeURIComponent(host)+'&type='+type,{headers:{accept:'application/dns-json'},redirect:'error',signal:AbortSignal.timeout(FETCH_TIMEOUT_MS)});
  if(!r.ok)throw new Error('DNS_LOOKUP_FAILED');
  const j=await r.json();
  if(j?.Status!==0&&j?.Status!==3)throw new Error('DNS_LOOKUP_FAILED');
  for(const a of Array.isArray(j?.Answer)?j.Answer:[])if((a.type===1||a.type===28)&&typeof a.data==='string')out.push(a.data);
 }
 return out;
}

export function defaultLog(entry){try{console.log(JSON.stringify({at:new Date().toISOString(),...entry}));}catch{}}

function checkUrl(raw){
 let u;
 try{u=new URL(raw);}catch{return {reason:'bad_url'};}
 if(u.protocol!=='https:')return {reason:'not_https'};
 if(u.username||u.password)return {reason:'userinfo'};
 if(u.port)return {reason:'port'};
 const host=u.hostname.toLowerCase();
 if(isIpLiteral(host))return {reason:'ip_literal'};
 if(!host.includes('.')||/(?:^|\.)(?:localhost|local|internal|lan|home|arpa|test|invalid|example|onion)$/i.test(host))return {reason:'internal_name'};
 return {u,host};
}

async function readText(res,maxBytes){
 const type=res.headers.get('content-type')||'';
 if(!TEXT_TYPES.test(type))return {reason:'not_text'};
 const len=Number(res.headers.get('content-length'));
 if(Number.isFinite(len)&&len>maxBytes)return {reason:'too_large'};
 if(!res.body)return {text:await res.text()};
 const reader=res.body.getReader();const chunks=[];let size=0;
 for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>maxBytes){try{await reader.cancel();}catch{}return {reason:'too_large'};}chunks.push(value);}
 const all=new Uint8Array(size);let o=0;for(const c of chunks){all.set(c,o);o+=c.byteLength;}
 return {text:new TextDecoder('utf-8',{fatal:false}).decode(all)};
}

/**
 * Fetches `url` under the PD151 rules. Options:
 *   allow(host)      the allowlist every hop must pass (default: the rule allowlist);
 *   firstHop(host)   an extra host allowed only as the first hop (the grounding redirect host);
 *   stopAtForeign    resolve-only mode: when a redirect points to a host not on `allow`, return that URL as the final
 *                    URL without requesting it ({fetched:false}); nothing outside the allowlist is ever requested;
 *   fetcher, resolve, log, maxHops, timeoutMs, maxBytes (tests inject stubs).
 * Returns {ok:true, final_url, text?, fetched, hops} or {ok:false, reason, host}.
 */
export async function safeFetch(url,{allow=isRuleHost,firstHop=null,stopAtForeign=false,fetcher=globalThis.fetch,resolve=h=>dohResolve(h,fetcher),log=defaultLog,maxHops=MAX_HOPS,timeoutMs=FETCH_TIMEOUT_MS,maxBytes=MAX_BODY_BYTES}={}){
 const refuse=(reason,host='')=>{log({event:'SAFE_FETCH_REFUSED',reason,host});return {ok:false,reason,host};};
 let current=String(url||'');
 for(let hop=0;hop<=maxHops;hop++){
  const c=checkUrl(current);
  if(c.reason)return refuse(c.reason,hop===0?'':String(current).slice(0,200));
  const allowed=allow(c.host)||(hop===0&&typeof firstHop==='function'&&firstHop(c.host));
  if(!allowed){
   if(stopAtForeign&&hop>0)return {ok:true,final_url:c.u.href,fetched:false,hops:hop};
   return refuse('host_not_allowed',c.host);
  }
  let addrs;
  try{addrs=await resolve(c.host);}catch{return refuse('dns_failed',c.host);}
  if(!Array.isArray(addrs)||!addrs.length)return refuse('dns_unresolved',c.host);
  if(addrs.some(isBlockedAddress))return refuse('private_address',c.host);
  let res;
  try{res=await fetcher(c.u.href,{method:'GET',redirect:'manual',headers:{accept:'text/html,text/plain;q=0.9'},signal:AbortSignal.timeout(timeoutMs)});}
  catch{return refuse('fetch_failed',c.host);}
  if(res.status>=300&&res.status<400){
   const loc=res.headers.get('location');
   if(!loc)return refuse('redirect_without_location',c.host);
   try{current=new URL(loc,c.u).href;}catch{return refuse('bad_redirect',c.host);}
   continue;
  }
  if(!res.ok)return refuse('http_'+res.status,c.host);
  if(stopAtForeign&&hop===0&&!allow(c.host))return refuse('no_redirect_from_resolver',c.host);
  const body=await readText(res,maxBytes);
  if(body.reason)return refuse(body.reason,c.host);
  log({event:'SAFE_FETCH_OK',host:c.host,hops:hop});
  return {ok:true,final_url:c.u.href,text:body.text,fetched:true,hops:hop};
 }
 return refuse('too_many_hops');
}
