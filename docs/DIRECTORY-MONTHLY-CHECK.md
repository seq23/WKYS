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

## The monthly refresh page

Every run that really read the directory and the web writes `directory-refresh.md` and posts it as the body of the month's issue ("Directory monthly check: problems found YYYY-MM" when the run is red, "Directory monthly refresh YYYY-MM" when it is green; a second run in the same month comments on the open issue). The same file and the report are kept as the run artifact `directory-monthly-check` for 90 days. The page lists each search no one-pager answers as a box to tick, with the nearest existing one-pager, a line for each price that no longer shows on the vendor's page, and the whole check below it. It changes nothing live, writes no one-pager and changes no price: those are separate pull requests by a person or a builder.

A run that stopped (nothing read, or the web unreachable) writes no page: it still posts the issue with the report and the run link, then fails loudly (`REFRESH_NOT_WRITTEN`).

The job holds `contents: read` and `issues: write` only. It fetches outside web pages, so it never pushes a branch, opens a pull request or merges anything (the repo setting that lets Actions create pull requests stays off).
