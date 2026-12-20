import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";
import { mkdirSync, readFileSync } from "node:fs";
import { fastReplay } from "./support/fast-replay";
import { EVIDENCE_SHOTS, SHOTS } from "./support/shots";

// 화면 고칠 것(#194).
const area = (page: Page) => page.locator(".editor-area");
const KEY = "dungeon.progress";
const star3 = { escape: true, treasure: true, code: true };

/** 10-20(보스방)을 열어 둔 진도: 10층 1~19단계 3별 + 10-20 은 `fails` 번 틀림. */
async function openBoss(page: Page, fails: number) {
  const levels: Record<string, unknown> = {};
  for (let i = 181; i < 200; i++) levels[`level-${i}`] = { stars: star3, tries: 1, fails: 0, hints: 0 };
  levels["level-200"] = { stars: {}, tries: fails, fails, hints: 0 };
  await page.addInitScript(([k, v]) => localStorage.setItem(k as string, JSON.stringify({ levels: v })), [KEY, levels] as const);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/#/level/level-200");
  await expect(area(page)).toBeFocused();
}

test("7: 10-20 에서 두 번 틀린 뒤 키보드만으로 Alt+H 를 누르면 힌트 창이 열린다", async ({ page }) => {
  await openBoss(page, 2);
  await page.keyboard.press("Alt+h");
  await expect(page.locator("[data-screen=hint]")).toBeVisible();
});

/** 컴파일은 되지만 못 푸는 코드: Careful 이 act 를 채우고, 주문 짝은 비어 있어 실행이 예외로 끝난다. */
async function fillWrong(page: Page) {
  const v = await area(page).inputValue();
  const at = v.indexOf("class Careful extends Walker implements Strategy {\n") + "class Careful extends Walker implements Strategy {\n".length;
  await page.evaluate((p) => (document.querySelector(".editor-area") as HTMLTextAreaElement).setSelectionRange(p, p), at);
  await page.keyboard.insertText("    public void act(Hero hero) {\n        hero.step();\n    }\n");
}


test("7: 컴파일 오류가 떠 있는 10-20 에서도 Alt+H 가 열린다", async ({ page }) => {
  test.setTimeout(90_000);
  await openBoss(page, 2);
  await page.keyboard.press("Control+Enter");
  await expect(page.locator(".diag")).toBeVisible({ timeout: 45_000 });
  await page.keyboard.press("Alt+h");
  await expect(page.locator("[data-screen=hint]")).toBeVisible();
});

test("7: 10-20 처음 코드(컴파일 오류)에서 Alt+H 를 누르면 왜 안 열리는지 말한다", async ({ page }) => {
  test.setTimeout(90_000);
  await openBoss(page, 0);
  await page.keyboard.press("Control+Enter");
  await expect(page.locator(".diag")).toBeVisible({ timeout: 45_000 });
  await page.keyboard.press("Alt+h");
  await expect(page.locator(".status")).toContainText("힌트는 2번 더 틀리면 열려요");
  await expect(page.locator(".status")).toContainText("컴파일 오류는 틀린 횟수에 안 세요");
  await expect(page.locator("[data-screen=hint]")).toHaveCount(0);
});

test("#197 5: 힌트가 열리기 전 Alt+H 는 코드 칸 아래에 눈에 띄는 알림으로 이유를 말한다(결과 창을 거치지 않고)", async ({ page }) => {
  await openBoss(page, 0);
  await expect(page.locator("[data-role=editor-notice]")).toBeHidden();
  await page.keyboard.press("Alt+h");
  const notice = page.locator("[data-role=editor-notice]");
  await expect(notice).toBeVisible();
  await expect(notice).toContainText("힌트는 2번 더 틀리면 열려요");
  await expect(page.locator("[data-screen=hint]")).toHaveCount(0);
});

test("7: 10-20 결과 창에서 Alt+H 를 누르면 곧바로 힌트 창이 열린다", async ({ page }) => {
  test.setTimeout(90_000);
  await openBoss(page, 1);
  await fastReplay(page);
  await fillWrong(page);
  await page.keyboard.press("Control+Enter");
  await expect(page.locator("[data-screen=result]")).toBeVisible({ timeout: 45_000 });
  await page.keyboard.press("Alt+h");
  await expect(page.locator("[data-screen=hint]")).toBeVisible();
});

const KEYS = "dungeon.progress";
async function openFloorBoss(page: Page, chapter: number, size = { width: 1366, height: 768 }) {
  const levels: Record<string, unknown> = {};
  for (let i = 1; i < 20; i++) levels[`level-${String((chapter - 1) * 20 + i).padStart(3, "0")}`] = { stars: star3, tries: 1, fails: 0, hints: 0 };
  await page.addInitScript(([k, v]) => localStorage.setItem(k as string, JSON.stringify({ levels: v })), [KEYS, levels] as const);
  await page.setViewportSize(size);
  await page.goto(`/#/level/level-${String(chapter * 20).padStart(3, "0")}`);
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
}

/** 길 칸(벽 `#`·모험가 시작 `P` 아닌 칸)의 중심 가운데 결과 카드 안에 든 것의 수. 길 칸이 하나도 화면에 없으면(판이 아직 안 섰다) -1. */
const roadsUnderCard = (page: Page, map: string[]) =>
  page.evaluate((mp) => {
    const d = (window as unknown as { dungeon: { stage: { cellScreen(c: { x: number; y: number }): { x: number; y: number } } } }).dungeon;
    const view = document.querySelector("[data-screen=result]")!.parentElement!.getBoundingClientRect();
    const card = document.querySelector("[data-screen=result] .card")!.getBoundingClientRect();
    let n = 0;
    let seen = 0;
    mp.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === "#" || ch === "P") return;
      const p = d.stage.cellScreen({ x, y });
      if (p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1) seen++;
      const px = view.left + p.x * view.width;
      const py = view.top + p.y * view.height;
      if (px >= card.left && px <= card.right && py >= card.top && py <= card.bottom) n++;
    }));
    return seen === 0 ? -1 : n;
  }, map);

for (const chapter of [4, 5]) {
  test(`3: ${chapter}-20 결과 카드가 길을 덮지 않는다(1366×768)`, async ({ page }) => {
    test.setTimeout(90_000);
    mkdirSync(SHOTS, { recursive: true });
    const lv = JSON.parse(readFileSync(new URL(`../../levels/level-${String(chapter * 20).padStart(3, "0")}.json`, import.meta.url), "utf8")) as { map: string[] };
    await openFloorBoss(page, chapter);
    const dist = () => page.evaluate(() => (window as unknown as { dungeon: { stage: { cameraInfo(): { dist: number } } } }).dungeon.stage.cameraInfo().dist);
    const full = await dist();
    await area(page).fill("    hero.step(2);");
    await page.keyboard.press("Control+Enter");
    await expect(page.locator("[data-screen=result]")).toBeVisible({ timeout: 45_000 });
    // 카메라가 카드 자리를 비운 다음 프레임이 그려지길 사건으로 기다린다
    // 판이 카드 옆으로 줄든 카드가 판 아래에 눕든(#215 1), 길 칸의 중심이 카드 안에 들지 않는다
    await expect.poll(() => roadsUnderCard(page, lv.map)).toBe(0);
    await page.waitForTimeout(EVIDENCE_SHOTS ? 300 : 0);
    await page.screenshot({ path: `${SHOTS}/3-${chapter}-20-card.png` });
    // 카드를 닫으면 판은 원래 폭으로 돌아온다
    expect(await dist()).toBeGreaterThanOrEqual(full);
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-screen=result]")).toHaveCount(0);
    await expect.poll(dist).toBeCloseTo(full, 3);
  });
}

// #213 2: 1-20 은 보스방 표시가 없지만 길이 가로로 길어 오른쪽 위 결과 카드가 길 앞 절반을 덮었다. 길 칸의 중심이 카드 안에 들지 않는다.
for (const size of [{ width: 1366, height: 768 }, { width: 1280, height: 800 }]) {
  test(`#213 2: 1-20 결과 카드가 길을 덮지 않는다(${size.width}×${size.height})`, async ({ page }) => {
    test.setTimeout(90_000);
    mkdirSync(SHOTS, { recursive: true });
    const lv = JSON.parse(readFileSync(new URL("../../levels/level-020.json", import.meta.url), "utf8")) as { map: string[] };
    await openFloorBoss(page, 1, size);
    // 판의 네 모서리 칸이 화면에 이루는 가로 폭(화면 폭 몫): 카드가 열려도 판이 읽히는 크기로 남는지 잰다(#215 1)
    const span = () =>
      page.evaluate(([c, r]) => {
        const d = (window as unknown as { dungeon: { stage: { cellScreen(c: { x: number; y: number }): { x: number; y: number } } } }).dungeon;
        const xs = [0, (c as number) - 1].flatMap((x) => [0, (r as number) - 1].map((y) => d.stage.cellScreen({ x, y }).x));
        return Math.max(...xs) - Math.min(...xs);
      }, [lv.map[0].length, lv.map.length] as const);
    const before = await span();
    await area(page).fill("    hero.step(2);");
    await page.keyboard.press("Control+Enter");
    await expect(page.locator("[data-screen=result]")).toBeVisible({ timeout: 45_000 });
    // 카메라가 카드 자리를 비운 다음 프레임이 그려지길 사건으로 기다린다: 길 칸 중심 가운데 카드 안에 든 것의 수
    const covered = () =>
      page.evaluate((map) => {
        const d = (window as unknown as { dungeon: { stage: { cellScreen(c: { x: number; y: number }): { x: number; y: number } } } }).dungeon;
        const view = document.querySelector("[data-screen=result]")!.parentElement!.getBoundingClientRect();
        const card = document.querySelector("[data-screen=result] .card")!.getBoundingClientRect();
        let n = 0;
        map.forEach((row, y) => [...row].forEach((ch, x) => {
          if (ch === "#" || ch === "P") return;
          const p = d.stage.cellScreen({ x, y });
          const px = view.left + p.x * view.width;
          const py = view.top + p.y * view.height;
          if (px >= card.left && px <= card.right && py >= card.top && py <= card.bottom) n++;
        }));
        return n;
      }, lv.map);
    await expect.poll(covered).toBe(0);
    // 카드가 판 옆에 서서 판을 0.64배로 줄이지 않고 판 아래에 눕는다: 판의 폭이 카드가 없을 때의 0.85배 넘게 남는다
    expect(await span()).toBeGreaterThan(before * 0.85);
    await page.screenshot({ path: `${SHOTS}/213-1-20-card-${size.width}.png` });
  });
}

// #215 1: 놓친 판을 보는 카드의 겹침도 지금 그리는 판의 지도로 잰다. 변형 판의 지도가 기본과 다른 단계에서 기본 지도로 재면
// 카드가 길을 덮는데도 판을 줄이지 않거나(8-8 「넓은 판」 17×13 → 21×13), 길을 안 덮는데 쓸데없이 줄인다(5-2 「세로가 긴 판」 13×11 → 13×13).
async function openMissedWorld(page: Page, n: number, world: string) {
  const id = `level-${String(n).padStart(3, "0")}`;
  const lv = JSON.parse(readFileSync(new URL(`../../levels/${id}.json`, import.meta.url), "utf8")) as { variants: { name: string; map: string[] }[] };
  const levels: Record<string, unknown> = {};
  for (let i = 1; i < n; i++) levels[`level-${String(i).padStart(3, "0")}`] = { stars: star3, tries: 1, fails: 0, hints: 0 };
  await page.addInitScript(([k, v]) => localStorage.setItem(k as string, JSON.stringify({ levels: v })), [KEYS, levels] as const);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(`/#/level/${id}`);
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
  // 모범 답이 아닌 순진한 풀이는 기본 판만 깨고 변형 판을 놓친다
  await area(page).fill(readFileSync(new URL(`../../levels/${id}.naive.java`, import.meta.url), "utf8").split("\n").slice(5, -3).join("\n"));
  await page.keyboard.press("Control+Enter");
  await expect(page.locator("[data-screen=result]")).toBeVisible({ timeout: 60_000 });
  await page.locator(`[data-screen=result] .world[data-world="${world}"]`).first().click();
  await expect(page.locator("[data-screen=world]")).toBeVisible({ timeout: 30_000 });
  return lv.variants.find((v) => v.name === world)!.map;
}

/** 지금 그리는 판의 길 칸 중심 가운데 카드(사방 `pad`px 넓힌 자리) 안에 든 것의 수. 길 칸이 하나도 화면에 없으면(판이 아직 안 섰다) -1. */
const coveredBy = (page: Page, map: string[], pad: number) =>
  page.evaluate(([mp, pd]) => {
    const d = (window as unknown as { dungeon: { stage: { cellScreen(c: { x: number; y: number }): { x: number; y: number } } } }).dungeon;
    const view = document.querySelector("[data-screen=world]")!.parentElement!.getBoundingClientRect();
    const card = document.querySelector("[data-screen=world] .card")!.getBoundingClientRect();
    let n = 0;
    let seen = 0;
    (mp as string[]).forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === "#" || ch === "P") return;
      const p = d.stage.cellScreen({ x, y });
      const px = view.left + p.x * view.width;
      const py = view.top + p.y * view.height;
      if (p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1) seen++;
      if (px >= card.left - (pd as number) && px <= card.right + (pd as number) && py >= card.top - (pd as number) && py <= card.bottom + (pd as number)) n++;
    }));
    return seen === 0 ? -1 : n;
  }, [map, pad] as const);

test("#215 1: 놓친 판(21×13)을 보는 카드가 그 판의 길을 덮지 않는다(1366×768)", async ({ page }) => {
  test.setTimeout(90_000);
  mkdirSync(SHOTS, { recursive: true });
  const map = await openMissedWorld(page, 148, "넓은 판");
  // 카메라가 카드 자리를 비운 다음 프레임이 그려지길 사건으로 기다린다
  await expect.poll(() => coveredBy(page, map, 10)).toBe(0);
  await page.screenshot({ path: `${SHOTS}/215-1-world-card-wide-1366.png` });
});

test("#215 1: 길이 카드 밖에 드는 놓친 판(13×13)은 카드가 열려도 판을 줄이지 않는다(1366×768)", async ({ page }) => {
  test.setTimeout(90_000);
  mkdirSync(SHOTS, { recursive: true });
  const map = await openMissedWorld(page, 82, "세로가 긴 판");
  await expect.poll(() => coveredBy(page, map, 0)).toBe(0);
  expect(await page.locator(".screen.game .view").evaluate((v) => (v as HTMLElement).style.getPropertyValue("--room"))).toBe("");
  await page.screenshot({ path: `${SHOTS}/215-1-world-card-tall-1366.png` });
});

// #215 2: 초5 가 1-20 을 ★☆★ 로 깼는데 보물 별 조건을 어디서 보는지, 보물이 어디 있었는지 못 찾았다.
test("#215 2: 1-20 은 시작 화면에 별 셋의 조건이 보이고, 보물을 못 얻고 깬 카드는 보물이 지도 어디 있었는지 말한다", async ({ page }) => {
  test.setTimeout(90_000);
  mkdirSync(SHOTS, { recursive: true });
  await openFloorBoss(page, 1, { width: 1366, height: 768 });
  const goals = page.locator(".chip.goals .goal");
  await expect(goals).toHaveText(["★출구 도착", "★보물 얻기", "★22줄 이하"]);
  await page.screenshot({ path: `${SHOTS}/215-2-goals-before-run-1-20.png` });
  // 1-7: 보물은 곁길 끝에 있고, 곧장 출구로 가면 보물 별만 놓친다
  await page.goto("/#/level/level-007");
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
  await area(page).fill("    hero.step(8);");
  await page.keyboard.press("Control+Enter");
  const miss = page.locator('[data-screen=result] .row.miss[data-star="treasure"]');
  await expect(miss).toBeVisible({ timeout: 45_000 });
  await expect(miss).toContainText("보물은 지도 6열 2행에 있어요");
  await expect(page.locator("[data-screen=result] .row.ok[data-star=escape]")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/215-2-treasure-spot-card-1-7.png` });
});

/** 긴 이름(최대 35자)의 놓친 판 칩을 실제 결과 카드 컴포넌트로 세워 본다. */
async function mountWorldCard(page: Page, names: string[]) {
  await page.evaluate(async (ns) => {
    const { ResultView } = await import("/src/app/result-view.ts");
    const { el } = await import("/src/app/dom.ts");
    void el;
    const model = {
      stars: { escape: true, treasure: false, code: true },
      earned: 2,
      escaped: true,
      turns: 40,
      rows: [
        { kind: "ok", star: "escape", text: "출구 도착" },
        { kind: "miss", star: "treasure", text: "모든 판에서 보물을 줍고 출구에 닿으면 ★ 하나 더 · 놓친 판", worlds: ns },
        { kind: "note", text: `${ns[0]} · 12번째 줄 · 쉬는 줄이 이 판에서만 모자라요`, clue: { names: [ns[0]], text: "12번째 줄 · 쉬는 줄이 이 판에서만 모자라요" } },
      ],
    };
    const view = document.querySelector(".screen.game .view") as HTMLElement;
    const rv = new ResultView({ title: "9-15 · 두 번째 순찰은 더 오래", model: model as never, actions: [{ keys: ["Escape"], kbd: "Esc", label: "닫기", run: () => {} }], onWorld: () => {}, instant: true });
    view.append(rv.root);
  }, names);
}

test("4: 놓친 판 이름 칩은 긴 이름도 글자가 잘리거나 깨지지 않고 읽힌다(1366×768)", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/#/level/level-001");
  await expect(area(page)).toBeFocused();
  const longName = "8칸 더 긴 길, 순찰이 다른 때 시작, 보물이 다른 곳 (2)";
  await mountWorldCard(page, ["큰 나선 판 (3)", longName]);
  const chips = page.locator("[data-screen=result] .row .world");
  await expect(chips).toHaveCount(3);
  const m = await chips.evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); const card = e.closest(".card")!.getBoundingClientRect(); const cs = getComputedStyle(e); return { text: e.textContent, w: r.width, h: r.height, line: parseFloat(cs.lineHeight), fs: parseFloat(cs.fontSize), clipped: e.scrollWidth > e.clientWidth + 1, outside: r.right > card.right - 8 || r.left < card.left }; }));
  for (const c of m) {
    expect(c.clipped, `${c.text} 이 잘린다`).toBe(false);
    expect(c.outside, `${c.text} 이 카드 밖으로 나간다`).toBe(false);
    // 줄 높이가 글자 크기의 1.4 배 이상이고 글자 크기는 13px 이상(작아 읽기 힘들지 않게)
    expect(c.fs, `${c.text} 글자 크기`).toBeGreaterThanOrEqual(13);
    expect(c.line / c.fs, `${c.text} 줄 높이`).toBeGreaterThanOrEqual(1.4);
  }
  await page.screenshot({ path: `${SHOTS}/4-world-chip.png` });
});

// #207 2: 칩이 없는 줄·칩으로 끝나는 줄도 낭독기가 다음 줄과 이어 읽지 않게 마침표로 맺는다(그려진 카드의 줄마다).
test("#207 2: 결과 카드의 줄은 칩이 걸러져 비든 칩으로 끝나든 마침표로 맺는다", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/#/level/level-001");
  await expect(area(page)).toBeFocused();
  await page.evaluate(async () => {
    const { ResultView } = await import("/src/app/result-view.ts");
    const model = {
      stars: { escape: false, treasure: false, code: true },
      earned: 1,
      escaped: false,
      turns: 40,
      rows: [
        // 탈출 줄: 두 판 모두 설명 줄에 이름이 이미 칩으로 서 있다 → 칩 없이 글로 끝난다
        { kind: "miss", star: "escape", text: "모든 판에서 출구에 닿으면 ★ 하나 더 · 놓친 판", worlds: ["가 판", "나 판"] },
        { kind: "note", text: "가 판, 나 판 · 3번째 줄 · 벽에 막혀요", clue: { names: ["가 판", "나 판"], text: "3번째 줄 · 벽에 막혀요" } },
        // 보물 줄: 칩으로 끝난다
        { kind: "miss", star: "treasure", text: "모든 판에서 보물을 줍고 출구에 닿으면 ★ 하나 더 · 놓친 판", worlds: ["다 판"] },
      ],
    };
    const view = document.querySelector(".screen.game .view") as HTMLElement;
    view.append(new ResultView({ title: "1-1 · 첫 걸음", model: model as never, actions: [{ keys: ["Escape"], kbd: "Esc", label: "닫기", run: () => {} }], instant: true }).root);
  });
  const rows = page.locator("[data-screen=result] .rows .row");
  await expect(rows).toHaveCount(3);
  const lines = await rows.evaluateAll((els) => els.map((e) => (e as HTMLElement).innerText.trim()));
  for (const l of lines) expect(l, `줄이 마침표로 맺지 않는다: ${l}`).toMatch(/[.!?…]$/);
  // 낭독기가 이어 읽는 글: 줄 사이에 끊김이 있다
  expect(lines.join(" ")).toMatch(/놓친 판\.\s+가 판/);
});

for (const width of [1280, 1366]) {
  test(`6: 편집기 머리 안내 「되감기」가 ${width} 폭에서 낱말 가운데서 줄바꿈되지 않는다`, async ({ page }) => {
    mkdirSync(SHOTS, { recursive: true });
    await page.setViewportSize({ width, height: 768 });
    await page.goto("/#/level/level-001");
    await expect(area(page)).toBeFocused();
    await fastReplay(page);
    await page.keyboard.press("F10");
    await expect(page.locator(".filebar .status")).toContainText("F9 되감기");
    // 「되감기」 세 글자가 한 줄에 있다(글자마다 위쪽 좌표가 같다)
    const tops = await page.locator(".filebar .status").evaluate((s) => {
      const n = s.firstChild as Text;
      const at = n.textContent!.indexOf("되감기");
      return [0, 1, 2].map((k) => { const r = document.createRange(); r.setStart(n, at + k); r.setEnd(n, at + k + 1); return Math.round(r.getBoundingClientRect().top); });
    });
    expect(new Set(tops).size, `「되감기」 글자 위치 ${tops}`).toBe(1);
    await page.screenshot({ path: `${SHOTS}/6-rewind-${width}.png` });
  });
}

test("8: 로그인 전 첫 화면과 관리 화면을 열어도 콘솔 오류·실패한 요청이 없다", async ({ page }) => {
  const bad: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") bad.push(`console: ${m.text()}`); });
  page.on("pageerror", (e) => bad.push(`pageerror: ${e.message}`));
  page.on("response", (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
  // 관리 화면은 경로 /admin 이다(main.ts). `/#/admin` 은 게임 앱의 해시라 관리 화면이 아니다(#197 6).
  for (const url of ["/", "/#/level/level-001", "/admin"]) {
    await page.goto(url);
    await page.waitForLoadState("networkidle");
  }
  // 로그인 칸이 떠 있어야 관리 화면이 정말 열린 것이다
  await expect(page.locator("input[type=password]")).toBeVisible();
  expect(bad).toEqual([]);
});
