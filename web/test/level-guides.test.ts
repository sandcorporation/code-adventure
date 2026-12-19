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
