#!/bin/sh
# 백업 파일로 서버 데이터를 되살린다. 서버를 잠시 멈추고, 지금 데이터는 볼륨 안 dungeon.db.before-restore-<날짜-시각> 로 남긴 뒤 갈아 끼운다.
# 돌아갈 사본은 WAL(dungeon.db-wal)에 남은 마지막 진도까지 담고, 되살릴 때마다 이름이 달라 여러 번 되살려도 먼저 것이 남는다.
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
  if [ -f /data/dungeon.db ]; then
    # 돌아갈 사본: 체크포인트 없이 멈춘 서버의 최근 진도는 dungeon.db-wal 에 있다 — backup.sh 와 같은 방식(VACUUM INTO)으로 그것까지 담아 뜬다.
    # 이름에 시각을 넣어 두 번 되살려도 첫 원본이 사라지지 않는다. 사본을 못 뜨면 여기서 멈춘다(아직 아무것도 바꾸지 않았다).
    stamp=$(date +%Y%m%d-%H%M%S)
    java -jar /app/app.jar backup "/data/dungeon.db.before-restore-$stamp"
    rm -f /data/dungeon.db /data/dungeon.db-wal /data/dungeon.db-shm
    echo "지금 데이터를 남겼다: dungeon.db.before-restore-$stamp (볼륨 안)"
  fi
  mv /data/restore.incoming /data/dungeon.db
' < "$file"
docker compose up -d --wait --wait-timeout 180
echo "되살렸다: $file"
