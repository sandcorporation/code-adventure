import assert from "node:assert/strict";
import { test } from "node:test";
// ApiError(api.ts)는 상태 번호를 `status` 로 가진 Error 다
const apiError = (status: number, message: string): Error => Object.assign(new Error(message), { status });
import { isSessionEnd, sessionEndText } from "../src/admin/session-end.ts";

// 세션이 끊겼다는 판정과 문구는 관리자·강사·학생 화면이 한 곳에서 읽는다(#175).
test("401 만 세션이 끊긴 것이다: 다른 상태·다른 오류는 아니다", () => {
  assert.equal(isSessionEnd(apiError(401, "요청 실패(401)")), true);
  assert.equal(isSessionEnd(apiError(403, "금지")), false);
  assert.equal(isSessionEnd(apiError(429, "잠시 막힘")), false);
  assert.equal(isSessionEnd(new Error("서버에 닿지 않아요")), false);
  assert.equal(isSessionEnd(undefined), false);
});

test("두 말투는 같은 까닭과 같은 할 일을 말한다", () => {
  for (const polite of [true, false]) {
    const text = sessionEndText(polite);
    assert.match(text, /^로그인이 끝났/);
    assert.match(text, /비밀번호가 바뀌었거나 계정이 꺼졌/);
    assert.match(text, /다시 로그인/);
  }
  assert.notEqual(sessionEndText(true), sessionEndText(false));
});
