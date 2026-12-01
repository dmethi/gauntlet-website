#!/usr/bin/env bash
# Claude Code Stop hook: before an agent says it is done, lint, type-check and
# test any uncommitted or unmerged work. Exit 2 sends stderr back to the agent.
set -uo pipefail
cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/..}"

input="$(cat)"
# Block at most once per stop attempt so a failing check cannot loop forever.
if grep -Eq '"stop_hook_active"[[:space:]]*:[[:space:]]*true' <<<"$input"; then exit 0; fi

base="$(git merge-base HEAD origin/main 2>/dev/null || git rev-parse HEAD)"
changed="$( { git diff --name-only "$base"; git ls-files --others --exclude-standard; } | sort -u)"
[[ -z "$changed" ]] && exit 0

problems=""
uncommitted="$( { git diff --name-only HEAD; git ls-files --others --exclude-standard; } | sort -u)"
config="$(grep -E '^(oxlint\.config\.ts|\.oxfmtrc\.jsonc?|\.gitleaks\.toml|(.*/)?tsconfig[^/]*\.json|(.*/)?vitest\.config\.ts|knip\.jsonc?)$' <<<"$uncommitted" || true)"
if [[ -n "$config" ]]; then
  problems+=$'Lint/format/type config changed. Tell Dhruv explicitly what changed and why; never loosen a rule to make findings pass:\n'"$config"$'\n\n'
fi

# The ratchet list in oxlint.config.ts turns rules off per path. Paths may only be removed.
ratchet_paths() { sed -n '/^const ratchetPending = \[/,/^\];/p' | grep -E "^[[:space:]]+'" | sort -u; }
if git cat-file -e "$base:oxlint.config.ts" 2>/dev/null \
  && git show "$base:oxlint.config.ts" | grep -q '^const ratchetPending'; then
  ratchet_added="$(comm -13 <(git show "$base:oxlint.config.ts" | ratchet_paths) <(ratchet_paths < oxlint.config.ts))"
  if [[ -n "$ratchet_added" ]]; then
    problems+=$'Paths were added to the oxlint ratchet list. Remove paths only; never add one:\n'"$ratchet_added"$'\n\n'
  fi
fi

run() {
  local out
  if ! out="$("$@" 2>&1)"; then problems+="\$ $*"$'\n'"$(tail -40 <<<"$out")"$'\n\n'; fi
}
run pnpm exec oxlint --type-aware --deny-warnings
run pnpm exec oxfmt --check
for d in apps/web apps/server apps/sim-engine packages/lib packages/models packages/tokens packages/types packages/ui; do
  pushd "$d" >/dev/null && run pnpm exec tsc --noEmit -p . ; popd >/dev/null
done
run pnpm exec knip --no-progress
run pnpm -r --if-present test

if [[ -n "$problems" ]]; then
  printf 'Pre-merge check is not green yet. Fix these before finishing:\n\n%s' "$problems" >&2
  exit 2
fi
exit 0
