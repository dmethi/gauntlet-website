#!/usr/bin/env bash
# Merge a PR only when its head commit has a passing signoff and Vercel status.
# GitHub Free cannot require checks on private repos, so this is the gate.
set -euo pipefail
pr="${1:?usage: scripts/merge-pr.sh <pr-number>}"
repo="$(gh repo view --json nameWithOwner -q .nameWithOwner)"
sha="$(gh pr view "$pr" --json headRefOid -q .headRefOid)"

state_of() {
  gh api "repos/$repo/commits/$sha/status" \
    -q ".statuses[] | select(.context == \"$1\") | .state" | head -1
}
signoff="$(state_of signoff)"
vercel="$(state_of Vercel)"
if [[ "$signoff" != success || "$vercel" != success ]]; then
  echo "merge-pr: $sha not ready (signoff=${signoff:-missing}, Vercel=${vercel:-missing})" >&2
  exit 1
fi
branch="$(gh pr view "$pr" --json headRefName -q .headRefName)"
gh pr merge "$pr" --squash --match-head-commit "$sha"
# Delete through the API: `--delete-branch` also checks out main locally, which fails in a worktree.
gh api --silent -X DELETE "repos/$repo/git/refs/heads/$branch"
