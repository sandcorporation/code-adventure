import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { VARIANT_KEYS } from "../src/app/world-notes.ts";

// 변형 판이 기본 판 위에 덮어쓸 수 있는 칸의 목록은 엔진(`Level.VARIANT_KEYS`)과 화면(`world-notes.ts`)에 하나씩 있다.
// 어긋나면 화면이 그리는 놓친 판이 엔진이 돌린 판과 달라지므로, 엔진 소스의 목록을 읽어 견준다.
const ENGINE = new URL("../../engine/src/main/java/kr/sandcorp/dungeon/Level.java", import.meta.url);

/** `VARIANT_KEYS = List.of("a", "b", …)` 의 글자들. */
export function engineVariantKeys(source: string): string[] {
  const m = /VARIANT_KEYS\s*=\s*List\.of\(([^)]*)\)/.exec(source);
  assert.ok(m, "엔진 Level.java 에서 VARIANT_KEYS 목록을 못 찾았다");
  return [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
}

test("변형 칸 목록: 화면(world-notes.ts)과 엔진(Level.java)이 같다", () => {
  const engine = engineVariantKeys(readFileSync(ENGINE, "utf8"));
  assert.ok(engine.length > 0);
  assert.deepEqual([...VARIANT_KEYS].sort(), [...engine].sort(), "엔진 Level.VARIANT_KEYS 와 web/src/app/world-notes.ts 의 VARIANT_KEYS 를 같이 고친다");
});

test("목록을 읽는 법: 엔진 쪽에 칸이 더 생기면 어긋남으로 잡힌다", () => {
  const extended = 'private static final List<String> VARIANT_KEYS = List.of("map", "heroDir",\n            "newKey");';
  assert.deepEqual(engineVariantKeys(extended), ["map", "heroDir", "newKey"]);
  assert.notDeepEqual([...VARIANT_KEYS].sort(), engineVariantKeys(extended).sort());
});
