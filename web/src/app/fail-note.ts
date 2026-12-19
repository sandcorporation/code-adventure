// 못 푼 실행의 까닭을 학생 말로 한 줄씩 보탠다(벽에 막혔나·어느 줄에서 끝났나·끝나지 않는 반복인가). Trace 만 읽는 순수 함수.

import { passing, reproduces, same, type Cell, type WorldRules } from "./fail-replay.ts";

export interface FailSource {
  reason: string;
  turns: number;
  message: string | null;
  /** Trace 의 turns: 줄 번호·변화 종류·(충돌이면) 부딪힌 것의 id 와 칸을 본다 */
  turnList: { n?: number; line: number; action?: string; hero?: { x: number; y: number }; changes: { type?: unknown; id?: unknown; to?: unknown }[] }[];
}

export type { WorldRules };

type Turn = FailSource["turnList"][number];

function shiftText(early: number | null, late: number | null, pass: string): string {
  const parts: string[] = [];
  if (early !== null) parts.push(`${early}턴 일찍`);
  if (late !== null) parts.push(`${late}턴 늦게`);
  return parts.length ? ` · 그 칸에 ${parts.join(" 닿거나 ")} 닿으면 ${pass}` : "";
}

const isBlocked = (t: Turn): boolean => t.changes.some((c) => c.type === "blocked");

/**
 * 끝에서 같은 자리·같은 방향으로 되풀이해 막힌 걸음들의 첫 턴(그 자리에 멈춰 선 때)의 위치. 막힌 일이 없으면 -1.
 * 사이에 쉬는 턴은 같은 자리로 본다. 몸을 돌리거나 걸으면 다른 자리라 거기서 끊는다.
 */
export function stuckStart(turns: { changes: { type?: unknown }[] }[]): number {
  let first = -1;
  for (let i = turns.length - 1; i >= 0; i--) {
    const cs = turns[i].changes;
    if (cs.some((c) => c.type === "blocked")) first = i;
    else if (first >= 0 && cs.some((c) => c.type === "move" || c.type === "turn")) break;
  }
  return first;
}

/** 문·함정·몬스터로 끝난 판의 마지막 걸음: 그 일이 난 줄과 (닿는 때·머무는 시간을) 어떻게 바꾸면 지나가는지(정답 명령은 주지 않는다). */
function collisionNote(turns: FailSource["turnList"], world: WorldRules | undefined, where: (full: number) => string): string | null {
  const lastIdx = turns.length - 1;
  const last = turns[lastIdx];
  const hit = last.changes.find((c) => c.type === "collision");
  if (!hit) return null;
  const id = String(hit.id ?? "");
  const line = where(last.line);
  const at = line ? `${line} · ` : "";
  const spot = (hit.to ?? last.hero) as Cell | undefined;
  const door = world?.doors?.find((d, i) => (d.id ?? `d${i + 1}`) === id);
  const trap = world?.traps?.find((t, i) => (t.id ?? `t${i + 1}`) === id);
  const monster = world?.monsters?.find((m, i) => (m.id ?? `m${i + 1}`) === id);
  const kind = door || /^d\d/.test(id) ? "door" : trap || /^t\d/.test(id) ? "trap" : monster || /^m\d/.test(id) ? "monster" : null;
  if (!kind || !spot) return line ? `부딪힌 줄은 ${line}이에요` : null;

  // 엔진은 서 있는 칸에서 쉬거나 돌 때도 충돌을 낸다: 그 칸에 들어선 턴(entry)부터 끝까지가 머문 시간이다
  let entry = lastIdx;
  while (entry > 0 && turns[entry - 1].hero && same(turns[entry - 1].hero as Cell, spot)) entry--;
  const extra = lastIdx - entry;
  const doing = last.action === "rest" ? "쉬다가" : last.action === "turnLeft" || last.action === "turnRight" ? "몸을 돌리다가" : "서 있다가";
  const waited = turns.slice(0, entry).filter((t) => t.changes.some((c) => c.type === "blocked") || (t.action ?? "rest") === "rest" && !t.changes.some((c) => c.type === "move" || c.type === "turn")).length;
  const pass = kind === "monster" ? "비켜 가요" : "지나가요";
  // 기록을 같은 규칙으로 다시 돌려 맞을 때만 「어떻게 하면 지나가는지」를 말한다(틀린 실마리를 주느니 말하지 않는다)
  const replay = world && reproduces(turns, world) ? passing(turns, entry, spot, world) : null;

  if (extra === 0) {
    const arrived = kind === "door" ? "문이 닫히는 순간 문 칸에 서 있었어요" : kind === "trap" ? "함정이 켜지는 순간 함정 칸에 서 있었어요" : "몬스터와 마주친 줄이에요";
    const early = replay?.early() ?? null;
    const late = replay?.late() ?? null;
    return `${at}${arrived}${waited > 0 ? ` · 닿기 전에 ${waited}턴을 기다렸어요` : ""}${shiftText(early, late, pass)}`;
  }
  const where2 = kind === "door" ? "문 칸 위에서" : kind === "trap" ? "함정 칸 위에서" : "그 칸에서";
  const event = kind === "door" ? "문이 닫혔어요" : kind === "trap" ? "함정이 켜졌어요" : "몬스터와 마주쳤어요";
  const head = `${at}${where2} ${doing} 닿은 지 ${extra}턴째에 ${event}`;
  if (!replay) return head;
  let most = 0;
  for (let w = extra; w >= 1; w--) if (replay.stays(w)) { most = w; break; }
  if (most > 0) return `${head} · ${most - 1 > 0 ? `${most - 1}턴까지만 더 머물면` : "머물지 않고 바로 떠나면"} ${pass}`;
  return `${head}${shiftText(replay.early(), replay.late(), pass)}`;
}

/** 벽·닫힌 문에 막힌 걸음을 센다. 끝낸 원인이 따로 있으면(`lead` 가 거짓) 지나간 일로만 말한다. */
function bumpNotes(turns: FailSource["turnList"], world: WorldRules | undefined, where: (full: number) => string, lead: boolean): string[] {
  const isDoorCell = (t: Turn): boolean => {
    const to = t.changes.find((c) => c.type === "blocked")?.to as Cell | undefined;
    return !!to && !!world?.doors?.some((d) => d.x === to.x && d.y === to.y);
  };
  const bumps = turns.filter(isBlocked);
  if (bumps.length === 0) return [];
  const walls = bumps.filter((t) => !isDoorCell(t)).length;
  const doors = bumps.length - walls;
  if (!lead) {
    return [walls > 0 ? `그 전에 벽에 ${walls}번 막히기도 했어요` : "", doors > 0 ? `그 전에 닫힌 문에 ${doors}번 막히기도 했어요` : ""].filter(Boolean);
  }
  // 멈춰 선 자리: 같은 자리에서 되풀이한 막힘은 하나로 보고, 처음 막힌 걸음의 줄을 짚는다(뒤 줄들은 같은 벽을 또 민 것뿐이다)
  const first = stuckStart(turns);
  const stuck = turns[first];
  const out: string[] = [];
  const at = where(stuck.line);
  const tail = at ? ` · 마지막으로 막힌 곳은 ${at}` : "";
  const stuckOnDoor = isDoorCell(stuck);
  if (walls > 0) out.push(`벽에 ${walls}번 막혔어요${stuckOnDoor ? "" : tail}`);
  if (doors > 0) out.push(`닫힌 문에 ${doors}번 막혔어요${stuckOnDoor ? tail : ""}`);
  // 처음 막히기 전에 마지막으로 걸어간 줄: 막힌 줄은 결과일 뿐이고 몇 칸을 걸었는지가 까닭인 경우가 많다
  const walked = turns.slice(0, first).reverse().find((t) => t.changes.some((c) => c.type === "move"));
  if (walked && walked.line !== stuck.line && where(walked.line)) {
    out.push(`막히기 전에 마지막으로 걸어간 곳은 ${where(walked.line)} · 거기서 몇 칸을 걸었는지 보세요`);
  }
  return out;
}

/** `toLine`: 전체 소스 줄 → 편집기 줄(보이는 범위 밖이면 0 이하). */
export function failNotes(end: FailSource, toLine: (fullLine: number) => number, world?: WorldRules): string[] {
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

  // 끝낸 원인(몬스터·함정·문에 걸림)이 있으면 그것을 앞세우고, 벽 막힘은 지나간 일로 뒤에 붙인다
  if (end.message && !/코드가 끝났다/.test(end.message)) {
    if (/몬스터/.test(end.message)) out.push("몬스터가 오가는 길이에요 · 부딪히기 전에 잠깐 기다리면 지나가요");
    const hit = collisionNote(turns, world, where);
    if (hit) out.push(hit);
    out.push(...bumpNotes(turns, world, where, false));
    return out;
  }
  out.push(...bumpNotes(turns, world, where, true));
  const lastLine = where(turns[turns.length - 1].line);
  if (lastLine) out.push(`마지막으로 실행한 줄은 ${lastLine}이에요${turns.some(isBlocked) ? "" : " · 출구까지 더 가야 해요"}`);
  return out;
}
