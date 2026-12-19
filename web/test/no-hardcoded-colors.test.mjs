// 색은 theme.json 에만 둔다: web/src 와 index.html 에 색 값이 있으면 실패한다.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";

const ROOT = new URL("..", import.meta.url).pathname;
const NAMED = "white|black|red|green|blue|yellow|orange|purple|pink|gray|grey|brown|cyan|magenta|silver|gold|navy|teal|lime|maroon|olive|aqua|fuchsia|ivory|beige|coral|crimson|indigo|khaki|lavender|salmon|tan|violet";
const PATTERNS = [
  ["#rgb 값", /#[0-9a-fA-F]{8}\b|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3,4}\b/],
  ["rgb()/hsl()", /\b(?:rgba?|hsla?|hwb|lab|lch|oklch|oklab)\s*\(/i],
  ["three.js 색 숫자", /\b0x[0-9a-fA-F]{6}\b/],
  ["색 이름(따옴표 문자열)", new RegExp(`["'\`](?:${NAMED})["'\`]`, "i")],
  ["색 이름(CSS 값)", new RegExp(`:\\s*[^;{}]*\\b(?:${NAMED})\\b[^;{}]*;`, "i")],
];

function files(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}

function strip(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " ")).replace(/(^|[^:])\/\/.*$/gm, "$1");
}

test("색 값이 theme.json 밖에 없다", () => {
  const targets = [...files(join(ROOT, "src")).filter((f) => /\.(ts|css|html)$/.test(f)), join(ROOT, "index.html")];
  const hits = [];
  for (const f of targets) {
    strip(readFileSync(f, "utf8")).split("\n").forEach((line, i) => {
      for (const [name, re] of PATTERNS) if (re.test(line)) hits.push(`${f.replace(ROOT, "web/")}:${i + 1} ${name}: ${line.trim()}`);
    });
  }
  assert.deepEqual(hits, []);
});

test("검사가 실제로 색을 잡는다", () => {
  const bad = ['color: #fff;', "x.set('#123456')", "new Color(0xff0000)", "background: rgb(1,2,3);", 'new Color("red")', "border: 1px solid black;"];
  for (const line of bad) assert.ok(PATTERNS.some(([, re]) => re.test(line)), line);
});

test("theme.json: 숲·바다·밤, 이름 말고 토큰 23개씩", () => {
  const theme = JSON.parse(readFileSync(join(ROOT, "..", "theme.json"), "utf8"));
  assert.deepEqual(Object.keys(theme.themes), ["forest", "sea", "night"]);
  const tokens = Object.keys(theme.themes.forest).filter((k) => k !== "name");
  assert.equal(tokens.length, 23);
  for (const t of Object.values(theme.themes)) assert.deepEqual(Object.keys(t), ["name", ...tokens]);
});
