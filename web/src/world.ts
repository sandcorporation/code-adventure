import type { Trace } from "./trace";

export interface Spot { x: number; y: number }
export interface Snap {
  monsters: Map<string, Spot>;
  doors: Map<string, "open" | "closed">;
  traps: Map<string, "on" | "off">;
  /** 열쇠 번호(`no`)마다 놓여 있나·주웠나 */
  keys: Map<string, "present" | "taken">;
  /** 공방 문 이름마다 열림·닫힘 */
  gates: Map<string, "open" | "closed">;
  /** 물음이 있는 판의 출구: 맞는 답 전에는 잠김 */
  exit: "open" | "locked";
}

export interface WorldOptions {
  /** 물음(`ask`)이 있는 판이면 true: 출구가 `answer`(`right`) 전까지 잠긴다. 열쇠 판의 출구는 잠기지 않는다(다 줍기 전에는 지나다니는 빈 칸). */
  exitLocked?: boolean;
}

/** Trace 의 변화 목록을 턴마다 쌓아 「n 턴이 끝난 뒤의 세계」를 돌려준다. */
export class World {
  private readonly snaps: Snap[] = [];
  readonly doorCells = new Map<string, Spot>();
  readonly trapCells = new Map<string, Spot>();
  readonly keyCells = new Map<string, Spot>();
  readonly gateCells = new Map<string, Spot>();

  private readonly trace: Trace;

  constructor(trace: Trace, opts: WorldOptions = {}) {
    this.trace = trace;
    const init = trace.initial ?? {};
    const first: Snap = { monsters: new Map(), doors: new Map(), traps: new Map(), keys: new Map(), gates: new Map(), exit: opts.exitLocked ? "locked" : "open" };
    init.monsters?.forEach((m) => first.monsters.set(m.id, { x: m.x, y: m.y }));
    init.doors?.forEach((d) => {
      first.doors.set(d.id, d.state);
      this.doorCells.set(d.id, { x: d.x, y: d.y });
    });
    init.traps?.forEach((t) => {
      first.traps.set(t.id, t.state);
      this.trapCells.set(t.id, { x: t.x, y: t.y });
    });
    init.keys?.forEach((k) => {
      first.keys.set(String(k.no), "present");
      this.keyCells.set(String(k.no), { x: k.x, y: k.y });
    });
    init.gates?.forEach((g) => {
      first.gates.set(g.id, g.state);
      this.gateCells.set(g.id, { x: g.x, y: g.y });
    });
    this.snaps.push(first);
    for (const turn of trace.turns) {
      const prev = this.snaps[this.snaps.length - 1];
      const next: Snap = { ...prev, monsters: new Map(prev.monsters), doors: new Map(prev.doors), traps: new Map(prev.traps), keys: new Map(prev.keys), gates: new Map(prev.gates) };
      for (const c of turn.changes) {
        if (c.type === "monster") next.monsters.set(c.id, { x: c.to.x, y: c.to.y });
        else if (c.type === "door") next.doors.set(c.id, c.state);
        else if (c.type === "trap") next.traps.set(c.id, c.state);
        else if (c.type === "key") next.keys.set(c.id, "taken");
        else if (c.type === "gate") next.gates.set(c.id, "open");
        else if (c.type === "answer" && c.state === "right") next.exit = "open";
      }
      this.snaps.push(next);
    }
  }

  snap(n: number): Snap {
    return this.snaps[Math.max(0, Math.min(this.snaps.length - 1, n))];
  }

  /** 끝난 뒤 부딪힌 것(없으면 null). 마지막 턴의 collision 변화. */
  collision(): string | null {
    const last = this.trace.turns[this.trace.turns.length - 1];
    const c = last?.changes.find((x) => x.type === "collision");
    return c && c.type === "collision" ? c.id : null;
  }
}
