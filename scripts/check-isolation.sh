#!/usr/bin/env bash
# 설치본 compose(deploy/compose.yaml)로 이미지를 띄워 컨테이너 격리를 실제로 확인한다.
# 사용: scripts/check-isolation.sh <이미지>      예) docker build -t dungeon-isolation-check . && scripts/check-isolation.sh dungeon-isolation-check
# 확인하는 것: 비루트 · 읽기 전용 파일 시스템 · 권한 없음 · 메모리·CPU·프로세스 수 상한 · /tmp 실행 금지,
# 그리고 그 안에서 판정이 돌고(별을 받고), 잠긴 단계·쓸 수 없는 클래스는 거절되는 것. 끝나면 스택을 지운다(down -v).
set -euo pipefail

image="${1:?이미지 이름을 준다}"
root="$(cd "$(dirname "$0")/.." && pwd)"
project="dungeon-isolation-$$"
port="$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])')"
password="$(python3 -c 'import secrets; print(secrets.token_urlsafe(12))')"
jar="$(mktemp)"

export DUNGEON_IMAGE="$image" DUNGEON_PORT="$port" DUNGEON_ADMIN_USERNAME=owner DUNGEON_ADMIN_PASSWORD="$password" DUNGEON_ACADEMY_NAME=check
compose=(docker compose -p "$project" -f "$root/deploy/compose.yaml")
cleanup() { "${compose[@]}" down -v >/dev/null 2>&1 || true; rm -f "$jar"; }
trap cleanup EXIT

fails=0
ok() { echo "  ok    $1"; }
bad() { echo "  FAIL  $1"; fails=$((fails + 1)); }
expect() { # expect <설명> <기대 글> <실제 글>
  if [[ "$3" == "$2" ]]; then ok "$1 ($3)"; else bad "$1: 기대 '$2', 실제 '$3'"; fi
}
inbox() { "${compose[@]}" exec -T dungeon "$@"; }

"${compose[@]}" up -d --wait --wait-timeout 180 >/dev/null

echo "컨테이너 안"
expect "사용자 id" 10001 "$(inbox id -u)"
expect "유효 권한(CapEff)" 0000000000000000 "$(inbox awk '/^CapEff/ {print $2}' /proc/self/status)"
expect "no-new-privileges" 1 "$(inbox awk '/^NoNewPrivs/ {print $2}' /proc/self/status)"
expect "메모리 상한" 2147483648 "$(inbox cat /sys/fs/cgroup/memory.max)"
expect "프로세스 수 상한" 512 "$(inbox cat /sys/fs/cgroup/pids.max)"
expect "CPU 상한" "200000 100000" "$(inbox cat /sys/fs/cgroup/cpu.max)"
for path in /app/x /etc/x /usr/x /x; do
  if inbox sh -c "touch $path" 2>/dev/null; then bad "$path 에 쓸 수 있다"; else ok "$path 에 쓸 수 없다(읽기 전용)"; fi
done
inbox sh -c 'touch /data/x && rm /data/x' 2>/dev/null && ok "/data(볼륨)에는 쓴다" || bad "/data 에 못 쓴다"
inbox sh -c 'touch /tmp/x && rm /tmp/x' 2>/dev/null && ok "/tmp(메모리 디스크)에는 쓴다" || bad "/tmp 에 못 쓴다"
if inbox sh -c 'cp /bin/true /tmp/t && /tmp/t' 2>/dev/null; then bad "/tmp 에서 실행된다"; else ok "/tmp 에서 실행되지 않는다"; fi

echo "판정(HTTP)"
base="http://127.0.0.1:$port"
curl -fsS -c "$jar" -b "$jar" -o /dev/null "$base/api/auth/me" 2>/dev/null || true # XSRF-TOKEN 쿠키를 받는다
xsrf() { awk '$6 == "XSRF-TOKEN" {print $7}' "$jar" | tail -1; }
curl -fsS -c "$jar" -b "$jar" -o /dev/null -H "X-XSRF-TOKEN: $(xsrf)" -H 'Content-Type: application/json' \
  -d "{\"username\":\"owner\",\"password\":\"$password\"}" "$base/api/auth/login" && ok "로그인" || bad "로그인"

submit() { # submit <단계> <코드 파일> → 상태 코드와 본문 첫 줄
  python3 - "$2" <<'PY' > "$jar.body"
import json, sys
print(json.dumps({"code": open(sys.argv[1], encoding="utf-8").read()}))
PY
  curl -sS -c "$jar" -b "$jar" -o "$jar.out" -w '%{http_code}' -H "X-XSRF-TOKEN: $(xsrf)" -H 'Content-Type: application/json' \
    --data-binary @"$jar.body" "$base/api/progress/levels/$1/submissions"
}
code="$(submit level-001 "$root/levels/level-001.solution.java")"
expect "모범 답안 판정" 200 "$code"
grep -q '"escape":"earned"' "$jar.out" && ok "탈출 별을 받았다" || bad "탈출 별이 없다: $(head -c 300 "$jar.out")"
expect "잠긴 보스방 제출" 403 "$(submit level-020 "$root/levels/level-020.solution.java")"
expect "잠긴 숨은 던전 제출" 403 "$(submit level-901 "$root/levels/level-901.solution.java")"
printf 'import kr.sandcorp.dungeon.*;\npublic class Evil extends Adventure {\n    @Override\n    public void run() {\n        System.exit(1);\n    }\n}\n' > "$jar.evil"
expect "System 을 쓰는 코드" 422 "$(submit level-001 "$jar.evil")"
rm -f "$jar.body" "$jar.out" "$jar.evil"

echo "프로세스 수 상한(마지막: 서버가 흔들릴 수 있다)"
inbox sh -c 'i=0; while [ $i -lt 800 ]; do sleep 120 >/dev/null 2>&1 & i=$((i + 1)); done' >/dev/null 2>&1 || true
hit="$(inbox awk '/^max/ {print $2}' /sys/fs/cgroup/pids.events 2>/dev/null || echo 0)"
live="$(inbox cat /sys/fs/cgroup/pids.current 2>/dev/null || echo 0)"
if [[ "$hit" =~ ^[0-9]+$ && "$hit" -gt 0 && "$live" -le 512 ]]; then ok "프로세스를 더 못 띄운다(상한에 $hit 번 막힘, 지금 $live 개 ≤ 512)"; else bad "프로세스 상한이 막지 못했다(막힘 $hit 번, 지금 $live 개)"; fi

if [[ "$fails" -ne 0 ]]; then echo "격리 확인 실패 $fails 건"; exit 1; fi
echo "격리 확인 통과"
