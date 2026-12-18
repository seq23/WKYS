// Your private dashboard Worker. Every request, page files included, must carry a valid Cloudflare Access login token
// (the Cf-Access-Jwt-Assertion header Access adds), checked against your team's public keys with the jose library, as
// Cloudflare's own guide does. Missing settings, a missing token or a bad token get nothing (403), never the page.
// Settings (Settings -> Variables and Secrets): TEAM_DOMAIN = https://<your-team>.cloudflareaccess.com,
// POLICY_AUD = your Access application's AUD tag.
import {jwtVerify,createRemoteJWKSet} from 'jose';

const keySets=new Map();
async function allowed(request,env){
  const token=request.headers.get('cf-access-jwt-assertion');
  if(!token||!env.TEAM_DOMAIN||!env.POLICY_AUD)return false;
  const team=String(env.TEAM_DOMAIN).replace(/\/+$/,'');
  if(!keySets.has(team))keySets.set(team,createRemoteJWKSet(new URL(team+'/cdn-cgi/access/certs')));
  try{await jwtVerify(token,keySets.get(team),{issuer:team,audience:env.POLICY_AUD});return true;}
  catch{return false;}
}
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store'}});
// Totals are numbers with their source: a name (up to 80 characters), a finite number, and where the number came from
// (up to 120 characters), at most 40 of them. No number without its source: a total with no source refuses the whole post.
function cleanTotals(x,sources){
  if(!x||typeof x!=='object'||Array.isArray(x)||!sources||typeof sources!=='object'||Array.isArray(sources))return null;
  const totals={},from={};let n=0;
  for(const [k,v] of Object.entries(x)){
    const s=typeof sources[k]==='string'?sources[k].trim():'';
    if(++n>40||typeof k!=='string'||!k.trim()||k.length>80||typeof v!=='number'||!Number.isFinite(v)||!s||s.length>120)return null;
    totals[k.trim()]=v;from[k.trim()]=s;
  }
  return n?{totals,sources:from}:null;
}
// A stored day is {"name":{"value":number,"source":"text"}}; a day written before sources were required is {"name":number}
// and comes back with no source, so the page leaves that number out.
function readDay(text){
  const t=JSON.parse(text),totals={},sources={};
  for(const [k,v] of Object.entries(t||{})){if(v&&typeof v==='object'){totals[k]=v.value;if(v.source)sources[k]=v.source;}else totals[k]=v;}
  return {totals,sources};
}

export default {
  async fetch(request,env){
    if(!(await allowed(request,env)))return new Response('Sign in through your dashboard address.',{status:403,headers:{'Cache-Control':'no-store'}});
    const url=new URL(request.url);
    if(url.pathname==='/api/totals'&&request.method==='GET'){
      const latest=await env.LATEST.get('latest','json');
      const {results}=await env.DB.prepare('select day,totals from daily order by day desc limit 14').all();
      return json({latest,days:(results||[]).map(r=>({day:r.day,...readDay(r.totals)}))});
    }
    // Your morning-email script or flow posts today's totals here with an Access service token, each with its source.
    if(url.pathname==='/api/totals'&&request.method==='POST'){
      let body=null;try{body=await request.json();}catch{}
      const clean=cleanTotals(body?.totals,body?.sources);
      if(!clean)return json({error:'Send {"totals":{"name":number},"sources":{"name":"where the number came from"}} with up to 40 numbers, each with its source.'},400);
      await env.LATEST.put('latest',JSON.stringify({...clean,at:new Date().toISOString()}));
      return json({ok:true});
    }
    return env.ASSETS.fetch(request);
  },
  // Once a day: keep the latest totals as that day's row. No totals yet: nothing is written, and the log says so.
  async scheduled(event,env){
    const latest=await env.LATEST.get('latest','json');
    if(!latest?.totals){console.log('DASHBOARD_NO_TOTALS: nothing posted yet; no daily row written');return;}
    const day=new Date(event.scheduledTime).toISOString().slice(0,10);
    await env.DB.prepare('insert into daily(day,totals,written_at) values(?1,?2,?3) on conflict(day) do update set totals=excluded.totals,written_at=excluded.written_at')
      .bind(day,JSON.stringify(Object.fromEntries(Object.entries(latest.totals).map(([k,v])=>[k,{value:v,source:latest.sources?.[k]||''}]))),new Date().toISOString()).run();
  }
};
