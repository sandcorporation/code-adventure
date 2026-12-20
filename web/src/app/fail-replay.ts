// 못 푼 판의 충돌 때를 되짚는다: 기록된 행동 순서를 시간만 바꿔(쉬는 턴을 더하거나 빼) 같은 세계에서 다시 돌려 보고, 그 칸을 무사히 지났을지 확인한다.
// 엔진(Simulation.java·World.java)과 같은 규칙으로만 센다. 기록을 그대로 돌렸을 때 기록과 같지 않으면(규칙을 다 모르는 단계) 아무것도 말하지 않는다.

export type Cell = { x: number; y: number };

/** 세계의 순환·순찰 규칙(단계 JSON 의 map·monsters·doors·traps). */
export interface WorldRules {
  map?: string[];
  monsters?: { id?: string; path: [number, number][]; mode?: string }[];
  doors?: { id?: string; x: number; y: number; open: number; closed: number; phase?: number }[];
  traps?: { id?: string; x: number; y: number; on: number; off: number; phase?: number }[];
  /** 열쇠 칸(8층·보스방). 지도 글자에는 없어, 출구 길에 더할 때 단계 JSON 의 이 칸들을 본다 */
  keys?: { x: number; y: number }[];
  /** 10층 공방 문 */
  gates?: { name: string; x: number; y: number }[];
}

/** Trace 의 한 턴(필요한 칸만). */
export interface RecordedTurn {
  n?: number;
  line: number;
  action?: string;
  hero?: Cell;
  changes: { type?: unknown; id?: unknown; from?: unknown; to?: unknown }[];
}

/** 학생 코드가 낸 한 번의 행동. rest 만 빼거나 더할 수 있다. */
export type Op = { kind: "step"; dx: number; dy: number; blocked: boolean } | { kind: "rest" } | { kind: "other" };

export const cycleOn = (c: { on: number; off: number; phase?: number }, t: number): boolean => {
  const period = c.on + c.off;
  return (((t + (c.phase ?? 0)) % period) + period) % period < c.on;
};
export const monsterAt = (m: { path: [number, number][]; mode?: string }, t: number): Cell => {
  const n = m.path.length;
  const k = n === 1 ? 0 : m.mode === "loop" ? t % n : t % (2 * (n - 1)) < n ? t % (2 * (n - 1)) : 2 * (n - 1) - (t % (2 * (n - 1)));
  return { x: m.path[k][0], y: m.path[k][1] };
};
export const same = (a: Cell, b: Cell): boolean => a.x === b.x && a.y === b.y;

export function opOf(t: RecordedTurn): Op {
  const step = t.changes.find((c) => c.type === "move" || c.type === "blocked");
  if (step) {
    const from = step.from as Cell | undefined;
    const to = step.to as Cell | undefined;
    if (from && to) return { kind: "step", dx: to.x - from.x, dy: to.y - from.y, blocked: step.type === "blocked" };
    return { kind: "other" };
  }
  if (t.changes.some((c) => c.type === "turn" || c.type === "key" || c.type === "gate" || c.type === "answer")) return { kind: "other" };
  if (t.action === undefined || t.action === "rest") return { kind: "rest" };
  return { kind: "other" };
}

export function startOf(turns: RecordedTurn[]): Cell | null {
  const first = turns[0];
  if (!first) return null;
  const mv = first.changes.find((c) => c.type === "move" || c.type === "blocked");
  return ((mv?.from as Cell | undefined) ?? first.hero) ?? null;
}

const idOf = <T extends { id?: string }>(list: T[] | undefined, i: number, prefix: string): string => list?.[i]?.id ?? `${prefix}${i + 1}`;

/** ops 를 처음부터 돌린다. 지도가 없으면 null. path[i] = i 번째 행동 뒤 영웅 칸, hit = 처음 부딪힌 것. */
export function replay(ops: Op[], start: Cell, world: WorldRules): { path: Cell[]; hit?: { id: string; at: Cell; t: number } } | null {
  const map = world.map;
  if (!map) return null;
  const wall = (p: Cell): boolean => p.y < 0 || p.y >= map.length || p.x < 0 || p.x >= (map[p.y]?.length ?? 0) || map[p.y][p.x] === "#" || map[p.y][p.x] === "P";
  let pos = start;
  const path: Cell[] = [];
  for (let t = 0; t < ops.length; t++) {
    const before = pos;
    const op = ops[t];
    if (op.kind === "step") {
      const next = { x: pos.x + op.dx, y: pos.y + op.dy };
      const closed = world.doors?.some((d) => d.x === next.x && d.y === next.y && !cycleOn({ on: d.open, off: d.closed, phase: d.phase }, t));
      if (!wall(next) && !closed) pos = next;
    }
    path.push(pos);
    let hit: { id: string; at: Cell; t: number } | undefined;
    world.monsters?.forEach((m, i) => {
      if (hit) return;
      const a = monsterAt(m, t);
      const b = monsterAt(m, t + 1);
      if (same(b, pos) || (same(a, pos) && same(b, before) && !same(pos, before))) hit = { id: idOf(world.monsters, i, "m"), at: pos, t };
    });
    world.doors?.forEach((d, i) => {
      if (!hit && !cycleOn({ on: d.open, off: d.closed, phase: d.phase }, t + 1) && d.x === pos.x && d.y === pos.y) hit = { id: idOf(world.doors, i, "d"), at: pos, t };
    });
    world.traps?.forEach((d, i) => {
      if (!hit && cycleOn({ on: d.on, off: d.off, phase: d.phase }, t + 1) && d.x === pos.x && d.y === pos.y) hit = { id: idOf(world.traps, i, "t"), at: pos, t };
    });
    if (hit) return { path, hit };
  }
  return { path };
}

/** 기록된 턴들이 이 규칙으로 그대로 다시 나오는가(영웅 칸과 마지막 충돌까지). 아니면 되짚기 결과를 믿을 수 없다. */
export function reproduces(turns: RecordedTurn[], world: WorldRules): boolean {
  const start = startOf(turns);
  if (!start || turns.some((t) => !t.hero)) return false;
  const r = replay(turns.map(opOf), start, world);
  if (!r || r.path.length !== turns.length) return false;
  if (!r.path.every((p, i) => same(p, turns[i].hero as Cell))) return false;
  const rec = turns[turns.length - 1].changes.find((c) => c.type === "collision");
  return rec ? r.hit?.id === String(rec.id ?? "") : r.hit === undefined;
}

const rests = (n: number): Op[] => Array.from({ length: n }, () => ({ kind: "rest" }));

/**
 * 들어선 턴(entry, 0부터)까지의 행동을 시간만 바꿔 다시 돌려, `spot` 에 처음 닿을 때까지 아무것에도 안 부딪히는 변형을 찾는다.
 * 기록된 행동만 돌린다(코드가 그 뒤에 무엇을 더 하는지는 모르니, 더 걷는다고 가정하지 않는다).
 */
export function passing(turns: RecordedTurn[], entry: number, spot: Cell, world: WorldRules) {
  const start = startOf(turns);
  if (!start) return null;
  const base = turns.slice(0, entry + 1).map(opOf);
  const reaches = (ops: Op[]): boolean => {
    const r = replay(ops, start, world);
    const i = r ? r.path.findIndex((p) => same(p, spot)) : -1;
    return !!r && i >= 0 && (!r.hit || r.hit.t > i);
  };
  const ok = reaches;
  /**
   * 들어선 턴 앞의 쉬는 턴을 줄(소스 줄)마다 이어진 한 덩이로 묶는다.
   * 같은 줄이 떨어진 덩이로 여럿(반복 안의 쉬기)이어도 덩이마다 쉬는 턴 수가 같으면 값 하나(반복마다 몇 턴)로 바꿀 수 있어 `loop` 로 싣는다.
   * 덩이마다 값이 다르면(같은 줄이 다르게 쉼) 값 하나로 바꿀 수 없어 뺀다.
   */
  const sites = (): { line: number; runs: { from: number; count: number }[]; count: number; loop: boolean }[] => {
    const runs: { line: number; from: number; count: number }[] = [];
    for (let i = 0; i < entry; i++) {
      if (base[i].kind !== "rest") continue;
      const last = runs[runs.length - 1];
      if (last && last.from + last.count === i && turns[i].line === last.line) last.count++;
      else runs.push({ line: turns[i].line, from: i, count: 1 });
    }
    const out: { line: number; runs: { from: number; count: number }[]; count: number; loop: boolean }[] = [];
    for (const r of runs) {
      if (r.line <= 0 || out.some((o) => o.line === r.line)) continue;
      const same = runs.filter((o) => o.line === r.line);
      if (same.some((o) => o.count !== r.count)) continue;
      out.push({ line: r.line, runs: same.map((o) => ({ from: o.from, count: o.count })), count: r.count, loop: same.length > 1 });
    }
    return out;
  };
  return {
    /**
     * 학생이 코드에서 바꿀 수 있는 값은 쉬기 줄의 턴 수다. 그 줄 하나의 쉬는 턴만 바꿔(나머지는 그대로) 다시 돌려
     * 칸에 닿을 때까지 아무것에도 안 부딪히는 가장 가까운 값을 줄이는 쪽(`below`)과 늘리는 쪽(`above`)에서 찾는다.
     * 칸에 가까운 줄부터. 못 찾으면 값이 null.
     */
    restSites(): { line: number; count: number; loop: boolean; below: number | null; above: number | null }[] {
      return sites().reverse().map((site) => {
        // 그 줄의 쉬는 덩이마다 n 턴으로 바꾼다(반복 안이면 도는 때마다)
        const withCount = (n: number): Op[] => {
          const ops: Op[] = [];
          for (let i = 0; i < base.length; i++) {
            const run = site.runs.find((r) => r.from === i);
            if (run) {
              ops.push(...rests(n));
              i += run.count - 1;
            } else ops.push(base[i]);
          }
          return ops;
        };
        let below: number | null = null;
        for (let n = site.count - 1; n >= 0 && below === null; n--) if (ok(withCount(n))) below = n;
        let above: number | null = null;
        for (let n = site.count + 1; n <= site.count + 60 && above === null; n++) if (ok(withCount(n))) above = n;
        return { line: site.line, count: site.count, loop: site.loop, below, above };
      });
    },
    /** 칸에 들어서기 전에 이미 쉰 턴이 있는가(줄이 안 보이거나 값을 하나로 못 바꿔도) */
    hasRests: (): boolean => base.slice(0, entry).some((o) => o.kind === "rest"),
    /** 칸에 들어선 뒤 `w` 턴(들어선 턴 포함)을 서 있어도 무사한가 */
    stays: (w: number): boolean => {
      const r = replay([...base, ...rests(w - 1)], start, world);
      return !!r && !r.hit && same(r.path[r.path.length - 1], spot);
    },
    /** 닿는 때를 가장 적게 미뤄(어디에 쉬는 턴을 더해서든) 무사한 턴 수, 못 찾으면 null */
    late(): number | null {
      for (let m = 1; m <= 60; m++) for (let p = 0; p <= entry; p++) if (ok([...base.slice(0, p), ...rests(m), ...base.slice(p)])) return m;
      return null;
    },
    /** 닿는 때를 가장 적게 앞당겨(쉬는 턴을 빼서) 무사한 턴 수, 못 찾으면 null */
    early(): number | null {
      const idx = base.map((o, i) => (o.kind === "rest" && i < entry ? i : -1)).filter((i) => i >= 0);
      for (let d = 1; d <= idx.length; d++) {
        for (const drop of combos(idx, d)) if (ok(base.filter((_, i) => !drop.includes(i)))) return d;
      }
      return null;
    },
  };
}

function combos(items: number[], size: number): number[][] {
  const out: number[][] = [];
  const pick = (from: number, cur: number[]) => {
    if (out.length > 600) return;
    if (cur.length === size) { out.push(cur); return; }
    for (let i = from; i < items.length; i++) pick(i + 1, [...cur, items[i]]);
  };
  pick(0, []);
  return out;
}
