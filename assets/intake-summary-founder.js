// Founder cockpit: the read-only intake summary card on every draft (intake v2, 11 Dec 2026). The server builds the
// summary (assets/intake-v2.js intakeSummary, returned as intake_summary by admin/blueprints/detail); this only draws it.
// Added beside the cockpit, never replacing any part of it.
const el=(t,v,c)=>{const n=document.createElement(t);if(v!==undefined&&v!==null)n.textContent=String(v);if(c)n.className=c;return n;};
const usd=n=>'$'+Number(n).toLocaleString('en-US');

export function intakeSummaryCard(s){
 const card=el('section',null,'cockpit-card intake-summary');card.dataset.helpTarget='intake-summary';
 card.append(el('h3','Intake summary'));
 if(!s){card.append(el('p','Intake summary unavailable for this draft.','muted'));return card;}
 if(s.version!==2){card.append(el('p',s.note||'v1 intake.','muted'));return card;}
 const facts=el('dl',null,'intake-summary-facts');
 const row=(k,val)=>{if(val===null||val===undefined||val==='')return;facts.append(el('dt',k),el('dd',val));};
 row('Buyer',`${s.type_label} · ${s.alias||'no alias'} · ${s.country||'country not given'}`);
 row('Top goals',[...s.goals,s.goal_line?`“${s.goal_line}”`:''].filter(Boolean).join(' · ')||'none picked');
 row('Hours',`${s.hours_week} h/week across ${s.workflow_count} workflow${s.workflow_count===1?'':'s'}`);
 if(s.hourly)row('Value',`${usd(s.value_week_usd)}/week${s.value_year_usd!==null?` · ${usd(s.value_year_usd)}/year`:''} at ${usd(s.hourly.usd)}/h (${s.hourly.source==='given'?'given band':'labelled median: '+s.hourly.label})`);
 else row('Value','Personal time back, no dollar value');
 row('Budget',`monthly ${s.budget.monthly||'not given'} · one-time ${s.budget.once||'not given'}`);
 row('Setup',`${s.setup.who||'not given'} · ${s.setup.hours||'not given'} h/week`);
 row('Starred',s.starred||'none');
 if(s.security)row('Security',`${s.security.level}${s.security.source==='given'?'':' ('+s.security.source+')'}`);
 if(s.modules)row('Modules',`agents: ${s.modules.agents||'not given'} · paid ads: ${s.modules.ads||'not asked'} · website: ${s.modules.website||'not asked'}`);
 if(s.extra_asks?.length)row('Also wants',s.extra_asks.join(' · '));
 row('Not sure',`${s.not_sure.length} answer${s.not_sure.length===1?'':'s'}${s.not_sure.length?': '+s.not_sure.slice(0,20).join(', ')+(s.not_sure.length>20?' …':''):''}`);
 row('Confirmation',s.ack?`ticked ${s.ack.accepted_at}`:'not yet ticked');
 card.append(facts);
 const flags=el('div',null,'intake-summary-flags');
 if(s.contradictions.length){flags.append(el('strong',`${s.contradictions.length} contradiction${s.contradictions.length===1?'':'s'} to check`));const ul=el('ul');for(const c of s.contradictions)ul.append(el('li',`${c.message} (${c.refs.join(', ')})`));flags.append(ul);}
 else flags.append(el('p','No contradictions flagged.','muted'));
 card.append(flags);
 if(s.top.length){const ol=el('ol',null,'intake-summary-top');for(const t of s.top)ol.append(el('li',`${t.starred?'★ ':''}${t.name||'Unnamed'} · ${t.hours} h/week${t.reason===`${t.hours} h/week`?'':' · '+t.reason} · ${t.ref}`));const d=el('details');d.append(el('summary',`Top ${s.top.length} (full plans) with rank reasons`),ol);card.append(d);}
 const notes=[...Object.entries(s.notes).map(([k,v])=>[k,v]),...s.workflow_notes.map(w=>[`${w.ref} (${w.name})`,w.notes])];
 if(notes.length){const d=el('details');d.append(el('summary',`Free-writing boxes (${notes.length})`));for(const [k,v] of notes)d.append(el('p',k,'muted'),el('p',v));card.append(d);}
 return card;
}
