import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buildResult } from "../src/app/result.ts";
import { missedWorldClues, worldCause, worldLevel } from "../src/app/world-notes.ts";
import { toEditorLine } from "../src/diagnostics-ko.ts";
import type { LevelJson } from "../src/app/levels.ts";
import type { Trace } from "../src/runner/types.ts";

// 4-20·5-20 실패 결과 카드는 놓친 판마다 무엇 때문에 졌는지(함정·문·몬스터·턴)를 말한다(#197 3).
// 기록은 실제 엔진으로 받았다: `node --experimental-strip-types scripts/record-fail.ts level-080 b420-monster-worlds <코드 파일>` (fixtures/boss-fail)
interface Fixture {
  level: string;
  shownStart: number;
  source: string;
  end: Trace["end"];
  turns: Trace["turns"];
  stars: Trace["stars"];
  missed?: Trace["missed"];
  missedWorlds?: string[];
  missedEscapeWorlds?: string[];
  worldRuns?: NonNullable<Trace["worldRuns"]>;
}
const here = (p: string) => new URL(p, import.meta.url);
const load = (name: string): Fixture => JSON.parse(readFileSync(here(`../fixtures/boss-fail/${name}.json`), "utf8")) as Fixture;
const levelOf = (id: string): LevelJson => JSON.parse(readFileSync(here(`../../levels/${id}.json`), "utf8")) as LevelJson;

/** 결과 카드가 놓친 판마다 싣는 글(이름 칩 옆 한 줄). */
function cardClues(name: string): { names: string[]; text: string }[] {
  const f = load(name);
  const level = levelOf(f.level);
  const shown = { start: f.shownStart, end: f.source.lastIndexOf("}") };
  const clues = missedWorldClues(f as unknown as Trace, level, (l) => toEditorLine(l, f.source, shown), f.source);
  const model = buildResult(level, f as unknown as Trace, [], clues);
  return model.rows.flatMap((r) => (r.kind === "note" && r.clue ? [r.clue] : []));
}

test("4-20: 몬스터에 부딪혀 놓친 두 판은 카드에서 판 이름과 함께 「몬스터와 부딪혀서 끝났어요」를 말한다", () => {
  const f = load("b420-monster-worlds");
  const rows = cardClues("b420-monster-worlds");
  assert.deepEqual(rows.flatMap((r) => r.names).sort(), [...(f.missedEscapeWorlds ?? [])].sort(), "놓친 판마다 한 줄이 있다");
  for (const r of rows) assert.match(r.text, /^몬스터와 부딪혀서 끝났어요 · /, r.text);
});

test("5-20: 외친 수를 1로 박아 둔 코드는 다른 판에서 턴을 다 써서 끝난다고 판마다 말한다", () => {
  const f = load("b520-hardcoded-shout");
  const rows = cardClues("b520-hardcoded-shout");
  assert.deepEqual(rows.flatMap((r) => r.names).sort(), [...(f.missedEscapeWorlds ?? [])].sort());
  for (const r of rows) assert.match(r.text, /^턴을 다 써서 끝났어요 · /, r.text);
});

test("진 까닭 한마디: 함정에 걸림·문이 닫힘·턴을 다 씀, 모르면 null", () => {
  // 4-20 기본 판 기록(켜진 함정을 밟고 끝남)을 한 판의 기록으로 본다
  const trap = load("b420-trap");
  const run = { name: "기본", end: trap.end, turns: trap.turns } as NonNullable<Trace["worldRuns"]>[number];
  assert.equal(worldCause(run, levelOf(trap.level)), "함정에 걸려서 끝났어요");
  const door = load("door-first");
  assert.equal(worldCause({ name: "기본", end: door.end, turns: door.turns } as never, levelOf(door.level)), "문이 닫혀서 끝났어요");
  const limit = load("b520-hardcoded-shout").worldRuns?.[0] as NonNullable<Trace["worldRuns"]>[number];
  assert.equal(worldCause(limit, worldLevel(levelOf("level-100"), limit.name) as LevelJson), "턴을 다 써서 끝났어요");
  assert.equal(worldCause({ ...limit, end: { reason: "exception", turns: 3, message: "x" } }, levelOf("level-100")), null);
});

// #201 2: 함정에 닿아 끝난 판의 카드는 까닭(함정)에 이어 그 함정에 닿은 줄을 짚는다. 걸음 수만 판마다 다른 나선의 첫 줄(3번째 줄)이 「조건이 판마다 다르게 풀려요」라며 앞서면 까닭과 어긋난다.
// 5-20 에서 함정을 안 살피는 코드(isEnemyAhead 만 봄)는 큰 나선 판 (4)에서 함정에 걸리는데, 기본 판과 줄이 처음 갈라지는 곳은 판마다 걸음 수가 다른 나선(hero.step(n))이라 그 줄이 틀렸다고 말했다.
test("5-20: 함정에 걸려 끝난 판은 까닭에 이어 함정에 닿은 줄을 말하고, 나선의 줄이 처음 갈라졌다는 말이 앞서지 않는다", () => {
  const rows = cardClues("b520-world-trap");
  assert.equal(rows.length, 1);
  const text = rows[0].text;
  assert.match(text, /^함정에 걸려서 끝났어요 · 15번째 줄 · 함정이 켜지는 순간 함정 칸에 서 있었어요/, text);
  assert.doesNotMatch(text, /처음 기본 판과 달라졌어요/, text);
});
