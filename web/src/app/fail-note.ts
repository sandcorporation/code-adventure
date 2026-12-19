// 못 푼 실행의 까닭을 학생 말로 한 줄씩 보탠다(벽에 막혔나·어느 줄에서 끝났나·끝나지 않는 반복인가). Trace 만 읽는 순수 함수.

export interface FailSource {
  reason: string;
  turns: number;
  message: string | null;
  /** Trace 의 turns: 줄 번호·변화 종류·(충돌이면) 부딪힌 것의 id 와 칸을 본다 */
  turnList: { n?: number; line: number; hero?: { x: number; y: number }; changes: { type?: unknown; id?: unknown; to?: unknown }[] }[];
}

/** 세계의 순환·순찰 규칙(단계 JSON 의 monsters·doors·traps). 몇 턴 일찍/늦게였는지 셈하는 데 쓴다. */
export interface WorldRules {
  monsters?: { id?: string; path: [number, number][]; mode?: string }[];
  doors?: { id?: string; x: number; y: number; open: number; closed: number; phase?: number }[];
  traps?: { id?: string; x: number; y: number; on: number; off: number; phase?: number }[];
}

type Cell = { x: number; y: number };

// 엔진(World.java)과 같은 셈: 문·함정은 `phase` 만큼 앞서 시작해 on(open) 턴 켜지고 off(closed) 턴 꺼진다. 몬스터는 턴마다 한 칸.
const cycleOn = (c: { on: number; off: number; phase?: number }, t: number): boolean => {
  const period = c.on + c.off;
  return (((t + (c.phase ?? 0)) % period) + period) % period < c.on;
};
const monsterAt = (m: { path: [number, number][]; mode?: string }, t: number): Cell => {
  const n = m.path.length;
  const k = n === 1 ? 0 : m.mode === "loop" ? t % n : t % (2 * (n - 1)) < n ? t % (2 * (n - 1)) : 2 * (n - 1) - (t % (2 * (n - 1)));
  return { x: m.path[k][0], y: m.path[k][1] };
};
const same = (a: Cell, b: Cell): boolean => a.x === b.x && a.y === b.y;

/** 같은 걸음을 `k` 턴 앞당기거나 미뤄 그 칸에 닿았다면 무사했을 가장 작은 k(일찍 · 늦게). 못 찾으면 null. */
function shifts(arriveTime: number, safe: (arrival: number) => boolean): { early: number | null; late: number | null } {
  let early: number | null = null;
  for (let k = 1; arriveTime - k >= 1; k++) if (safe(arriveTime - k)) { early = k; break; }
  let late: number | null = null;
  for (let m = 1; m <= 60; m++) if (safe(arriveTime + m)) { late = m; break; }
  return { early, late };
}

function shiftText(early: number | null, late: number | null): string {
  const parts: string[] = [];
  if (early !== null) parts.push(`${early}턴 일찍`);
  if (late !== null) parts.push(`${late}턴 늦게`);
  return parts.length ? ` · 그 칸에 ${parts.join(" 닿거나 ")} 닿으면 지나가요` : "";
}

/** 문·함정·몬스터로 끝난 판의 마지막 걸음: 그 일이 난 줄과 몇 턴 일찍/늦게였는지(정답 명령은 주지 않는다). */
function collisionNote(turns: FailSource["turnList"], world: WorldRules | undefined, where: (full: number) => string): string | null {
  const last = turns[turns.length - 1];
  const hit = last.changes.find((c) => c.type === "collision");
  if (!hit) return null;
  const id = String(hit.id ?? "");
  const line = where(last.line);
  const at = line ? `${line} · ` : "";
  const arrive = last.n ?? turns.length;
  const spot = (hit.to ?? last.hero) as Cell | undefined;
  const door = world?.doors?.find((d, i) => (d.id ?? `d${i + 1}`) === id);
  if (door || /^d\d/.test(id)) {
    const { early, late } = door ? shifts(arrive, (a) => cycleOn({ on: door.open, off: door.closed, phase: door.phase }, a - 1) && cycleOn({ on: door.open, off: door.closed, phase: door.phase }, a)) : { early: null, late: null };
    return `${at}문이 닫히는 순간 문 칸에 서 있었어요${shiftText(early, late)}`;
  }
  const trap = world?.traps?.find((t, i) => (t.id ?? `t${i + 1}`) === id);
  if (trap || /^t\d/.test(id)) {
    const { early, late } = trap ? shifts(arrive, (a) => !cycleOn({ on: trap.on, off: trap.off, phase: trap.phase }, a)) : { early: null, late: null };
    return `${at}함정이 켜지는 순간 함정 칸에 서 있었어요${shiftText(early, late)}`;
  }
  const monster = world?.monsters?.find((m, i) => (m.id ?? `m${i + 1}`) === id);
  if (monster && spot) {
    const before = turns.length > 1 ? turns[turns.length - 2].hero : undefined;
    const { early, late } = shifts(arrive, (a) => {
      const now = monsterAt(monster, a);
      const prev = monsterAt(monster, a - 1);
      const swapped = before !== undefined && !same(before, spot) && same(prev, spot) && same(now, before);
      return !same(now, spot) && !swapped;
    });
    return `${at}몬스터와 마주친 줄이에요${shiftText(early, late).replace("지나가요", "비켜 가요")}`;
  }
  return line ? `부딪힌 줄은 ${line}이에요` : null;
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
  // 걸린 충돌(몬스터·함정·문)로 끝난 판: 엔진 문구가 까닭을 말하고, 여기서 그 일이 난 줄과 몇 턴 일찍/늦게였는지를 보탠다
  if (end.message && !/코드가 끝났다/.test(end.message)) {
    const hit = collisionNote(turns, world, where);
    if (hit) out.push(hit);
    return out;
  }
  const lastLine = where(turns[turns.length - 1].line);
  if (lastLine) out.push(`마지막으로 실행한 줄은 ${lastLine}이에요${blocked.length === 0 ? " · 출구까지 더 가야 해요" : ""}`);
  return out;
}
