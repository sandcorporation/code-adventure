export type Dir = "N" | "E" | "S" | "W";
export interface Cell { x: number; y: number }
export interface Pose extends Cell { dir: Dir }

export interface TraceTurn {
  n: number;
  line: number;
  action: string;
  hero: Pose;
  changes: unknown[];
}

export interface Trace {
  schema: number;
  level: string;
  turns: TraceTurn[];
  end: { reason: string; turns: number; message: string | null };
  stars: Record<string, "earned" | "missed" | "pending">;
}

export interface LevelData {
  id: string;
  map: string[];
  heroDir?: Dir;
}

/** 지도에서 모험가 시작 칸·출구 칸을 찾는다. */
export function findCell(map: string[], ch: string): Cell {
  for (let y = 0; y < map.length; y++) {
    const x = map[y].indexOf(ch);
    if (x >= 0) return { x, y };
  }
  throw new Error(`지도에 ${ch} 가 없다`);
}

export function startPose(level: LevelData): Pose {
  return { ...findCell(level.map, "S"), dir: level.heroDir ?? "E" };
}
