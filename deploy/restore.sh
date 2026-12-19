#!/bin/sh
# 백업 파일로 서버 데이터를 되살린다. 서버를 잠시 멈추고, 지금 데이터는 볼륨 안 dungeon.db.before-restore 로 남긴 뒤 갈아 끼운다.
# 사용: ./restore.sh <백업 파일>
# 새 서버에서도 된다(볼륨이 없으면 만든다). 파일 소유자는 앱 사용자(uid 10001)로 맞춰진다.
set -eu
cd "$(dirname "$0")"
file="${1:?사용: ./restore.sh <백업 파일>}"
[ -r "$file" ] || { echo "읽을 수 없는 파일이다: $file" >&2; exit 1; }
[ "$(head -c 15 "$file")" = "SQLite format 3" ] || { echo "SQLite 파일이 아니다: $file" >&2; exit 1; }
docker compose stop dungeon
# 백업 파일은 호스트 사용자의 600 이라 컨테이너가 직접 못 읽는다 — 표준 입력으로 넘겨 앱 사용자 소유로 쓴다.
docker compose run --rm -T --no-deps --entrypoint sh dungeon -c '
  set -e
  cat > /data/restore.incoming
  rm -f /data/dungeon.db-wal /data/dungeon.db-shm
  if [ -f /data/dungeon.db ]; then mv -f /data/dungeon.db /data/dungeon.db.before-restore; fi
  mv /data/restore.incoming /data/dungeon.db
' < "$file"
docker compose up -d --wait --wait-timeout 180
echo "되살렸다: $file"
