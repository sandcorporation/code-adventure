// 놓친 판 보기: 변형 판의 단계 모양을 만들고(엔진과 같은 합치기), 그 판의 기록에서 틀린 줄을 학생 말로 짚는다. 순수 함수.
import type { LevelJson } from "./levels.ts";
import type { Trace, WorldRun } from "../runner/types.ts";
import { failNotes } from "./fail-note.ts";

/** 변형 판이 기본 판 위에 덮어쓸 수 있는 칸(엔진 `Level.VARIANT_KEYS` 와 같다). */
export const VARIANT_KEYS = ["map", "heroDir", "turnLimit", "monsters", "doors", "traps", "shout", "ask", "keys", "keyOrder", "gates", "spell", "spellBook"];

/** 이름이 `name` 인 변형 판의 완전한 단계(기본 판에 변형 칸을 덮어쓴 것). 변형은 변형을 갖지 않는다. 그런 판이 없으면 null. */
export function worldLevel(level: LevelJson, name: string): LevelJson | null {
  const v = level.variants?.find((w) => w.name === name);
  if (!v) return null;
  const { variants: _variants, ...base } = level;
  const merged: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(v)) if (VARIANT_KEYS.includes(key)) merged[key] = value;
  return merged as unknown as LevelJson;
}

/** 놓친 판 `name` 에서 돌린 기록. 없으면 null. */
export function worldRunOf(trace: Pick<Trace, "missedWorlds" | "worldRuns">, name: string): WorldRun | null {
  return trace.worldRuns?.find((w) => w.name === name) ?? null;
}

/** 보물 칸(`T`). 없으면 null. */
function treasureCell(map: string[] | undefined): { x: number; y: number } | null {
  for (let y = 0; y < (map?.length ?? 0); y++) {
    const x = (map as string[])[y].indexOf("T");
    if (x >= 0) return { x, y };
  }
  return null;
}

/**
 * 놓친 판의 기록에서 학생에게 말할 줄들: 그 판에서 코드가 어디서 틀렸는지(어느 줄인지)와 까닭.
 * 판 전체가 막힌 것이 아니라 같은 코드가 이 판에서만 달리 끝난 것이다. 정답 명령은 말하지 않는다.
 * `toLine`: 전체 소스 줄 → 편집기 줄. `world`: 이 판의 단계 모양({@link worldLevel}).
 */
export function worldNotes(run: WorldRun, toLine: (fullLine: number) => number, world: LevelJson, source: string): string[] {
  const where = (full: number): string => {
    const n = toLine(full);
    return n > 0 ? `${n}번째 줄` : "";
  };
  if (run.end.reason !== "escaped") {
    return failNotes({ ...run.end, turnList: run.turns }, toLine, world, source);
  }
  // 탈출은 했는데 보물을 밟지 못했다: 보물 칸에 가장 가까이 갔을 때의 줄을 짚는다
  const t = treasureCell(world.map);
  if (!t || run.turns.length === 0) return ["이 판에서는 보물을 밟지 못했어요"];
  let best = run.turns[0];
  let bestD = Infinity;
  for (const turn of run.turns) {
    const d = Math.abs(turn.hero.x - t.x) + Math.abs(turn.hero.y - t.y);
    if (d < bestD) {
      best = turn;
      bestD = d;
    }
  }
  const at = where(best.line);
  return [`이 판에서는 보물을 밟지 못하고 지나갔어요${at ? ` · 보물 칸에 가장 가까이 간 때는 ${at}이에요 · 그 줄의 걸음이 이 판의 길과 맞는지 보세요` : ""}`];
}

/**
 * 결과 카드에 판 이름과 함께 실을 한 줄: 놓친 판마다 그 판에서 코드가 어디서 틀렸는지(첫 실마리 문장).
 * 이름 칩을 눌러 재생해야만 알 수 있던 것을, 칩 옆에서 바로 읽게 한다. 기록이 없는 판은 뺀다.
 */
export function missedWorldClues(trace: Pick<Trace, "missedWorlds" | "worldRuns">, level: LevelJson, toLine: (fullLine: number) => number, source: string): { name: string; text: string }[] {
  const out: { name: string; text: string }[] = [];
  for (const name of trace.missedWorlds ?? []) {
    const run = worldRunOf(trace, name);
    const world = worldLevel(level, name);
    if (!run || !world) continue;
    const text = worldNotes(run, toLine, world, source)[0];
    if (text) out.push({ name, text });
  }
  return out;
}
