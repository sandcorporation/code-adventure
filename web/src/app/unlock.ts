// 어느 단계가 열려 있는가. 진도 → 열림 상태를 고르는 규칙을 한 곳에 둔다(보스방 관문·숨은 던전은 #15 가 여기에 잇는다).
import { Catalog, STAR_KINDS, bossGateStars, chapterOf, isBossNumber, LEVELS_PER_CHAPTER, type LevelJson } from "./levels.ts";
import { isCleared, starCount, type Progress } from "./progress.ts";

/** 챕터 c 에서 지금까지 모은 별. */
export function chapterStars(catalog: Catalog, p: Progress, c: number): number {
  return catalog.chapter(c).reduce((sum, l) => sum + (l ? starCount(p, l.id) : 0), 0);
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
  return before !== undefined && isCleared(p, before.id);
}

/** 이어서 풀 단계: 열려 있으면서 아직 못 푼 가장 앞 단계. 다 풀었으면 마지막 단계. */
export function nextToPlay(catalog: Catalog, p: Progress): LevelJson | undefined {
  for (const n of catalog.numbers) {
    const l = catalog.byNo(n)!;
    if (isOpen(catalog, p, n) && !isCleared(p, l.id)) return l;
  }
  const last = catalog.numbers[catalog.numbers.length - 1];
  return last === undefined ? undefined : catalog.byNo(last);
}

/** 이 단계 다음에 가는 단계(열려 있을 때만). 없으면 null. */
export function nextAfter(catalog: Catalog, p: Progress, id: string, n: number | null): LevelJson | null {
  if (n === null) return null;
  const next = catalog.nextNumber(n);
  if (next === null || !isOpen(catalog, p, next)) return null;
  const l = catalog.byNo(next);
  return l && l.id !== id ? l : null;
}
