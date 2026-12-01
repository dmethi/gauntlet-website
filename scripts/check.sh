#!/usr/bin/env bash
# The pre-merge check. Runs locally (no CI). The Vercel preview build covers `next build`.
set -euo pipefail
cd "$(dirname "$0")/.."

want="$(tr -d 'v \n' < .nvmrc)"
have="$(node -p 'process.versions.node.split(".")[0]')"
if [[ "$have" != "$want" ]]; then
  echo "check: Node $have is active but .nvmrc pins $want (run: mise install)" >&2
  exit 1
fi
if [[ -n "$(git status --porcelain)" ]]; then
  echo "check: working tree is dirty; commit or move changes first" >&2
  exit 1
fi

step() { printf '\n== %s\n' "$1"; }

# Workspace packages that have a tsconfig. Types resolve through built package output.
ts_dirs=(apps/web apps/server apps/sim-engine packages/lib packages/models packages/tokens packages/types packages/ui)

step prepare
(cd apps/server && pnpm exec prisma generate --schema=prisma/schema-historical.prisma >/dev/null)
(cd apps/web && pnpm exec prisma generate --schema=prisma/schema.prisma >/dev/null)
pnpm --filter "@gauntlet/web^..." --filter "@gauntlet/server^..." build >/dev/null

step oxlint;   pnpm exec oxlint --type-aware --deny-warnings
step oxfmt;    pnpm exec oxfmt --check
step tsc
for d in "${ts_dirs[@]}"; do
  echo "tsc: $d"
  (cd "$d" && pnpm exec tsc --noEmit -p .)
done
step knip;     pnpm exec knip --no-progress
step tests;    pnpm -r --if-present test
step gitleaks
base="$(git merge-base HEAD origin/main)"
if [[ "$base" != "$(git rev-parse HEAD)" ]]; then
  gitleaks git --no-banner --redact --log-opts="$base..HEAD"
fi
# `gitleaks dir` takes one path; several paths make it scan the whole cwd, build output included.
for d in apps packages scripts docs brand; do
  gitleaks dir --no-banner --redact --max-target-megabytes 2 -c .gitleaks.toml "$d"
done
printf '\ncheck: all passed\n'
