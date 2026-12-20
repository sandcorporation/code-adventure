// 학생이 칠 법한 틀린 코드를 브라우저와 같은 컴파일러(TeaVM 안의 javac)로 컴파일해 진단 원문을 시험용 기록(fixture)으로 남긴다.
// 손으로 만든 javac 원문을 시험에 쓰지 않으려고 있다(#206). 사용: `node --experimental-strip-types scripts/record-diagnostics.ts [단계 id]`
// 먼저 `node scripts/prepare-runner.mjs` 로 실행기 자산(public/teavm)을 만든다. 경우의 목록은 scripts/diagnostics-cases.json, 결과는 fixtures/diagnostics/<이름>.json.
// 코드(body)는 편집기에 보이는 `run()` 안쪽 글이다. 기본 단계 = level-001.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildSource, computeLayout } from "../src/layout.ts";
import { NodeTeaVmRunner } from "../src/runner/node/node-teavm.ts";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..", "..");
const id = process.argv[2] ?? "level-001";
const json = readFileSync(join(root, "levels", `${id}.json`), "utf8");
const level = JSON.parse(json) as { startCode: string; visible: "run" | "method" | "class" | "file" };
const cases = JSON.parse(readFileSync(join(here, "diagnostics-cases.json"), "utf8")) as Array<{ name: string; body: string }>;

const start = buildSource(level.startCode);
const lay = computeLayout(start, level.visible);
const teavm = new NodeTeaVmRunner(join(here, "..", "public", "teavm"));
try {
  await teavm.warmUp();
  const outDir = join(here, "..", "fixtures", "diagnostics");
  mkdirSync(outDir, { recursive: true });
  for (const c of cases) {
    const body = c.body.split("\n").map((l) => (l ? "        " + l : l)).join("\n");
    const source = start.slice(0, lay.shown.start) + body + start.slice(lay.shown.end);
    const diagnostics = (await teavm.check(source, { id, json })).filter((d) => d.severity === "error");
    writeFileSync(join(outDir, `${c.name}.json`), JSON.stringify({ level: id, body: c.body, shown: { start: lay.shown.start, end: lay.shown.start + body.length }, source, diagnostics }, null, 1) + "\n");
    console.log(`${c.name}: ${diagnostics.map((d) => `${d.line}: ${d.message.split("\n")[0]}`).join(" | ") || "(오류 없음)"}`);
  }
} finally {
  teavm.dispose();
}
