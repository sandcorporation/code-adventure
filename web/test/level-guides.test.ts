// 새 칸(문·함정·몬스터)·새 규칙(여러 판)·열쇠가 처음 나오는 단계에는 안내 한 줄(guide)이 있다(#126).
import assert from "node:assert/strict";
import { test } from "node:test";
import { readdirSync, readFileSync } from "node:fs";

type Lv = { id: string; guide?: string } & Record<string, unknown>;
const dir = new URL("../../levels/", import.meta.url);
const levels: Lv[] = readdirSync(dir)
  .filter((n) => /^level-\d+\.json$/.test(n))
  .sort()
  .map((f) => JSON.parse(readFileSync(new URL(f, dir), "utf8")) as Lv);

const FEATURES: [string, string][] = [
  ["doors", "깜박이는 문"],
  ["traps", "함정"],
  ["monsters", "몬스터"],
  ["variants", "판"],
  ["keys", "열쇠"],
];

for (const [key, word] of FEATURES) {
  test(`${key} 가 처음 나오는 단계에 안내가 있고 「${word}」를 말한다`, () => {
    const first = levels.find((l) => Array.isArray(l[key]) && (l[key] as unknown[]).length > 0);
    assert.ok(first, `${key} 가 있는 단계가 없다`);
    assert.ok(first.guide && first.guide.trim().length > 0, `${first.id} 에 guide 가 없다`);
    assert.ok(first.guide!.includes(word), `${first.id} guide 에 「${word}」가 없다: ${first.guide}`);
  });
}

// 리뷰 7바퀴(#160): 9-3 은 onBlocked 를 처음 만드는 단계다 — 처음 코드나 힌트 1단계가 무엇을 더하는지 가리키되 정답(turnRight 같은 명령)은 주지 않는다.
test("9-3: onBlocked 를 더하라고 처음 코드·힌트 1단계가 가리키고, 정답 명령은 주지 않는다", async () => {
  const { readFileSync } = await import("node:fs");
  const lv = JSON.parse(readFileSync(new URL("../../levels/level-163.json", import.meta.url), "utf8")) as { startCode: string; hints?: { line?: string; skeleton?: string } };
  assert.match(lv.hints?.line ?? "", /onBlocked/);
  assert.match(lv.hints?.line ?? "", /run/);
  assert.doesNotMatch(`${lv.hints?.line}\n${lv.startCode}`, /turn(Left|Right)|Direction\.(LEFT|RIGHT)/);
  assert.match(lv.startCode, /onBlocked/, "처음 코드 주석이 어느 메서드를 더하는지 말한다");
});
