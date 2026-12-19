import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

// e2e 사진 폴더는 한 곳(e2e/support/shots.ts: 환경 변수 SHOTS_DIR, 기본 test-results/shots)이다.
// 리뷰 바퀴 이름이 박힌 /tmp 경로를 파일마다 따로 적지 않는다(#172).
const dir = new URL("../e2e/", import.meta.url);
const specs = readdirSync(dir).filter((f) => f.endsWith(".spec.ts"));

test("e2e 시험 파일에는 사진 폴더 기본값(/tmp/…)이 없다", () => {
  assert.ok(specs.length > 0);
  for (const f of specs) {
    const text = readFileSync(new URL(f, dir), "utf8");
    assert.doesNotMatch(text, /["'`]\/tmp\//, `${f}: /tmp 경로를 직접 적지 않는다 — e2e/support/shots.ts 의 SHOTS 를 쓴다`);
    assert.doesNotMatch(text, /SHOTS_DIR\s*\?\?/, `${f}: 사진 폴더 기본값은 e2e/support/shots.ts 한 곳에만 둔다`);
  }
});

test("사진 폴더 기본값은 test-results 아래", () => {
  const text = readFileSync(new URL("support/shots.ts", dir), "utf8");
  assert.match(text, /process\.env\.SHOTS_DIR \?\? join\("test-results"/);
});
