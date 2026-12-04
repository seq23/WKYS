# WKYS P1.5 — Mobile layout, footer and navigation acceptance (2026-12-01)

## Authorized source scope

This change extends the already-approved P1.5 public website redesign. It modifies the public rendering shell, site CSS, public mobile-navigation behavior and tests only. It does not modify checkout, pricing decisions, customer authorization, Blueprint delivery, internal secrets, signed-in founder/client UI, live providers or production.

## Implemented mobile behavior

- Under **1181 CSS pixels**, the primary navigation collapses into a Menu control with `aria-expanded`, links to all offers, Free Tools and Resources, a price-neutral Blueprint CTA, 44+px controls, Escape dismissal, click-away dismissal and safe resize behavior.
- Footer: **three** link groups in three desktop columns, **two** on medium widths, and stacked groups with compact two-column links on narrow phones. Removed repeated links from the footer's secondary bar; no removal from the primary link groups.
- Pricing cards: one full-width column at 1080px and below; full details, transparent prices below the hero, separate direct-inquiry paths and non-priced CTAs retained.
- Public tools: responsive form fields, lower-width heading wrapping, full-width actions at 600px and below, all seven resource destinations and completed-result Blueprint CTAs retained.
- Homepage, buyer pages and Resources: single-column presentation on narrow screens, bounded typography, scalable images, wrapped content, visible focus outlines and readable CTA/tap targets; tables keep horizontal scrolling as a deliberate fallback and continue supporting responsive data labels.
- Client/Founder signed-in applications and their CSS are deliberately unmodified; no acceptance of authenticated mobile UX is claimed.

## Local reproducible source validation

From extracted `WKYS-Repository.zip` using Node 20+:

```sh
npm run build
node scripts/check-pages.mjs
node scripts/p1-5-mobile-layout-test.mjs
node scripts/p1-5-hostile-review-test.mjs
node scripts/p1-5-cta-visual-test.mjs
npm test
```

`p1-5-mobile-layout-test` checks the real built public-page markup, component routing and responsive CSS contracts. These checks cannot prove Chromium pixel rendering.

## Read-only browser acceptance — environment-dependent, queued

On a machine where Chromium is allowed to access localhost, install Python Playwright if needed, then:

```sh
python -m playwright install chromium
python scripts/p1-5-browser-smoke.py --evidence-dir ./p1-5-browser-evidence
```

This starts a disposable localhost read-only site in the browser harness. No checkout, emails, credentials or provider mutations are authorized. Inspect `p1-5-browser-evidence/p1-5-browser-acceptance.json` and the generated screenshots. Check 320, 360, 390, 768 and 1024px widths across the homepage, three offer pages, Approach, Who We Help, FAQ, Resources, Discover and all seven free tools. Require no horizontal overflow, accessible menu/CTA/link controls, closable Menu with Escape, one-column pricing, correct footer columns, visible results-to-Blueprint CTA, and all pages still correctly linking to Free Tools and Resources.

At 1440px confirm three footer groups in three columns and expanded desktop navigation. Test orientation change, pinch zoom, keyboard-only navigation, form input focus and the seven result screens on actual iOS Safari and Android Chrome where available; submit only synthetic data without connecting real providers. Capture screenshots, URL, browser version, device width, exact source ZIP hash and command exit code. Any acceptance failure is a defect to fix in the same source phase without blocking unrelated source delivery. A blocked sandbox browser is an *environment limitation*, not a pass.

## Release boundaries

Source implementation and local tests can be complete before live browser acceptance. The existing `PRIVATE-HANDOFF/CURRENT-EXTERNAL-ACCEPTANCE-QUEUE.json` is the single acceptance queue; do not introduce a second tracker. This artifact does not activate production, change fixed-price eligibility, launch Search Loop, or proceed to P1.6.
