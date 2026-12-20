// 학생이 칠 법한 틀린 코드를 브라우저와 같은 컴파일러(TeaVM 안의 javac)로 컴파일해 진단 원문을 시험용 기록(fixture)으로 남긴다.
// 손으로 만든 javac 원문을 시험에 쓰지 않으려고 있다(#206). 사용: `node --experimental-strip-types scripts/record-diagnostics.ts [단계 id]`
// 먼저 `node scripts/prepare-runner.mjs` 로 실행기 자산(public/teavm)을 만든다. 경우의 목록은 scripts/diagnostics-cases.json, 결과는 fixtures/diagnostics/<이름>.json.
// 코드(body)는 편집기에 보이는 `run()` 안쪽 글이다. 기본 단계 = level-001.
// 경우에 `level` 이 있으면 그 단계에서 `cell`(Alt+↑↓ 가 오가는 칸, `editCells`) 또는 `region`(Ctrl+A 가 고르는 구간, `selectCells`)의 순번 자리를 body 로 바꾼다(#214 4: 칸 앞뒤 틀을 겹쳐 치거나 지운 꼴).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildSource, computeLayout, editCells, selectCells, type Range, type Visible } from "../src/layout.ts";
import { NodeTeaVmRunner } from "../src/runner/node/node-teavm.ts";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..", "..");
const defaultId = process.argv[2] ?? "level-001";
interface Case {
  name: string;
  body: string;
  level?: string;
  cell?: number;
  region?: number;
}
const cases = JSON.parse(readFileSync(join(here, "diagnostics-cases.json"), "utf8")) as Case[];

const teavm = new NodeTeaVmRunner(join(here, "..", "public", "teavm"));
try {
  await teavm.warmUp();
  const outDir = join(here, "..", "fixtures", "diagnostics");
  mkdirSync(outDir, { recursive: true });
  for (const c of cases) {
    const id = c.level ?? defaultId;
    const json = readFileSync(join(root, "levels", `${id}.json`), "utf8");
    const level = JSON.parse(json) as { startCode: string; visible: Visible };
    const start = buildSource(level.startCode);
    const lay = computeLayout(start, level.visible);
    const body = c.body.split("\n").map((l) => (l ? "        " + l : l)).join("\n");
    let source: string;
    let shownEnd: number;
    if (c.cell !== undefined || c.region !== undefined) {
      // 학생이 칸(또는 Ctrl+A 로 고른 구간)을 이 글로 덮어쓴다. 칸은 줄 끝 줄바꿈까지 바꾼다
      const shown = start.slice(lay.shown.start, lay.shown.end);
      const editable: Range[] = lay.editable.map((r) => ({ start: r.start - lay.shown.start, end: r.end - lay.shown.start }));
      const target = (c.cell !== undefined ? editCells(shown, editable) : selectCells(shown, editable))[c.cell ?? c.region!];
      const text = c.body.endsWith("\n") ? c.body : c.body + "\n";
      const newShown = shown.slice(0, target.start) + text + shown.slice(target.end);
      source = start.slice(0, lay.shown.start) + newShown + start.slice(lay.shown.end);
      shownEnd = lay.shown.start + newShown.length;
    } else {
      source = start.slice(0, lay.shown.start) + body + start.slice(lay.shown.end);
      shownEnd = lay.shown.start + body.length;
    }
    const diagnostics = (await teavm.check(source, { id, json })).filter((d) => d.severity === "error");
    writeFileSync(join(outDir, `${c.name}.json`), JSON.stringify({ level: id, body: c.body, shown: { start: lay.shown.start, end: shownEnd }, source, diagnostics }, null, 1) + "\n");
    console.log(`${c.name}: ${diagnostics.map((d) => `${d.line}: ${d.message.split("\n")[0]}`).join(" | ") || "(오류 없음)"}`);
  }
} finally {
  teavm.dispose();
}
