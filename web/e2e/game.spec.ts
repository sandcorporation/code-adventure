import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";
import { fastReplay } from "./support/fast-replay";

// 마우스 없이 키 입력만으로 1단계를 풀고, 결과 화면에서 Enter 로 2단계에 간다.
const area = (page: Page) => page.locator(".editor-area");
const resultCard = (page: Page) => page.locator("[data-screen=result]");

async function solveLevel1(page: Page, code: "three-stars" | "two-stars") {
  await page.goto("/");
  await expect(page.locator("[data-role=next-level]")).toContainText("1-1 첫 걸음");
  // 홈의 첫 초점은 위 막대의 「로그인」이다(#128) — 시작하기로 옮겨 Enter
  await page.locator(".startbox .primary").focus();
  await page.keyboard.press("Enter");
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
  // 시작 코드는 `hero.step(1);` — 지울 글자 셋(`;` `)` `1`)을 지우고 3칸으로 고친다.
  expect(await area(page).inputValue()).toContain("hero.step(1);");
  await page.keyboard.press("Control+Home");
  await page.keyboard.press("End");
  for (let i = 0; i < 3; i++) await page.keyboard.press("Backspace");
  await page.keyboard.type("3);");
  if (code === "two-stars") {
    // 코드 별(4줄 이하)을 놓치도록 줄을 늘린다.
    await page.keyboard.type("\n// a\nhero.rest();\nhero.rest();");
  }
  await page.keyboard.press("Control+Enter");
}

test("키보드만으로 1단계를 풀고 결과 화면에서 Enter 로 2단계에 간다", async ({ page }) => {
  await solveLevel1(page, "three-stars");
  await expect(resultCard(page)).toBeVisible({ timeout: 45_000 });
  await expect(resultCard(page).locator(".bigstars")).toHaveAttribute("data-stars", "3");
  // 낭독기가 읽는 별 수(#161): 3개는 어떤 별인지까지, 글자 ★ 은 읽히지 않는다
  await expect(resultCard(page)).toMatchAriaSnapshot(`- img "이번 결과 별 3개 · 탈출·보물·코드"`);
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-role=level-title]")).toContainText("1-2");
  await expect(area(page)).toBeFocused();
});

test("놓친 별은 단계 지도에서 빈 칸으로 남는다", async ({ page }) => {
  await solveLevel1(page, "two-stars");
  await expect(resultCard(page)).toBeVisible({ timeout: 45_000 });
  await expect(resultCard(page).locator(".bigstars")).toHaveAttribute("data-stars", "2");
  // 결과 창 Esc 는 창만 닫는다(#161): 지도로는 화면 위의 「단계 지도」 단추로 간다
  await page.keyboard.press("Escape");
  await expect(resultCard(page)).toHaveCount(0);
  await page.getByRole("button", { name: "단계 지도" }).click();
  const cell = page.locator('[data-level="level-001"]');
  await expect(cell.locator(".stars")).toHaveAttribute("data-stars", "2");
  await expect(cell.locator(".stars .off")).toHaveCount(1);
  await expect(cell.locator('.stars [data-star="code"]')).toHaveClass(/off/);
});

test("T 키로 테마가 바뀐다", async ({ page }) => {
  await page.goto("/");
  const before = await page.locator("#themeSel").inputValue();
  await page.keyboard.press("t");
  await expect(page.locator("#themeSel")).not.toHaveValue(before);
});

// 데우기·컴파일이 겹치는 순서를 보는 시험이라 컴파일 캐시를 끈다.
test.describe("컴파일러 실제 순서", () => {
  test.use({ compileCache: false });

  test("컴파일 오류는 쉬운 한국어로 보이고 실행하지 않는다", async ({ page }) => {
    // 로드 직후 오류 빌드가 데우기(빈 코드 컴파일)와 겹쳐도 컴파일러가 망가지지 않아야 한다(#62: 겹치면 wasm null 접근 → CI Chromium SIGSEGV 로 탭이 죽었다).
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.goto("/#/level/level-001");
    await expect(area(page)).toBeFocused();
    await page.keyboard.press("Control+Home");
    await page.keyboard.press("End");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Control+Enter");
    await expect(page.locator(".diag")).toBeVisible({ timeout: 45_000 });
    await expect(page.locator(".diag")).toContainText("줄");
    await expect(resultCard(page)).toHaveCount(0);
    // 데우기가 끝까지 가서 성공했는지: 한 번 더 데우기를 청해 앞선 요청이 다 끝나길 기다린 뒤 오류 로그를 본다.
    await page.evaluate(() => (window as unknown as { __runner: { warmUp(): Promise<void> } }).__runner.warmUp());
    expect(errors.filter((t) => t.includes("데우기 실패"))).toEqual([]);
  });
});

// 첫 단계 안내(#114): 시작 코드가 일부러 덜 된 초안임을 알린다. 3단계부터는 없다
test("1-1·1-2 는 시작 코드가 초안이라는 안내가 있고, 그 뒤 단계에는 없다", async ({ page }) => {
  for (const id of ["level-001", "level-002"]) {
    await page.goto(`/#/level/${id}`);
    await expect(page.locator("[data-role=level-guide]")).toContainText("초안");
  }
  await page.goto("/#/level/level-003");
  await expect(page.locator("[data-role=level-title]")).toBeVisible();
  await expect(page.locator("[data-role=level-guide]")).toHaveCount(0);
});

test("시작 코드 그대로 실행하면 결과에 벽에 막힌 횟수와 줄이 학생 말로 나온다", async ({ page }) => {
  await page.goto("/#/level/level-001");
  await expect(page.locator(".editor-area")).toBeFocused();
  await fastReplay(page);
  await page.keyboard.press("Control+Enter");
  await expect(resultCard(page)).toBeVisible({ timeout: 45_000 });
  await expect(resultCard(page)).toContainText(/벽에 \d+번 막혔어요 · 마지막으로 막힌 곳은 \d+번째 줄/);
  // 별 0개는 3개와 다르게 읽힌다(#161): 이름 어디에도 별 종류가 없고 글자 ★ 도 읽히지 않는다
  await expect(resultCard(page).locator(".bigstars")).toHaveAttribute("data-stars", "0");
  await expect(resultCard(page)).toMatchAriaSnapshot(`- img "이번 결과 별 0개"`);
  await expect(resultCard(page).getByRole("img", { name: /별 3개/ })).toHaveCount(0);
});
