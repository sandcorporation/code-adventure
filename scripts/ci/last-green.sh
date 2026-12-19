#!/usr/bin/env bash
# 마지막으로 full-check 잡이 초록(success)이었던 main 커밋 sha 를 찍는다. main 에서 돈 run 만 센다(브랜치 run 은 초록이어도 안 센다). 없으면 아무것도 찍지 않는다.
# 건너뛴 run 은 full-check 잡이 skipped 라서 셈에 들지 않는다(걸린 시간 45초 이하 run 은 jobs 조회 없이 거른다).
# 필요: GH_TOKEN, GITHUB_REPOSITORY, (선택) GITHUB_RUN_ID — 지금 도는 run 은 뺀다.
set -euo pipefail
repo="${GITHUB_REPOSITORY:?}"
self="${GITHUB_RUN_ID:-0}"
runs=$(gh api "repos/$repo/actions/workflows/full-check.yml/runs?branch=main&status=success&per_page=100" \
  --jq ".workflow_runs[] | select(.id != $self) | select(.head_branch == \"main\") | select((.updated_at|fromdate) - (.run_started_at|fromdate) > 45) | \"\(.id) \(.head_sha)\"")
while read -r id sha; do
  [[ -z "${id:-}" ]] && continue
  n=$(gh api "repos/$repo/actions/runs/$id/jobs" \
    --jq '[.jobs[] | select(.name == "full-check" and .conclusion == "success")] | length')
  if [[ "$n" == "1" ]]; then
    echo "$sha"
    exit 0
  fi
done <<< "$runs"
