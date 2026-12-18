#!/usr/bin/env bash
# 빨간 run 의 잡 요약에 「마지막 초록 이후 커밋 목록」을 남긴다(범인 찾기용).
# 사용: commits-since-green.sh <마지막 초록 sha 또는 빈 값>   — 요약은 $GITHUB_STEP_SUMMARY(없으면 표준 출력)
set -euo pipefail
last="${1:-}"
out="${GITHUB_STEP_SUMMARY:-/dev/stdout}"
{
  echo "## 마지막 초록 이후 커밋"
  if [[ -n "$last" ]] && git cat-file -e "$last^{commit}" 2>/dev/null; then
    echo "마지막 초록: \`${last:0:10}\`"
    echo
    git log --format='- `%h` %s' "$last..HEAD"
  else
    echo "마지막 초록 run 이 없다. 최근 커밋 20개:"
    echo
    git log -20 --format='- `%h` %s'
  fi
} >> "$out"
