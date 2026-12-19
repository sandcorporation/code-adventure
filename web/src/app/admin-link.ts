import type { Role } from "../admin/api.ts";

/** 관리 화면(`/admin`)으로 가는 길을 보일 역할: 학원 관리자와 강사. */
export function showsAdminLink(role: Role | null | undefined): boolean {
  return role === "ACADEMY_ADMIN" || role === "INSTRUCTOR";
}
