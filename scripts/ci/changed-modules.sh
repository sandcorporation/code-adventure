#!/usr/bin/env bash
# push 빠른 검사용: 바뀐 파일을 보고 돌릴 모듈을 $GITHUB_OUTPUT 에 쓴다.
# 사용: changed-modules.sh <이전 sha> <지금 sha>   (이전 sha 가 0 이거나 없으면 전부)
# 모듈 의존: engine 이 바뀌면 그것을 쓰는 backend 도 돈다(backend 가 engine 을 쓰기 시작하면 유효). levels/ 는 engine 시험의 입력이다.
set -euo pipefail
before="${1:-}"
after="${2:-HEAD}"
out="${GITHUB_OUTPUT:-/dev/stdout}"

engine=false backend=false web=false assets=false
if [[ -z "$before" || "$before" =~ ^0+$ ]] || ! git cat-file -e "$before^{commit}" 2>/dev/null; then
  engine=true backend=true web=true assets=true
else
  while IFS= read -r f; do
    case "$f" in
      levels/unlock-cases.json) engine=true backend=true web=true ;; # 열림 규칙 표: 화면 시험과 서버 시험이 같이 돈다
      engine/*|levels/*) engine=true backend=true ;;
      backend/*) backend=true ;;
      assets/*|THIRD_PARTY_NOTICES.md) assets=true ;;
      story.json) web=true backend=true ;; # 이야기 글·이름(화면)과 꾸미기 문턱(서버)
      web/*|brand.json) web=true ;;
      build.gradle.kts|settings.gradle.kts|gradle.properties|gradle/*|.github/*|scripts/ci/*)
        engine=true backend=true web=true assets=true ;;
    esac
  done < <(git diff --name-only "$before" "$after")
fi
{
  echo "engine=$engine"
  echo "backend=$backend"
  echo "web=$web"
  echo "assets=$assets"
} >> "$out"
