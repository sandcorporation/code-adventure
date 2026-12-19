#!/usr/bin/env bash
# 설치본 길 시험: 설치 묶음을 만들고, 그 묶음만으로(저장소 소스 없이) Docker 로 띄워 브라우저로 끝까지 누른다.
# 사용: scripts/install/e2e.sh [이미지 이름 [버전]]      기본: dungeon-install-e2e 0.0.0-e2e
# 이미지 <이름>:<버전> 이 없으면 Dockerfile 로 지금 만든다(CI 는 미리 만들어 둔다).
# 환경 변수: INSTALL_PROJECT(compose 프로젝트 이름, 기본 dungeon-install-e2e) · SHOTS_DIR(단계 사진 폴더, 기본 web/test-results/install-shots)
# 끝나면(실패해도) 스택을 지운다(down -v). 먼저 `./gradlew runtimeDeps`(제3자 목록의 입력)를 돌려 둔다.
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
name="${1:-dungeon-install-e2e}"
version="${2:-0.0.0-e2e}"
project="${INSTALL_PROJECT:-dungeon-install-e2e}"
work="$(mktemp -d)"
port="$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])')"
password="$(python3 -c 'import secrets; print(secrets.token_urlsafe(12))')"

compose=()
cleanup() {
  if [[ ${#compose[@]} -gt 0 ]]; then "${compose[@]}" down -v >/dev/null 2>&1 || true; fi
  rm -rf "$work"
}
trap cleanup EXIT

if ! docker image inspect "$name:$version" >/dev/null 2>&1; then
  echo "이미지 $name:$version 을 만든다"
  docker build -t "$name:$version" "$root"
fi

# 학원이 받는 꼴: 묶음 zip 하나를 빈 폴더에 풀고, 그 폴더의 compose.yaml·env.example·문서만 쓴다.
"$root/scripts/install/make-bundle.sh" "v$version" "$name" "$work/out"
mkdir "$work/install"
(cd "$work/install" && unzip -q "$work/out/dungeon-install-v$version.zip")
dir="$work/install/dungeon-install-v$version"
# 대응 소스가 실제로 들었는지 풀어서 본다(javac 본체 com/sun/tools/javac 소스, 판 대조).
node "$root/scripts/install/check-bundle.mjs" "$dir"
cp "$dir/env.example" "$dir/.env"
sed -i.bak "s/^DUNGEON_ADMIN_PASSWORD=.*/DUNGEON_ADMIN_PASSWORD=$password/; s/^# DUNGEON_PORT=.*/DUNGEON_PORT=$port/; s/^BRAND_CONTACT_EMAIL=.*/BRAND_CONTACT_EMAIL=e2e-owner@example.invalid/" "$dir/.env"

compose=(docker compose -p "$project" --project-directory "$dir" -f "$dir/compose.yaml")
"${compose[@]}" up -d --wait --wait-timeout 180

cd "$root/web"
[[ -d node_modules ]] || npm ci
export INSTALL_URL="http://127.0.0.1:$port" INSTALL_ADMIN_PASSWORD="$password"
export SHOTS_DIR="${SHOTS_DIR:-$root/web/test-results/install-shots}"
npm run e2e:install
echo "단계 사진: $SHOTS_DIR"

# 백업·되살리기: 진도를 쓰고(WAL 에 있다) → backup.sh → 더 쓰고 → down -v 로 데이터를 지운 새 서버에 restore.sh
# → 진도가 백업 시점과 같고 관리자·학생 로그인이 된다. 묶음의 두 스크립트를 그대로 쓴다.
export RESTORE_STATE="$work/restore-state.json" COMPOSE_PROJECT_NAME="$project"
restore_step() { INSTALL_STEP="$1" npm run e2e:install:restore; }
restore_step before
"$dir/backup.sh" "$work/backup.db"
[[ "$(stat -c %a "$work/backup.db")" == "600" ]] || { echo "백업 파일 권한이 600 이 아니다" >&2; exit 1; }
restore_step after-backup
"${compose[@]}" down -v
"$dir/restore.sh" "$work/backup.db"
restore_step verify
