// 서버 판정을 화면의 기록에 입힌다(#196 2). 로그인한 학생의 결과 카드·층 깨기·「다음」·소리는 서버가 코드를 다시 돌려 낸 별로 정하고,
// 브라우저 실행기가 낸 별은 로그인하지 않은(진도를 이 브라우저에만 두는) 경우에만 쓴다. 보스방 개념 판정은 서버만 호출 사슬로 읽는다.
import type { ServerVerdict } from "./progress.ts";

/** 별·놓친 이유만 서버 판정으로 바꾼 같은 기록. 판정이 없으면(로그인하지 않았거나 서버가 시간 안에 못 끝냈다) 그대로. */
export function judgedTrace<T extends { stars: Record<string, "earned" | "missed" | "pending">; missed?: Record<string, string> }>(trace: T, verdict: ServerVerdict | null): T {
  if (!verdict) return trace;
  return { ...trace, stars: { ...trace.stars, ...verdict.stars }, missed: verdict.missed };
}
