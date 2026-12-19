import regionsFile from "../regions.json" with { type: "json" };
import { FIXED_ASSET_IDS, type AssetId } from "./assets.ts";
import { chapterOf, levelNumber } from "./app/levels.ts";
import type { Palette } from "./theme";

/**
 * 장소(지역): 챕터가 장소를 고르고, 장소가 3D 쪽(바닥·벽·소품 모형, 색 덮어쓰기, 빛, 안개)을 고른다.
 * 모형은 assets.yaml 의 ID 로만 부른다 — 팩 파일 이름은 이 코드 어디에도 없다.
 * 학생이 고르는 테마는 UI 색과 장소가 덮어쓰지 않은 3D 색만 맡는다. 단계 JSON 은 장소를 모른다 — 번호로 계산한다.
 */
export interface Region {
  id: string;
  name: string;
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

type RegionFields = Omit<Region, "id" | "name">;
const file = regionsFile as unknown as {
  fallback: string;
  chapters: string[];
  default: RegionFields;
  regions: Record<string, { name: string } & Partial<RegionFields>>;
};

/** 장소 표: 장소마다 기본값 위에 자기 칸을 덮어쓴다. */
export const regions: Record<string, Region> = Object.fromEntries(
  Object.entries(file.regions).map(([id, r]) => [id, { ...file.default, ...r, id } as Region]),
);

/** 장소 표가 부르는 모형 ID 전부(고정 모형 포함): 화면에 나오기 전에 받아 둔다. */
export function regionAssetIds(): AssetId[] {
  const ids = new Set<AssetId>(FIXED_ASSET_IDS);
  for (const r of Object.values(regions)) for (const id of [...Object.values(r.models), ...r.props, ...r.decor]) ids.add(id);
  return [...ids];
}

/** 챕터(1부터) → 장소 id 표. */
export const chapterRegions: readonly string[] = file.chapters;

/**
 * 단계 id 의 장소: 챕터 1–10 단계는 그 챕터, 숨은 던전 `level-9NN` 은 NN 챕터, 그 밖(시험용 단계)은 기본 장소.
 */
export function regionOf(levelId: string): Region {
  const n = levelNumber(levelId);
  const chapter = n === null ? null : n >= 901 && n <= 900 + chapterRegions.length ? n - 900 : chapterOf(n);
  return regions[chapter === null ? file.fallback : chapterRegions[chapter - 1]];
}

/** 테마 토큰 위에 장소가 덮어쓴 3D 칠 색. */
export function regionPalette(region: Region, theme: Palette): Palette {
  return { ...theme, ...region.palette };
}
