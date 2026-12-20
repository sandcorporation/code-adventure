import { expect, test, type Browser, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

// 설치본(Docker, 저장소 소스 없이 설치 묶음만으로 띄운 것)을 처음부터 끝까지 누른다.
// 학생: 첫 화면 → 로그인 → 1단계를 키보드만으로(hero. 자동완성·Tab·Ctrl+Enter) → 별 결과·Enter 다음
//       → F10 한 턴·F9 되감기(실제 컴파일 경로) → 3번 실패 → 힌트(줄 짚기·뼈대·강사 호출)
// 강사: 로그인 → 반 진도 → 호출 확인·끝내기
const ADMIN_PASSWORD = process.env.INSTALL_ADMIN_PASSWORD ?? "";
const SHOTS = process.env.SHOTS_DIR ?? join("test-results", "install-shots");
const PASSWORD = "password1";
// 같은 설치본에 다시 돌려도 겹치지 않게 계정 아이디·반 이름에 이번 판의 꼬리를 붙인다.
const RUN = Date.now().toString(36);
const TEACHER = `install-teacher-${RUN}`;
const STUDENT = `install-student-${RUN}`;
const ROOM = `설치 확인반 ${RUN}`;
const area = (page: Page) => page.locator(".editor-area");
const resultCard = (page: Page) => page.locator("[data-screen=result]");

let shotNo = 0;
async function shot(page: Page, name: string) {
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${String(++shotNo).padStart(2, "0")}-${name}.png`) });
}

/** 같은 출처에서 API 를 부른다(XSRF 머리글 포함). */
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

/** 학원 관리자(설치할 때 .env 로 정한 계정)가 반·강사·학생을 만든다. */
async function seedAccounts(browser: Browser, baseURL: string | undefined) {
  const ctx = await browser.newContext({ baseURL });
  const page = await ctx.newPage();
  await page.goto("/");
  await api(page, "POST", "/api/auth/login", { username: "owner", password: ADMIN_PASSWORD });
  const room = (await api(page, "POST", "/api/classrooms", { name: ROOM })) as { id: number };
  const make = (username: string, displayName: string, role: string) => api(page, "POST", "/api/accounts", { username, password: PASSWORD, displayName, role, classroomIds: [room.id] });
  await make(TEACHER, "김강사", "INSTRUCTOR");
  await make(STUDENT, "이학생", "STUDENT");
  await ctx.close();
}

async function signIn(page: Page, username: string, who: string) {
  await page.locator("[data-role=login]").click();
  await page.getByLabel("아이디").fill(username);
  await page.getByLabel("비밀번호").fill(PASSWORD);
  await shot(page, `login-${who}`);
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-role=account-name]")).toBeVisible();
}

test("설치본: 학생 1단계부터 힌트까지, 강사 반 진도와 호출까지", async ({ browser, baseURL }) => {
  expect(ADMIN_PASSWORD, "INSTALL_ADMIN_PASSWORD 가 필요하다(설치본 .env 의 관리자 비밀번호)").not.toBe("");
  // 관리자 화면(/admin)은 경로 기반이라 백엔드가 index.html 로 넘겨야 한다(개발 서버 위 시험은 이걸 못 본다).
  const admin = await fetch(`${baseURL}/admin`);
  expect(admin.status, "/admin 이 열려야 한다").toBe(200);
  expect(await admin.text()).toContain('id="app"');
  await seedAccounts(browser, baseURL);

  const studentCtx = await browser.newContext({ baseURL });
  const s = await studentCtx.newPage();
  const problems: string[] = [];
  s.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  s.on("response", (r) => {
    if (r.status() >= 500) problems.push(`HTTP ${r.status()} ${r.url()}`);
  });

  await test.step("첫 화면", async () => {
    await s.goto("/");
    await expect(s.locator("[data-role=next-level]")).toContainText("1-1 첫 걸음");
    await shot(s, "first-screen");
  });

  await test.step("학생 로그인", async () => {
    await signIn(s, STUDENT, "student");
    await expect(s.locator("[data-role=account-name]")).toContainText("이학생");
    await shot(s, "student-home");
  });

  await test.step("1단계를 키보드만으로: hero. 자동완성 · Tab · Ctrl+Enter", async () => {
    await s.keyboard.press("Enter");
    await expect(s.locator("[data-screen=story]")).toBeVisible();
    await shot(s, "story-intro");
    await s.keyboard.press("Space");
    await expect(area(s)).toBeFocused();
    expect(await area(s).inputValue()).toContain("hero.step(1);");
    await shot(s, "level-1-start");
    await s.keyboard.press("Control+Home");
    await s.keyboard.press("End");
    for (let i = 0; i < "hero.step(1);".length; i++) await s.keyboard.press("Backspace");
    await s.keyboard.type("hero.");
    const items = s.locator(".editor-popup li");
    await expect(items.first()).toBeVisible();
    await shot(s, "level-1-autocomplete");
    await s.keyboard.type("step");
    // 매개변수 있는 step(int n) 항목까지 ↓ 로 내려가 Tab 으로 넣는다(커서는 괄호 안에 선다)
    await expect(items.filter({ hasText: "step(int n)" })).toHaveCount(1);
    const at = await items.evaluateAll((lis) => lis.findIndex((li) => li.textContent?.includes("step(int n)")));
    for (let i = 0; i < at; i++) await s.keyboard.press("ArrowDown");
    await expect(items.nth(at)).toHaveAttribute("aria-selected", "true");
    await s.keyboard.press("Tab");
    await expect(s.locator(".editor-popup")).toBeHidden();
    await s.keyboard.type("3");
    await expect(area(s)).toHaveValue(/hero\.step\(3\);/);
    await shot(s, "level-1-typed");
    await s.keyboard.press("Control+Enter");
  });

  await test.step("별 결과, Enter 로 다음 단계", async () => {
    await expect(resultCard(s)).toBeVisible({ timeout: 90_000 });
    await expect(resultCard(s).locator(".bigstars")).toHaveAttribute("data-stars", "3");
    await shot(s, "level-1-result-3-stars");
    await s.keyboard.press("Enter");
    await expect(s.locator("[data-role=level-title]")).toContainText("1-2");
    await expect(area(s)).toBeFocused();
    await shot(s, "level-2-start");
  });

  await test.step("도감: 1단계를 깬 학생의 보물 카드가 서버에 저장돼 있다", async () => {
    const res = await s.request.get("/api/dex");
    expect(res.status()).toBe(200);
    const body = (await res.json()) as { found: { cardId: string }[] };
    expect(body.found.map((f) => f.cardId)).toContain("treasure-1");
  });

  await test.step("F10 한 턴 실행 · F9 되감기(실제 컴파일 경로)", async () => {
    await s.keyboard.press("F10");
    const game = s.locator(".screen.game");
    await expect(game).toHaveAttribute("data-turn", "1", { timeout: 90_000 });
    await s.keyboard.press("F10");
    await expect(game).toHaveAttribute("data-turn", "2");
    await s.keyboard.press("F10");
    await expect(game).toHaveAttribute("data-turn", "3");
    await expect(s.locator(".turnchip")).toContainText("턴 3 /");
    await expect(s.locator(".editor-mark")).toBeVisible();
    await shot(s, "level-2-f10-turn-3");
    await s.keyboard.press("F9");
    await expect(game).toHaveAttribute("data-turn", "2");
    await expect(s.locator(".turnchip")).toContainText("턴 2 /");
    await shot(s, "level-2-f9-turn-2");
    await s.keyboard.press("Escape");
    await expect(area(s)).toBeFocused();
  });

  await test.step("3번 실패 뒤 힌트: 줄 짚기 → 뼈대 → 강사 호출", async () => {
    // 한 턴 실행도 한 번 낸 것이라 실패 1. 두 번 더 낸다.
    for (let i = 0; i < 2; i++) {
      await s.keyboard.press("Control+Enter");
      await expect(resultCard(s)).toBeVisible({ timeout: 90_000 });
      await expect(resultCard(s).locator(".bigstars")).toHaveAttribute("data-stars", "0");
      if (i === 0) await shot(s, "level-2-fail-result");
      await s.keyboard.press("r");
      await expect(area(s)).toBeFocused();
    }
    await s.keyboard.press("Alt+h");
    const hint = s.locator("[data-screen=hint]");
    await expect(hint.locator('[data-hint="line"]')).not.toHaveClass(/lock/);
    await expect(hint.locator('[data-hint="skeleton"]')).toHaveClass(/lock/);
    await shot(s, "hint-1-line");
    await s.keyboard.press("h");
    await expect(hint.locator('[data-hint="skeleton"]')).not.toHaveClass(/lock/);
    await expect(hint.locator('[data-hint="skeleton"] pre')).toContainText("hero.step(▮);");
    await shot(s, "hint-2-skeleton");
    await s.keyboard.press("h");
    // 선생님 부르기는 한 번 더 물어본다(#114): 아직 아니에요 → 그대로, 부르기 → 호출
    await expect(hint.locator("[data-role=confirm-teacher]")).toBeVisible();
    await expect(hint.locator('[data-hint="teacher"]')).toHaveClass(/lock/);
    await hint.locator("[data-role=confirm-no]").click();
    await expect(hint.locator("[data-role=confirm-teacher]")).toHaveCount(0);
    await s.keyboard.press("h");
    await hint.locator("[data-role=confirm-yes]").click();
    await expect(hint.locator('[data-hint="teacher"]')).not.toHaveClass(/lock/);
    await shot(s, "hint-3-teacher");
  });

  await test.step("단계 지도: 챕터 1–3 의 60단계가 모두 있다", async () => {
    await s.goto("/#/map");
    for (const c of [1, 2, 3]) {
      await s.locator(`[data-chapter="${c}"]`).click();
      await expect(s.locator("[data-level]")).toHaveCount(20);
      await expect(s.locator('[role=gridcell]:not([data-level])')).toHaveCount(0);
      if (c === 1) await shot(s, "map-chapter-1");
    }
    await shot(s, "map-chapter-3");
  });

  await test.step("강사: 로그인하면 반 진도, 학생 행에 호출", async () => {
    const teacherCtx = await browser.newContext({ baseURL });
    const t = await teacherCtx.newPage();
    await t.goto("/");
    await signIn(t, TEACHER, "teacher");
    await expect(t).toHaveURL(/#\/class$/);
    await expect(t.locator("[data-role=admin-link]"), "강사에겐 빈 관리 화면으로 가는 링크를 두지 않는다").toHaveCount(0);
    await expect(t.locator(".eyebrow")).toContainText(`${ROOM} · 학생 1명`);
    const row = t.locator("[data-student]", { hasText: "이학생" });
    await expect(row.locator("[data-role=call-pill]")).toBeVisible({ timeout: 15_000 });
    await expect(row.locator("[data-role=current]")).toContainText("1-2");
    await expect(t.locator('[data-kpi="calls"] b')).toHaveText("1");
    await shot(t, "teacher-class-progress-call");
    await row.locator("[data-role=end-call]").click();
    await expect(t.locator("[data-role=call-pill]")).toHaveCount(0);
    await expect(t.locator('[data-kpi="calls"] b')).toHaveText("0");
    await shot(t, "teacher-call-ended");
    await teacherCtx.close();
  });

  expect(problems, "화면 오류·서버 5xx").toEqual([]);
  await studentCtx.close();
});

test("설치본: .env 에 넣은 소스 요청 연락처가 고지문에 보인다", async ({ request }) => {
  const res = await request.get("/api/source-offer");
  expect(res.ok()).toBe(true);
  expect(await res.text()).toContain("e2e-owner@example.invalid");
});
