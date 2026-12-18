import assert from "node:assert/strict";
import { test } from "node:test";
import { instrumentLines } from "../src/runner/instrument.ts";

test("행동 호출에만 줄 번호를 넣고 줄 수는 그대로다", () => {
  const src = 'a();\nhero.step();\n  hero\n    .turnLeft();\nif (hero.isBlocked()) {}\n// hero.step()\nString s = "hero.step()";\n/* hero.step()\n hero.step() */\nx.hero.step();\nthis.hero.turn(D);\n';
  const out = instrumentLines(src);
  assert.equal(out.split("\n").length, src.split("\n").length);
  assert.equal(
    out,
    'a();\nkr.sandcorp.dungeon.Hero.at(2, hero).step();\n  kr.sandcorp.dungeon.Hero.at(4, hero)\n    .turnLeft();\nif (hero.isBlocked()) {}\n// hero.step()\nString s = "hero.step()";\n/* hero.step()\n hero.step() */\nkr.sandcorp.dungeon.Hero.at(10, x.hero).step();\nkr.sandcorp.dungeon.Hero.at(11, this.hero).turn(D);\n',
  );
});

test("7층 answer 도 행동이라 줄 번호를 넣고, 읽기만 하는 ask·getShout·isDoorOpen 은 건드리지 않는다", () => {
  const src = "int q = hero.ask();\nhero.answer(q);\nif (hero.isDoorOpen(1) && hero.getShout() > 0) {}\n";
  assert.equal(
    instrumentLines(src),
    "int q = hero.ask();\nkr.sandcorp.dungeon.Hero.at(2, hero).answer(q);\nif (hero.isDoorOpen(1) && hero.getShout() > 0) {}\n",
  );
});

test("10층 cast 도 한 턴을 쓰는 행동이라 줄 번호를 넣고, 읽기만 하는 getSpell·getSpellBook·getKeyOrder 는 건드리지 않는다", () => {
  const src = "String s = hero.getSpell();\nhero.cast(s);\nint[] o = hero.getKeyOrder(); var b = hero.getSpellBook();\n";
  assert.equal(
    instrumentLines(src),
    "String s = hero.getSpell();\nkr.sandcorp.dungeon.Hero.at(2, hero).cast(s);\nint[] o = hero.getKeyOrder(); var b = hero.getSpellBook();\n",
  );
});
