// 학생이 쓸 법한 코드를 실제 엔진(JVM)으로 돌려 실마리 시험용 기록(fixture)으로 남긴다. 손으로 만든 기록을 시험에 쓰지 않으려고 있다.
// 사용: ./gradlew :engine:testClasses 뒤 `node --experimental-strip-types scripts/record-fail.ts <단계 id> <이름> <코드 파일|-> [출력 폴더]`
// 코드 = 편집기에 보이는 `run()` 안쪽 글(`-` 이면 표준 입력). 출력 폴더 기본 = fixtures/boss-fail.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { JvmRunner } from "../src/runner/node/jvm-runner.ts";
import { buildSource, computeLayout } from "../src/layout.ts";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..", "..");
const [id, name, codeFile, outArg] = process.argv.slice(2);
if (!id || !name || !codeFile) {
  console.error("사용: record-fail.ts <단계 id> <이름> <코드 파일|-> [출력 폴더]");
  process.exit(2);
}
const json = readFileSync(join(root, "levels", `${id}.json`), "utf8");
const level = JSON.parse(json) as { startCode: string; visible: "run" | "method" | "class" | "file" };
const body = codeFile === "-" ? readFileSync(0, "utf8") : readFileSync(codeFile, "utf8");

const start = buildSource(level.startCode);
const lay = computeLayout(start, level.visible);
const source = start.slice(0, lay.shown.start) + body + start.slice(lay.shown.end);

const jvm = new JvmRunner({ classpath: readFileSync(join(root, "engine/build/test-classpath.txt"), "utf8").trim().split(":") });
try {
  const c = await jvm.compile(source, { id, json });
  if (!c.compiled) {
    console.error("컴파일 실패", JSON.stringify(c.diagnostics));
    process.exit(1);
  }
  const t = await jvm.run(c.compiled, { id, json }, { wallMs: 20_000 });
  const out = join(outArg ?? join(here, "..", "fixtures", "boss-fail"), `${name}.json`);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify({ level: id, body, shownStart: lay.shown.start, source, end: t.end, turns: t.turns, stars: t.stars, missed: t.missed, ...(t.missedWorlds?.length ? { missedWorlds: t.missedWorlds } : {}), ...(t.missedEscapeWorlds?.length ? { missedEscapeWorlds: t.missedEscapeWorlds } : {}), ...(t.worldRuns?.length ? { worldRuns: t.worldRuns } : {}) }));
  console.log(`${name}: ${t.end.reason} ${t.end.turns}턴 ${t.end.message ?? ""}`);
} finally {
  jvm.dispose();
}
