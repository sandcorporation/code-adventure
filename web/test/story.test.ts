import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { CHAPTERS } from "../src/app/levels.ts";
import { parseRoute, routeHref } from "../src/app/router.ts";
import { hasBatchim } from "../src/app/story-text.ts";
import { fill, foreshadowLine, isSceneId, placeName, scene, sceneAfterClear, sceneAfterRun } from "../src/app/story.ts";

const ROOT = new URL("../../", import.meta.url).pathname;
const story = JSON.parse(readFileSync(join(ROOT, "story.json"), "utf8")) as {
  school: string;
  book: string;
  villain: { name: string; latin: string };
  intro: { lines: string[] };
  floors: { place: string; power: string; boss: string; after: string[] }[];
  ending: { lines: string[]; foreshadow: string };
  cosmetics: { slots: { name: string; options: { name: string }[] }[] };
  dex: { cards: { name?: string; line: string }[] };
};

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}

test("이야기 글·이름은 story.json 한 파일에만 있다: web/src 와 index.html 에 없다", () => {
  const sources = [...files(join(ROOT, "web", "src")).filter((f) => /\.(ts|css|html)$/.test(f)), join(ROOT, "web", "index.html")];
  // 꾸미기 이름도 이야기 파일 몫이다(두 글자 이하는 일반 낱말과 섞여 검사에서 뺀다)
  const cosmetic = story.cosmetics.slots.flatMap((s) => [s.name, ...s.options.map((o) => o.name)]).filter((n) => n.length >= 3);
  const names = [story.school, story.book, story.villain.name, story.villain.latin, ...story.floors.flatMap((f) => [f.place, f.boss]), ...cosmetic, ...story.dex.cards.flatMap((c) => c.name ?? [])].map(fill);
  // 글: 이야기 파일의 문장 전부(이름 자리를 채운 것과 채우기 전 것 둘 다)
  // 도감 카드의 이름·한 줄도 이야기 파일 몫이다
  const sentences = [...story.intro.lines, ...story.floors.flatMap((f) => f.after), ...story.ending.lines, story.ending.foreshadow, ...story.dex.cards.map((c) => c.line)];
  const needles = [...new Set([...names, ...sentences, ...sentences.map(fill)])].filter((t) => t.length > 0);
  assert.ok(needles.length > 40, "검사할 글이 모자라다");
  const hits: string[] = [];
  for (const f of sources) {
    const text = readFileSync(f, "utf8");
    for (const n of needles) if (text.includes(n)) hits.push(`${f.replace(ROOT, "")}: ${n}`);
  }
  assert.deepEqual(hits, []);
});

test("이야기 이름은 단계 글·학생 API 글·문서·엔진 소스에도 없다: levels/ · student-api.json · docs/ · engine/src", () => {
  const names = [story.school, story.book, story.villain.name, story.villain.latin, ...story.floors.flatMap((f) => [f.place, f.boss])].map(fill).filter((n) => n.length >= 2);
  const targets = [
    ...readdirSync(join(ROOT, "levels")).filter((n) => /^level-\d+\.(json|solution\.java|naive\.java)$/.test(n)).map((n) => join(ROOT, "levels", n)),
    join(ROOT, "engine", "src", "main", "resources", "kr", "sandcorp", "dungeon", "student-api.json"),
    ...files(join(ROOT, "docs")).filter((f) => /\.md$/.test(f)),
    ...files(join(ROOT, "engine", "src")).filter((f) => /\.java$/.test(f)),
  ];
  assert.ok(targets.length > 100, "검사할 파일이 모자라다");
  const hits: string[] = [];
  for (const f of targets) {
    const text = readFileSync(f, "utf8");
    for (const n of names) if (text.includes(n)) hits.push(`${f.replace(ROOT, "")}: ${n}`);
  }
  assert.deepEqual(hits, []);
});

test("층 열 개: 장소·힘·보스가 있고, 층 사이 글은 1–9층에 한두 줄이다", () => {
  assert.equal(story.floors.length, 10);
  story.floors.forEach((f, i) => {
    assert.ok(f.place && f.power && f.boss, `${i + 1}층`);
    if (i < 9) assert.ok(f.after.length >= 1 && f.after.length <= 2, `${i + 1}층 글 ${f.after.length}줄`);
  });
  assert.equal(new Set(story.floors.map((f) => f.place)).size, 10);
});

test("챕터 이름은 장소 이름이다(이야기 파일에서 온다)", () => {
  CHAPTERS.forEach((c, i) => assert.equal(c.name, story.floors[i].place));
  assert.equal(placeName(1), story.floors[0].place);
});

test("이름 자리 채우기: 악당 이름·책 이름은 값으로, 조사는 받침에 맞게", () => {
  assert.equal(fill("{villain}"), story.villain.name);
  assert.equal(fill("{villain}({villainLatin})"), `${story.villain.name}(${story.villain.latin})`);
  assert.equal(fill("{book}"), story.book);
  assert.equal(fill("{villain}{villain:이/가}"), `${story.villain.name}${hasBatchim(story.villain.name) ? "이" : "가"}`);
  assert.equal(fill("{x}"), "{x}");
  assert.ok(hasBatchim("책") && !hasBatchim("서") && !hasBatchim("Mutex"));
  for (const id of ["intro", "end", ...Array.from({ length: 9 }, (_, i) => i + 1)] as const) assert.ok(!/[{}]/.test(scene(id).lines.join("")), `${id}: 채우지 못한 자리가 남았다`);
});

test("처음 이야기 장면은 이야기 파일의 글이다", () => {
  const s = scene("intro");
  assert.equal(s.lines.length, story.intro.lines.length);
  assert.deepEqual(s.lines, story.intro.lines.map(fill));
  assert.equal(s.title, story.book);
  assert.ok(s.lines.some((l) => l.includes(story.villain.name)));
});

test("층 사이 장면: c층을 깬 뒤 글은 그 층의 글이고, 제목은 다음 층 장소다", () => {
  for (let c = 1; c <= 9; c++) {
    const s = scene(c);
    assert.deepEqual(s.lines, story.floors[c - 1].after.map(fill));
    assert.equal(s.title, story.floors[c].place);
  }
});

test("본편 끝 글: 이야기 파일의 끝 글과 복선 한 줄 「뮤텍스가 책 뒷부분을 자물쇠로 잠가 두었다」로 끝난다", () => {
  const s = scene("end");
  assert.deepEqual(s.lines, [...story.ending.lines, story.ending.foreshadow].map(fill));
  assert.equal(s.lines[s.lines.length - 1], foreshadowLine());
  assert.equal(foreshadowLine(), "뮤텍스가 책 뒷부분을 자물쇠로 잠가 두었다");
  assert.ok(story.ending.foreshadow.includes("{villain"), "복선 한 줄에 악당 이름을 박지 않는다");
});

test("층 사이 장면은 보스방(각 층 20번째)을 처음 깼을 때만, 10층은 본편 끝이다", () => {
  assert.equal(sceneAfterClear(20, true), 1);
  assert.equal(sceneAfterClear(180, true), 9);
  assert.equal(sceneAfterClear(200, true), "end");
  assert.equal(sceneAfterClear(20, false), null);
  assert.equal(sceneAfterClear(19, true), null);
  assert.equal(sceneAfterClear(921, true), null);
  assert.equal(sceneAfterClear(910, true), null);
});

test("층 깨기 소리는 층 사이 장면과 같은 때: 보스 탈출 별을 처음 받을 때(층 전체 3별·완주 배지와 무관), 다시 깨면 없다", () => {
  assert.equal(sceneAfterRun(20, true, true), 1);
  assert.equal(sceneAfterRun(200, true, true), "end");
  assert.equal(sceneAfterRun(20, true, false), null, "이미 깬 보스방을 다시 깨면 장면도 소리도 없다");
  assert.equal(sceneAfterRun(20, false, true), null, "출구 별을 못 받았으면 없다");
  assert.equal(sceneAfterRun(19, true, true), null);
  assert.equal(sceneAfterRun(null, true, true), null);
});

test("단계 화면은 층 깨기 소리를 층 사이 장면(sceneAfterRun)에 묶는다", () => {
  const src = readFileSync(new URL("../src/app/level-screen.ts", import.meta.url), "utf8");
  assert.match(src, /floorClear: scene !== null/);
  assert.doesNotMatch(src, /floorClear:[^,]*badges/);
});

test("이야기 주소: #/story/intro · 2 · end, 그 밖은 첫 화면", () => {
  for (const id of ["intro", "end", 1, 9] as const) {
    assert.deepEqual(parseRoute(routeHref({ name: "story", scene: id })), { name: "story", scene: id });
    assert.ok(isSceneId(id));
  }
  for (const bad of ["#/story/0", "#/story/10", "#/story/x", "#/story"]) assert.deepEqual(parseRoute(bad), { name: "start" }, bad);
});
