// What the $1,500 SPRY AI Blueprint contains, in the site's own public words (site/sample-preview.mjs previewSections, the "Know what you get before you buy" page).
// Alex's prompt carries this so "What do I get for $1,500?" is answered with what the buyer receives. scripts/concierge-budget-test.mjs pins every title here to previewSections.
export const blueprintContents=[
 ['Your plan on one page','hours you get back, what you would spend, the one number to track'],
 ['Setup, then your first 30 days','about one to two working days of setup, then days 1-30 and 31-90'],
 ['Finished work','emails, prompts, checklists and policy starters for your workflows'],
 ['Your plan at a glance','every workflow in order, with its owner and number'],
 ['Your daily dashboard','a morning email and a private page of daily numbers'],
 ['Full workflow plans, each through an expert lens','up to 15 workflows in full, the rest ranked'],
 ['Costs and capacity','run cost and time freed, from your figures'],
 ['Money you can keep','what to stop paying for or own outright; no amount promised'],
 ['Security plan','a strict fix for each risk, then where to relax it'],
 ['Website kit','for businesses: page list, drafts, structured data and prompts'],
 ['Marketing channels','for businesses: channels to keep, add or skip'],
 ['Grow the business','for businesses: ranked growth opportunities with a kit'],
 ['Governance pack','an AI use policy, who approves what, pre-send checks'],
 ['Your AI system, from zero','rules files for Claude, ChatGPT or Gemini, a skill per top workflow, setup steps'],
 ['Notices','a planning deliverable, not professional advice']
];
export const blueprintContentsText=()=>blueprintContents.map(([t,a])=>`- ${t}: ${a}`).join('\n');
