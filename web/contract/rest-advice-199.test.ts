// 5-20 쉬는 값 조언 시험(#199 4): 카드가 말한 값으로 쉬기 줄을 고쳐 실제 엔진(JVM)에서 다시 돌리면 그 장애물을 지나간다.
// 때를 읽는 반복 코드(getTurn 으로 기다리기)는 값을 바꾸면 되풀이 횟수가 달라져 기록 되짚기가 어긋나므로 숫자를 말하지 않아야 한다.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { failNotes } from "../src/app/fail-note.ts";
import { toEditorLine } from "../src/diagnostics-ko.ts";
import { buildSource, computeLayout } from "../src/layout.ts";
import { JvmRunner } from "../src/runner/node/jvm-runner.ts";
import type { Trace } from "../src/runner/types.ts";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..", "..");
const ID = "level-100";
const json = readFileSync(join(root, "levels", `${ID}.json`), "utf8");
const level = JSON.parse(json) as { startCode: string; visible: "run" | "method" | "class" | "file" };
const jvm = new JvmRunner({ classpath: readFileSync(join(root, "engine/build/test-classpath.txt"), "utf8").trim().split(":") });
after(() => jvm.dispose());

const start = buildSource(level.startCode);
const lay = computeLayout(start, level.visible);

async function run(body: string): Promise<{ trace: Trace; source: string }> {
  const source = start.slice(0, lay.shown.start) + body + start.slice(lay.shown.end);
  const c = await jvm.compile(source, { id: ID, json });
  assert.ok(c.compiled, JSON.stringify(c.diagnostics));
  return { trace: await jvm.run(c.compiled, { id: ID, json }, { wallMs: 20_000 }), source };
}
const hitOf = (t: Trace): string | undefined => (t.turns.at(-1)?.changes.find((c) => c.type === "collision") as { id?: string } | undefined)?.id;
function notesOf(t: Trace, source: string): string[] {
  const shown = { start: lay.shown.start, end: source.lastIndexOf("}") };
  return failNotes({ ...t.end, turnList: t.turns }, (l) => toEditorLine(l, source, shown), JSON.parse(json), source);
}

const SPIRAL = `        int n = hero.getShout();
        for (int i = 0; i < 4; i++) {
            hero.step(n);
            hero.turn(Direction.RIGHT);
            n++;
        }
`;
/** 곧은 코드: 쉬기 줄 하나(8번째 줄) */
const STRAIGHT = `${SPIRAL}        hero.step(2);
        hero.rest($R);
        hero.step(10);
`;
/** 같은 줄 하나가 함정 앞·문 앞에서 getTurn 으로 기다리는 반복 코드 */
const LOOPING = `${SPIRAL}        hero.step(2);
        while (hero.getX() < 16) {
            if ((hero.getX() == 3 && hero.getTurn() % 3 != 2) || (hero.getX() == 10 && hero.getTurn() % 5 != 0)) {
                hero.rest($R);
            } else {
                hero.step();
            }
        }
`;
const RESTLINE = (body: string): number => body.split("\n").findIndex((l) => /hero\.rest\(\d+\)/.test(l));

describe("5-20 쉬는 값 조언", () => {
  for (const R of [1, 3, 4, 5]) {
    test(`곧은 코드 rest(${R}): 카드가 말한 값으로 고치면 그 장애물을 지나간다`, async () => {
      const body = STRAIGHT.replaceAll("$R", String(R));
      const { trace, source } = await run(body);
      const hit = hitOf(trace);
      assert.ok(hit, `rest(${R}) 이 장애물에 걸리지 않았다 — 시험 코드를 고친다`);
      const note = notesOf(trace, source).find((n) => /쉬는 줄\(\d+번째 줄\)은 지금 \d+턴이에요/.test(n)) ?? "";
      const values = [...note.matchAll(/(\d+)턴으로 (?:줄이|늘리)/g)].map((m) => Number(m[1]));
      if (/쉬지 않(?:으면|거나)/.test(note)) values.push(0);
      assert.ok(values.length > 0, `말한 값이 없다: ${note}`);
      const lines = body.split("\n");
      for (const v of values) {
        lines[RESTLINE(body)] = lines[RESTLINE(body)].replace(/rest\(\d+\)/, `rest(${v})`);
        const again = await run(lines.join("\n"));
        assert.notEqual(hitOf(again.trace), hit, `rest(${R}) → ${v}: ${hit} 에 또 걸렸다 — 카드: ${note}`);
      }
    });
  }

  for (const R of [1, 2, 5]) {
    test(`때를 읽는 반복 코드 rest(${R}): 틀릴 수 있는 숫자를 말하지 않는다`, async () => {
      const { trace, source } = await run(LOOPING.replaceAll("$R", String(R)));
      assert.equal(hitOf(trace), "t1", "함정에 걸리지 않았다 — 시험 코드를 고친다");
      const all = notesOf(trace, source).join(" / ");
      assert.doesNotMatch(all, /\d+턴으로 (줄이|늘리)|쉬지 않으면|쉬지 않거나/, all);
      assert.match(all, /쉬는 곳을 옮겨 보세요/, all);
    });
  }
});
