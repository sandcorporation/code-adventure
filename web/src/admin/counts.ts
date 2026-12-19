import type { Account } from "./api";

/** 반 목록의 인원 글. 강사 화면(진도 표)과 같게 활성 학생만 학생으로 세고, 강사는 따로 보인다. */
export function classroomCountLabel(accounts: Account[], memberIds: number[]): string {
  const members = accounts.filter((a) => memberIds.includes(a.id));
  const students = members.filter((a) => a.role === "STUDENT" && a.active).length;
  const instructors = members.filter((a) => a.role === "INSTRUCTOR").length;
  return instructors > 0 ? `학생 ${students}명 · 강사 ${instructors}명` : `학생 ${students}명`;
}
