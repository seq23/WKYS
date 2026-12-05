// P1.5 public navigation only. These scopes and buyer families mirror the approved
// P1.1 taxonomy; they do not collect personal data or make a purchase decision.
// Neither a selected scope nor a role implies payment, sponsorship or authorization.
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
export const buyerPaths = Object.freeze([
  {id:'individual',name:'Individuals',summary:'Private workflows, knowledge and personal systems.',scope:'personal'},
  {id:'solo',name:'Solopreneurs',summary:'Client delivery and business operations without enterprise overhead.',scope:'business'},
  {id:'multi_venture',name:'Multi-venture founders',summary:'A disciplined starting point across distinct companies.',scope:'multi_venture'},
  {id:'combined',name:'Personal + business operators',summary:'Separate personal and venture workflows even when one person leads both.',scope:'combined'},
  {id:'owner',name:'Owners and CEOs',summary:'Decide where to invest and where not to automate.',scope:'business'},
  {id:'division',name:'Division and regional leaders',summary:'Prioritize changes inside an accountable business unit.',scope:'division'},
  {id:'functional',name:'Department leaders',summary:'Map repeatable work, cost assumptions and adoption needs.',scope:'department'},
  {id:'ai_leader',name:'AI transformation leaders',summary:'Turn a mandate or stalled pilot into a bounded decision.',scope:'initiative'},
  {id:'technology',name:'Technology and IT leaders',summary:'Compare buy, configure, build and hybrid options with access controls.',scope:'initiative'},
  {id:'pe',name:'Portfolio operations leaders',summary:'Scope one company before proposing wider replication.',scope:'portfolio_company'},
  {id:'champion',name:'Internal champions',summary:'Prepare an evidence-based business case for the actual decision-maker.',scope:'initiative'}
]);
const escape = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
export const scopeCards = () => `<div class="path-grid">${scopePaths.map(s=>`<article class="path-card" id="scope-${s.id}"><p class="num">SCOPE / ${escape(s.id.replaceAll('_',' '))}</p><h3>${escape(s.name)}</h3><p>${escape(s.summary)}</p><p><strong>Start by asking:</strong> ${escape(s.example)}</p><p class="path-boundary">${escape(s.boundary)}</p><a href="/ai-opportunity-assessment">Explore the $1,500 Blueprint</a></article>`).join('')}</div>`;
export const buyerCards = () => `<div class="path-grid path-grid-small">${buyerPaths.map(b=>`<article class="path-card"><h3>${escape(b.name)}</h3><p>${escape(b.summary)}</p><a href="#scope-${b.scope}">See relevant scope</a></article>`).join('')}</div>`;
