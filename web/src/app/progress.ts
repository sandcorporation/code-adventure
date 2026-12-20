// 진도. 화면은 ProgressStore 인터페이스만 안다. 구현은 둘: 로그인하지 않았을 때의 브라우저 저장소, 로그인했을 때의 서버(server-progress.ts).
import { STAR_KINDS, type StarKind } from "./levels.ts";
import { nextHintStep } from "./rules.ts";

export interface LevelProgress {
  /** 한 번 받은 별은 다시 풀어 놓쳐도 남는다 */
  stars: Record<StarKind, boolean>;
  /** 실행한 횟수(컴파일 오류는 세지 않는다) */
  tries: number;
  /** 그중 출구에 닿지 못한 횟수. 힌트가 열리는 기준(rules.ts) */
  fails: number;
  /** 지금까지 연 힌트 단계 수(0–3) */
  hints: number;
  /** 마지막으로 낸 코드(편집기가 다시 열릴 때 이어 쓴다) */
  lastCode?: string;
}

export interface Progress {
  levels: Record<string, LevelProgress>;
}

/** 실행 한 번이 남기는 것. trace.stars 의 `earned` 만 별로 친다. */
export interface RunRecord {
  levelId: string;
  stars: Partial<Record<StarKind, "earned" | "missed" | "pending">>;
  /** 낸 학생 파일 전체 글. 서버는 이것을 다시 컴파일·실행해 별을 새로 판정한다(`stars` 는 믿지 않는다). */
  code?: string;
}

/**
 * 서버가 낸 코드를 다시 컴파일·실행해 내린 판정(로그인한 학생). 브라우저 실행기는 호출 스택을 못 읽어 보스방 개념 판정이 서버와 갈릴 수 있어,
 * 결과 카드의 별·층 깨기·「다음」은 이것으로 정한다(#196 2). 개념을 안 쓴 탈출이면 `missed.escape` 가 그 층 개념 이름을 말한다.
 */
export interface ServerVerdict {
  stars: Record<string, "earned" | "missed" | "pending">;
  /** 놓친 별마다 빠진 이유 한 줄 */
  missed: Record<string, string>;
  /** 화면이 받았다고 한 별을 서버가 인정하지 않았다 */
  corrected: boolean;
  /** 서버가 시간 안에 판정을 끝내지 못했다: 별을 하나도 주지 않았다(제출 횟수는 셌다) */
  timedOut?: boolean;
}

/** 저장한 결과: 새 진도, 그리고 서버가 판정했으면 그 판정(이 브라우저에만 저장하면 null). */
export interface Recorded {
  progress: Progress;
  verdict: ServerVerdict | null;
}

export interface ProgressStore {
  load(): Promise<Progress>;
  /** 실행 결과를 합쳐 저장하고 새 진도를 돌려준다. */
  record(run: RunRecord): Promise<Recorded>;
  /** 힌트를 한 단계 더 열고(열 수 있을 때만) 새 진도를 돌려준다. */
  revealHint(levelId: string): Promise<Progress>;
  /** 강사 호출 단계를 이미 연 단계에서 다시 부른다(강사가 끝낸 호출을 다시 올린다) */
  recallTeacher(levelId: string): Promise<void>;
  /** 컴파일 오류로 끝난 실행 한 번을 시도·실패로 세어 새 진도를 돌려준다(#211 2). 코드는 싣지 않는다. 이 브라우저에만 두는 진도는 강사가 보지 않아 세지 않는다 */
  recordCompileError(levelId: string): Promise<Progress>;
}

export function emptyProgress(): Progress {
  return { levels: {} };
}

export function emptyStars(): Record<StarKind, boolean> {
  return { escape: false, treasure: false, code: false };
}

/** 저장된 글에서 읽는다. 모양이 틀리면 빈 진도. */
export function parseProgress(text: string | null): Progress {
  if (!text) return emptyProgress();
  try {
    const raw = JSON.parse(text) as { levels?: Record<string, { stars?: Partial<Record<StarKind, unknown>>; tries?: unknown; fails?: unknown; hints?: unknown; lastCode?: unknown }> };
    const out = emptyProgress();
    for (const [id, v] of Object.entries(raw.levels ?? {})) {
      const stars = emptyStars();
      for (const k of STAR_KINDS) stars[k] = v.stars?.[k] === true;
      const count = (x: unknown) => (typeof x === "number" && x >= 0 ? Math.floor(x) : 0);
      out.levels[id] = { stars, tries: count(v.tries), fails: count(v.fails), hints: count(v.hints) };
      if (typeof v.lastCode === "string") out.levels[id].lastCode = v.lastCode;
    }
    return out;
  } catch {
    return emptyProgress();
  }
}

/** 실행 결과를 진도에 합친다(원본은 건드리지 않는다). */
export function applyRun(p: Progress, run: RunRecord): Progress {
  const before = p.levels[run.levelId];
  const stars = { ...(before?.stars ?? emptyStars()) };
  for (const k of STAR_KINDS) if (run.stars[k] === "earned") stars[k] = true;
  const failed = run.stars.escape !== "earned";
  const next: LevelProgress = { stars, tries: (before?.tries ?? 0) + 1, fails: (before?.fails ?? 0) + (failed ? 1 : 0), hints: before?.hints ?? 0 };
  const lastCode = run.code ?? before?.lastCode;
  if (lastCode !== undefined) next.lastCode = lastCode;
  return { levels: { ...p.levels, [run.levelId]: next } };
}

export function starsOf(p: Progress, id: string): Record<StarKind, boolean> {
  return p.levels[id]?.stars ?? emptyStars();
}

export function starCount(p: Progress, id: string): number {
  return STAR_KINDS.filter((k) => starsOf(p, id)[k]).length;
}

export function failCount(p: Progress, id: string): number {
  return p.levels[id]?.fails ?? 0;
}

export function hintsOpened(p: Progress, id: string): number {
  return p.levels[id]?.hints ?? 0;
}

/** 힌트를 연 횟수를 한 단계 올린다(원본은 건드리지 않는다). 열 수 있는지는 rules.ts 가 판정한다. */
export function withHintOpened(p: Progress, id: string, steps: number): Progress {
  const before = p.levels[id] ?? { stars: emptyStars(), tries: 0, fails: 0, hints: 0 };
  return { levels: { ...p.levels, [id]: { ...before, hints: steps } } };
}

/** 탈출한 적이 있으면 푼 단계다. */
export function isCleared(p: Progress, id: string): boolean {
  return starsOf(p, id).escape;
}

/** 브라우저 저장소(localStorage) 뒤의 진도. 저장소를 못 쓰면 이 화면이 열려 있는 동안만 기억한다. */
export class BrowserProgressStore implements ProgressStore {
  private current: Progress | null = null;
  private readonly key: string;

  constructor(key = "dungeon.progress") {
    this.key = key;
  }

  async load(): Promise<Progress> {
    if (!this.current) {
      let text: string | null = null;
      try {
        text = localStorage.getItem(this.key);
      } catch {
        // 저장소가 막힌 브라우저
      }
      this.current = parseProgress(text);
    }
    return this.current;
  }

  async record(run: RunRecord): Promise<Recorded> {
    this.current = applyRun(await this.load(), run);
    this.persist();
    return { progress: this.current, verdict: null };
  }

  async recallTeacher(): Promise<void> {}

  async recordCompileError(): Promise<Progress> {
    return this.load();
  }

  async revealHint(levelId: string): Promise<Progress> {
    const p = await this.load();
    const next = nextHintStep(p, levelId);
    if (next === null) return p;
    this.current = withHintOpened(p, levelId, next);
    this.persist();
    return this.current;
  }

  private persist(): void {
    try {
      localStorage.setItem(this.key, JSON.stringify(this.current));
    } catch {
      // 저장하지 못해도 화면은 계속된다
    }
  }
}
