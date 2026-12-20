// 로그인이 막혔다는 글(#183 7): 학생 잠금 시간은 서버 설정(lock-duration)이 정하니, 화면은 서버가 준 남은 시간을 말하고 시간을 글로 박아 두지 않는다.
import assert from "node:assert/strict";
import { test } from "node:test";
import { lockedMessage, waitText } from "../src/app/lock-message.ts";

test("서버가 준 남은 시간을 그대로 말한다(초·분)", () => {
  assert.equal(waitText(7), "7초");
  assert.equal(waitText(60), "1분");
  assert.equal(waitText(600), "10분");
  assert.equal(waitText(90), "2분");
  assert.match(lockedMessage(7), /7초 뒤에/);
  assert.match(lockedMessage(1800), /30분 뒤에/);
});

test("남은 시간을 모르면 학생 잠금 시간을 짐작해 적지 않는다", () => {
  const text = lockedMessage();
  assert.ok(!/10분/.test(text), text);
  assert.match(text, /60초/);
  assert.match(text, /이 계정 제한 풀기/);
});
