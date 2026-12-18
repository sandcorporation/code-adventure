// 제3자 구성 요소 목록을 의존성에서 뽑는다.
// 입력: 각 모듈의 build/runtime-deps.txt(`./gradlew runtimeDeps`), web/package-lock.json 의 운영 의존성,
//       web/scripts/runner-version.json 의 실행기 파일 표, THIRD_PARTY_NOTICES.md 의 에셋 팩 표, licenses/components.json.
// 표(components.json)에 없는 의존성이 있으면 실패한다.
// 사용: node scripts/install/third-party.mjs <나갈 폴더>
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p) => readFileSync(join(root, p), "utf8");

export function collect() {
  const table = JSON.parse(read("licenses/components.json"));
  const missing = [];
  const used = new Map(); // 표 항목 이름 -> {entry, items[]}
  const add = (entry, item) => {
    if (!used.has(entry.name)) used.set(entry.name, { entry, items: [] });
    used.get(entry.name).items.push(item);
  };

  // Gradle 런타임 의존성
  for (const mod of ["backend", "engine"]) {
    const file = join(root, mod, "build", "runtime-deps.txt");
    if (!existsSync(file)) throw new Error(`${file} 이 없다: ./gradlew runtimeDeps 를 먼저 돌린다`);
    // `dungeon:` 로 시작하는 것은 이 저장소의 다른 모듈(백엔드가 싣는 규칙 엔진)이라 제3자가 아니다.
    for (const id of readFileSync(file, "utf8").split("\n").filter((l) => l && !l.startsWith("dungeon:"))) {
      const entry = table.java.find((e) => e.match.some((m) => (m.endsWith(":") ? id.startsWith(m) : id.startsWith(m))));
      if (!entry) missing.push(`java ${id}`);
      else add(entry, id);
    }
  }

  // npm 운영 의존성(개발 의존성은 설치본에 실리지 않는다)
  const lock = JSON.parse(read("web/package-lock.json"));
  for (const [path, pkg] of Object.entries(lock.packages)) {
    if (!path || pkg.dev) continue;
    const name = path.replace(/^.*node_modules\//, "");
    const entry = table.npm.find((e) => e.match.includes(name));
    if (!entry) missing.push(`npm ${name}@${pkg.version}`);
    else add(entry, `${name}@${pkg.version}`);
  }

  // 실행기 파일: runner-version.json 이 해시를 고정한 파일 전부
  const runnerFiles = Object.entries(JSON.parse(read("web/scripts/runner-version.json")).files).map(([name, sha256]) => ({ name, sha256 }));
  if (runnerFiles.length === 0) throw new Error("runner-version.json 에서 실행기 파일 표를 못 읽었다");
  for (const f of runnerFiles) {
    const entries = table.runner.filter((e) => e.files.includes(f.name));
    if (entries.length === 0) missing.push(`runner ${f.name}`);
    for (const e of entries) add(e, `${f.name} (sha256 ${f.sha256.slice(0, 12)}…)`);
  }

  // 에셋 팩: THIRD_PARTY_NOTICES.md 표의 행
  const packs = read("THIRD_PARTY_NOTICES.md")
    .split("\n")
    .filter((l) => l.startsWith("| ") && !l.startsWith("| 팩") && !l.startsWith("|---"))
    .map((l) => l.split("|").map((c) => c.trim()).slice(1, -1))
    .map(([name, version, author, url, license, file]) => ({ name, version, author, url, license, file: /\((.*?)\)/.exec(file)?.[1] }));
  if (packs.length === 0) throw new Error("THIRD_PARTY_NOTICES.md 에서 에셋 팩 표를 못 읽었다");

  for (const e of table.image) add(e, "컨테이너 이미지의 Java 개발 환경");

  return { table, used, packs, missing };
}

export function render({ table, used, packs }) {
  const lines = ["# 제3자 구성 요소와 라이선스", "", "이 설치본에 든 제3자 구성 요소다. 의존성에서 자동으로 뽑았다. 라이선스 전문은 `licenses/` 폴더에 있다.", ""];
  lines.push("## 소프트웨어", "", "| 구성 요소 | 들어 있는 것 | 라이선스 | 비고 |", "|---|---|---|---|");
  for (const { entry, items } of used.values()) {
    const list = items.length > 4 ? `${items.length}개 (${items.slice(0, 3).join(", ")} …)` : items.join(", ");
    lines.push(`| [${entry.name}](${entry.url}) | ${list.replaceAll("|", "\\|")} | ${entry.license} | ${entry.note ?? ""} |`);
  }
  lines.push("", "## 에셋(3D 모형)", "", "| 팩 | 받은 판 | 만든 이 | 받은 주소 | 라이선스 |", "|---|---|---|---|---|");
  for (const p of packs) lines.push(`| ${p.name} | ${p.version} | ${p.author} | ${p.url} | ${p.license} |`);
  lines.push("", "## 라이선스 전문", "");
  const licenses = new Set([...used.values()].map((u) => u.entry.license));
  for (const l of licenses) lines.push(l === "MIT" ? "- MIT: `licenses/MIT-three.js.txt`, `licenses/MIT-slf4j.txt`" : `- ${l}: \`licenses/${table.licenseTexts[l]}\``);
  for (const p of packs) lines.push(`- ${p.name}: \`licenses/${p.file?.split("/").pop()}\``);
  lines.push("");
  return lines.join("\n");
}

// 나갈 폴더에 목록과 라이선스 전문을 쓴다.
export function write(out) {
  const result = collect();
  if (result.missing.length) throw new Error(`licenses/components.json 에 없는 의존성:\n  ${result.missing.join("\n  ")}`);
  mkdirSync(join(out, "licenses"), { recursive: true });
  writeFileSync(join(out, "THIRD-PARTY-LICENSES.md"), render(result));
  const need = new Set([...result.used.values()].map((u) => u.entry.license));
  for (const l of need) {
    const f = result.table.licenseTexts[l];
    if (!f) throw new Error(`라이선스 전문 파일이 표에 없다: ${l}`);
    if (l === "MIT") continue;
    copyFileSync(join(root, "licenses", "texts", f), join(out, "licenses", f));
  }
  // MIT 는 저작권자 줄이 달라 구성 요소마다 따로 둔다.
  for (const f of ["MIT-three.js.txt", "MIT-slf4j.txt"]) copyFileSync(join(root, "licenses", "texts", f), join(out, "licenses", f));
  for (const p of result.packs) copyFileSync(join(root, p.file), join(out, "licenses", p.file.split("/").pop()));
  return result;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = process.argv[2];
  if (!out) throw new Error("사용: node scripts/install/third-party.mjs <나갈 폴더>");
  const r = write(out);
  console.log(`제3자 목록: 구성 요소 ${r.used.size}개 → ${out}`);
}
