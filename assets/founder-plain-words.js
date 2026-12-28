// Founder approval screen, plain words (batch A of the founder-walk list, 20 Dec 2026). Pure helpers, no DOM: every raw code,
// id, timestamp and JSON blob the founder used to read becomes a sentence that says what it is, where it is and what to do.
// The server still decides everything (gate, flags, caps); this file only words it. Imported by the cockpit and by the digest.

const str=x=>typeof x==='string'?x:'';
const words=code=>str(code).toLowerCase().replace(/[_.]+/g,' ').replace(/\s+/g,' ').trim();
const cap=s=>s?s[0].toUpperCase()+s.slice(1):s;

/** The checker codes we know, said in a sentence. A code we do not know is still worded (never shown bare). */
const CODE_WORDS=Object.freeze({
 MAIN_READ_LONG:{what:'The main read is longer than the length we aim for.',fix:'Nothing to do unless you want it shorter: then ask for a shorter rewrite of the longest section.'}
});

/** Field names the buyer-facing text uses, so a "said to come from c8" flag reads as a question, not an id. */
export function fieldWords(id){
 const s=str(id).trim();if(!s)return 'an answer';
 const known={finance_total_hours_week:'total hours a week',finance_eligible_hours_week:'hours a week we can take back',finance_hourly_value_usd:'value of an hour',finance_setup_usd:'one-time budget',finance_recurring_usd:'monthly budget',finance_avoidable_cash_month_usd:'cash you could stop spending each month'};
 return known[s]||words(s.replace(/^wf\.[^.]+\./,'workflow answer '));
}

/** A digest flag as {what, where, fix}: three plain sentences, never a code. `labels` maps a legal set id to its buyer words. */
export function plainFlag(b,{labels={},advisory=false}={}){
 const kind=str(b?.kind),text=str(b?.text).trim(),places=Array.isArray(b?.places)?b.places.length:0;
 const where=str(b?.where)||'the Blueprint';
 // A note never asks her to tick anything.
 const out=(what,fix,extra={})=>({what,where,fix:advisory?'Ships as it is. If it reads wrong to you, open that section and regenerate it.':fix,...extra});
 if(kind==='flag'||kind==='red_flag'){
  const m=/^([^:]{1,40}):\s*([\s\S]*)$/.exec(text),code=m?m[1].trim():'',rest=m?m[2].trim():text;
  const known=CODE_WORDS[code]||CODE_WORDS[rest];
  if(known)return out(known.what,known.fix);
  if(kind==='red_flag')return out(`A safety or privacy problem is still open after three repair tries: ${rest||words(code)}.`,'This holds delivery. Read it in the Blueprint, fix it or regenerate that section; clearing it needs a written reason of 12 characters or more.');
  const plainRest=/^[A-Z0-9_]{4,}$/.test(rest)?`The checker raised "${words(rest)}".`:cap(rest.replace(/[.\s]*$/,''))+'.';
  return out(plainRest,'Open that section, read it once, and tick the flag if it is fine. If it is wrong, regenerate that section.');
 }
 if(kind==='fit_check_missing')return out(text||'A check the writer should have saved is missing.','Open the full Blueprint and read the section yourself, or regenerate it so the check runs again.');
 if(kind==='figure_unsourced'){
  const fig=(/^(.+?) has no intake field/.exec(text)||[])[1]||text;
  return out(`The figure ${fig} has no source behind it: nothing the buyer told us, no price row and no calculation produces it.`,'Check it against the buyer\u2019s answers. If it is right, tick to clear it. If it is invented, regenerate that section.',{places:places?b.places:null});
 }
 if(kind==='figure_mismatch'){
  const m=/^(.+?) is said to come from (\S+?),/.exec(text);
  return out(m?`The figure ${m[1]} is credited to the buyer\u2019s answer "${fieldWords(m[2])}", but that answer does not hold it.`:text,'Open the section, compare it with the intake summary above, and fix the figure or the credit.',{places:places?b.places:null});
 }
 if(kind==='legal_set_missing'){
  const m=/^The (\S+) line set was expected/.exec(text),label=m?(labels[m[1]]||words(m[1])):'';
  return out(m?`A required legal line did not print: ${label}.`:text,'Open the Words to keep in your messages section in the full Blueprint. If the line is missing, regenerate; do not approve without it.');
 }
 if(kind==='money_rows_zero')return out('No "Money you can keep" rows were printed, so the buyer sees no dollar savings.','Check the buyer\u2019s hours and hourly value in the intake summary. If they gave figures, regenerate the money section.');
 if(kind==='vendor_stale')return out(text||'A vendor price was last checked a long time ago.','Re-check that price on the vendor\u2019s page, or clear the flag to ship with the "check your plan" wording.');
 if(kind==='contradiction')return out(`Two sections disagree: "${str(b?.a)}" against "${str(b?.b)}".`,'Open both sections, pick the true one, and edit or regenerate the other.');
 if(kind==='check')return out(text,'Open that section and fix the sentence, or tick the flag if it is fine.');
 if(kind==='held'||kind==='held_finding')return out(text,'The checker held this draft for it. Fix or regenerate that section, then run quality review again.');
 if(kind==='review_flag')return out(text,'The reviewer did not think this harmful enough to hold. Read it once, then tick it to ship as is.');
 return out(text||'This item needs a look.','Open the section, read it, and tick the flag when it is fine.');
}

const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
/** "19 Dec, 10:38 PM CT" from an ISO timestamp (Central time, clock changes included); '' when it is not a date. */
export function plainTime(iso){
 const ms=Date.parse(iso);if(!Number.isFinite(ms))return '';
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',month:'numeric',day:'numeric',hour:'numeric',minute:'2-digit',hour12:true}).formatToParts(new Date(ms)).map(x=>[x.type,x.value]));
 return `${Number(p.day)} ${MONTHS[Number(p.month)-1]}, ${p.hour}:${p.minute} ${String(p.dayPeriod||'').toUpperCase()} CT`;
}
/** "submit-ack-2026-12-11-ai-planning" is the terms version: say the date of the terms, never the id. */
export function termsDate(version){
 const m=/(\d{4})-(\d{2})-(\d{2})/.exec(str(version));if(!m)return '';
 return `${Number(m[3])} ${MONTHS[Number(m[2])-1]}`;
}
export function ackLine(ack){
 if(!ack)return 'Not yet ticked';
 const when=plainTime(ack.accepted_at),terms=termsDate(ack.text_version);
 return `Ticked ${when||'at a time we could not read'}${terms?` (terms of ${terms})`:' (terms from before the AI-planning line)'}`;
}

/** One sentence for the Delivery status panel (item 7, 33): what happened to the email, and what you can do. */
export const EMAIL_WAIT_MS=10*60*1000; // the mail job runs every 5 minutes; two passes before "never queued" is true
export function deliverySentence(dv,now=Date.now()){
 if(!dv||typeof dv!=='object')return {text:'Delivery status could not be read. Do not resend until it loads.',canRetry:false,tone:'amber'};
 const state=str(dv.state),prov=str(dv.provider_delivery),n=Number(dv.attempts)||0;
 if(state==='not_published_or_correction_pending')return {text:'Nothing is delivered yet: this Blueprint is not published, or a correction draft is open.',canRetry:false,tone:'quiet'};
 if(dv.requires_reconciliation||['uncertain','bounced','complained'].includes(prov))return {text:`The email may not have reached the buyer (the mail provider reported "${words(prov)}"). Check the buyer\u2019s inbox situation before sending again.`,canRetry:false,tone:'red'};
 if(state==='not_queued'&&now-Date.parse(dv.published_at||'')<EMAIL_WAIT_MS)return {text:'Published. The delivery email goes out by itself within a few minutes. Do not send it again; reload this page to see it go.',canRetry:false,tone:'quiet'};
 if(state==='not_queued'||(state===''&&prov==='not_queued'))return {text:'The Blueprint is published, but no delivery email was ever queued. Nothing has gone to the buyer.',canRetry:true,tone:'amber'};
 if(state==='queued')return {text:'The delivery email is queued and has not been sent yet.',canRetry:false,tone:'quiet'};
 if(state==='running')return {text:'The delivery email is being sent now.',canRetry:false,tone:'quiet'};
 if(state==='done')return {text:prov==='delivered'?'Delivered: the mail provider confirmed the email reached the buyer.':'Sent: the mail provider accepted the email. Delivery is not confirmed yet.',canRetry:false,tone:'green'};
 if(['failed','dead','error'].includes(state))return {text:`Sending failed after ${n} ${n===1?'try':'tries'}. The buyer has not received the email.`,canRetry:!dv.requires_reconciliation,tone:'red'};
 return {text:`The delivery email is ${words(state)||'in an unknown state'}.`,canRetry:false,tone:'amber'};
}

/** Owner economics readiness in plain words; it never blocks approval (the approve path does not read it). */
export function economicsSentence(screening){
 const route=str(screening?.route),status=str(screening?.status);
 if(!screening)return 'Owner economics could not be read. This does not stop approval.';
 if(route==='COST_EVIDENCE_MISSING')return 'No cost evidence is saved for this order yet, so the margin check has not run. This does not stop approval: it only decides which proposal draft is recommended.';
 if(screening.eligible===true||status==='ELIGIBLE')return 'The margin check passed for the $10K Transformation route. This does not affect approval.';
 if(status==='MANUAL_REVIEW')return `The margin check needs a person: ${words(route)||'see the saved costs below'}. This does not stop approval.`;
 return `Margin check: ${words(route||status)||'not run'}. This does not stop approval.`;
}
export function proposalRouteWords(route){
 return route==='PARTNERSHIP_REVIEW'?'$25K+ Custom Partnership review':route==='TRANSFORMATION'?'$10K Transformation':'not chosen yet';
}

/** Legal lines as {label, count} rows in the buyer's words; `labels` is {set id: where it is used}. */
export function legalLineRows(legal,labels={}){
 const fired=legal&&typeof legal.fired==='object'&&legal.fired?legal.fired:{};
 return Object.entries(fired).filter(([,v])=>Number(v)>0).map(([k,v])=>({id:k,label:labels[k]||cap(words(k)),count:Number(v)}));
}

/** The writer's real AI calls on this draft. No made-up "of 15" cap: the limits that do exist are on the rewrite panel. */
export function callsLine(calls){
 if(!calls||calls.used===null||calls.used===undefined)return 'AI calls used on this draft: not recorded.';
 return `The writer used ${calls.used} AI call${calls.used===1?'':'s'} on this draft.`;
}
export const REWRITE_LIMIT_NOTE='There is no limit on how many AI rewrites or quality checks you ask for. Each one is metered, and cost never stops one.';

/** The revision banner: only a real customer revision (a "Client revision requested" note in the history) shows it. */
export function revisionLine(block){
 if(!block)return '';
 // Requests are unlimited inside the 7-day window (20 Dec 2026), so this names the request and never says the revision is used up.
 return 'This version answers a change the buyer asked for'+(block.note?`. Their request: ${block.note.replace(/^Client revision requested:\s*/i,'')}`:'.');
}
const CUSTOMER_REVISION=/^\s*Client revision requested\b/i;
/** The real customer-revision marker: a published Blueprint reopened by the revision flow writes a "Client revision requested"
 * change note. The draft-attempt counter (assessment_revision) is NOT it: it counts rewrites, 23 on a first order. */
export function customerRevisionNote(candidate){
 const notes=[candidate?.change_note,...(Array.isArray(candidate?.history)?candidate.history.map(h=>h?.change_note):[])];
 const hit=notes.find(n=>CUSTOMER_REVISION.test(str(n)));
 return hit?str(hit).slice(0,300):null;
}

/** The sentence beside the Push Now button: why it is open or locked (item 17). */
export function pushReadiness(info,state){
 if(!info||info.error)return {text:'Approve is locked: the review digest did not load. Reload the page.',tone:'red'};
 if(info.gate_off)return {text:'Approve is open (the digest gate is off).',tone:'amber'};
 const n=Array.isArray(info.digest?.blocking)?info.digest.blocking.length:0;
 if(state!=='ready_for_founder_review')return {text:'',tone:'quiet'};
 const noted=Array.isArray(info.digest?.advisory)?info.digest.advisory.length:0;
 if(n===0)return {text:`No flags. You can approve and send now.${noted?` ${noted} note${noted===1?'':'s'} in the Review digest above.`:''}`,tone:'green'};
 if(info.cleared)return {text:`${n} flag${n===1?'':'s'} cleared. You can approve and send now.`,tone:'green'};
 return {text:`Approve is locked: ${n} flag${n===1?'':'s'} to clear in the Review digest above first.`,tone:'red'};
}

/** The editor shows each record as the buyer reads it; this words one field name for the form behind it. */
export function recordFieldLabel(key){
 const known={fact_key:'Source fact',fact_quote:'The buyer\u2019s own words',workflow_id:'Workflow',unknowns_or_assumptions:'What we assumed',text:'Text',title:'Title',summary:'Summary'};
 return known[key]||cap(words(key));
}
/** The card's text in context: its readable strings, in order, locked source fields left out. */
export function recordPreview(record,limit=700){
 if(!record||typeof record!=='object')return '';
 const skip=new Set(['fact_key','fact_quote','workflow_id']);
 const parts=Object.entries(record).filter(([k,v])=>!skip.has(k)&&typeof v==='string'&&v.trim()).map(([,v])=>v.trim());
 const s=parts.join(' ');return s.length>limit?s.slice(0,limit-1)+'\u2026':s;
}

/** Why a preview did not load: the server's own reason (the renderer's reason is already inside it), never a fixed sentence that hides it. */
export function previewFailure(status,body){
 const why=str(body&&body.error).trim();
 if(why)return `Preview unavailable: ${why}`;
 return `Preview unavailable for this revision (the server answered ${Number(status)||'with an error'} and gave no reason).`;
}

const CENTRAL_DAY=iso=>new Date(iso).toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'America/Chicago'});
/** The client's own revision requests for the cockpit, from GET /client-requests. A failed read is "unavailable", never "no requests".
 * `inside` is the server's own answer (the request time against the free-revision window); an unknown window is never called inside. */
export function clientRequestRows(info){
 if(!info||info.error||!Array.isArray(info.requests))return {unavailable:true,rows:[],outside:false,note:''};
 const until=typeof info.revision_until==='string'&&Number.isFinite(Date.parse(info.revision_until))?CENTRAL_DAY(info.revision_until):null;
 const rows=info.requests.filter(r=>r&&typeof r.message==='string'&&Number.isFinite(Date.parse(r.created_at))).map(r=>({
  when:CENTRAL_DAY(r.created_at),message:r.message,inside:r.inside_window===true?true:r.inside_window===false?false:null,since:r.since_delivery===true,
  // Plan item 11: a request sent before the latest delivery was answered by that delivery.
  handled:r.since_delivery===false,
  windowText:r.inside_window===true?`inside the free-revision window until ${until}`:r.inside_window===false?`outside the free-revision window${until?` (it ended ${until})`:''}`:'free-revision window unknown'}));
 const note=info.revision_used===true?'The free revision has already been used for this order.':'';
 return {unavailable:false,rows,outside:rows[0]?.inside===false,note,prefill:requestsPrefill(rows)};
}
/** What the cockpit pre-fills into "the client's request": every request sent since the latest delivery, oldest first and
 * numbered, so one revision round covers them all (her ask 20 Dec 2026: "what if their revision ask is multiple things?").
 * Nothing since the delivery (or an older server without since_delivery): the newest request, as before. */
/** The most client-request text one revision takes (the server refuses more). */
export const CLIENT_NOTES_MAX=30000;
export function requestsPrefill(rows){
 const open=rows.filter(r=>r.since).reverse();
 if(!open.length)return rows[0]?.message||'';
 if(open.length===1)return open[0].message;
 return open.map((r,i)=>`Request ${i+1} of ${open.length} (${r.when}${r.inside===false?', after the free-revision window':''})\n${r.message}`).join('\n\n');
}
