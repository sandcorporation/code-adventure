import { expect, test } from "./support/compile-cache";
import { readFileSync } from "node:fs";

const theme = JSON.parse(readFileSync(new URL("../../theme.json", import.meta.url), "utf8")) as { themes: Record<string, Record<string, string>> };
const place = (JSON.parse(readFileSync(new URL("../regions.json", import.meta.url), "utf8")) as { regions: { dungeon: { palette?: Record<string, string> } } }).regions.dungeon.palette ?? {};

type Info = { id: string; kind: string; asset: string; source: string; x: number; z: number; action?: string; state?: string; amount?: number };
type Dungeon = {
  player: { state(): { turn: number; finished: boolean; playing: boolean }; goTo(n: number): void; pause(): void; play(): void; setSpeed(v: number): void };
  stage: {
    entities(): Info[];
    renderStats(): { calls: number; triangles: number };
    colors(): Record<string, string>;
    wallInfo(): { opacity: number; transparent: boolean; depthWrite: boolean; castShadow: boolean }[];
    occluders(c: { x: number; y: number }, eye?: { x: number; y: number; z: number }): { opacity: number; depthWrite: boolean }[];
  };
};
declare global { interface Window { dungeon: Dungeon } }

const ents = (page: import("@playwright/test").Page) => page.evaluate(() => window.dungeon.stage.entities());
const find = (list: Info[], id: string) => list.find((e) => e.id === id)!;
/** 턴 n 으로 가서 문·함정이 목표 상태에 닿을 때까지 기다린다. */
async function at(page: import("@playwright/test").Page, n: number) {
  await page.evaluate((k) => { window.dungeon.player.pause(); window.dungeon.player.goTo(k); }, n);
  // 장면이 새 턴을 한 번 그린 뒤에 상태를 읽는다
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.waitForFunction(() => window.dungeon.stage.entities().every((e) => e.amount === undefined || e.amount === 0 || e.amount === 1));
  return ents(page);
}

test.describe("순찰·문·함정 Trace", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/?replay=world");
    await page.waitForFunction(() => !!window.dungeon);
    await page.evaluate(() => { window.dungeon.player.pause(); window.dungeon.player.goTo(0); });
    await page.waitForFunction(() => window.dungeon.stage.entities().find((e) => e.id === "hero")?.action === "idle");
  });

  test("에셋 파일 모형으로 그린다", async ({ page }) => {
    const list = await ents(page);
    expect(list.map((e) => e.id).sort()).toEqual(["d1", "hero", "m1", "m2", "t1"]);
    expect(list.every((e) => e.source === "glb")).toBe(true);
    expect(find(list, "m1").asset).toBe("monster-skeleton");
    expect(find(list, "m2").asset).toBe("monster-bat");
  });

  test("순찰 몬스터가 턴마다 움직이고 문·함정 상태가 바뀐다", async ({ page }) => {
    let l = await at(page, 0);
    expect(find(l, "m1")).toMatchObject({ x: 6, z: 2 });
    expect(find(l, "d1").state).toBe("closed");
    expect(find(l, "t1").state).toBe("on");

    l = await at(page, 2);
    expect(find(l, "m1")).toMatchObject({ x: 4, z: 2 });
    expect(find(l, "d1").state).toBe("open");
    expect(find(l, "t1").state).toBe("off");

    l = await at(page, 3);
    expect(find(l, "m1")).toMatchObject({ x: 3, z: 2 });
    expect(find(l, "d1").state).toBe("closed");
    expect(find(l, "t1").state).toBe("on");
  });

  test("바닥·벽은 칸 수와 상관없이 합친 메시로 그린다(draw call 이 개체 수만큼만)", async ({ page }) => {
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const { calls } = await page.evaluate(() => window.dungeon.stage.renderStats());
    // 칸마다 메시를 따로 그리면 칸 수(여기 9×4 판은 36칸)에 개체 수를 더한 만큼 든다
    // 고정으로 더해지는 것(처음 방향 화살표 2·길 가장자리 선 1 …)을 넉넉히 허용한다: 칸마다였다면 82 쯤이다
    expect(calls).toBeLessThan(60);
  });

  test("걸을 때 walk, 멈추면 idle 동작", async ({ page }) => {
    expect(find(await ents(page), "hero").action).toBe("idle");
    await page.evaluate(() => { window.dungeon.player.setSpeed(0.5); window.dungeon.player.goTo(0); window.dungeon.player.play(); });
    await page.waitForFunction(() => window.dungeon.stage.entities().find((e) => e.id === "hero")?.action === "walk");
    const walking = await ents(page);
    expect(find(walking, "m1").action).toBe("walk");
    await page.evaluate(() => window.dungeon.player.pause());
    await page.evaluate(() => window.dungeon.player.goTo(3));
    await page.waitForFunction(() => window.dungeon.stage.entities().find((e) => e.id === "hero")?.action === "idle");
  });

  test("끝까지 재생하면 탈출", async ({ page }) => {
    await page.evaluate(() => { window.dungeon.player.setSpeed(40); window.dungeon.player.goTo(0); window.dungeon.player.play(); });
    await page.locator(".screen.game[data-finished=true]").waitFor();
    expect(find(await ents(page), "hero")).toMatchObject({ x: 7, z: 1 });
  });

  test("벽이 눈과 모험가·출구 사이를 가려도 모두 반투명이다", async ({ page }) => {
    // 낮은 눈높이(벽 높이 0.5 아래)로 남쪽 벽 너머를 본다: 모험가·출구 앞에 벽이 있다.
    const hero = await page.evaluate(() => window.dungeon.stage.occluders({ x: 1, y: 1 }, { x: 1, y: 0.45, z: 6 }));
    const exit = await page.evaluate(() => window.dungeon.stage.occluders({ x: 7, y: 1 }, { x: 7, y: 0.45, z: 6 }));
    expect(hero.length).toBeGreaterThan(0);
    expect(exit.length).toBeGreaterThan(0);
    for (const w of [...hero, ...exit]) expect(w).toMatchObject({ opacity: 0.5, depthWrite: false });
    const walls = await page.evaluate(() => window.dungeon.stage.wallInfo());
    for (const w of walls) expect(w).toEqual({ opacity: 0.5, transparent: true, depthWrite: false, castShadow: false });
  });
});

test("보물 상자는 모험가가 밟을 때까지 있다가 집으면 사라진다", async ({ page }) => {
  await page.goto("/?replay=level-001");
  await page.waitForFunction(() => !!window.dungeon);
  await page.evaluate(() => { window.dungeon.player.pause(); window.dungeon.player.goTo(0); });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  expect(find(await ents(page), "treasure")).toMatchObject({ kind: "treasure", asset: "chest", state: "present", x: 4, z: 1 });
  await page.evaluate(() => { window.dungeon.player.goTo(6); });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  expect(find(await ents(page), "treasure").state).toBe("taken");
});

test("몬스터에 닿으면 몬스터 attack · 모험가 hit", async ({ page }) => {
  await page.goto("/?replay=world-fail");
  await page.waitForFunction(() => !!window.dungeon);
  await page.evaluate(() => { window.dungeon.player.setSpeed(40); });
  await page.locator(".screen.game[data-finished=true]").waitFor();
  await page.waitForFunction(() => window.dungeon.stage.entities().find((e) => e.id === "hero")?.action === "hit");
  const l = await ents(page);
  expect(find(l, "m1").action).toBe("attack");
});

test("에셋 파일이 빠지면 코드 도형으로 대신 그리고 콘솔에 ID 를 남긴다", async ({ page }) => {
  const warnings: string[] = [];
  page.on("console", (m) => warnings.push(m.text()));
  await page.route("**/models/monster-bat.glb", (r) => r.abort());
  await page.goto("/?replay=world");
  await page.waitForFunction(() => !!window.dungeon);
  const l = await ents(page);
  expect(find(l, "m2")).toMatchObject({ asset: "monster-bat", source: "shape" });
  expect(find(l, "m1").source).toBe("glb");
  expect(warnings.some((w) => w.includes("monster-bat"))).toBe(true);
});

test("3D 색은 장소가 덮어쓴 것 말고는 테마 토큰을 따른다: 숲·바다·밤", async ({ page }) => {
  await page.goto("/?replay=world");
  await page.waitForFunction(() => !!window.dungeon);
  const hex = (v: string) => v.replace("#", "").toLowerCase();
  const seen = new Set<string>();
  for (const key of ["forest", "sea", "night"]) {
    await page.selectOption("#themeSel", key);
    const c = await page.evaluate(() => window.dungeon.stage.colors());
    const t = { ...theme.themes[key], ...place };
    expect(c).toEqual({
      background: hex(t["scene-bg"]),
      floor: hex(t.floor),
      floorAlt: hex(t.floor2),
      // 벽 칸 밑 바닥: 장소가 팔레트 `base` 를 정하지 않으면 테마의 바닥 토큰을 따른다.
      base: hex(t.base ?? t.floor),
      wall: hex(t.wall),
      exit: hex(t.acc),
      hero: hex(t.hero),
    });
    seen.add(`${c.background}${c.hero}${c.exit}`);
  }
  expect(seen.size).toBe(3);
});
