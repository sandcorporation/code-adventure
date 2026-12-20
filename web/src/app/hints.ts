// 힌트 내용. 언제 열리는가는 rules.ts, 여기는 열린 단계에 무엇을 보일지(순수 함수)와 AI 힌트 제공자 자리.
import type { LevelJson } from "./levels.ts";
import { faultLine, isFirstFloor, stuckStart, unrunLine, type WorldRules } from "./fail-note.ts";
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
 * 마지막 실행에서 막히거나 부딪힌 걸음(벽 막힘·몬스터·함정·문)이 있으면 그 걸음의, 없으면 마지막 턴의 줄(`turns[].line`, 학생 파일 전체 기준)을 편집기에 보이는 줄로 바꿔 짚는다.
 * 부딪혀 끝났으면 부딪힌 턴, 벽에만 막혔으면 끝에서 같은 자리를 되풀이해 민 걸음들의 첫 턴(영웅이 멈춰 선 때)을 짚는다.
 * 벽에만 막혀 끝난 판은 막힌 줄이 아니라 실패 안내가 고치라고 하는 줄을 짚는다(앞줄 칸 수 모자람이면 그 앞줄, 몸 돌린 방향이 틀렸으면 돌린 줄, #201 1). 그러려면 `world`(단계 JSON)와 턴의 `hero` 가 있어야 한다.
 * `shownEnd` 를 주면 보이는 구간 밖의 글(숨은 닫는 괄호 등)은 줄 글에서 뺀다. 보이는 범위 밖이거나 줄을 모르면 null.
 */
export function pointLine(
  turns: { line: number; hero?: { x: number; y: number; dir?: string }; changes?: { type?: unknown }[] }[],
  source: string,
  shownStart: number,
  shownEnd = source.length,
  world?: WorldRules,
): PointedLine | null {
  const real = turns.filter((t) => t.line > 0);
  let hitAt = real.length - 1;
  while (hitAt >= 0 && !real[hitAt].changes?.some((c) => c.type === "collision")) hitAt--;
  const rec = real.map((t) => ({ line: t.line, hero: t.hero, changes: t.changes ?? [] }));
  const stuck = hitAt >= 0 ? hitAt : stuckStart(rec);
  const last = real[stuck >= 0 ? stuck : real.length - 1];
  if (!last) return null;
  // 고칠 줄로 옮기는 건 실패 안내가 「이 줄을 보세요」 하는 1층(쉬운 안내)뿐이다. 1-20 보스방과 위 층은 카드가 막힌 줄을 앞세우므로(「마지막으로 막힌 곳은 5번째 줄」) 힌트도 그 줄이다
  const fault = hitAt < 0 && stuck >= 0 && world && isFirstFloor((world as { id?: string }).id ?? "") ? faultLine(rec, world) : null;
  const at = (fullLine: number): PointedLine | null => {
    const all = source.split("\n");
    const prefixLines = source.slice(0, shownStart).split("\n").length - 1;
    const line = fullLine - prefixLines;
    const lineStart = all.slice(0, fullLine - 1).reduce((n, l) => n + l.length + 1, 0);
    const full = all[fullLine - 1] ?? "";
    const text = source.slice(Math.max(lineStart, shownStart), Math.min(lineStart + full.length, shownEnd)).trim();
    return line >= 1 && text ? { line, text } : null;
  };
  if (fault !== null) return at(fault) ?? at(last.line);
  // 막힌 일이 없고 카드가 「한 칸도 못 걸었어요」·「한 번도 안 돌았어요」로 시작하는 1층은 그 줄을 짚는다(#202 3). 카드와 같은 줄이어야 한다
  const unrun = hitAt < 0 && stuck < 0 && isFirstFloor((world as { id?: string } | undefined)?.id ?? "") ? unrunLine(source, rec, (line) => (at(line) ? "보임" : "")) : null;
  return (unrun !== null ? at(unrun) : null) ?? at(last.line);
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
export function hintCards(level: LevelJson, opened: number, pointed: PointedLine | null, ai?: string | null, run?: { notes: string[] } | null): HintCard[] {
  return HINT_STEPS.map((step, i): HintCard => {
    const locked = i >= opened;
    if (step === "line") {
      const where = pointed ? `${pointed.line}번째 줄 ${pointed.text}` : "";
      // 실행해 봤는데 짚을 줄이 없으면(한 번도 움직이지 않은 판 등) 실행 결과의 실마리를 대신 말한다
      const ran = run ? (pointed ? "" : run.notes.slice(0, 2).join("\n") || "이번 실행에서는 짚을 만한 막힌 줄이 없었어요.") : "";
      const body = [where, ran, level.hints?.line, ai].filter(Boolean).join("\n") || "실행해 본 뒤에 다시 열면 막힌 줄을 짚어 줘요.";
      return { step, title: "1 · 막힌 곳 보기", body, locked };
    }
    if (step === "skeleton") {
      const code = level.hints?.skeleton;
      // 보스방은 뼈대 앞에 판 모양 읽는 법이 먼저 온다(개념 이름 → 판 읽는 법 → 뼈대, #197 3)
      const read = level.hints?.read;
      const title = `2 · ${read ? "판 읽는 법과 답안 모양" : "답안 모양"} — ▮ 는 채울 빈칸`;
      return code ? { step, title, body: read, code, locked } : { step, title, body: read ?? "이 단계는 뼈대가 없어요.", locked };
    }
    return { step, title: "3 · 선생님 부르기 — 선생님 화면에 손든 표시가 떠요", body: "선생님에게 알렸어요.", locked };
  });
}
