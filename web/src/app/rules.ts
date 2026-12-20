// 진행 규칙: 진도 → 열림 상태. DOM·저장소·브라우저 API 를 모르는 순수 함수만 둔다.
// 서버(#17)가 진도를 다시 판정할 때도 같은 함수를 쓴다 — 입력은 Progress(JSON)와 단계 목록뿐이다.
import { CHAPTER_COUNT, Catalog, LEVELS_PER_CHAPTER, STAR_KINDS, bossGateStars, chapterOf, isBossNumber, levelLabel, levelNumber, levelNumberId } from "./levels.ts";
import { eulReul, eunNeun } from "./josa.ts";
import { starsOf, type Progress } from "./progress.ts";

// ── 별·관문 ────────────────────────────────────────────

function starsEarned(p: Progress, id: string): number {
  const s = p.levels[id]?.stars;
  return s ? STAR_KINDS.filter((k) => s[k]).length : 0;
}

function cleared(p: Progress, id: string): boolean {
  return p.levels[id]?.stars.escape === true;
}

/** 챕터 c 에서 지금까지 모은 별. */
export function chapterStars(catalog: Catalog, p: Progress, c: number): number {
  return catalog.chapter(c).reduce((sum, l) => sum + (l ? starsEarned(p, l.id) : 0), 0);
}

export function chapterMaxStars(): number {
  return LEVELS_PER_CHAPTER * STAR_KINDS.length;
}

/**
 * 단계 번호 n 이 열려 있는가.
 * - 맨 앞 단계는 늘 열려 있다.
 * - 보스방(챕터의 20번째)은 챕터 별이 관문(60%)에 닿으면 열린다.
 * - 나머지는 바로 앞 단계(비어 있는 번호는 건너뛴다, 챕터가 바뀌어도 같다)를 풀었으면 열린다.
 */
export function isOpen(catalog: Catalog, p: Progress, n: number): boolean {
  if (!catalog.byNo(n)) return false;
  if (isBossNumber(n)) {
    const c = chapterOf(n);
    return c !== null && chapterStars(catalog, p, c) >= bossGateStars();
  }
  const prev = catalog.prevNumber(n);
  if (prev === null) return true;
  const before = catalog.byNo(prev);
  return before !== undefined && cleared(p, before.id);
}

/** 닫힌 단계 n 의 이유와 여는 조건(열려 있으면 null). 화면이 글·낭독으로 보인다. */
export function lockReason(catalog: Catalog, p: Progress, n: number): string | null {
  const level = catalog.byNo(n);
  if (!level) return "준비 중";
  if (isOpen(catalog, p, n)) return null;
  if (isBossNumber(n)) {
    const c = chapterOf(n) ?? 0;
    return `이 층 별 ${bossGateStars()}개를 모으면 열려요 (지금 ${chapterStars(catalog, p, c)}개)`;
  }
  const prev = catalog.prevNumber(n);
  const before = prev === null ? undefined : catalog.byNo(prev);
  if (before && prev !== null && isBossNumber(prev)) return `앞 층 보스방 ${levelLabel(before.id)} 의 출구 별(모든 판에서 출구 도착)을 받으면 열려요`;
  return before ? `앞 단계 ${levelLabel(before.id)} ${eulReul(levelLabel(before.id))} 풀면 열려요` : "준비 중";
}

/** 잠긴 단계 주소로 들어왔다가 지도로 돌려보낼 때 말할 까닭 한 줄(#183 3). 열려 있으면 null. */
export function enterDeniedNote(catalog: Catalog, p: Progress, id: string): string | null {
  const n = levelNumber(id);
  if (n === null) return null;
  const label = levelLabel(id);
  if (hiddenChapterOf(n) !== null) return "숨은 던전은 그 층의 모든 단계를 별 셋으로 풀면 열려요";
  if (!catalog.byNo(n)) return `${label} ${eunNeun(label)} 아직 준비 중인 단계예요`;
  const why = lockReason(catalog, p, n);
  return why === null ? null : `${label} ${eunNeun(label)} 아직 잠겨 있어요 — ${why}`;
}

// ── 숨은 던전·배지 ─────────────────────────────────────

/** 챕터 c 의 숨은 던전 단계 id: `level-(900+c)`. */
export function hiddenLevelId(c: number): string {
  return levelNumberId(900 + c);
}

/** 단계 번호가 숨은 던전(901–910)이면 그 챕터, 아니면 null. */
export function hiddenChapterOf(n: number): number | null {
  return n > 900 && n <= 900 + CHAPTER_COUNT ? n - 900 : null;
}

/** 챕터의 20단계가 모두 있고 전부 3별로 끝났는가. 이것이 완주 배지이자 숨은 던전의 열쇠다. */
export function chapterComplete(catalog: Catalog, p: Progress, c: number): boolean {
  return catalog.chapter(c).every((l) => l !== null && starsEarned(p, l.id) === STAR_KINDS.length);
}

/** 완주 배지를 받은 챕터들(오름차순). */
export function badges(catalog: Catalog, p: Progress): number[] {
  return Array.from({ length: CHAPTER_COUNT }, (_, i) => i + 1).filter((c) => chapterComplete(catalog, p, c));
}

/** 숨은 던전 단계 id 가 열려 있는가. 숨은 던전이 아닌 id 면 false. */
export function isHiddenOpen(catalog: Catalog, p: Progress, id: string): boolean {
  const n = levelNumber(id);
  const c = n === null ? null : hiddenChapterOf(n);
  return c !== null && catalog.get(id) !== undefined && chapterComplete(catalog, p, c);
}

/** 강사·관리자 계정은 잠금 예외다(역할이 없거나 학생이면 아니다). 서버의 `UnlockRules.exempt` 와 같은 판정. */
export function exemptFromLocks(role?: string | null): boolean {
  return role === "INSTRUCTOR" || role === "ACADEMY_ADMIN";
}

/**
 * 단계 번호 n 의 지도 칸이 열려 있는가: 학생은 `isOpen`, 강사·관리자는 단계가 있으면 늘 열려 있다. 별·진도·열림 소식은 역할과 상관없이 진도 그대로다.
 */
export function isOpenFor(catalog: Catalog, p: Progress, n: number, role?: string | null): boolean {
  return exemptFromLocks(role) ? catalog.byNo(n) !== undefined : isOpen(catalog, p, n);
}

/**
 * 단계 id 를 지금 열 수 있는가(서버가 제출·힌트를 받아 주는가도 같은 판정이다 — 같은 표 `levels/unlock-cases.json` 을 양쪽 시험이 돈다).
 * 강사·관리자는 모두 연다. 학생은 숨은 던전은 열쇠(챕터 완주), 챕터 1–10 의 단계는 지도의 「잠김」과 같은 `isOpen`(보스방은 별 관문, 나머지는 앞 단계 탈출)이다. 그 밖(시험용 번호)은 막지 않는다.
 */
export function canEnter(catalog: Catalog, p: Progress, id: string, role?: string | null): boolean {
  if (exemptFromLocks(role)) return true;
  const n = levelNumber(id);
  if (n === null) return true;
  if (hiddenChapterOf(n) !== null) return isHiddenOpen(catalog, p, id);
  if (chapterOf(n) !== null) return isOpen(catalog, p, n);
  return true;
}

/**
 * 이야기 장면을 볼 수 있나(#194 10). 처음 이야기는 누구나, 층 사이 장면(c 층)·본편 끝은 그 층의 보스방 출구 별을 받은 학생만
 * (본편 끝 글은 10층 보스방을 이긴 뒤의 글이라 1층 학생이 주소를 쳐서 미리 보지 못하게). 강사·관리자는 예외.
 */
export function canSeeScene(p: Progress, scene: "intro" | "end" | number, role?: string | null): boolean {
  if (scene === "intro" || exemptFromLocks(role)) return true;
  const c = scene === "end" ? CHAPTER_COUNT : scene;
  return starsOf(p, levelNumberId(c * LEVELS_PER_CHAPTER)).escape;
}

/** 아직 못 보는 장면 주소로 들어온 학생에게 지도에서 말할 한 줄(#199 7). 층 사이 장면은 그 층 보스를, 본편 끝은 10층 보스를 깨야 열린다. */
export function sceneLockedNote(scene: "intro" | "end" | number): string {
  const c = scene === "end" || scene === "intro" ? CHAPTER_COUNT : scene;
  return `${c}층 보스를 깨면 볼 수 있어요`;
}

/** 진도 → 열림 상태 전부. 서버 재판정은 이 값을 저장된 것과 견준다. */
export interface UnlockState {
  /** 열린 챕터 단계 번호(오름차순) */
  open: number[];
  /** 열린 숨은 던전 단계 id */
  hidden: string[];
  /** 완주 배지를 받은 챕터 */
  badges: number[];
}

export function unlockState(catalog: Catalog, p: Progress): UnlockState {
  const done = badges(catalog, p);
  return {
    open: catalog.numbers.filter((n) => isOpen(catalog, p, n)),
    hidden: done.map(hiddenLevelId).filter((id) => catalog.get(id) !== undefined),
    badges: done,
  };
}

/** 열림 소식: 실행 전 진도와 뒤 진도를 견줘 새로 열린 것. */
export interface UnlockNews {
  /** 새로 열린 보스방 단계 번호 */
  boss: number[];
  /** 이번에 완주 배지를 받은 챕터 */
  badges: number[];
}

export function unlockNews(catalog: Catalog, before: Progress, after: Progress): UnlockNews {
  const a = unlockState(catalog, before);
  const b = unlockState(catalog, after);
  return {
    boss: b.open.filter((n) => isBossNumber(n) && !a.open.includes(n)),
    badges: b.badges.filter((c) => !a.badges.includes(c)),
  };
}

// ── 힌트 ───────────────────────────────────────────────

/** 같은 단계에서 이만큼 실패하면 힌트가 열린다. */
export const HINT_AFTER_FAILS = 3;

/** 보스방은 길이 길어 첫 시도로 맞기 어렵다: 한 번 덜 틀려도 힌트가 열린다. */
export const BOSS_HINT_AFTER_FAILS = 2;

/** 이 단계에서 힌트가 열리는 실패 횟수. */
export function hintAfterFails(id: string): number {
  const n = levelNumber(id);
  return n !== null && isBossNumber(n) ? BOSS_HINT_AFTER_FAILS : HINT_AFTER_FAILS;
}

/** 줄 짚기 → 답안 뼈대 → 강사 호출. 힌트를 써도 별은 깎이지 않는다. */
export const HINT_STEPS = ["line", "skeleton", "teacher"] as const;
export type HintStep = (typeof HINT_STEPS)[number];

export interface HintState {
  fails: number;
  /** 실패가 모여 힌트를 열 수 있다 */
  available: boolean;
  /** 지금까지 연 단계 수(0–3). 연 단계는 다시 볼 수 있다 */
  opened: number;
  /** 다음에 열 단계. 열 수 없거나 다 열었으면 null */
  next: HintStep | null;
}

/** 힌트가 아직 안 열렸을 때 화면이 말하는 까닭. */
export function hintLockedText(fails: number, after: number = HINT_AFTER_FAILS): string {
  return `힌트는 ${Math.max(1, after - fails)}번 더 틀리면 열려요`;
}

export function hintState(p: Progress, id: string): HintState {
  const fails = p.levels[id]?.fails ?? 0;
  const opened = Math.min(HINT_STEPS.length, p.levels[id]?.hints ?? 0);
  const available = fails >= hintAfterFails(id);
  return { fails, available, opened, next: available && opened < HINT_STEPS.length ? HINT_STEPS[opened] : null };
}

/** 힌트를 한 단계 열면 연 단계 수가 얼마가 되는가. 열 수 없으면 null. */
export function nextHintStep(p: Progress, id: string): number | null {
  const s = hintState(p, id);
  return s.next === null ? null : s.opened + 1;
}
