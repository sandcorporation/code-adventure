// 개발 서버 전용 시험 문: `/?replay=level-001|world|world-fail` — 실행기 없이 만들어 둔 Trace 를 단계 화면에서 재생한다.
import levelJson from "../../../levels/level-001.json";
import traceJson from "../../fixtures/level-001.trace.json";
import worldLevel from "../../fixtures/world.level.json";
import worldFailLevel from "../../fixtures/world-fail.level.json";
import worldTrace from "../../fixtures/world.trace.json";
import worldFailTrace from "../../fixtures/world-fail.trace.json";
import type { Trace } from "../trace.ts";
import type { App } from "./app.ts";
import type { LevelJson } from "./levels.ts";

export async function startReplay(app: App, pick: string): Promise<void> {
  const base = pick === "world" ? worldLevel : pick === "world-fail" ? worldFailLevel : levelJson;
  // 세계 시험용 단계에는 편집기 칸이 없다.
  const level = { startCode: "public void run() {\n}", visible: "run", ...base } as unknown as LevelJson;
  const trace = (pick === "world" ? worldTrace : pick === "world-fail" ? worldFailTrace : traceJson) as unknown as Trace;
  await app.startReplay(level, trace);
}
