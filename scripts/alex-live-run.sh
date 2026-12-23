#!/usr/bin/env bash
# The one place the post-deploy and 6-hourly workflows run Alex's check (so a test can run it for real).
#   scripts/alex-live-run.sh            ask him one real question (costs neurons from the shared free allowance)
#   scripts/alex-live-run.sh --no-model read his setup only, no model call
# Exit 0 = proven; 3 is turned into a warning and exit 0 (the free AI allowance is used up until 00:00 UTC: Alex was NOT tested); anything else stays red.
# The exit code is read with "|| rc=": under "bash -eo pipefail" (the Actions default) a failing pipeline ends the step before a plain "rc=${PIPESTATUS[0]}" runs.
# Writes rc=<code> to $GITHUB_OUTPUT and the check's lines to $GITHUB_STEP_SUMMARY and $ALEX_LIVE_OUT when those are set.
set -eo pipefail
rc=0
node scripts/live-endpoints-check.mjs https://wekeepyouspry.com "$@" | tee -a "${GITHUB_STEP_SUMMARY:-/dev/null}" "${ALEX_LIVE_OUT:-/dev/null}" || rc=${PIPESTATUS[0]}
echo "rc=$rc" >> "${GITHUB_OUTPUT:-/dev/null}"
if [ "$rc" = 3 ]; then echo "::warning::ALEX_NOT_TESTED free AI allowance used up until 00:00 UTC"; exit 0; fi
exit "$rc"
