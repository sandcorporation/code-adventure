// 지금 턴에 일어난 일 중 3D 판에서 눈에 안 띄는 것(답하기·열쇠 줍기·공방 문 열림·닫힌 문에 막힘)을 한 줄 글로 알린다. 순수 함수.
import { iGa } from "./josa.ts";
import type { Trace, TraceTurn } from "../trace.ts";

export interface TurnNote {
  kind: "answer-right" | "answer-wrong" | "key" | "gate" | "door-closed";
  text: string;
}

/** n 턴(1부터)의 알림. 알릴 일이 없으면 null. */
export function turnNote(trace: Trace, n: number): TurnNote | null {
  const turn: TraceTurn | undefined = trace.turns[n - 1];
  if (!turn) return null;
  for (const c of turn.changes) {
    if (c.type === "answer") return c.state === "right" ? { kind: "answer-right", text: `${c.value} 라고 답했어요 · 맞아요, 출구가 열려요` } : { kind: "answer-wrong", text: `${c.value} 라고 답했어요 · 틀렸어요` };
    if (c.type === "key") return { kind: "key", text: `열쇠를 주웠어요 (${keysTaken(trace, n)}/${trace.initial?.keys?.length ?? 0})` };
    if (c.type === "gate") return { kind: "gate", text: `공방 문 ${c.id} ${iGa(c.id)} 열렸어요` };
    // 닫혀 있어서 못 지난 일: 문이 언제 열리는지 몰라 놓치는 학생이 말을 들을 수 있게 그 턴에 한 줄로 알린다
    if (c.type === "blocked" && trace.initial?.doors?.some((d) => d.x === c.to.x && d.y === c.to.y)) return { kind: "door-closed", text: "문이 닫혀 있어서 못 지나갔어요" };
    if (c.type === "collision" && trace.initial?.doors?.some((d) => d.id === c.id)) return { kind: "door-closed", text: "문이 닫히는 순간 문 칸에 서 있어서 끼었어요" };
  }
  return null;
}

/** n 턴까지 주운 열쇠 수. */
export function keysTaken(trace: Trace, n: number): number {
  let taken = 0;
  for (const t of trace.turns.slice(0, Math.max(0, n))) for (const c of t.changes) if (c.type === "key") taken++;
  return taken;
}
