#!/usr/bin/env bash
# 세계 변형 검사: scripts/variants/check.sh [--worlds] 121 124-130 ...
# 엔진을 먼저 빌드해 둔다(./gradlew :engine:testClasses). 단계 파일을 고친 뒤 이 스크립트만 다시 돌리면 된다(gradle 시작 없이 1초 안팎).
set -euo pipefail
cd "$(dirname "$0")/../.."
CP="engine/build/classes/java/main:engine/build/classes/java/jvm:engine/build/resources/main:$(cat engine/build/test-classpath.txt)"
exec java -Dlevels.dir="${LEVELS_DIR:-levels}" -cp "$CP" scripts/variants/Check.java "$@"
