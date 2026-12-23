// What the $1,500 SPRY AI Blueprint contains, in the site's own public words (site/sample-preview.mjs previewSections, the "Know what you get before you buy" page).
// Alex's prompt carries this so "What do I get for $1,500?" is answered with what the buyer receives. scripts/concierge-budget-test.mjs pins every title here to previewSections.
export const blueprintContents=[
 ['Your plan on one page','three numbers: the hours you get back, what you would otherwise spend, and the one number your first plan tracks'],
 ['Setup, then your first 30 days','one setup of about one to two working days, then your first 30 days and days 31 to 90'],
 ['Finished work','emails, prompts, checklists and policy starters written for your workflows, ready to use'],
 ['Your plan at a glance','every workflow planned, in order, with its owner and the number it moves'],
 ['Your daily dashboard','a morning email and a private page with the numbers you need each day'],
 ['Full workflow plans, each through an expert lens','up to 15 workflows planned in full, the rest ranked with one line each'],
 ['Costs and capacity','what each plan costs to run and the time it frees, from your own figures'],
 ['Money you can keep','what you can stop paying for, get paid faster on, or own outright; no amount is promised'],
 ['Security plan','a strict recommendation for each risk, then where you can relax it and what that trades away'],
 ['Website kit','for businesses: your page list with drafts, structured data and the prompts that write each page in your own AI'],
 ['Marketing channels','for businesses: which channels to keep, add or skip, and why'],
 ['Grow the business','for businesses: ranked growth opportunities, each with the AI piece and a kit you run yourself'],
 ['Governance pack','an AI use policy, who approves what, and the checks to run before anything goes out'],
 ['Your AI system, from zero','rules files for Claude, ChatGPT or Gemini, one skill per top workflow, and setup steps'],
 ['Notices','what the Blueprint is and is not: a planning deliverable, not professional advice']
];
export const blueprintContentsText=()=>blueprintContents.map(([t,a])=>`- ${t}: ${a}`).join('\n');
