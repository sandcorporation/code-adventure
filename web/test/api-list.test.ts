// 「쓸 수 있는 명령」 목록은 명령마다 모양(매개변수)을 보이고, 힌트 뼈대의 호출이 모두 이 목록에 있는 모양이다(#126).
import assert from "node:assert/strict";
import { test } from "node:test";
import { readdirSync, readFileSync } from "node:fs";
import { apiItems } from "../src/app/api-list.ts";

test("같은 이름의 모양이 여럿이면 모두 보인다", () => {
  const texts = apiItems(["hero.rest", "hero.step"], []).map((i) => i.text);
  assert.ok(texts.includes("hero.rest()"));
  assert.ok(texts.includes("hero.rest(int n)"));
  assert.ok(texts.includes("hero.step()"));
  assert.ok(texts.includes("hero.step(int n)"));
});

test("새로 열린 것은 표시한다", () => {
  const items = apiItems(["hero.step", "hero.turnLeft"], ["hero.turnLeft"]);
  assert.deepEqual(items.filter((i) => i.fresh).map((i) => i.text), ["hero.turnLeft()"]);
});

test("모든 단계: 뼈대의 hero.x(...) 호출이 목록에 같은 모양으로 있다", () => {
  const dir = new URL("../../levels/", import.meta.url);
  const bad: string[] = [];
  for (const f of readdirSync(dir).filter((n) => /^level-\d+\.json$/.test(n))) {
    const lv = JSON.parse(readFileSync(new URL(f, dir), "utf8")) as { id: string; api: string[]; newApi?: string[]; hints?: { skeleton?: string } };
    const skel = lv.hints?.skeleton;
    if (!skel) continue;
    const texts = apiItems(lv.api, lv.newApi ?? []).map((i) => i.text);
    for (const m of skel.matchAll(/\b(hero\.\w+)\(([^)]*)\)/g)) {
      const withArgs = m[2].trim() !== "";
      const ok = texts.some((t) => t.startsWith(`${m[1]}(`) && t.endsWith("()") !== withArgs);
      if (!ok) bad.push(`${lv.id}: ${m[0]}`);
    }
  }
  assert.deepEqual(bad, []);
});
