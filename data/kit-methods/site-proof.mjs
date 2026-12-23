// Kit method: a buyer walk after every site change (panel item K). Business kits only, and only where the buyer's own site
// asks a visitor to book, buy or send a form. It never presses pay and never names a payment account.
export default {
 id:'site-proof',for:'business',
 title:'A buyer walk after every site change',
 when:v=>(v.site_has==='yes'||(Array.isArray(v.site_by_venture)&&v.site_by_venture.some(r=>r&&r.has==='yes')))&&['book','buy','form'].includes(v.site_action),
 rule:'- **After every site change, a buyer walk.** Walk the page as a first-time customer from arrival to the thank-you, open the checkout or booking up to the pay step without paying (or in your payment provider\'s test mode), and send one contact form marked TEST to your own inbox; anything broken is fixed that day. Use the site-proof skill.',
 skill:`# After every site change, walk it as a customer

Catch a broken booking, checkout or form the day you change the site, before a customer finds it.

## The walk (every time the site changes, and once a month)
1. Open the site in a private window as someone who has never seen it. Start where a customer starts (a search result or your link), not on your own admin page.
2. Go from arrival to the thank-you page: find the thing, choose it, fill the form or open the booking or checkout. Write down each place you hesitated or got stuck.
3. At the pay step, stop. Never press pay. If your payment provider has a test mode, you may complete a test purchase there with its test card, and only there.
4. Send one contact or booking form, with TEST in capitals in the name, subject and message, to your own inbox. Confirm it arrived and that its reply email reads as you meant. Afterwards, mark that entry as a test in wherever the form stores it.
5. Do this on a phone-width window as well as a wide one, in light and dark if your site has both.

## What to do with what you find
- Anything broken is fixed that day. Write what was wrong, what you changed and the date in one line in your decisions log or handoff note.
- A real customer entry is never touched, never deleted and never answered by this walk.
- If a fix means spending money, changing your payment settings or touching live customer data, stop and ask me first.

## Finish with
The status line, and the one thing you would fix first if the customer were on the phone.
`
};
