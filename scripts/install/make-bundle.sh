#!/usr/bin/env bash
# 설치 묶음(zip)을 만든다. 사용: make-bundle.sh <버전> <이미지 이름> <나갈 폴더>
# 먼저 `./gradlew runtimeDeps` 를 돌려 둔다(제3자 목록의 입력).
set -euo pipefail
version="$1" image="$2" out="$3"
root="$(cd "$(dirname "$0")/../.." && pwd)"
name="dungeon-install-${version}"
stage="$out/$name"
rm -rf "$stage"
mkdir -p "$stage"
node "$root/scripts/install/stage.mjs" "$stage" "$version" "$image"
(cd "$out" && rm -f "$name.zip" && zip -qr "$name.zip" "$name")
echo "설치 묶음: $out/$name.zip"
