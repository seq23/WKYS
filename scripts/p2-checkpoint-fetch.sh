#!/usr/bin/env bash
# Read one exact work-branch ref, distinguishing absence from transport failure.
set -euo pipefail
: "${GH_TOKEN:?Read token required}"
ref=refs/heads/work/wkys-acquisition-checkpoint
tracking=refs/remotes/origin/work/wkys-acquisition-checkpoint
header="AUTHORIZATION: basic $(printf 'x-access-token:%s' "$GH_TOKEN" | base64 | tr -d '\n')"
# Token header exists only in this subprocess; never persist credentials.
set +e
remote=$(git -c "http.extraheader=$header" ls-remote --exit-code --refs origin "$ref")
rc=$?
set -e
case "$rc" in
  0) git -c "http.extraheader=$header" fetch --no-tags origin "$ref:$tracking" ;;
  2) git update-ref -d "$tracking" ;;
  *) exit "$rc" ;;
esac
