// 실행기 산출물과 설치 묶음의 소스가 같은 teavm-javac 커밋에서 나왔다는 기록을 대조한다.
// 기록(runner-version.json 의 build)은 그 커밋의 소스를 직접 빌드해 얻었고(web/scripts/build-runner.mjs 가 다시 확인한다),
// 여기서는 실제로 실리는 파일이 그 기록과 맞는지 본다.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { orderFreeSha, sha } from "../scripts/runner-artifacts.mjs";

const scripts = join(dirname(fileURLToPath(import.meta.url)), "..", "scripts");
const v = JSON.parse(readFileSync(join(scripts, "runner-version.json"), "utf8"));
const teavm = join(scripts, "..", "public", "teavm");

test("받는 파일 목록과 직접 빌드 기록이 같은 파일들이다", () => {
  assert.match(v.teavmJavacCommit, /^[0-9a-f]{40}$/);
  assert.deepEqual(Object.keys(v.files).sort(), Object.keys(v.build.files).sort());
});

test("순서 말고 내용이 다른 파일은 없다: 해시가 다르면 순서 무관 해시가 기록돼 있다", () => {
  for (const [name, want] of Object.entries(v.files)) {
    if (want !== v.build.files[name]) assert.ok(v.build.orderFreeSha256[name], `${name}: 직접 빌드와 해시가 다른데 순서 무관 해시 기록이 없다`);
  }
});

test("준비된 산출물이 고정 커밋의 직접 빌드와 같다", { skip: !existsSync(join(teavm, "compiler.wasm")) && "산출물 준비 전(npm run prepare:runner)" }, () => {
  for (const name of Object.keys(v.files)) {
    const buf = readFileSync(join(teavm, name));
    const free = v.build.orderFreeSha256[name];
    if (free) assert.equal(orderFreeSha(buf), free, `${name} 내용이 직접 빌드와 다르다`);
    else assert.equal(sha(buf), v.build.files[name], `${name} 해시가 직접 빌드와 다르다`);
  }
});
