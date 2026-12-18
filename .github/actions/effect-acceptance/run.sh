#!/usr/bin/env bash
set -euo pipefail
action_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
code=0
result="$(python3 "$action_dir/../../../src/agenda_intelligence/effect_acceptance.py" \
  --expectation="${AGENDA_EXPECTATION:?Expected JSON input path}" \
  --observation="${AGENDA_OBSERVATION:?Observation JSON input path}")" || code=$?
printf '%s\n' "$result"
if [[ -n "${GITHUB_OUTPUT:-}" && -n "$result" ]]; then
  printf 'result=%s\n' "$result" >> "$GITHUB_OUTPUT"
fi
exit "$code"
