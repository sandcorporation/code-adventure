// 실행하기 전의 장면: 단계 데이터만으로 「0 턴」 모습(몬스터·문·함정의 처음 칸과 상태)을 가진 빈 Trace 를 만든다.
// 엔진이 Trace.initial 에 적는 것과 같아야 한다(web/test/preview.test.ts 가 세계 시험용 Trace 와 맞춘다).
import type { LevelJson } from "./levels.ts";
import type { LevelData, Trace } from "../trace.ts";

export function previewTrace(level: LevelJson): Trace {
  const cycleOn = (phase: number | undefined, on: number, off: number) => ((phase ?? 0) % (on + off)) < on;
  return {
    schema: 1,
    level: level.id,
    initial: {
      monsters: (level.monsters ?? []).map((m, i) => ({ id: m.id ?? `m${i + 1}`, x: m.path[0][0], y: m.path[0][1] })),
      doors: (level.doors ?? []).map((d, i) => ({
        id: d.id ?? `d${i + 1}`,
        x: d.x,
        y: d.y,
        state: cycleOn(d.phase, d.open, d.closed) ? ("open" as const) : ("closed" as const),
      })),
      traps: (level.traps ?? []).map((t, i) => ({
        id: t.id ?? `t${i + 1}`,
        x: t.x,
        y: t.y,
        state: cycleOn(t.phase, t.on, t.off) ? ("on" as const) : ("off" as const),
      })),
      // 열쇠·공방 문은 있는 판에만 적는다(엔진 Trace.initial 과 같다)
      ...(level.keys?.length ? { keys: level.keys.map((k, i) => ({ no: i, x: k.x, y: k.y })) } : {}),
      ...(level.gates?.length ? { gates: level.gates.map((g) => ({ id: g.name, x: g.x, y: g.y, state: "closed" as const })) } : {}),
    },
    turns: [],
    end: { reason: "pending", turns: 0, message: null },
    stars: {},
  };
}

/** Stage 가 읽는 단계 모양(몬스터 id 를 채운다). */
export function toLevelData(level: LevelJson): LevelData {
  return {
    id: level.id,
    map: level.map ?? [],
    heroDir: level.heroDir,
    monsters: (level.monsters ?? []).map((m, i) => ({ id: m.id ?? `m${i + 1}`, kind: m.kind })),
    exitLocked: !!level.ask,
  };
}
