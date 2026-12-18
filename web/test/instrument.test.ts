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
