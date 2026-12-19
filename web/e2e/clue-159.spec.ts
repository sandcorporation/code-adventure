import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";
import { mkdirSync } from "node:fs";
import { fastReplay } from "./support/fast-replay";

// 리뷰 7바퀴(#159): 1-20 은 한 구간씩 나아갈 수 있고(시작 코드·첫 실패 문장·힌트 2번 만에 열림),
// 놓친 판의 결과 줄은 그 판에서 틀린 줄과 까닭을 바로 보여 준다(4-8).
const KEY = "dungeon.progress";
const SHOTS = process.env.SHOTS_DIR ?? "/tmp/ca-rv7w-shots";
const star3 = { escape: true, treasure: true, code: true };
const area = (page: Page) => page.locator(".editor-area");
const card = (page: Page) => page.locator("[data-screen=result]");

async function openBoss(page: Page, bossFails = 0): Promise<void> {
  const levels: Record<string, unknown> = {};
  for (let i = 1; i < 20; i++) levels[`level-${String(i).padStart(3, "0")}`] = { stars: star3, tries: 1, fails: 0, hints: 0 };
  if (bossFails > 0) levels["level-020"] = { stars: {}, tries: bossFails, fails: bossFails, hints: 0 };
  await page.addInitScript(([k, v]) => localStorage.setItem(k as string, JSON.stringify({ levels: v })), [KEY, levels] as const);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/#/level/level-020");
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
}

async function runCode(page: Page, body: string): Promise<void> {
  await area(page).fill(body);
  await page.keyboard.press("Control+Enter");
  await expect(card(page)).toBeVisible({ timeout: 0 });
}

test("1-20: 처음 열면 한 구간씩 써서 돌려 보라고 하고, 첫 구간만 쓰면 어디까지 왔는지 알려 주며, 벽 횟수 문장은 그 횟수가 무엇을 센 것인지 말한다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await openBoss(page);
  await expect(area(page)).toHaveValue(/한 구간씩 써서 돌려 보세요/);
  await page.screenshot({ path: `${SHOTS}/1-20-first-open.png` });
  // 첫 복도 한 구간(4칸 걷고 오른쪽)만 쓴 첫 시도
  await runCode(page, "    hero.step(4);\n    hero.turnRight();\n    hero.step(4);");
  await page.screenshot({ path: `${SHOTS}/1-20-first-fail.png` });
  await expect(card(page)).toContainText("마지막으로 실행한 줄은 3번째 줄이에요");
  await expect(card(page)).toContainText("출구까지 더 가야 해요");
  await expect(card(page)).toContainText("지나온 곳 · 문 0/2");
  // 같은 화면에서 다시 쓴다: 첫 복도는 4칸인데 5칸을 걷게 하면 5번째 걸음에서 벽 — 횟수가 무엇을 센 것인지 말한다
  await page.keyboard.press("r");
  await expect(area(page)).toBeFocused();
  await runCode(page, "    hero.step(5);");
  await expect(card(page)).toContainText(/1번째 줄은 4칸을 걷고 벽에 닿았어요 · 걸으려던 칸 수가 알맞은지 보세요/);
  await expect(card(page)).not.toContainText("쉬지 않면");
});

test("1-20: 두 번째 시도(2번 틀린 뒤)에는 힌트가 열려 있다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await openBoss(page, 1);
  await runCode(page, "    hero.step(4);\n    hero.turnRight();\n    hero.step(3);");
  await page.screenshot({ path: `${SHOTS}/1-20-second-try.png` });
  // 이미 1번 틀렸고 지금 2번째 — 보스방은 2번 틀리면 힌트가 열린다(일반 단계는 3번)
  await expect(card(page)).not.toContainText("힌트는");
  await page.keyboard.press("Alt+h");
  await expect(page.locator("[data-screen=hint]")).toBeVisible();
});

test("4-8: 놓친 판의 결과 줄에서 그 판의 틀린 줄과 까닭을 바로 읽는다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/#/level/level-068");
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
  await runCode(page, "    hero.step(12);\n    hero.turnRight();\n    hero.step(6);");
  await page.screenshot({ path: `${SHOTS}/4-8-missed-world.png` });
  const miss = card(page).locator(".row.miss .world");
  await expect(miss).toHaveCount(2);
  await expect(card(page)).toContainText(/첫 복도가 긴 판 · 1번째 줄 · 함정이 켜지는 순간 함정 칸에 서 있었어요/);
  await expect(card(page)).toContainText(/복도가 늘어난 판 · 벽에 \d+번 막혔어요/);
});
