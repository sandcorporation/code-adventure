import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";
import { mkdirSync } from "node:fs";
import { fastReplay } from "./support/fast-replay";

// 리뷰 7바퀴(#160): 잠긴 줄 때문에 학생 입력이 버려지면 실행 결과(결과 창)가 그 사실과 고칠 수 있는 줄을 말한다 ·
// 9-3 은 처음 코드와 힌트 1단계가 onBlocked 를 더하라고 가리킨다 · method 단계에서도 끝 줄바꿈 없이 새로 친 코드가 다시 열 때 남는다.
const KEY = "dungeon.progress";
const SHOTS = process.env.SHOTS_DIR ?? "/tmp/ca-rv7e-shots";
const area = (page: Page) => page.locator(".editor-area");

async function open(page: Page, id: string, fails = 0) {
  if (fails > 0) {
    await page.addInitScript(([k, level, n]) => localStorage.setItem(k as string, JSON.stringify({ levels: { [level as string]: { stars: {}, tries: n, fails: n, hints: 0 } } })), [KEY, id, fails] as const);
  }
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(`/#/level/${id}`);
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
}

const result = (page: Page) => page.locator("[data-screen=result]");

test("9-2: 전부 지우고 클래스 전체를 새로 치면 버려진 입력과 고칠 수 있는 줄을 결과 창이 말한다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await open(page, "level-162");
  const start = await area(page).inputValue();
  await page.keyboard.press("Control+A");
  await page.keyboard.type("public class Solution extends Adventure {\n@Override\npublic void onBlocked() {\nhero.turnLeft();\n}\n@Override\npublic void run() {\nhero.step(90);\n}\n}");
  expect(await area(page).inputValue(), "잠긴 줄에 걸린 입력은 하나도 안 들어간다").toBe(start);
  await page.keyboard.press("Control+Enter");
  await expect(result(page)).toBeVisible({ timeout: 0 });
  const note = result(page).locator(".note").filter({ hasText: "잠긴 줄 때문에" });
  await expect(note).toHaveCount(1);
  await expect(note).toContainText("코드가 그대로 실행됐어요");
  await expect(note).toContainText(/고칠 수 있는 줄: 2–6줄, 9–10줄/);
  await page.screenshot({ path: `${SHOTS}/9-2-dropped.png` });
  // 다음 실행엔 이전의 말이 남지 않는다
  await page.keyboard.press("r");
  await expect(area(page)).toBeFocused();
  await page.keyboard.press("Control+Enter");
  await expect(result(page)).toBeVisible({ timeout: 0 });
  await expect(result(page)).not.toContainText("잠긴 줄 때문에");
});

test("9-3: 처음 코드와 힌트 1단계가 onBlocked 를 더하라고 가리키고, 키보드로 더하면 풀린다", async ({ page }) => {
  await open(page, "level-163", 3);
  await expect(area(page)).toHaveValue(/\/\/ .*onBlocked\(\)/);
  await expect(area(page)).not.toHaveValue(/turn(Left|Right)/);
  await page.locator("[data-role=open-hint]").click();
  const step1 = page.locator("[data-screen=hint] [data-hint=line]");
  await expect(step1).toContainText("onBlocked");
  await expect(step1).not.toContainText(/turn(Left|Right)/);
  await page.screenshot({ path: `${SHOTS}/9-3-hint.png` });
  await page.keyboard.press("Escape");
  await expect(area(page)).toBeFocused();
  // 고칠 수 있는 마지막 줄(run 의 닫는 괄호) 끝에서 이어 쳐 메서드를 더한다
  const v = await area(page).inputValue();
  const at = v.indexOf("    }\n}") + "    }".length;
  await page.evaluate((a) => (document.querySelector(".editor-area") as HTMLTextAreaElement).setSelectionRange(a, a), at);
  await page.keyboard.type("\n\n@Override\npublic void onBlocked() {\nhero.turnRight();\n}");
  await page.keyboard.press("Control+Enter");
  await expect(result(page)).toBeVisible({ timeout: 0 });
  await expect(result(page)).toContainText("출구 도착");
  await expect(result(page)).not.toContainText("잠긴 줄 때문에");
  await page.screenshot({ path: `${SHOTS}/9-3-solved.png` });
});

test("2-1(method 단계): 끝 줄바꿈 없이 새로 친 코드가 다시 열 때 남는다", async ({ page }) => {
  await open(page, "level-101");
  const v = await area(page).inputValue();
  const from = v.indexOf("        walk(20);");
  await page.evaluate((a) => { const t = document.querySelector(".editor-area") as HTMLTextAreaElement; t.setSelectionRange(a, t.value.length); }, from);
  await page.keyboard.type("walk(20);\nhero.turn(Direction.RIGHT);\nwalk(3);\n}");
  expect(await area(page).inputValue()).toContain("walk(3);\n}");
  await page.keyboard.press("Control+Enter");
  await expect(result(page)).toBeVisible({ timeout: 0 });
  await page.reload();
  await expect(area(page)).toBeFocused();
  const reopened = await area(page).inputValue();
  expect(reopened, "다시 열면 마지막으로 실행한 내 코드가 나온다").toContain("walk(3);");
  expect(reopened).toContain("hero.turn(Direction.RIGHT);");
  expect(reopened).not.toContain("// 이어서 길을 따라가세요");
  await page.screenshot({ path: `${SHOTS}/2-1-reopen.png` });
});
