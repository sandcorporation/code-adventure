// 설치 묶음의 설정·스크립트 조각(stageTexts)이 묶음 안 글로만 읽히는지 본다(묶음 전체를 만들지 않아 빠르다).
// 실행: node --test scripts/install/stage-texts.test.mjs
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { stageTexts } from "./stage.mjs";

const bundle = mkdtempSync(join(tmpdir(), "stage-texts-"));
stageTexts(bundle, "v0.0.0-test", "example.invalid/dungeon");

test("묶음 안 설정·스크립트에도 저장소 주소와 묶음에 없는 docs/ 경로가 없다", () => {
  for (const f of ["compose.yaml", "env.example", "backup.sh", "restore.sh"]) {
    const t = readFileSync(join(bundle, f), "utf8");
    assert.ok(!t.includes("github.com") && !/\/(releases|issues|blob)\b/.test(t), `${f} 에 저장소 주소가 있다`);
    assert.ok(!/docs\//.test(t), `${f} 가 묶음에 없는 docs/ 를 가리킨다`);
  }
});
