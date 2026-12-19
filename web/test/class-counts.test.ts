import { test } from "node:test";
import assert from "node:assert/strict";
import type { Account } from "../src/admin/api.ts";
import { classroomCountLabel } from "../src/admin/counts.ts";

const acc = (id: number, role: Account["role"], active = true): Account => ({ id, academyId: 1, username: `u${id}`, displayName: `이름${id}`, role, active });

// 강사 화면의 학생 수는 활성 학생만 센다. 관리 화면의 반 목록도 같은 수를 학생으로 보이고 강사는 따로 보인다.
test("반 인원은 학생만 세고 강사는 따로 보인다", () => {
  const all = [acc(1, "STUDENT"), acc(2, "STUDENT"), acc(3, "STUDENT", false), acc(4, "INSTRUCTOR")];
  assert.equal(classroomCountLabel(all, [1, 2, 3, 4]), "학생 2명 · 강사 1명");
});

test("강사가 없으면 학생만, 둘 다 없으면 0명", () => {
  const all = [acc(1, "STUDENT"), acc(2, "INSTRUCTOR")];
  assert.equal(classroomCountLabel(all, [1]), "학생 1명");
  assert.equal(classroomCountLabel(all, []), "학생 0명");
});
