import { WALL_HEIGHT, type AssetId } from "./assets.ts";

/** 장면에 놓을 소품 한 개: 칸 (x, y)·돌림·배율·칸 안 어긋남. */
export interface PropPlacement {
  id: AssetId;
  x: number;
  y: number;
  yaw: number;
  scale: number;
  dx: number;
  dz: number;
}

/** 소품의 배치용 정보: height 는 모형 높이(칸 단위), 삼각형 수는 한 단계의 예산을 센다. */
export interface PropSpec {
  id: AssetId;
  height: number;
  triangles: number;
}

/** 한 단계에서 소품이 쓸 수 있는 삼각형 합. 장면 비용은 삼각형이라 소품에 상한을 둔다. */
export const PROP_TRIANGLE_BUDGET = 3200;
/** 소품이 서는 높이: 벽(반 높이) 위에 선다. */
export const PROP_BASE = WALL_HEIGHT;
/** 장식 막힘 칸의 글자. 엔진에서는 `#` 과 같이 막고, 화면은 그 칸에 장소의 장식 소품을 선다. */
export const DECOR_CELL = "P";
/** 걸을 수 없는 칸의 글자: 벽과 장식 막힘 칸. */
const isBlock = (ch: string | undefined): boolean => ch === "#" || ch === DECOR_CELL;
const MIN_PROPS = 9;
const MAX_PROPS = 18;

const isOpen = (map: readonly string[], x: number, y: number): boolean => {
  const ch = map[y]?.[x];
  return ch !== undefined && !isBlock(ch);
};

/** 단계 id 에서 나오는 씨앗(같은 단계는 늘 같은 배치). */
function seedOf(text: string): number {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 소품을 놓을 수 있는 칸: 벽(`#`) 칸. 걸을 수 있는 칸에는 두지 않는다. 길 가까운 벽 칸이 먼저. */
export function propCells(map: readonly string[]): { near: [number, number][]; far: [number, number][] } {
  const near: [number, number][] = [];
  const far: [number, number][] = [];
  map.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch !== "#") return;
      let touches = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (isOpen(map, x + dx, y + dy)) touches = true;
      (touches ? near : far).push([x, y]);
    }),
  );
  return { near, far };
}

/**
 * 소품이 화면에서 덮는 북쪽 칸 수. 카메라는 남쪽 위에서 약 46° 로 내려다보므로 높이 h 는 화면에서 북쪽으로 0.96·h 칸 밀려 보인다.
 * 소품은 벽 위(PROP_BASE)에 서서 이미 0.48 칸 밀려 있고 발 모양이 반 칸쯤 있으니, 아무리 낮아도 바로 북쪽 칸에 걸친다.
 * 그래서 북쪽 한 칸은 늘 벽이어야 하고, 꼭대기가 높을수록 더 북쪽 칸까지 간다.
 */
export function reach(height: number): number {
  return Math.max(1, Math.ceil((PROP_BASE + height) * 0.96 - 0.25 - 1e-9));
}

/** 소품이 덮을 북쪽 칸이 모두 벽이면 놓을 수 있다(길 위의 물건을 가리지 않는다). */
export function mayStand(map: readonly string[], x: number, y: number, height: number): boolean {
  for (let k = 1; k <= reach(height); k++) if (isOpen(map, x, y - k)) return false;
  return true;
}

/**
 * 한 단계의 소품 배치. 칸은 벽 칸만이고(걸을 수 있는 칸·출구·상자·문·함정 칸은 모두 `#` 이 아니라 걸러진다),
 * 같은 단계는 늘 같은 배치다. 개수는 길 칸 수에 따라 9–16, 이웃한 칸에는 되도록 겹쳐 놓지 않는다.
 */
export function placeProps(map: readonly string[], levelId: string, props: readonly PropSpec[]): PropPlacement[] {
  if (props.length === 0) return [];
  const rand = rng(seedOf(levelId));
  const walkable = map.reduce((n, row) => n + [...row].filter((c) => !isBlock(c)).length, 0);
  const walls = map.reduce((n, row) => n + [...row].filter((c) => c === "#").length, 0);
  const want = Math.max(MIN_PROPS, Math.min(MAX_PROPS, Math.round(Math.max(walkable / 1.2, walls / 12))));
  const { near, far } = propCells(map);
  const shuffle = <T,>(a: T[]): T[] => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  // 길 가까운 벽 칸과 먼 벽 칸을 번갈아 써서 소품이 길 옆에만 몰리지 않게 한다.
  const nearOrder = shuffle(near);
  const farOrder = shuffle(far);
  const order: [number, number][] = [];
  for (let i = 0; i < Math.max(nearOrder.length, farOrder.length); i++) {
    if (i < nearOrder.length) order.push(nearOrder[i]);
    if (i < farOrder.length) order.push(farOrder[i]);
  }
  const out: PropPlacement[] = [];
  let spent = 0;
  const taken = (x: number, y: number, gap: number) => out.some((p) => Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) < gap);
  for (const gap of [2, 1]) {
    for (const [x, y] of order) {
      if (out.length >= want) break;
      if (taken(x, y, gap)) continue;
      const fits = props.filter((p) => mayStand(map, x, y, p.height) && spent + p.triangles <= PROP_TRIANGLE_BUDGET);
      if (fits.length === 0) continue;
      // 키 큰 소품(나무·기둥)은 놓을 수 있는 자리에서 두 배로 뽑아 장면의 키가 들쭉날쭉해지게 한다.
      const bag = fits.flatMap((p) => (p.height > 0.8 ? [p, p] : [p]));
      const pick = bag[Math.floor(rand() * bag.length)];
      spent += pick.triangles;
      out.push({ id: pick.id, x, y, yaw: rand() * Math.PI * 2, scale: 0.9 + rand() * 0.25, dx: (rand() - 0.5) * 0.2, dz: (rand() - 0.5) * 0.2 });
    }
  }
  return out;
}

/** 장식 한 개: 칸 (x, y) 에 서고 돌림만 다르다(바닥 위, 어긋남·배율 없음). */
export interface DecorPlacement {
  id: AssetId;
  x: number;
  y: number;
  yaw: number;
}

/**
 * 장식 막힘 칸(`P`) 마다 장소의 장식 소품 하나. 같은 단계는 늘 같은 배치다. 소품 높이는 벽을 넘지 않는 모형만 쓰므로
 * 길 위의 주인공·상자·출구를 가리지 않는다(시험이 장소 표의 모든 장식 모형 높이를 본다).
 */
export function placeDecor(map: readonly string[], levelId: string, decor: readonly AssetId[]): DecorPlacement[] {
  if (decor.length === 0) return [];
  const rand = rng(seedOf(`${levelId}/decor`));
  const out: DecorPlacement[] = [];
  map.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch !== DECOR_CELL) return;
      out.push({ id: decor[Math.floor(rand() * decor.length)], x, y, yaw: Math.floor(rand() * 4) * (Math.PI / 2) + (rand() - 0.5) * 0.3 });
    }),
  );
  return out;
}
