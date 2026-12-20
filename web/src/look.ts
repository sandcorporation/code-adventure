// 모험가 꾸미기(투구·망토·색): 고를 값·이름·열리는 별 수는 이야기 파일(story.json), 색 값은 theme.json(heroColors) 에 있다.
// 이 모듈은 그 값을 읽어 「지금 별로 고를 수 있나」를 답하는 순수 함수만 둔다. 별은 쓰지 않는다 — 모은 별 수를 문턱과 견줄 뿐이다.
import themeFile from "../../theme.json" with { type: "json" };
import { story } from "./app/story-text.ts";
import { STAR_KINDS } from "./app/levels.ts";
import type { Progress } from "./app/progress.ts";

export type SlotId = "helmet" | "cape" | "color";
export const SLOT_IDS: readonly SlotId[] = ["helmet", "cape", "color"];

export interface LookOption {
  id: string;
  name: string;
  /** 이만큼 모으면 열린다(0 이면 처음부터) */
  stars: number;
  /** 장비 모형 ID(assets.yaml). 없으면 주인공 모형이 원래 가진 것(또는 색)이다 */
  asset?: string;
}

export interface LookSlot {
  id: SlotId;
  name: string;
  options: LookOption[];
}

/** 고른 모양: 칸마다 값 id 하나. */
export type Look = Record<SlotId, string>;

export const SLOTS: readonly LookSlot[] = SLOT_IDS.map((id) => {
  const slot = story.cosmetics.slots.find((s) => s.id === id);
  if (!slot || slot.options.length === 0 || slot.options[0].stars !== 0) throw new Error(`story.json: 꾸미기 칸 ${id} 의 맨 앞 값(기본)은 별 0 에서 열려야 한다`);
  return { id, name: slot.name, options: slot.options };
});

/** 칸마다 맨 앞 값(별 0): 아무것도 고르지 않았을 때의 모양. */
export const DEFAULT_LOOK: Look = Object.fromEntries(SLOTS.map((s) => [s.id, s.options[0].id])) as Look;

const slotOf = (id: SlotId): LookSlot => SLOTS.find((s) => s.id === id)!;

export function optionOf(slot: SlotId, id: string): LookOption | undefined {
  return slotOf(slot).options.find((o) => o.id === id);
}

/** 모은 별이 이 값의 문턱을 넘었나(모르는 값은 false). */
export function isUnlocked(slot: SlotId, id: string, stars: number): boolean {
  const o = optionOf(slot, id);
  return !!o && stars >= o.stars;
}

/** 모은 별 수: 진도에 적힌 모든 단계의 별(탈출·보물·코드)을 센다. 서버가 세는 것과 같다. */
export function totalStars(p: Progress): number {
  let n = 0;
  for (const level of Object.values(p.levels)) for (const k of STAR_KINDS) if (level.stars[k]) n++;
  return n;
}

/** 저장돼 있던 글·서버 값을 모양으로 읽는다. 모르거나 아직 잠긴 값은 그 칸의 기본으로 되돌린다. */
export function cleanLook(raw: unknown, stars: number): Look {
  const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out = { ...DEFAULT_LOOK };
  for (const id of SLOT_IDS) {
    const v = src[id];
    if (typeof v === "string" && isUnlocked(id, v, stars)) out[id] = v;
  }
  return out;
}

/** 이 모양을 그리는 데 받아야 할 장비 모형 ID 들. */
export function gearAssetIds(look: Look): string[] {
  return SLOT_IDS.flatMap((id) => optionOf(id, look[id])?.asset ?? []);
}

/** 모든 값의 장비 모형 ID(꾸미기 화면이 미리 받는다). */
export function allGearAssetIds(): string[] {
  return SLOTS.flatMap((s) => s.options.flatMap((o) => o.asset ?? []));
}

/** 색 칸에서 고른 값의 3D 색 `#rrggbb`. 기본이면 null(테마의 주인공 색을 쓴다). */
export function heroColor(look: Look): string | null {
  const colors = (themeFile as unknown as { heroColors: Record<string, string> }).heroColors;
  return colors[look.color] ?? null;
}

export function sameLook(a: Look, b: Look): boolean {
  return SLOT_IDS.every((id) => a[id] === b[id]);
}
