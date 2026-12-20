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

// 리뷰 18바퀴(#200 1): 명령 목록은 이름과 모양만 보여 `isDoorOpen(int n)` 의 n 이 무슨 뜻인지 어디서도 알 수 없었다. 이름 위에 올리면 설명(매개변수 뜻 포함)이 뜬다.
test("명령 목록의 모든 명령에 마우스를 올리면 매개변수 뜻이 든 설명이 뜬다", async () => {
  const { readApiTable } = await import("../src/api-table.ts");
  const table = (await import("../../engine/src/main/resources/kr/sandcorp/dungeon/student-api.json", { with: { type: "json" } })).default as { entries: { id: string; label: string; detail: string; params?: { name: string }[] }[] };
  const everything = readApiTable().filter((e) => !e.free).map((e) => e.id);
  const items = apiItems(everything, []);
  assert.ok(items.length > 40);
  for (const it of items) assert.ok(it.detail.length > 4, `${it.text}: 설명이 없다`);
  for (const e of table.entries) for (const p of e.params ?? []) assert.ok(e.detail.includes(`${p.name}:`), `${e.label}: 설명에 매개변수 ${p.name} 의 뜻이 없다`);
  const door = items.find((i) => i.id === "hero.isDoorOpen")!;
  assert.equal(door.text, "hero.isDoorOpen(int n)");
  assert.match(door.detail, /n: 문 번호, 1부터/);
  assert.match(door.detail, /n번째 문/);
});
