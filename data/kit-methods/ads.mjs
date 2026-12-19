// Kit method: the ads module the intake promises when the buyer runs paid ads (assets/intake-v2.js ads_run: "If yes, the
// plan adds an ads module"). Ships only when ads_run is yes.
export default {
 id:'ads',for:'business',when:v=>v.ads_run==='yes_me'||v.ads_run==='yes_team',
 title:'Paid ads that lead with your switch reason',
 rule:'- **Ads lead with the switch reason.** Every paid ad opens with why customers switch to us, inside the legal floor, and lands on a page that says the same thing. Use the ads skill.',
 skill:`# Paid ads that lead with your switch reason

From your intake:
- Where you run ads: {{ads_platforms:ask me which ad platforms I use}}
- Monthly spend: {{ads_spend_band:ask me my rough monthly ad spend}}
- What counts as a result: {{ads_result:ask me what counts as a result (a call, a form, a booking or a sale)}}
- Rough margin: {{ads_margin:ask me my rough gross margin}}

## 1. Every ad leads with the switch reason
Use the switch reason from the legal-floor-growth-copy skill as the first line of every ad. Write 3 versions of each ad that differ in that first line only, so the test tells you which reason wins.

## 2. The page matches the ad
The ad lands on a page whose headline says the same thing as the ad, with one clear next step: the result above. Never send ad traffic to the home page.

## 3. Inside the legal floor
- Every claim in an ad passes the legal floor in the legal-floor-growth-copy skill.
- You may bid on a rival's name as a search keyword where the platform allows it, but keep their name and logo out of your ad text unless the platform's trademark rules allow it.
- Housing, jobs, credit and some health or money products have special ad rules (on Meta: special ad categories with limited targeting). Check your platform's rules before you launch.
- Keep a copy of every ad that ran and the proof behind each claim.

## 4. One number, every week
AI: each week, from the platform's report, show me the cost per result (spend divided by results) for each ad, and what one result is worth to me at my margin. Pause any ad that costs more per result than a result is worth, after it has had enough spend to judge (about 3 times my target cost per result). Move that money to the winner. Never raise the budget without my yes.

## Never
- Never change the budget, the targeting or the payment method without my yes.
- Never run an ad whose claim I cannot prove today.
`};
