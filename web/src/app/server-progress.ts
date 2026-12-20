// 로그인한 학생의 진도: 서버가 기억한다. 별은 서버가 낸 코드를 다시 컴파일·실행해 판정한 값만 담는다.
import { STAR_KINDS } from "./levels.ts";
import { emptyProgress, emptyStars, type LevelProgress, type Progress, type ProgressStore, type Recorded, type RunRecord, type ServerVerdict } from "./progress.ts";
import { HINT_STEPS, hintState, nextHintStep } from "./rules.ts";

/** 서버가 주는 단계 하나의 진도(`GET /api/progress` 의 원소·제출 응답의 `progress`·힌트 응답). */
export interface ServerLevelProgress {
  levelId: string;
  stars: { escape: boolean; treasure: boolean; code: boolean };
  attempts: number;
  /** 출구에 닿지 못한 제출 + 컴파일 오류 실행(강사 화면의 셈). 화면의 힌트 셈은 여기서 `compileErrors` 를 뺀 것이다 */
  fails: number;
  /** 그중 컴파일 오류로 끝난 실행 수(옛 서버 응답엔 없다) */
  compileErrors?: number;
  /** 연 힌트 단계 이름들(`HINT_STEPS` 의 이름) */
  hints: string[];
  lastCode: string | null;
}

/** 제출 응답(`POST …/submissions`) 중 화면이 읽는 것. */
export interface SubmitResponse {
  /** 서버가 돌려 판정했으면 `judged`, 시간 안에 못 끝났으면 `timeout` */
  result: string;
  stars?: Record<string, "earned" | "missed" | "pending">;
  missed?: Record<string, string>;
  corrected?: boolean;
  progress: ServerLevelProgress;
}

/** 서버가 시간 안에 판정을 끝내지 못했을 때 카드에 쓰는 한 줄. */
export const SERVER_TIMEOUT_TEXT = "서버에서 시간 안에 판정하지 못했어요 — 다시 실행해 보세요";

/**
 * 서버가 낸 판정. 로그인한 학생은 서버가 정한 별만 카드에 보인다 — 서버가 시간 초과를 내면 별을 하나도 저장하지 않았으므로
 * 브라우저가 별을 줬어도 카드는 「다시 실행해 보세요」다(#198 2). 로그인하지 않았거나(이 브라우저에만 저장) 서버가 모르는 응답이면 null.
 */
export function verdictOf(res: SubmitResponse): ServerVerdict | null {
  if (res.result === "timeout") {
    return { stars: { escape: "missed", treasure: "missed", code: "missed" }, missed: { escape: SERVER_TIMEOUT_TEXT }, corrected: true, timedOut: true };
  }
  if (res.result !== "judged" || !res.stars) return null;
  return { stars: res.stars, missed: res.missed ?? {}, corrected: res.corrected === true };
}

export function fromServer(list: ServerLevelProgress[]): Progress {
  const out = emptyProgress();
  for (const s of list) out.levels[s.levelId] = levelFromServer(s);
  return out;
}

export function levelFromServer(s: ServerLevelProgress): LevelProgress {
  const stars = emptyStars();
  for (const k of STAR_KINDS) stars[k] = s.stars?.[k] === true;
  const level: LevelProgress = { stars, tries: s.attempts ?? 0, fails: Math.max(0, (s.fails ?? 0) - (s.compileErrors ?? 0)), hints: (s.hints ?? []).length };
  if (typeof s.lastCode === "string") level.lastCode = s.lastCode;
  return level;
}

/** 서버 요청 하나를 보내는 쪽(main.ts 가 `api.raw` 를 넘기고, 시험은 가짜를 넘긴다). */
export type Transport = (method: "GET" | "POST", path: string, body?: unknown) => Promise<unknown>;

export class ServerProgressStore implements ProgressStore {
  private current: Progress | null = null;
  private readonly send: Transport;

  constructor(send: Transport) {
    this.send = send;
  }

  async load(): Promise<Progress> {
    if (!this.current) this.current = fromServer((await this.send("GET", "/api/progress")) as ServerLevelProgress[]);
    return this.current;
  }

  async record(run: RunRecord): Promise<Recorded> {
    if (run.code === undefined) throw new Error("서버에 낼 코드가 없다");
    // 화면이 계산한 별도 같이 보내지만 서버는 믿지 않고 다시 판정한다.
    const res = (await this.send("POST", `/api/progress/levels/${encodeURIComponent(run.levelId)}/submissions`, {
      code: run.code,
      claimedStars: run.stars,
    })) as SubmitResponse;
    return { progress: this.merge(res.progress), verdict: verdictOf(res) };
  }

  async recordCompileError(levelId: string): Promise<Progress> {
    await this.load();
    const res = (await this.send("POST", `/api/progress/levels/${encodeURIComponent(levelId)}/compile-errors`)) as ServerLevelProgress;
    return this.merge(res);
  }

  async revealHint(levelId: string): Promise<Progress> {
    const p = await this.load();
    const next = nextHintStep(p, levelId);
    if (next === null) return p;
    const res = (await this.send("POST", `/api/progress/levels/${encodeURIComponent(levelId)}/hints`, { stage: HINT_STEPS[next - 1] })) as ServerLevelProgress;
    return this.merge(res);
  }

  async recallTeacher(levelId: string): Promise<void> {
    const p = await this.load();
    if (hintState(p, levelId).opened < HINT_STEPS.length) return;
    await this.send("POST", `/api/progress/levels/${encodeURIComponent(levelId)}/hints`, { stage: "teacher" });
  }

  private merge(s: ServerLevelProgress): Progress {
    this.current = { levels: { ...(this.current?.levels ?? {}), [s.levelId]: levelFromServer(s) } };
    return this.current;
  }
}
