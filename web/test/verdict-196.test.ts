import { test } from "node:test";
import assert from "node:assert/strict";
import { ServerProgressStore, verdictOf, type ServerLevelProgress, type Transport } from "../src/app/server-progress.ts";
import { BrowserProgressStore } from "../src/app/progress.ts";
import { judgedTrace } from "../src/app/verdict.ts";
import { buildResult } from "../src/app/result.ts";

// #196 2: 브라우저 실행기는 호출 스택을 못 읽어 보스방 개념을 서버와 다르게 판정할 수 있다(`while (never) { walk(); } … walk();`·한 줄 꼴 `if (x) a(); b();`).
// 로그인한 학생의 결과 카드·층 깨기·「다음」은 서버가 내린 별로 정한다.

const progress: ServerLevelProgress = { levelId: "level-080", stars: { escape: false, treasure: false, code: false }, attempts: 1, fails: 1, hints: [], lastCode: "x" };
const REASON = "출구에는 닿았지만 이 층의 힘 「while」 을 쓰지 않았다 — 「while」 을 써서 모든 판에서 출구에 닿으면 ⭐ 하나 더";

/** 브라우저가 낸 기록: 개념을 쓴 것으로 읽어 탈출 별을 줬다. */
const browserTrace = () => ({
  schema: 1,
  level: "level-080",
  turns: [],
  end: { reason: "escaped", turns: 12, message: null },
  stars: { escape: "earned", treasure: "pending", code: "pending" } as Record<string, "earned" | "missed" | "pending">,
});

test("서버가 탈출 별을 안 준 보스방 판정이 화면 기록의 별·이유가 된다(브라우저가 줬어도)", async () => {
  const send: Transport = async () => ({
    result: "judged",
    stars: { escape: "missed", treasure: "pending", code: "pending" },
    missed: { escape: REASON },
    corrected: true,
    progress,
  });
  const recorded = await new ServerProgressStore(send).record({ levelId: "level-080", stars: browserTrace().stars, code: "x" });
  assert.deepEqual(recorded.verdict, { stars: { escape: "missed", treasure: "pending", code: "pending" }, missed: { escape: REASON }, corrected: true });

  const shown = judgedTrace(browserTrace(), recorded.verdict);
  assert.equal(shown.stars.escape, "missed");
  assert.equal(shown.end.reason, "escaped", "끝난 까닭은 그대로 — 출구에는 닿았다");
  const model = buildResult({ id: "level-080" } as never, shown as never, [], []);
  assert.equal(model.stars.escape, false, "카드가 탈출 별을 띄우면 안 된다(층 깨기·다음도 이 별로 정한다)");
  assert.ok(model.rows.some((r) => r.kind === "miss" && r.text.includes("「while」")), "개념 이름을 말하는 안내가 카드에 있다");
});

test("서버가 탈출 별을 준 판정은 브라우저가 못 줬어도 따른다", () => {
  const trace = { ...browserTrace(), stars: { escape: "missed", treasure: "pending", code: "pending" } as Record<string, "earned" | "missed" | "pending">, missed: { escape: "x" } };
  const shown = judgedTrace(trace, { stars: { escape: "earned", treasure: "pending", code: "pending" }, missed: {}, corrected: false });
  assert.equal(shown.stars.escape, "earned");
  assert.deepEqual(shown.missed, {});
});

test("서버가 시간 초과를 낸 응답은 별 없는 판정이다 — 브라우저가 탈출 별을 줬어도 카드는 「다시 실행해 보세요」 한 줄(#198 2)", async () => {
  const verdict = verdictOf({ result: "timeout", stars: { escape: "missed", treasure: "missed", code: "missed" }, progress });
  assert.ok(verdict, "시간 초과도 서버 판정이다(브라우저 기록으로 되돌아가지 않는다)");
  assert.equal(verdict.timedOut, true);
  const shown = judgedTrace(browserTrace(), verdict);
  assert.equal(shown.stars.escape, "missed");
  assert.equal(shown.end.reason, "timeout", "탈출 장면이 아니라 실패로 끝난다");
  const model = buildResult({ id: "level-080" } as never, shown as never, [], []);
  assert.equal(model.stars.escape, false);
  assert.equal(model.earned, 0);
  assert.equal(model.escaped, false);
  assert.equal(model.rows.length, 1, "한 줄만");
  assert.ok(model.rows[0].text.includes("다시 실행해 보세요"));
});

test("이 브라우저에만 저장하는 경우(로그인하지 않음)는 브라우저 기록 그대로", async () => {
  const trace = browserTrace();
  assert.equal(judgedTrace(trace, null), trace);
  const store = new BrowserProgressStore("test-196");
  assert.equal((await store.record({ levelId: "level-080", stars: trace.stars })).verdict, null);
  assert.equal(verdictOf({ result: "unknown", progress }), null);
});
