// 강사 화면의 계산: 서버가 준 반 진도에서 위쪽 숫자·행 글을 뽑는다(순수 함수, 화면 없음). 순위는 만들지 않는다.
import type { ClassCall, ClassProgress, ClassSettings, ClassStudent, Classroom } from "../admin/api.ts";
import { levelLabel, levelNumber, type Catalog } from "./levels.ts";

/** 강사 화면이 서버에 묻고 요청하는 것(main.ts 가 `api` 를 넘기고, 시험은 가짜를 넘긴다). */
export interface ClassPort {
  classrooms(): Promise<Classroom[]>;
  progress(classroomId: number): Promise<ClassProgress>;
  endCall(classroomId: number, userId: number): Promise<void>;
  settings(classroomId: number): Promise<ClassSettings>;
  setSettings(classroomId: number, patch: Partial<ClassSettings>): Promise<ClassSettings>;
}

/** 같은 단계에서 이만큼 실패하면 막힌 것으로 센다(서버 `stuck` 와 같은 기준). */
export const STUCK_AFTER_FAILS = 3;

export interface ClassSummary {
  /** 손든 학생 수 */
  calls: number;
  /** 학생들이 지금 있는 단계의 가운데 이름표(2-6). 아직 아무도 시작하지 않았으면 null */
  middle: string | null;
  /** 한 문제에서 3번 이상 실패한 학생 수 */
  stuck: number;
  /** 손댄 단계 중 ★3 인 단계의 비율(0–100). 손댄 단계가 없으면 null */
  fullStarPercent: number | null;
}

export function summarize(students: ClassStudent[]): ClassSummary {
  const numbers = students
    .map((s) => (s.current ? levelNumber(s.current.levelId) : null))
    .filter((n): n is number => n !== null)
    .sort((a, b) => a - b);
  const touched = students.reduce((sum, s) => sum + s.touchedLevels, 0);
  const full = students.reduce((sum, s) => sum + s.fullStarLevels, 0);
  return {
    calls: students.filter((s) => s.call).length,
    middle: numbers.length ? levelLabel(`level-${String(numbers[Math.floor((numbers.length - 1) / 2)]).padStart(3, "0")}`) : null,
    stuck: students.filter((s) => s.stuck).length,
    fullStarPercent: touched === 0 ? null : Math.round((full / touched) * 100),
  };
}

/** 기다린 시간: 1분 안이면 「방금」. */
export function waitLabel(seconds: number): string {
  if (seconds < 60) return "방금";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}분`;
  return `${Math.floor(seconds / 3600)}시간`;
}

export function callLabel(call: ClassCall): string {
  return `호출 ${waitLabel(call.waitingSeconds)}`;
}

/** 「2-7 긴 복도」. 손댄 단계가 없으면 「—」. */
export function currentLabel(s: ClassStudent, catalog: Catalog): string {
  if (!s.current) return "—";
  const title = catalog.get(s.current.levelId)?.title;
  return title ? `${levelLabel(s.current.levelId)} ${title}` : levelLabel(s.current.levelId);
}

/** 표 머리글. 실패·힌트는 지금 단계만의 값이라 머리글이 그렇게 말한다. */
export const CLASS_HEADS = ["학생", "지금 문제", "챕터 별", "지금 단계 실패", "지금 단계 힌트", "상태"] as const;

/** 호출 칸의 부른 단계: 「1-1 에서 부름」, 지금 단계와 다르면 「… · 지금 1-3」. 호출이 없으면 null. */
export function callLevelLabel(s: ClassStudent): { text: string; moved: boolean } | null {
  if (!s.call) return null;
  const at = `${levelLabel(s.call.levelId)} 에서 부름`;
  const moved = !!s.current && s.current.levelId !== s.call.levelId;
  return { text: moved && s.current ? `${at} · 지금 ${levelLabel(s.current.levelId)}` : at, moved };
}

/** 챕터 별 막대의 채움(0–100). 챕터 밖 단계면 0. */
export function chapterPercent(s: ClassStudent): number {
  return s.chapterStarsMax > 0 ? Math.round((s.chapterStars / s.chapterStarsMax) * 100) : 0;
}

export type StatusKind = "call" | "stuck" | "idle" | "done" | "working";

/** 챕터 별 칸의 이름(툴팁 글 · 낭독 글). 안 시작한 학생은 별 0개가 아니라 「시작 전」이다. */
export function gaugeLabel(s: ClassStudent): { text: string; aria: string } {
  if (!s.current) return { text: "시작 전", aria: "시작 전" };
  const text = s.chapter ? `${s.chapter}챕터 별 ${s.chapterStars}개, 최대 ${s.chapterStarsMax}개` : "챕터 밖 단계";
  return { text, aria: `${text} · 전체 별 ${s.stars}개` };
}

/** 상태 칸: 호출 중 · 막힘 · 시작 전 · 깼어요(마지막 실행이 탈출) · 풀이 중. */
export function statusOf(s: ClassStudent): { kind: StatusKind; text: string } {
  if (s.call) return { kind: "call", text: callLabel(s.call) };
  if (s.stuck) return { kind: "stuck", text: "막힘" };
  if (!s.current) return { kind: "idle", text: "시작 전" };
  // 보스방은 기본 판만 탈출하고 다른 판을 놓치면 마지막 끝은 escaped 이지만 출구 별이 없다(다음 층은 잠겨 있다)
  if (s.current.lastEnd === "escaped" && s.current.stars.escape) return { kind: "done", text: "깼어요" };
  return { kind: "working", text: "풀이 중" };
}

/** 힌트 칸: 연 단계 수(「2단계」), 없으면 「—」. */
export function hintLabel(s: ClassStudent): string {
  const n = s.current?.hints.length ?? 0;
  return n === 0 ? "—" : `${n}단계`;
}
