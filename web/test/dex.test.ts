import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { CARD_GROUPS, CARDS, openedBy, readFound } from "../src/dex.ts";
import { fill } from "../src/app/story-text.ts";
import { emptyProgress, emptyStars } from "../src/app/progress.ts";
import { parseRoute, routeHref } from "../src/app/router.ts";

const ROOT = new URL("../../", import.meta.url).pathname;
const story = JSON.parse(readFileSync(join(ROOT, "story.json"), "utf8")) as {
  floors: { power: string; boss: string }[];
  dex: { cards: { id: string; type: string; floor?: number; name?: string; line: string; asset: string; opens: { level: string; star: string } }[] };
};
const level = (id: string) =>
  JSON.parse(readFileSync(join(ROOT, "levels", `${id}.json`), "utf8")) as { monsters?: { kind?: string }[]; variants?: { monsters?: { kind?: string }[] }[] };
const monsterKinds = (id: string): string[] => {
  const l = level(id);
  return [...(l.monsters ?? []), ...(l.variants ?? []).flatMap((v) => v.monsters ?? [])].map((m) => m.kind ?? "monster");
};

test("카드: id 가 겹치지 않고, 몬스터와 보물 묶음에 모두 있다", () => {
  assert.equal(new Set(CARDS.map((c) => c.id)).size, CARDS.length);
  assert.equal(CARDS.length, story.dex.cards.length);
  assert.deepEqual(CARD_GROUPS.map((g) => g.type), ["monster", "treasure"]);
  assert.equal(CARD_GROUPS.reduce((n, g) => n + g.cards.length, 0), CARDS.length);
  for (const c of CARDS) assert.ok(c.name && c.line && c.asset, c.id);
});

test("모든 카드의 여는 단계가 있고, 그 단계에 그 카드의 까닭이 있다", () => {
  for (const c of CARDS) {
    assert.ok(existsSync(join(ROOT, "levels", `${c.level}.json`)), `${c.id}: 단계 ${c.level} 이 없다`);
    assert.ok(["escape", "treasure", "code"].includes(c.star), c.id);
    if (c.id === "skeleton") assert.ok(monsterKinds(c.level).length > 0, `${c.id}: ${c.level} 에 몬스터가 없다`);
    if (c.id === "bat") assert.ok(monsterKinds(c.level).includes("bat"), `${c.id}: ${c.level} 에 박쥐가 없다`);
  }
});

test("층 카드: 보스 카드는 그 층 보스방의 탈출 별, 보물 카드는 그 층 첫 단계의 보물 별로 열리고 글이 그 층 개념을 말한다", () => {
  assert.equal(story.floors.length, 10);
  story.floors.forEach((f, i) => {
    const n = i + 1;
    const boss = CARDS.find((c) => c.id === `boss-${n}`);
    const treasure = CARDS.find((c) => c.id === `treasure-${n}`);
    assert.ok(boss && treasure, `${n}층 카드`);
    assert.equal(boss.type, "monster");
    assert.deepEqual([boss.level, boss.star], [`level-${String(n * 20).padStart(3, "0")}`, "escape"]);
    assert.equal(boss.name, fill(f.boss), "보스 카드 이름은 층 보스 이름이다");
    assert.equal(treasure.type, "treasure");
    assert.deepEqual([treasure.level, treasure.star], [`level-${String((n - 1) * 20 + 1).padStart(3, "0")}`, "treasure"]);
    // 보물 카드의 한 줄은 그 층의 힘(개념)을 말한다: 「이 보물은 for 없이는 못 줍는다」
    const word = f.power.split(/[·\s]/)[0];
    assert.ok(treasure.line.includes(word), `${n}층 보물 글에 「${word}」 가 없다: ${treasure.line}`);
  });
});

test("모형 ID 는 assets.yaml 이 만든 목록(manifest)에 있다", () => {
  const manifest = JSON.parse(readFileSync(join(ROOT, "web", "public", "assets", "manifest.json"), "utf8")) as { assets: Record<string, unknown> };
  for (const c of CARDS) assert.ok(c.asset in manifest.assets, `${c.id}: ${c.asset}`);
});

test("진도에서 열린 카드를 센다: 그 단계의 그 별만 연다", () => {
  assert.equal(openedBy(emptyProgress()).size, 0);
  const treasure = CARDS.find((c) => c.id === "treasure-1")!;
  const p = emptyProgress();
  p.levels[treasure.level] = { stars: { ...emptyStars(), escape: true }, tries: 1, fails: 0, hints: 0 };
  assert.ok(!openedBy(p).has("treasure-1"), "탈출 별로는 보물 카드가 안 열린다");
  p.levels[treasure.level].stars.treasure = true;
  assert.ok(openedBy(p).has("treasure-1"));
  assert.equal(openedBy(p).size, CARDS.filter((c) => c.level === treasure.level && (c.star === "treasure" || c.star === "escape") && p.levels[c.level].stars[c.star]).length);
});

test("서버 응답 읽기: 아는 카드만, 모양이 틀리면 빈 도감", () => {
  const found = readFound({ found: [{ cardId: "boss-1", foundAt: "2026-12-20T01:02:03Z" }, { cardId: "nope", foundAt: "x" }, { foundAt: "y" }, null], total: 22 });
  assert.deepEqual([...found], [["boss-1", "2026-12-20T01:02:03Z"]]);
  assert.equal(readFound(null).size, 0);
  assert.equal(readFound({ found: "x" }).size, 0);
});

test("주소 #/dex", () => {
  assert.deepEqual(parseRoute("#/dex"), { name: "dex" });
  assert.equal(routeHref({ name: "dex" }), "#/dex");
});
