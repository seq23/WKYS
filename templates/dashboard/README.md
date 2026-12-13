# Private dashboard template (SPRY)

A secret-free template for the private dashboard in your SPRY AI Blueprint kit. One Cloudflare Worker serves the page and
your daily totals, behind Cloudflare Access (one-time PIN to your own email). Nothing here holds a key: your settings go
into Cloudflare's Variables and Secrets, never into this repo.

Follow `dashboard/SETUP.md` in your kit: it walks through this in your recommended mode (web, desktop app or terminal).

- `wrangler.jsonc` the Worker's settings (your only edit: the D1 and KV ids)
- `src/worker.js` the login check, the totals API and the daily row
- `public/` the page (numbers as text, readable at 320 px, light and dark)
- `schema.sql` paste once into your D1 console
- `verify.mjs` terminal mode: the four login checks
