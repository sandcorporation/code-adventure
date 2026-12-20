// 놓친 판 보기: 변형 판의 단계 모양을 만들고(엔진과 같은 합치기), 그 판의 기록에서 틀린 줄을 학생 말로 짚는다. 순수 함수.
import type { LevelJson } from "./levels.ts";
import type { Trace, WorldRun } from "../runner/types.ts";
import { failNotes, FIXED_REST_NOTE } from "./fail-note.ts";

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

/** 문이 닫힌 일을 말하는 실마리 줄(fail-note.ts 의 문 충돌·닫힌 문 막힘·문 앞 되풀이). */
const DOOR_NOTE = /(문이 닫히는 순간|문 칸 위에서|닫힌 문 앞에서 막혀요)/;

/** 놓친 판 이름들: 출구에 못 닿은 판(`missedEscapeWorlds`) 다음 보물을 놓친 판(`missedWorlds`), 같은 판은 한 번. */
export function missedWorldNames(trace: Pick<Trace, "missedWorlds" | "missedEscapeWorlds">): string[] {
  return [...new Set([...(trace.missedEscapeWorlds ?? []), ...(trace.missedWorlds ?? [])])];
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
 * 같은 코드가 기본 판에서는 지나갔는데 이 판에서는 다른 줄을 먼저 실행했다면, 처음 갈라진 줄이 고칠 곳이다
 * (판의 값에 따라 조건이 달리 풀리는 곳). 갈라진 곳이 없거나(같은 줄을 같은 순서로 걸었다) 줄이 안 보이면 null.
 */
function splitNote(turns: { line: number }[], base: { line: number }[], where: (full: number) => string): string | null {
  const n = Math.min(turns.length, base.length);
  for (let i = 0; i < n; i++) {
    if (turns[i].line === base[i].line) continue;
    const at = where(turns[i].line);
    if (!at) return null;
    const was = where(base[i].line);
    return `${at}에서 이 판의 걸음이 처음 기본 판과 달라졌어요${was ? ` · 기본 판에서는 같은 순서에 ${was}을 실행했어요` : ""} · 그 사이에 조건이 판마다 다르게 풀려요 · ${at}이 실행되는 조건과 그 줄이 하는 일을 보세요`;
  }
  return null;
}

/**
 * 놓친 판의 기록에서 학생에게 말할 줄들: 그 판에서 코드가 어디서 틀렸는지(어느 줄인지)와 까닭.
 * 판 전체가 막힌 것이 아니라 같은 코드가 이 판에서만 달리 끝난 것이다. 정답 명령은 말하지 않는다.
 * `toLine`: 전체 소스 줄 → 편집기 줄. `world`: 이 판의 단계 모양({@link worldLevel}).
 */
export function worldNotes(run: WorldRun, toLine: (fullLine: number) => number, world: LevelJson, source: string, baseTurns?: Pick<WorldRun["turns"][number], "line">[]): string[] {
  const where = (full: number): string => {
    const n = toLine(full);
    return n > 0 ? `${n}번째 줄` : "";
  };
  const split = baseTurns ? splitNote(run.turns, baseTurns, where) : null;
  if (run.end.reason !== "escaped") {
    // 기본 판 기록이 있으면 같은 코드가 거기서는 지나갔다(놓친 판): 쉬는 값이 이 판에서만 모자란 것이면 그것이 까닭이라 갈라진 줄 문장보다 앞선다
    const notes = failNotes({ ...run.end, turnList: run.turns }, toLine, world, source, !!baseTurns);
    if (notes.some((n) => n.includes(FIXED_REST_NOTE))) return notes;
    // 문이 닫혀 있을 때 닿아 끝났으면 그것이 까닭이라 갈라진 줄 문장보다 앞선다(「문이 닫히는 순간 …」 · 「닫힌 문 앞에서 막혀요」)
    if (notes.some((n) => DOOR_NOTE.test(n))) return notes;
    // 함정·문·몬스터에 닿아 끝났으면 그 닿은 줄이 까닭이다. 나선처럼 판마다 걸음 수가 다른 앞부분에서 줄이 먼저 갈라졌다는 말이 까닭(worldCause)보다 앞서면 멀쩡한 줄을 탓한다(#201 2)
    if (run.turns[run.turns.length - 1]?.changes.some((c) => c.type === "collision")) return notes;
    return [...(split ? [split] : []), ...notes];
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
 * 이 판이 무엇 때문에 끝났는지 한마디(함정에 걸림·문이 닫힘·몬스터와 부딪힘·턴을 다 씀). 어느 줄이 틀렸는지는 그 뒤 실마리가 말한다.
 * 끝낸 원인을 모르거나(예외·시간 초과·탈출했으나 보물을 놓침) 짚을 게 없으면 null.
 */
export function worldCause(run: WorldRun, world: LevelJson): string | null {
  if (run.end.reason === "timeout") return /턴 한도 \d+/.test(run.end.message ?? "") ? "턴을 다 써서 끝났어요" : null;
  if (run.end.reason !== "failed") return null;
  const hit = run.turns[run.turns.length - 1]?.changes.find((c) => c.type === "collision") as { id?: string } | undefined;
  if (!hit) return null;
  // 단계 파일에 id 를 안 적은 장치는 엔진이 순서대로 d1·t1·m1 로 부른다
  const has = (list: { id?: string }[] | undefined, prefix: string) => list?.some((x, i) => (x.id ?? `${prefix}${i + 1}`) === hit.id);
  if (has(world.traps, "t")) return "함정에 걸려서 끝났어요";
  if (has(world.doors, "d")) return "문이 닫혀서 끝났어요";
  if (has(world.monsters, "m")) return "몬스터와 부딪혀서 끝났어요";
  return null;
}

/**
 * 결과 카드에 판 이름과 함께 실을 한 줄: 놓친 판마다 무엇 때문에 졌는지와 그 판에서 코드가 어디서 틀렸는지(첫 실마리 문장).
 * 이름 칩을 눌러 재생해야만 알 수 있던 것을, 칩 옆에서 바로 읽게 한다. 기록이 없는 판은 뺀다.
 */
export function missedWorldClues(trace: Pick<Trace, "missedWorlds" | "missedEscapeWorlds" | "worldRuns" | "turns">, level: LevelJson, toLine: (fullLine: number) => number, source: string): { name: string; text: string }[] {
  const out: { name: string; text: string }[] = [];
  for (const name of missedWorldNames(trace)) {
    const run = worldRunOf(trace, name);
    const world = worldLevel(level, name);
    if (!run || !world) continue;
    const note = worldNotes(run, toLine, world, source, trace.turns)[0];
    // 판마다 진 까닭(함정·문·몬스터·턴)을 먼저 말하고, 어느 줄이 틀렸는지가 뒤따른다(#197 3)
    const cause = worldCause(run, world);
    const text = [cause, note].filter(Boolean).join(" · ");
    if (text) out.push({ name, text });
  }
  return out;
}

/**
 * 같은 설명을 가진 놓친 판은 한 줄로 묶는다(판 이름만 다르고 문장이 똑같은 것을 판 수만큼 되풀이해 읽히지 않으려고).
 * 이름이 「기본 이름」·「기본 이름 2」·「기본 이름 3」 꼴이면 「기본 이름 1·2·3」, 아니면 「이름·이름」. 처음 나온 순서를 지킨다.
 */
export function groupWorldClues(clues: { name: string; text: string }[]): { name: string; names: string[]; text: string }[] {
  const groups: { names: string[]; text: string }[] = [];
  for (const c of clues) {
    const g = groups.find((x) => x.text === c.text);
    if (g) g.names.push(c.name);
    else groups.push({ names: [c.name], text: c.text });
  }
  return groups.map((g) => ({ name: worldNamesLabel(g.names), names: g.names, text: g.text }));
}

function worldNamesLabel(names: string[]): string {
  if (names.length === 1) return names[0];
  const parts = names.map((n) => /^(.*?)(?: (\d+))?$/.exec(n) as RegExpExecArray);
  const base = parts[0][1];
  const nums = parts.map((m, i) => (m[2] ? Number(m[2]) : i === 0 ? 1 : NaN));
  if (parts.every((m) => m[1] === base) && nums.every((n) => Number.isFinite(n)) && new Set(nums).size === nums.length) return `${base} ${nums.join("·")}`;
  return names.join("·");
}
