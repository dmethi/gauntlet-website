#!/usr/bin/env bash
# Run the check on a clean, pushed HEAD, then post a `signoff` commit status.
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ -n "$(git status --porcelain)" ]]; then
  echo "signoff: working tree is dirty; commit or move changes first" >&2
  exit 1
fi
sha="$(git rev-parse HEAD)"
git fetch --quiet origin
if [[ -z "$(git branch -r --contains "$sha")" ]]; then
  echo "signoff: $sha is not pushed; push the branch first" >&2
  exit 1
fi

scripts/check.sh

repo="$(gh repo view --json nameWithOwner -q .nameWithOwner)"
gh api --silent "repos/$repo/statuses/$sha" \
  -f state=success -f context=signoff \
  -f description="scripts/check.sh passed on $(hostname -s)"
echo "signoff: posted for $sha"
