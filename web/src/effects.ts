// 걷기·줍기·문·부딪힘·출구에 붙는 효과(반짝임·먼지)와 효과음, 벽에 부딪혀 비틀거리는 몸짓.
// Trace 한 개에서 「몇 턴의 어느 때 무슨 일」 목록(fxTimeline)을 뽑고, Player 가 시간을 흘릴 때(onAdvance) 지나간 사건만 효과 쪽(FxSink)에 넘긴다.
// 그림(3D)과 소리는 모른다 — 시험이 가짜 FxSink 를 끼운다.
import type { Cell, Trace, TraceTurn } from "./trace";
import type { SoundId } from "./sound.ts";

/** 터지는 모양(particles.ts 가 그린다). */
export type BurstKind = "dust" | "sparkle" | "impact" | "boom";

export type FxKind = "step" | "bump" | "pickup" | "door" | "crash" | "clear" | "wrong";

/** 사건마다 나는 소리와 터지는 효과. */
export const FX: Record<FxKind, { sound: SoundId; burst: BurstKind }> = {
  step: { sound: "sfx-step", burst: "dust" },
  bump: { sound: "sfx-bump", burst: "impact" },
  pickup: { sound: "sfx-pickup", burst: "sparkle" },
  door: { sound: "sfx-door", burst: "dust" },
  crash: { sound: "sfx-crash", burst: "boom" },
  clear: { sound: "sfx-clear", burst: "sparkle" },
  wrong: { sound: "sfx-bump", burst: "impact" },
};

export interface FxEvent {
  /** 1부터(Trace 의 turns 순서) */
  turn: number;
  /** 그 턴 안의 때(0..1). 턴을 가는 동안 위치가 turn-1+at 에 닿으면 터진다 */
  at: number;
  kind: FxKind;
  /** 터지는 자리(칸 좌표, 소수 가능) */
  x: number;
  y: number;
}

/** 효과를 받는 쪽: 소리 내기와 3D 장면에서 터뜨리기. */
export interface FxSink {
  sound(id: SoundId): void;
  burst(kind: BurstKind, x: number, y: number): void;
}

const START_AT = 0.02;

/** 지도에서 보물 칸(`T`). 없으면 null. */
export function treasureCellOf(map: readonly string[] | undefined): Cell | null {
  for (let y = 0; y < (map?.length ?? 0); y++) {
    const x = map![y].indexOf("T");
    if (x >= 0) return { x, y };
  }
  return null;
}

function isStumble(turn: TraceTurn): boolean {
  return turn.changes.some((c) => c.type === "blocked" || c.type === "collision" || (c.type === "answer" && c.state === "wrong"));
}

/** 이 턴에 모험가가 비틀거리나(벽·문에 막힘·몬스터에 부딪힘·틀린 답). 3D 장면이 몸짓을 낸다. */
export function stumblesAt(trace: Trace, turnIndex: number): boolean {
  const t = trace.turns[turnIndex];
  return !!t && isStumble(t);
}

/**
 * Trace → 사건 목록(때 순).
 * `treasure`: 보물 칸(없으면 null). 모험가가 그 칸에 처음 닿는 턴에 줍는다 — 엔진은 보물을 변화로 적지 않는다.
 */
export function fxTimeline(trace: Trace, treasure: Cell | null): FxEvent[] {
  const out: FxEvent[] = [];
  let treasureTaken = false;
  trace.turns.forEach((turn, i) => {
    const n = i + 1;
    const add = (at: number, kind: FxKind, x: number, y: number) => out.push({ turn: n, at, kind, x, y });
    for (const c of turn.changes) {
      switch (c.type) {
        case "move":
          add(START_AT, "step", c.from.x, c.from.y);
          break;
        case "blocked":
          // 서 있는 칸에서 막힌 칸 쪽으로 반 칸 가 닿는 자리
          add(0.4, "bump", (c.from.x + c.to.x) / 2, (c.from.y + c.to.y) / 2);
          break;
        case "key":
          add(0.5, "pickup", c.to.x, c.to.y);
          break;
        case "door":
        case "gate":
          add(0.5, "door", c.to.x, c.to.y);
          break;
        case "collision":
          add(0.6, "crash", c.to.x, c.to.y);
          break;
        case "answer":
          add(0.5, c.state === "right" ? "pickup" : "wrong", turn.hero.x, turn.hero.y);
          break;
        default:
          break;
      }
    }
    if (treasure && !treasureTaken && turn.hero.x === treasure.x && turn.hero.y === treasure.y) {
      treasureTaken = true;
      add(0.5, "pickup", treasure.x, treasure.y);
    }
  });
  const last = trace.turns[trace.turns.length - 1];
  if (last && trace.end.reason === "escaped") out.push({ turn: trace.turns.length, at: 1, kind: "clear", x: last.hero.x, y: last.hero.y });
  return out.sort((a, b) => a.turn + a.at - (b.turn + b.at));
}

/** 재생기에서 위치가 흘러 갈 때 지나친 사건만 효과 쪽에 넘긴다. 같은 때 같은 소리는 한 번만. */
export class FxDirector {
  private timeline: FxEvent[] = [];
  private readonly sink: FxSink;

  constructor(sink: FxSink) {
    this.sink = sink;
  }

  load(trace: Trace, treasure: Cell | null): void {
    this.timeline = fxTimeline(trace, treasure);
  }

  /** 위치가 from → to 로 앞서 갔다: (from, to] 에 든 사건을 터뜨린다. */
  advance(from: number, to: number): void {
    const sounded = new Set<SoundId>();
    for (const e of this.timeline) {
      const when = e.turn - 1 + e.at;
      if (when <= from || when > to) continue;
      const fx = FX[e.kind];
      if (!sounded.has(fx.sound)) {
        sounded.add(fx.sound);
        this.sink.sound(fx.sound);
      }
      this.sink.burst(fx.burst, e.x, e.y);
    }
  }

  /** Player 에 건다(시간이 흘러 앞서 갈 때만). 끄는 함수를 돌려준다. */
  attach(player: { trace: Trace; onAdvance(fn: (from: number, to: number) => void): () => void }, treasure: Cell | null): () => void {
    this.load(player.trace, treasure);
    return player.onAdvance((from, to) => this.advance(from, to));
  }
}

/**
 * 벽에 부딪혀 비틀거리는 몸짓. t(0..1)는 그 턴의 진행.
 * push: 보는 쪽으로 쑥 나갔다 돌아오는 거리(칸 단위, t=0.4 에 가장 멀다), tilt: 좌우로 흔들리는 기울기(라디안, 점점 잦아든다).
 */
export function stumble(t: number): { push: number; tilt: number } {
  const u = Math.max(0, Math.min(1, t));
  const push = 0.3 * Math.sin(Math.PI * Math.min(u / 0.8, 1));
  const tilt = 0.45 * Math.sin(u * Math.PI * 5) * (1 - u);
  return { push, tilt };
}
