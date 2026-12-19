import type { Role } from "../admin/api.ts";

/** 관리 화면(`/admin`)으로 가는 길을 보일 역할: 학원 관리자. 강사에게 그 화면은 이름·역할 카드뿐이라 길을 두지 않는다(강사의 몫은 반 진도). */
export function showsAdminLink(role: Role | null | undefined): boolean {
  return role === "ACADEMY_ADMIN";
}
