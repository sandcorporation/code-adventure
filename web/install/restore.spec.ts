import { expect, test, type Page } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";

// 설치본 백업·되살리기(scripts/install/e2e.sh 가 단계 사이에 backup.sh·restore.sh 를 돌린다).
//   before        학생이 1단계를 3별로 낸다(방금 쓴 진도 — 아직 WAL 에만 있다)
//   after-backup  백업 뒤에 더 쓴다(힌트 열기·한 번 더 제출) — 되살리면 사라져야 한다
//   verify        되살린 뒤: 진도가 백업 시점과 같고, 관리자·학생 로그인이 된다(파일 소유자가 앱이어서 쓰기도 된다)
//   wal-write     kill 직전에 한 번 더 제출한다 — 체크포인트(down·stop)를 거치지 않아 이 진도는 dungeon.db-wal 에만 있다
//   upgraded      다른 이름의 폴더에 푼 새 묶음으로 갱신한 뒤: 진도(verify 가 늘린 것까지)와 관리자·학생 로그인이 남아 있다
const STEP = process.env.INSTALL_STEP ?? "";
const STATE = process.env.RESTORE_STATE ?? "";
const ADMIN_PASSWORD = process.env.INSTALL_ADMIN_PASSWORD ?? "";
const PASSWORD = "password1";
const LEVEL = "level-001";

async function api(page: Page, method: string, path: string, body?: unknown): Promise<any> {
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

async function loginAs(browser: any, baseURL: string | undefined, username: string, password: string): Promise<Page> {
  const page = await (await browser.newContext({ baseURL })).newPage();
  await page.goto("/");
  const me = await api(page, "POST", "/api/auth/login", { username, password });
  expect(me.username).toBe(username);
  return page;
}

const progressOf = async (page: Page) => ((await api(page, "GET", "/api/progress")) as any[]).find((p) => p.levelId === LEVEL);

test(`설치본 백업·되살리기: ${STEP}`, async ({ browser, baseURL }) => {
  test.skip(!STEP, "INSTALL_STEP 이 있을 때만(e2e.sh 가 부른다)");
  expect(ADMIN_PASSWORD, "INSTALL_ADMIN_PASSWORD 가 필요하다").not.toBe("");
  expect(STATE, "RESTORE_STATE 가 필요하다").not.toBe("");

  if (STEP === "before") {
    const run = Date.now().toString(36);
    const username = `restore-student-${run}`;
    const admin = await loginAs(browser, baseURL, "owner", ADMIN_PASSWORD);
    const room = (await api(admin, "POST", "/api/classrooms", { name: `복원 확인반 ${run}` })) as { id: number };
    await api(admin, "POST", "/api/accounts", { username, password: PASSWORD, displayName: "복원 학생", role: "STUDENT", classroomIds: [room.id] });
    const student = await loginAs(browser, baseURL, username, PASSWORD);
    const code = readFileSync(`../levels/${LEVEL}.solution.java`, "utf8");
    const done = await api(student, "POST", `/api/progress/levels/${LEVEL}/submissions`, { code });
    expect(done.progress.stars).toEqual({ escape: true, treasure: true, code: true });
    expect(done.progress.attempts).toBe(1);
    writeFileSync(STATE, JSON.stringify({ username }));
  } else if (STEP === "after-backup") {
    const { username } = JSON.parse(readFileSync(STATE, "utf8"));
    const student = await loginAs(browser, baseURL, username, PASSWORD);
    await api(student, "POST", `/api/progress/levels/${LEVEL}/hints`, { stage: "line" });
    const code = readFileSync(`../levels/${LEVEL}.solution.java`, "utf8");
    const again = await api(student, "POST", `/api/progress/levels/${LEVEL}/submissions`, { code });
    expect(again.progress.attempts).toBe(2);
  } else if (STEP === "verify") {
    const { username } = JSON.parse(readFileSync(STATE, "utf8"));
    const admin = await loginAs(browser, baseURL, "owner", ADMIN_PASSWORD);
    expect((await api(admin, "GET", "/api/me")).role).toBe("ACADEMY_ADMIN");
    const student = await loginAs(browser, baseURL, username, PASSWORD);
    const p = await progressOf(student);
    expect(p, "백업 시점의 진도가 있어야 한다").toBeTruthy();
    expect(p.stars).toEqual({ escape: true, treasure: true, code: true });
    expect(p.attempts, "백업 뒤의 제출은 없어야 한다").toBe(1);
    expect(p.hints, "백업 뒤에 연 힌트는 없어야 한다").toEqual([]);
    // 되살린 DB 에 쓸 수 있다(파일 소유자가 앱이다): 한 번 더 내면 늘어난다
    const code = readFileSync(`../levels/${LEVEL}.solution.java`, "utf8");
    expect((await api(student, "POST", `/api/progress/levels/${LEVEL}/submissions`, { code })).progress.attempts).toBe(2);
  } else if (STEP === "upgraded") {
    const { username } = JSON.parse(readFileSync(STATE, "utf8"));
    const admin = await loginAs(browser, baseURL, "owner", ADMIN_PASSWORD);
    expect((await api(admin, "GET", "/api/me")).role).toBe("ACADEMY_ADMIN");
    const student = await loginAs(browser, baseURL, username, PASSWORD);
    const p = await progressOf(student);
    expect(p, "갱신 전의 진도가 남아 있어야 한다(새 빈 볼륨이면 없다)").toBeTruthy();
    expect(p.stars).toEqual({ escape: true, treasure: true, code: true });
    expect(p.attempts).toBe(2);
  } else if (STEP === "wal-write") {
    const { username } = JSON.parse(readFileSync(STATE, "utf8"));
    const student = await loginAs(browser, baseURL, username, PASSWORD);
    const code = readFileSync(`../levels/${LEVEL}.solution.java`, "utf8");
    expect((await api(student, "POST", `/api/progress/levels/${LEVEL}/submissions`, { code })).progress.attempts).toBe(3);
  } else {
    throw new Error(`알 수 없는 INSTALL_STEP: ${STEP}`);
  }
});
