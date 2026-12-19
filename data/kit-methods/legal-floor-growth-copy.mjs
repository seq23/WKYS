// Kit method: legal sets the floor, the growth copywriter wins inside it (owner's words 19 Dec 2026: "we have to be crafty
// and play in bounds"). {{field:ask}} fills from the intake answer, or tells their AI to interview them for it. The part
// between the rivals markers ships only where comparisons are allowed (server/module-frames.mjs siteFrame).
export default {
 id:'legal-floor-growth-copy',for:'business',
 title:'Win customers inside the legal floor',
 rule:'- **Legal floor, then growth copy.** Every page, ad, email and offer leads with why customers switch to us, written to win, inside the legal floor: what must appear, how small it may be, what is barred. Use the legal-floor-growth-copy skill.',
 skill:`# Win customers inside the legal floor

Two seats write every page, ad, email and offer together. **Legal sets the floor**: what must appear, how small it may be, and what is barred. **A conversion copywriter wins inside it**: sharp, specific, built to make someone switch. Be crafty, and play in bounds.

## 1. Your switch reason (one line, used everywhere)
From your intake:
- Your best customers and why they pick you: {{biz_customers:ask me who my best customers are and why they choose me}}
- What earns the most: {{top_offer:ask me which offer earns the most}}
- Who you lose work to: {{site_competitors:ask me which 1 to 3 competitors I lose work to}}

AI: write my switch reason as one line: "[my best customer] switches to us from [what they use now] because [one specific difference they can check]". Ask me how much better (time, money, speed) and use a number only if I can prove it. If a line above says "not answered yet", interview me first. Show me 3 versions; I pick one, and you save it here.

Every pitch, headline, ad and email opens with the switch reason.

The example you admire: {{ref_example:ask me for a link to an ad, page or offer I admire}}
AI: treat that example as the spec: match its shape, length and energy, never its words, images or brand.

## 2. The legal floor (check before anything goes out)
This is a reminder list for the United States, not legal advice. Have your lawyer confirm what applies to you, and add your own industry's rules.

**Must appear**
- Any condition that changes the deal (price conditions, renewals, limits, "results vary") goes right next to the claim it changes, not behind a link.
- A disclosure may be small, but it must be easy to see and read on a phone: plain words, real contrast, near the claim.
- A paid, gifted or affiliate endorsement says so ("Paid partner", "I got this free").
- Prices carry the date they were checked.

**Barred**
- A claim you cannot prove today (save the proof with the draft).
- Fake reviews, made-up numbers, a client or award you do not have.
- "Free" when there is a catch that is not right next to the word.
- Pressure that is not true (a fake countdown, "only 2 left" when there are more).
- Anything about health, money or the law that the responsible person has not checked.
<!--rivals-->

## 3. Pages for people switching from a rival
These pages catch people already searching for a rival. Build them only from facts you can source.
- **"Alternative to [rival]"**: who switches and why (your switch reason), a fair table of differences, and how to move over.
- **"[rival] vs [your business]"**: a side-by-side table. Every fact about the rival is quoted from their own public page, with the link and the date you checked it. Say where they are the better fit; it builds trust.
- **"[rival] promo code"**: never list a code you do not have, and never imply you are the rival. Say plainly: "Looking for a [rival] code? We don't have theirs. Here is our offer," and then give your real offer.
- On every one of these pages, add this line: "[Your business] is not affiliated with [rival]. [rival] is a trademark of its owner." Use the rival's name in plain text only, never their logo, colours or look.
- Re-check each rival fact every 90 days. Update the date, or remove the fact.
<!--/rivals-->

## 4. Switch-reason check (set it up once, then every time)
AI: once my switch reason is saved, open grow/growth-moves.md (my Blueprint's growth moves, when my kit has them) and, for each move, show me its pitch rewritten so the first line carries the switch reason. Ask me which to keep, then save the kept versions back into that file. From then on, before any page, ad, email or offer goes out, check that its first line carries the switch reason; if it does not, show me a version that does.

## Before it goes out
AI: for each draft, check it against the floor above, line by line, and show me any line that breaks it with the fix. Then ask the copywriter seat: "Does the first line make my best customer want to switch?" Fix both, then show me for my yes.
`};
