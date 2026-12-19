// Kit method: a dated, sourced file of rival facts their AI keeps (owner's words 19 Dec 2026: "these are jobs for the handoff it
// should continue interviewing the user and asking more quetions if needed and set them up"). The publish part sits between
// the rivals markers, so a regulated buyer keeps the facts for their own decisions only.
export default {
 id:'rival-facts',for:'business',
 title:'Rival facts, sourced and dated',
 rule:'- **Rival facts are sourced and dated.** Any fact about a competitor (price, plan, feature, policy) comes from their own public page, saved in rival-facts.md with the link and the date checked, and is re-checked every 90 days. Use the rival-facts skill.',
 skill:`# Rival facts, sourced and dated

Your AI keeps one file, rival-facts.md, with what your competitors publicly charge and offer. Every page, ad and switch reason that mentions a rival draws from it, never from memory.

## 1. Interview first
From your intake, the competitors you lose work to: {{site_competitors:ask me which 1 to 3 competitors I lose work to, with their website addresses}}

AI: before reading anything, ask me in one short message, numbered:
1. Are these still the right competitors? Any to add or drop (up to 5)?
2. May you read their public pages (pricing, plans, features)? Only public pages, never anything behind a login.
3. Which of their prices or offers do my customers mention when they compare us?
Wait for my answers. If I say no to question 2, keep the file from what I tell you, marked "from the owner, not checked".

## 2. Set up rival-facts.md
For each competitor, read their public pricing or plans page and write one block:
- Name and the exact page link
- Each price or plan, word for word as their page shows it, with any conditions
- Date checked (today)
- One line: where they are a better fit than us, and where we win (our switch reason)

Never guess a price. If a page hides pricing ("contact us"), write that. If a page will not load or asks for a login, write "not readable" and stop there.

## 3. Keep it fresh
Every 90 days, or before any page or ad that names a rival goes out, re-read each page, update the facts and the date, and show me what changed. A fact older than 90 days is not used in anything public until it is re-checked.
<!--rivals-->

## 4. Using the facts in public
Only facts from this file, each with its date ("as of 19 Dec 2026, their Basic plan is $49 a month"), go on a vs page, an alternative page or an ad. Follow the legal-floor-growth-copy skill: a not-affiliated line, no logos, and say where they are the better fit.
<!--/rivals-->

## Never
- Never read behind a login, sign up for a trial to see prices, or contact a competitor pretending to be a customer.
- Never publish a rival fact without its date and link.
`};
