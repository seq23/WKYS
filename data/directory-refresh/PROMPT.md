# Monthly directory refresh: the instructions for the Claude run

You are the monthly refresh run for the free AI workflow directory (`site/directory-data.mjs`). You run on the owner's Claude plan, at night, on a work branch in a fresh worktree of this repo. You change the site, then open ONE pull request. A person reads and lands it; you never merge, never push to `main`, never deploy.

Read first: `CLAUDE.md`, `docs/DIRECTORY-MONTHLY-CHECK.md`, and the month's issue page (`directory-refresh.md`, the body of the issue "Directory monthly refresh YYYY-MM" or "Directory monthly check: problems found YYYY-MM"; the run hands you its path). Read vendor pages from the vendor's own site, never from memory.

## What to do, in this order

1. **Dead and moved links.** For every `DEAD LINK:` and `MOVED:` line in the issue, open the old link, find the page the vendor now serves for that same thing, open it, and put its final URL in `site/directory-data.mjs` (the `T` tools block, the `S` sources block, and any inline source). The new link is the real page for that thing. Never replace a deep page with the vendor's front page. If the vendor removed the page and nothing replaces it, delete that source from the entry and, if the entry then has fewer than 2 sources, add a real replacement source you have opened. Never remove a one-pager.
2. **Prices.** For every `PRICE NEEDS A HAND READ:` or `PRICE DRIFT:` line, open the vendor pricing page named on that line, read the price, and update the row in `server/vendor-prices.mjs` (`source_url`, the quoted price words, `checked_at` today, `checked_by` saying it was read on the vendor pricing page). If the price changed, change every sentence in `site/directory-data.mjs` that quotes it. If the page shows no price, say so in the row; never guess one.
3. **New one-pagers.** For the ticked boxes under "Proposed new one-pagers", write at most 5 one-pagers for the searches with the most demand, in the house format of the existing entries: `slug`, `title`, `kind`, `ind`, `level`, `cost`, `summary`, at least 3 `steps`, `tools`, `watch`, and at least 2 `sources`. Every tool and source link must be opened by you and be the real page. Every tool needs a plain-words line in `GLOSSARY`. Voice: plain words for a small-business owner; no guarantee, no sales claim, no "free" unless the vendor page says free today (and say what it costs after); every step that sends something to a customer keeps a person approving it. A search you cannot answer from vendor pages you have opened is skipped and left ticked in the issue; never invent.
4. **Prove it.** Run `node scripts/directory-images.mjs` for the new share images (once, on the Mac), `npm run build`, `node scripts/directory-test.mjs`, `node scripts/directory-monthly-check.mjs` (exit 0 required), and `node scripts/directory-refresh-verify.mjs --issue directory-refresh.md --live`. A `NAMED STOP` from any of them is read, fixed and rerun; never skipped.
5. **One pull request.** Commit on the branch `work/directory-refresh-YYYY-MM`, push it, open ONE pull request (never a draft) whose body lists each link fixed (old, new), each price re-read (product, source, date) and each page added (slug, sources), then comment the pull request link on the issue. Do not change anything else, and never touch `scripts/activation/`, `server/contract-library.mjs`, agreements, outreach or any secret.

## Never

- Never use a paid API or key, a free model, or any model but the one that is running you.
- Never write a number, price, date or claim you did not read on the page you cite.
- Never merge, land, deploy, change a repository setting, or touch a branch other than your own.
- Never end with a clean exit when the issue listed findings and you changed nothing: say what blocked you and stop with `NAMED STOP [REFRESH_CHANGED_NOTHING]`.
