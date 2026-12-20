import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { ALLOWED_RANGES, NOT_ALLOWED_MESSAGE, UNICODE_ESCAPE_MESSAGE, allowedChar, disallowedLine, entranceRefusal } from "../src/runner/student-code.ts";
import { ServerRunner } from "../src/runner/server-runner.ts";

// 입구 글자 제한(#200 5): javac 와 판정기가 소스를 다르게 읽는 길을 셈이 아니라 허용 목록으로 막는다.
// 인쇄 가능한 ASCII · 탭 · 줄바꿈 · 한글(음절·자모)만 받고, 글·주석 안이어도 그 밖의 글자가 원문 어디든 있으면 거절한다.
const head = "public class Solution extends Adventure {\n    @Override\n    public void run() {\n";
const body = (lines: string) => `${head}${lines}    }\n}\n`;

test("무시 글자·결합 부호·서로게이트와 역슬래시 + u 꼴은 모두 거절한다", () => {
  const invisible = ["\u00AD", "\u200B", "\u200D", "\uFEFF", "\u2060", "\u0301", "\u202E", "\uD83D\uDE00", "\uD83D"];
  for (const ch of invisible) {
    const r = entranceRefusal(body(`        void go${ch}while() { }\n`));
    assert.deepEqual(r, { line: 4, message: NOT_ALLOWED_MESSAGE }, `U+${ch.codePointAt(0)!.toString(16)}`);
  }
  // 글 안·주석 안의 비한글 글자도 거절한다
  assert.equal(entranceRefusal(body('        String s = "caf\u00e9";\n'))?.message, NOT_ALLOWED_MESSAGE);
  assert.equal(entranceRefusal(body("        // 주석 \u201C따옴표\u201D\n"))?.message, NOT_ALLOWED_MESSAGE);
  for (const shape of ["        // \\u005c\\\\\\u000a while (true) { hero.step(); }\n", "        /*\\u005c\\u002a/ hero.turnLeft(); /**/\n", "        /*\\u002a/ hero.turnLeft(); /**/\n", "        char c = '\\u0041';\n"]) {
    assert.deepEqual(entranceRefusal(body(shape)), { line: 4, message: UNICODE_ESCAPE_MESSAGE }, shape);
  }
});

test("한글 식별자·글 안 한글·한글 주석·자모는 통과한다", () => {
  for (const ok of ["        int 걸음수 = 3;\n", '        String 이름 = "한글 문자열";\n', "        // 한글 주석 ㄱㄴㄷ ㅏㅓ\n", "        int \u1100\u1161\u11A8 = 1;\n", "        void 가기() { }\n", "\tint a;\n"]) {
    assert.equal(entranceRefusal(body(ok)), null, ok);
  }
});

test("낱글자: 인쇄 ASCII·탭·줄바꿈만 허용하고 제어 글자·DEL·CR·NBSP·전각·따옴표 모양은 거절", () => {
  for (let c = 0x20; c <= 0x7e; c++) assert.ok(allowedChar(c), String.fromCharCode(c));
  assert.ok(allowedChar(9) && allowedChar(10));
  for (const c of [0, 8, 11, 12, 13, 27, 0x7f, 0x80, 0xa0, 0xad, 0x201c, 0xb7, 0x2014, 0xff21, 0x301, 0xd800, 0xdfff, 0xe000, 0xfffd]) assert.ok(!allowedChar(c), `U+${c.toString(16)}`);
  assert.equal(disallowedLine("a\nb\nc\u00AD"), 3);
  assert.equal(disallowedLine("a\nb\n"), null);
});

test("거절 문장·허용 구간은 엔진 정본 한 파일에서만 온다(서버 StudentCode 와 같은 값은 엔진 SourceCharsTest 가 본다)", () => {
  const json = JSON.parse(readFileSync(new URL("../../engine/src/main/resources/kr/sandcorp/dungeon/student-code-rules.json", import.meta.url), "utf8")) as { allowed: string[]; messages: Record<string, string> };
  assert.equal(UNICODE_ESCAPE_MESSAGE, json.messages.unicodeEscape);
  assert.equal(NOT_ALLOWED_MESSAGE, json.messages.notAllowed);
  assert.deepEqual(ALLOWED_RANGES.map(([a, b]) => `${a.toString(16).toUpperCase().padStart(4, "0")}-${b.toString(16).toUpperCase().padStart(4, "0")}`), json.allowed);
  // 두 문장이 화면 코드에 따로 적혀 있지 않다
  for (const dir of ["../src/runner/", "../src/app/"]) {
    for (const f of readdirSync(new URL(dir, import.meta.url)).filter((n) => n.endsWith(".ts") && n !== "student-code.ts")) {
      const src = readFileSync(new URL(`${dir}${f}`, import.meta.url), "utf8");
      assert.ok(!src.includes("이 글자 모양은 쓸 수 없으니") && !src.includes("쓸 수 없는 글자가 있어요"), `${f} 가 거절 문장을 따로 적었다`);
    }
  }
});

test("서버 실행기도 서버를 부르기 전에 같은 문장으로 줄 번호와 함께 거절한다", async () => {
  let calls = 0;
  const runner = new ServerRunner(async () => {
    calls++;
    return {};
  });
  const r = await runner.compile(body("        void go\u200Bwhile() { }\n"), { id: "level-001", json: "{}" });
  assert.equal(calls, 0);
  assert.deepEqual(r.diagnostics, [{ severity: "error", line: 4, column: -1, message: NOT_ALLOWED_MESSAGE }]);
});

test("1–10층 시작 코드·힌트 뼈대(빈칸 ▮ 만 뺀)·변형 시작 코드는 허용 목록 안이다", () => {
  const dir = new URL("../../levels/", import.meta.url);
  const bad: string[] = [];
  for (const f of readdirSync(dir).filter((n) => /^level-\d{3}\.json$/.test(n))) {
    const lv = JSON.parse(readFileSync(new URL(f, dir), "utf8")) as { startCode?: string; hints?: { skeleton?: string }; variants?: { startCode?: string }[] };
    const shown = [lv.startCode, lv.hints?.skeleton?.replaceAll("▮", ""), ...(lv.variants ?? []).map((v) => v.startCode)].filter((x): x is string => typeof x === "string");
    for (const s of shown) if (disallowedLine(s) != null) bad.push(`${f}: ${s.split("\n")[disallowedLine(s)! - 1]}`);
  }
  assert.deepEqual(bad, []);
});

test("안 보이는 한글 채움 글자·미배정 자리는 거절하고 구간 끝의 배정된 한글은 통과한다(#202 6)", () => {
  const refused = [0x115f, 0x1160, 0x3164, 0x3130, 0x318f, 0xa97d, 0xa97e, 0xa97f, 0xd7c7, 0xd7ca, 0xd7fc, 0xd7ff];
  for (const cp of refused) {
    assert.equal(allowedChar(cp), false, `U+${cp.toString(16)}`);
    assert.deepEqual(entranceRefusal(body(`        int ${String.fromCodePoint(cp)} = 1;\n`)), { line: 4, message: NOT_ALLOWED_MESSAGE }, `U+${cp.toString(16)}`);
  }
  for (const cp of [0x1100, 0x115e, 0x1161, 0x11ff, 0x3131, 0x3163, 0x3165, 0x318e, 0xa960, 0xa97c, 0xac00, 0xd7a3, 0xd7b0, 0xd7c6, 0xd7cb, 0xd7fb]) assert.equal(allowedChar(cp), true, `U+${cp.toString(16)}`);
  assert.equal(entranceRefusal(body("        int 걸음수 = 3;\n")), null);
});
