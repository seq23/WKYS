// Kit method: a panel read before anything new that customers will see.
export default {
 id:'expert-panel',for:'business',
 title:'An expert panel before anything new goes out',
 rule:'- **Panel first.** Before anything new that customers will see (a page, an offer, a product, a campaign), your AI reads it as a panel: the expert in that work, a doubtful buyer, a competitor, a first-time user, and legal last. Use the expert-panel skill.',
 skill:`# An expert panel before anything new goes out

Use this before anything new that customers will see or pay for: a page, an offer, a price, a product, a campaign, an onboarding email. Small fixes skip it.

## How to run it
Paste the draft and say: "Read this as my panel, one seat at a time. Each seat gives a verdict (ship, fix, or stop), its top 3 problems, and the exact change it wants."

1. **The expert in this work.** A veteran of this kind of work (a conversion copywriter for a page, a pricing lead for a price, an operations lead for a process). Would they put their name on it?
2. **A doubtful buyer.** A real customer in a real moment (name the moment: "a clinic manager on her phone between patients"). Where do they hesitate, get confused or leave?
3. **A competitor.** What would a rival say to win this customer back? What claim of ours would they attack?
4. **A first-time user.** Can someone who has never seen us finish the next step without help?
5. **Legal, last.** As your own lawyer keeping your risk low: what must be added, what must be removed, what needs proof. Legal sets the floor; the others write to win inside it (see the legal-floor-growth-copy skill).

## After the panel
- Fix every "fix" and "stop" in one round, then run the panel again.
- A "stop" from legal waits for a real lawyer when money, health, the law or a regulated product is involved.
- Keep one line per launch: date, what changed because of the panel.
`};
