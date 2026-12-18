// 힌트 내용. 언제 열리는가는 rules.ts, 여기는 열린 단계에 무엇을 보일지(순수 함수)와 AI 힌트 제공자 자리.
import type { LevelJson } from "./levels.ts";
import { HINT_STEPS, type HintStep } from "./rules.ts";

/** 강사 호출이 내는 사건 이름(document). detail = TeacherCall. 로그인한 학생의 호출은 힌트 단계를 서버에 적을 때 서버가 함께 열어 강사 화면에 뜬다. */
export const TEACHER_CALL_EVENT = "dungeon:teacher-call";

export interface TeacherCall {
  levelId: string;
  /** 지금까지 실패한 횟수 */
  fails: number;
}

export function callTeacher(call: TeacherCall): void {
  document.dispatchEvent(new CustomEvent<TeacherCall>(TEACHER_CALL_EVENT, { detail: call }));
}

/** AI 힌트 제공자. 기본 구현은 끈 채로 두고(`offHintProvider`), 켜는 일은 뒤에 한다. */
export interface HintRequest {
  levelId: string;
  /** 학생 파일 전체 글 */
  source: string;
  /** 마지막 실행에서 막힌 줄(편집기에 보이는 줄 번호), 모르면 null */
  line: number | null;
}

export interface HintProvider {
  /** 글 하나, 보일 게 없으면 null */
  hint(req: HintRequest): Promise<string | null>;
}

export const offHintProvider: HintProvider = { hint: async () => null };

/** 마지막 실행에서 막힌 줄. */
export interface PointedLine {
  /** 편집기에 보이는 줄 번호(1부터) */
  line: number;
  /** 그 줄의 글 */
  text: string;
}

/**
 * 마지막 실행의 마지막 턴이 일으킨 줄(`turns[].line`, 학생 파일 전체 기준)을 편집기에 보이는 줄로 바꿔 짚는다.
 * 보이는 범위 밖이거나 줄을 모르면 null.
 */
export function pointLine(turns: { line: number }[], source: string, shownStart: number): PointedLine | null {
  const last = [...turns].reverse().find((t) => t.line > 0);
  if (!last) return null;
  const all = source.split("\n");
  const prefixLines = source.slice(0, shownStart).split("\n").length - 1;
  const line = last.line - prefixLines;
  const text = all[last.line - 1]?.trim();
  return line >= 1 && text ? { line, text } : null;
}

export interface HintCard {
  step: HintStep;
  title: string;
  /** 열린 카드의 글 */
  body?: string;
  /** 열린 카드의 코드(뼈대 ▮ 는 빈칸) */
  code?: string;
  locked: boolean;
}

/** 힌트 화면의 카드 셋. `opened` 만큼은 열려 있고 나머지는 잠겨 있다. */
export function hintCards(level: LevelJson, opened: number, pointed: PointedLine | null, ai?: string | null): HintCard[] {
  return HINT_STEPS.map((step, i): HintCard => {
    const locked = i >= opened;
    if (step === "line") {
      const where = pointed ? `${pointed.line}번째 줄 ${pointed.text}` : "";
      const body = [where, level.hints?.line, ai].filter(Boolean).join("\n") || "실행해 본 뒤에 다시 열면 막힌 줄을 짚어 줘요.";
      return { step, title: "1 · 막힌 곳", body, locked };
    }
    if (step === "skeleton") {
      const code = level.hints?.skeleton;
      return code ? { step, title: "2 · 뼈대", code, locked } : { step, title: "2 · 뼈대", body: "이 단계는 뼈대가 없어요.", locked };
    }
    return { step, title: "3 · 선생님 부르기", body: "선생님에게 알렸어요.", locked };
  });
}
