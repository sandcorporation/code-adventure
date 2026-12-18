// 화면이 쓰는 열림 도우미. 열림 규칙 자체(관문·숨은 던전·배지·힌트)는 순수 모듈 rules.ts 에 있다.
import type { Catalog, LevelJson } from "./levels.ts";
import { isCleared, type Progress } from "./progress.ts";
import { isOpen } from "./rules.ts";

export { chapterMaxStars, chapterStars, isOpen } from "./rules.ts";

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
