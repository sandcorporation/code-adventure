import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BrowserLookStore, ServerLookStore } from "../src/app/look-store.ts";
import { emptyProgress, emptyStars } from "../src/app/progress.ts";
import { allGearAssetIds, cleanLook, DEFAULT_LOOK, gearAssetIds, heroColor, isUnlocked, SLOT_IDS, SLOTS, totalStars } from "../src/look.ts";

const ROOT = new URL("../../", import.meta.url);
const assetsYaml = readFileSync(new URL("assets/assets.yaml", ROOT), "utf8");
const theme = JSON.parse(readFileSync(new URL("theme.json", ROOT), "utf8")) as { heroColors: Record<string, string> };

test("칸 셋(투구·망토·색)마다 맨 앞 값은 별 0 이고, 문턱은 별 30·60·100·150 을 쓴다", () => {
  assert.deepEqual(SLOTS.map((s) => s.id), ["helmet", "cape", "color"]);
  for (const s of SLOTS) {
    assert.equal(s.options[0].stars, 0, s.id);
    assert.equal(new Set(s.options.map((o) => o.id)).size, s.options.length, `${s.id}: 값 id 가 겹친다`);
  }
  const thresholds = new Set(SLOTS.flatMap((s) => s.options.map((o) => o.stars)));
  for (const n of [30, 60, 100, 150]) assert.ok(thresholds.has(n), `문턱 ${n}`);
});

test("문턱 미만이면 고를 수 없고 문턱에서 열린다", () => {
  for (const slot of SLOT_IDS) {
    for (const o of SLOTS.find((s) => s.id === slot)!.options) {
      assert.equal(isUnlocked(slot, o.id, o.stars), true, `${slot}/${o.id} 문턱`);
      if (o.stars > 0) assert.equal(isUnlocked(slot, o.id, o.stars - 1), false, `${slot}/${o.id} 문턱 -1`);
    }
  }
  assert.equal(isUnlocked("helmet", "없는값", 9999), false);
});

test("읽을 때 모르는·잠긴 값은 그 칸의 기본으로 돌린다", () => {
  assert.deepEqual(cleanLook(null, 0), DEFAULT_LOOK);
  assert.deepEqual(cleanLook({ helmet: "bear", cape: "knight", color: "default" }, 29), DEFAULT_LOOK);
  assert.equal(cleanLook({ helmet: "bear" }, 30).helmet, "bear");
  assert.equal(cleanLook({ helmet: "#ff0000", cape: 5, color: "nope" }, 9999).helmet, DEFAULT_LOOK.helmet);
});

test("장비 모형은 모두 assets.yaml 에 gear 종류로 있고, 고른 모양이 받을 모형을 말한다", () => {
  const gear = new Set([...assetsYaml.matchAll(/- id: (\S+)\n\s+kind: gear/g)].map((m) => m[1]));
  assert.ok(allGearAssetIds().length >= 4);
  for (const id of allGearAssetIds()) assert.ok(gear.has(id), `assets.yaml 에 gear 로 없다: ${id}`);
  assert.deepEqual(gearAssetIds(DEFAULT_LOOK), []);
  assert.deepEqual(gearAssetIds({ helmet: "bear", cape: "mage", color: "default" }), ["gear-bear-hat", "gear-cape-mage"]);
});

test("색 칸의 기본이 아닌 값은 theme.json 의 heroColors 에 색이 있다", () => {
  const colors = SLOTS.find((s) => s.id === "color")!.options;
  for (const o of colors.slice(1)) assert.match(theme.heroColors[o.id] ?? "", /^#[0-9a-f]{6}$/i, o.id);
  assert.equal(heroColor(DEFAULT_LOOK), null);
  assert.equal(heroColor({ ...DEFAULT_LOOK, color: colors[1].id }), theme.heroColors[colors[1].id]);
});

test("모은 별 수는 단계마다 탈출·보물·코드 별을 센다", () => {
  const p = emptyProgress();
  p.levels["level-001"] = { stars: { ...emptyStars(), escape: true, treasure: true }, tries: 1, fails: 0, hints: 0 };
  p.levels["level-901"] = { stars: { escape: true, treasure: true, code: true }, tries: 1, fails: 0, hints: 0 };
  assert.equal(totalStars(p), 5);
});

test("서버 저장소: GET·PUT /api/look 을 부르고, 서버가 준 별로 읽는다", async () => {
  const calls: string[] = [];
  const store = new ServerLookStore(async (method, path, body) => {
    calls.push(`${method} ${path} ${body ? JSON.stringify(body) : ""}`.trim());
    return { helmet: "bear", cape: "knight", color: "default", stars: 30 };
  });
  assert.deepEqual(await store.load(), { look: { helmet: "bear", cape: "knight", color: "default" }, stars: 30 });
  await store.save({ helmet: "bear", cape: "knight", color: "default" });
  assert.deepEqual(calls, ["GET /api/look", 'PUT /api/look {"helmet":"bear","cape":"knight","color":"default"}']);
});

test("브라우저 저장소: 별이 모자라 잠긴 값은 저장하지 않고, 열린 값은 읽을 때 돌아온다", async () => {
  const data = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) } as Storage;
  let stars = 29;
  const store = new BrowserLookStore(() => stars);
  assert.deepEqual((await store.load()).look, DEFAULT_LOOK);
  await assert.rejects(store.save({ ...DEFAULT_LOOK, helmet: "bear" }));
  assert.equal(data.size, 0);
  stars = 30;
  await store.save({ ...DEFAULT_LOOK, helmet: "bear" });
  assert.equal((await new BrowserLookStore(() => stars).load()).look.helmet, "bear");
});
