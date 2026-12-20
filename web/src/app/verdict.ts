// 서버 판정을 화면의 기록에 입힌다(#196 2). 로그인한 학생의 결과 카드·층 깨기·「다음」·소리는 서버가 코드를 다시 돌려 낸 별로 정하고,
// 브라우저 실행기가 낸 별은 로그인하지 않은(진도를 이 브라우저에만 두는) 경우에만 쓴다. 보스방 개념 판정은 서버만 호출 사슬로 읽는다.
import type { ServerVerdict } from "./progress.ts";

/**
 * 별·놓친 이유만 서버 판정으로 바꾼 같은 기록. 판정이 없으면(로그인하지 않아 이 브라우저에만 저장한다) 그대로.
 * 서버가 시간 초과를 냈으면 끝난 까닭도 시간 초과로 바꾼다 — 카드가 탈출 장면·「다음」·층 깨기 없이 「다시 실행해 보세요」 한 줄만 말한다.
 */
export function judgedTrace<T extends { stars: Record<string, "earned" | "missed" | "pending">; missed?: Record<string, string>; end: { reason: string; turns: number; message: string | null } }>(trace: T, verdict: ServerVerdict | null): T {
  if (!verdict) return trace;
  if (verdict.timedOut) {
    const text = verdict.missed.escape ?? "";
    return { ...trace, stars: { ...trace.stars, ...verdict.stars }, missed: verdict.missed, end: { ...trace.end, reason: "timeout", message: text }, missedWorlds: [], missedEscapeWorlds: [] };
  }
  return { ...trace, stars: { ...trace.stars, ...verdict.stars }, missed: verdict.missed };
}
