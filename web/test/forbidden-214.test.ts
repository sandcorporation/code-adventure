// #214 1·2: 쓸 수 없는 클래스(System·Runtime…)는 진도 저장 실패가 아니라 학생이 고칠 코드로 말한다.
import assert from "node:assert/strict";
import { test } from "node:test";
import { explainDiagnostics } from "../src/diagnostics-ko.ts";
import { forbiddenClassesOf, forbiddenMessage } from "../src/runner/forbidden.ts";

const wrap = (body: string) => `import kr.sandcorp.dungeon.*;\nimport java.util.*;\n\npublic class Solution extends Adventure {\n    @Override\n    public void run() {\n        ${body}\n    }\n}\n`;
const explain = (body: string, classes: string[]) => {
  const full = wrap(body);
  const start = full.indexOf("        " + body);
  return explainDiagnostics([{ severity: "error", line: -1, column: -1, message: forbiddenMessage(classes) }], full, { start, end: start + body.length + 9 }, undefined, { easy: true }).map((d) => d.text);
};

test("진단 문장은 서버 실행기·브라우저 컴파일이 같은 글로 내고 클래스 이름들로 되읽힌다", () => {
  assert.equal(forbiddenMessage(["java/io/PrintStream", "java/lang/System"]), "쓸 수 없는 클래스를 쓴다: java/io/PrintStream, java/lang/System");
  assert.deepEqual(forbiddenClassesOf("쓸 수 없는 클래스를 쓴다: java/io/PrintStream, java/lang/System"), ["java/io/PrintStream", "java/lang/System"]);
  assert.equal(forbiddenClassesOf("';' expected"), null);
});

test("System.out 은 그 줄을 짚어 이 게임에서 쓸 수 없다고 말하고 저장 실패 말투가 없다", () => {
  const out = explain('System.out.println("hi");', ["java/io/PrintStream", "java/lang/System"]);
  assert.deepEqual(out, ["1번째 줄: System.out 같은 건 이 게임에서 쓸 수 없어요. hero 명령만 써요"]);
});

test("System.exit · Runtime · 이름이 안 보이는 것도 같은 문장 꼴이다", () => {
  assert.deepEqual(explain("System.exit(0);", ["java/lang/System"]), ["1번째 줄: System.exit 같은 건 이 게임에서 쓸 수 없어요. hero 명령만 써요"]);
  assert.deepEqual(explain("Runtime.getRuntime().exit(0);", ["java/lang/Runtime"]), ["1번째 줄: Runtime 같은 건 이 게임에서 쓸 수 없어요. hero 명령만 써요"]);
  // 클래스 이름이 코드에 안 나오면(getClass()) 줄 없이 말한다
  assert.deepEqual(explain("Object o = hero.getClass();", ["java/lang/Class"]), ["Class 같은 건 이 게임에서 쓸 수 없어요. hero 명령만 써요"]);
  // 주석·글자 속 이름은 줄로 잡지 않는다
  assert.deepEqual(explain('// System.exit 는 못 써요\n        Object o = hero.getClass(); String s = "System.out";', ["java/lang/Class"]), ["Class 같은 건 이 게임에서 쓸 수 없어요. hero 명령만 써요"]);
  for (const t of [...explain('System.out.println("a");', ["java/lang/System"]), ...explain("System.exit(0);", ["java/lang/System"])]) assert.doesNotMatch(t, /저장|서버|멈췄/);
});
