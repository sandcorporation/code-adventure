// 못 푼 실행의 까닭을 학생 말로 한 줄씩 보탠다(벽에 막혔나·어느 줄에서 끝났나·끝나지 않는 반복인가). Trace 만 읽는 순수 함수.

export interface FailSource {
  reason: string;
  turns: number;
  message: string | null;
  /** Trace 의 turns: 줄 번호와 변화 종류만 본다 */
  turnList: { line: number; changes: { type?: unknown }[] }[];
}

/** `toLine`: 전체 소스 줄 → 편집기 줄(보이는 범위 밖이면 0 이하). */
export function failNotes(end: FailSource, toLine: (fullLine: number) => number): string[] {
  const where = (full: number): string => {
    const n = toLine(full);
    return n > 0 ? `${n}번째 줄` : "";
  };
  if (end.reason === "timeout") {
    const msg = end.message ?? "";
    const limit = /턴 한도 (\d+)/.exec(msg)?.[1];
    if (limit) return [`턴 한도(${limit}) 안에 출구에 못 닿았어요 · 같은 걸음을 되풀이하고 있지 않은지 보세요`];
    return ["코드가 끝나지 않았어요 · while (true) { } 처럼 끝나지 않는 반복이 있는지 보세요"];
  }
  if (end.reason !== "failed") return [];

  const out: string[] = [];
  const turns = end.turnList;
  if (turns.length === 0) return ["모험가가 한 번도 움직이지 않았어요 · hero.step() 같은 명령이 실행됐는지 보세요"];

  // 몬스터에 부딪혀 끝났으면 몬스터라고 말하고 기다려 보게 한다(벽 막힘과는 따로 센다)
  if (end.message && /몬스터/.test(end.message)) out.push("몬스터가 오가는 길이에요 · 부딪히기 전에 잠깐 기다리면 지나가요");
  const isBlocked = (t: FailSource["turnList"][number]): boolean => t.changes.some((c) => c.type === "blocked");
  const blocked = turns.filter(isBlocked);
  if (blocked.length > 0) {
    const last = where(blocked[blocked.length - 1].line);
    out.push(`벽에 ${blocked.length}번 막혔어요${last ? ` · 마지막으로 막힌 곳은 ${last}` : ""}`);
    // 처음 막히기 전에 마지막으로 걸어간 줄: 막힌 줄은 결과일 뿐이고 몇 칸을 걸었는지가 까닭인 경우가 많다
    const first = turns.indexOf(blocked[0]);
    const walked = turns.slice(0, first).reverse().find((t) => t.changes.some((c) => c.type === "move"));
    if (walked && walked.line !== blocked[0].line && where(walked.line)) {
      out.push(`막히기 전에 마지막으로 걸어간 곳은 ${where(walked.line)} · 거기서 몇 칸을 걸었는지 보세요`);
    }
  }
  // 걸린 충돌(몬스터·함정·문)로 끝난 판은 엔진 문구가 까닭을 이미 말한다
  if (end.message && !/코드가 끝났다/.test(end.message)) return out;
  const lastLine = where(turns[turns.length - 1].line);
  if (lastLine) out.push(`마지막으로 실행한 줄은 ${lastLine}이에요${blocked.length === 0 ? " · 출구까지 더 가야 해요" : ""}`);
  return out;
}
