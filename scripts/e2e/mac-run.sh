#!/usr/bin/env bash
# Mac run of the acceptance harness on a throwaway local stack (the CI e2e job, step for step).
# Run under the Boss OS vault so keys arrive unseen:
#   cd ~/GitHub/boss-os && npm run -s vault:run -- bash <repo>/scripts/e2e/mac-run.sh <evidence-dir> [harness flags...]
# Flags: --browser (hosted page, typed TEST card: the recorded proof) | --api-pay | --fulfillment ... (paid AI: Claude
# writes, Gemini checks, gpt-4.1-mini comparison; needs WKYS_ACCEPTANCE_PAID_AI_ALLOW on the command, see
# scripts/e2e/paid-ai-gate.mjs; without it the runner stops by name). WKYS_ACCEPTANCE_PAID_AI_MAX_USD=<n> lowers the
# per-run dollar cap below $100 (never raises it; a bad value is refused as PAID_AI_CAP_INVALID).
# Stripe TEST key only; local Supabase + Mailpit only; everything is torn down on exit.
set -euo pipefail
repo=$(cd "$(dirname "$0")/../.." && pwd)
evidence=${1:?evidence dir (absolute, outside the repo) required}; shift
case "$evidence" in /*) ;; *) echo "evidence dir must be absolute" >&2; exit 2;; esac
case "$evidence/" in "$repo"/*) echo "evidence dir must be outside the repo" >&2; exit 2;; esac
mkdir -p "$evidence"; chmod 700 "$evidence"
# psql comes from Homebrew libpq (keg-only), which is not on PATH by default.
[ -x /opt/homebrew/opt/libpq/bin/psql ] && export PATH="/opt/homebrew/opt/libpq/bin:$PATH"
command -v psql >/dev/null || { echo "NAMED STOP PSQL_MISSING: brew install libpq" >&2; exit 2; }
for tool in supabase stripe docker; do command -v "$tool" >/dev/null || { echo "NAMED STOP TOOL_MISSING: $tool" >&2; exit 2; }; done
docker info >/dev/null 2>&1 || { echo "NAMED STOP DOCKER_DOWN: start Docker (colima start)" >&2; exit 2; }
# Paid TEST p4 on b4cdbc9 (11 Dec 2026): the checkout had no node_modules and the run failed after its paid Blueprint, at
# import('playwright'). Every package the harness imports must resolve before anything is spent: installed from this
# checkout's own lockfile (npm ci) when missing, and a named stop if it still does not resolve.
if ! missing=$(node "$repo/scripts/e2e/deps-preflight.mjs" "$repo"); then
  echo "harness packages missing ($missing): npm ci in $repo" >&2
  (cd "$repo" && npm ci --no-audit --no-fund >/dev/null) || true
  missing=$(node "$repo/scripts/e2e/deps-preflight.mjs" "$repo") || { echo "NAMED STOP DEPS_MISSING: $missing" >&2; exit 2; }
fi
# Local Supabase will not start under ~4 GiB (5 Dec 2026: two runs died at 2.8 GiB before any AI call).
mem=$(docker info --format '{{.MemTotal}}' 2>/dev/null || echo 0)
[ "${mem:-0}" -ge 4000000000 ] || { echo "NAMED STOP DOCKER_MEMORY_LOW: Docker has $((mem/1048576)) MiB; run: colima stop && colima start --memory 6 --cpu 4" >&2; exit 2; }
export WKYS_STRIPE_TEST_SECRET="${STRIPE_WKYS_TEST_SECRET_KEY:-}"
# SignWell: the $8,500 agreement is created and signed in TEST MODE only (the capability sends test_mode:true).
export WKYS_ACCEPTANCE_SIGNWELL_KEY="${SIGNWELL_WKYS_API_KEY:-}"
[ "${#WKYS_ACCEPTANCE_SIGNWELL_KEY}" -ge 16 ] || { echo "NAMED STOP SIGNWELL_KEY_MISSING: run under vault:run (SIGNWELL_WKYS_API_KEY)" >&2; exit 2; }
case "$WKYS_STRIPE_TEST_SECRET" in sk_test_*|rk_test_*) ;; *) echo "NAMED STOP STRIPE_TEST_KEY_MISSING: run under vault:run (STRIPE_WKYS_TEST_SECRET_KEY)" >&2; exit 2;; esac
for a in "$@"; do if [ "$a" = "--delivery" ]; then
  # Local Mailpit sink for the scheduler lane; then one marked TEST copy of the captured email through real Resend
  # (wekeepyouspry.com sender) to delivered@resend.dev and, if WKYS_ACCEPTANCE_RESEND_TEST_INBOX is set, that one inbox.
  export WKYS_ACCEPTANCE_DELIVERY_APPROVAL=LOCAL_SINK_NO_RELAY_NO_BOOKINGS
  case "${RESEND_WKYS_API_KEY:-}" in re_*) export WKYS_ACCEPTANCE_RESEND_TEST_KEY="$RESEND_WKYS_API_KEY";; *) echo "NAMED STOP RESEND_KEY_MISSING: run under vault:run (RESEND_WKYS_API_KEY)" >&2; exit 2;; esac
fi; done
for a in "$@"; do if [ "$a" = "--fulfillment" ] && [ -n "${WKYS_ACCEPTANCE_AI_REPLAY_DIR:-}" ]; then
  # $0 replay (scripts/e2e/ai-replay.mjs): saved answers, no model network, no real key reaches the harness.
  case "$WKYS_ACCEPTANCE_AI_REPLAY_DIR" in /*) ;; *) echo "WKYS_ACCEPTANCE_AI_REPLAY_DIR must be absolute" >&2; exit 2;; esac
  unset ANTHROPIC_API_KEY ANTHROPIC_WKYS_API_KEY GEMINI_WKYS_API_KEY GEMINI_API_KEY PBS_GEMINI_API_KEY OPENAI_API_KEY WKYS_ACCEPTANCE_PAID_AI_ALLOW
  export WKYS_ACCEPTANCE_EVIDENCE_DIR="$evidence"
elif [ "$a" = "--fulfillment" ]; then
  # Claude writes the Blueprint, Gemini (a different company) checks it, gpt-4.1-mini writes one more for comparison.
  # All three pass one gate: 30 calls and $100 per run, as production (scripts/e2e/paid-ai-gate.mjs).
  # Read gate (her ruling 5 Dec 2026): every output of the previous paid batch read and fixed first (scripts/e2e/read-gate.mjs).
  node "$repo/scripts/e2e/read-gate.mjs" "$evidence" "$repo" || exit 2
  [ "${WKYS_ACCEPTANCE_PAID_AI_ALLOW:-}" = "PAID_AI_TEST_CALLS_MAX_30_USD_1000" ] || { echo "NAMED STOP PAID_AI_SWITCH_OFF: set WKYS_ACCEPTANCE_PAID_AI_ALLOW=PAID_AI_TEST_CALLS_MAX_30_USD_1000 on the command to run paid AI calls" >&2; exit 3; }
  # Claude key: WKYS's own (ANTHROPIC_WKYS_API_KEY), the one the live site writes with, so a test runs exactly as live and
  # spends only inside the We Keep You Spry workspace's own monthly limit. The shared ANTHROPIC_API_KEY is never used here.
  case "${ANTHROPIC_WKYS_API_KEY:-}" in sk-ant-*) ;; *) echo "NAMED STOP ANTHROPIC_KEY_MISSING: run under vault:run (ANTHROPIC_WKYS_API_KEY)" >&2; exit 2;; esac
  # Gemini key chosen by its vault NAME only (her yes 4 Dec 2026: the Peace Be Still paid-tier key may run the WKYS check).
  # Default is WKYS's own key, the one the live site checks with (GEMINI_WKYS_API_KEY, "WKYS-key" in the paid
  # PBS WKYS PRODUCTION project, Tier 2; her AI Studio screenshots 11 Dec 2026), so a test runs exactly as live.
  # PBS_GEMINI_API_KEY (same paid project) stays allowed; GEMINI_API_KEY is free tier (429 free_tier, 5 Dec 2026) and is refused.
  gemini_name="${WKYS_GEMINI_KEY_NAME:-GEMINI_WKYS_API_KEY}"
  case "$gemini_name" in GEMINI_WKYS_API_KEY|PBS_GEMINI_API_KEY) ;; *) echo "NAMED STOP GEMINI_KEY_NAME_NOT_ALLOWED: $gemini_name" >&2; exit 2;; esac
  gemini_key="${!gemini_name:-}"
  case "$gemini_key" in AIza*|AQ.*) ;; *) echo "NAMED STOP GEMINI_KEY_MISSING: run under vault:run ($gemini_name)" >&2; exit 2;; esac
  case "${OPENAI_API_KEY:-}" in sk-*) ;; *) echo "NAMED STOP OPENAI_KEY_MISSING: run under vault:run (OPENAI_API_KEY, comparison only)" >&2; exit 2;; esac
  export WKYS_ACCEPTANCE_ANTHROPIC_KEY="$ANTHROPIC_WKYS_API_KEY" WKYS_ACCEPTANCE_GEMINI_KEY="$gemini_key"
  export WKYS_ACCEPTANCE_CLAUDE_MODEL=claude-opus-5-5 WKYS_ACCEPTANCE_GEMINI_MODEL=gemini-3.1-pro-preview
  export WKYS_ACCEPTANCE_AI_KEY="$OPENAI_API_KEY" WKYS_ACCEPTANCE_AI_APPROVAL=DEDICATED_TEST_PROJECT_BOUNDED_SYNTHETIC_ONLY
  export WKYS_ACCEPTANCE_AI_MODEL=gpt-4.1-mini                                         # comparison writer (the old production default)
  export WKYS_ACCEPTANCE_AI_INPUT_RATE="${WKYS_ACCEPTANCE_AI_INPUT_RATE:-1}"             # gpt-4.1-mini $0.40/M in, rounded up to 1 microUSD/token
  export WKYS_ACCEPTANCE_AI_OUTPUT_RATE="${WKYS_ACCEPTANCE_AI_OUTPUT_RATE:-2}"           # $1.60/M out, rounded up to 2
  # The database's per-Blueprint budget is production's own, $100 (GENEROUS_BUDGET in activation/acceptance-inventory.mjs),
  # so a TEST run is refused where production would be and nowhere else. It was $10: paid TEST run on 12b7acb
  # (6 Dec 2026) failed its retry with BUDGET_OR_LEASE_BLOCKED, a refusal production would not have made. Real spend stays
  # capped at $100 a run by paid-ai-gate.mjs (MAX_USD), which refuses by name (PAID_AI_USD_CAP) before any call passes it.
  export WKYS_ACCEPTANCE_AI_BUDGET_MICROUSD="${WKYS_ACCEPTANCE_AI_BUDGET_MICROUSD:-1000000000}"
  export WKYS_ACCEPTANCE_EVIDENCE_DIR="$evidence"
fi; done
acct=$(curl -sf --max-time 20 -u "$WKYS_STRIPE_TEST_SECRET:" https://api.stripe.com/v1/account | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{const a=JSON.parse(d);if(!/^acct_/.test(a.id||''))process.exit(1);console.log(a.id)})")
export WKYS_STRIPE_TEST_ACCOUNT_ID="$acct"
work=$(mktemp -d); listen_pid=""
# A failed run always says so in its log (Rule 0), so the read gate lists it even when a plain error ended it
# (paid batch on 76d8e89: p1 died on a Node stack trace with no FAILED line).
cleanup(){ st=$?; [ -n "$listen_pid" ] && kill "$listen_pid" 2>/dev/null || true; (cd "$work/sb" 2>/dev/null && supabase stop --no-backup >/dev/null 2>&1) || true; rm -rf "$work"; [ "$st" -eq 0 ] || echo "FAILED mac-run exit $st" >&2; }
trap cleanup EXIT
mkdir -p "$work/sb" && cd "$work/sb"
supabase init --force >/dev/null
cfg=supabase/config.jsonc; [ -f "$cfg" ] || cfg=supabase/config.toml
if [ "${cfg##*.}" = "jsonc" ]; then
  sed -i '' -E 's#"site_url": "[^"]*"#"site_url": "http://127.0.0.1:8788"#; s#"additional_redirect_urls": \[[^]]*\]#"additional_redirect_urls": ["http://127.0.0.1:8788/client"]#' "$cfg"
  grep -q '"site_url": "http://127.0.0.1:8788"' "$cfg" || { echo "auth site_url not set" >&2; exit 1; }
  # The owner releases a Blueprint only from an authenticator (aal2) session; the CLI ships TOTP switched off.
  node -e 'const fs=require("fs"),f=process.argv[1];const c=JSON.parse(fs.readFileSync(f,"utf8").replace(/^\s*\/\/.*$/gm,"").replace(/,(\s*[}\]])/g,"$1"));c.auth.mfa.totp={...c.auth.mfa.totp,enroll_enabled:true,verify_enabled:true};fs.writeFileSync(f,JSON.stringify(c,null,2))' "$cfg" || { echo "auth TOTP not enabled" >&2; exit 1; }
else
  sed -i '' -E 's#^site_url = .*#site_url = "http://127.0.0.1:8788"#; s#^additional_redirect_urls = .*#additional_redirect_urls = ["http://127.0.0.1:8788/client"]#' "$cfg"
  grep -q '^site_url = "http://127.0.0.1:8788"' "$cfg" || { echo "auth site_url not set" >&2; exit 1; }
  # The owner releases a Blueprint only from an authenticator (aal2) session; the CLI ships TOTP switched off.
  sed -i '' -E '/^\[auth\.mfa\.totp\]/,/^\[/{s/^enroll_enabled = false/enroll_enabled = true/;s/^verify_enabled = false/verify_enabled = true/;}' "$cfg"
  [ "$(sed -n '/^\[auth\.mfa\.totp\]/,/^\[/p' "$cfg" | grep -c '_enabled = true')" = 2 ] || { echo "auth TOTP not enabled" >&2; exit 1; }
fi
# Every run starts from an empty disposable database. A killed run never reaches its exit trap, and its stack (same
# project id) stays up with its data: paid batch on 76d8e89, p1 was refused "already contains WKYS objects".
supabase stop --no-backup >/dev/null 2>&1 || true
supabase start -x studio,imgproxy,edge-runtime,logflare,vector,realtime,supavisor >/dev/null
env_lines=$(supabase status -o env | node "$repo/scripts/e2e/supabase-env.mjs") || { echo "supabase status unreadable" >&2; exit 1; }
eval "$env_lines"
export WKYS_ACCEPTANCE_DB_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres WKYS_ACCEPTANCE_DB_CONFIRM=DISPOSABLE:127.0.0.1:54322/postgres WKYS_ACCEPTANCE_LOCAL_STACK=DISPOSABLE_LOCAL_SUPABASE_MAILPIT
cd "$repo"
node scripts/stage-a-db-acceptance.mjs --clean
secret=$(stripe listen --api-key "$WKYS_STRIPE_TEST_SECRET" --print-secret)
case "$secret" in whsec_*) export WKYS_STRIPE_TEST_WEBHOOK_SECRET="$secret";; *) echo "Stripe CLI gave no webhook secret" >&2; exit 1;; esac
stripe listen --api-key "$WKYS_STRIPE_TEST_SECRET" --events payment_intent.payment_failed,checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,checkout.session.expired,charge.refunded,charge.dispute.created,charge.dispute.closed --forward-to http://127.0.0.1:8788/api/funnel/webhook > "$work/listen.log" 2>&1 &
listen_pid=$!
for _ in $(seq 1 90); do grep -q "Ready!" "$work/listen.log" && break; sleep 1; done
grep -q "Ready!" "$work/listen.log" || { echo "stripe listen not ready in 90 s" >&2; exit 1; }
while IFS= read -r line; do case "$line" in WKYS_*=*) export "$line";; esac; done < <(python3 scripts/e2e/build-candidate.py "$work/candidate")
npm run -s build >/dev/null
rc=0; node scripts/p0-local-payment-acceptance.mjs --run "$@" || rc=$?
if [ "$rc" -ne 0 ]; then
  # The database's own refusal (RAISE text and failing statement name only, synthetic run) so a failed stage is read, not re-run blind.
  db=$(docker ps --format '{{.Names}}' | grep -E '^supabase_db_' | head -1)
  [ -n "$db" ] && docker logs "$db" 2>&1 | grep -E 'ERROR:|EXCEPTION|STATEMENT:  select \* from "public"\."spry_' | grep -oE 'ERROR: .{0,160}|"spry_[a-z_]+"' | tail -40 > "$evidence/db-errors.log" || true
fi
cp .wkys-acceptance/*.json "$evidence/" 2>/dev/null || true
exit "$rc"
