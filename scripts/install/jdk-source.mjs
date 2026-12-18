// compiler.wasm 안 javac 본체(OpenJDK, GPL-2.0+CPE)의 대응 소스를 만든다.
// 판은 web/scripts/runner-version.json 의 openjdk(teavm-javac 의 gradle.properties 가 가리키는 jdk.revision 과 같아야 한다).
// openjdk 저장소의 그 커밋 전체 묶음(약 120MB)을 받아 고정한 해시로 확인하고, javac 를 만드는 데 쓰이는 폴더만 골라 한 묶음으로 만든다.
// 골라낸 결과는 OPENJDK_SOURCE_CACHE(기본 <저장소>/.cache/openjdk-source)에 두어 다음부터는 받지 않는다(CI 캐시 대상).
// 사용: node scripts/install/jdk-source.mjs   (캐시를 채운다)
import { createHash } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { createGunzip, gzipSync } from "node:zlib";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const JDK_SOURCE_NAME = "openjdk-javac-source.tar.gz";

// javac/build.gradle(teavm-javac)이 컴파일하는 것: jdk.compiler · java.compiler · jdk.internal.opt · java.base 의 jdk/internal/jmod.
// 속성 파일을 자바로 바꾸는 make/langtools/tools 와 라이선스 파일(LICENSE·ASSEMBLY_EXCEPTION)도 함께 준다.
export const KEEP = [
  "src/jdk.compiler/",
  "src/java.compiler/",
  "src/jdk.internal.opt/",
  "src/java.base/share/classes/jdk/internal/jmod/",
  "make/langtools/tools/",
  "LICENSE",
  "ASSEMBLY_EXCEPTION",
  "ADDITIONAL_LICENSE_INFO",
];
const filterId = createHash("sha256").update(KEEP.join("\n")).digest("hex");

export function openjdkVersion() {
  const o = JSON.parse(readFileSync(join(root, "web/scripts/runner-version.json"), "utf8")).openjdk;
  if (!o?.revision || !o.archiveTarSha256 || !o.repo) throw new Error("runner-version.json 에 openjdk(repo·revision·archiveTarSha256)가 없다");
  return o;
}

// tar 를 흘려 읽는다. 읽은 바이트는 모두 hash 에 넣는다.
class TarReader {
  constructor(stream, hash) {
    this.it = stream[Symbol.asyncIterator]();
    this.hash = hash;
    this.chunks = [];
    this.len = 0;
  }
  async more() {
    const r = await this.it.next();
    if (r.done) return false;
    this.hash.update(r.value);
    this.chunks.push(r.value);
    this.len += r.value.length;
    return true;
  }
  async read(n) {
    while (this.len < n) if (!(await this.more())) throw new Error("tar 가 중간에 끊겼다");
    const all = this.chunks.length === 1 ? this.chunks[0] : Buffer.concat(this.chunks);
    this.chunks = all.length > n ? [all.subarray(n)] : [];
    this.len = all.length - n;
    return all.subarray(0, n);
  }
  async skip(n) {
    while (n > 0) {
      if (this.len === 0 && !(await this.more())) throw new Error("tar 가 중간에 끊겼다");
      const k = Math.min(n, this.len);
      await this.read(k);
      n -= k;
    }
  }
  async drain() {
    while (await this.more());
  }
}

const cstr = (b) => b.subarray(0, b.indexOf(0) < 0 ? b.length : b.indexOf(0)).toString("utf8");
const pad = (n) => (512 - (n % 512)) % 512;

function parsePax(buf) {
  const out = {};
  let i = 0;
  while (i < buf.length) {
    const sp = buf.indexOf(0x20, i);
    const len = Number(buf.subarray(i, sp).toString());
    if (!(len > 0)) break;
    const rec = buf.subarray(sp + 1, i + len - 1).toString("utf8");
    const eq = rec.indexOf("=");
    out[rec.slice(0, eq)] = rec.slice(eq + 1);
    i += len;
  }
  return out;
}

// 전체 묶음(gunzip 한 tar 스트림)에서 KEEP 에 드는 항목만 원래 바이트 그대로 골라 새 tar 로 만든다.
// 돌려주는 것: { tar(Buffer), sha256(전체 tar 의 해시), top(맨 위 폴더 이름), entries(고른 항목 수) }
export async function filterTar(stream) {
  const hash = createHash("sha256");
  const r = new TarReader(stream, hash);
  const out = [];
  let top = null;
  let entries = 0;
  let pending = []; // 바로 다음 항목에 붙는 pax 확장 머리
  let paxPath = null;
  for (;;) {
    const head = await r.read(512);
    if (head.every((b) => b === 0)) break;
    const size = parseInt(cstr(head.subarray(124, 136)).trim() || "0", 8);
    if (!Number.isFinite(size) || head[124] & 0x80) throw new Error("tar 항목 크기를 못 읽었다");
    const type = String.fromCharCode(head[156] || 0x30);
    if (type === "g" || type === "x") {
      const data = Buffer.from(await r.read(size));
      await r.skip(pad(size));
      const padded = Buffer.concat([data, Buffer.alloc(pad(size))]);
      if (type === "g") out.push(Buffer.from(head), padded); // 커밋 해시가 든 전체 머리는 그대로 둔다
      else {
        pending.push(Buffer.from(head), padded);
        paxPath = parsePax(data).path ?? null;
      }
      continue;
    }
    if (type === "L" || type === "K") throw new Error(`지원하지 않는 tar 항목: ${type}`);
    let name = paxPath ?? (cstr(head.subarray(345, 500)) ? `${cstr(head.subarray(345, 500))}/${cstr(head.subarray(0, 100))}` : cstr(head.subarray(0, 100)));
    const slash = name.indexOf("/");
    const first = slash < 0 ? name : name.slice(0, slash);
    if (top === null) top = first;
    if (first !== top) throw new Error(`tar 맨 위 폴더가 둘이다: ${top}, ${first}`);
    const rel = slash < 0 ? "" : name.slice(slash + 1);
    const keep = rel !== "" && KEEP.some((k) => rel.startsWith(k) || (k.endsWith("/") && rel + "/" === k));
    if (keep) {
      out.push(...pending, Buffer.from(head));
      if (size > 0) {
        const data = Buffer.from(await r.read(size));
        await r.skip(pad(size));
        out.push(data, Buffer.alloc(pad(size)));
      }
      entries++;
    } else if (size > 0) {
      await r.skip(size + pad(size));
    }
    pending = [];
    paxPath = null;
  }
  await r.drain();
  out.push(Buffer.alloc(1024));
  return { tar: Buffer.concat(out), sha256: hash.digest("hex"), top, entries };
}

function cacheDir() {
  return process.env.OPENJDK_SOURCE_CACHE ?? join(root, ".cache", "openjdk-source");
}

// 골라낸 소스 묶음(.tar.gz)을 돌려준다. 캐시에 같은 판·같은 고르기가 있으면 받지 않는다.
export async function fetchJdkSource() {
  const o = openjdkVersion();
  const dir = cacheDir();
  const file = join(dir, `${o.repo.replace("/", "-")}-${o.revision}.tar.gz`);
  const meta = `${file}.json`;
  const want = { revision: o.revision, archiveTarSha256: o.archiveTarSha256, filter: filterId };
  if (existsSync(file) && existsSync(meta)) {
    try {
      const got = JSON.parse(readFileSync(meta, "utf8"));
      if (Object.keys(want).every((k) => got[k] === want[k])) return readFileSync(file);
    } catch {}
  }
  const local = process.env.OPENJDK_SOURCE_FILE;
  let stream;
  if (local) stream = createReadStream(local).pipe(createGunzip());
  else {
    const res = await fetch(`https://codeload.github.com/${o.repo}/tar.gz/${o.revision}`);
    if (!res.ok) throw new Error(`OpenJDK 소스 받기 실패: HTTP ${res.status}`);
    stream = Readable.fromWeb(res.body).pipe(createGunzip());
  }
  const r = await filterTar(stream);
  if (r.sha256 !== o.archiveTarSha256) throw new Error(`OpenJDK 소스 해시가 다르다: ${r.sha256} (기대 ${o.archiveTarSha256})`);
  if (r.top !== `${o.repo.split("/")[1]}-${o.revision}`) throw new Error(`OpenJDK 소스의 커밋이 다르다: ${r.top}`);
  const gz = gzipSync(r.tar, { level: 9 });
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, gz);
  writeFileSync(meta, JSON.stringify({ ...want, entries: r.entries }) + "\n");
  return gz;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const gz = await fetchJdkSource();
  console.log(`OpenJDK 소스 ${(gz.length / 1048576).toFixed(1)}MB → ${cacheDir()}`);
}
