import assert from "node:assert/strict";
import { test } from "node:test";
import { instrumentLines } from "../src/runner/instrument.ts";

test("행동 호출에만 줄 번호를 넣고 줄 수는 그대로다", () => {
  const src = 'a();\nhero.step();\n  hero\n    .turnLeft();\nif (hero.isBlocked()) {}\n// hero.step()\nString s = "hero.step()";\n/* hero.step()\n hero.step() */\nx.hero.step();\nthis.hero.turn(D);\n';
  const out = instrumentLines(src);
  assert.equal(out.split("\n").length, src.split("\n").length);
  assert.equal(
    out,
    'a();\nhero.at(2).step();\n  hero\n    .at(4).turnLeft();\nif (hero.isBlocked()) {}\n// hero.step()\nString s = "hero.step()";\n/* hero.step()\n hero.step() */\nx.hero.step();\nthis.hero.at(11).turn(D);\n',
  );
});
