import type { Dir, Pose, Trace } from "./trace";

/** 방향 → 도(度). 칸 (x, y) 는 세계 (X, Z) 로 놓이므로 S(y 증가)가 +Z 다. 모델 정면은 +X(에셋 파이프라인이 맞춘다). */
export const ANGLE: Record<Dir, number> = { E: 0, S: 90, W: 180, N: 270 };

/** 그림 개체 중 자세에 필요한 부분만(three 의 Object3D 가 만족한다). */
export interface Placeable {
  position: { set(x: number, y: number, z: number): unknown };
  rotation: { y: number };
}

/**
 * 모험가·몬스터를 칸 좌표와 각도(도, ANGLE 기준)에 놓는 유일한 곳.
 * three.js 의 rotation.y 는 +Y 둘레 반시계(+X → −Z)라서 부호를 뒤집어야 S(+Z)를 본다.
 */
export function placeAt(o: Placeable, x: number, y: number, angle: number): void {
  o.position.set(x, 0, y);
  o.rotation.y = (-angle * Math.PI) / 180;
}

/** 한 번의 tick 이 흘리는 시간 상한(초). 다른 탭에 갔다 오면 rAF 간격이 수십 초라 한 번에 끝으로 튄다. */
export const MAX_TICK = 0.25;

export interface PlayerState {
  /** 지금 보이는 턴 (0 = 시작 전, trace.turns.length = 끝). 소수면 두 턴 사이. */
  position: number;
  /** 정수 턴(내림). 이 턴이 끝난 뒤의 상태를 화면이 본다. */
  turn: number;
  total: number;
  playing: boolean;
  speed: number;
  finished: boolean;
  hero: Pose;
  endReason: string;
}

/** a: 지금 턴(내림), t: 다음 턴으로 가는 진행(0..1). */
export interface Frame { x: number; y: number; angle: number; a: number; t: number }

/**
 * Trace 재생 상태기계. 그림은 모른다 — 화면·되감기·한 턴 실행이 이 API 만 쓴다.
 * 시간은 tick(초) 로만 흐른다(화면이 requestAnimationFrame 으로 부른다).
 */
export class Player {
  private pos = 0;
  private isPlaying = false;
  private speedValue = 2;
  private stopAt: number | null = null;
  private listeners = new Set<(s: PlayerState) => void>();
  private advanceListeners = new Set<(from: number, to: number) => void>();

  readonly trace: Trace;
  private readonly start: Pose;

  constructor(trace: Trace, start: Pose) {
    this.trace = trace;
    this.start = start;
  }

  get total(): number { return this.trace.turns.length; }

  /** n 턴이 끝난 뒤의 모험가. 0 은 시작. */
  poseAt(n: number): Pose {
    const k = Math.max(0, Math.min(this.total, n));
    return k === 0 ? this.start : this.trace.turns[k - 1].hero;
  }

  /** 재생 속도: 초당 턴 수(0 초과). */
  setSpeed(turnsPerSecond: number): void {
    if (!(turnsPerSecond > 0)) throw new RangeError("속도는 0 보다 커야 한다");
    this.speedValue = turnsPerSecond;
    this.emit();
  }

  play(): void {
    if (this.pos >= this.total) this.pos = 0;
    this.stopAt = null;
    this.isPlaying = true;
    this.emit();
  }

  pause(): void {
    this.isPlaying = false;
    this.stopAt = null;
    this.emit();
  }

  /** 특정 턴으로 간다(0..total). 재생 중이면 거기서부터 계속, 아니면 멈춘 채. */
  goTo(turn: number): void {
    this.pos = Math.max(0, Math.min(this.total, Math.round(turn)));
    this.stopAt = null;
    this.emit();
  }

  /** 다음 정수 턴까지만 움직이고 멈춘다(한 턴 실행). */
  stepOnce(): void {
    if (this.pos >= this.total) return;
    this.stopAt = Math.floor(this.pos) + 1;
    this.isPlaying = true;
    this.emit();
  }

  /** 앞 정수 턴으로 간다(되감기 한 칸). */
  stepBack(): void {
    this.isPlaying = false;
    this.goTo(Math.ceil(this.pos) - 1);
  }

  tick(dt: number): void {
    if (!this.isPlaying) return;
    // 첫 프레임의 rAF 시각은 장면을 만든 시각보다 앞설 수 있다: 시간은 거꾸로 흐르지 않는다
    dt = Math.min(MAX_TICK, Math.max(0, dt));
    const limit = this.stopAt ?? this.total;
    const from = this.pos;
    this.pos = Math.min(limit, this.pos + dt * this.speedValue);
    if (this.pos >= limit) this.isPlaying = false;
    // 시간이 흘러 앞으로 간 것만 알린다(되감기·건너뛰기는 goTo 라 효과·소리를 내지 않는다)
    if (this.pos > from) this.advanceListeners.forEach((fn) => fn(from, this.pos));
    this.emit();
  }

  /** 그림용 보간 자세. 각도는 도(度), 짧은 쪽으로 돈다. */
  frame(): Frame {
    const a = Math.floor(this.pos);
    const t = this.pos - a;
    const p = this.poseAt(a);
    const q = this.poseAt(Math.min(a + 1, this.total));
    let da = ANGLE[q.dir] - ANGLE[p.dir];
    da = ((da + 540) % 360) - 180;
    return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, angle: ANGLE[p.dir] + da * t, a, t };
  }

  state(): PlayerState {
    const turn = Math.floor(this.pos);
    return {
      position: this.pos,
      turn,
      total: this.total,
      playing: this.isPlaying,
      speed: this.speedValue,
      finished: this.pos >= this.total,
      hero: this.poseAt(turn),
      endReason: this.trace.end.reason,
    };
  }

  subscribe(fn: (s: PlayerState) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** 재생 시간이 흘러 위치가 from → to 로 앞서 갔을 때(tick 만). 효과·소리가 이것을 듣는다. */
  onAdvance(fn: (from: number, to: number) => void): () => void {
    this.advanceListeners.add(fn);
    return () => this.advanceListeners.delete(fn);
  }

  private emit(): void {
    const s = this.state();
    this.listeners.forEach((fn) => fn(s));
  }
}
