import { test } from "node:test";
import assert from "node:assert/strict";
import { complete } from "../src/completion.ts";
import { scan } from "../src/scope.ts";

const CH1 = ["hero.step", "hero.turn", "hero.turnLeft", "hero.turnRight", "Direction"];
const CH9 = [...CH1, "for", "if", "while", "variable", "method", "params", "return", "array", "foreach", "Enemy", "Enemy.getX", "Enemy.getY", "hero.scanList", "List", "ArrayList"];

/** `|` 자리가 커서. 앞은 before, 뒤는 tail. */
function at(text: string, open: string[], opts: { force?: boolean; head?: string; tail?: string } = {}) {
  const i = text.indexOf("|");
  const r = complete(text.slice(0, i), open, [], { ...opts, tail: text.slice(i + 1) + (opts.tail ?? "") });
  return r ? r.candidates.map((c) => c.entry.label) : [];
}
const names = (xs: string[]) => xs.map((l) => l.replace(/\(.*$/, ""));

// ── 1. 단계가 주는 객체 ───────────────────────────────

test("1-1: h → hero 를 낸다", () => {
  assert.deepEqual(at("    h|", CH1), ["hero"]);
});

test("1-1: 단계 객체는 owner 항목이 열려 있을 때만, 열린 owner 만 낸다", () => {
  assert.deepEqual(at("D|", CH1), ["Direction"]);
  // hero 항목이 하나도 안 열렸으면 hero 도 없다
  assert.deepEqual(at("h|", ["for"]), []);
  // 잠긴 챕터의 형·owner 는 새지 않는다
  assert.deepEqual(at("E|", CH1), []);
  assert.deepEqual(at("C|", CH1), []);
  assert.deepEqual(at("L|", CH1), []);
});

test("열린 형은 전과 같이 낱말 후보로 나온다", () => {
  assert.ok(at("fo|", CH9).includes("for"));
  assert.ok(at("En|", CH9).includes("Enemy"));
});

test("단계 객체 hero 는 새로 열린 항목이면 ✨ 로 위에 선다", () => {
  const r = complete("h", CH1, ["hero.step"]);
  assert.equal(r?.candidates[0].entry.label, "hero");
  assert.equal(r?.candidates[0].isNew, true);
});

// ── 2. 커서에서 보이는 선언 이름 ─────────────────────

test("앞줄에 선언한 지역 변수가 다음 줄에서 후보로 뜬다", () => {
  assert.deepEqual(at("public void run() {\n    int count = 0;\n    co|\n}", CH9), ["count"]);
});

test("커서 뒤에 선언한 지역 변수는 뺀다", () => {
  assert.deepEqual(at("public void run() {\n    la|\n    int later = 1;\n}", CH9), []);
});

test("다른 메서드의 지역 변수는 뺀다", () => {
  const src = "void a() {\n    int secret = 1;\n}\n\nvoid b() {\n    int mine = 2;\n    s|\n}";
  assert.deepEqual(at(src, CH9), []);
  assert.deepEqual(at(src.replace("s|", "m|"), CH9), ["mine"]);
});

test("닫힌 블록 안의 변수는 블록 밖에서 안 보인다", () => {
  const src = "public void run() {\n    for (int i = 0; i < 3; i++) {\n        int inner = i;\n    }\n    in|\n}";
  assert.deepEqual(at(src, CH9), []);
  // 블록 안에서는 보인다
  assert.deepEqual(at("public void run() {\n    for (int i = 0; i < 3; i++) {\n        int inner = i;\n        in|\n    }\n}", CH9), ["inner"]);
});

test("매개변수·for 변수·for-each 변수가 보인다", () => {
  assert.deepEqual(at("void walk(int steps) {\n    st|\n}", CH9), ["steps"]);
  assert.deepEqual(at("public void run() {\n    for (int idx = 0; idx < 3; idx++) {\n        id|\n    }\n}", CH9), ["idx"]);
  assert.deepEqual(at("public void run() {\n    for (Enemy foe : hero.scanList()) {\n        fo|\n    }\n}", CH9).filter((n) => n === "foe"), ["foe"]);
  // for 머리글의 변수는 for 밖에서 안 보인다
  assert.deepEqual(at("public void run() {\n    for (int idx = 0; idx < 3; idx++) { }\n    id|\n}", CH9), []);
});

test("필드·메서드·클래스는 커서 뒤에 선언돼도 보인다", () => {
  const src = "public void run() {\n    wa|\n}\n\nint wallet = 3;\nvoid walk(int n) { }\nclass Warrior { }";
  assert.deepEqual(names(at(src, CH9)).sort(), ["walk", "wallet", "Warrior"].filter((n) => n.startsWith("wa")).sort());
  assert.deepEqual(at(src.replace("wa|", "Wa|"), CH9), ["Warrior"]);
});

test("메서드 후보는 매개변수까지 보이고, 고르면 괄호가 들어간다", () => {
  const r = complete("    wa", CH9, [], { head: "", tail: "\n}\nvoid walk(int n) { }" });
  const e = r?.candidates.find((c) => c.entry.label.startsWith("walk"))?.entry;
  assert.equal(e?.label, "walk(int n)");
  assert.equal(e?.snippet, "walk(▮)");
});

test("쉼표로 이은 선언·제네릭·배열 형도 이름을 잡는다", () => {
  const src = "public void run() {\n    int aa = 1, ab = 2;\n    List<Enemy> alist = hero.scanList();\n    int[] arr = new int[3];\n    a|\n}";
  assert.deepEqual(names(at(src, CH9)).sort(), ["aa", "ab", "alist", "arr"]);
});

test("비교의 > 나 호출 인자는 선언으로 잡지 않는다", () => {
  const src = "public void run() {\n    if (hero.getX() > limit) { }\n    foo(first, second);\n    f|\n}";
  assert.deepEqual(names(at(src, CH9)), ["for", "for-each"]);
});

test("문자열·주석 안의 낱말은 선언이 아니다", () => {
  const src = "public void run() {\n    // int ghost = 1;\n    String s = \"int phantom = 2;\";\n    p|\n}";
  assert.deepEqual(at(src, CH9), []);
});

test("보이지 않는 틀(head)의 클래스 필드도 후보가 된다", () => {
  const head = "public class Solution extends Adventure {\n    int total = 0;\n\n";
  assert.deepEqual(at("    to|", CH9, { head, tail: "\n}\n}" }), ["total"]);
});

test("치고 있는 낱말 자신은 후보가 아니다", () => {
  assert.deepEqual(at("public void run() {\n    int cou|\n}", CH9), []);
});

// ── 3. 점 뒤 멤버 ─────────────────────────────────────

test("배열 변수 뒤 점에는 length 가 뜬다", () => {
  assert.deepEqual(at("public void run() {\n    int[] items = new int[3];\n    items.|\n}", CH9), ["length"]);
  assert.deepEqual(at("public void run() {\n    int[] items = new int[3];\n    items.le|\n}", CH9), ["length"]);
});

test("this. 뒤에는 그 클래스의 필드와 메서드가 뜬다", () => {
  const src = "class Bag {\n    int size;\n    void add(int v) { }\n    void run() {\n        this.|\n    }\n}\nclass Other { int nope; }";
  assert.deepEqual(names(at(src, CH9)).sort(), ["add", "run", "size"]);
});

test("직접 만든 클래스 변수 뒤 점에는 그 클래스의 멤버가 뜬다", () => {
  const src = "class Bag {\n    int size;\n    void add(int v) { }\n}\npublic void run() {\n    Bag bag = new Bag();\n    bag.|\n}\nclass Other { int nope; }";
  assert.deepEqual(names(at(src, CH9)).sort(), ["add", "size"]);
  assert.deepEqual(names(at(src.replace("bag.|", "bag.a|"), CH9)), ["add"]);
});

test("열린 api 형 변수(Enemy)는 그 형의 멤버를 낸다", () => {
  const src = "public void run() {\n    for (Enemy foe : hero.scanList()) {\n        foe.|\n    }\n}";
  assert.deepEqual(names(at(src, CH9)).sort(), ["getX", "getY"]);
});

test("모르는 변수 뒤 점은 후보가 없다", () => {
  assert.deepEqual(at("public void run() {\n    ghost.|\n}", CH9), []);
});

test("hero. 는 전과 같다", () => {
  assert.deepEqual(names(at("hero.|", CH1)).sort(), ["step", "step", "turn", "turnLeft", "turnRight"]);
});

// ── 4. 빈 줄 Ctrl+Space ───────────────────────────────

test("빈 줄에서 Ctrl+Space 는 쓸 수 있는 이름 전체를 낸다", () => {
  const src = "public void run() {\n    int count = 0;\n    |\n}\nvoid other() {\n    int hidden = 1;\n}";
  const got = names(at(src, CH9, { force: true }));
  for (const want of ["hero", "Direction", "for", "Enemy", "count", "other", "run"]) assert.ok(got.includes(want), `${want} 없음: ${got}`);
  assert.ok(!got.includes("hidden"));
  assert.ok(!got.includes("Compass"));
  assert.ok(!got.includes("step"));
});

test("빈 줄에서도 force 가 아니면 후보가 없다", () => {
  assert.deepEqual(at("public void run() {\n    |\n}", CH9), []);
});

test("빈 편집기(단계 1)에서 Ctrl+Space 는 hero 와 Direction 을 낸다", () => {
  assert.deepEqual(at("|", CH1, { force: true }), ["hero", "Direction"]);
});

test("force 에 접두어가 있으면 접두어로 좁힌다", () => {
  assert.deepEqual(at("    h|", CH1, { force: true }), ["hero"]);
});

// ── 범위 나무 ─────────────────────────────────────────

test("안 닫힌 중괄호도 끝까지를 범위로 본다", () => {
  const root = scan("class A {\n    void m() {\n        int x = 1;\n");
  assert.equal(root.children[0].children[0].kind, "method");
  assert.equal(root.children[0].children[0].decls[0].name, "x");
});
