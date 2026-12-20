import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSource, restoredSource } from "../src/layout.ts";
import { applyRun, emptyProgress, parseProgress } from "../src/app/progress.ts";
import { BrowserProgressStore } from "../src/app/progress.ts";
import { hintState } from "../src/app/rules.ts";
import { fromServer, ServerProgressStore, type ServerLevelProgress, type Transport } from "../src/app/server-progress.ts";
import { parseRoute, routeHref } from "../src/app/router.ts";

const row = (over: Partial<ServerLevelProgress> = {}): ServerLevelProgress => ({
  levelId: "level-003",
  stars: { escape: true, treasure: false, code: true },
  attempts: 2,
  fails: 1,
  hints: ["line", "skeleton"],
  lastCode: "class A {}",
  ...over,
});

test("서버 진도 → 화면 진도: 별·횟수·실패·연 힌트 수·마지막 코드", () => {
  const p = fromServer([row(), row({ levelId: "level-004", stars: { escape: false, treasure: false, code: false }, hints: [], lastCode: null, attempts: 0, fails: 0 })]);
  assert.deepEqual(p.levels["level-003"], { stars: { escape: true, treasure: false, code: true }, tries: 2, fails: 1, hints: 2, lastCode: "class A {}" });
  assert.deepEqual(p.levels["level-004"], { stars: { escape: false, treasure: false, code: false }, tries: 0, fails: 0, hints: 0 });
});

test("ServerProgressStore: 불러오기 한 번, 제출은 서버가 돌려준 진도로 바꾼다(화면이 말한 별이 아니라)", async () => {
  const calls: { method: string; path: string; body?: unknown }[] = [];
  const send: Transport = async (method, path, body) => {
    calls.push({ method, path, body });
    if (method === "GET") return [row()];
    if (path.endsWith("/submissions")) return { progress: row({ levelId: "level-005", stars: { escape: true, treasure: false, code: false }, attempts: 1, fails: 0, hints: [], lastCode: "x" }) };
    return row({ levelId: "level-003", fails: 3, hints: ["line"] });
  };
  const store = new ServerProgressStore(send);
  assert.equal((await store.load()).levels["level-003"].tries, 2);
  await store.load();
  assert.equal(calls.length, 1);

  const after = (await store.record({ levelId: "level-005", stars: { escape: "earned", treasure: "earned", code: "earned" }, code: "x" })).progress;
  assert.deepEqual(calls[1], {
    method: "POST",
    path: "/api/progress/levels/level-005/submissions",
    body: { code: "x", claimedStars: { escape: "earned", treasure: "earned", code: "earned" } },
  });
  assert.deepEqual(after.levels["level-005"].stars, { escape: true, treasure: false, code: false });
  assert.ok(after.levels["level-003"], "다른 단계 진도는 그대로");

  // 힌트: 실패가 모자라면(fails 1) 서버에 보내지 않고, 모이면 다음 단계 이름을 보낸다
  await store.revealHint("level-003");
  assert.equal(calls.length, 2, "실패 3번 전에는 힌트가 열리지 않는다");
  const send3: Transport = async (method, path, body) => {
    calls.push({ method, path, body });
    return method === "GET" ? [row({ fails: 3, hints: [] })] : row({ fails: 3, hints: ["line"] });
  };
  const open = new ServerProgressStore(send3);
  const hinted = await open.revealHint("level-003");
  assert.equal(calls[3].path, "/api/progress/levels/level-003/hints");
  assert.deepEqual(calls[3].body, { stage: "line" });
  assert.equal(hinted.levels["level-003"].hints, 1);
});

test("ServerProgressStore: 코드 없이 제출하면 서버에 보내지 않는다", async () => {
  const store = new ServerProgressStore(async () => assert.fail("호출되면 안 된다"));
  await assert.rejects(store.record({ levelId: "level-001", stars: {} }));
});

test("브라우저 진도: 마지막 코드도 저장 형식에 실려 돌아온다", () => {
  const p = applyRun(emptyProgress(), { levelId: "a", stars: { escape: "earned" }, code: "src" });
  const back = parseProgress(JSON.stringify(p));
  assert.equal(back.levels.a.lastCode, "src");
  // 코드 없는 실행은 마지막 코드를 지우지 않는다
  assert.equal(applyRun(p, { levelId: "a", stars: {} }).levels.a.lastCode, "src");
});

test("지난 코드 이어 쓰기: 잠긴 틀이 같을 때만", () => {
  const start = buildSource("public void run() {\n    hero.step();\n}");
  const edited = start.replace("hero.step();", "hero.step();\n        hero.step();");
  assert.equal(restoredSource(start, "run", edited), edited);
  assert.equal(restoredSource(start, "run", start), null);
  assert.equal(restoredSource(start, "run", undefined), null);
  // 틀(앞부분)이 달라진 코드는 쓰지 않는다
  assert.equal(restoredSource(start, "run", "package other;\n" + edited), null);
});

test("로그인 주소", () => {
  assert.deepEqual(parseRoute("#/login"), { name: "login" });
  assert.equal(routeHref({ name: "login" }), "#/login");
});

test("ServerProgressStore: 힌트를 다 연 단계에서만 강사를 다시 부른다(서버에 teacher 단계를 다시 보낸다)", async () => {
  const sent: string[] = [];
  const mk = (hints: string[]): Transport => async (method, path, body) => {
    sent.push(`${method} ${path} ${JSON.stringify(body ?? null)}`);
    if (method === "GET") return [row({ fails: 3, hints })];
    return {};
  };
  await new ServerProgressStore(mk(["line", "skeleton"])).recallTeacher("level-003");
  assert.equal(sent.filter((s) => s.startsWith("POST")).length, 0);
  await new ServerProgressStore(mk(["line", "skeleton", "teacher"])).recallTeacher("level-003");
  assert.deepEqual(sent.filter((s) => s.startsWith("POST")), ['POST /api/progress/levels/level-003/hints {"stage":"teacher"}']);
});

test("지난 코드 이어 쓰기: 숨은 머리(import)만 옛것이면 학생이 고친 가운데를 새 머리에 붙여 되살린다", () => {
  const start = buildSource("void walk() {\n    hero.step();\n}\n\npublic void run() {\n    walk();\n}");
  const oldHead = start.replace("import java.util.*;\n", "");
  assert.notEqual(oldHead, start);
  for (const visible of ["run", "method", "class"] as const) {
    const edited = oldHead.replace("walk();\n    }", "walk();\n        walk();\n    }");
    const got = restoredSource(start, visible, edited);
    assert.ok(got, `${visible}: 옛 머리로 저장된 코드를 버렸다`);
    assert.ok(got.startsWith(start.slice(0, start.indexOf("public class"))), `${visible}: 새 머리가 붙어야 한다`);
    assert.match(got, /import java\.util\.\*;/);
    assert.match(got, /walk\(\);\n {8}walk\(\);/, `${visible}: 학생이 고친 가운데가 남아야 한다`);
  }
  // 머리 말고 잠긴 틀이 달라졌으면 여전히 쓰지 않는다
  assert.equal(restoredSource(start, "run", oldHead.replace("public class", "class").replace("hero.step();", "hero.step();\n")), null);
});

test("ServerProgressStore: 컴파일 오류 실행은 본문 없이 compile-errors 로 보내고 서버가 돌려준 진도로 바꾼다(#211 2)", async () => {
  const calls: { method: string; path: string; body?: unknown }[] = [];
  const send: Transport = async (method, path, body) => {
    calls.push({ method, path, body });
    if (method === "GET") return [];
    return row({ levelId: "level-001", stars: { escape: false, treasure: false, code: false }, attempts: 3, fails: 3, hints: [], lastCode: null });
  };
  const after = await new ServerProgressStore(send).recordCompileError("level-001");
  assert.deepEqual(calls[1], { method: "POST", path: "/api/progress/levels/level-001/compile-errors", body: undefined });
  assert.equal(after.levels["level-001"].fails, 3);
  assert.equal(after.levels["level-001"].lastCode, undefined);
});

// #212 1: 컴파일 오류는 힌트 셈에 넣지 않는다 — 손님·로그인이 같은 행동에 같은 결과여야 한다.
test("컴파일 오류 3번(보스방 2번)은 손님도 로그인 학생도 힌트를 열지 않는다(#212 1)", async () => {
  for (const levelId of ["level-001", "level-010", "level-020"]) {
    // 서버 흉내: 컴파일 오류 한 번이 attempts·fails·compileErrors 를 1씩 올린다(강사 셈의 fails 는 컴파일 오류를 포함한다)
    let n = 0;
    const send: Transport = async (method) => {
      if (method === "GET") return [];
      n += 1;
      return row({ levelId, stars: { escape: false, treasure: false, code: false }, attempts: n, fails: n, compileErrors: n, hints: [], lastCode: null });
    };
    const login = new ServerProgressStore(send);
    const guest = new BrowserProgressStore("test.compile");
    let last = await login.load();
    for (let i = 0; i < 4; i++) {
      last = await login.recordCompileError(levelId);
      await guest.recordCompileError();
      const g = await guest.load();
      assert.equal(hintState(last, levelId).available, hintState(g, levelId).available, `${levelId} ${i + 1}번째: 손님과 로그인이 같아야 한다`);
      assert.equal(hintState(last, levelId).available, false, `${levelId} ${i + 1}번째: 컴파일 오류만으로 힌트가 열리면 안 된다`);
      assert.equal(hintState(last, levelId).fails, 0);
    }
  }
});

test("서버 진도의 fails 에서 compileErrors 를 뺀 것이 화면의 틀린 횟수다(제출로 틀린 것은 그대로 센다)(#212 1)", () => {
  const p = fromServer([row({ attempts: 6, fails: 5, compileErrors: 3 })]);
  assert.equal(p.levels["level-003"].fails, 2);
  assert.equal(p.levels["level-003"].tries, 6);
  // 옛 서버(compileErrors 가 없는 응답)는 그대로 읽는다
  assert.equal(fromServer([row({ fails: 4 })]).levels["level-003"].fails, 4);
});
