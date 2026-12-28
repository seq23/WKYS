// The founder's email for an AI-drafted client revision (her ask 20 Dec 2026: "i dont want to have to deal with this").
// One pure function: the job's record in, {subject,text,html} out. Four kinds, from the job's own state:
//   ready  - a draft waits for her; one "Review and approve" button to the founder console, never a one-click approve.
//   held   - the quality check found something only she can decide; the same button.
//   sent   - her automatic-send switch was on and every check passed; the client already has it.
//   failed - plain words: nothing reached the client and the manual assistant still works.
// The client's words are always shown as a quote. Every value is escaped; nothing here decides what a person meant.
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
const one=(v,n=120)=>typeof v==='string'&&v.trim()?v.replace(/[\u0000-\u001f\u007f]+/g,' ').trim().slice(0,n):'';
const clip=(v,n)=>{const t=String(v??'').trim();return t.length>n?t.slice(0,n).trimEnd()+' … (cut; the full text is in the console)':t;};
const day=t=>{const ms=Date.parse(t||'');return Number.isFinite(ms)?new Date(ms).toISOString().slice(0,10):null;};
const asText=v=>typeof v==='string'?v:v==null?'':JSON.stringify(v,null,1);
export const FOUNDER_URL='https://wekeepyouspry.com/founder';

export function autorevWindow(job){
 if(job?.window_label==='inside'){const until=day(job?.revision_until);return 'Inside the 7-day free window'+(until?' (until '+until+')':'')+'.';}
 return 'the free revision is used or its 7 days are over — your call';
}
export function autorevEmail(job){
 const kind=job?.state==='sent'?'sent':job?.state==='failed'?'failed':job?.state==='held'?'held':'ready';
 const cu=job?.customer&&typeof job.customer==='object'?job.customer:{};
 const who=one(cu.business)||one(cu.prepared_for)||one(cu.name)||'a client',email=one(cu.email);
 const cid=typeof job?.client_id==='string'&&/^[0-9a-f-]{36}$/i.test(job.client_id)?job.client_id:null;
 const link=FOUNDER_URL+(cid?'?client='+cid:'');
 const win=autorevWindow(job);
 const lead={ready:'Revision ready to approve',held:'Revision HELD for you',sent:'Revision sent automatically',failed:'Revision draft failed'}[kind];
 const subject=lead+': '+who+(email?' ('+email+')':'')+' · '+(job?.window_label==='inside'?'inside the free window':'the free revision is used or its 7 days are over — your call');
 const intro={
  ready:'A client asked for a fix. The AI wrote a draft and it passed the quality check. Nothing has gone to the client: it waits for your approval.',
  held:'A client asked for a fix. The AI wrote a draft, but something in it is for you to decide. Nothing has gone to the client.',
  sent:'A client asked for a fix. The AI wrote a draft, it passed the quality check, and your automatic-send switch was on, so the client already has the new version.',
  failed:'A client asked for a fix and the AI could not finish the draft. Nothing has changed for the client. The manual revision assistant still works for this client.'
 }[kind];
 const reqs=(Array.isArray(job?.requests)?job.requests:[]).slice(0,40).map(r=>({at:day(r?.created_at),text:clip(asText(r?.message),4000)}));
 const changes=(Array.isArray(job?.changes)?job.changes:[]).slice(0,25).map(c=>({section:one(c?.section,160),before:clip(asText(c?.before),1500),after:clip(asText(c?.after),1500)}));
 const qa=job?.qa&&typeof job.qa==='object'?job.qa:null;
 const findings=(Array.isArray(qa?.findings)?qa.findings:[]).map(f=>typeof f==='string'?f:one(f?.issue||f?.message||f?.text||JSON.stringify(f),400));
 const flagged=(Array.isArray(qa?.flagged)?qa.flagged:[]).map(f=>typeof f==='string'?f:one(f?.issue||f?.message||f?.text||JSON.stringify(f),400));
 const qaLine=kind==='failed'?null
  // A hold after a passing check (an edit not applied, a suggestion with no source) never claims the check failed.
  :kind==='held'?(qa?.verdict==='pass'?'Held for you. ':'Quality check: did not pass. ')+(findings.length?'It found:':'It gave no detail; open the draft.')
  :'Quality check: passed (two independent reviews)'+(flagged.length?', with '+flagged.length+' item'+(flagged.length===1?'':'s')+' flagged for you'+(kind==='sent'?' (nothing is waiting on them):':':'):(qa?.blocking>0?', but the digest has flags you must clear before approving:':qa?.noted>0?', with notes in the digest for you to read.':'.'));
 const qaItems=kind==='held'?findings:flagged;
 const failure=kind==='failed'?one(job?.failure,400)||'No reason was recorded.':null;
 const facts=[['Customer',[one(cu.name),email].filter(Boolean).join(' · ')||'not found (open the client below)'],...(one(cu.business)?[['Business',one(cu.business)]]:[]),['Window',win]];
 const buttonLabel=kind==='failed'?'Open this client':kind==='sent'?'Open this client':'Review and approve';
 const ins=typeof job?.instructions==='string'&&job.instructions.trim()?clip(job.instructions,3000):null;
 const t=[intro,'',...facts.map(([k,v])=>k+': '+v),'',
  'What the client asked:',...reqs.flatMap(r=>[...(r.at?['('+r.at+')']:[]),...r.text.split('\n').map(l=>'> '+l)]),
  ...(failure?['','Why it failed: '+failure]:[]),
  ...(ins?['','What the AI was told to do (written from the client\'s words, which it treats as untrusted):',ins]:[]),
  ...(changes.length?['','What changed:',...changes.flatMap(c=>['',c.section,'Before: '+c.before,'After: '+c.after])]:[]),
  ...(qaLine?['',qaLine,...qaItems.map(x=>'- '+x)]:[]),
  '',buttonLabel+': '+link,
  ...(kind==='ready'||kind==='held'?['','This button opens the console. It signs you in first; nothing is approved by opening this email.']:[]),''].join('\n');
 const sec=(h,body)=>'<h2 style="font-size:17px;margin:22px 0 8px;color:#1f4e3d">'+esc(h)+'</h2>'+body;
 const quote=x=>'<blockquote style="margin:6px 0 12px;padding:8px 12px;border-left:4px solid #bbb;background:#f6f6f6;white-space:pre-wrap;word-break:break-word">'+esc(x)+'</blockquote>';
 const html='<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;font-size:16px;line-height:1.45;color:#222">'
  +'<div style="background:'+(kind==='failed'||kind==='held'?'#8a1c1c':'#1f4e3d')+';color:#fff;padding:14px 16px;font-size:20px;font-weight:bold">'+esc(lead)+'</div>'
  +'<p style="margin:14px 0">'+esc(intro)+'</p>'
  +'<table style="border-collapse:collapse;font-size:15px;width:100%">'+facts.map(([k,v])=>'<tr><td style="padding:3px 10px 3px 0;color:#555;vertical-align:top;white-space:nowrap">'+esc(k)+'</td><td style="padding:3px 0;word-break:break-word">'+esc(v)+'</td></tr>').join('')+'</table>'
  +'<p style="margin:20px 0"><a href="'+esc(link)+'" style="display:block;background:#1f4e3d;color:#fff;text-align:center;padding:16px;font-size:18px;font-weight:bold;text-decoration:none;border-radius:6px">'+esc(buttonLabel)+'</a></p>'
  +(kind==='ready'||kind==='held'?'<p style="font-size:14px;color:#555;margin:0">The button opens the console and asks you to sign in. Nothing is approved by opening this email.</p>':'')
  +sec('What the client asked',reqs.map(r=>(r.at?'<div style="font-size:13px;color:#555">'+esc(r.at)+'</div>':'')+quote(r.text)).join('')||'<p>The request text was not found.</p>')
  +(failure?sec('Why it failed','<p style="margin:0">'+esc(failure)+'</p>'):'')
  +(ins?sec('What the AI was told to do','<p style="font-size:13px;color:#555;margin:0 0 6px">Written from the client\'s words, which it treats as untrusted.</p>'+quote(ins)):'')
  +(changes.length?sec('What changed',changes.map(c=>'<div style="margin:0 0 14px"><div style="font-weight:bold">'+esc(c.section)+'</div><div style="font-size:13px;color:#8a1c1c;margin-top:4px">Before</div>'+quote(c.before)+'<div style="font-size:13px;color:#1f4e3d">After</div>'+quote(c.after)+'</div>').join('')):'')
  +(qaLine?sec('Quality check','<p style="margin:0 0 6px">'+esc(qaLine)+'</p>'+(qaItems.length?'<ul style="margin:0;padding-left:20px">'+qaItems.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'')):'')
  +'</div>';
 return {subject,text:t,html,kind};
}
