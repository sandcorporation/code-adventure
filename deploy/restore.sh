#!/bin/sh
# 백업 파일로 서버 데이터를 되살린다. 서버를 잠시 멈추고, 지금 데이터는 볼륨 안 dungeon.db.before-restore-<날짜-시각> 로 남긴 뒤 갈아 끼운다.
# 돌아갈 사본은 WAL(dungeon.db-wal)에 남은 마지막 진도까지 담고, 되살릴 때마다 이름이 달라(같은 초면 번호가 붙는다) 여러 번 되살려도 먼저 것이 남는다.
# 마지막 서버 띄우기가 실패하면(백업이 이 서버와 맞지 않는 경우 등) 되살린 DB 를 치우고 이 사본을 제자리로 돌려 서버를 다시 띄운다.
# 사용: ./restore.sh <백업 파일>
# 새 서버에서도 된다(볼륨이 없으면 만든다). 파일 소유자는 앱 사용자(uid 10001)로 맞춰진다.
set -eu
cd "$(dirname "$0")"
file="${1:?사용: ./restore.sh <백업 파일>}"
[ -r "$file" ] || { echo "읽을 수 없는 파일이다: $file" >&2; exit 1; }
[ "$(head -c 15 "$file")" = "SQLite format 3" ] || { echo "SQLite 파일이 아니다: $file" >&2; exit 1; }
# 중간에 실패하면 원래 데이터로 돌려 놓고 서버를 다시 띄운다. 볼륨에 남은 임시 파일(restore.incoming — 백업의 개인정보 사본)도 지운다.
# 갈아 끼운 뒤(swapped=1)의 실패는 — 마지막 서버 띄우기가 안 된 경우 — 되살린 DB 를 치우고 옆으로 뜬 원래 데이터를 제자리로 돌린다.
done_ok=0
swapped=0
aside=
trap '[ "$done_ok" = 1 ] || {
  echo "되살리지 못했다. 원래 데이터로 돌리고 서버를 다시 띄운다." >&2
  if [ "$swapped" = 1 ]; then
    docker compose stop dungeon >/dev/null 2>&1 || true
    docker compose run --rm -T --no-deps --entrypoint sh dungeon -c "
      rm -f /data/restore.incoming /data/dungeon.db /data/dungeon.db-wal /data/dungeon.db-shm
      if [ -n \"\$1\" ] && [ -e \"\$1\" ]; then
        mv \"\$1\" /data/dungeon.db
        for ext in wal shm; do [ ! -e \"\$1-\$ext\" ] || mv \"\$1-\$ext\" \"/data/dungeon.db-\$ext\"; done
      fi
    " sh "$aside" >/dev/null 2>&1 || echo "원래 데이터를 제자리로 돌리지 못했다. 볼륨 안 dungeon.db.before-restore-* 를 확인한다." >&2
  else
    docker compose run --rm -T --no-deps --entrypoint rm dungeon -f /data/restore.incoming >/dev/null 2>&1 || true
  fi
  docker compose up -d >/dev/null 2>&1 || true
}' EXIT
docker compose stop dungeon
# 사본 이름의 시각은 컨테이너(UTC)가 아니라 호스트(backup.sh 와 같은 서버 시각)에서 정해 넘긴다.
stamp=$(date +%Y%m%d-%H%M%S)
# 백업 파일은 호스트 사용자의 600 이라 컨테이너가 직접 못 읽는다 — 표준 입력으로 넘겨 앱 사용자 소유로 쓴다.
out=$(docker compose run --rm -T --no-deps --entrypoint sh dungeon -c '
  set -eu
  aside=
  undo() {
    rc=$?
    if [ "$rc" != 0 ]; then
      rm -f /data/restore.incoming
      # 지금 데이터를 옆으로 옮긴 뒤에 멈췄으면 제자리로 돌려 놓는다.
      if [ -n "$aside" ] && [ ! -e /data/dungeon.db ] && [ -e "$aside" ]; then
        mv "$aside" /data/dungeon.db
        for ext in wal shm; do [ ! -e "$aside-$ext" ] || mv "$aside-$ext" "/data/dungeon.db-$ext"; done
      fi
    fi
    exit "$rc"
  }
  trap undo EXIT
  cat > /data/restore.incoming
  if [ -f /data/dungeon.db ]; then
    # 돌아갈 사본: 체크포인트 없이 멈춘 서버의 최근 진도는 dungeon.db-wal 에 있다 — backup.sh 와 같은 방식(VACUUM INTO)으로 그것까지 담아 뜬다.
    # 이름에 시각을 넣어 두 번 되살려도 첫 원본이 사라지지 않는다.
    # 같은 초에 다시 되살려도 이름이 겹치지 않게 번호를 붙인다(번호 없는 이름이 먼저 온다).
    stamp=$1
    n=0
    target="/data/dungeon.db.before-restore-$stamp"
    while [ -e "$target" ]; do
      n=$((n + 1))
      target="/data/dungeon.db.before-restore-$stamp-$n"
    done
    if java -jar /app/app.jar backup "$target"; then
      aside=$target
      rm -f /data/dungeon.db /data/dungeon.db-wal /data/dungeon.db-shm
      echo "지금 데이터를 남겼다: ${target#/data/} (볼륨 안)"
    else
      # 지금 DB 가 깨져 있어 사본을 못 뜬다 — 되살리기가 가장 필요한 때다. 못 뜬 사본은 지우고 원본 셋(dungeon.db · -wal · -shm)을 그대로 옆으로 옮긴 뒤 계속한다.
      rm -f "$target"
      mv /data/dungeon.db "$target"
      aside=$target
      for ext in wal shm; do [ ! -e "/data/dungeon.db-$ext" ] || mv "/data/dungeon.db-$ext" "$target-$ext"; done
      echo "지금 DB 를 읽을 수 없어 그대로 옆으로 옮겼다: ${target#/data/} (+ -wal · -shm, 볼륨 안)" >&2
    fi
  fi
  mv /data/restore.incoming /data/dungeon.db
  # 호스트가 마지막 단계에서 실패했을 때 되돌릴 사본의 이름을 알도록 마지막 줄에 적는다.
  echo "ASIDE=$aside"
' sh "$stamp" < "$file")
printf '%s\n' "$out" | grep -v '^ASIDE=' || true
aside=$(printf '%s\n' "$out" | sed -n 's/^ASIDE=//p' | tail -n1)
swapped=1
docker compose up -d --wait --wait-timeout 180
done_ok=1
echo "되살렸다: $file"
