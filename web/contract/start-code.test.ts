// 시작 코드 시험: 모든 단계(숨은 던전 포함)의 시작 코드를 편집기 buildSource 로 감싼 글이 브라우저 컴파일러(TeaVM 안의 javac)에서 컴파일된다.
// 일부러 고쳐야 하는 시작 코드는 단계 데이터의 `startCodeBroken` 으로 표시하고, 그 오류가 한국어 문구로 나오는지만 본다.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { friendlyMessage, UNKNOWN_ENGLISH } from "../src/diagnostics-ko.ts";
import { buildSource } from "../src/layout.ts";
import { NodeTeaVmRunner } from "../src/runner/node/node-teavm.ts";

const here = dirname(fileURLToPath(import.meta.url));
const levelsDir = join(resolve(here, "..", ".."), "levels");
const every = Number(process.env.CONTRACT_SAMPLE ?? 1) || 1;
const ids = readdirSync(levelsDir)
  .filter((n) => /^level-\d{3}\.json$/.test(n))
  .map((n) => n.replace(/\.json$/, ""))
  .sort()
  .filter((_, i) => i % every === 0);

describe("시작 코드는 브라우저에서 컴파일된다", () => {
  const teavm = new NodeTeaVmRunner(join(here, "..", "public", "teavm"));
  before(async () => {
    await teavm.warmUp();
  });
  after(() => teavm.dispose());
  assert.ok(ids.length > 0, "levels/ 에 단계가 없다");
  for (const id of ids) {
    const json = readFileSync(join(levelsDir, `${id}.json`), "utf8");
    const d = JSON.parse(json) as { startCode: string; startCodeBroken?: boolean };
    test(`${id} 시작 코드${d.startCodeBroken ? "(고쳐야 컴파일됨)" : ""}`, async () => {
      const errors = (await teavm.check(buildSource(d.startCode), { id, json })).filter((e) => e.severity === "error");
      if (!d.startCodeBroken) {
        assert.deepEqual(errors, [], `${id} 시작 코드가 컴파일되지 않는다`);
        return;
      }
      assert.ok(errors.length > 0, `${id} 는 startCodeBroken 인데 시작 코드가 컴파일된다 — 표시를 뺀다`);
      for (const e of errors) {
        const text = friendlyMessage(e.message);
        assert.ok(/[가-힣]/.test(text) && text !== UNKNOWN_ENGLISH, `${id} 오류가 한국어 문구로 안 나온다: ${e.message}`);
      }
    });
  }
});
