// 고정한 teavm-javac 커밋(runner-version.json)의 소스에서 실행기 산출물을 직접 만들어 build 값과 대조한다.
// 사용: node scripts/build-runner.mjs [--install]   (JDK 25 필요: JAVA_HOME 이 25 가 아니면 RUNNER_JAVA_HOME 에 25 의 위치)
// --install 이면 결과를 web/public/teavm/ 에 둔다(teavm.org 에서 못 받을 때).
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fetchSource } from "../../scripts/install/stage.mjs";
import { orderFreeSha, sha } from "./runner-artifacts.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const v = JSON.parse(readFileSync(join(here, "runner-version.json"), "utf8"));
const install = process.argv.includes("--install");

const work = mkdtempSync(join(tmpdir(), "teavm-javac-"));
const tarball = join(work, "src.tar.gz");
(await import("node:fs")).writeFileSync(tarball, await fetchSource());
execFileSync("tar", ["xzf", tarball, "-C", work, "--strip-components=1"]);

// javac 본체(OpenJDK)의 판: 빌드(javac/build.gradle)가 gradle.properties 의 jdk.revision 커밋을 받아 컴파일한다. 설치 묶음에 싣는 소스의 판과 같아야 한다.
const jdkRev = /^jdk\.revision=(\S+)$/m.exec(readFileSync(join(work, "gradle.properties"), "utf8"))?.[1];
if (jdkRev !== v.openjdk.revision) throw new Error(`teavm-javac 의 jdk.revision(${jdkRev})이 runner-version.json 의 openjdk.revision(${v.openjdk.revision})과 다르다`);

const env = { ...process.env, JAVA_HOME: process.env.RUNNER_JAVA_HOME ?? process.env.JAVA_HOME };
execFileSync("./gradlew", [":compiler:generateWasmGC", ":compiler:copyWasmGCRuntime", ":compiler:generateClassLib", ":compiler:buildTeaVMClassLib", "--no-daemon", "-q"], { cwd: work, env, stdio: "inherit" });

const jdkDir = join(work, "javac", "build", "jdk", `${v.openjdk.repo.split("/")[1]}-${v.openjdk.revision}`);
if (!existsSync(join(jdkDir, "src", "jdk.compiler", "share", "classes", "com", "sun", "tools", "javac", "Main.java"))) throw new Error(`빌드가 읽은 OpenJDK 소스가 ${jdkDir} 에 없다`);
console.log(`같음  javac 본체 소스  ${v.openjdk.repo}@${v.openjdk.revision}`);

const built = {
  "compiler.wasm": "compiler/build/generated/teavm/wasm-gc/compiler.wasm",
  "compiler.wasm-runtime.js": "compiler/build/generated/teavm/wasm-gc/compiler.wasm-runtime.js",
  "compile-classlib-teavm.bin": "compiler/build/classlib/compile-classlib-teavm.bin",
  "runtime-classlib-teavm.bin": "compiler/build/classlib/runtime-classlib-teavm.bin",
};
const problems = [];
for (const [name, rel] of Object.entries(built)) {
  const buf = readFileSync(join(work, rel));
  const free = v.build.orderFreeSha256[name];
  const ok = free ? orderFreeSha(buf) === free : sha(buf) === v.build.files[name];
  console.log(`${ok ? "같음" : "다름"}  ${name}  ${sha(buf)}`);
  if (!ok) problems.push(name);
  if (install) {
    const dest = process.env.PREPARE_RUNNER_OUT ?? join(here, "..", "public", "teavm");
    mkdirSync(dest, { recursive: true });
    copyFileSync(join(work, rel), join(dest, name));
  }
}
if (problems.length) throw new Error(`runner-version.json 의 build 와 다르다: ${problems.join(", ")}`);
