// 만들어진 설치 묶음 폴더(zip 을 푼 것)의 source/ 가 대응 소스를 실제로 담았는지 풀어서 본다.
// 저장소의 해시 표만 맞춰 보는 시험은 소스가 아예 빠진 것을 못 잡았다(0.1.0 은 javac 본체 소스가 0개였다).
// 사용: node scripts/install/check-bundle.mjs <묶음을 푼 폴더>      (scripts/install/e2e.sh 가 릴리스와 같은 make-bundle.sh 로 만든 묶음에 돌린다)
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const JAVAC = "src/jdk.compiler/share/classes/com/sun/tools/javac";

const count = (dir, ext) => readdirSync(dir, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? count(join(dir, e.name), ext) : e.name.endsWith(ext) ? 1 : 0), 0);

export function checkBundle(bundle) {
  const v = JSON.parse(readFileSync(join(root, "web/scripts/runner-version.json"), "utf8"));
  const rev = v.openjdk.revision;
  const problems = [];
  const need = (ok, msg) => ok || problems.push(msg);
  for (const f of ["backup.sh", "restore.sh"]) need(existsSync(join(bundle, f)), `묶음에 ${f} 가 없다`);
  const src = join(bundle, "source");
  const version = existsSync(join(src, "VERSION.txt")) ? readFileSync(join(src, "VERSION.txt"), "utf8") : "";
  need(version.includes(`openjdk ${v.openjdk.repo} ${rev}\n`), `source/VERSION.txt 에 openjdk ${rev} 줄이 없다`);

  const work = mkdtempSync(join(tmpdir(), "bundle-source-"));
  try {
    // javac 본체(OpenJDK) 소스: 풀어서 파일이 실제로 있는지
    const jdkTar = join(src, "openjdk-javac-source.tar.gz");
    if (!existsSync(jdkTar)) problems.push("source/openjdk-javac-source.tar.gz 가 없다");
    else {
      const jdk = join(work, "jdk");
      execFileSync("mkdir", [jdk]);
      execFileSync("tar", ["xzf", jdkTar, "-C", jdk]);
      const top = readdirSync(jdk).filter((n) => n !== "pax_global_header");
      need(top.length === 1 && top[0] === `${v.openjdk.repo.split("/")[1]}-${rev}`, `OpenJDK 소스 맨 위 폴더가 ${top.join(",")} (기대 ${v.openjdk.repo.split("/")[1]}-${rev})`);
      const base = join(jdk, top[0] ?? "");
      for (const f of [`${JAVAC}/Main.java`, `${JAVAC}/comp/Attr.java`, `${JAVAC}/parser/JavacParser.java`, `${JAVAC}/resources/compiler.properties`, "src/java.compiler/share/classes/javax/tools/JavaCompiler.java", "src/jdk.internal.opt/share/classes/jdk/internal/joptsimple/OptionParser.java", "LICENSE", "ASSEMBLY_EXCEPTION"]) {
        need(existsSync(join(base, f)), `OpenJDK 소스에 ${f} 가 없다`);
      }
      const n = existsSync(join(base, JAVAC)) ? count(join(base, JAVAC), ".java") : 0;
      need(n >= 150, `com/sun/tools/javac 의 .java 가 ${n}개뿐이다(150개 이상이어야 한다)`);
    }
    // 그 판이 산출물을 만든 판과 같다: 묶음 안 teavm-javac 소스의 gradle.properties 가 가리키는 jdk.revision
    const teavmTar = join(src, "teavm-javac-source.tar.gz");
    if (!existsSync(teavmTar)) problems.push("source/teavm-javac-source.tar.gz 가 없다");
    else {
      const props = execFileSync("tar", ["xzOf", teavmTar, `teavm-javac-${v.teavmJavacCommit}/gradle.properties`]).toString();
      const rev2 = /^jdk\.revision=(\S+)$/m.exec(props)?.[1];
      need(rev2 === rev, `teavm-javac 소스의 jdk.revision(${rev2})이 묶음의 OpenJDK 소스 판(${rev})과 다르다`);
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  if (problems.length) throw new Error(`설치 묶음의 소스가 빠졌다:\n  ${problems.join("\n  ")}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2];
  if (!dir) throw new Error("사용: node scripts/install/check-bundle.mjs <묶음을 푼 폴더>");
  checkBundle(dir);
  console.log(`묶음의 소스 확인: ${dir}`);
}
