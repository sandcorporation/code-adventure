// 실행 결과 → 결과 화면에 보일 것. Trace 만 읽는다(순수 함수).
import { exceptionSentence } from "./fail-note.ts";
import { eulReul } from "./josa.ts";
import { groupWorldClues } from "./world-notes.ts";
import type { SoundId } from "../sound.ts";
import { STAR_KINDS, type CodeRule, type LevelJson, type StarKind } from "./levels.ts";

type StarState = "earned" | "missed" | "pending";

/** 결과 화면이 읽는 Trace 의 부분. */
export interface TraceSummary {
  stars: Record<string, StarState>;
  missed?: Record<string, string>;
  missedWorlds?: string[];
  missedEscapeWorlds?: string[];
  end: { reason: string; turns: number; message: string | null; line?: number };
}

export interface ResultRow {
  /** ok 받은 별 · miss 놓친 별과 빠진 이유 · note 끝난 이유 */
  kind: "ok" | "miss" | "note";
  star?: StarKind;
  text: string;
  /** 놓친 판 이름들(보물 별 · 보스방 탈출 별을 판 때문에 놓친 줄에만) */
  worlds?: string[];
  /** 놓친 판 하나(또는 같은 설명을 묶은 몇 판)의 틀린 줄 설명. 화면은 판 이름을 칩으로, 설명은 이름 없이 그 뒤에 쓴다(`text` 는 이름이 붙은 한 줄 글) */
  clue?: { names: string[]; text: string };
}

export interface ResultModel {
  stars: Record<StarKind, boolean>;
  earned: number;
  escaped: boolean;
  turns: number;
  rows: ResultRow[];
}

/** 별 조건 글: `4줄 이하` · `for 쓰기` · 둘 다면 `4줄 이하 또는 for 쓰기`. */
export function codeGoal(rule: CodeRule | null | undefined): string | null {
  if (!rule) return null;
  const parts: string[] = [];
  if (rule.maxLines !== undefined) parts.push(`${rule.maxLines}줄 이하`);
  if (rule.uses?.length) parts.push(`${rule.uses.join("·")} 쓰기`);
  return parts.length ? parts.join(" 또는 ") : null;
}

/** 지도의 보물 칸 자리: 왼쪽 위를 1열 1행으로 센 `3열 2행` 꼴(실패 안내의 칸 이름과 같은 셈). */
export function treasureSpots(map: readonly string[] | undefined): string[] {
  const out: string[] = [];
  (map ?? []).forEach((row, y) => [...row].forEach((ch, x) => { if (ch === "T") out.push(`${x + 1}열 ${y + 1}행`); }));
  return out;
}

/** 단계 화면 위쪽에 보이는 별 조건들. */
export function goalLines(level: LevelJson): { star: StarKind; text: string }[] {
  const out: { star: StarKind; text: string }[] = [{ star: "escape", text: level.boss ? "출구 도착 · 모든 판 · 다음 층 열쇠" : "출구 도착" }];
  if (level.stars?.treasure === true || level.map?.some((row) => row.includes("T"))) out.push({ star: "treasure", text: level.variants?.length ? "보물 얻기 · 모든 판" : "보물 얻기" });
  const code = codeGoal(level.stars?.code);
  if (code) out.push({ star: "code", text: code });
  return out;
}

/**
 * 카드 줄을 마침표로 맺는다(#204 5). 줄마다 별도 요소여도 낭독기·접근성 스냅샷은 줄 사이를 쉬지 않고 이어 읽어
 * 「마지막으로 막힌 곳은 3번째 줄 1번째 줄에서 …」처럼 두 문장이 한 문장이 된다.
 */
export function endSentence(text: string): string {
  const t = text.trimEnd();
  return t === "" || /[.!?。…]$/.test(t) ? t : `${t}.`;
}

/** 엔진 문구의 장식 이모지를 글자 별로 바꾼다. */
export function plainStar(text: string): string {
  return text.replace(/⭐️?/g, "★");
}

/** `failNotes`: 못 푼 까닭을 학생 말로 보탠 줄들(fail-note.ts). 끝난 이유 문구 아래에 붙는다. `worldClues`: 놓친 판마다 그 판에서 틀린 줄(world-notes.ts), 놓친 판 줄 아래에 붙는다. */
export function buildResult(level: LevelJson, trace: TraceSummary, failNotes: string[] = [], worldClues: { name: string; text: string }[] = []): ResultModel {
  const stars = { escape: false, treasure: false, code: false } as Record<StarKind, boolean>;
  for (const k of STAR_KINDS) stars[k] = trace.stars[k] === "earned";
  const escaped = trace.end.reason === "escaped";
  const rows: ResultRow[] = [];
  const reasonOf = (k: StarKind, fallback: string) => plainStar(trace.missed?.[k] ?? fallback);

  if (!escaped) {
    const reason = reasonOf("escape", "출구에 닿으면 ★ 하나 더");
    // 예외로 끝나면 영어 예외 이름 대신 한국어 문장을 낸다(실마리가 이미 그 문장으로 시작하면 한 번만)
    const exception = trace.end.reason === "exception";
    const msg = exception ? (failNotes.length ? "" : exceptionSentence(trace.end.message)) : trace.end.message ? plainStar(trace.end.message) : "";
    // 시간 초과는 엔진 문구가 이미 「너무 오래 걸렸다」로 시작한다.
    if (msg && !reason.startsWith(msg.slice(0, 6))) rows.push({ kind: "note", text: msg });
    for (const text of failNotes) rows.push({ kind: "note", text });
    rows.push({ kind: "miss", star: "escape", text: reason });
  } else {
    const goal = { escape: `출구 도착 · ${trace.end.turns}턴`, treasure: "보물 얻기", code: codeGoal(level.stars?.code) ?? "코드 조건" };
    const worldsOf: Partial<Record<StarKind, string[]>> = { escape: trace.missedEscapeWorlds, treasure: trace.missedWorlds };
    const worldGoal: Partial<Record<StarKind, string>> = { escape: "모든 판에서 출구에 닿으면 ★ 하나 더", treasure: "모든 판에서 보물을 주우면 ★ 하나 더" };
    const told = new Set<string>();
    for (const k of STAR_KINDS) {
      const s = trace.stars[k];
      if (s === "earned") rows.push({ kind: "ok", star: k, text: goal[k] });
      else if (s === "missed" && (k === "escape" || k === "treasure") && worldsOf[k]?.length) {
        // 판을 깬 조건(보물·열쇠·출구)은 엔진 문구 「… — 모든 판에서 <조건> ⭐ 하나 더」의 뒤쪽을 그대로 쓴다
        const worlds = worldsOf[k] as string[];
        const goalText = /—\s*(모든 판에서 .+)$/.exec(plainStar(trace.missed?.[k] ?? ""))?.[1] ?? worldGoal[k];
        rows.push({ kind: "miss", star: k, text: `${goalText}${level.boss && k === "escape" ? " · 다음 층 열쇠" : ""} · 놓친 판`, worlds });
        // 판마다 실마리는 한 번: 탈출 줄은 출구에 못 닿은 판만, 보물 줄은 앞에서 말하지 않은 나머지를 싣는다
        const clues = worldClues.filter((c) => (k === "treasure" || worlds.includes(c.name)) && !told.has(c.name));
        for (const c of clues) told.add(c.name);
        for (const c of groupWorldClues(clues)) rows.push({ kind: "note", text: `${c.name} · ${c.text}`, clue: { names: c.names, text: c.text } });
      } else if (s === "missed") {
        const text = reasonOf(k, `${goal[k]} ${eulReul(goal[k])} 채우면 ★ 하나 더`);
        // 보물 별을 놓쳤으면 보물이 지도 어디에 있었는지만 짚는다(길은 말하지 않는다, #215 2)
        const spots = k === "treasure" ? treasureSpots(level.map) : [];
        rows.push({ kind: "miss", star: k, text: spots.length ? `${text} · 보물은 지도 ${spots.join(", ")}에 있어요` : text });
      }
    }
  }
  return { stars, earned: STAR_KINDS.filter((k) => stars[k]).length, escaped, turns: trace.end.turns, rows };
}

/** 결과 카드가 시간에 맞춰 하는 일 한 가지: 별 하나를 채우고 소리를 낸다(둘 다 없을 수도 있다). */
export interface RevealStep {
  /** 카드가 뜬 뒤 몇 ms */
  atMs: number;
  fill?: StarKind;
  sound?: SoundId;
}

/** 첫 별이 채워지기까지, 그리고 별과 별 사이(ms). */
export const REVEAL_FIRST_MS = 250;
export const REVEAL_STEP_MS = 420;

/**
 * 결과 카드의 순서: 받은 별이 하나씩 채워지고(별마다 소리), 층을 깼으면 끝에 층 깨는 소리.
 * 탈출하지 못했으면 별 없이 실패 소리 하나.
 */
export function revealPlan(model: ResultModel, floorClear: boolean): RevealStep[] {
  if (!model.escaped) return [{ atMs: 150, sound: "sfx-fail" }];
  const plan: RevealStep[] = STAR_KINDS.filter((k) => model.stars[k]).map((k, i) => ({ atMs: REVEAL_FIRST_MS + i * REVEAL_STEP_MS, fill: k, sound: "sfx-star" }));
  if (floorClear) plan.push({ atMs: REVEAL_FIRST_MS + plan.length * REVEAL_STEP_MS, sound: "sfx-floor-clear" });
  return plan;
}
