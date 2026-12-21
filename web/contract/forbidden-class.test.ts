// 쓸 수 없는 클래스는 브라우저 컴파일(TeaVM 안의 javac)에서도 실행하기 전에 막힌다(#214): TeaVM 은 System·Runtime 도 컴파일해 주므로
// 막지 않으면 실행은 되고 서버 제출만 거절돼 컴파일 오류로 세어지지 않는다. 서버 재판정(engine ClassAllowlist)과 같은 정본(class-allowlist.json)을 읽는다.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { explainDiagnostics } from "../src/diagnostics-ko.ts";
import { NodeTeaVmRunner } from "../src/runner/node/node-teavm.ts";

const here = dirname(fileURLToPath(import.meta.url));
const levelsDir = join(resolve(here, "..", ".."), "levels");
// 클래스 파일 검사기는 단계와 무관한 한 벌이라 모든 단계를 돌 까닭이 없다(420건을 한 프로세스에서 돌면 힙이 3.7GB 까지 자란다 — 서버 쪽은 ClassAllowlistTest 가 전부 돈다).
const every = Math.max(Number(process.env.CONTRACT_SAMPLE ?? 1) || 1, 10);
const json = readFileSync(join(levelsDir, "level-001.json"), "utf8");
const wrap = (body: string) => `import kr.sandcorp.dungeon.*;\nimport java.util.*;\n\npublic class Solution extends Adventure {\n    @Override\n    public void run() {\n        ${body}\n    }\n}\n`;

describe("브라우저 컴파일의 클래스 허용 목록", () => {
  const teavm = new NodeTeaVmRunner(join(here, "..", "public", "teavm"));
  before(async () => {
    await teavm.warmUp();
  });
  after(() => teavm.dispose());

  const forbiddenCases: Array<[string, string]> = [
    ['System.out.println("hi");', "쓸 수 없는 클래스를 쓴다: java/io/PrintStream, java/lang/System"],
    ["System.exit(0);", "쓸 수 없는 클래스를 쓴다: java/lang/System"],
    ["Runtime.getRuntime().exit(0);", "쓸 수 없는 클래스를 쓴다: java/lang/Runtime"],
    ["Object o = hero.getClass();", "쓸 수 없는 클래스를 쓴다: java/lang/Class"],
  ];
  for (const [body, message] of forbiddenCases) {
    test(`${body} → 컴파일 단계에서 막는다`, async () => {
      // compile() 이 아니라 check() 로 본다: 같은 build() 가 wasm 을 만들기 전에 막는 자리라서 같은 길이고, 막지 못하는 옛 코드에서는
      // wasm 생성(TeaVM 이 System·PrintStream 을 끌어와 수 GB)을 하지 않고 진단이 비어 바로 실패한다. NodeTeaVmRunner 는 시간·메모리 한도를 못 건다.
      const diagnostics = await teavm.check(wrap(body), { id: "level-001", json });
      assert.deepEqual(diagnostics.map((d) => d.message), [message]);
      const full = wrap(body);
      const start = full.indexOf("        " + body);
      const text = explainDiagnostics(diagnostics, full, { start, end: start + body.length + 9 }).map((d) => d.text).join(" / ");
      assert.match(text, /이 게임에서 쓸 수 없어요\. hero 명령만 써요/);
      assert.doesNotMatch(text, /저장|서버/);
    });
  }

  test("모범 답안·순진한 풀이는 모두 허용 목록 안이다(서버 ClassAllowlistTest 와 같다)", async () => {
    const files = readdirSync(levelsDir)
      .filter((f) => /^level-\d{3}\.(solution|naive)\.java$/.test(f))
      .sort()
      .filter((_, i) => i % every === 0);
    assert.ok(files.length > 0);
    for (const f of files) {
      const id = f.slice(0, 9);
      const lj = readFileSync(join(levelsDir, `${id}.json`), "utf8");
      const errors = (await teavm.check(readFileSync(join(levelsDir, f), "utf8"), { id, json: lj })).filter((d) => d.severity === "error");
      assert.deepEqual(errors, [], `${f}`);
    }
  });
});
