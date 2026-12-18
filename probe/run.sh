#!/usr/bin/env bash
# 실행기 시제품 측정: javac(TeaVM→wasm)를 받아 와 빈 캐시에서 로드·컴파일 시간을 잰다.
set -euo pipefail
cd "$(dirname "$0")"
B=https://teavm.org/playground/4
mkdir -p mirror
for f in compiler.wasm compiler.wasm-runtime.js compile-classlib-teavm.bin runtime-classlib-teavm.bin; do
  [ -s mirror/$f ] || curl -fsSL -o mirror/$f $B/$f
done
[ -d node_modules ] || npm i --silent
: "${CHROME:=$(ls -d ~/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell | tail -1)}"
CHROME="$CHROME" node measure.mjs
