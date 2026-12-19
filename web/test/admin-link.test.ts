import { test } from "node:test";
import assert from "node:assert/strict";
import { showsAdminLink } from "../src/app/admin-link.ts";

// 학원 관리자로 로그인하면 게임 화면에서 /admin 으로 가는 길이 보인다. 강사(그 화면은 이름·역할 카드뿐)·학생·로그인 전에는 보이지 않는다.
test("학원 관리자에게만 /admin 길이 보인다", () => {
  assert.equal(showsAdminLink("ACADEMY_ADMIN"), true);
  assert.equal(showsAdminLink("INSTRUCTOR"), false);
  assert.equal(showsAdminLink("STUDENT"), false);
  assert.equal(showsAdminLink(null), false);
  assert.equal(showsAdminLink(undefined), false);
});
