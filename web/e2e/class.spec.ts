import { type Browser, type Locator, type Page } from "@playwright/test";
import { apiOf, asOwner, newContextAs } from "./support/api";
import { expect, test } from "./support/compile-cache";
import { mkdirSync } from "node:fs";
import { EVIDENCE_SHOTS, SHOTS } from "./support/shots";

// 강사 화면(#18): 자기 반 학생만 보이고, 학생이 강사를 부르면 강사 화면에 새로고침 없이 손든 표시가 뜬다.
const FAIL_CODE = "import kr.sandcorp.dungeon.Adventure;\n\npublic class Fail extends Adventure {\n    @Override\n    public void run() {\n        hero.step();\n    }\n}\n";

async function setup(browser: Browser, baseURL: string | undefined) {
  return asOwner(browser, baseURL, async (api) => {
    const mine = await api.call<{ id: number }>("POST", "/api/classrooms", { name: "호출반" });
    const other = await api.call<{ id: number }>("POST", "/api/classrooms", { name: "다른반" });
    const make = (username: string, displayName: string, role: string, classroomIds: number[]) =>
      api.call("POST", "/api/accounts", { username, password: "password1", displayName, role, classroomIds });
    await make("call-teacher", "한강사", "INSTRUCTOR", [mine.id]);
    await make("call-student", "손든학생", "STUDENT", [mine.id]);
    await make("other-student", "남의반학생", "STUDENT", [other.id]);
    return mine.id;
  });
}

async function signIn(page: Page, username: string) {
  await page.goto("/");
  await page.locator("[data-role=login]").click();
  await page.getByLabel("아이디").fill(username);
  await page.getByLabel("비밀번호").fill("password1");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-role=account-name]")).toBeVisible();
}

/** 강사 화면의 다시 읽기 시계를 당겨 그 일이 화면에 뜰 때까지 본다(벽시계 3초를 기다리지 않는다). */
async function pollNow(page: Page, target: Locator) {
  await expect(async () => {
    await page.clock.fastForward(3000);
    await expect(target).toBeVisible({ timeout: 300 });
  }).toPass({ timeout: 14_000, intervals: [100] });
}

test("학생 문맥에서 강사를 부르면 강사 문맥에 손든 표시가 새로고침 없이 뜨고, 다른 반 학생은 보이지 않는다", async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  await setup(browser, baseURL);

  // 강사: 로그인하면 자기 반 진도가 바로 열린다
  const teacherCtx = await browser.newContext({ baseURL });
  const t = await teacherCtx.newPage();
  // 강사 화면은 3초마다 다시 읽는다. 기다리지 않고 시계를 당긴다.
  await t.clock.install();
  await signIn(t, "call-teacher");
  await expect(t).toHaveURL(/#\/class$/);
  await expect(t.locator(".eyebrow")).toContainText("호출반 · 학생 1명");
  await expect(t.locator("[data-role=admin-link]"), "강사에겐 이름·역할 카드뿐인 관리 화면으로 가는 링크를 두지 않는다").toHaveCount(0);
  const mineRow = t.locator("[data-student]", { hasText: "손든학생" });
  await expect(mineRow).toBeVisible();
  await expect(t.getByText("남의반학생")).toHaveCount(0);
  await expect(t.locator("[data-role=call-pill]")).toHaveCount(0);
  await expect(t.locator('[data-kpi="calls"] b')).toHaveText("0");

  // 학생: 3번 실패한 뒤 힌트를 끝 단계(강사 호출)까지 연다
  const studentCtx = await newContextAs(browser, baseURL, "call-student");
  for (let i = 0; i < 3; i++) await apiOf(studentCtx).call("POST", "/api/progress/levels/level-001/submissions", { code: FAIL_CODE });
  const s = await studentCtx.newPage();
  await s.goto("/#/level/level-001");
  await expect(s.locator(".editor-area")).toBeFocused();
  await s.keyboard.press("Alt+h");
  const hint = s.locator("[data-screen=hint]");
  await expect(hint.locator('[data-hint="line"]')).not.toHaveClass(/lock/);
  await s.keyboard.press("h");
  await expect(hint.locator('[data-hint="skeleton"]')).not.toHaveClass(/lock/);
  await s.keyboard.press("h");
  // 선생님 부르기는 한 번 더 물어본다(#114): 아직 아니에요 → 그대로, 부르기 → 호출
  await expect(hint.locator("[data-role=confirm-teacher]")).toBeVisible();
  await expect(hint.locator('[data-hint="teacher"]')).toHaveClass(/lock/);
  await hint.locator("[data-role=confirm-no]").click();
  await expect(hint.locator("[data-role=confirm-teacher]")).toHaveCount(0);
  await expect(hint.locator('[data-hint="teacher"]')).toHaveClass(/lock/);
  await s.keyboard.press("h");
  await hint.locator("[data-role=confirm-yes]").click();
  await expect(hint.locator('[data-hint="teacher"]')).not.toHaveClass(/lock/);

  // 강사 화면은 새로고침 없이 다시 읽어 손든 표시를 띄운다
  const pill = mineRow.locator("[data-role=call-pill]");
  await pollNow(t, pill);
  await expect(pill).toContainText("호출");
  await expect(mineRow).toHaveClass(/raise/);
  await expect(mineRow.locator("[data-role=current]")).toContainText("1-1");
  await expect(t.locator('[data-kpi="calls"] b')).toHaveText("1");

  // 호출 끝내기
  await mineRow.locator("[data-role=end-call]").click();
  await expect(t.locator("[data-role=call-pill]")).toHaveCount(0);
  await expect(t.locator('[data-kpi="calls"] b')).toHaveText("0");

  // 같은 단계에서 다시 부르면 강사 화면에 다시 손든 표시가 뜬다
  await hint.locator("[data-role=recall-teacher]").click();
  await pollNow(t, mineRow.locator("[data-role=call-pill]"));
  await expect(t.locator('[data-kpi="calls"] b')).toHaveText("1");

  await teacherCtx.close();
  await studentCtx.close();
});

// #211 2: 새 학생이 1-1 에서 컴파일 오류만 되풀이해도 강사 표는 「시작 전」이 아니라 지금 단계·실패·막힘이다(코드는 서버에 남지 않는다).
test("컴파일 오류만 되풀이한 학생은 강사 화면에 지금 단계·실패 수·막힘으로 보인다", async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  const classId = await asOwner(browser, baseURL, async (api) => {
    const room = await api.call<{ id: number }>("POST", "/api/classrooms", { name: "컴파일반" });
    await api.call("POST", "/api/accounts", { username: "ce-teacher", password: "password1", displayName: "이강사", role: "INSTRUCTOR", classroomIds: [room.id] });
    await api.call("POST", "/api/accounts", { username: "ce-student", password: "password1", displayName: "오류학생", role: "STUDENT", classroomIds: [room.id] });
    return room.id;
  });

  const studentCtx = await newContextAs(browser, baseURL, "ce-student");
  const s = await studentCtx.newPage();
  await s.goto("/#/level/level-001");
  const area = s.locator(".editor-area");
  await expect(area).toBeFocused();
  await area.fill("hero.turn(Direction.UP);");
  for (let i = 1; i <= 3; i++) {
    const saved = s.waitForResponse((r) => r.url().endsWith("/levels/level-001/compile-errors") && r.request().method() === "POST");
    await s.keyboard.press("Control+Enter");
    const body = (await (await saved).json()) as { attempts: number; fails: number; lastCode: string | null };
    expect(body, `${i}번째`).toMatchObject({ attempts: i, fails: i });
    expect(body.lastCode ?? null, `${i}번째 코드 내용은 남기지 않는다`).toBeNull();
  }

  await expect(s.locator("ul.diag li").first()).toBeVisible();
  const teacherCtx = await newContextAs(browser, baseURL, "ce-teacher");
  const t = await teacherCtx.newPage();
  await t.setViewportSize({ width: 1366, height: 768 });
  await t.goto(`/#/class/${classId}`);
  const row = t.locator("[data-student]", { hasText: "오류학생" });
  await expect(row).toBeVisible();
  await expect(row).toHaveAttribute("data-status", "stuck");
  await expect(row).toContainText("1-1");
  await expect(row).toContainText("막힘");
  await expect(row).not.toContainText("시작 전");
  if (EVIDENCE_SHOTS) {
    mkdirSync(SHOTS, { recursive: true });
    await t.screenshot({ path: `${SHOTS}/211-class-compile-errors.png` });
  }
  await studentCtx.close();
  await teacherCtx.close();
});
