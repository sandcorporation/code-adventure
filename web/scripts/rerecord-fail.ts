// 한 단계에 묶인 실마리 시험 기록(fixtures/**)을 지금 엔진·단계 JSON 으로 다시 만든다. 단계를 바꾸면 엔진 시험은 초록인데 기록에 박힌 옛 Trace 때문에 화면 시험(hint-point.test.ts 등)만 빨개진다.
// 사용: ./gradlew :engine:testClasses 뒤 `node --experimental-strip-types scripts/rerecord-fail.ts <단계 id> [<단계 id> ...]`
// 기록에 남은 코드(`body`)를 그대로 다시 돌려 같은 이름·같은 폴더에 덮어쓴다(record-fail.ts 와 같은 길). 코드가 이제 컴파일되지 않으면 그 기록을 알리고 건너뛴다.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const fixtures = join(here, "..", "fixtures");
const ids = process.argv.slice(2);
if (ids.length === 0) {
  console.error("사용: rerecord-fail.ts <단계 id> [<단계 id> ...]  (예: level-004)");
  process.exit(2);
}

function* jsonFiles(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* jsonFiles(p);
    else if (name.endsWith(".json")) yield p;
  }
}

const tmp = mkdtempSync(join(tmpdir(), "rerecord-"));
let done = 0;
const failed: string[] = [];
try {
  for (const file of jsonFiles(fixtures)) {
    const f = JSON.parse(readFileSync(file, "utf8")) as { level?: string; body?: unknown };
    if (!f.level || !ids.includes(f.level) || typeof f.body !== "string") continue;
    const code = join(tmp, "body.txt");
    writeFileSync(code, f.body);
    try {
      execFileSync(process.execPath, ["--experimental-strip-types", join(here, "record-fail.ts"), f.level, basename(file, ".json"), code, dirname(file)], { stdio: "inherit" });
      done++;
    } catch {
      failed.push(file);
    }
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
console.log(`다시 만든 기록 ${done}개${failed.length ? `, 못 만든 기록 ${failed.length}개: ${failed.join(", ")}` : ""}`);
process.exit(failed.length ? 1 : 0);
