import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";
import { mkdirSync } from "node:fs";

// 8층 열쇠·7층 잠긴 출구와 답하기·10층 공방 문이 3D 판에 그려진다(#111).
type Info = { id: string; kind: string; asset: string; source: string; x: number; z: number; state?: string; amount?: number };
type Dungeon = { player: { pause(): void; goTo(n: number): void }; stage: { entities(): Info[] } };
declare global { interface Window { dungeon: Dungeon } }

const SHOTS = process.env.SHOTS_DIR;
const ents = (page: Page) => page.evaluate(() => window.dungeon.stage.entities());
const note = (page: Page) => page.locator(".notechip");

async function open(page: Page, pick: string): Promise<void> {
  await page.goto(`/?replay=${pick}`);
  await page.waitForFunction(() => !!window.dungeon);
  await at(page, 0);
}

/** 턴 n 으로 가서 문이 목표 상태에 닿은 뒤의 개체를 돌려준다. */
async function at(page: Page, n: number): Promise<Info[]> {
  await page.evaluate((k) => { window.dungeon.player.pause(); window.dungeon.player.goTo(k); }, n);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.waitForFunction(() => window.dungeon.stage.entities().every((e) => e.amount === undefined || e.amount === 0 || e.amount === 1));
  return ents(page);
}

async function shot(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

test("열쇠 판: 열쇠 칸마다 열쇠가 놓이고 주운 턴부터 사라진다", async ({ page }) => {
  await open(page, "level-142");
  let keys = (await ents(page)).filter((e) => e.kind === "key");
  expect(keys.map((k) => k.id).sort()).toEqual(["0", "1", "2", "3"]);
  expect(keys.every((k) => k.state === "present" && k.source === "glb" && k.asset === "key")).toBe(true);
  expect(keys.find((k) => k.id === "1")).toMatchObject({ x: 6, z: 3 });
  await expect(note(page)).toBeHidden();
  await shot(page, "keys-142-start");

  keys = (await at(page, 5)).filter((e) => e.kind === "key");
  expect(keys.find((k) => k.id === "3")!.state).toBe("taken");
  expect(keys.filter((k) => k.state === "present")).toHaveLength(3);
  await expect(note(page)).toHaveText(/열쇠를 주웠어요 \(1\/4\)/);

  await at(page, 6);
  await expect(note(page)).toBeHidden();
  keys = (await at(page, 43)).filter((e) => e.kind === "key");
  expect(keys.every((k) => k.state === "taken")).toBe(true);
  await expect(note(page)).toHaveText(/\(4\/4\)/);
  await shot(page, "keys-142-end");

  // 되감으면 다시 놓인다
  keys = (await at(page, 4)).filter((e) => e.kind === "key");
  expect(keys.every((k) => k.state === "present")).toBe(true);
});

test("141: 열쇠를 차례로 줍는 진행", async ({ page }) => {
  await open(page, "level-141");
  await shot(page, "keys-141-start");
  await at(page, 11);
  await expect(note(page)).toHaveText(/\(1\/3\)/);
  await shot(page, "keys-141-first");
  const keys = (await at(page, 30)).filter((e) => e.kind === "key");
  expect(keys.filter((k) => k.state === "taken").map((k) => k.id).sort()).toEqual(["1", "2"]);
});

test("물음 판: 답하기 전 출구는 닫혀 있고 맞는 답 턴에 열린다", async ({ page }) => {
  await open(page, "level-121");
  let lock = (await ents(page)).find((e) => e.kind === "exit-lock")!;
  expect(lock.state).toBe("closed");
  await shot(page, "ask-121-start");

  lock = (await at(page, 21)).find((e) => e.kind === "exit-lock")!;
  expect(lock.state).toBe("closed");
  await expect(note(page)).toBeHidden();
  await shot(page, "ask-121-before-answer");

  lock = (await at(page, 22)).find((e) => e.kind === "exit-lock")!;
  expect(lock.state).toBe("open");
  await expect(note(page)).toHaveText(/8 .*맞아요/);
  await shot(page, "ask-121-answered");

  lock = (await at(page, 20)).find((e) => e.kind === "exit-lock")!;
  expect(lock.state).toBe("closed");
});

test("열쇠·물음이 없는 판에는 열쇠·잠긴 출구가 없다", async ({ page }) => {
  await open(page, "level-001");
  const list = await ents(page);
  expect(list.some((e) => e.kind === "key" || e.kind === "exit-lock" || e.kind === "gate")).toBe(false);
});

test("공방 문은 닫혀 있다가 열리는 턴에 열린다", async ({ page }) => {
  await open(page, "gates");
  let gate = (await ents(page)).find((e) => e.kind === "gate")!;
  expect(gate).toMatchObject({ id: "가운뎃문", state: "closed", x: 3, z: 1 });
  gate = (await at(page, 3)).find((e) => e.kind === "gate")!;
  expect(gate.state).toBe("open");
  await expect(note(page)).toHaveText(/가운뎃문/);
  await shot(page, "gates-open");
});
