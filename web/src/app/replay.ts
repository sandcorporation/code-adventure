// 개발 서버 전용 시험 문: `/?replay=level-001|world|world-fail|gates|level-121|level-141|level-142` — 실행기 없이 만들어 둔 Trace 를 단계 화면에서 재생한다.
import levelJson from "../../../levels/level-001.json";
import traceJson from "../../fixtures/level-001.trace.json";
import worldLevel from "../../fixtures/world.level.json";
import worldFailLevel from "../../fixtures/world-fail.level.json";
import worldTrace from "../../fixtures/world.trace.json";
import worldFailTrace from "../../fixtures/world-fail.trace.json";
import gatesLevel from "../../fixtures/gates.level.json";
import gatesTrace from "../../fixtures/gates.trace.json";
import level121 from "../../../levels/level-121.json";
import level141 from "../../../levels/level-141.json";
import level142 from "../../../levels/level-142.json";
import trace121 from "../../fixtures/level-121.trace.json";
import trace141 from "../../fixtures/level-141.trace.json";
import trace142 from "../../fixtures/level-142.trace.json";
import type { Trace } from "../trace.ts";
import type { App } from "./app.ts";
import type { LevelJson } from "./levels.ts";

const PICKS: Record<string, { level: object; trace: object }> = {
  "level-001": { level: levelJson, trace: traceJson },
  world: { level: worldLevel, trace: worldTrace },
  "world-fail": { level: worldFailLevel, trace: worldFailTrace },
  gates: { level: gatesLevel, trace: gatesTrace },
  "level-121": { level: level121, trace: trace121 },
  "level-141": { level: level141, trace: trace141 },
  "level-142": { level: level142, trace: trace142 },
};

export async function startReplay(app: App, pick: string): Promise<void> {
  const pair = PICKS[pick] ?? PICKS["level-001"];
  const base = pair.level;
  // 세계 시험용 단계에는 편집기 칸이 없다.
  const level = { startCode: "public void run() {\n}", visible: "run", ...base } as unknown as LevelJson;
  const trace = pair.trace as unknown as Trace;
  await app.startReplay(level, trace);
}
