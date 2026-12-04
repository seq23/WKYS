import {spryAttribution} from './acquisition-attribution.js';
const panel=document.getElementById('sample-followup'),form=document.getElementById('sample-followup-form'),status=document.getElementById('sample-followup-status');
if(panel&&form&&status){
 let reference=crypto.randomUUID();let submitted=false;
 fetch('/api/funnel/sample-followup/availability',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(v=>{if(v?.enabled===true)panel.hidden=false;}).catch(()=>{});
 form.addEventListener('submit',async e=>{e.preventDefault();if(submitted)return;const button=form.querySelector('button[type="submit"]');button.disabled=true;const v=Object.fromEntries(new FormData(form));try{const r=await fetch('/api/funnel/sample-followup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:reference,name:v.name,email:v.email,sample_case:v.sample_case,consent:form.elements.consent.checked,marketing:form.elements.marketing.checked,'bot-field':v['bot-field'],...(v.scope?{acquisition_context:{scope:v.scope,buyer:v.buyer}}:{}),attribution:spryAttribution()})});const d=await r.json();if(!r.ok||d.ok!==true)throw Error(d.error||'Unable to record request.');submitted=true;form.reset();status.textContent='Request recorded. If confirmation is required, confirm your email before optional follow-up. All previews remain available.';}catch(err){status.textContent=err.message;button.disabled=false;}});
 form.addEventListener('input',()=>{if(!submitted)reference=crypto.randomUUID();});
}
