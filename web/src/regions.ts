import regionsFile from "../regions.json" with { type: "json" };
import { FIXED_ASSET_IDS, type AssetId } from "./assets.ts";
import { chapterOf, levelNumber } from "./app/levels.ts";
import type { Palette } from "./theme";

/**
 * 장소(지역): 챕터가 장소를 고르고, 장소가 3D 쪽(바닥·벽·소품 모형, 색 덮어쓰기, 빛, 안개)을 고른다.
 * 모형은 assets.yaml 의 ID 로만 부른다 — 팩 파일 이름은 이 코드 어디에도 없다.
 * 장소 이름은 이야기 파일(story.json)에 있다. 학생이 고르는 테마는 UI 색과 장소가 덮어쓰지 않은 3D 색만 맡는다. 단계 JSON 은 장소를 모른다 — 번호로 계산한다.
 */
export interface Region {
  id: string;
  models: { floor: AssetId; wall: AssetId; /** 벽 칸 밑 바닥. 없으면 길 바닥 모형과 같다. */ base?: AssetId };
  /** 벽 칸 위에 놓는 소품 ID 들(걸을 수 있는 칸에는 두지 않는다). 비면 소품이 없다. */
  props: AssetId[];
  /** 장식 막힘 칸(`P`) 위에 서는 소품 ID 들. 엔진에는 벽인 칸이라 걸을 수 없다. 높이는 벽(WALL_HEIGHT)을 넘지 않는다. */
  decor: AssetId[];
  /** 테마 값을 덮어쓰는 3D 색(scene-bg·floor·floor2·wall·acc 처럼 3D 가 읽는 토큰). 비면 테마의 것을 쓴다. */
  palette: Palette;
  light: {
    ambient: { color: string; intensity: number };
    sun: { color: string; intensity: number; position: [number, number, number] };
  };
  /** 칸 단위 거리에서 선형으로 섞이는 안개. 없으면 null. */
  fog: { color: string; near: number; far: number } | null;
}

type RegionFields = Omit<Region, "id">;
type RegionEntry = { /** 다른 장소 위에 덮어쓴다(보스방·숨은 던전). 모형·색·빛은 칸마다 덮어쓰고, 안 적은 것은 그 장소 것이다. */ extends?: string } & Partial<Omit<RegionFields, "models" | "palette">> & {
    models?: Partial<Region["models"]>;
    palette?: Palette;
  };
const file = regionsFile as unknown as {
  fallback: string;
  chapters: string[];
  /** 장소 id → 그 장소 안의 보스방(각 층 20번째)·숨은 던전 장소 id. 1–3층만 있다(4–10층 장소는 20번째도 같은 모습). */
  variants: Record<string, { boss: string; hidden: string }>;
  default: RegionFields;
  regions: Record<string, RegionEntry>;
};

/** 장소 표: 장소마다 기본값 위에 자기 칸을 덮어쓴다. `extends` 가 있으면 그 장소 위에 덮어쓴다. */
export const regions: Record<string, Region> = {};
const build = (id: string): Region => {
  if (regions[id]) return regions[id];
  const { extends: from, ...own } = file.regions[id];
  const base: Partial<RegionFields> = from ? build(from) : file.default;
  const region = {
    ...file.default,
    ...base,
    ...own,
    models: { ...file.default.models, ...base.models, ...own.models },
    palette: { ...base.palette, ...own.palette },
    id,
  } as Region;
  regions[id] = region;
  return region;
};
for (const id of Object.keys(file.regions)) build(id);

/** 장소 한 곳이 부르는 모형 ID(고정 모형 포함). 장소를 안 주면 장소 표 전부다. 층 화면은 자기 장소의 것만 기다리고 나머지는 뒤에서 받는다. */
export function regionAssetIds(only?: Region): AssetId[] {
  const ids = new Set<AssetId>(FIXED_ASSET_IDS);
  for (const r of only ? [only] : Object.values(regions)) for (const id of [...Object.values(r.models), ...r.props, ...r.decor]) ids.add(id);
  return [...ids];
}

/** 챕터(1부터) → 장소 id 표. */
export const chapterRegions: readonly string[] = file.chapters;

/**
 * 단계 id 의 장소: 챕터 1–10 단계는 그 챕터, 숨은 던전 `level-9NN` 은 NN 챕터, 그 밖(시험용 단계)은 기본 장소.
 * 1–3층의 보스방(각 층 20번째)과 숨은 던전은 같은 장소 안의 다른 모습(조명·소품·바닥 무늬)이다.
 */
export function regionOf(levelId: string): Region {
  const n = levelNumber(levelId);
  const hidden = n !== null && n >= 901 && n <= 900 + chapterRegions.length;
  const chapter = n === null ? null : hidden ? n - 900 : chapterOf(n);
  if (chapter === null) return regions[file.fallback];
  const place = chapterRegions[chapter - 1];
  const variant = file.variants[place];
  if (variant && hidden) return regions[variant.hidden];
  if (variant && n !== null && !hidden && n % 20 === 0) return regions[variant.boss];
  return regions[place];
}

/** 테마 토큰 위에 장소가 덮어쓴 3D 칠 색. */
export function regionPalette(region: Region, theme: Palette): Palette {
  return { ...theme, ...region.palette };
}
