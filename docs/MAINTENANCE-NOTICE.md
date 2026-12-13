# Maintenance Notice — Switch Contract and Live Proof

Recorded: 2026-12-13 (repair `rc_m9py5p2vgbtzswxv` for `seq23/WKYS#104`)

## What the notice is and what drives it

The maintenance notice is driven by a single server-side boolean: `checkout_enabled` returned by `GET /api/funnel/terms?kind=assessment`.

- When `checkout_enabled` is `false`, `assets/direct-checkout.js` inserts `<p class="maintenance-notice" role="status">…</p>` immediately before `#direct-purchase` on `/ai-opportunity-assessment`, leaves the submit button disabled, and returns early.
- When `checkout_enabled` becomes `true`, the notice does not render and the submit button is enabled.
- Styles live in `assets/purchase.css` under `.maintenance-notice{…}`.
- **No public HTML page hard-codes `maintenance-notice`.**

## Retired proof (why PR #104's live check failed)

The published live outcome check on `seq23/WKYS#104` (`b99b827554908edeae0e53b41d70640168b42c5d`) ran:

```sh
curl -fsS https://wekeepyouspry.com/ | grep -c "maintenance-notice"
```

That command was **wrong by design** and will read `0` forever:

1. PR #104 (`b99b827`, merged 2026-12-12 02:54:28Z) initially hard-coded a banner strip across 22 public pages.
2. Twelve minutes later, PR #105 (`bda7a93`, merged 2026-12-12 03:06:52Z) reverted #104's site-wide strip on the owner's 11 Dec 2026 override: *"u need to make the maintenance thing easy to switch on and off ----every page better not be hardcoded by hand and it needs to just be at the checkout form for the blueprint."*
3. Any check that greps static page HTML for `maintenance-notice` measures an outcome that PR #105 deliberately removed. Zero matches on `/` (and every other sitemap page) is the required state, not a defect.

## Corrected outcome and live proof command

**Corrected outcome:** While new Blueprint orders are paused, the maintenance notice is shown at the Blueprint checkout form on `wekeepyouspry.com`, and no page hard-codes it.

**Live proof command:**

```sh
node scripts/check-live.mjs https://wekeepyouspry.com
```

This is the repo's existing live read-back (also run by `.github/workflows/deploy.yml` on every branch preview and after every production deploy). It checks:

1. `GET /api/funnel/terms?kind=assessment` returns `200` with a boolean `checkout_enabled` (on branch previews run with `--compare https://wekeepyouspry.com`, previews leave `SPRY_FUNNEL_ENABLED` off and return `503`, so the check verifies `checkout_enabled` on the compared production host while checking the preview's own HTML, JS, CSS, and sitemap pages).
2. `GET /ai-opportunity-assessment` returns `200`, contains `#direct-purchase`, `#purchase-terms`, and `#purchase-status`, and links both `/assets/direct-checkout.js` and `/assets/purchase.css` (parsed dynamically from the page so `?v=` cache-busts stay current).
3. The deployed checkout script contains `if(!d.checkout_enabled)`, `className='maintenance-notice'`, and `form.before(notice)` in order before `button.disabled=false;`.
4. The deployed stylesheet contains `.maintenance-notice{`.
5. Every URL in `/sitemap.xml` returns `200` and contains **zero** hard-coded `maintenance-notice` strings.

Offline source parity is pinned by `scripts/maintenance-switch-test.mjs` inside `npm test`.

## Fresh independent evidence (2026-12-13, production, read-only)

Verified directly against `https://wekeepyouspry.com` on 2026-12-13:

- `GET /` → `200`, no `maintenance-notice` in HTML (correct per PR #105).
- `GET /api/funnel/terms?kind=assessment` → `200`, `"checkout_enabled": false`.
- `GET /ai-opportunity-assessment` → `200`, contains `id="direct-purchase"`, `id="purchase-terms"`, `id="purchase-status"`, and loads `/assets/direct-checkout.js?v=5` and `/assets/purchase.css?v=5`.
- `GET /assets/direct-checkout.js?v=5` → `200`, byte-identical to `origin/main`, containing `if(!d.checkout_enabled)` → `notice.className='maintenance-notice'` → `form.before(notice)` → `return` before `button.disabled=false;` with `load()` invoked at top level.
- `GET /assets/purchase.css?v=5` → `200`, carries `.maintenance-notice{margin:0 0 16px;padding:13px 15px;background:#101418;color:#fff;border-radius:4px;font-weight:600;font-size:15px;line-height:1.45}`.
- `node scripts/check-live.mjs https://wekeepyouspry.com` → exit `0`, reporting `checkout_enabled=false`, notice wired at the Blueprint checkout form, and `0` of `106` sitemap pages hard-coding it.

## Scope limits

- `scripts/check-live.mjs` verifies the live deployment contract via HTTP fetch without adding a browser dependency to the public read-back path.
- `POST /api/concierge` returning `503` (noted in the same PR #104 comment) is a separate live defect outside this repair and was not re-tested here so read-only verification does not spend production Workers AI quota.
