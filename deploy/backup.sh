#!/bin/sh
# 실행 중인 서버에서 일관된 백업 한 파일을 뜬다(서버는 멈추지 않는다).
# 사용: ./backup.sh [파일 이름]      기본 이름: dungeon-backup-<날짜-시각>.db
# 백업 파일에는 학생 이름·진도·제출 코드가 들어 있다(개인정보): 권한 600 으로 만든다. 보관 위치는 INSTALL.md.
set -eu
cd "$(dirname "$0")"
out="${1:-dungeon-backup-$(date +%Y%m%d-%H%M%S).db}"
[ ! -e "$out" ] || { echo "이미 있는 파일이다: $out" >&2; exit 1; }
umask 077
trap 'rm -f "$out.partial"' EXIT
docker compose exec -T dungeon java -jar /app/app.jar backup - > "$out.partial"
[ -s "$out.partial" ] || { echo "백업이 비었다. 서버가 떠 있는지 본다: docker compose ps" >&2; exit 1; }
mv "$out.partial" "$out"
chmod 600 "$out"
echo "백업: $out"
