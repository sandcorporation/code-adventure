import { type Browser, type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";
import { mkdirSync } from "node:fs";

// 강사 화면의 낭독(#161): 고른 행·새 호출·끝낸 호출이 접근성 스냅샷(낭독기가 읽는 트리)에 나온다.
const SHOTS = process.env.SHOTS_DIR ?? "/tmp/ca-rv7d-shots";
const FAIL_CODE = "import kr.sandcorp.dungeon.Adventure;\n\npublic class Fail extends Adventure {\n    @Override\n    public void run() {\n        hero.step();\n    }\n}\n";

const SOLVE_CODE = "import kr.sandcorp.dungeon.*;\n\npublic class Solution extends Adventure {\n    @Override\n    public void run() {\n        hero.step(3);\n        hero.turn(Direction.RIGHT);\n        hero.step(2);\n    }\n}\n";

async function api(page: Page, method: string, path: string, body?: unknown): Promise<unknown> {
  return page.evaluate(
    async ([m, p, b]) => {
      const xsrf = () => decodeURIComponent(document.cookie.match(/XSRF-TOKEN=([^;]*)/)?.[1] ?? "");
      if (!xsrf()) await fetch("/api/me");
      const res = await fetch(p as string, { method: m as string, headers: { "Content-Type": "application/json", "X-XSRF-TOKEN": xsrf() }, body: b === undefined ? undefined : JSON.stringify(b) });
      if (!res.ok) throw new Error(`${p} ${res.status}`);
      return res.status === 204 ? null : res.json();
    },
    [method, path, body] as const,
  );
}

async function setup(browser: Browser, baseURL: string | undefined) {
  const ctx = await browser.newContext({ baseURL });
  const page = await ctx.newPage();
  await page.goto("/");
  await api(page, "POST", "/api/auth/login", { username: "owner", password: "owner-pass-1" });
  const room = (await api(page, "POST", "/api/classrooms", { name: "낭독반" })) as { id: number };
  const make = (username: string, displayName: string, role: string) => api(page, "POST", "/api/accounts", { username, password: "password1", displayName, role, classroomIds: [room.id] });
  await make("a11y-teacher", "낭독강사", "INSTRUCTOR");
  await make("a11y-s1", "가나학생", "STUDENT");
  await make("a11y-s2", "다라학생", "STUDENT");
  await ctx.close();
}

async function signIn(page: Page, username: string) {
  await page.goto("/");
  await page.locator("[data-role=login]").click();
  await page.getByLabel("아이디").fill(username);
  await page.getByLabel("비밀번호").fill("password1");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-role=account-name]")).toBeVisible();
}

test("강사 화면: 고른 행이 낭독기에 읽히고, 새 호출·끝낸 호출이 알림 영역에 나오고, 초점은 행에 남는다", async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  mkdirSync(SHOTS, { recursive: true });
  await setup(browser, baseURL);

  const teacherCtx = await browser.newContext({ baseURL });
  const t = await teacherCtx.newPage();
  await t.clock.install();
  await signIn(t, "a11y-teacher");
  await expect(t).toHaveURL(/#\/class$/);
  const rows = t.locator("[data-student]");
  await expect(rows).toHaveCount(2);
  const table = t.getByRole("grid", { name: "반 학생 진도" });
  const live = t.locator("[data-role=class-live]");

  // 처음에는 고른 행이 없고, 알림 영역은 비어 있다(처음 읽은 상태를 새 소식처럼 읽지 않는다)
  await expect(live).toHaveText("");
  await expect(table.getByRole("row", { selected: true })).toHaveCount(0);

  // ↓ 로 고르면 그 행이 「선택됨」으로 읽히고 초점이 그 행으로 간다
  await t.keyboard.press("ArrowDown");
  await expect(table.getByRole("row", { selected: true })).toHaveCount(1);
  await expect(table).toMatchAriaSnapshot(`
    - grid "반 학생 진도":
      - rowgroup:
        - row "학생 지금 문제 챕터 별 지금 단계 실패 지금 단계 힌트 상태"
      - rowgroup:
        - row /가나학생.*/ [selected]
        - row /다라학생.*/
  `);
  expect(await t.evaluate(() => document.activeElement?.closest("tr")?.getAttribute("data-student") ?? null)).not.toBeNull();
  await t.keyboard.press("ArrowDown");
  await expect(table).toMatchAriaSnapshot(`
    - grid "반 학생 진도":
      - rowgroup:
        - row "학생 지금 문제 챕터 별 지금 단계 실패 지금 단계 힌트 상태"
      - rowgroup:
        - row /가나학생.*/
        - row /다라학생.*/ [selected]
  `);

  // 다라학생이 선생님을 부른다 → 3초 뒤 읽기에서 알림 영역이 새 호출을 말한다
  const studentCtx = await browser.newContext({ baseURL });
  const s = await studentCtx.newPage();
  await signIn(s, "a11y-s2");
  for (let i = 0; i < 3; i++) await api(s, "POST", "/api/progress/levels/level-001/submissions", { code: FAIL_CODE });
  for (const stage of ["line", "skeleton", "teacher"]) await api(s, "POST", "/api/progress/levels/level-001/hints", { stage });
  await expect(async () => {
    await t.clock.fastForward(3000);
    await expect(live).toContainText("다라학생", { timeout: 300 });
  }).toPass({ timeout: 14_000, intervals: [100] });
  await expect(live).toContainText("선생님을 불렀어요");
  await expect(live).toContainText("1-1 에서 부름");
  const callAt = t.locator("[data-role=call-level]");
  await expect(callAt).toHaveText(/1-1 에서 부름$/);
  await expect(callAt).not.toHaveAttribute("data-moved", "true");
  await expect(rows.first()).toHaveAccessibleName(/다라학생.*호출.*1-1 에서 부름/);
  await expect(t.getByRole("status")).toContainText("다라학생");
  await t.screenshot({ path: `${SHOTS}/class-new-call.png` });

  // 호출한 학생 행이 맨 위로 올라와도 고른 행(다라학생)은 그대로 고른 채이고 초점도 그 행을 따라간다
  await expect(table.getByRole("row", { selected: true })).toContainText("다라학생");
  expect(await t.evaluate(() => document.activeElement?.closest("tr")?.querySelector("td")?.textContent)).toBe("다라학생");
  await expect(rows.first()).toContainText("다라학생");

  // 학생이 호출한 채 다음 단계로 가면 호출 칸은 부른 단계(1-1)를 말하고 지금 단계(1-2)와 구별한다
  await api(s, "POST", "/api/progress/levels/level-001/submissions", { code: SOLVE_CODE });
  await api(s, "POST", "/api/progress/levels/level-002/submissions", { code: FAIL_CODE });
  await expect(async () => {
    await t.clock.fastForward(3000);
    await expect(callAt).toHaveAttribute("data-moved", "true", { timeout: 300 });
  }).toPass({ timeout: 14_000, intervals: [100] });
  await expect(callAt).toHaveText(/1-1 에서 부름 · 지금 1-2$/);
  await expect(rows.first()).toHaveAccessibleName(/1-1 에서 부름 · 지금 1-2/);
  await t.screenshot({ path: `${SHOTS}/class-call-moved.png` });

  // C 로 호출을 끝내면 끝냈다는 알림이 나오고, 행이 아래로 내려가도 초점이 그 행을 따라간다
  await t.keyboard.press("c");
  await expect(live).toContainText("호출을 끝냈어요");
  await expect(live).toContainText("다라학생");
  await expect(t.locator("[data-role=call-pill]")).toHaveCount(0);
  await expect(rows.last()).toContainText("다라학생");
  await expect(table.getByRole("row", { selected: true })).toContainText("다라학생");
  expect(await t.evaluate(() => document.activeElement?.closest("tr")?.querySelector("td")?.textContent)).toBe("다라학생");
  await t.screenshot({ path: `${SHOTS}/class-call-ended.png` });

  await teacherCtx.close();
  await studentCtx.close();
});
