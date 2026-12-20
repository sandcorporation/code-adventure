// 도감: 만난 몬스터와 찾은 보물 카드. 글·모형 ID·여는 조건은 이야기 파일(story.json 의 dex)에 있고, 이 모듈은 읽어 「이 진도로 열린 카드」를 답하는 순수 함수만 둔다.
// 서버가 제출을 재판정해 카드를 열고 저장한다(학생별). 로그인하지 않았을 때는 이 브라우저의 진도로 같은 규칙을 센다.
import { fill, story } from "./app/story-text.ts";
import type { StarKind } from "./app/levels.ts";
import type { Progress } from "./app/progress.ts";

export type CardType = "monster" | "treasure";

export interface DexCard {
  id: string;
  type: CardType;
  name: string;
  /** 카드의 한 줄(보물 카드는 그 층 개념을 말한다) */
  line: string;
  /** 모형 ID(assets.yaml) */
  asset: string;
  /** 이 단계의 이 별을 받으면 열린다 */
  level: string;
  star: StarKind;
}

export const CARDS: readonly DexCard[] = story.dex.cards.map((c) => {
  const name = c.name ?? (c.floor ? story.floors[c.floor - 1]?.boss : undefined);
  if (!name) throw new Error(`story.json: 도감 카드 ${c.id} 의 이름을 알 수 없다`);
  return { id: c.id, type: c.type, name: fill(name), line: fill(c.line), asset: c.asset, level: c.opens.level, star: c.opens.star };
});

export const CARD_GROUPS: readonly { type: CardType; cards: readonly DexCard[] }[] = (["monster", "treasure"] as const).map((type) => ({ type, cards: CARDS.filter((c) => c.type === type) }));

/** 열린 카드: id → 열린 때(ISO). 브라우저 저장소는 때를 모른다(빈 글). */
export type DexFound = ReadonlyMap<string, string>;

/** 이 진도에서 열려야 할 카드(서버가 세는 것과 같은 규칙). */
export function openedBy(p: Progress): DexFound {
  const out = new Map<string, string>();
  for (const c of CARDS) if (p.levels[c.level]?.stars[c.star]) out.set(c.id, "");
  return out;
}

/** 서버 응답 `{found:[{cardId, foundAt}]}` 에서 아는 카드만 읽는다(모르는 id·모양 틀린 줄은 버린다). */
export function readFound(raw: unknown): DexFound {
  const out = new Map<string, string>();
  const list = (raw as { found?: unknown } | null)?.found;
  if (!Array.isArray(list)) return out;
  for (const row of list) {
    const r = (row ?? {}) as { cardId?: unknown; foundAt?: unknown };
    if (typeof r.cardId === "string" && CARDS.some((c) => c.id === r.cardId)) out.set(r.cardId, typeof r.foundAt === "string" ? r.foundAt : "");
  }
  return out;
}
