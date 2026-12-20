import { type Page } from "@playwright/test";
import { CLASS_SETTINGS_POLL_MS } from "../src/app/class-settings-poll";
import { asOwner, newContextAs } from "./support/api";
import { expect, test } from "./support/compile-cache";
import { fastReplay } from "./support/fast-replay";
import { mkdirSync } from "node:fs";
import { SHOTS } from "./support/shots";

// 화면 고칠 것(#190): 전체 선택·…
const area = (page: Page) => page.locator(".editor-area");

test("3: 잠긴 줄이 있는 단계에서 Ctrl+A → Delete 는 고칠 수 있는 줄 전체를 지우고, Ctrl+A 를 한 번 더 누르면 글 전체가 골라진다", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/#/level/level-101");
  await expect(area(page)).toBeFocused();
  const before = await area(page).inputValue();
  await page.keyboard.press("Control+A");
  const first = await page.evaluate(() => { const a = document.querySelector(".editor-area") as HTMLTextAreaElement; return [a.selectionStart, a.selectionEnd]; });
  expect(first[1] - first[0], "잠긴 줄 말고 고칠 줄만 골라진다").toBeLessThan(before.length);
  await page.keyboard.press("Delete");
  const after = await area(page).inputValue();
  expect(after.length).toBe(before.length - (first[1] - first[0]));
  // 틀(잠긴 줄)이 남는 까닭을 말한다(#199 1)
  await expect(page.locator("[data-role=editor-notice]")).toHaveText("잠긴 줄(틀)은 지울 수 없어요 — 빈 칸에 채워 쓰세요");
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/lock-keep-note.png` });
  // 한 번 더: 글 전체
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Control+A");
  const all = await page.evaluate(() => { const a = document.querySelector(".editor-area") as HTMLTextAreaElement; return [a.selectionStart, a.selectionEnd, a.value.length]; });
  expect(all).toEqual([0, after.length, after.length]);
});

// #207 3: Ctrl+A 뒤 글자를 치면 칸에는 들어가는데 「지울 수 없어요」 가 같이 떠 있어 무엇이 거부됐는지 헷갈렸다.
test("#207 3: Ctrl+A 뒤 글자를 치면 칸에 들어가고 「지울 수 없어요」 안내는 거둔다. 잠긴 줄까지 고른 채 치면 그 거부만 말한다", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/#/level/level-101");
  await expect(area(page)).toBeFocused();
  const notice = page.locator("[data-role=editor-notice]");
  await page.keyboard.press("Control+A");
  await expect(notice).toHaveText("잠긴 줄(틀)은 지울 수 없어요 — 빈 칸에 채워 쓰세요");
  await page.keyboard.type("Q");
  await expect(area(page)).toHaveValue(/Q/);
  await expect(notice).toBeHidden();
  // 글 전체를 고른 채 치면 잠긴 줄이 걸려 거부된다: 그때는 그 거부만 말한다
  const kept = await area(page).inputValue();
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Control+A");
  await page.keyboard.type("Z");
  await expect(area(page)).toHaveValue(kept);
  await expect(notice).toContainText("잠긴 줄은 고칠 수 없어요");
  await expect(notice).not.toContainText("지울 수 없어요");
});

// #215 3: Ctrl+A 를 누르자마자 아무것도 지우지 않았는데 붉은 「지울 수 없어요」 가 떠 오류로 읽혔다. 안내는 강조색, 입력을 물리쳤을 때만 붉다.
test("#215 3: Ctrl+A 미리 안내는 오류색이 아니고, 잠긴 줄을 건드려 거부당했을 때만 붉다", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/#/level/level-101");
  await expect(area(page)).toBeFocused();
  const notice = page.locator("[data-role=editor-notice]");
  const tone = () => notice.evaluate((n) => ({ tone: (n as HTMLElement).dataset.tone, border: getComputedStyle(n).borderTopColor, bg: getComputedStyle(n).backgroundColor }));
  await page.keyboard.press("Control+A");
  await expect(notice).toHaveText("잠긴 줄(틀)은 지울 수 없어요 — 빈 칸에 채워 쓰세요");
  const info = await tone();
  expect(info.tone).toBe("info");
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/215-3-ctrl-a-info.png` });
  // 한 번 더 누르면 글 전체: 잠긴 줄까지 골라 친 글자는 거부된다
  await page.keyboard.press("Control+A");
  await page.keyboard.type("Z");
  await expect(notice).toContainText("잠긴 줄은 고칠 수 없어요");
  const warn = await tone();
  expect(warn.tone).toBe("warn");
  expect(warn.border, "거부는 안내와 다른(붉은) 색").not.toBe(info.border);
  expect(warn.bg).not.toBe(info.bg);
  await page.screenshot({ path: `${SHOTS}/215-3-reject-warn.png` });
});

// #209 1: 앞뒤 공통 글자를 깎은 값(칸 첫 글자와 같은 공백·끝 줄바꿈과 같은 Enter)이 0 이라 받아들인 입력인데도 안내가 남았다.
test("#209 1: Ctrl+A 뒤 공백·Enter 를 쳐도 칸에 들어가고 「지울 수 없어요」 안내는 거둔다", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/#/level/level-101");
  await expect(area(page)).toBeFocused();
  const notice = page.locator("[data-role=editor-notice]");
  for (const key of ["Space", "Enter"]) {
    await page.reload();
    await expect(area(page)).toBeFocused();
    const before = await area(page).inputValue();
    await page.keyboard.press("Control+A");
    await expect(notice).toHaveText("잠긴 줄(틀)은 지울 수 없어요 — 빈 칸에 채워 쓰세요");
    await page.keyboard.press(key);
    await expect(area(page)).not.toHaveValue(before);
    await expect(notice, key).toBeHidden();
  }
});

// #209 2: 비운 칸에서 Ctrl+A+Delete 를 또 하면 빈 칸을 건너뛰어 run() 본문을 지우고 커서가 run() 안으로 가서, 이어 친 메서드가 엉뚱한 곳에 들어갔다.
test("#209 2: Ctrl+A → Delete 로 비운 칸에 커서가 남고, 다시 Ctrl+A → Delete 해도 run() 본문은 그대로, 이어 친 메서드는 그 칸에 들어간다", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const caret = () => page.evaluate(() => { const a = document.querySelector(".editor-area") as HTMLTextAreaElement; return [a.selectionStart, a.selectionEnd]; });
  for (const id of ["level-120", "level-180"]) {
    await page.goto(`/#/level/${id}`);
    await page.reload();
    await expect(area(page)).toBeFocused();
    const before = await area(page).inputValue();
    await page.keyboard.press("Control+A");
    const [from, to] = await caret();
    await page.keyboard.press("Delete");
    const emptied = before.slice(0, from) + before.slice(to);
    await expect(area(page)).toHaveValue(emptied);
    expect(await caret(), `${id}: 지운 칸에 커서`).toEqual([from, from]);
    await page.keyboard.press("Control+A");
    await page.keyboard.press("Delete");
    await expect(area(page), `${id}: run() 본문`).toHaveValue(emptied);
    expect(await caret(), `${id}: 커서는 그 칸에`).toEqual([from, from]);
    await page.keyboard.type("void a() {}");
    await expect(area(page)).toHaveValue(before.slice(0, from) + "void a() {}\n" + before.slice(to));
  }
});

test("3: 1-1 에서 Ctrl+A → Delete 는 코드 전체를 지운다(맨 끝 줄바꿈 하나만이 아니라)", async ({ page }) => {
  await page.goto("/#/level/level-001");
  await expect(area(page)).toBeFocused();
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Delete");
  await expect(area(page)).toHaveValue("");
});

test("4: 소리 단추 이름은 「소리」로 고정이고 상태는 aria-pressed 와 눈에 보이는 켬/끔이다", async ({ page }) => {
  await page.goto("/");
  const b = page.locator("[data-role=sound-toggle]");
  await expect(b).toHaveAccessibleName("소리");
  await expect(b).toHaveAttribute("aria-pressed", "true");
  await expect(b.locator(".toggle-state")).toHaveText("켬");
  await b.click();
  await expect(b).toHaveAccessibleName("소리");
  await expect(b).toHaveAttribute("aria-pressed", "false");
  await expect(b.locator(".toggle-state")).toHaveText("끔");
  await expect(b.locator(".toggle-state")).toBeVisible();
});

test("1: 수업 중 반 소리를 끄면 열려 있는 학생 화면이 새로고침 없이 곧 꺼지고, 켜면 돌아온다", async ({ browser, baseURL }) => {
  test.setTimeout(60_000);
  const roomId = await asOwner(browser, baseURL, async (api) => {
    const room = await api.call<{ id: number }>("POST", "/api/classrooms", { name: "열린화면반" });
    await api.call("POST", "/api/accounts", { username: "live190", password: "password1", displayName: "열린학생", role: "STUDENT", classroomIds: [room.id] });
    return room.id;
  });
  const setClassSound = (sound: boolean) => asOwner(browser, baseURL, (api) => api.call("PATCH", `/api/classrooms/${roomId}/settings`, { sound }));

  const ctx = await newContextAs(browser, baseURL, "live190");
  const page = await ctx.newPage();
  await page.clock.install();
  await page.goto("/");
  const toggle = page.locator("[data-role=sound-toggle]");
  const note = page.locator("[data-role=sound-class-off]");
  await expect(toggle).toBeVisible();
  await expect(note).toHaveText("");

  // 선생님이 끈다 — 이 화면은 새로고침하지 않는다. 주기가 한 번 지나면 꺼진다
  await setClassSound(false);
  await page.clock.runFor(CLASS_SETTINGS_POLL_MS + 500);
  await expect(toggle).toBeHidden();
  await expect(note).toHaveText(/선생님이 껐어요/);
  await expect(note).toHaveAttribute("role", "status");

  await setClassSound(true);
  await page.clock.runFor(CLASS_SETTINGS_POLL_MS + 500);
  await expect(toggle).toBeVisible();
  await expect(note).toHaveText("");
  await ctx.close();
});

const result = (page: Page) => page.locator("[data-screen=result]");

test("5: 준비(컴파일) 중에 누른 F10 뒤의 Ctrl+Enter 는 사라지지 않고, 끝나면 한 턴씩이 아니라 이어서 재생한다", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/#/level/level-001");
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
  await page.evaluate(() => {
    const w = window as unknown as { __ccBuild?: (...a: unknown[]) => Promise<unknown> };
    const orig = w.__ccBuild!;
    w.__ccBuild = (...a) => new Promise((r) => setTimeout(() => r(orig(...a)), 1500));
  });
  await page.keyboard.press("F10");
  await expect(page.locator(".status")).toContainText("한 턴씩");
  await page.keyboard.press("F10");
  await expect(page.locator("[data-role=level-notice]")).toContainText("준비 중이에요");
  await page.keyboard.press("Control+Enter");
  await expect(page.locator(".status")).not.toContainText("한 턴씩");
  await expect(page.locator("[data-role=level-notice]")).toContainText("이어서 재생해요");
  // 한 턴에서 멈추지 않고 끝까지 재생해 결과가 선다
  await expect(result(page)).toBeVisible({ timeout: 45_000 });
});

test("5: 한 턴씩 보는 중의 Ctrl+Enter 는 코드 칸에 초점이 없어도 다시 실행한다", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/#/level/level-001");
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
  await page.keyboard.press("F10");
  await expect(page.locator(".screen.game")).toHaveAttribute("data-turn", "1", { timeout: 45_000 });
  await expect(area(page)).not.toBeFocused();
  await page.keyboard.press("Control+Enter");
  await expect(result(page)).toBeVisible({ timeout: 45_000 });
});

/** 1단계 풀이를 느리게(초당 0.3 턴) 재생해 중간에 막대를 만질 시간을 번다. */
async function startSlow(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/#/level/level-001");
  await expect(area(page)).toBeFocused();
  await page.evaluate(() => {
    const P = (window as unknown as { dungeon: { player: { constructor: { prototype: { setSpeed(n: number): void } } } } }).dungeon.player.constructor;
    const orig = P.prototype.setSpeed;
    P.prototype.setSpeed = function (this: unknown) { return orig.call(this, 0.3); };
  });
  await page.keyboard.press("Control+Home");
  await page.keyboard.press("End");
  for (let i = 0; i < 3; i++) await page.keyboard.press("Backspace");
  await page.keyboard.type("3);");
  await page.keyboard.press("Control+Enter");
  await expect(page.locator(".screen.game")).toHaveAttribute("data-playing", "true", { timeout: 45_000 });
}

// 느린 재생 한 판에서 막대를 차례로 본다(시험마다 단계를 열고 컴파일하고 재생을 시작하지 않는다): 단추들·초점 → 속도·Enter 안내 → 재생 중 Alt+H → Space 한 번.
test("8·7·9: 재생이 시작되면 초점이 멈춤 단추로 가고 막대는 진짜 단추들이며, 속도 단추가 바뀌고, 재생 중 Alt+H 는 까닭을 말하고, 멈춤 단추에서 Space 한 번은 한 번만 멈춘다", async ({ page }) => {
  test.setTimeout(90_000);
  await startSlow(page);
  const bar = page.getByRole("group", { name: "재생 조종" });
  await expect(bar).toBeVisible();
  await expect(bar.getByRole("button", { name: /^멈춤/ })).toBeFocused();
  for (const n of [/^한 턴/, /^건너뛰기/, /^재생 속도/]) await expect(bar.getByRole("button", { name: n })).toBeVisible();

  // 7: Enter 는 건너뛰기라고 말하고, 속도 단추가 속도를 바꾼다
  await expect(page.locator("[data-role=play-status]")).toContainText("Enter 건너뛰기");
  const speed = page.locator("[data-role=play-speed]");
  const first = await speed.textContent();
  await speed.click();
  expect(await speed.textContent(), "누르면 다른 속도로 바뀐다").not.toBe(first);
  await bar.getByRole("button", { name: /^멈춤/ }).focus();

  // 9: 재생 중 Alt+H 는 말없이 사라지지 않는다
  await page.keyboard.press("Alt+H");
  await expect(page.locator("[data-role=level-notice]")).not.toBeEmpty();

  // 8: 초점이 멈춤 단추에 있어도 Space 한 번은 한 번만 멈춘다 — 프레임 두 번을 지나도 멈춘 채다
  await expect(page.locator(".screen.game")).toHaveAttribute("data-playing", "true");
  await page.keyboard.press("Space");
  await expect(page.locator(".filebar .status")).toContainText("멈춤");
  await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  await expect(page.locator(".filebar .status")).toContainText("멈춤");
  await expect(page.locator(".screen.game")).toHaveAttribute("data-playing", "false");
});

test("6·11: 놓친 판 칩이 설명 줄 머리에 서고 이름이 글로 되풀이되지 않으며, 결과 창 단추 글은 1280×800 에서도 한 줄이다", async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(([k, v]) => localStorage.setItem(k as string, JSON.stringify({ levels: v })), [
    "dungeon.progress",
    Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`level-${String(i + 1).padStart(3, "0")}`, { stars: { escape: true, treasure: true, code: true }, tries: 1, fails: i === 19 ? 3 : 0, hints: 0 }])),
  ] as const);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/#/level/level-068");
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
  await area(page).fill("    hero.step(12);\n    hero.turnRight();\n    hero.step(6);");
  await page.keyboard.press("Control+Enter");
  await expect(result(page)).toBeVisible({ timeout: 45_000 });
  const clue = result(page).locator(".row.note", { has: page.locator(".world") });
  await expect(clue).toHaveCount(2);
  for (const row of await clue.all()) {
    const chip = (await row.locator(".world").first().textContent()) ?? "";
    const text = (await row.textContent()) ?? "";
    expect(text.split(chip).length - 1, `「${chip}」 이름은 줄에 한 번만: ${text}`).toBe(1);
    expect(text.startsWith(chip), "칩이 줄 머리").toBe(true);
  }
  // 결과 창 단추는 어느 단추도 두 줄로 꺾이지 않고 카드 안에서 보인다
  const boxes = await result(page).locator(".act .btn").evaluateAll((bs) => bs.map((b) => ({ text: b.textContent, h: b.getBoundingClientRect().height, lh: parseFloat(getComputedStyle(b).lineHeight) || 18 })));
  for (const b of boxes) expect(b.h, `「${b.text}」 단추가 꺾였다`).toBeLessThan(b.lh * 2 + 12);
  await expect(result(page).locator(".act .btn").last()).toBeInViewport();
});

test("10: 1-1 에서 벽에 부딪히면 실마리는 두 줄까지(카드 전체 넉 줄)고 호출·방향·칸 수 같은 말이 없다", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/#/level/level-001");
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
  await area(page).fill("    hero.step(5);");
  await page.keyboard.press("Control+Enter");
  await expect(result(page)).toBeVisible({ timeout: 45_000 });
  const notes = result(page).locator(".row.note");
  // 끝난 까닭 한 줄 + 실마리 두 줄 + 힌트 안내 한 줄(전에는 실마리가 세 줄이라 다섯 줄이었다)
  expect(await notes.count()).toBeLessThanOrEqual(4);
  await expect(result(page)).not.toContainText("가운데");
  await expect(result(page)).not.toContainText(/호출|방향|칸 수/);
});
