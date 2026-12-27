// P1.5 public navigation only. These scopes and buyer families mirror the approved
// P1.1 taxonomy; they do not collect personal data or make a purchase decision.
// Neither a selected scope nor a role implies payment, sponsorship or authorization.
import { buyerRoles } from '../assets/assessment-questions.js';
export const scopePaths = Object.freeze([
  {id:'personal',name:'Personal',summary:'Organize personal knowledge, recurring decisions and daily work without treating personal time as business revenue.',example:'Where would a private assistant or workflow help most?',boundary:'Keep personal records out of business systems.'},
  {id:'business',name:'One business',summary:'Prioritize a bounded set of workflows across the business you operate.',example:'Which work repeats, and which owner can approve a pilot?',boundary:'One business, with clear exclusions and responsible owners.'},
  {id:'multi_venture',name:'Multiple ventures',summary:'Compare practical priorities across ventures while preserving separate accounts, permissions and budgets.',example:'Which one or two venture workflows need attention first?',boundary:'No pooled financial forecasts or cross-venture access.'},
  {id:'combined',name:'Personal + business',summary:'Plan personal and professional systems together without blending private data or authority.',example:'Which personal and business workflows should remain separate?',boundary:'Explicit consent and separation between personal and business.'},
  {id:'department',name:'One department',summary:'Build a decision-ready AI roadmap for a functional team, whether finance, operations, sales, IT or HR.',example:'What recurring workload and controls does the department own?',boundary:'Other departments remain outside the agreed scope.'},
  {id:'division',name:'One division',summary:'Coordinate the workflows and handoffs of an accountable business unit.',example:'Which sites, teams and systems fall within this division?',boundary:'Division sponsorship does not grant enterprise-wide access.'},
  {id:'initiative',name:'One AI initiative',summary:'Evaluate a specific pilot, stalled deployment or AI mandate before purchasing or building.',example:'What would count as a successful, safe first pilot?',boundary:'A defined initiative, not a general enterprise audit.'},
  {id:'portfolio_company',name:'One portfolio company',summary:'Assess a single operating company with clear sponsor, technology and data boundaries.',example:'Which company and value-creation workflow are in scope?',boundary:'Separate portfolio-company ownership and authorization.'}
]);
// Derived from the single canonical buyerRoles registry in assets/assessment-questions.js
// so adding or editing a role updates /solutions, /experiences, and the intake together.
export const buyerPaths = Object.freeze(
  buyerRoles
    .filter(r => r.id !== 'unknown')
    .map(r => Object.freeze({id:r.id,name:r.solutionsName,summary:r.summary,scope:r.scope,eyebrow:r.eyebrow,experienceTitle:r.experienceTitle,useCases:r.useCases,href:r.href,cta:r.cta,tailored:r.tailored,compares_to:r.compares_to}))
);
const escape = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const scopeNameById = Object.fromEntries(scopePaths.map(s => [s.id, s.name]));
export const scopeCards = () => `<div class="path-grid">${scopePaths.map(s=>{const matching=buyerPaths.filter(b=>b.scope===s.id);const links=matching.length?`<p class="scope-role-links"><strong>See tailored Blueprint by role:</strong> ${matching.map(b=>`<a href="#role-${b.id}">${escape(b.name)} ↓</a>`).join(' · ')}</p>`:`<a href="/blueprint#buy">Start your $1,500 Blueprint →</a>`;return `<article class="path-card" id="scope-${s.id}"><p class="num">SCOPE / ${escape(s.id.replaceAll('_',' '))}</p><h3>${escape(s.name)}</h3><p>${escape(s.summary)}</p><p><strong>Start by asking:</strong> ${escape(s.example)}</p><p class="path-boundary">${escape(s.boundary)}</p>${links}</article>`;}).join('')}</div>`;
// The roles that walk into a company with the plan (panel Decision 7). Individuals, solo and owners do not.
const DEPT_ROLES = new Set(['functional', 'division', 'technology', 'ai_leader', 'champion']);
const deptLink = id => DEPT_ROLES.has(id) ? '<p><a href="/for-department-heads">AI plan and slides for department heads →</a></p>' : '';
export const buyerCards = () => `<div class="path-grid path-grid-small">${buyerPaths.map(b=>`<article class="path-card" id="role-${b.id}"><p class="num">SCOPE / ${escape(scopeNameById[b.scope]||b.scope.replaceAll('_',' '))}</p><h3>${escape(b.name)}</h3><p>${escape(b.summary)}</p><p class="path-tailored"><strong>What your $1,500 Blueprint tailors for you:</strong> ${escape(b.tailored)}</p><p class="path-compare"><strong>Typical alternative:</strong> ${escape(b.compares_to)}</p><a href="/blueprint#buy">Start your $1,500 Blueprint →</a>${deptLink(b.id)}</article>`).join('')}</div>`;
export const experienceBuyerCards = () => `<div class="persona-grid">${buyerPaths.map(b=>`<article><span class="eyebrow">${escape(b.eyebrow)}</span><h3>${escape(b.experienceTitle)}</h3><p>${escape(b.summary)}</p><p><strong>Typical use cases:</strong> ${escape(b.useCases)}</p><p><strong>What your $1,500 Blueprint tailors:</strong> ${escape(b.tailored)}</p><p><strong>Typical alternative:</strong> ${escape(b.compares_to)}</p><a href="${b.href}">${escape(b.cta)}</a>${deptLink(b.id)}</article>`).join('')}</div>`;
