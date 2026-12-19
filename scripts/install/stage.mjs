// 설치 묶음 폴더를 채운다(zip 만들기 전까지). 사용: node scripts/install/stage.mjs <폴더> <버전> <이미지 이름>
// 문서·제3자 목록·라이선스 전문·teavm-javac 소스 묶음·javac 본체(OpenJDK) 소스 묶음을 한 폴더에 모은다.
import { createHash } from "node:crypto";
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { JDK_SOURCE_NAME, fetchJdkSource, openjdkVersion } from "./jdk-source.mjs";
import { write as writeThirdParty } from "./third-party.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p) => readFileSync(join(root, p), "utf8");
export const SOURCE_NAME = "teavm-javac-source.tar.gz";

export function runnerVersion() {
  return JSON.parse(read("web/scripts/runner-version.json"));
}

// teavm-javac 소스를 받아 고정한 해시로 확인한다. 미러 순서는 SOURCE_MIRROR 환경 변수(시험·오프라인용 로컬 파일 경로)가 먼저.
export async function fetchSource() {
  const v = runnerVersion();
  const local = process.env.TEAVM_JAVAC_SOURCE_FILE;
  const buf = local
    ? readFileSync(local)
    : Buffer.from(await (async () => {
        const res = await fetch(`https://codeload.github.com/konsoletyper/teavm-javac/tar.gz/${v.teavmJavacCommit}`);
        if (!res.ok) throw new Error(`teavm-javac 소스 받기 실패: HTTP ${res.status}`);
        return res.arrayBuffer();
      })());
  // gzip 껍질은 서버마다 다를 수 있어 풀어 쓴 tar 의 해시로 대조한다.
  const got = createHash("sha256").update(gunzipSync(buf)).digest("hex");
  if (got !== v.sourceTarSha256) throw new Error(`teavm-javac 소스 해시가 다르다: ${got} (기대 ${v.sourceTarSha256})`);
  return buf;
}

// 묶음 안 문서·설정 조각. 묶음에는 저장소의 docs/ 가 없으므로 저장소 안 문서를 가리키는 말은 묶음 안 이름(INSTALL.md)으로 바꾼다.
export function stageTexts(out, version, image) {
  mkdirSync(join(out, "source"), { recursive: true });
  const tag = version.replace(/^v/, "");
  const inBundle = (t) => t.replaceAll("docs/install.md", "INSTALL.md").replaceAll("docs/progress.md", "https://github.com/sandcorporation/code-adventure/blob/main/docs/progress.md");
  writeFileSync(join(out, "compose.yaml"), inBundle(read("deploy/compose.yaml").replaceAll("ghcr.io/sandcorporation/dungeon:latest", `${image}:${tag}`)));
  writeFileSync(join(out, "env.example"), inBundle(read("deploy/env.example")));
  // 백업(실행 중에도 일관된 한 파일)·되살리기 한 줄 명령. 설명은 INSTALL.md.
  for (const script of ["backup.sh", "restore.sh"]) {
    writeFileSync(join(out, script), inBundle(read(`deploy/${script}`)));
    chmodSync(join(out, script), 0o755);
  }
  copyFileSync(join(root, "docs/install.md"), join(out, "INSTALL.md"));
  copyFileSync(join(root, "docs/javac-notice.md"), join(out, "javac-notice.md"));
  const contact = JSON.parse(read("brand.json")).sourceOfferContact;
  if (!contact) throw new Error("brand.json 에 sourceOfferContact 칸이 없다");
  writeFileSync(join(out, "SOURCE-OFFER.md"), read("docs/SOURCE-OFFER.md").replaceAll("{{연락처}}", contact));
}

export async function stage(out, version, image) {
  stageTexts(out, version, image);
  writeThirdParty(out);
  const v = runnerVersion();
  writeFileSync(join(out, "source", SOURCE_NAME), await fetchSource());
  writeFileSync(join(out, "source", JDK_SOURCE_NAME), await fetchJdkSource());
  const o = openjdkVersion();
  writeFileSync(
    join(out, "source", "VERSION.txt"),
    `teavm-javac ${v.teavmJavacCommit}\n실행기 산출물 playground/${v.playground}\ntar SHA-256 ${v.sourceTarSha256}\n` +
      `openjdk ${o.repo} ${o.revision}\n${JDK_SOURCE_NAME}: 위 커밋 전체 묶음(SHA-256 ${o.archiveTarSha256})에서 javac 를 만드는 폴더만 고른 것\n`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [out, version, image] = process.argv.slice(2);
  if (!out || !version || !image) throw new Error("사용: node scripts/install/stage.mjs <폴더> <버전> <이미지 이름>");
  await stage(out, version, image);
  console.log(`설치 묶음 폴더: ${out}`);
}
