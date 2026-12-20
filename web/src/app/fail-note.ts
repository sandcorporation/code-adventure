// 못 푼 실행의 까닭을 학생 말로 한 줄씩 보탠다(벽에 막혔나·어느 줄에서 끝났나·끝나지 않는 반복인가). Trace 만 읽는 순수 함수.

import { passing, reproduces, same, type Cell, type WorldRules } from "./fail-replay.ts";

export interface FailSource {
  reason: string;
  turns: number;
  message: string | null;
  /** 예외로 끝났을 때 엔진이 적은 예외가 난 소스 줄(전체 소스 줄 번호, 1부터). 없으면 글에서 짐작한다 */
  line?: number;
  /** Trace 의 turns: 줄 번호·변화 종류·(충돌이면) 부딪힌 것의 id 와 칸을 본다 */
  turnList: { n?: number; line: number; action?: string; hero?: { x: number; y: number; dir?: string }; changes: { type?: unknown; id?: unknown; to?: unknown }[] }[];
}

export type { WorldRules };

type Turn = FailSource["turnList"][number];

/** 부딪힌 장애물이 되풀이하는 주기를 말로(문은 열림·닫힘, 함정은 켜짐·꺼짐, 몬스터는 제자리로 돌아오는 턴 수). 모르면 빈 글. */
function cycleText(kind: "door" | "trap" | "monster", world: WorldRules | undefined, id: string): string {
  if (!world) return "";
  if (kind === "door") {
    const d = world.doors?.find((x, i) => (x.id ?? `d${i + 1}`) === id);
    return d ? `문은 ${d.open}턴 열리고 ${d.closed}턴 닫혀요` : "";
  }
  if (kind === "trap") {
    const t = world.traps?.find((x, i) => (x.id ?? `t${i + 1}`) === id);
    return t ? `함정은 ${t.on}턴 켜지고 ${t.off}턴 꺼져요` : "";
  }
  const m = world.monsters?.find((x, i) => (x.id ?? `m${i + 1}`) === id);
  if (!m) return "";
  const n = m.path.length;
  return `몬스터는 ${m.mode === "loop" ? n : n === 1 ? 1 : 2 * (n - 1)}턴마다 같은 자리로 돌아와요`;
}

/** 되짚기를 못 믿어 쉬는 값을 숫자로 말하지 않을 때 대신 하는 말(#199 4) */
const MOVE_REST_NOTE = "쉬는 곳을 옮겨 보세요 · 닿는 때가 함정·문·몬스터가 움직이는 때와 맞는지 보세요";

/** 쉬는 값을 숫자로 정해 두면 판마다 시각이 달라 모든 판을 못 지난다는 말(놓친 판 문장이 이 글로 알아본다). */
export const FIXED_REST_NOTE = "쉬는 턴 수를 숫자로 정해 두면 모든 판을 지나갈 수 없어요";

/**
 * 쉬는 줄 하나의 말: 지금 몇 턴이고, 줄이거나 늘리면 지나가는지(정답 명령은 주지 않는다).
 * `sharedWithBase`: 같은 코드가 기본 판에서는 이 값으로 지나갔다(놓친 판). 이 판에서만 맞는 값은 기본 판을 깨니 값 대신, 판마다 다른 시각을 보고 쉬게 하라고 짚는다.
 */
export function restClause(site: { count: number; loop?: boolean; below: number | null; above: number | null }, pass: string, at: string, late: number | null = null, sharedWithBase = false, numbers = true): string {
  const head = `쉬는 줄(${at})은 ${site.loop ? "반복마다" : "지금"} ${site.count}턴이에요`;
  if (sharedWithBase && (site.below !== null || site.above !== null)) {
    return `${head} · 기본 판에서는 이 값으로 지나갔어요 · 이 판은 시각이 달라서 ${FIXED_REST_NOTE} · 앞의 함정·문·몬스터가 지금 어떤 상태인지 보고 쉬거나 걷게 해 보세요`;
  }
  // 때를 읽는 코드: 되짚기를 못 믿으니 값을 말하지 않는다(#199 4)
  if (!numbers) return `${head} · ${MOVE_REST_NOTE}`;
  const parts: string[] = [];
  if (site.below !== null) parts.push(site.below === 0 ? "쉬지 않" : `${site.below}턴으로 줄이`);
  if (site.above !== null) parts.push(`${site.above}턴으로 늘리`);
  // 그 값 하나로는 안 되면: 다른 곳에서 더 쉬면 되는지(앞 장애물을 맞춘 뒤 다음 것 앞에서 때를 또 맞춰야 하는 판)를 말한다
  if (parts.length === 0) return `${head} · 그 값 하나만 바꿔서는 이 칸을 지나가지 못해요 · ${late !== null ? `이 칸에 닿기 전 다른 곳에서 ${late}턴 더 쉬어 가면 ${pass}` : "쉬는 곳을 옮겨 보세요 · 걷는 칸 수나 다른 쉬기도 함께 보세요"}`;
  // 「쉬지 않」 하나뿐이면 「쉬지 않으면」(「쉬지 않면」이 아니다)
  const cond = parts.length === 1 && parts[0] === "쉬지 않" ? "쉬지 않으면" : `${parts.join("거나 ")}면`;
  return `${head} · ${cond} ${pass}`;
}

/**
 * 코드에서 바꿀 값(쉬기 줄의 턴 수)을 지금 값 기준으로 말한다. 기록을 다시 돌려 실제로 지나가는 값만 싣고, 못 찾으면 말하지 않는다(null).
 * 기준이 도착 시각이 아니라 코드에 적힌 쉬는 값이라, 줄이는지 늘리는지가 헷갈리지 않는다.
 * 쉬는 줄이 반복 안에 있어도(반복마다 같은 값) 그 줄의 값으로 말한다. 쉬는 턴이 이미 있는데 값을 하나로 못 말하는 때(줄이 안 보임·줄마다 값이 다름)는 「없어요」라 하지 않는다.
 */
function restAdvice(replay: ReturnType<typeof passing> | null, pass: string, where: (full: number) => string, sharedWithBase = false, numbers = true): string | null {
  if (!replay) return null;
  for (const site of replay.restSites()) {
    const at = where(site.line);
    if (!at) continue;
    return restClause(site, pass, at, site.below === null && site.above === null && numbers ? replay.late() : null, sharedWithBase, numbers);
  }
  if (!numbers) return replay.hasRests() ? "이미 쉬는 턴이 있어요 · " + MOVE_REST_NOTE : MOVE_REST_NOTE;
  const late = replay.late();
  if (replay.hasRests()) return late !== null ? `이미 쉬는 턴이 있어요 · 이 칸에 닿기 전 어딘가에서 ${late}턴 더 쉬어 가면 ${pass}` : "이미 쉬는 턴이 있어요 · 걷는 칸 수나 쉬는 때를 바꿔 보세요";
  return late !== null ? `지금은 쉬는 턴이 없어요 · 이 칸에 닿기 전 어딘가에서 ${late}턴 쉬어 가면 ${pass}` : null;
}

/** 소스의 `fullLine`(1부터) 줄이 `for`·`while`·`do` 반복문 안에 들어 있는가. 소스를 모르면 모른다(false). */
function insideLoop(source: string | undefined, fullLine: number): boolean {
  if (!source) return false;
  const code = source.split("\n").map((l) => l.replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/\/\/.*$/, ""));
  const stack: boolean[] = [];
  for (let i = 0; i < Math.min(fullLine - 1, code.length); i++) {
    const loop = /\b(for|while)\s*\(|^\s*do\s*\{/.test(code[i]);
    for (const ch of code[i]) {
      if (ch === "{") stack.push(loop);
      else if (ch === "}") stack.pop();
    }
  }
  return stack.some(Boolean);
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

/**
 * 코드가 때에 따라 달라지는 값을 읽는가(턴 수·함정·문·몬스터 검사, 막힘·몬스터 이벤트).
 * 그런 코드는 쉬는 값을 바꾸면 반복 횟수·갈림길이 달라져, 기록한 행동을 시간만 바꿔 돌린 되짚기(fail-replay.ts)가 실제와 어긋난다.
 * 그래서 이런 코드에는 쉬는 값을 숫자로 말하지 않는다(틀린 값을 주느니 안 준다). 소스를 모르면 모르는 것이라 곧은 코드로 본다.
 */
const TIME_DEPENDENT = /\bhero\.(?:isTrapAhead|isEnemyAhead|isDoorOpen|getTurn|scan|scanList|scanMap)\b|\bonEnemySeen\b|\bonBlocked\b/;
export function readsTime(source: string | undefined): boolean {
  return !!source && TIME_DEPENDENT.test(codeLines(source).join("\n"));
}

/** 문·함정·몬스터로 끝난 판의 마지막 걸음: 그 일이 난 줄과 (닿는 때·머무는 시간을) 어떻게 바꾸면 지나가는지(정답 명령은 주지 않는다). */
function collisionNote(turns: FailSource["turnList"], world: WorldRules | undefined, where: (full: number) => string, source?: string, sharedWithBase = false): string[] | null {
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
  if (!kind || !spot) return line ? [`부딪힌 줄은 ${line}이에요`] : null;

  // 엔진은 서 있는 칸에서 쉬거나 돌 때도 충돌을 낸다: 그 칸에 들어선 턴(entry)부터 끝까지가 머문 시간이다
  let entry = lastIdx;
  while (entry > 0 && turns[entry - 1].hero && same(turns[entry - 1].hero as Cell, spot)) entry--;
  const extra = lastIdx - entry;
  const doing = last.action === "rest" ? "쉬다가" : last.action === "turnLeft" || last.action === "turnRight" ? "몸을 돌리다가" : "서 있다가";
  const pass = kind === "monster" ? "이 몬스터를 비켜 가요" : kind === "trap" ? "이 함정을 지나가요" : "이 문을 지나가요";
  // 기록을 같은 규칙으로 다시 돌려 맞을 때만 「어떻게 하면 지나가는지」를 말한다(틀린 실마리를 주느니 말하지 않는다)
  const numbers = !readsTime(source);
  const replay = world && reproduces(turns, world) ? passing(turns, entry, spot, world) : null;

  const cycle = cycleText(kind, world, id);
  // 장애물이 여럿이면 하나를 맞추고 다음에 걸리는 일이 되풀이된다(쉬는 값을 이리저리 바꾸게 되는 까닭)
  const obstacles = (world?.doors?.length ?? 0) + (world?.traps?.length ?? 0) + (world?.monsters?.length ?? 0);
  const several = obstacles > 1 ? `이 판에는 문·함정·몬스터가 모두 ${obstacles}개라 하나를 맞춰도 다음 것에 걸릴 수 있어요` : null;
  const tail = (...parts: (string | null)[]) => parts.filter((p) => p).map((p) => ` · ${p}`).join("");
  if (extra === 0) {
    const arrived = kind === "door" ? "문이 닫히는 순간 문 칸에 서 있었어요" : kind === "trap" ? "함정이 켜지는 순간 함정 칸에 서 있었어요" : "몬스터와 마주친 줄이에요";
    const advice = restAdvice(replay, pass, where, sharedWithBase, numbers);
    // 쉬는 줄이 아직 없는데 막힌 줄이 반복문 안(여러 번 도는 줄)이면, 쉬기를 그 안에 넣으면 걸음마다 쉬어 판이 틀어진다
    // (hero.step(10) 처럼 한 줄이 칸 수만큼 걷는 것은 반복문이 아니다: 소스에서 그 줄이 for·while 안에 있는지 본다)
    const repeats = turns.filter((t) => t.line === last.line && t.action !== "rest").length;
    const loop = advice !== null && advice.startsWith("지금은 쉬는 턴이 없어요") && repeats >= 3 && insideLoop(source, last.line) ? "이 줄은 반복해서 돌아요 · 쉬는 줄을 반복 안에 넣으면 걸음마다 쉬어요" : null;
    const rested0 = restPlaces(turns, entry, spot, kind, where);
    return [`${at}${arrived}${tail(cycle, advice, loop)}`, ...(rested0 ? [rested0] : []), ...(advice && several ? [several] : [])];
  }
  const where2 = kind === "door" ? "문 칸 위에서" : kind === "trap" ? "함정 칸 위에서" : "그 칸에서";
  const event = kind === "door" ? "문이 닫혔어요" : kind === "trap" ? "함정이 켜졌어요" : "몬스터와 마주쳤어요";
  const head = `${at}${where2} ${doing} 닿은 지 ${extra}턴째에 ${event}${tail(cycle)}`;
  // 쉰 자리(그 칸 위/앞)와 줄: 같은 「N턴째」라도 앞에서 쉰 값을 바꾼 것인지 칸 위에서 쉰 값을 바꾼 것인지 학생이 가를 수 있게 한다(#210 5)
  const rested = restPlaces(turns, entry, spot, kind, where);
  const placed = rested ? [rested] : [];
  if (!replay) return [head, ...placed];
  // 때를 읽는 코드: 몇 턴 머물 수 있는지도 되짚기가 맞지 않아 숫자를 말하지 않는다
  if (!numbers) return [`${head}${tail(MOVE_REST_NOTE)}`, ...placed];
  let most = 0;
  for (let w = extra; w >= 1; w--) if (replay.stays(w)) { most = w; break; }
  if (most > 0) return [`${head} · ${most - 1 > 0 ? `${most - 1}턴까지만 더 머물면` : "머물지 않고 바로 떠나면"} 지나가요`, ...placed];
  const advice = restAdvice(replay, pass, where, sharedWithBase);
  return [`${head}${tail(advice)}`, ...placed, ...(advice && several ? [several] : [])];
}

/**
 * 닿은 칸(`spot`)에서 쉰 턴과 그 앞 칸(들어서기 직전에 서 있던 칸)에서 쉰 턴을 줄마다 센다: `쉰 곳 · 문 칸 앞 5번째 줄(2턴) · 문 칸 위 7번째 줄(3턴)`.
 * 쉰 일이 없으면 null. 어느 값을 바꿔야 지나가는지는 말하지 않는다(그건 restAdvice 몫이다).
 */
function restPlaces(turns: FailSource["turnList"], entry: number, spot: Cell, kind: "door" | "trap" | "monster", where: (full: number) => string): string | null {
  const prior = entry > 0 ? (turns[entry - 1].hero as Cell | undefined) : undefined;
  const label = kind === "door" ? "문 칸" : kind === "trap" ? "함정 칸" : "마주친 칸";
  const parts: string[] = [];
  for (const [cell, side] of [[prior, "앞"], [spot, "위"]] as const) {
    if (!cell) continue;
    const byLine = new Map<number, number>();
    for (const t of turns) if (t.action === "rest" && t.hero && same(t.hero as Cell, cell)) byLine.set(t.line, (byLine.get(t.line) ?? 0) + 1);
    for (const [line, n] of [...byLine.entries()].sort((a, b) => a[0] - b[0])) {
      const at = where(line);
      if (at) parts.push(`${label} ${side} ${at}(${n}턴)`);
    }
  }
  return parts.length ? `쉰 곳 · ${parts.join(" · ")}` : null;
}

/** 막힌 걸음을 세는 값이 무엇인지: 한 줄에서만이면 그 줄의 걸음 가운데 몇 번인지, 줄이 여럿이면 줄마다 몇 번인지(이번 실행 전체를 센 값). */
function wallCount(turns: FailSource["turnList"], walls: number, isDoorCell: (t: Turn) => boolean, where: (full: number) => string): string | null {
  const byLine = new Map<number, number>();
  for (const t of turns) if (isBlocked(t) && !isDoorCell(t) && where(t.line)) byLine.set(t.line, (byLine.get(t.line) ?? 0) + 1);
  const lines = [...byLine.entries()].sort((a, b) => a[0] - b[0]);
  if (lines.length === 0) return null;
  if (lines.length === 1) {
    const [line, n] = lines[0];
    if (n !== walls) return null; // 안 보이는 줄에서도 막혔다: 한 줄 문장이 틀리니 말하지 않는다
    const tries = turns.filter((t) => t.line === line && t.changes.some((c) => c.type === "move" || c.type === "blocked")).length;
    // 막힌 줄은 앞 문장(`벽에 N번 막혔어요 · 마지막으로 막힌 곳은 …`)이 이미 말했다: 여기서는 그 줄의 걸음 가운데 몇 번이 막혔는지만 더한다
    return `그 줄의 걸음 ${tries}번${n === tries ? "이 모두 벽에 막혀 걷지 못했어요" : ` 가운데 ${n}번은 벽에 막혀 걷지 못했어요`}`;
  }
  return `벽에 막힌 ${walls}번은 이번 실행 전체를 센 값이에요 · ${lines.map(([line, n]) => `${where(line)} ${n}번`).join(" · ")}`;
}

type Dir = "N" | "E" | "S" | "W";
const VEC: Record<Dir, Cell> = { N: { x: 0, y: -1 }, E: { x: 1, y: 0 }, S: { x: 0, y: 1 }, W: { x: -1, y: 0 } };
const BACK: Record<Dir, Dir> = { N: "S", E: "W", S: "N", W: "E" };
const dirOfStep = (from: Cell, to: Cell): Dir | null => (["N", "E", "S", "W"] as Dir[]).find((d) => to.x - from.x === VEC[d].x && to.y - from.y === VEC[d].y) ?? null;

/**
 * 벽에 멈춰 선 까닭을 지도와 기록으로 가른다(정답 명령은 말하지 않는다). 못 가르면 null.
 * short: 걷던 방향으로 길이 더 이어져 있는데 돌았다(칸 수 모자람) · turn: 길은 이 칸에서 다른 쪽(온 쪽 포함)으로 이어진다(방향 틀림·돌아서야 함).
 * 걷던 줄이 막히지 않고 끝난 뒤 다른 줄이 첫 걸음에 막혔다면 걷던 줄의 칸 수는 넘치지 않았다 — 칸 수가 넘쳤다는 말(옛 over)은 하지 않는다(#197 2: 1-5 에서 맞게 걸은 1번째 줄을 고치라고 했다).
 */
function wallCause(turns: FailSource["turnList"], first: number, world: WorldRules | undefined): { kind: "short" | "turn"; turnLine: number | null; more: number; branchLine: number | null } | null {
  const map = world?.map;
  const stuck = turns[first];
  const facing = stuck.hero?.dir as Dir | undefined;
  const at = stuck.hero;
  if (!map || !at || !facing || !VEC[facing]) return null;
  // 기둥(P)도 벽이다(엔진 Level.java: 'P' 는 장식 벽)
  const open = (c: Cell): boolean => map[c.y]?.[c.x] !== undefined && map[c.y][c.x] !== "#" && map[c.y][c.x] !== "P";
  const step = (c: Cell, d: Dir): Cell => ({ x: c.x + VEC[d].x, y: c.y + VEC[d].y });
  let moved = first - 1;
  while (moved >= 0 && !turns[moved].changes.some((c) => c.type === "move")) moved--;
  if (moved < 0) return null;
  const mv = turns[moved].changes.find((c) => c.type === "move") as { from?: Cell; to?: Cell };
  const walking = mv.from && mv.to ? dirOfStep(mv.from, mv.to) : null;
  if (!walking) return null;
  // 걸어온 뒤 마지막으로 몸을 돌린 줄
  let turnLine: number | null = null;
  for (let i = first - 1; i > moved; i--) if (turns[i].changes.some((c) => c.type === "turn")) { turnLine = turns[i].line; break; }
  if (walking !== facing && open(step(at, walking))) {
    // 걷던 방향으로 벽까지 이어진 칸 수: 그 줄이 얼마나 더 걸어야 했는지의 사실(고칠 값은 학생이 정한다)
    let more = 0;
    for (let c = step(at, walking); open(c); c = step(c, walking)) more++;
    return { kind: "short", turnLine, more, branchLine: null };
  }
  // 몸을 돌린 줄이 있을 때만: 「돌아선 쪽이 길과 맞는지」가 헛짚이 되는 경우를 가른다(돌린 줄이 없으면 그 말은 하지 않는다)
  return { kind: "turn", turnLine, more: 0, branchLine: turnLine === null ? null : wrongBranchLine(turns, first, world as WorldRules) };
}

/** 지도에서 칸 `c` 가 열린 칸인가(벽 `#`·기둥 `P` 가 아니고 지도 안). */
const openCell = (map: string[], x: number, y: number): boolean => map[y]?.[x] !== undefined && map[y][x] !== "#" && map[y][x] !== "P";

/** 칸마다 `from` 에서 걸어서 몇 걸음인지(닿을 수 없으면 없음). 열린 칸만 지난다. */
function distancesFrom(map: string[], from: Cell): Map<string, number> {
  const dist = new Map<string, number>([[`${from.x},${from.y}`, 0]]);
  const queue: Cell[] = [from];
  for (let i = 0; i < queue.length; i++) {
    const c = queue[i];
    for (const d of ["N", "E", "S", "W"] as Dir[]) {
      const n = { x: c.x + VEC[d].x, y: c.y + VEC[d].y };
      if (!openCell(map, n.x, n.y) || dist.has(`${n.x},${n.y}`)) continue;
      dist.set(`${n.x},${n.y}`, (dist.get(`${c.x},${c.y}`) as number) + 1);
      queue.push(n);
    }
  }
  return dist;
}

/**
 * 가야 할 곳으로 가는 길에서 벗어나 막다른 갈래로 들어가 막힌 걸음이면, 그 갈래로 들어선 첫 걸음의 줄(`turns[].line`)을 돌려준다(#208 5).
 * 가야 할 곳 = 출구 + 보물 칸(`T`) + 열쇠 칸(`world.keys`): 열쇠·보물이 있는 곁길(8층 열쇠 방·1-5 보물 복도)도 맞는 길이라 「출구와 이어지지 않아요」라 하지 않는다(#210 1).
 * 길 = 시작 칸에서 그곳까지 가장 짧은 길(변형 판은 그 판의 지도·열쇠를 `world` 로 받는다). 막힌 칸이 길 위에 있거나 지도에 시작·출구가 없으면 null.
 */
function wrongBranchLine(turns: FailSource["turnList"], first: number, world: WorldRules): number | null {
  const map = world.map as string[];
  const cellsOf = (ch: string): Cell[] => map.flatMap((row, y) => [...row].flatMap((c, x) => (c === ch ? [{ x, y }] : [])));
  const start = cellsOf("S")[0];
  const exit = cellsOf("E")[0];
  const at = turns[first].hero;
  if (!start || !exit || !at) return null;
  const fromStart = distancesFrom(map, start);
  if (!fromStart.has(`${exit.x},${exit.y}`)) return null;
  const goals = [exit, ...cellsOf("T"), ...(world.keys ?? [])].filter((g) => fromStart.has(`${g.x},${g.y}`));
  const legs = goals.map((g) => ({ total: fromStart.get(`${g.x},${g.y}`) as number, back: distancesFrom(map, g) }));
  const onRoute = (c: Cell): boolean => {
    const a = fromStart.get(`${c.x},${c.y}`);
    return a !== undefined && legs.some((l) => l.back.has(`${c.x},${c.y}`) && a + (l.back.get(`${c.x},${c.y}`) as number) === l.total);
  };
  if (onRoute(at)) return null;
  // 길 밖 곁방에 갇힌 칸: 그 곁방이 가야 할 곳(열쇠·보물 칸)에 닿아 있으면 그 방에서 헤맨 것이지 출구 없는 갈래를 고른 것이 아니다
  const pocket = new Set<string>([`${at.x},${at.y}`]);
  const queue: Cell[] = [{ x: at.x, y: at.y }];
  const isGoal = (c: Cell): boolean => goals.some((g) => g.x === c.x && g.y === c.y);
  for (let i = 0; i < queue.length; i++) {
    for (const d of ["N", "E", "S", "W"] as Dir[]) {
      const n = { x: queue[i].x + VEC[d].x, y: queue[i].y + VEC[d].y };
      if (!openCell(map, n.x, n.y)) continue;
      if (isGoal(n)) return null;
      if (onRoute(n) || pocket.has(`${n.x},${n.y}`)) continue;
      pocket.add(`${n.x},${n.y}`);
      queue.push(n);
    }
  }
  // 막힌 칸까지 길에서 벗어나 있던 마지막 구간: 거슬러 올라가 길 위의 칸을 만나는 걸음의 다음 걸음이 갈래로 들어선 걸음이다
  let enter = -1;
  for (let i = first; i >= 0; i--) {
    const h = turns[i].hero;
    if (!h) return null;
    if (onRoute(h)) break;
    if (turns[i].changes.some((c) => c.type === "move")) enter = i;
  }
  return enter >= 0 ? turns[enter].line : null;
}

const doorCellOf = (world: WorldRules | undefined) => (t: Turn): boolean => {
  const to = t.changes.find((c) => c.type === "blocked")?.to as Cell | undefined;
  return !!to && !!world?.doors?.some((d) => d.x === to.x && d.y === to.y);
};

/**
 * 멈춰 선 자리(`first`)와 까닭으로 짚을 걸음(`root`): 앞줄이 모자라 뒷줄이 벽에 닿는 연쇄(3칸만 걷고 꺾어 벽에 닿고, 다음 줄도 벽에 닿는 꼴)면
 * 마지막에 멈춰 선 줄은 결과일 뿐이라 길을 처음 벗어난 줄(처음 벽에 막힌 걸음)이 root 다. 처음 막힌 걸음이 앞줄의 칸 수 모자람 탓일 때만 그렇게 한다(#199 2).
 * 막힌 일이 없으면 null. 실패 안내(`bumpNotes`)와 힌트 1단(`faultLine`)이 같은 줄을 말하도록 한 곳에서 정한다.
 */
function wallRoot(turns: FailSource["turnList"], world: WorldRules | undefined): { first: number; root: number; chain: boolean; stuckOnDoor: boolean } | null {
  const first = stuckStart(turns);
  if (first < 0) return null;
  const isDoorCell = doorCellOf(world);
  const stuckOnDoor = isDoorCell(turns[first]);
  const firstWall = stuckOnDoor ? -1 : turns.findIndex((t) => isBlocked(t) && !isDoorCell(t));
  const chain = firstWall >= 0 && firstWall < first && wallCause(turns, firstWall, world)?.kind === "short";
  return { first, root: chain ? firstWall : first, chain, stuckOnDoor };
}

/**
 * 벽에 막혀 끝난 판에서 학생이 고칠 줄(실패 안내가 「이 줄을 보세요」 하는 줄)의 `turns[].line`. 문에 막혔거나 막힌 일이 없으면 null.
 * 걷다 막힌 줄이 앞줄의 칸 수 모자람 탓이면 그 앞줄, 몸을 돌린 방향 탓이면 돌린 줄, 그 밖에는 막힌 줄 자신.
 */
export function faultLine(turns: FailSource["turnList"], world: WorldRules | undefined): number | null {
  const r = wallRoot(turns, world);
  if (!r || r.stuckOnDoor) return null;
  const at = turns[r.root].line;
  const walked = turns.slice(0, r.root).reverse().find((t) => t.changes.some((c) => c.type === "move"));
  if (!walked || walked.line === at) return at;
  const cause = wallCause(turns, r.root, world);
  if (cause?.kind === "short") return walked.line;
  if (cause?.kind === "turn") return cause.branchLine ?? cause.turnLine ?? at;
  return walked.line;
}

/** 벽·닫힌 문에 막힌 걸음을 센다. 끝낸 원인이 따로 있으면(`lead` 가 거짓) 지나간 일로만 말한다. */
function bumpNotes(turns: FailSource["turnList"], world: WorldRules | undefined, where: (full: number) => string, lead: boolean): string[] {
  const isDoorCell = doorCellOf(world);
  const bumps = turns.filter(isBlocked);
  if (bumps.length === 0) return [];
  const walls = bumps.filter((t) => !isDoorCell(t)).length;
  const doors = bumps.length - walls;
  if (!lead) {
    return [walls > 0 ? `그 전에 벽에 ${walls}번 막히기도 했어요` : "", doors > 0 ? `그 전에 닫힌 문에 ${doors}번 막히기도 했어요` : ""].filter(Boolean);
  }
  // 멈춰 선 자리: 같은 자리에서 되풀이한 막힘은 하나로 보고, 처음 막힌 걸음의 줄을 짚는다(뒤 줄들은 같은 벽을 또 민 것뿐이다)
  const { first, root, chain, stuckOnDoor } = wallRoot(turns, world) as NonNullable<ReturnType<typeof wallRoot>>;
  const stuck = turns[first];
  const out: string[] = [];
  // 멈춰 선 쪽을 먼저, 다른 쪽은 처음 막힌 줄만 짚는다
  const kinds = [
    { door: false, count: walls, label: "벽" },
    { door: true, count: doors, label: "닫힌 문" },
  ].sort((a, b) => Number(b.door === stuckOnDoor) - Number(a.door === stuckOnDoor));
  for (const k of kinds) {
    if (k.count === 0) continue;
    const t = !k.door && chain ? turns[root] : k.door === stuckOnDoor ? stuck : bumps.find((b) => isDoorCell(b) === k.door) as Turn;
    const at = where(t.line);
    const which = !k.door && chain ? "처음 막힌 곳은" : k.door === stuckOnDoor ? "마지막으로 막힌 곳은" : "막힌 곳은";
    out.push(`${k.label}에 ${k.count}번 막혔어요${at ? ` · ${which} ${at}` : ""}`);
  }
  const wall = walls > 0 ? wallCount(turns, walls, isDoorCell, where) : null;
  if (wall) out.push(wall);
  if (stuckOnDoor) {
    // 닫힌 문 앞에서 낸 걸음도 걸음 수에 든다: 같은 줄이 이어서 낸 걸음 가운데 몇 번이 헛돌았는지
    let a = first;
    let b = first;
    while (a > 0 && turns[a - 1].line === stuck.line) a--;
    while (b < turns.length - 1 && turns[b + 1].line === stuck.line) b++;
    const at = where(stuck.line);
    if (at) {
      const all = b - a + 1;
      const wasted = turns.slice(a, b + 1).filter(isBlocked).length;
      out.push(`${at}의 걸음 ${all}번 가운데 ${wasted}번은 닫힌 문 앞이라 걷지 못했어요`);
      // 헛걸음도 칸 수에 든다: 실제로 걸은 칸과, 그 사이에서 학생이 고를 길(정답은 말하지 않는다)
      out.push(`헛걸음도 칸 수에 세어져요 · ${at}이 실제로 걸은 칸은 ${all - wasted}칸이에요(걸음 ${all}번 − 헛걸음 ${wasted}번) · 칸 수를 늘려 메울지, 문이 열릴 때까지 쉴지 정해 보세요`);
    }
    return out;
  }
  // 처음 막히기 전에 마지막으로 걸어간 줄: 막힌 줄은 결과일 뿐이고 몇 칸을 걸었는지·어느 쪽을 보고 있는지가 까닭인 경우가 많다
  const walked = turns.slice(0, root).reverse().find((t) => t.changes.some((c) => c.type === "move"));
  if (walked && walked.line !== turns[root].line && where(walked.line)) {
    const head = `막히기 전에 마지막으로 걸어간 곳은 ${where(walked.line)}`;
    const cause = wallCause(turns, root, world);
    const turned = cause?.turnLine ? where(cause.turnLine) : "";
    const branch = cause?.branchLine ? where(cause.branchLine) : "";
    out.push(
      cause?.kind === "turn" && branch
        ? `${head} · ${branch}에서 간 쪽 길이 출구와 이어지지 않아요 · 길이 갈라지는 곳으로 돌아가 다른 쪽 길을 보세요`
        : cause?.kind === "short"
        ? `${head} · 길은 그 줄이 걷던 방향으로 벽까지 ${cause.more}칸 더 이어져 있어요 · 그 줄에서 걷는 칸 수가 모자랐어요`
        : cause?.kind === "turn"
          ? `${head} · 거기까지 걸은 칸 수는 맞아요 · ${turned ? `이 칸에서 길은 보던 쪽이 아니라 다른 쪽으로 이어져요 · 몸을 돌린 줄(${turned})의 방향을 보세요` : "걷던 방향 앞은 벽이고 길은 다른 쪽으로 이어져요 · 몸을 돌리는 줄이 없어요 · 길이 이어진 쪽을 보고 있는지 보세요"}`
          : `${head} · 거기서 몇 칸을 걸었는지, 길이 이어진 쪽을 보고 있는지 보세요`,
    );
  } else if (where(stuck.line)) {
    // 막힌 줄이 앞서 몇 칸을 걷다가 벽에 닿았다면 방향은 맞다: 걸으려던 칸 수가 지나친 것이다
    let m = 0;
    for (let i = first - 1; i >= 0 && turns[i].line === stuck.line && turns[i].changes.some((c) => c.type === "move"); i--) m++;
    out.push(m > 0 ? `${where(stuck.line)}은 ${m}칸을 걷고 벽에 닿았어요 · 걸으려던 칸 수가 알맞은지 보세요` : "그 방향 앞은 벽이에요 · 길이 이어진 쪽을 보고 있는지 보세요");
  }
  return out;
}

/**
 * 지나온 문·함정: 영웅이 선 적이 있는 문·함정 칸 수(마지막으로 서 있는 칸은 아직 못 지난 것으로 센다).
 * 장애물이 둘 이상인 판에서만 말한다 — 어디까지 왔는지가 구간별로 나아가는 길이 된다. 모르면 null.
 */
function passedNote(turns: FailSource["turnList"], world: WorldRules | undefined): string | null {
  const doors = world?.doors ?? [];
  const traps = world?.traps ?? [];
  if (doors.length + traps.length < 2 || turns.length === 0) return null;
  const end = turns[turns.length - 1].hero as Cell | undefined;
  const seen = (c: Cell): boolean => turns.some((t) => t.hero && same(t.hero as Cell, c) && !(end && same(c, end)));
  const parts: string[] = [];
  if (doors.length) parts.push(`문 ${doors.filter(seen).length}/${doors.length}`);
  if (traps.length) parts.push(`함정 ${traps.filter(seen).length}/${traps.length}`);
  return `지나온 곳 · ${parts.join(" · ")}`;
}

// ── 코드 모양과 기록을 맞대어 보는 실마리: 한 번도 돌지 않은 반복·조건, 한 칸도 못 걸은 줄 ──────────────────

const KEYWORDS = new Set(["if", "for", "while", "switch", "return", "catch", "new", "synchronized"]);
const HERO_ACTION = /\bhero\.(step|turn|turnLeft|turnRight|rest|cast)\s*\(/;

/** 줄 끝 주석과 문자열 속 글을 지운 줄들(줄 수는 그대로). */
function codeLines(source: string): string[] {
  return source.split("\n").map((l) => l.replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/\/\/.*$/, ""));
}

/** 줄 `from`(0부터)에서 열린 `{` 에 짝이 되는 `}` 가 있는 줄(0부터). 못 찾으면 -1. */
function closeOf(code: string[], from: number): number {
  let depth = 0;
  let opened = false;
  for (let i = from; i < code.length; i++) {
    for (const ch of code[i]) {
      if (ch === "{") { depth++; opened = true; }
      else if (ch === "}") { depth--; if (opened && depth === 0) return i; }
    }
  }
  return -1;
}

/** 이 줄들 안의 호출이 모두 `hero.` 것이면 참(직접 만든 메서드·다른 객체를 부르면 거짓 — 기록의 줄만으로는 돌았는지 알 수 없다). */
function onlyHeroCalls(lines: string[]): boolean {
  for (const l of lines) {
    for (const m of l.matchAll(/([A-Za-z_][\w.]*)\s*\(/g)) {
      const name = m[1];
      if (!KEYWORDS.has(name) && !name.startsWith("hero.")) return false;
    }
  }
  return true;
}

function unrunSentence(at: string, kw: string): string {
  return `${at} ${kw} 안쪽이 한 번도 실행되지 않았어요 · ${kw === "for" ? "반복이 한 번도 돌지 않았어요 · 반복 횟수와 조건을 보세요" : kw === "while" ? "조건이 처음부터 거짓은 아닌지 보세요" : "조건이 한 번도 참이 안 됐어요 · 조건을 보세요"}`;
}

interface OneLineBlock {
  kw: string;
  /** 안쪽(`{` `}` 사이)의 글 */
  body: string;
  /** 그 `while (...) { ... }` 를 뺀 같은 줄의 나머지 */
  rest: string;
}

/** 한 줄 안에서 `while (조건) { 안쪽 }`(for·if 도)이 닫히는 곳까지 쓴 줄이면 그 모양. 한 줄에 그런 덩어리가 하나가 아니거나 괄호가 안 맞으면 null. */
function oneLineBlock(line: string): OneLineBlock | null {
  const heads = [...line.matchAll(/\b(while|for|if)\s*\(/g)];
  if (heads.length !== 1) return null;
  const head = heads[0];
  const start = head.index as number;
  let i = start + head[0].length;
  for (let depth = 1; depth > 0; i++) {
    if (i >= line.length) return null;
    if (line[i] === "(") depth++;
    else if (line[i] === ")") depth--;
  }
  const open = /^\s*\{/.exec(line.slice(i));
  if (!open) return null;
  const bodyStart = i + open[0].length;
  let j = bodyStart;
  for (let depth = 1; depth > 0; j++) {
    if (j >= line.length) return null;
    if (line[j] === "{") depth++;
    else if (line[j] === "}") depth--;
  }
  const body = line.slice(bodyStart, j - 1);
  if (/[{}]/.test(body)) return null;
  const rest = (line.slice(0, start) + " " + line.slice(j)).replace(/^\s*(?:(?:public|private|protected|static)\s+)*[\w<>\[\]]+\s+\w+\s*\([^)]*\)\s*\{/, " ");
  return { kw: head[1], body, rest };
}

/** 한 줄에 쓴 덩어리가 한 번도 안 돌았다고 기록만으로 확실히 말할 수 있는가. `ran`: 그 줄에서 나온 걸음의 이름들(기록 순서). */
function oneLineUnrun(b: OneLineBlock, ran: string[]): boolean {
  if (!HERO_ACTION.test(b.body) || !onlyHeroCalls([b.body])) return false;
  if (/\b(if|for|while|else|do|switch|try|catch)\b/.test(b.rest) || !onlyHeroCalls([b.rest])) return false;
  const outside: string[] = [];
  for (const m of b.rest.matchAll(/\bhero\.(\w+)\s*\(([^)]*)\)/g)) {
    const known = (m[1] === "step" || m[1] === "rest") && m[2].trim() === "" ? m[1] : m[1] === "turnLeft" || m[1] === "turnRight" ? m[1] : "";
    if (!known) return false; // 칸 수가 있는 걷기·쉬기·turn(...)·그 밖의 명령은 한 줄에서 몇 걸음인지 모른다
    outside.push(known);
  }
  if (outside.length === 0) return ran.length === 0;
  if (ran.length === 0 || ran.length % outside.length !== 0) return false;
  if (!ran.every((a, k) => a === outside[k % outside.length])) return false;
  if (ran.length === outside.length) return true; // 이 줄을 한 번 지났고 바깥 걸음만큼만 걸었다
  // 여러 번 지난 줄: 안쪽 걸음이 바깥 걸음과 이름이 다를 때만 안쪽이 안 돌았다고 가릴 수 있다
  const inner = [...b.body.matchAll(/\bhero\.(\w+)\s*\(/g)].map((m) => m[1]);
  return inner.every((n) => !outside.includes(n) && !(n.startsWith("turn") && outside.some((o) => o.startsWith("turn"))) && n !== "cast");
}

/**
 * 코드가 끝까지 돌았는데도 모험가가 못 간 까닭이 코드 모양에 있을 때의 실마리.
 * - `while`·`for`·`if` 안쪽이 한 번도 안 돌았다(조건이 처음부터 거짓·반복이 0번)
 * - 걷는 칸 수가 0 이라 한 칸도 못 걸은 `hero.step(...)` 줄
 * 학생이 보는 줄만 말한다. 정답 명령은 말하지 않는다.
 */
function unrunFindings(source: string, turns: FailSource["turnList"], where: (full: number) => string): { text: string; line: number }[] {
  const ran = new Set(turns.map((t) => t.line));
  const code = codeLines(source);
  const out: { text: string; line: number }[] = []; // line: 전체 소스 줄(1부터)
  const dead: [number, number][] = []; // 0부터, 포함
  for (let i = 0; i < code.length; i++) {
    if (dead.some(([a, b]) => i >= a && i <= b)) continue;
    const m = /^\s*(while|for|if)\s*\(.*\)\s*\{\s*$/.exec(code[i]);
    if (!m) {
      const one = oneLineBlock(code[i]);
      const at = one && oneLineUnrun(one, turns.filter((t) => t.line === i + 1).map((t) => t.action ?? "")) ? where(i + 1) : "";
      if (one && at) {
        dead.push([i, i]);
        out.push({ text: unrunSentence(at, one.kw), line: i + 1 });
      }
      continue;
    }
    const end = closeOf(code, i);
    if (end < 0) continue;
    const body = code.slice(i + 1, end);
    if (!body.some((l) => HERO_ACTION.test(l)) || !onlyHeroCalls(body)) continue;
    let any = false;
    for (let j = i + 2; j <= end; j++) if (ran.has(j)) any = true; // 1부터 센 줄 i+2..end
    if (any) continue;
    const at = where(i + 1);
    if (!at) continue;
    dead.push([i, end]);
    out.push({ text: unrunSentence(at, m[1]), line: i + 1 });
  }
  // 칸 수가 0 이라 한 칸도 못 걸은 줄: run() 안, 어떤 `{ }` 에도 안 든 줄만(그 줄이 실행된 것이 분명한 줄)
  const run = code.findIndex((l) => /\bvoid\s+run\s*\(\s*\)\s*\{/.test(l));
  const runEnd = run >= 0 ? closeOf(code, run) : -1;
  if (run >= 0 && runEnd > run) {
    const zero: Record<"step" | "rest", number[]> = { step: [], rest: [] };
    let depth = 0;
    for (let i = run; i <= runEnd; i++) {
      if (depth === 1 && i > run) {
        const m = /^\s*hero\.(step|rest)\s*\(\s*[^)\s][^)]*\)\s*;/.exec(code[i]);
        if (m && !ran.has(i + 1) && where(i + 1)) zero[m[1] as "step" | "rest"].push(i + 1);
      }
      for (const ch of code[i]) {
        if (ch === "{") depth++;
        else if (ch === "}") depth--;
      }
    }
    const list = (ls: number[]) => ls.slice(0, 4).map((l) => where(l).replace("번째 줄", "")).join("·") + "번째 줄";
    if (zero.step.length) out.push({ text: `${list(zero.step)}의 걷기는 한 칸도 걷지 못했어요 · 칸 수 값을 확인해 보세요`, line: zero.step[0] });
    if (zero.rest.length) out.push({ text: `${list(zero.rest)}의 쉬기는 한 턴도 쉬지 않았어요 · 쉬는 값을 확인해 보세요`, line: zero.rest[0] });
  }
  return out;
}

function unrunNotes(source: string, turns: FailSource["turnList"], where: (full: number) => string): string[] {
  return unrunFindings(source, turns, where).map((f) => f.text);
}

/**
 * 실행되지 않은 줄 안내(`unrunNotes`)가 맨 앞에서 말하는 줄(전체 소스 줄 1부터). 말할 것이 없으면 null.
 * 벽에 막힌 일이 없을 때 카드의 첫 말이 이것이라, 힌트 1단이 같은 줄을 짚는다(#202 3: 1-3 의 「1·3번째 줄은 한 칸도 못 걸었어요」).
 */
export function unrunLine(source: string, turns: FailSource["turnList"], where: (full: number) => string): number | null {
  return unrunFindings(source, turns, where)[0]?.line ?? null;
}

/** 보이는 코드에 움직이는 명령(`hero.step` 등)이 한 줄이라도 있는가. */
function hasHeroAction(source: string, where: (full: number) => string): boolean {
  return codeLines(source).some((l, i) => HERO_ACTION.test(l) && where(i + 1) !== "");
}

// ── 턴 한도: 턴을 어디에 썼나 ─────────────────────────────────────────────

type Use = "걷기" | "쉬기" | "돌기" | "막힘";
function useOf(t: Turn): Use | null {
  if (isBlocked(t)) return "막힘";
  if (t.action === "rest") return "쉬기";
  if (t.action?.startsWith("turn") || t.changes.some((c) => c.type === "turn")) return "돌기";
  if (t.action === "step" || t.changes.some((c) => c.type === "move")) return "걷기";
  return t.action === undefined && t.changes.length === 0 ? "쉬기" : null;
}

/**
 * 끝에서 같은 걸음(칸·방향·줄이 같은 턴들)이 한 바퀴씩 되풀이되고 있는가. 세 번 이상 되풀이됐을 때만 말한다.
 * 끝을 가장 길게 덮는 한 바퀴를 고른다(같으면 가장 짧은 것): 한 바퀴 끝의 같은 턴 셋(`rest(3)`·같은 칸 연속 막힘)이
 * 바깥 한 바퀴(11턴×5)를 1턴 되풀이로 가리지 않게 한다. 한 바퀴에 든 줄과 막혀서 선 칸 수, 막힌 뒤 몸을 돌린 줄도 함께 준다.
 */
export function endingCycle(turns: FailSource["turnList"]): { period: number; times: number; lines: number[]; blockedSpots: number; turnLines: number[] } | null {
  const sig = turns.map((t) => `${t.hero?.x},${t.hero?.y},${t.hero?.dir ?? ""},${t.line},${isBlocked(t) ? "b" : ""}`); // 벽에 닿아 선 걸음은 막혀서 선 걸음과 다른 걸음이다
  const n = sig.length;
  let best: { p: number; times: number; covered: number } | null = null;
  for (let p = 1; p * 3 <= n + 2; p++) {
    let len = 0;
    while (n - 1 - len - p >= 0 && sig[n - 1 - len] === sig[n - 1 - len - p]) len++;
    const times = Math.floor(len / p) + 1;
    if (times < 3) continue;
    const covered = len + p; // 끝에서부터 이 한 바퀴로 되풀이되는 턴 수
    if (!best || covered > best.covered) best = { p, times, covered };
  }
  if (!best) return null;
  const { p, times } = best;
  const loop = turns.slice(n - p);
  const lines = [...new Set(loop.map((t) => t.line))].sort((a, b) => a - b);
  const blocked = loop.filter(isBlocked);
  const spots = new Set(blocked.map((t) => `${t.hero?.x},${t.hero?.y}`)).size;
  const turnLines = [...new Set(loop.filter((t, i) => t.changes.some((c) => c.type === "turn") && (loop[i - 1] ?? turns[n - p - 1])?.changes.some((c) => c.type === "blocked")).map((t) => t.line))].sort((a, b) => a - b);
  return { period: p, times, lines, blockedSpots: spots, turnLines };
}

/** 끝의 되풀이 안에서 막힌 걸음이 닫힌 문 앞이면 그 문(없으면 null). 벽에 막힌 되풀이와 가른다. */
function doorOfCycle(loop: Turn[], world: WorldRules | undefined): { id: string; open: number; closed: number } | null {
  const blocked = loop.filter(isBlocked);
  if (blocked.length === 0 || !world?.doors?.length) return null;
  let found: { id: string; open: number; closed: number } | null = null;
  for (const t of blocked) {
    const to = t.changes.find((c) => c.type === "blocked")?.to as Cell | undefined;
    const i = world.doors.findIndex((d) => !!to && d.x === to.x && d.y === to.y);
    if (i < 0) return null; // 벽에 막힌 걸음이 섞였다
    const d = world.doors[i];
    if (found && found.id !== (d.id ?? `d${i + 1}`)) return null;
    found = { id: d.id ?? `d${i + 1}`, open: d.open, closed: d.closed };
  }
  return found;
}

/** 끝의 되풀이를 한 문장으로(없거나 제자리 쉬기뿐이거나 줄이 안 보이면 null). */
function cycleSentence(turns: FailSource["turnList"], where: (full: number) => string, world?: WorldRules): string | null {
  const cycle = endingCycle(turns);
  if (!cycle) return null;
  const loop = turns.slice(turns.length - cycle.period);
  if (new Set(loop.map((t) => `${t.hero?.x},${t.hero?.y}`)).size < 2 && cycle.blockedSpots === 0) return null; // 제자리 쉬기·돌기는 맴돈 것이 아니다
  const shown = cycle.lines.map(where).filter(Boolean);
  if (shown.length === 0) return null;
  let said = `끝에서 같은 걸음 ${cycle.period}턴이 ${cycle.times}번 되풀이됐어요 · 되풀이하는 줄은 ${shown.map((x) => x.replace("번째 줄", "")).join("·")}번째 줄이에요`;
  const turnAt = cycle.turnLines.map(where).filter(Boolean);
  const door = doorOfCycle(loop, world);
  if (door) said += ` · 되풀이마다 닫힌 문 앞에서 막혀요 · 문은 ${door.open}턴 열리고 ${door.closed}턴 닫혀요 · 문이 열려 있을 때 지나가도록 쉬는 때를 맞춰 보세요`;
  else if (cycle.blockedSpots > 0) said += ` · 되풀이마다 같은 ${cycle.blockedSpots}곳에서 막혀요 · ${turnAt.length ? `막혔을 때 몸을 돌리는 줄(${turnAt.join("·")})을 보세요` : "막혔을 때 어떻게 움직이는지 보세요"}`;
  else said += " · 같은 길을 맴돌고 있지 않은지, 그 줄들의 조건을 보세요";
  return said;
}

/**
 * 막다른 곳(이웃 길이 하나뿐인 칸, 시작·출구·보물 칸은 뺀다)에 들어간 횟수와 자리(#199 6).
 * 자리는 지도에서 왼쪽 위를 1열 1행으로 센 칸이다. `where` 를 주면 자리마다 그 갈래로 들어가게 한 줄(갈림길 칸에서 갈래 쪽으로 떠난 걸음의 줄)을 괄호로 더한다(#210 6).
 * 줄은 사실만 말한다 — 어느 갈래가 맞는지·꺾는 법은 말하지 않는다. 지도가 없거나 한 번도 안 들어갔으면 null.
 */
export function deadEndNote(turns: FailSource["turnList"], world: WorldRules | undefined, where?: (full: number) => string): string | null {
  const map = world?.map;
  if (!map) return null;
  const open = (x: number, y: number): boolean => !!map[y] && x >= 0 && x < map[y].length && !"#P".includes(map[y][x]);
  const exits = (x: number, y: number): number => [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => open(x + dx, y + dy)).length;
  const tip = (x: number, y: number): boolean => open(x, y) && !"SET".includes(map[y][x]) && exits(x, y) === 1;
  const fork = (c: Cell): boolean => exits(c.x, c.y) >= 3 || map[c.y]?.[c.x] === "S";
  /** 막다른 칸에 닿은 걸음(`i`)에서 거슬러 올라가, 갈림길 칸을 떠나 이 갈래로 들어선 걸음의 줄 */
  const enteringLine = (i: number): number | null => {
    let at = i;
    for (;;) {
      const mv = turns[at].changes.find((c) => c.type === "move") as { from?: Cell } | undefined;
      if (!mv?.from) return null;
      if (fork(mv.from)) return turns[at].line;
      let prev = at - 1;
      while (prev >= 0 && !turns[prev].changes.some((c) => c.type === "move")) prev--;
      if (prev < 0) return turns[at].line;
      at = prev;
    }
  };
  const spots = new Map<string, { count: number; lines: Set<number> }>();
  let total = 0;
  let prev = "";
  turns.forEach((t, i) => {
    if (!t.hero) return;
    const key = `${t.hero.x},${t.hero.y}`;
    if (key !== prev && tip(t.hero.x, t.hero.y)) {
      total++;
      const spot = spots.get(key) ?? { count: 0, lines: new Set<number>() };
      spot.count++;
      const line = where ? enteringLine(i) : null;
      if (line !== null) spot.lines.add(line);
      spots.set(key, spot);
    }
    prev = key;
  });
  if (total === 0) return null;
  const places = [...spots.entries()].sort((a, b) => b[1].count - a[1].count).slice(0, 3).map(([k, v]) => {
    const [x, y] = k.split(",").map(Number);
    const lines = where ? [...v.lines].map(where).filter(Boolean) : [];
    return `${x + 1}열 ${y + 1}행${v.count > 1 ? ` ${v.count}번` : ""}${lines.length ? `(${lines.join(", ")})` : ""}`;
  });
  return `막다른 길에 ${total}번 들어갔어요 · ${places.join(" · ")}${spots.size > places.length ? " 외" : ""}`;
}

function limitNotes(limit: string, turns: FailSource["turnList"], where: (full: number) => string, world?: WorldRules): string[] {
  const head = `턴 한도(${limit}) 안에 출구에 못 닿았어요`;
  const cycleLine = cycleSentence(turns, where, world);
  const counts = new Map<Use, number>();
  const byLine = new Map<number, number>();
  for (const t of turns) {
    const u = useOf(t);
    if (u) counts.set(u, (counts.get(u) ?? 0) + 1);
    if (t.line > 0) byLine.set(t.line, (byLine.get(t.line) ?? 0) + 1);
  }
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  if (total === 0) return [cycleLine ? head : `${head} · 같은 걸음을 되풀이하고 있지 않은지 보세요`, ...(cycleLine ? [cycleLine] : [])];
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const [kind, n] = sorted[0];
  const advice = n * 2 < total ? "" : kind === "쉬기" ? "쉬는 턴이 대부분이에요 · 쉬는 값이 알맞은지, 쉬지 않아도 되는 곳은 아닌지 보세요" : kind === "막힘" ? "막혀서 쓴 턴이 대부분이에요 · 막힌 줄부터 고쳐 보세요" : kind === "돌기" ? "돌기에 쓴 턴이 많아요 · 같은 곳을 맴돌고 있지 않은지 보세요" : "";
  // 되풀이를 확인했으면 물음 대신 사실로 말한다(몇 턴짜리가 몇 번 · 어느 줄 · 어디서 막히나)
  const out = [kind === "걷기" || n * 2 < total ? (cycleLine ? head : `${head} · 같은 걸음을 되풀이하고 있지 않은지 보세요`) : head];
  if (cycleLine) out.push(cycleLine);
  out.push(`턴을 쓴 곳 · ${sorted.slice(0, 3).map(([k, c]) => `${k} ${c}턴`).join(" · ")}`);
  const top = [...byLine.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).find(([line]) => where(line));
  // 되풀이 문장이 이미 그 한 줄을 짚었으면(한 줄이 같은 곳에서 막혀 되풀이) 가장 많이 쓴 곳·막힘 충고는 같은 말이다
  const cycle = cycleLine ? endingCycle(turns) : null;
  const saidOne = !!cycle && cycle.lines.length === 1 && cycle.blockedSpots > 0;
  if (top && !(saidOne && cycle.lines[0] === top[0])) out.push(`가장 턴을 많이 쓴 곳은 ${where(top[0])}(${top[1]}턴)`);
  const dead = deadEndNote(turns, world, where);
  if (dead) out.push(dead);
  if (advice && !(saidOne && kind === "막힘")) out.push(advice);
  return out;
}

const hasHangul = /[가-힣]/;

/** 예외 이름 → 학생 말(영어 예외 이름은 괄호로 남겨 검색할 수 있게 한다). */
const EXCEPTION_KO: Record<string, string> = {
  NullPointerException: "비어 있는 값(null)을 쓰려고 해서 코드가 멈췄어요",
  ArrayIndexOutOfBoundsException: "배열에 없는 칸을 읽거나 쓰려고 해서 코드가 멈췄어요",
  IndexOutOfBoundsException: "목록에 없는 칸을 읽거나 쓰려고 해서 코드가 멈췄어요",
  StringIndexOutOfBoundsException: "글자 수보다 먼 칸을 읽으려고 해서 코드가 멈췄어요",
  NegativeArraySizeException: "배열 크기를 0 보다 작게 만들려고 해서 코드가 멈췄어요",
  ArithmeticException: "0 으로 나눠서 코드가 멈췄어요",
  ClassCastException: "맞지 않는 종류로 바꾸려고 해서 코드가 멈췄어요",
  NumberFormatException: "숫자가 아닌 글을 숫자로 바꾸려고 해서 코드가 멈췄어요",
  ConcurrentModificationException: "목록을 도는 중에 그 목록을 고쳐서 코드가 멈췄어요",
  NoSuchElementException: "꺼낼 값이 없는데 꺼내려고 해서 코드가 멈췄어요",
  UnsupportedOperationException: "바꿀 수 없는 목록·값을 바꾸려고 해서 코드가 멈췄어요",
  IllegalArgumentException: "맞지 않는 값을 넘겨서 코드가 멈췄어요",
  IllegalStateException: "지금은 할 수 없는 일을 시켜서 코드가 멈췄어요",
  StackOverflowError: "메서드가 끝없이 자기 자신을 불러서 코드가 멈췄어요",
  OutOfMemoryError: "메모리를 너무 많이 써서 코드가 멈췄어요",
};

/**
 * 엔진이 적은 예외 이유(`NullPointerException` · `ArithmeticException: / by zero` · `IllegalArgumentException: <한국어 이유>`)를 학생 말 한 문장으로.
 * 영어 자세한 글(JVM 의 `Cannot invoke …`)은 버리고, 엔진이 한국어로 쓴 이유만 뒤에 붙인다.
 */
export function exceptionSentence(message: string | null): string {
  const m = /^([A-Za-z0-9_.$]+)(?::\s*([\s\S]*))?$/.exec((message ?? "").trim());
  const name = m ? m[1].slice(m[1].lastIndexOf(".") + 1) : "";
  const detail = m?.[2]?.trim() ?? "";
  if (!name) return hasHangul.test(message ?? "") ? `코드에서 예외가 나서 멈췄어요 · ${message}` : "코드에서 예외가 나서 멈췄어요";
  const base = EXCEPTION_KO[name] ?? `코드에서 ${name} 예외가 나서 멈췄어요`;
  return `${base} (${name})${hasHangul.test(detail) ? ` · ${detail}` : ""}`;
}

/** 소스 줄에서 `//` 뒤를 뺀 글(주석 줄이 걸리지 않게). */
const codeOf = (line: string): string => line.replace(/\/\/.*$/, "");

/** 주석 글 안의 명령 모양: `hero.step(3)` 같은 모험가 호출, 또는 `이름(…);` 꼴. */
const COMMAND_SHAPE = /\bhero\s*\.\s*[A-Za-z]\w*\s*\([^()]*\)\s*;?|\b[A-Za-z_]\w*\s*\([^()]*\)\s*;/;

/**
 * `//` 뒤에 친 명령(#208 2): 주석 줄 끝에 이어 친 코드는 주석이 되어 실행되지 않는데, 카드는 「코드가 끝났다 · 마지막으로 실행한 줄」뿐이라 학생이 이유를 몰랐다.
 * 틀(startCode)에 원래 있던 주석 줄은 건너뛴다(틀의 설명 글에 `hero.step()` 이 나올 수 있다). 편집기에 안 보이는 줄도 건너뛴다.
 */
function commentedCodeNotes(source: string, startCode: string | undefined, where: (full: number) => string): string[] {
  // 문자열 안의 `//` 는 주석이 아니다: 문자열을 같은 길이의 빈칸으로 바꿔 `//` 자리를 찾는다
  const commentAt = (raw: string): number => raw.replace(/"(?:[^"\\]|\\.)*"/g, (m) => " ".repeat(m.length)).indexOf("//");
  const frame = (startCode ?? "").split("\n");
  const original = new Set(frame.map((l) => l.trim()));
  // 틀의 「코드 + // 설명」 줄은 앞 코드를 고쳐도 `//` 뒤 설명 글이 그대로면 틀의 글이다(줄 전체 비교만 하면 고친 줄의 설명 글을 주석이 된 명령으로 짚는다, #210 2)
  const frameComments = new Set(frame.flatMap((l) => (commentAt(l) >= 0 ? [l.slice(commentAt(l)).trim()] : [])));
  const out: string[] = [];
  source.split("\n").forEach((raw, i) => {
    if (out.length >= 2 || original.has(raw.trim()) || !where(i + 1)) return;
    const at = commentAt(raw);
    if (at < 0 || frameComments.has(raw.slice(at).trim())) return;
    const snippet = COMMAND_SHAPE.exec(raw.slice(at + 2))?.[0].trim();
    if (!snippet) return;
    out.push(`${where(i + 1)}의 ${snippet.length > 24 ? snippet.slice(0, 23) + "…" : snippet} 는 // 뒤라 주석이 되어 실행되지 않았어요 · 코드는 // 앞이나 다음 줄에 쓰세요`);
  });
  return out;
}

/** 값을 안 넣어 null 인 이름: `Type name;`(초기값 없는 참조형 선언)이나 `name = null` 로 둔 것. 이름 → 선언 줄(1부터). */
function nullNames(lines: string[]): Map<string, number> {
  const out = new Map<string, number>();
  lines.forEach((raw, i) => {
    const code = codeOf(raw);
    const bare = /^\s*(?:(?:private|public|protected|static|final|volatile)\s+)*(?:[A-Z][\w.]*(?:<[^;=]*>)?(?:\[\])*|(?:int|long|double|float|short|byte|char|boolean)(?:\[\])+)\s+([\p{L}_$][\p{L}\p{N}_$]*)\s*;/u.exec(code);
    if (bare) out.set(bare[1], i + 1);
    for (const m of code.matchAll(/(?<![\p{L}\p{N}_$])([\p{L}_$][\p{L}\p{N}_$]*)\s*=\s*null\b/gu)) out.set(m[1], i + 1);
  });
  return out;
}

/** 예외 종류별로 그 예외를 낼 만한 줄(전체 소스 줄 번호)을 소스 글에서 찾는다. 예외가 난 줄을 엔진이 적지 않아 글에서 짐작한다. */
function suspectLines(name: string, source: string | undefined): number[] {
  if (!source) return [];
  const lines = source.split("\n");
  const NUMBER = /\b(?:Integer|Long|Double|Float|Short|Byte)\.(?:parse\w+|valueOf)\s*\(/;
  const pattern =
    name === "NullPointerException" ? /\.get\((?:[^()]|\([^()]*\))*\)\s*\./
    : name === "ArrayIndexOutOfBoundsException" ? /[\p{L}\p{N}_$)\]]\s*\[\s*[^\]\s][^\]]*\]/u
    : name === "IndexOutOfBoundsException" || name === "StringIndexOutOfBoundsException" ? /\.(get|charAt|substring|remove|set|add)\(/
    : name === "ArithmeticException" ? /[^/*\s]\s*[\/%]\s*[^/*\s]/
    : name === "NumberFormatException" ? NUMBER
    : name === "ClassCastException" ? /\(\s*[A-Z]\w*(?:<[^()]*>)?(?:\[\])*\s*\)\s*[\w(]/
    : name === "NegativeArraySizeException" ? /\bnew\s+\w+(?:<[^>]*>)?\s*\[\s*[^\]\s][^\]]*\]/
    : name === "NoSuchElementException" ? /\.(next|getFirst|getLast|firstElement|lastElement|element|pop|remove|orElseThrow|get)\(\s*\)/
    : name === "ConcurrentModificationException" || name === "UnsupportedOperationException" ? /\.(add|remove|set|put|clear|sort)\(/
    : null;
  const nulls = name === "NullPointerException" ? nullNames(lines) : new Map<string, number>();
  const nullUse = nulls.size ? new RegExp(`(?<![\\w.])(?:this\\.)?(?:\\w+\\.)?(?:${[...nulls.keys()].join("|")})\\s*(?:\\.|\\[)`) : null;
  if (!pattern && !nullUse) return [];
  const out: number[] = [];
  lines.forEach((raw, i) => {
    const code = codeOf(raw);
    if (/^\s*(\*|\/\*)/.test(code)) return;
    if (/\bnew\s+\w+(\[|<)/.test(code) && name === "ArrayIndexOutOfBoundsException") return;
    if ((pattern && pattern.test(code)) || (nullUse && nullUse.test(code))) out.push(i + 1);
  });
  return out;
}

/** 예외 종류별로 보라고 하는 말(뒤에 붙는다). */
const SPOT_HINT: Record<string, string> = {
  NullPointerException: " · 값을 넣기 전에 쓰고 있지 않은지(null 인지) 보세요",
  ArithmeticException: " · 나누는 값이 0 이 될 수 있는지 보세요",
  NumberFormatException: " · 숫자로 바꾸려는 글이 숫자 모양인지 보세요",
  ClassCastException: " · 바꾸려는 종류가 맞는지 보세요",
  NegativeArraySizeException: " · 배열 크기가 0 보다 작아지지 않는지 보세요",
  NoSuchElementException: " · 꺼내기 전에 값이 있는지 보세요",
  ConcurrentModificationException: " · 목록을 도는 동안 그 목록을 고치고 있지 않은지 보세요",
  UnsupportedOperationException: " · 고칠 수 없는 목록을 고치고 있지 않은지 보세요",
};

/** 런타임 예외로 끝난 실행의 실마리: 한국어 문장 · 예외를 낼 만한 줄 · 그 앞에 마지막으로 실행한 줄(없으면 첫 명령 줄). */
function exceptionNotes(end: FailSource, where: (full: number) => string, source: string | undefined): string[] {
  const name = /^([A-Za-z0-9_.$]+)/.exec((end.message ?? "").trim())?.[1] ?? "";
  const kind = name.slice(name.lastIndexOf(".") + 1);
  const out = [exceptionSentence(end.message)];
  // 엔진이 예외가 난 줄을 적었으면 그 줄을 그대로 짚는다(마지막으로 실행한 줄이 아니다)
  const at = end.line !== undefined && end.line > 0 ? where(end.line) : "";
  if (at) {
    out.push(`예외가 난 곳은 ${at}이에요${SPOT_HINT[kind] ?? ""}`);
    return out;
  }
  const spots = suspectLines(kind, source).map(where).filter(Boolean);
  if (spots.length) out.push(`예외가 난 곳은 ${spots.slice(0, 3).join(", ")} 근처예요${SPOT_HINT[kind] ?? " · 칸 번호가 크기 안인지 보세요"}`);
  const last = end.turnList.length ? where(end.turnList[end.turnList.length - 1].line) : "";
  if (!end.turnList.length) {
    // 첫 명령 전: 보이는 코드의 첫 명령 줄을 말한다(그 줄이 실행되기 전에 난 것이다)
    const first = source ? codeLines(source).findIndex((l, i) => HERO_ACTION.test(l) && where(i + 1) !== "") : -1;
    out.push(first >= 0 ? `모험가가 움직이기 전, 첫 명령(${where(first + 1)})을 부르기 전에 났어요 · 그 앞 줄들을 보세요` : "모험가가 움직이기 전, 첫 명령을 부르기 전에 났어요");
  } else if (last) out.push(`마지막으로 실행한 줄은 ${last}이에요 · 예외는 그 뒤에서 났어요`);
  return out;
}

/** 실행기가 끝내 못 돌아 던진 오류(wasm 트랩·JS 오류)를 학생 말 한 문장으로. 영어 원문은 화면 글에 남기지 않는다. */
export function runErrorSentence(raw: string, status?: number): string {
  const msg = raw.trim();
  // 서버 실행기에 닿지 못한 일은 코드 탓이 아니다: 코드를 고치라고 하지 않는다
  if (/failed to fetch|networkerror|network error|load failed|fetch failed|network request failed|err_internet_disconnected|err_connection/i.test(msg)) return "연결이 끊겼어요 · 코드 탓이 아니에요 · 연결을 확인하고 다시 실행해 보세요";
  if ((status !== undefined && status >= 500) || /^요청 실패\(5\d\d\)$/.test(msg)) return "서버가 실행을 끝내지 못했어요 · 코드 탓이 아니에요 · 잠시 뒤 다시 실행해 보세요";
  if (/divide by zero/i.test(msg)) return "0 으로 나눠서 코드가 멈췄어요 · 나누는 값이 0 이 될 수 있는지 보세요";
  if (/call stack|stack overflow/i.test(msg)) return "메서드가 끝없이 자기 자신을 불러서 코드가 멈췄어요 · 끝내는 조건이 있는지 보세요";
  if (/out of bounds|index out of range/i.test(msg)) return "배열·목록에 없는 칸을 읽거나 써서 코드가 멈췄어요 · 칸 번호가 크기 안인지 보세요";
  if (/out of memory|allocation|memory/i.test(msg)) return "메모리를 너무 많이 써서 코드가 멈췄어요";
  if (/null|undefined/i.test(msg)) return "비어 있는 값(null)을 써서 코드가 멈췄어요 · 값을 넣기 전에 쓰고 있지 않은지 보세요";
  if (hasHangul.test(msg)) return `코드를 실행하다 멈췄어요 · ${msg}`;
  return "코드를 실행하다 멈췄어요 · 코드를 고치고 다시 실행해 보세요";
}

/**
 * 10층 공방 문 앞에서 외친 주문이 문을 못 연 일(#199 5): 몇 번인지와 마지막 줄, 주문 이름을 알 수 있는 길(주문서·보스가 외친 주문).
 * 닫힌 문 앞까지 갔는데 주문을 한 번도 안 외쳤으면(#200 2) 그 문을 여는 길(hero.cast·주문서)을 말한다.
 * 외친 주문이 하나도 없고 문 앞에 간 적도 없거나 문을 모두 열었으면 null.
 */
const DIR_STEP: Record<string, [number, number]> = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };

function spellNote(turns: FailSource["turnList"], world: WorldRules | undefined, where: (full: number) => string): string | null {
  if (!world?.gates?.length) return null;
  // 엔진은 앞 칸이 닫힌 공방 문이 아니면 아무 변화 없이 한 턴만 쓴다(Simulation `cast`): 그런 외침은 「맞지 않는 주문」이 아니다.
  // 앞 칸이 아직 안 열린 공방 문인데 문이 안 열린 외침만 센다(제자리에서 외치니 이 턴 뒤의 칸·방향이 외칠 때의 것이다).
  const opened = new Set<string>();
  let faced = false;
  const wrong = turns.filter((t) => {
    const opens = t.changes.filter((c) => c.type === "gate" && (c as { state?: string }).state === "open");
    for (const c of opens) opened.add(String(c.id));
    const d = t.hero?.dir ? DIR_STEP[t.hero.dir] : undefined;
    if (!t.hero || !d) return false;
    const gate = world.gates?.find((g) => g.x === t.hero!.x + d[0] && g.y === t.hero!.y + d[1]);
    const closed = !!gate && !opened.has(gate.name);
    if (closed) faced = true;
    return t.action === "cast" && opens.length === 0 && closed;
  });
  if (wrong.length === 0) {
    if (!faced || opened.size >= world.gates.length) return null;
    return "닫힌 공방 문 앞까지 갔지만 그 문 앞에서 주문을 외친 적이 없어요 · 공방 문은 hero.cast(주문) 으로 열어요 · 어느 주문이 어느 문을 여는지는 hero.getSpellBook() 에 있어요(hero.getSpell() 은 보스가 외친 주문의 이름이고 문 이름이 아니에요)";
  }
  const at = where(wrong[wrong.length - 1].line);
  const times = wrong.length > 1 ? ` · 문이 안 열린 외침이 ${wrong.length}번이에요` : "";
  return `문 앞에서 맞지 않는 주문을 외웠어요${at ? ` · 마지막은 ${at}이에요` : ""}${times} · 문마다 여는 주문이 달라요 · hero.getSpellBook() 에서 그 문 이름에 이어진 주문을 찾아 보세요(hero.getSpell() 은 보스가 외친 주문의 이름이고 문 이름이 아니에요)`;
}

/** `toLine`: 전체 소스 줄 → 편집기 줄(보이는 범위 밖이면 0 이하). `source`: 학생 파일 전체 글(코드 모양을 기록과 맞대어 본다). `sharedWithBase`: 같은 코드가 기본 판은 지나갔고 이 판(놓친 판)만 못 지났다. */
export function failNotes(end: FailSource, toLine: (fullLine: number) => number, world?: WorldRules, source?: string, sharedWithBase = false): string[] {
  const where = (full: number): string => {
    const n = toLine(full);
    return n > 0 ? `${n}번째 줄` : "";
  };
  if (end.reason === "timeout") {
    const msg = end.message ?? "";
    const limit = /턴 한도 (\d+)/.exec(msg)?.[1];
    if (limit) {
      const spell = spellNote(end.turnList, world, where);
      return [...(spell ? [spell] : []), ...limitNotes(limit, end.turnList, where, world)];
    }
    return ["코드가 끝나지 않았어요 · while (true) { } 처럼 끝나지 않는 반복이 있는지 보세요"];
  }
  if (end.reason === "exception") return exceptionNotes(end, where, source);
  if (end.reason !== "failed") return [];

  const out: string[] = [];
  const turns = end.turnList;
  const unrun = source ? unrunNotes(source, turns, where) : [];
  // 코드가 끝나서 못 닿은 것이라, `//` 뒤에 친 코드가 있으면 그 까닭을 맨 앞에서 말한다
  const commented = source ? commentedCodeNotes(source, (world as { startCode?: string } | undefined)?.startCode, where) : [];
  if (turns.length === 0) {
    const none = source && !hasHeroAction(source, where) ? ["코드에 hero.step 같은 명령이 한 줄도 없어요 · 모험가를 움직이는 명령을 부르는 줄이 있는지 보세요"] : [];
    return [...commented, ...unrun, ...none, "모험가가 한 번도 움직이지 않았어요 · hero.step() 같은 명령이 실행됐는지 보세요"];
  }

  // 끝낸 원인(몬스터·함정·문에 걸림)은 마지막 턴의 충돌 기록으로 가른다. 있으면 그것을 앞세우고, 벽 막힘은 지나간 일로 뒤에 붙인다
  if (turns[turns.length - 1].changes.some((c) => c.type === "collision")) {
    if (/몬스터/.test(end.message ?? "")) out.push("몬스터가 오가는 길이에요 · 부딪히기 전에 잠깐 기다리면 지나가요");
    const hit = collisionNote(turns, world, where, source, sharedWithBase);
    if (hit) out.push(...hit);
    const passed = passedNote(turns, world);
    if (passed) out.push(passed);
    out.push(...bumpNotes(turns, world, where, false));
    return out;
  }
  out.push(...commented);
  const spell = spellNote(turns, world, where);
  if (spell) out.push(spell);
  out.push(...bumpNotes(turns, world, where, true));
  out.push(...unrun);
  const passed = passedNote(turns, world);
  if (passed) out.push(passed);
  const lastTurn = turns[turns.length - 1];
  const lastLine = where(lastTurn.line);
  // 끝 걸음이 벽에 막혔고 그 줄이 「마지막으로 막힌 곳」으로 이미 말한 줄이면 같은 줄을 또 말하지 않는다
  const told = isBlocked(lastTurn) && lastTurn.line === turns[stuckStart(turns)]?.line;
  if (lastLine && !told) {
    const keys = /열쇠/.test(end.message ?? "");
    // 끝 걸음이 막혀 있으면 막힌 일이 까닭이고, 막히지 않고 끝났으면(앞서 막힌 일이 있었어도) 더 가야 하는 것이다
    const more = isBlocked(turns[turns.length - 1]) ? "" : keys && !turns.some(isBlocked) ? " · 열쇠는 정해진 순서대로만 주워져요 · 주운 순서를 확인해 보세요" : " · 출구까지 더 가야 해요";
    out.push(`마지막으로 실행한 줄은 ${lastLine}이에요${more}`);
  }
  return out;
}

/** 1층(보스방 빼고)인가: 5학년이 처음 읽는 단계라 실마리를 짧고 쉬운 말로 줄인다. 단계 id `level-NNN`, 한 층 스무 단계. */
export function isFirstFloor(levelId: string): boolean {
  const n = Number(/^level-(\d+)$/.exec(levelId)?.[1]);
  return Number.isFinite(n) && n >= 1 && n <= 19;
}

/** 1층 실마리 한 줄의 글자 수 한도(카드 한 줄이 스무 자 안팎이라 두 줄 안쪽). */
export const EASY_MAX_CHARS = 40;

/** 1층에서 못 푼 까닭 한 줄을 쉬운 말로: 아는 모양은 문장째 바꾸고(낱말만 바꾸면 조사가 깨진다), 모르는 긴 줄은 앞과 끝 덩이만 남긴다. */
const EASY_SENTENCES: [RegExp, string][] = [
  // 벽에 막힌 까닭
  [/^막히기 전에 마지막으로 걸어간 곳은 (.+?) · 길은 그 줄이 걷던 방향으로 벽까지 (\d+)칸 더 이어져 있어요 · .*$/, "$1에서 $2칸 더 걸을 수 있었어요 · 몇 칸 걸을지 다시 세어 보세요"],
  [/^막히기 전에 마지막으로 걸어간 곳은 .+? · 거기까지 걸은 칸 수는 맞아요 · .*몸을 돌린 줄\((.+?)\)의 방향을 보세요$/, "$1에서 돌아선 쪽이 길과 맞는지 보세요"],
  [/^막히기 전에 마지막으로 걸어간 곳은 .+? · 거기까지 걸은 칸 수는 맞아요 · .*몸을 돌리는 줄이 없어요 · .*$/, "걷던 쪽 앞이 벽이에요 · 돌아서는 줄이 있는지 보세요"],
  [/^막히기 전에 마지막으로 걸어간 곳은 (.+?) · 거기서 몇 칸을 걸었는지, .*$/, "$1에서 몇 칸 걸었는지, 길 쪽을 보고 있는지 보세요"],
  [/^막히기 전에 마지막으로 걸어간 곳은 .+? · (.+?)에서 간 쪽 길이 출구와 이어지지 않아요 · .*$/, "$1에서 간 쪽 길은 출구와 안 이어져요 · 갈림길로 돌아가 보세요"],
  [/걸으려던 칸 수가 알맞은지 보세요$/, "몇 칸 걸을지 다시 세어 보세요"],
  [/^그 방향 앞은 벽이에요 · 길이 이어진 쪽을 보고 있는지 보세요$/, "앞이 벽이에요 · 길이 있는 쪽을 보고 있는지 보세요"],
  [/^헛걸음도 칸 수에 세어져요 · (.+?)이 실제로 걸은 칸은 (\d+)칸이에요.* · .*$/, "$1은 $2칸만 걸었어요 · 닫힌 문 앞에서 쉬어 갈지 정해 보세요"],
  // `//` 뒤에 이어 친 명령: 1층 한 줄 한도 안에 든다(#210 3)
  [/^(\d+번째 줄)의 .+ 는 \/\/ 뒤라 주석이 되어 실행되지 않았어요 · .*$/, "$1은 // 뒤라 실행이 안 돼요 · // 앞이나 다음 줄에 쓰세요"],
  // 코드가 안 움직인 까닭
  [/^코드에 hero\.step 같은 명령이 한 줄도 없어요 · .*$/, "걷게 하는 줄이 한 줄도 없어요 · 모험가를 걷게 해 보세요"],
  [/^모험가가 한 번도 움직이지 않았어요 · .*$/, "모험가가 한 번도 안 움직였어요 · 걷는 줄이 실행됐는지 보세요"],
  [/^(.+?) (while|for|if) 안쪽이 한 번도 실행되지 않았어요 · .*$/, "$1 $2 안쪽이 한 번도 안 돌았어요 · 괄호 안의 조건을 보세요"],
  [/^(.+?)의 걷기는 한 칸도 걷지 못했어요 · .*$/, "$1은 한 칸도 못 걸었어요 · 몇 칸 걸을지 보세요"],
  [/^(.+?)의 쉬기는 한 턴도 쉬지 않았어요 · .*$/, "$1은 한 턴도 안 쉬었어요 · 쉬는 값을 보세요"],
  // 턴을 넘긴 까닭
  [/^턴 한도\((\d+)\) 안에 출구에 못 닿았어요(?: · .*)?$/, "정해진 턴($1) 안에 출구에 못 닿았어요"],
  [/^끝에서 같은 걸음 \d+턴이 \d+번 되풀이됐어요 · 되풀이하는 줄은 (.+?)이에요 · 되풀이마다 닫힌 문 앞에서 막혀요 · .*$/, "$1에서 닫힌 문 앞에 계속 막혀요 · 문이 열릴 때 가게 쉬어 보세요"],
  [/^끝에서 같은 걸음 \d+턴이 \d+번 되풀이됐어요 · 되풀이하는 줄은 (.+?)이에요 · 되풀이마다 같은 \d+곳에서 막혀요 · .*$/, "$1에서 같은 곳에 계속 막혀요 · 막힐 때 어떻게 움직일지 보세요"],
  [/^끝에서 같은 걸음 \d+턴이 \d+번 되풀이됐어요 · 되풀이하는 줄은 (.+?)이에요 · .*조건을 보세요$/, "$1이 같은 길을 맴돌아요 · 그 줄의 조건을 보세요"],
  [/^코드가 끝나지 않았어요 · .*$/, "코드가 끝나지 않았어요 · 끝나지 않는 반복이 있는지 보세요"],
  [/^턴을 쓴 곳 · .*$/, ""],
  // 예외
  [/^(.+?) \([A-Za-z.]+\)(?: · .*)?$/, "$1"],
  [/^예외가 난 곳은 (.+?) 근처예요 · (.*)$/, "$1 근처를 보세요 · $2"],
];

/** 문·함정·몬스터에 부딪힌 줄들(`2번째 줄 · 문이 닫히는 순간 …`)을 [무슨 일 · 어떻게 하면] 두 줄로. 그 모양이 아니면 null. */
function easyCollision(notes: string[]): string[] | null {
  const i = notes.findIndex((n) => /(문이 닫히는 순간|함정이 켜지는 순간|몬스터와 마주친 줄이에요|턴째에 (문이 닫혔어요|함정이 켜졌어요|몬스터와 마주쳤어요))/.test(n));
  if (i < 0) return null;
  const parts = notes[i].split(" · ");
  const at = /^\d+번째 줄$/.test(parts[0]) ? parts.shift() : "";
  const head = `${at ? `${at} · ` : ""}${parts.shift() ?? ""}`;
  // 고치는 말: 끝 덩이(「… 쉬어 가면 이 문을 지나가요」). 쉬는 줄을 짚은 앞 덩이가 있으면 「N번째 줄 쉬기를 …」로 한 줄에 담는다
  const fixAt = parts.map((p) => /(지나가요|비켜 가요|보세요)$/.test(p)).lastIndexOf(true);
  const fix = fixAt >= 0 ? parts[fixAt] : "";
  const restLine = /^쉬는 줄\((.+?)\)은 /.exec(parts[fixAt - 1] ?? "")?.[1];
  const easyFix = fix ? (restLine ? `${restLine} 쉬기를 ${fix.replace(/ 이 (문|함정|몬스터)[을를] (지나가요|비켜 가요)$/, " $2")}` : fix.replace(/^이 칸에 닿기 전 (?:어딘가|다른 곳)에서 /, "닿기 전에 ")) : "";
  const cycle = parts.find((p) => /(열리고|켜지고|돌아와요)/.test(p));
  return [head, easyFix || cycle || "문·함정·몬스터가 움직이는 때를 보고 쉬어 가 보세요"];
}

/** 쉬운 말로 줄인 한 줄: 아는 모양이면 문장째 바꾸고, 아니면 40자 안에 앞 덩이와 끝 덩이만 남긴다. */
function easySentence(note: string): string {
  for (const [re, to] of EASY_SENTENCES) if (re.test(note)) return note.replace(re, to);
  if (note.length <= EASY_MAX_CHARS) return note;
  const parts = note.split(" · ");
  return parts.length <= 2 ? note : `${parts[0]} · ${parts[parts.length - 1]}`;
}

/** 1층 실마리: 무슨 일이 났는지 한 줄 + 고칠 곳 한 줄, 두 줄까지만 남기고 쉬운 말로. 다른 층은 그대로. */
export function easyNotes(notes: string[], levelId: string): string[] {
  if (!isFirstFloor(levelId) || notes.length === 0) return notes;
  const hit = easyCollision(notes);
  if (hit) return hit;
  const easy = notes.map(easySentence).filter((n) => n !== "");
  const advice = easy.find((n) => /보세요|해 보세요$/.test(n)) ?? easy[easy.length - 1];
  return easy[0] === advice ? [advice] : [easy[0], advice];
}

/**
 * 가로 번호로 문·출구 칸을 말하는 한 줄(#202 2). `hero.getX()` 와 견줄 값을 학생이 화면에서 알 길이다:
 * 지도에는 칸 번호가 없어 3D 장면을 눈으로 세야 했다. 단계 JSON 이 `columnNote` 로 켠 단계(5-20)에서, 못 푼 판(실패·시간 초과)에만 붙는다.
 * 변형 판마다 문·출구 칸이 다르면 기본 판 값을 박게 이끄니(#204 1) 모든 판의 칸이 같을 때만 말한다. 모범 답의 식은 말하지 않고 칸의 번호만 말한다.
 */
export function cellColumnNotes(level: { columnNote?: boolean; api: string[]; map?: string[]; doors?: { x: number }[]; variants?: { map?: string[]; doors?: { x: number }[] }[] }, reason: string): string[] {
  if (!level.columnNote || !level.api.includes("hero.getX")) return [];
  if (reason !== "failed" && reason !== "timeout") return [];
  const columnsOf = (map?: string[], doors?: { x: number }[]) => ({
    doors: [...new Set((doors ?? []).map((d) => d.x))].sort((a, b) => a - b),
    exit: (map ?? []).map((row) => row.indexOf("E")).find((x) => x >= 0),
  });
  const base = columnsOf(level.map, level.doors);
  for (const v of level.variants ?? []) {
    const w = columnsOf(v.map ?? level.map, v.doors ?? level.doors);
    if (w.exit !== base.exit || w.doors.join() !== base.doors.join()) return [];
  }
  const parts = [...(base.doors.length ? [`문은 ${base.doors.join("·")}번 칸`] : []), ...(base.exit !== undefined ? [`출구는 ${base.exit}번 칸`] : [])];
  if (parts.length === 0) return [];
  return [`칸의 가로 번호(왼쪽이 0, hero.getX() 가 돌려주는 값)로 ${parts.join(", ")}이에요`];
}
