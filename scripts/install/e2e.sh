#!/usr/bin/env bash
# 설치본 길 시험: 설치 묶음을 만들고, 그 묶음만으로(저장소 소스 없이) Docker 로 띄워 브라우저로 끝까지 누른다.
# 사용: scripts/install/e2e.sh [이미지 이름 [버전]]      기본: dungeon-install-e2e 0.0.0-e2e
# 이미지 <이름>:<버전> 이 없으면 Dockerfile 로 지금 만든다(CI 는 미리 만들어 둔다).
# 환경 변수: INSTALL_PROJECT(compose 프로젝트 이름·볼륨 이름의 바탕, 기본 dungeon-install-e2e. 묶음의 .env 로 넘긴다 — compose 에 -p 를 주지 않는다,
#            폴더 이름이 바뀌어도 진도가 이어지는지(갱신 단계)를 묶음이 정한 이름으로 보려고) · SHOTS_DIR(단계 사진 폴더, 기본 web/test-results/install-shots)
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
# compose.yaml 이 TLS 프록시 신뢰·게시 주소를 설정대로 넘기는지(docker compose config, 컨테이너는 띄우지 않는다)
node --test "$root/scripts/install/compose.test.mjs"
# restore.sh 의 갈래(깨진 DB·중간 실패)를 가짜 docker 로 본다. 진짜 볼륨으로는 아래에서 한 번 더 돈다.
node --test "$root/scripts/install/restore.test.mjs"
cp "$dir/env.example" "$dir/.env"
# 학원 서버가 아닌 개발 PC 에서 도는 시험이라 진짜 설치(프로젝트 dungeon · 볼륨 dungeon-data)와 겹치지 않게 이름만 시험용으로 바꾼다.
printf 'DUNGEON_PROJECT=%s\nDUNGEON_VOLUME=%s-data\n' "$project" "$project" >> "$dir/.env"
sed -i.bak "s/^DUNGEON_ADMIN_PASSWORD=.*/DUNGEON_ADMIN_PASSWORD=$password/; s/^# DUNGEON_PORT=.*/DUNGEON_PORT=$port/; s/^BRAND_CONTACT_EMAIL=.*/BRAND_CONTACT_EMAIL=e2e-owner@example.invalid/" "$dir/.env"

compose=(docker compose --project-directory "$dir" -f "$dir/compose.yaml")
"${compose[@]}" up -d --wait --wait-timeout 180

cd "$root/web"
[[ -d node_modules ]] || npm ci
export INSTALL_URL="http://127.0.0.1:$port" INSTALL_ADMIN_PASSWORD="$password"
export SHOTS_DIR="${SHOTS_DIR:-$root/web/test-results/install-shots}"
npm run e2e:install
echo "단계 사진: $SHOTS_DIR"

# 백업·되살리기: 진도를 쓰고(WAL 에 있다) → backup.sh → 더 쓰고 → down -v 로 데이터를 지운 새 서버에 restore.sh
# → 진도가 백업 시점과 같고 관리자·학생 로그인이 된다. 묶음의 두 스크립트를 그대로 쓴다.
export RESTORE_STATE="$work/restore-state.json"
restore_step() { INSTALL_STEP="$1" npm run e2e:install:restore; }
restore_step before
"$dir/backup.sh" "$work/backup.db"
mode="$(stat -c %a "$work/backup.db" 2>/dev/null || stat -f %Lp "$work/backup.db")"
[[ "$mode" == "600" ]] || { echo "백업 파일 권한이 600 이 아니다" >&2; exit 1; }
restore_step after-backup
"${compose[@]}" down -v
"$dir/restore.sh" "$work/backup.db"
restore_step verify

# 갱신(docs/install.md 「갱신」): 옛 스택을 내리고(볼륨은 그대로, -v 없이) 같은 묶음을 **다른 이름의 폴더**에 새로 풀어 .env 만 복사한 뒤 올린다.
# compose 프로젝트·볼륨 이름이 폴더를 따라가면 새 빈 볼륨이 생겨 진도·계정이 안 보인다 — 진도(되살린 뒤 한 번 더 낸 것까지)와 관리자 로그인이 남아야 한다.
"${compose[@]}" down
mkdir "$work/upgrade"
(cd "$work/upgrade" && unzip -q "$work/out/dungeon-install-v$version.zip" && mv "dungeon-install-v$version" newer-folder)
newdir="$work/upgrade/newer-folder"
cp "$dir/.env" "$newdir/.env"
compose=(docker compose --project-directory "$newdir" -f "$newdir/compose.yaml")
"${compose[@]}" up -d --wait --wait-timeout 180
restore_step upgraded

# 되살리기가 돌아갈 사본을 온전히 남긴다: 서버가 체크포인트 없이 죽었을 때(kill) 마지막 진도는 dungeon.db-wal 에만 있다.
# 직전 갱신 단계는 `down` 으로 정상 종료해 체크포인트가 끝난 뒤라, 그냥 kill 하면 WAL 에 아무것도 없어 WAL 을 버리는 옛 restore.sh 도 통과한다.
# 그래서 kill 직전에 한 번 더 제출해(wal-write, 제출 3회째) WAL 에만 있는 진도를 만든다. 되살려도 볼륨 안 dungeon.db.before-restore-<시각> 에 그 진도가 있어야 하고,
# 두 번 되살려도 첫 사본이 남는다.
state_user="$(python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1]))["username"])' "$RESTORE_STATE")"
restore_again() {
  "${compose[@]}" kill dungeon
  "$newdir/restore.sh" "$work/backup.db"
  restore_step verify
}
restore_copies() {
  "${compose[@]}" exec -T dungeon sh -c 'ls /data | grep "^dungeon.db.before-restore-" | grep -v -e -wal$ -e -shm; true' | tr -d '\r'
}
copy_attempts() {
  "${compose[@]}" exec -T dungeon cat "/data/$1" > "$work/$1"
  python3 -I - "$work/$1" "$state_user" <<'PY'
import sqlite3, sys
db = sqlite3.connect("file:%s?mode=ro" % sys.argv[1], uri=True)
row = db.execute("SELECT p.attempts FROM level_progress p JOIN app_user u ON u.id = p.user_id WHERE u.username = ? AND p.level_id = 'level-001'", (sys.argv[2],)).fetchone()
print(row[0] if row else "없음")
PY
}
restore_step wal-write
restore_again
restore_again
copies="$(restore_copies)"
[[ "$(wc -l <<<"$copies")" -eq 2 ]] || { echo "돌아갈 사본이 두 개여야 한다(이름이 겹치면 첫 원본이 사라진다): $copies" >&2; exit 1; }
first="$(head -n1 <<<"$copies")"
attempts="$(copy_attempts "$first")"
[[ "$attempts" == "3" ]] || { echo "돌아갈 사본($first)에 WAL 에만 있던 마지막 진도가 없다(제출 횟수 $attempts, 기대 3)" >&2; exit 1; }
echo "돌아갈 사본 확인: $first 에 마지막 진도가 있고 사본은 $(wc -l <<<"$copies")개"

# 지금 DB 가 깨져 있어도 되살린다: 서버를 멈추고 dungeon.db 를 머리 100바이트만 남기고 무작위 바이트로 채우고(dungeon.db-wal 도 쓰레기로) 되살린다.
# 사본(VACUUM INTO)을 못 뜨므로 원본 셋이 그대로 옆으로 옮겨지고, 서버가 다시 뜨고, 백업 시점 진도가 돌아오고, 임시 파일(restore.incoming)이 남지 않아야 한다.
"${compose[@]}" stop dungeon
"${compose[@]}" run --rm -T --no-deps --entrypoint sh dungeon -c '
  set -e
  size=$(wc -c < /data/dungeon.db)
  { head -c 100 /data/dungeon.db; head -c $((size - 100)) /dev/urandom; } > /data/dungeon.db.corrupt
  mv /data/dungeon.db.corrupt /data/dungeon.db
  head -c 4096 /dev/urandom > /data/dungeon.db-wal
'
"$newdir/restore.sh" "$work/backup.db"
restore_step verify
broken="$(comm -13 <(sort <<<"$copies") <(restore_copies | sort))"
[[ "$(wc -l <<<"$broken")" -eq 1 && -n "$broken" ]] || { echo "깨진 DB 가 옆으로 옮겨져 사본이 하나 늘어야 한다: $broken" >&2; exit 1; }
# (머리가 깨진 -wal 은 SQLite 가 열다가 스스로 지우므로 -wal 이 같이 옮겨지는지는 restore.test.mjs 가 본다)
"${compose[@]}" exec -T dungeon test -s "/data/$broken" || { echo "옮겨진 깨진 DB 가 비었다: $broken" >&2; exit 1; }
leftover="$("${compose[@]}" exec -T dungeon sh -c 'ls /data | grep "^restore.incoming" || true' | tr -d '\r')"
[[ -z "$leftover" ]] || { echo "볼륨에 임시 파일이 남았다: $leftover" >&2; exit 1; }
echo "깨진 DB 에서 되살리기 확인: 원본은 $broken 로 옮겨졌고 임시 파일은 없다"

# 옛 판(스키마 V7, session_version 칸 없음)의 백업을 되살려도 된다: 위 백업에서 V8 이후 이주가 더한 칸·표·이주 기록을 걷어 내 옛 판 백업을 흉내 내고(#171)
# 되살린 뒤 서버가 뜨며 V8 이후 이주를 다시 붙이고, 백업 시점 진도가 돌아오고, 관리자·학생이 로그인된다.
# 최신 이주 번호와 V7 까지의 표 목록은 이주 파일에서 읽는다(이주를 더해도 이 시험을 고치지 않는다).
migrations="$root/backend/src/main/resources/db/migration"
latest="$(ls "$migrations" | sed -E 's/^V([0-9]+)__.*/\1/' | sort -n | tail -1)"
v7_tables="$(cat "$migrations"/V[1-7]__*.sql | grep -ioE 'CREATE TABLE (IF NOT EXISTS )?[a-z_]+' | awk '{print $NF}' | tr '\n' ' ')"
# V8 이후 이주가 이미 있는 표에 더한 칸(ALTER TABLE … ADD COLUMN)도 이주 파일에서 읽어 걷어 낸다 — 안 걷으면 이주가 다시 돌 때 「duplicate column」으로 서버가 못 뜬다(#212 의 V12 로 드러남)
later_columns="$(cat $(ls "$migrations"/V*__*.sql | awk -F/ '{n=$NF; sub(/^V/,"",n); sub(/__.*/,"",n); if (n+0 > 7) print $0}') | tr '\n' ' ' | grep -ioE 'ALTER TABLE [a-z_]+ ADD COLUMN [a-z_]+' | awk '{print $3 "." $6}' | tr '\n' ' ')"
python3 -I - "$work/backup.db" "$work/old-v7.db" "$v7_tables" "$later_columns" <<'PY'
import shutil, sqlite3, sys
shutil.copyfile(sys.argv[1], sys.argv[2])
keep = set(sys.argv[3].split()) | {"flyway_schema_history"}
db = sqlite3.connect(sys.argv[2])
for col in sys.argv[4].split():
    table, column = col.split(".")
    db.execute('ALTER TABLE "%s" DROP COLUMN "%s"' % (table, column))
for (name,) in db.execute("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").fetchall():
    if name not in keep:
        db.execute('DROP TABLE "%s"' % name)
db.execute("DELETE FROM flyway_schema_history WHERE CAST(version AS INTEGER) > 7")
db.commit()
cols = [r[1] for r in db.execute("PRAGMA table_info(app_user)")]
assert "session_version" not in cols, cols
db.close()
PY
"${compose[@]}" stop dungeon
"$newdir/restore.sh" "$work/old-v7.db"
restore_step verify
"$newdir/backup.sh" "$work/after-old.db" # 이주는 WAL 에 있다 — 파일만 읽으면 안 보인다(백업 스크립트가 일관된 사본을 뜬다)
migrated="$(python3 -I - "$work/after-old.db" <<'PY'
import sqlite3, sys
db = sqlite3.connect("file:%s?mode=ro" % sys.argv[1], uri=True)
print(db.execute("SELECT MAX(CAST(version AS INTEGER)) FROM flyway_schema_history").fetchone()[0], db.execute("SELECT COUNT(*) FROM app_user WHERE session_version <> 0").fetchone()[0])
PY
)"
[[ "$migrated" == "$latest 0" ]] || { echo "옛 판 백업을 되살린 뒤 이주가 최신(V$latest)까지 가고 모든 계정의 session_version 이 0 이어야 한다(최신 이주 · 0 아닌 계정 수): $migrated" >&2; exit 1; }
echo "옛 판(V7) 백업 되살리기 확인: V8 이후 이주가 붙었고 로그인·진도가 그대로다"

# 진짜 옛 판 이미지로 만든 DB(스키마가 V8 보다 앞선다)도 되살려지고 관리자 로그인이 된다. OLD_IMAGE 를 주면 돈다(예: ghcr.io/sandcorporation/dungeon:0.1.4).
if [[ -n "${OLD_IMAGE:-}" ]]; then
  old_data="$work/old-data"
  mkdir "$old_data" && chmod 777 "$old_data"
  old_id="$(docker run -d -e DUNGEON_ADMIN_USERNAME=owner -e "DUNGEON_ADMIN_PASSWORD=$password" -e DUNGEON_ADMIN_DISPLAY_NAME=owner -e DUNGEON_ACADEMY_NAME=old -v "$old_data:/data" "$OLD_IMAGE")"
  for _ in $(seq 1 90); do docker logs "$old_id" 2>&1 | grep -q "Started BackendApplication" && break; sleep 2; done
  docker logs "$old_id" 2>&1 | grep -q "Started BackendApplication" || { docker logs "$old_id" >&2; docker rm -f "$old_id" >/dev/null; echo "옛 이미지가 뜨지 않았다: $OLD_IMAGE" >&2; exit 1; }
  docker stop "$old_id" >/dev/null
  docker run --rm -v "$old_data:/data" --entrypoint cat "$OLD_IMAGE" /data/dungeon.db > "$work/old-real.db"
  docker rm "$old_id" >/dev/null
  # 앱 사용자 소유 파일이라 호스트에서는 못 지운다 — 같은 이미지로 비운다(임시 폴더 정리가 걸리지 않게)
  docker run --rm -v "$old_data:/data" --entrypoint sh "$OLD_IMAGE" -c 'rm -rf /data/* /data/.[!.]* 2>/dev/null; true'
  "$newdir/restore.sh" "$work/old-real.db"
  jar="$work/old.cookies"
  curl -sS -c "$jar" -b "$jar" "http://127.0.0.1:$port/api/me" -o /dev/null # XSRF 쿠키를 받는다(로그인 전이라 401)
  token="$(awk '$6=="XSRF-TOKEN"{print $7}' "$jar")"
  login_body="$(curl -fsS -c "$jar" -b "$jar" -H "X-XSRF-TOKEN: $token" -H 'Content-Type: application/json' -d "{\"username\":\"owner\",\"password\":\"$password\"}" "http://127.0.0.1:$port/api/auth/login")"
  [[ "$login_body" == *'"role":"ACADEMY_ADMIN"'* ]] || { echo "옛 판($OLD_IMAGE) DB 를 되살린 뒤 관리자 로그인이 안 된다: $login_body" >&2; exit 1; }
  curl -fsS -b "$jar" "http://127.0.0.1:$port/api/me" -o /dev/null || { echo "로그인한 세션이 /api/me 를 못 쓴다" >&2; exit 1; }
  echo "옛 판($OLD_IMAGE) DB 되살리기 확인: 관리자 로그인과 세션이 된다"
fi
