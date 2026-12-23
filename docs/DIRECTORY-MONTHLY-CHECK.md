# Directory monthly check

`.github/workflows/directory-monthly-check.yml` runs `scripts/directory-monthly-check.mjs` on the 15th of every month (17:00 UTC), on demand (workflow_dispatch), and runs its offline test on every change to its own files.

What it reads: the 43 one-pagers in `site/directory-data.mjs` (63 distinct tool and source links) and the vendor price rows in `server/vendor-prices.mjs` behind the tools they name. Plain fetches only: no model, no paid API.

Exit codes (rule zero: it cannot pass while reading nothing):
- 0 `DIRECTORY_CHECK_OK`: every link answered, every tracked price was read by hand within 45 days or confirmed by today's page.
- 1 `DIRECTORY_PROBLEMS`: a dead link (404/410), or a price nobody read lately that today's page did not confirm.
- 2 `DIRECTORY_EMPTY`: fewer than 40 one-pagers or 50 links were read.
- 75 `LINKS_NOT_VERIFIED`: more than 25% of links could not be fetched (403, 429, 5xx, timeout). Unknown is never ok.

A moved link (other site, or a deep page sent to a front page) is listed as a warning, not a failure. The "searches with no one-pager" list is for a person to read; it never changes the exit code and nothing in it is published.

A red run opens (or comments on) one issue per month, "Directory monthly check: problems found YYYY-MM", with the report. Fixing a price means re-reading the vendor's own pricing page and changing the row in `server/vendor-prices.mjs` with its quote, source URL and date (see `scripts/vendor-library.mjs`).

## The monthly pull request

Every run that really read the directory and the web (green or red) also pushes `docs/directory-refresh/latest.md` to its own branch `work/wkys-directory-refresh` and opens one pull request to main (never a push to main, never auto-merged). The page lists each search no one-pager answers as a box to tick, with the nearest existing one-pager, and the whole check below it. Merging it changes nothing live. It writes no one-pager and changes no price: those are separate pull requests. A run that stopped (nothing read, or the web unreachable) writes no page and fails loudly (`REFRESH_NOT_WRITTEN`); if GitHub refuses the pull request (the repo setting that lets Actions create pull requests is off) the run fails with `REFRESH_PR_NOT_OPENED` and the page is on the branch. A pull request opened with the workflow token does not start CI on its own.
