import {privateCodeOptions,privateCodeAuth} from '../../../server/private-code-auth.mjs';
import {backendAllowed,publicKeyAllowed,isLocalAcceptance,acceptanceEmail} from '../../../server/checkout-mode.mjs';
import {boundedText,HttpError} from '../../../server/funnel.mjs';
// Same-origin gateway. Supabase RLS is the authorization boundary; no privileged key.
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function onRequest({request,env,params}) {
  const path=Array.isArray(params.path)?params.path.join('/'):params.path;
  const method=request.method;
  if(isLocalAcceptance(env)&&(new URL(request.url).origin!==env.WKYS_ACCEPTANCE_ORIGIN||!['login','logout','clients','dashboard'].includes(path)))return json({error:'Unavailable in isolated checkout acceptance'},404);
  if(!['GET','POST'].includes(method))return json({error:'Method not allowed'},405);
  if(method==='POST' && request.headers.get('Origin')!==new URL(request.url).origin)return json({error:'Invalid origin'},403);
  const base=env.SPRY_SUPABASE_URL?.replace(/\/$/,''); const key=env.SPRY_SUPABASE_PUBLISHABLE_KEY;
  if(!backendAllowed(env,base)||!publicKeyAllowed(env,key))return json({error:'Portal setup is incomplete. Contact your SPRY concierge.'},503);
  const token=request.headers.get('Authorization');
  const headers={apikey:key,'Content-Type':'application/json'};
  if(token && /^Bearer [A-Za-z0-9._-]+$/.test(token))headers.Authorization=token;
  async function upstream(route,opts={}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    let res;
    try {
      res = await fetch(base + route, {
        ...opts,
        headers: {...headers, ...opts.headers},
        redirect: 'manual',
        signal: controller.signal
      });
    } catch (error) {
      console.error('SPRY upstream transport failure', {
        stage: route.split('?')[0],
        type: error?.name || 'Error'
      });
      throw new Error('SPRY_TRANSPORT_FAILURE');
    } finally {
      clearTimeout(timeout);
    }
    if (res.status >= 300 && res.status < 400) {
      throw new Error('SPRY_UPSTREAM_REDIRECT');
    }
    const raw=await res.text(); let data; try{data=JSON.parse(raw)}catch{data=null}
    return {res,data};
  }
  async function body(){const raw=await boundedText(request,60000);let b;try{b=JSON.parse(raw);}catch{throw new HttpError(400,'Invalid body.');}if(!b||typeof b!=='object'||Array.isArray(b))throw new HttpError(400,'Invalid body.');return b;}
  try {
    if(path==='code/options'&&method==='GET')return json(await privateCodeOptions(env));
    if(['code/send','code/verify'].includes(path)&&method==='POST')return json(await privateCodeAuth({request,env,body,upstream,path}));
    if(path==='login'&&method==='POST'){
      const {email,password}=await body();
      if(!acceptanceEmail(env,email))return json({error:'Isolated account scope mismatch'},403);
      if(typeof email!=='string'||email.length>254||!email.includes('@')||typeof password!=='string'||!password||password.length>256)return json({error:'Enter your email and password.'},400);
      const {res,data}=await upstream('/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email:email.trim(),password})});
      if(!res.ok||!data?.access_token)return json({error:res.status===429?'Too many sign-in attempts. Please wait 5 minutes and try again.':'Sign-in failed. Check your credentials or contact SPRY.'},res.status===429?429:401);
      return json({access_token:data.access_token,expires_in:data.expires_in});
    }
    if(!headers.Authorization)return json({error:'Sign in required.'},401);
    const user=await upstream('/auth/v1/user');
    if(!user.res.ok||!user.data?.id)return json({error:'Session expired. Sign in again.'},401);
    if(!acceptanceEmail(env,user.data.email))return json({error:'Isolated account scope mismatch'},403);
    if(path==='logout'&&method==='POST'){
      const out=await upstream('/auth/v1/logout?scope=local',{method:'POST'});return out.res.ok?json({ok:true}):json({error:'Session cleared locally; server logout failed.'},502);
    }
    async function rows(table,query){const result=await upstream('/rest/v1/'+table+'?'+new URLSearchParams(query));if(!result.res.ok||!Array.isArray(result.data))throw new Error('SPRY_DATA_'+table+'_'+result.res.status);return result.data;}
    if(path.startsWith('mfa/')&&env.SPRY_COMMERCIAL_ENABLED==='true'){
      const roles=await rows('spry_founders',{select:'user_id',user_id:'eq.'+user.data.id});if(!roles.length)return json({error:'Founder access required.'},403);
      if(path==='mfa/status'&&method==='GET'){
        const gate=await upstream('/rest/v1/rpc/spry_founder_session_allowed',{method:'POST',body:'{}'});
        if(!gate.res.ok||typeof gate.data!=='boolean')return json({error:'MFA status unavailable.'},502);
        return json({allowed:gate.data,factors:(user.data.factors||[]).filter(f=>f.factor_type==='totp').map(f=>({id:f.id,status:f.status}))});
      }
      if(path==='mfa/enroll'&&method==='POST'){
        if((user.data.factors||[]).some(f=>f.status==='verified'))return json({error:'Verify an existing authenticator first.'},409);
        const result=await upstream('/auth/v1/factors',{method:'POST',body:JSON.stringify({factor_type:'totp',friendly_name:'SPRY founder'})});
        if(!result.res.ok||!result.data?.id||!result.data?.totp?.secret)return json({error:'Authenticator enrollment failed.'},502);
        return json({id:result.data.id,secret:result.data.totp.secret});
      }
      if(path==='mfa/verify'&&method==='POST'){
        const b=await body();if(!uuid.test(b.factor_id||'')||!/^\d{6}$/.test(b.code||''))return json({error:'Enter a six-digit authenticator code.'},400);
        const challenge=await upstream('/auth/v1/factors/'+b.factor_id+'/challenge',{method:'POST',body:'{}'});
        if(!challenge.res.ok||!challenge.data?.id)return json({error:'Authenticator challenge failed.'},400);
        const result=await upstream('/auth/v1/factors/'+b.factor_id+'/verify',{method:'POST',body:JSON.stringify({challenge_id:challenge.data.id,code:b.code})});
        if(!result.res.ok||!result.data?.access_token)return json({error:'Authenticator verification failed.'},401);
        return json({access_token:result.data.access_token,expires_in:result.data.expires_in});
      }
      return json({error:'Unknown MFA action.'},404);
    }
    if(path.startsWith('admin/')){
      const roles=await rows('spry_founders',{select:'user_id',user_id:'eq.'+user.data.id});
      if(!roles.length)return json({error:'Founder access required.'},403);
      if(env.SPRY_COMMERCIAL_ENABLED==='true'){const gate=await upstream('/rest/v1/rpc/spry_founder_session_allowed',{method:'POST',body:'{}'});if(!gate.res.ok||gate.data!==true)return json({error:'Founder MFA required.'},403);}
      if(path==='admin/clients'&&method==='GET')return json({clients:await rows('spry_clients',{select:'*',order:'name.asc'})});
      // "Suggest a workflow" review queue (/directory). New ones first. Delete also erases the visitor's email.
      if(path==='admin/directory-suggestions'&&method==='GET')return json({suggestions:await rows('spry_directory_suggestions',{select:'id,suggestion,email,is_test,status,created_at',order:'status.desc,created_at.desc',limit:'200'})});
      if(path==='admin/directory-suggestions'&&method==='POST'){
        const b=await body();
        if(typeof b?.id!=='string'||!uuid.test(b.id)||!['done','delete'].includes(b.action))return json({error:'Unknown suggestion action.'},400);
        const result=await upstream('/rest/v1/spry_directory_suggestions?id=eq.'+b.id,{method:b.action==='done'?'PATCH':'DELETE',headers:{Prefer:'return=representation'},...(b.action==='done'?{body:JSON.stringify({status:'done'})}:{})});
        if(!result.res.ok||!Array.isArray(result.data))return json({error:'Not changed.'},502);
        if(result.data.length!==1)return json({error:'That suggestion is no longer there.'},404);
        return json({ok:true});
      }
      if(path==='admin/workspace'&&method==='GET'){
        const id=new URL(request.url).searchParams.get('client');if(!uuid.test(id||''))return json({error:'Invalid workspace.'},400);
        const clients=await rows('spry_clients',{select:'*',id:'eq.'+id});if(!clients.length)return json({error:'Workspace not found.'},404);
        const filter={client_id:'eq.'+id,select:'*',limit:'1000'};
        const [milestones,systems,guides,requests]=await Promise.all(['spry_portal_milestones','spry_systems','spry_guides','spry_portal_requests'].map(t=>rows(t,filter)));
        return json({client:clients[0],milestones,systems,guides,requests});
      }
      if(path==='admin/save'&&method==='POST'){
        const b=await body(); if(!['client','milestone','system','guide','request'].includes(b.type))return json({error:'Invalid record type.'},400); const spec={client:['spry_clients',['name','objectives','scope','phase','next_step','start_date','end_date','progress_override']],milestone:['spry_portal_milestones',['title','description','kind','status','start_date','due_date','weight','percent_complete','archived']],system:['spry_systems',['title','description','status','resource_url']],guide:['spry_guides',['title','body','version','approved']],request:['spry_portal_requests',['status','founder_response']]}[b.type];
        if(!spec||!b.values||typeof b.values!=='object'||Array.isArray(b.values)|| (b.id&&!uuid.test(b.id)) || (b.type!=='client'&&!uuid.test(b.client_id||'')) || (b.type==='request'&&!b.id))return json({error:'Invalid edit.'},400);
        const values={};for(const k of spec[1])if(Object.hasOwn(b.values,k))values[k]=b.values[k];
        if(!Object.keys(values).length)return json({error:'No changes supplied.'},400);
        if(Object.values(values).some(v=>typeof v==='string'&&v.length>10000))return json({error:'Text is too long.'},400);
        if(b.type!=='client'&&!b.id)values.client_id=b.client_id;
        const query=new URLSearchParams({select:'id',...(b.id?{id:'eq.'+b.id,...(b.type!=='client'?{client_id:'eq.'+b.client_id}:{})}:{})});
        const out=await upstream('/rest/v1/'+spec[0]+'?'+query,{method:b.id?'PATCH':'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(values)});
        if(!out.res.ok)return json({error:'Save rejected. Check dates, required fields and permissions.'},out.res.status===403?403:400);
        if(!Array.isArray(out.data)||out.data.length!==1)return json({error:'No matching record saved.'},404);
        return json({id:out.data[0].id});
      }
      return json({error:'Not found'},404);
    }
    if(path==='clients'&&method==='GET')return json({clients:await rows('spry_clients',{select:'id,name,created_at',order:'name.asc'})});
    if(path==='dashboard'&&method==='GET'){
      const id=new URL(request.url).searchParams.get('client');if(!uuid.test(id||''))return json({error:'Invalid client.'},400);
      const clients=await rows('spry_clients',{select:'id,name,created_at,start_date,end_date,objectives,scope,phase,next_step,progress_override'+(env.SPRY_FUNNEL_ENABLED==='true'?',service_tier':''),id:'eq.'+id});if(!clients.length)return json({error:'Workspace unavailable.'},404);
      const filter={client_id:'eq.'+id,limit:'1000'};
      const [systems,guides,milestones,requests]=await Promise.all([
        rows('spry_systems',{...filter,select:'id,title,status,description,resource_url',order:'created_at.asc'}),
        rows('spry_guides',{...filter,select:'id,title,body,version',approved:'eq.true',order:'title.asc'}),
        rows('spry_portal_milestones',{...filter,archived:'eq.false',select:'id,title,description,status,due_date,kind,start_date,weight,percent_complete,archived',order:'due_date.asc.nullslast,title.asc'}),
        rows('spry_portal_requests',{...filter,select:'id,subject,message,status,created_at,founder_response',order:'created_at.desc'})]);
      return json({client:clients[0],systems,guides,milestones,requests});
    }
    if(path==='requests'&&method==='POST'){
      const b=await body();const {client_id,subject,message}=b;
      if(!uuid.test(client_id||'')||typeof subject!=='string'||typeof message!=='string'||!subject.trim()||subject.trim().length>120||!message.trim()||message.trim().length>3000)return json({error:'Enter a subject (120 characters) and message (3,000 characters).'},400);
      const result=await upstream('/rest/v1/spry_portal_requests',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({client_id,user_id:user.data.id,subject:subject.trim(),message:message.trim()})});
      if(!result.res.ok)return json({error:'Request could not be saved. Verify workspace access or contact concierge.'},result.res.status===403?403:502);
      return json({ok:true},201);
    }
    return json({error:'Not found'},404);
  } catch(e) {
    if(e instanceof HttpError)return json({error:e.message},e.status);
    const message = String(e?.message || '');
    const diagnostic = /^SPRY_(TRANSPORT_FAILURE|DATA_[a-z_]+_[0-9]{3})$/.test(message)
      ? message : 'SPRY_RUNTIME_FAILURE';

    console.error('SPRY gateway error', {
      diagnostic,
      type: e?.name || 'Error'
    });

    return json({
      error: 'Unable to complete the request. Please retry or contact your concierge.',
      diagnostic
    }, 502);
  }
}
