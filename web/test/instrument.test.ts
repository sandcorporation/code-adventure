import assert from "node:assert/strict";
import { test } from "node:test";
import { instrumentLines, unicodeEscapeLine } from "../src/runner/instrument.ts";

test("행동 호출에만 줄 번호를 넣고 줄 수는 그대로다", () => {
  const src = 'a();\nhero.step();\n  hero\n    .turnLeft();\nif (hero.isBlocked()) {}\n// hero.step()\nString s = "hero.step()";\n/* hero.step()\n hero.step() */\nx.hero.step();\nthis.hero.turn(D);\n';
  const out = instrumentLines(src);
  assert.equal(out.split("\n").length, src.split("\n").length);
  assert.equal(
    out,
    'a();\nkr.sandcorp.dungeon.Hero.at(2, hero).step();\n  kr.sandcorp.dungeon.Hero.at(4, hero)\n    .turnLeft();\nif (hero.isBlocked()) {}\n// hero.step()\nString s = "hero.step()";\n/* hero.step()\n hero.step() */\nkr.sandcorp.dungeon.Hero.at(10, x.hero).step();\nkr.sandcorp.dungeon.Hero.at(11, this.hero).turn(D);\n',
  );
});

test("7층 answer 도 행동이라 줄 번호를 넣고, 읽기만 하는 ask·getShout 은 건드리지 않는다", () => {
  const src = "int q = hero.ask();\nhero.answer(q);\nif (hero.getShout() > 0) {}\n";
  assert.equal(instrumentLines(src), "int q = hero.ask();\nkr.sandcorp.dungeon.Hero.at(2, hero).answer(q);\nif (hero.getShout() > 0) {}\n");
});

test("isDoorOpen 은 틀린 문 번호에 예외를 던져서(#208) 어느 줄인지 알도록 줄 번호를 넣는다", () => {
  assert.equal(instrumentLines("a();\nif (hero.isDoorOpen(2)) {}\n"), "a();\nif (kr.sandcorp.dungeon.Hero.at(2, hero).isDoorOpen(2)) {}\n");
});

test("10층 cast 도 한 턴을 쓰는 행동이라 줄 번호를 넣고, 읽기만 하는 getSpell·getSpellBook·getKeyOrder 는 건드리지 않는다", () => {
  const src = "String s = hero.getSpell();\nhero.cast(s);\nint[] o = hero.getKeyOrder(); var b = hero.getSpellBook();\n";
  assert.equal(
    instrumentLines(src),
    "String s = hero.getSpell();\nkr.sandcorp.dungeon.Hero.at(2, hero).cast(s);\nint[] o = hero.getKeyOrder(); var b = hero.getSpellBook();\n",
  );
});

test("유니코드 이스케이프: 원문에 역슬래시 + u 가 한 번이라도 있으면 그 줄을 돌려준다(주석·글·문자 안 모든 꼴)", () => {
  // 주석을 닫는 별
  assert.equal(unicodeEscapeLine("int a;\nhero.step(); /*\\u002a/ hero.turnLeft(); /**/\n"), 2);
  assert.equal(unicodeEscapeLine("wh\\u0069le (x) {}"), 1);
  // 풀려 나온 역슬래시
  assert.equal(unicodeEscapeLine("x();\n/*\\u005c\\u002a/ hero.turnLeft(); /**/\n"), 2);
  // 한 줄 주석 안에서 줄바꿈을 만드는 꼴
  assert.equal(unicodeEscapeLine("x();\ny();\n// \\u005c\\\\\\u000a while (true) {\n"), 3);
  assert.equal(unicodeEscapeLine("// 한 줄 주석 \\u000a hero.step();"), 1);
  // 글·문자·글 덩어리 안도 거절한다
  assert.equal(unicodeEscapeLine('String s = "a\\u0022 + b";\n'), 1);
  assert.equal(unicodeEscapeLine("char c = '\\u005c';\n"), 1);
  assert.equal(unicodeEscapeLine('String s = "caf\\u00e9";\n'), 1);
  assert.equal(unicodeEscapeLine('x();\nString s = "\\\\u0041";\n'), 2, "역슬래시가 짝수 개여도 거절한다 — 셈을 흉내 내지 않는다");
  assert.equal(unicodeEscapeLine('String t = """\n  \\u0041\n""";\nhero.step();\n'), 2);
  assert.equal(unicodeEscapeLine("hero.step();\n"), null);
  assert.equal(unicodeEscapeLine('String s = "한글 \\n 줄바꿈";\n'), null, "\\n 같은 보통 이스케이프는 막지 않는다");
});
