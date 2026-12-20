import { readFileSync } from "node:fs";
import { type Page, type Route } from "@playwright/test";
import { asOwner, newContextAs } from "./support/api";
import { expect, test, installCompileCache } from "./support/compile-cache";
import { fastReplay } from "./support/fast-replay";

// #198 2·3: 로그인한 학생의 결과 카드·「다음」·층 깨기는 서버가 낸 판정이 정한다. 브라우저 실행기는 4-20 모범 답에 탈출 별을 주지만
// 제출 응답을 꾸며 「서버는 별을 안 줬다」 · 「서버가 시간 초과를 냈다」 고 하면 카드가 그 말을 따라야 한다.
// level-screen.ts 의 `trace = judgedTrace(trace, recorded.verdict)` 줄을 지우면 이 시험이 빨개진다.
const star3 = { escape: true, treasure: true, code: true };
const none = { escape: false, treasure: false, code: false };
const REASON = "출구에는 닿았지만 이 층의 힘 「while」 을 쓰지 않았다 — 「while」 을 써서 모든 판에서 출구에 닿으면 ⭐ 하나 더";

/** 4-20 모범 답에서 run() 몸통만(코드 칸에는 그 안쪽만 고친다). */
function solutionBody(): string {
  const src = readFileSync(new URL("../../levels/level-080.solution.java", import.meta.url), "utf8");
  const head = "    public void run() {\n";
  const from = src.indexOf(head) + head.length;
  const to = src.lastIndexOf("    }\n}");
  return src.slice(from, to);
}

const progressOf = (levelId: string, fails: number) => ({ levelId, stars: none, attempts: fails, fails, hints: [], lastCode: null });

/** 서버 진도 목록을 꾸며 4층 1~19단계를 3별로 보이게 하고(보스방이 열린다) 제출 응답을 `reply` 로 바꾼다. */
async function openBoss(page: Page, reply: Record<string, unknown>) {
  await page.route("**/api/progress", async (route: Route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const list = [];
    for (let i = 61; i < 80; i++) list.push({ levelId: `level-${String(i).padStart(3, "0")}`, stars: star3, attempts: 1, fails: 0, hints: [], lastCode: null });
    await route.fulfill({ json: list });
  });
  await page.route("**/api/progress/levels/level-080/submissions", (route) => route.fulfill({ json: { ...reply, progress: progressOf("level-080", 1) } }));
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/#/level/level-080");
  await expect(page.locator(".editor-area")).toBeFocused();
  await fastReplay(page);
}

async function runSolution(page: Page) {
  await page.locator(".editor-area").fill(solutionBody());
  await page.keyboard.press("Control+Enter");
  await expect(page.locator("[data-screen=result]")).toBeVisible({ timeout: 60_000 });
}

/** 카드에 탈출 별·「다음」이 없고 이 단계에 머문다. */
async function expectNoCelebration(page: Page) {
  const card = page.locator("[data-screen=result]");
  await expect(card.locator(".this-run .on")).toHaveCount(0);
  await expect(card.locator(".this-run .bigstars")).toHaveAttribute("aria-label", "이번 결과 별 0개");
  await expect(card.getByRole("button", { name: /^다음/ })).toHaveCount(0);
  await expect(page.locator(".screen.game")).toHaveAttribute("data-result", "0");
  expect(page.url()).toContain("#/level/level-080");
}

async function loggedInStudent(browser: import("@playwright/test").Browser, baseURL: string | undefined, username: string) {
  await asOwner(browser, baseURL, (api) => api.call("POST", "/api/accounts", { username, password: "password1", displayName: username, role: "STUDENT" }));
  const ctx = await newContextAs(browser, baseURL, username);
  await installCompileCache(ctx);
  return ctx;
}

test("서버가 탈출 별을 안 준 제출이면 브라우저가 탈출 별을 준 코드여도 카드는 별 없이 개념 이름을 말하고 「다음」이 없다", async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  const ctx = await loggedInStudent(browser, baseURL, "verdict-miss-198");
  const page = await ctx.newPage();
  await openBoss(page, { result: "judged", end: "escaped", message: "출구에 닿았다", turns: 12, stars: { escape: "missed", treasure: "pending", code: "pending" }, missed: { escape: REASON }, diagnostics: [], forbidden: [], corrected: true });
  await runSolution(page);
  await expectNoCelebration(page);
  await expect(page.locator("[data-screen=result] .row[data-star=escape]")).toContainText("「while」");
  await ctx.close();
});

test("서버가 시간 초과를 낸 제출이면 카드는 별 없이 「다시 실행해 보세요」 한 줄이다", async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  const ctx = await loggedInStudent(browser, baseURL, "verdict-timeout-198");
  const page = await ctx.newPage();
  await openBoss(page, { result: "timeout", end: "timeout", message: "너무 오래 걸렸다", turns: 0, stars: { escape: "missed", treasure: "missed", code: "missed" }, missed: {}, diagnostics: [], forbidden: [], corrected: false });
  await runSolution(page);
  await expectNoCelebration(page);
  const card = page.locator("[data-screen=result]");
  await expect(card).toContainText("다시 실행해 보세요");
  await expect(card.locator(".row.miss")).toHaveCount(1);
  await ctx.close();
});
