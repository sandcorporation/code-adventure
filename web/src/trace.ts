export type Dir = "N" | "E" | "S" | "W";
export interface Cell { x: number; y: number }
export interface Pose extends Cell { dir: Dir }

export interface TraceTurn {
  n: number;
  line: number;
  action: string;
  hero: Pose;
  changes: TraceChange[];
}

/** 세계 변화(docs/trace-format.md). 모르는 type 은 무시한다. */
export type TraceChange =
  | { type: "move" | "blocked"; from: Cell; to: Cell }
  | { type: "turn"; fromDir: Dir; toDir: Dir }
  | { type: "monster"; id: string; from: Cell; to: Cell }
  | { type: "door"; id: string; to: Cell; state: "open" | "closed" }
  | { type: "trap"; id: string; to: Cell; state: "on" | "off" }
  | { type: "collision"; id: string; to: Cell }
  | { type: "answer"; state: "right" | "wrong"; value: number }
  | { type: "key"; id: string; to: Cell; state: "taken" }
  | { type: "gate"; id: string; to: Cell; state: "open" };

export interface TraceInitial {
  monsters: (Cell & { id: string })[];
  doors: (Cell & { id: string; state: "open" | "closed" })[];
  traps: (Cell & { id: string; state: "on" | "off" })[];
  /** 열쇠(번호 `no`). 열쇠가 있는 판에만 있다 */
  keys?: (Cell & { no: number })[];
  /** 닫힌 공방 문. 공방 문이 있는 판에만 있다 */
  gates?: (Cell & { id: string; state: "closed" })[];
}

export interface Trace {
  schema: number;
  level: string;
  initial?: Partial<TraceInitial>;
  turns: TraceTurn[];
  end: { reason: string; turns: number; message: string | null; line?: number };
  stars: Record<string, "earned" | "missed" | "pending">;
  /** 놓친 별마다 빠진 이유 한 줄(엔진이 적는다) */
  missed?: Record<string, string>;
}

export interface LevelData {
  id: string;
  map: string[];
  heroDir?: Dir;
  /** 몬스터 종류 글자만 읽는다(칸은 Trace.initial 이 정본). */
  monsters?: { id: string; kind?: string }[];
  /** 물음(`ask`)이 있는 판: 맞는 답을 하기 전까지 출구가 닫혀 있다 */
  exitLocked?: boolean;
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
