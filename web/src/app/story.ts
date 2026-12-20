// 이야기 장면: 이야기 파일(story-text.ts)의 글을 장면으로 조립한다.
import { chapterOf, CHAPTER_COUNT, LEVELS_PER_CHAPTER } from "./levels.ts";
import { fill, placeName, story } from "./story-text.ts";
export { fill, placeName } from "./story-text.ts";

/** 장면 하나: `intro` 처음 이야기 · 숫자 c 는 c층을 깬 뒤 · `end` 본편 끝(10층 보스를 이긴 뒤). */
export type SceneId = "intro" | "end" | number;

export interface Scene {
  id: SceneId;
  /** 제목 위 작은 줄 */
  eyebrow: string;
  title: string;
  lines: string[];
}

export function scene(id: SceneId): Scene {
  if (id === "intro") return { id, eyebrow: fill("{school}"), title: fill("{book}"), lines: story.intro.lines.map(fill) };
  if (id === "end") {
    return { id, eyebrow: placeName(CHAPTER_COUNT), title: fill("{book}"), lines: [...story.ending.lines, story.ending.foreshadow].map(fill) };
  }
  return { id, eyebrow: `${id} → ${id + 1}`, title: placeName(id + 1), lines: story.floors[id - 1].after.map(fill) };
}

/** 본편 끝 글의 복선 한 줄(채운 글). */
export const foreshadowLine = (): string => fill(story.ending.foreshadow);

/** 장면 id 가 있는 장면인가(주소에서 읽은 값을 거른다). */
export function isSceneId(id: unknown): id is SceneId {
  return id === "intro" || id === "end" || (typeof id === "number" && Number.isInteger(id) && id >= 1 && id < CHAPTER_COUNT);
}

/** 단계 n 을 처음 깼을 때 그 뒤에 보일 장면. 층의 보스방(각 층 20번째)만: 1–9층은 층 사이 장면, 10층은 본편 끝. 그 밖은 없다. */
export function sceneAfterClear(n: number, firstClear: boolean): SceneId | null {
  const c = chapterOf(n);
  if (!firstClear || c === null || n % LEVELS_PER_CHAPTER !== 0) return null;
  return c < CHAPTER_COUNT ? c : "end";
}

/**
 * 이번 실행이 끝난 뒤 보일 층 사이 장면(깼을 때만). 층 깨기 소리도 이때 난다: 층 전체 3별(완주 배지)이 아니라
 * 보스 탈출 별을 처음 받는 때가 층 사이 장면과 같다(#190).
 */
export function sceneAfterRun(n: number | null, cleared: boolean, firstEscape: boolean): SceneId | null {
  return cleared && n !== null ? sceneAfterClear(n, firstEscape) : null;
}
