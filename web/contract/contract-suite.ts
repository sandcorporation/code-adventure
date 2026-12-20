// 실행기 계약 시험: 같은 단계·같은 학생 코드에서 TeaVM 구현의 Trace 가 JVM 직접 실행의 Trace 와 같다.
// 새 실행기를 붙일 때도 이 시험을 통과해야 한다(목록 `runners` 에 더한다).
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { NodeTeaVmRunner } from "../src/runner/node/node-teavm.ts";
import { JvmRunner } from "../src/runner/node/jvm-runner.ts";
import type { LevelSource, Runner, Trace } from "../src/runner/types.ts";
import { judgedTrace } from "../src/app/verdict.ts";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..", "..");
const levelsDir = join(root, "levels");
const LIMITS = { wallMs: 20_000 };

async function traceOf(r: Runner, source: string, level: LevelSource): Promise<Trace> {
  const c = await r.compile(source, level);
  assert.deepEqual(c.diagnostics.filter((d) => d.severity === "error"), [], `${r.name} 컴파일 진단`);
  assert.ok(c.compiled, `${r.name} 가 결과물을 안 돌려줬다`);
  return r.run(c.compiled, level, LIMITS);
}

function levelOf(id: string): LevelSource {
  return { id, json: readFileSync(join(levelsDir, `${id}.json`), "utf8") };
}

// CONTRACT_SAMPLE=N: N 번째 단계마다 하나만(push 검사용). 비우면 모든 단계(전체 검사 full-check). 단계 하나당 컴파일이 CI 에서 4초라 모두 돌면 한도를 넘는다.
const every = Number(process.env.CONTRACT_SAMPLE ?? 1) || 1;
const hasVariants = (id: string) => ((JSON.parse(readFileSync(join(levelsDir, `${id}.json`), "utf8")) as { variants?: unknown[] }).variants?.length ?? 0) > 0;
// 세계 변형이 있는 단계는 표본에서 빠지지 않는다: 판마다 같은 판정을 하는지(TeaVM==JVM)는 이 시험이 지킨다.
const ids = readdirSync(levelsDir)
  .filter((n) => /^level-\d{3}\.json$/.test(n))
  .map((n) => n.replace(/\.json$/, ""))
  .sort()
  .filter((id, i) => i % every === 0 || hasVariants(id));

/**
 * 계약 시험 한 조각: 단계를 shards 조각으로 나눠 shard 번째만 돈다(별도 파일 = 별도 프로세스라 node --test 가 나란히 돌린다).
 * 단계 밖의 시험(끝난 이유·컴파일 오류 줄)은 0번 조각만 돈다.
 */
export function defineContract(shard: number, shards: number): void {
  // `./gradlew :engine:testClasses` 가 쓰는 클래스 경로(엔진 main·test 클래스 + JavaParser 등 jar). JVM 쪽 코드 별 판정이 JavaParser 를 쓴다.
  const jvm = new JvmRunner({
    classpath: readFileSync(join(root, "engine/build/test-classpath.txt"), "utf8").trim().split(":"),
  });
  const teavm = new NodeTeaVmRunner(join(here, "..", "public", "teavm"));

  before(async () => {
    await teavm.warmUp();
  });
  after(() => {
    jvm.dispose();
    teavm.dispose();
  });

  describe("실행기 계약: TeaVM == JVM", () => {
    assert.ok(ids.length > 0, "levels/ 에 단계가 없다");
    for (const id of ids.filter((_, i) => i % shards === shard)) {
      for (const kind of ["solution", "naive"]) {
        test(`${id} ${kind}`, async () => {
          const level = levelOf(id);
          const source = readFileSync(join(levelsDir, `${id}.${kind}.java`), "utf8");
          const expected = await traceOf(jvm, source, level);
          const actual = await traceOf(teavm, source, level);
          assert.deepEqual(actual, expected);
          // 세계 변형: 모범 답안은 모든 판에서 보물, 순진한 풀이는 보물 별을 놓치고 놓친 판 이름이 Trace 에 실린다(두 구현 모두).
          if (hasVariants(id)) {
            if (kind === "solution") {
              assert.equal(actual.missedWorlds, undefined, `모범 답안이 놓친 판 ${actual.missedWorlds}`);
              // 보스방 모범 답안은 그 층 개념을 쓰므로 탈출 별을 받는다(브라우저 판정도 같다, #189)
              if ((JSON.parse(level.json) as { boss?: boolean }).boss) assert.equal(actual.stars.escape, "earned", `보스 모범 답안의 탈출 별 ${actual.stars.escape}`);
            }
            else {
              assert.equal(actual.stars.treasure, "missed");
              assert.ok((actual.missedWorlds?.length ?? 0) > 0, "순진한 풀이가 놓친 판 이름이 없다");
            }
          }
          // 코드 별이 있는 단계는 브라우저에서도 판정한다(pending 이 아니다). 판정 자체는 위 deepEqual 이 JVM 과 맞춘다.
          const hasCodeStar = (JSON.parse(level.json) as { stars?: { code?: unknown } }).stars?.code != null;
          assert.equal(actual.stars.code === "pending", !hasCodeStar, `코드 별 ${actual.stars.code}`);
          // JVM 쪽은 줄 번호가 학생 소스의 hero 호출 줄을 가리킨다(되감기·한 턴 실행이 쓴다). 상수나 엔진 안쪽 줄이면 안 된다.
          const lines = source.split("\n");
          for (const t of expected.turns) {
            assert.ok(t.line >= 1 && /\.\s*[A-Za-z]\w*\s*\(/.test(lines[t.line - 1] ?? ""), `턴 ${t.n} 의 줄 ${t.line} 이 hero 호출 줄이 아니다`);
          }
        });
      }
    }

    const extra = shard === 0 ? test : () => {};
    const level = levelOf(ids[0]);
    const wrap = (body: string) => `import kr.sandcorp.dungeon.*;\npublic class Student extends Adventure {\n    public void run() {\n${body}\n    }\n}\n`;

    extra("코드가 출구 전에 끝나면 failed", async () => {
      const src = wrap("        hero.step();");
      assert.deepEqual((await traceOf(teavm, src, level)).end, (await traceOf(jvm, src, level)).end);
    });

    extra("hero 를 부르는 무한 루프는 턴 한도로 timeout", async () => {
      const src = wrap("        while (true) { hero.turnLeft(); }");
      const a = await traceOf(teavm, src, level);
      assert.equal(a.end.reason, "timeout");
      assert.deepEqual(a, await traceOf(jvm, src, level));
    });

    extra("메서드·이벤트 핸들러·여러 줄 호출 안의 호출도 그 줄을 가리킨다", async () => {
      const src = [
        "import kr.sandcorp.dungeon.*;",
        "public class Student extends Adventure {",
        "    void spin() {",
        "        hero.turnLeft();",
        "        hero",
        "            .turnRight();",
        "    }",
        "    public void onBlocked() {",
        "        hero.turn(Direction.LEFT); // hero.step()",
        '        String s = "hero.step()";',
        "    }",
        "    public void run() {",
        "        spin();",
        "        for (int i = 0; i < 3; i++) hero.step();",
        "        this.hero.step(2);",
        "        hero.step(40);",
        "    }",
        "}",
        "",
      ].join("\n");
      const [j, t] = await Promise.all([traceOf(jvm, src, level), traceOf(teavm, src, level)]);
      assert.deepEqual(t, j);
      const lines = new Set(t.turns.map((x) => x.line));
      for (const l of [4, 6, 9, 14, 15, 16]) assert.ok(lines.has(l), `줄 ${l} 이 Trace 에 없다: ${[...lines]}`);
    });

    extra("enum switch(case NORTH:)와 배열 초기화 {…} 도 두 구현이 같다", async () => {
      const src = wrap(
        "        int[] a = {2, 3};\n        for (int x : a) {\n            switch (hero.getFacing()) {\n                case NORTH: hero.step(x); break;\n                case EAST: hero.step(x); break;\n                default: hero.turnLeft();\n            }\n        }",
      );
      const [j, t] = await Promise.all([traceOf(jvm, src, level), traceOf(teavm, src, level)]);
      assert.ok(j.turns.length > 0);
      assert.deepEqual(t, j);
    });

    // #196 2: 개념을 걸음에 쓰지 않은 보스방 탈출. 호출 스택을 읽는 쪽(JVM = 서버 재판정)만 탈출 별을 막는다 — 브라우저 실행기는 같은 기록에 별을 줄 수 있다.
    // 그래서 로그인 학생의 카드는 서버 판정(judgedTrace)으로 정한다: 화면이 보여 주는 별이 JVM 판정과 같아야 한다.
    for (const [name, id, body] of [
      ["안 도는 while 몸에 tick() 이름만", "level-080", "        boolean never = false;\n        while (never) {\n            tick();\n        }\n        for (int i = 0; i < 300; i++) {\n            tick();\n        }"],
      ["한 줄 꼴 거짓 if", "level-060", "        int n = 0;\n        if (n > 9) tick(); for (int i = 0; i < 300; i++) tick();"],
    ] as const) {
      extra(`보스방 개념 없이 탈출(${name}): 화면이 보여 주는 탈출 별은 서버(JVM) 판정이다`, async () => {
        const tick = [
          "    void tick() {",
          "        boolean wait = hero.isTrapAhead() || hero.isEnemyAhead();",
          "        hero.rest(wait ? 2 : 0);",
          "        boolean b = hero.isBlocked();",
          "        hero.step(wait || b ? 0 : 1);",
          "        for (int q = 0; q < (!wait && b ? 1 : 0); q++) { hero.turnRight(); }",
          "        int twice = !wait && b && hero.isBlocked() ? 2 : 0;",
          "        for (int q = 0; q < twice; q++) { hero.turnLeft(); }",
          "    }",
        ].join("\n");
        const src = `import kr.sandcorp.dungeon.*;\npublic class Student extends Adventure {\n${tick}\n    public void run() {\n${body}\n    }\n}\n`;
        const lv = levelOf(id);
        const [j, t] = await Promise.all([traceOf(jvm, src, lv), traceOf(teavm, src, lv)]);
        assert.equal(j.end.reason, "escaped");
        assert.equal(j.stars.escape, "missed", "서버(JVM)는 개념을 안 쓴 탈출에 별을 주지 않는다");
        const verdict = { stars: j.stars, missed: j.missed ?? {}, corrected: t.stars.escape !== j.stars.escape };
        const shown = judgedTrace(t, verdict);
        assert.equal(shown.stars.escape, j.stars.escape, "화면이 보여 주는 탈출 별");
        assert.deepEqual(shown.missed, j.missed);
      });
    }

    // 5·7층 새 API: 실제 5·7층 단계는 뒤 티켓이 만든다. 단계 데이터를 시험 안에서 만들어 두 구현이 같은 Trace·같은 별을 내는지 본다(변형 판 포함).
    extra("5층 외친 수: 두 구현이 같고, 외친 수를 읽는 풀이만 모든 판의 보물을 줍는다", async () => {
      const corridor = `#S${".".repeat(8)}E#`;
      const wall = "#".repeat(corridor.length);
      const mapOf = (shout: number) => [wall, corridor, [...corridor].map((_, x) => (x === 1 + shout ? "T" : "#")).join(""), wall];
      const lv: LevelSource = {
        id: "level-901",
        json: JSON.stringify({
          id: "level-901", map: mapOf(3), turnLimit: 80, shout: 3,
          variants: [
            { name: "한 마디", map: mapOf(1), shout: 1 },
            { name: "다섯 마디", map: mapOf(5), shout: 5 },
          ],
        }),
      };
      const fetch = (n: string) =>
        `        hero.step(${n});\n        hero.turnRight();\n        hero.step();\n        hero.turnRight();\n        hero.turnRight();\n        hero.step();\n        hero.turnRight();\n        while (hero.canStep()) { hero.step(); }`;
      for (const [name, body, treasure] of [
        ["외친 수", fetch("hero.getShout()"), "earned"],
        ["굳은 수", fetch("3"), "missed"],
      ] as const) {
        const src = wrap(body);
        const [j, t] = await Promise.all([traceOf(jvm, src, lv), traceOf(teavm, src, lv)]);
        assert.equal(j.stars.treasure, treasure, name);
        assert.deepEqual(t, j, name);
      }
    });

    extra("5층 두 문 상태: 두 구현이 같고, 없는 문 번호는 exception", async () => {
      const lv: LevelSource = {
        id: "level-902",
        json: JSON.stringify({
          id: "level-902", map: ["#######", "#S..#E#", "#######"], turnLimit: 40,
          doors: [{ id: "A", x: 2, y: 1, open: 1, closed: 1 }, { id: "B", x: 3, y: 1, open: 1, closed: 2 }],
        }),
      };
      const wait = wrap("        hero.rest();\n        while (!(hero.isDoorOpen(1) && hero.isDoorOpen(2))) { hero.rest(); }\n        hero.turnLeft();");
      const [j, t] = await Promise.all([traceOf(jvm, wait, lv), traceOf(teavm, wait, lv)]);
      assert.equal(j.turns.length, 7); // 둘 다 열린 다음 턴(6) 까지 쉬고 돈다
      assert.deepEqual(t, j);
      const bad = wrap("        hero.isDoorOpen(3);");
      const [bj, bt] = await Promise.all([traceOf(jvm, bad, lv), traceOf(teavm, bad, lv)]);
      assert.equal(bj.end.reason, "exception");
      assert.deepEqual(bt, bj);
    });

    extra("7층 ask()·answer(): 두 구현이 같은 Trace·별을 낸다(맞는 답이면 출구가 열린다)", async () => {
      const map = ["#######", "#S.T.E#", "#######"];
      const json = JSON.stringify({
        id: "level-903", map, turnLimit: 40, ask: { question: 6, answer: 36 },
        variants: [{ name: "작은 수", map, ask: { question: 3, answer: 9 } }],
      });
      const lv: LevelSource = { id: "level-903", json };
      const mine = `import kr.sandcorp.dungeon.*;\npublic class Student extends Adventure {\n    int square(int n) { return n * n; }\n    public void run() {\n        hero.answer(square(hero.ask()));\n        hero.step(4);\n    }\n}\n`;
      const retry = wrap("        hero.step(3);\n        hero.answer(7);\n        hero.answer(36);\n        hero.step();");
      const none = wrap("        hero.step(4);");
      for (const [name, src, end] of [["내 메서드", mine, "escaped"], ["틀리고 다시", retry, "escaped"], ["답 없이", none, "failed"]] as const) {
        const [j, t] = await Promise.all([traceOf(jvm, src, lv), traceOf(teavm, src, lv)]);
        assert.equal(j.end.reason, end, name);
        assert.deepEqual(t, j, name);
      }
      const [j, t] = await Promise.all([traceOf(jvm, mine, lv), traceOf(teavm, mine, lv)]);
      assert.equal(t.turns[0].action, "answer");
      assert.deepEqual(t.turns[0].changes[0], j.turns[0].changes[0]);
      assert.equal(t.turns[0].line, 5); // 줄 번호도 답하기 줄을 가리킨다
    });

    // #193 3: 인자 안에서 걷는 코드(`hero.answer(walkAll() * hero.ask())`)는 안쪽 걸음이 바깥 answer 의 줄 표시를 덮어쓰면 브라우저만 answer 의 줄을 잃는다.
    extra("7층 answer 의 인자 안에서 걷는 풀이: 두 구현이 같은 줄·같은 별을 낸다(둘 다 탈출 별)", async () => {
      const lv = levelOf("level-140");
      const src = [
        "import kr.sandcorp.dungeon.*;",
        "",
        "public class Solution extends Adventure {",
        "    int dive() {",
        "        int n = 0;",
        "        while (hero.canStep()) {",
        "            hero.step();",
        "            n++;",
        "        }",
        "        for (int i = 0; i < 2; i++) {",
        "            hero.turnLeft();",
        "        }",
        "        hero.step(n);",
        "        hero.turnLeft();",
        "        return n;",
        "    }",
        "",
        "    int walkAll() {",
        "        int total = 0;",
        "        while (hero.canStep()) {",
        "            hero.turnLeft();",
        "            if (hero.canStep()) {",
        "                total += dive();",
        "            } else {",
        "                hero.turnRight();",
        "            }",
        "            hero.step();",
        "        }",
        "        return total;",
        "    }",
        "",
        "    @Override",
        "    public void run() {",
        "        hero.answer(walkAll() * hero.ask());",
        "        hero.step();",
        "    }",
        "}",
        "",
      ].join("\n");
      const [j, t] = await Promise.all([traceOf(jvm, src, lv), traceOf(teavm, src, lv)]);
      assert.deepEqual(t, j);
      assert.equal(j.stars.escape, "earned", `서버(JVM) 판정 ${j.stars.escape}`);
      assert.equal(t.stars.escape, "earned", `화면(TeaVM) 판정 ${t.stars.escape}`);
      const answer = t.turns.find((x) => x.action === "answer");
      assert.ok(answer, "answer 턴이 없다");
      assert.equal(answer.line, 34, "answer 턴의 줄이 바깥 호출의 줄이 아니다");
    });

    extra("8층 열쇠 순서 배열: 두 구현이 같고, 순서대로 줍는 풀이만 출구가 열린다", async () => {
      const lv: LevelSource = {
        id: "level-904",
        json: JSON.stringify({
          id: "level-904", map: ["#########", "#S.T...E#", "#########"], turnLimit: 80,
          keys: [{ x: 2, y: 1 }, { x: 4, y: 1 }, { x: 6, y: 1 }], keyOrder: [2, 0, 1],
        }),
      };
      const goTo = "    void goTo(int x) {\n        if (x == hero.getX()) return;\n        Compass want = x > hero.getX() ? Compass.EAST : Compass.WEST;\n        while (hero.getFacing() != want) hero.turnRight();\n        hero.step(Math.abs(x - hero.getX()));\n    }\n";
      const byOrder = `import kr.sandcorp.dungeon.*;\npublic class Student extends Adventure {\n${goTo}    public void run() {\n        int[] xs = {2, 4, 6};\n        int[] order = hero.getKeyOrder();\n        for (int i = 0; i < order.length; i++) {\n            goTo(xs[order[i]]);\n        }\n        goTo(7);\n    }\n}\n`;
      const straight = wrap("        hero.step(6);");
      for (const [name, src, end, missed] of [["순서대로", byOrder, "escaped", undefined], ["곧장", straight, "failed", [0, 1]]] as const) {
        const [j, t] = await Promise.all([traceOf(jvm, src, lv), traceOf(teavm, src, lv)]);
        assert.equal(j.end.reason, end, name);
        assert.deepEqual(j.missedKeys, missed, name);
        assert.deepEqual(t, j, name);
      }
      const [j] = await Promise.all([traceOf(jvm, byOrder, lv)]);
      assert.deepEqual(j.turns.flatMap((x) => x.changes).filter((c) => c.type === "key").map((c) => (c as { id: string }).id), ["2", "0", "1"]);
    });

    extra("10층 주문 이름 Map: 두 구현이 같고, 주문서로 찾은 공방 문만 열린다", async () => {
      const lv: LevelSource = {
        id: "level-905",
        json: JSON.stringify({
          id: "level-905", map: ["#######", "#....E#", "#.#.#.#", "#..S..#", "#######"], heroDir: "N", turnLimit: 80,
          gates: [{ name: "왼문", x: 1, y: 2 }, { name: "가운뎃문", x: 3, y: 2 }, { name: "오른문", x: 5, y: 2 }],
          spellBook: { 불꽃: "가운뎃문", 얼음: "왼문", 번개: "오른문" }, spell: "불꽃",
        }),
      };
      const book = `import kr.sandcorp.dungeon.*;\nimport java.util.Map;\npublic class Student extends Adventure {\n    void face(Compass c) { while (hero.getFacing() != c) hero.turnRight(); }\n    void goTo(int x) {\n        if (x == hero.getX()) return;\n        face(x > hero.getX() ? Compass.EAST : Compass.WEST);\n        hero.step(Math.abs(x - hero.getX()));\n    }\n    public void run() {\n        String spell = hero.getSpell();\n        Map<String, String> book = hero.getSpellBook();\n        String gate = book.get(spell);\n        int x = gate.equals("왼문") ? 1 : gate.equals("가운뎃문") ? 3 : 5;\n        goTo(x);\n        face(Compass.NORTH);\n        hero.cast(spell);\n        hero.step(2);\n        goTo(5);\n    }\n}\n`;
      const fixed = wrap("        hero.cast(\"불꽃\");\n        hero.step(2);\n        hero.turnRight();\n        hero.step(2);");
      for (const [name, src] of [["주문서", book], ["굳은 주문", fixed]] as const) {
        const [j, t] = await Promise.all([traceOf(jvm, src, lv), traceOf(teavm, src, lv)]);
        assert.deepEqual(t, j, name);
        assert.equal(j.end.reason, "escaped", name);
      }
      const [j, t] = await Promise.all([traceOf(jvm, book, lv), traceOf(teavm, book, lv)]);
      const cast = t.turns.find((x) => x.action === "cast");
      assert.ok(cast, "cast 턴이 없다");
      assert.deepEqual(cast.changes, j.turns.find((x) => x.action === "cast")!.changes);
      assert.equal(cast.changes[0].type, "gate");
    });

    extra("학생 코드 예외는 exception", async () => {
      const src = wrap("        int[] a = new int[1];\n        a[2] = 1;");
      const a = await traceOf(teavm, src, level);
      assert.equal(a.end.reason, "exception");
      assert.equal((await traceOf(jvm, src, level)).end.reason, "exception");
    });

    extra("컴파일 오류는 두 구현이 같은 줄을 가리킨다", async () => {
      const src = wrap("        hero.step()\n        hero.step();");
      const [j, t] = await Promise.all([jvm.compile(src, level), teavm.compile(src, level)]);
      assert.equal(j.compiled, undefined);
      assert.equal(t.compiled, undefined);
      const lines = (ds: typeof j.diagnostics) => ds.filter((d) => d.severity === "error").map((d) => d.line);
      // 줄 번호는 학생 편집기 기준(소스 첫 줄 = 1)이다. 어긋나면 진단 원문을 같이 보여 준다.
      assert.deepEqual(lines(j.diagnostics), [4], JSON.stringify(j.diagnostics));
      assert.deepEqual(lines(t.diagnostics), [4], JSON.stringify(t.diagnostics));
    });
  });
}
