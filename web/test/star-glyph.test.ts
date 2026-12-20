// 별 글자(#183 5): 받은 별과 빈 자리는 다른 글자라, 0개일 때 「★★★」 로 읽히지 않는다.
import assert from "node:assert/strict";
import { test } from "node:test";
import { starGlyph } from "../src/app/dom.ts";

test("받은 별은 ★, 빈 자리는 ☆", () => {
  assert.equal(starGlyph(true), "★");
  assert.equal(starGlyph(false), "☆");
  assert.equal([false, false, false].map(starGlyph).join(""), "☆☆☆");
});
