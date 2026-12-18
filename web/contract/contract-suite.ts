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
            if (kind === "solution") assert.equal(actual.missedWorlds, undefined, `모범 답안이 놓친 판 ${actual.missedWorlds}`);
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
