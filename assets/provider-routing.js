// Private owner-only AI routing. Never put keys in URLs, page HTML, history,
// localStorage, form logs or GET responses. DOM output uses textContent only.
import {funnelRequest} from './funnel-client.js';
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);return n;};
const field=(text,control)=>{const label=el('label',text);label.append(control);return label;};
const select=(values,current)=>{const node=el('select');for(const [value,name] of values){const opt=el('option',name);opt.value=value;node.append(opt);}node.value=current||values[0][0];return node;};
const input=(type,initial='')=>{const node=el('input');node.type=type;if(type!=='password')node.value=String(initial);return node;};
const providers=[['openai','OpenAI (GPT / compatible chat models)'],['anthropic','Anthropic Claude'],['gemini','Google Gemini']];
const allCredentials=[...providers,['cloudflare','Cloudflare Workers AI (outage fallback only)']];
const roles=[['blueprint_generation','Blueprint generation — builds the 19-section plan, repairs and founder-directed regeneration'],['independent_review','Independent quality review — checks Blueprint and implementation proposal; must use a DIFFERENT model'],['research_analysis','Optional research analysis — compares supplied evidence; does not replace Brave/Firecrawl or create verified citations']];
function actionButton(label,run){const b=el('button',label);b.type='button';b.addEventListener('click',async()=>{b.disabled=true;try{await run();}finally{b.disabled=false;}});return b;}
export async function renderProviderRouting(root,token,isCurrent){
 const api=(path,body)=>funnelRequest(token,'admin/ai-providers'+path,body);
 root.replaceChildren(el('h2','AI provider & model routing'));
 const status=el('p','Loading private model assignments…');status.setAttribute('role','status');root.append(status);
 const notes=el('p','All model assignments are private owner settings. Generating, reviewing, and optional research are separate jobs. Models are not automatically tested or billed when you save settings.');root.append(notes);
 const panel=el('div');root.append(panel);
 async function load(){
  try{
   const data=await api('');if(!isCurrent())return;
   panel.replaceChildren();status.textContent=data.encryption_ready?'Private model assignments loaded.':'Encrypted API-key management is locked until the Cloudflare encryption secret is installed.';
   const keySection=el('section');keySection.append(el('h3','Provider API credentials'),el('p','Keys are encrypted before database storage. They are never displayed again. Enter a new key to rotate; removing a key stops all configured routes using it.'));
   for(const [provider,name] of allCredentials){
    const info=data.providers.find(x=>x.provider===provider),version=Number(info?.version||0);
    const group=el('div');group.className='panel';group.append(el('h4',name),el('p',info?.configured?`Configured · ending ${info.hint} · version ${version}`:'No dashboard API key saved'));
    const account=provider==='cloudflare'?input('text',data.ops?.cloudflare_account_id||''):null;
    if(account){account.maxLength=32;account.placeholder='32-character Cloudflare Account ID';}
    const secret=input('password');secret.autocomplete='new-password';secret.spellcheck=false;secret.placeholder='Paste a provider API key';secret.maxLength=512;
    const reason=el('textarea');reason.rows=2;reason.placeholder='Why are you saving or rotating this provider credential? (12+ characters)';
    const save=actionButton(info?.configured?'Rotate private API key':'Save private API key',async()=>{
     if(!data.encryption_ready)throw Error('Cloudflare server encryption key is not installed.');
     if(secret.value.length<20||reason.value.trim().length<12){status.textContent='Enter the real provider key and a change reason (12+ characters).';return;}
     if(!confirm(`Store a NEW encrypted ${name} API key? It will replace any prior key immediately.`))return;
     try{await api('/key',{action:'save',provider,expected_version:version,api_key:secret.value,account_id:account?.value||null,reason:reason.value});status.textContent='Credential saved without displaying the secret.';await load();}
     catch(e){status.textContent=e.message;}finally{secret.value='';}
    });save.disabled=!data.encryption_ready;
    if(account)group.append(field('Cloudflare account ID (not an API key)',account));
    group.append(field('API token (write-only; no browser retention)',secret),field('Change reason',reason),save);
    if(info?.configured)group.append(actionButton('Revoke this API key',async()=>{
     if(reason.value.trim().length<12){status.textContent='Explain the credential revocation first.';return;}
     if(!confirm(`REVOKE ${name} credentials? Active model routes will fail closed until a valid key is saved.`))return;
     try{await api('/key',{action:'revoke',provider,expected_version:version,account_id:account?.value||null,reason:reason.value});status.textContent='Credential revoked.';await load();}catch(e){status.textContent=e.message;}
    }));keySection.append(group);
   }
   panel.append(keySection);
   const mapping=el('section');mapping.append(el('h3','Which model does what?'),el('p','Enter the exact model ID supported by your provider account. No preset ID is assumed. Cost ceilings are positive integer micro-USD per token; use conservative documented provider prices and account for output/token uncertainty.'));
   for(const [role,label] of roles){
    const row=data.roles.find(x=>x.role===role);
    const previous=role==='independent_review'?data.legacy.independent_review:role==='blueprint_generation'?data.legacy.blueprint_generation:null;
    const grp=el('div');grp.className='panel';grp.append(el('h4',label));
    grp.append(el('p',row?`${row.enabled?'ACTIVE':'DISABLED'} · ${row.provider} / ${row.model} · policy version ${row.version}`:previous?.model?`Legacy environment: ${previous.provider} / ${previous.model} (until an owner assignment is saved)`:'No model selected — optional role disabled'));
    const provider=select(providers,row?.provider||previous?.provider||'openai');
    const model=input('text',row?.model||previous?.model||'');model.maxLength=120;model.placeholder='Exact model ID from your provider dashboard';
    const on=input('checkbox');on.checked=row?.enabled??role!=='research_analysis';
    const costIn=input('number',row?.input_rate??'');const costOut=input('number',row?.output_rate??'');
    for(const node of [costIn,costOut]){node.step='1';node.min='1';node.max='1000000';}
    const reason=el('textarea');reason.rows=2;reason.placeholder='Reason for changing this model assignment (12+ characters)';
    const save=actionButton('Save this model assignment',async()=>{
     const input_rate=Number(costIn.value),output_rate=Number(costOut.value);
     if(!model.value||![input_rate,output_rate].every(x=>Number.isSafeInteger(x)&&x>=1&&x<=1000000)||reason.value.trim().length<12){status.textContent='Enter an exact model ID, documented positive integer cost ceilings and a reason (12+ characters).';return;}
     if(!confirm(`Set ${label.split(' — ')[0]} to ${provider.value} / ${model.value} (${on.checked?'enabled':'disabled'})? This affects future AI calls; no requests are sent now.`))return;
     try{await api('/role',{role,provider:provider.value,model:model.value.trim(),enabled:on.checked,input_rate,output_rate,expected_version:Number(row?.version||0),reason:reason.value});status.textContent='Model role saved; newer AI reservations will use this model.';await load();}catch(e){status.textContent=e.message;}
    });grp.append(field('AI provider',provider),field('Exact model ID',model),field('Enable this role',on),field('Input cost ceiling (micro-USD / token)',costIn),field('Output cost ceiling (micro-USD / token)',costOut),field('Change reason',reason),save);mapping.append(grp);
   }
   const fallback=el('section');fallback.append(el('h3','Cloudflare outage fallback'),el('p','Optional, OFF until enabled. If the selected provider returns HTTP 429, 5xx or a network timeout, WKYS may make ONE separately budgeted Workers AI call. No failover for invalid outputs, safety failures, authentication errors, exhausted budgets or disabled roles. All Blueprint QA and editorial gates remain mandatory. Configure a restricted Workers AI token above first.'));
   for(const [role,label] of roles){
    const old=data.ops?.fallbacks?.find(x=>x.role===role);
    const group=el('div');group.className='panel';group.append(el('h4',label.split(' — ')[0]+' · backup'),el('p',old?`${old.enabled?'ENABLED':'DISABLED'} · Cloudflare / ${old.model} · version ${old.version}`:'DISABLED · No fallback model assigned'));
    const model=input('text',old?.model||'@cf/meta/llama-3.3-70b-instruct-fp8-fast');model.placeholder='@cf/namespace/model';model.maxLength=120;
    const enabled=input('checkbox');enabled.checked=old?.enabled===true;
    const inputRate=input('number',old?.input_rate??'');const outputRate=input('number',old?.output_rate??'');
    for(const control of [inputRate,outputRate]){control.step='1';control.min='1';control.max='1000000';}
    const reason=el('textarea');reason.rows=2;reason.placeholder='Reason for enabling or changing this backup (12+ characters)';
    const save=actionButton('Save Cloudflare fallback',async()=>{
     const i=Number(inputRate.value),o=Number(outputRate.value);
     if(!/^@cf\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(model.value)||![i,o].every(x=>Number.isSafeInteger(x)&&x>0&&x<=1000000)||reason.value.trim().length<12){status.textContent='Use an exact Workers AI model ID, supported cost ceilings and a change reason.';return;}
     if(!confirm(`Set ${role} fallback to ${model.value} (${enabled.checked?'ENABLED':'DISABLED'})? If enabled, outage requests may incur Cloudflare charges within your budgets.`))return;
     try{await api('/fallback',{role,provider:'cloudflare',model:model.value,enabled:enabled.checked,input_rate:i,output_rate:o,expected_version:Number(old?.version||0),reason:reason.value});await load();}
     catch(error){status.textContent=error.message;}
    });
    group.append(field('Exact Cloudflare Workers AI model',model),field('Enable outage-only fallback',enabled),field('Conservative input rate (micro-USD/token)',inputRate),field('Conservative output rate (micro-USD/token)',outputRate),field('Change reason',reason),save);
    fallback.append(group);
   }
   panel.append(fallback);
   const budget=data.ops?.budget;
   const money=v=>(Number(v||0)/1000000).toFixed(2);
   if(budget){
    const section=el('section');section.append(el('h3','AI spending & emergency pause'),el('p','These are conservative WKYS reservation ceilings, not provider-enforced billing caps. Previously reserved requests, including ambiguous provider errors, continue to count. Set zero to block a lane.'));
    const usage=data.ops.usage_24h||{};
    section.append(el('p',`Reserved in the last 24 hours: $${money(usage.reserved_microusd)} · Reported usage: $${money(usage.reported_microusd)} · Uncertain/unsettled: ${usage.uncertain_count||0} · Fallback calls: ${usage.fallback_calls||0}. Historical invoices may differ.`));
    const values={};for(const [key,title] of [['daily_microusd','Total rolling 24-hour AI budget (USD)'],['assessment_microusd','Maximum total cost per Blueprint/customer (USD)'],['research_daily_microusd','Research daily budget, including research analysis (USD)']]){
     const fieldInput=input('number',money(budget[key]));fieldInput.min='0';fieldInput.max='1000';fieldInput.step='0.01';values[key]=fieldInput;section.append(field(title,fieldInput));
    }
    const paused=input('checkbox');paused.checked=budget.paused===true;section.append(field('Emergency pause — stop all NEW assessment AI reservations',paused));
    const reason=el('textarea');reason.rows=2;reason.placeholder='Reason for the budget/AI pause change (12+ characters)';section.append(field('Change reason',reason));
    section.append(actionButton('Save budgets and pause state',async()=>{
     const valuesMicro={};for(const [key,control] of Object.entries(values)){const raw=Number(control.value);if(!Number.isFinite(raw)||raw<0||raw>1000||!Number.isSafeInteger(Math.round(raw*1000000))||Math.abs(raw*1000000-Math.round(raw*1000000))>0.01){status.textContent='Enter USD amounts with up to two decimals.';return;}valuesMicro[key]=Math.round(raw*1000000);}
     if(reason.value.trim().length<12){status.textContent='Enter a budget change reason (12+ characters).';return;}
     if(!confirm(`Save AI ceilings: $${money(valuesMicro.daily_microusd)} per 24h; $${money(valuesMicro.assessment_microusd)} per Blueprint; $${money(valuesMicro.research_daily_microusd)} for research; ${paused.checked?'PAUSED':'ACTIVE'}?`))return;
     try{await api('/budget',{...valuesMicro,paused:paused.checked,expected_version:Number(budget.version),reason:reason.value});await load();}catch(e){status.textContent=e.message;}
    }));panel.append(section);
   }
   mapping.append(el('p','Independent review uses its own metered API call and separate durable QA receipt. Research analysis is advisory only, not verified external research. Models must pass their own provider access and budget gates before processing.'));
   panel.append(mapping);
  }catch(e){if(isCurrent())status.textContent='Model routing unavailable: '+e.message;}
 }
 await load();
}
