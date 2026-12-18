// 서버 실행기와 기본 실행기 선택(가짜 서버). 서버 쪽 격리·계약은 백엔드 RunnerApiTest 가 본다.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { chooseRunner, readRunnerKind } from "../src/runner/choose.ts";
import { ServerRunner } from "../src/runner/server-runner.ts";
import type { Runner, Trace } from "../src/runner/types.ts";

const level = { id: "level-001", json: "{}" };
const trace: Trace = { schema: 1, level: "level-001", turns: [], end: { reason: "escaped", turns: 0, message: null }, stars: { escape: "earned", treasure: "pending", code: "pending" } };

describe("ServerRunner", () => {
  test("컴파일이 서버에서 한 번에 돌아 run 은 받아 둔 Trace 를 돌려준다", async () => {
    const calls: unknown[] = [];
    const r = new ServerRunner(async (path, body) => {
      calls.push([path, body]);
      return { status: "judged", trace };
    });
    const c = await r.compile("class A {}", level);
    assert.deepEqual(c.diagnostics, []);
    assert.ok(c.compiled);
    assert.deepEqual(calls, [["/api/runner/run", { levelId: "level-001", code: "class A {}" }]]);
    assert.deepEqual(await r.run(c.compiled, level, { wallMs: 1 }), trace);
    assert.equal(calls.length, 1);
  });

  test("컴파일 오류는 진단으로, 결과물은 없다", async () => {
    const r = new ServerRunner(async () => ({ status: "compile-error", diagnostics: [{ line: 5, message: "incompatible types" }, { line: 0, message: "?" }] }));
    const c = await r.compile("x", level);
    assert.equal(c.compiled, undefined);
    assert.deepEqual(c.diagnostics, [
      { severity: "error", line: 5, column: -1, message: "incompatible types" },
      { severity: "error", line: -1, column: -1, message: "?" },
    ]);
  });

  test("쓸 수 없는 클래스는 진단으로", async () => {
    const r = new ServerRunner(async () => ({ status: "forbidden", classes: ["java/lang/System"] }));
    const c = await r.compile("x", level);
    assert.equal(c.compiled, undefined);
    assert.match(c.diagnostics[0].message, /java\/lang\/System/);
  });

  test("로그인하지 않으면(401) 알아볼 문구로 던진다, 그 밖의 오류는 서버 문구 그대로", async () => {
    const unauth = new ServerRunner(async () => {
      throw Object.assign(new Error("요청 실패(401)"), { status: 401 });
    });
    await assert.rejects(unauth.compile("x", level), /로그인/);
    const busy = new ServerRunner(async () => {
      throw Object.assign(new Error("이미 실행 중이다"), { status: 429 });
    });
    await assert.rejects(busy.compile("x", level), /이미 실행 중/);
  });

  test("다른 실행기의 결과물은 받지 않는다", async () => {
    const r = new ServerRunner(async () => ({ status: "judged", trace }));
    await assert.rejects(r.run({ runner: "teavm", levelId: "level-001" }, level, { wallMs: 1 }), /다른 실행기/);
  });
});

describe("기본 실행기 선택", () => {
  const stub = (name: string): Runner => ({ name, compile: async () => ({ diagnostics: [] }), run: async () => trace, dispose() {} });
  const make = { teavm: () => stub("teavm"), server: () => stub("server") };

  test("설정이 server 면 서버, teavm 이면 브라우저", async () => {
    assert.equal((await chooseRunner(async () => ({ runner: "server" }), make)).name, "server");
    assert.equal((await chooseRunner(async () => ({ runner: "teavm" }), make)).name, "teavm");
  });

  test("설정을 못 읽거나 모르는 값이면 브라우저", async () => {
    assert.equal(await readRunnerKind(async () => null), "teavm");
    assert.equal(await readRunnerKind(async () => ({ runner: "mystery" })), "teavm");
    assert.equal(
      await readRunnerKind(async () => {
        throw new Error("끊김");
      }),
      "teavm",
    );
  });
});
