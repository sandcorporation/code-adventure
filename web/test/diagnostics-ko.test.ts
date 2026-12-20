import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { duplicatedFrameLines, explainDiagnostics, friendlyMessage, parenState, toEditorLine } from "../src/diagnostics-ko.ts";
import { buildSource, computeLayout } from "../src/layout.ts";

const sym = (kind: string, name: string) => `cannot find symbol\n  symbol:   ${kind} ${name}\n  location: class Solution`;

// 원본 진단 → 문구
const TABLE: Array<[string, string]> = [
  ["';' expected", "줄 끝에 ; 가 빠졌어요"],
  ["')' expected", "닫는 ) 가 빠졌어요. ( 와 ) 의 짝을 맞춰 보세요"],
  ["'(' expected", "여는 ( 가 빠졌어요"],
  ["']' expected", "닫는 ] 가 빠졌어요"],
  ["reached end of file while parsing", "} 가 모자라요. 여는 { 마다 닫는 } 가 하나씩 있어야 해요"],
  ["class, interface, enum, or record expected", "} 가 너무 많거나, 코드가 클래스 밖에 있어요"],
  ["<identifier> expected", "이름이 빠졌어요. 변수나 메서드 이름을 써 주세요"],
  ["illegal start of expression", "여기에는 이 코드를 쓸 수 없어요. 앞줄의 ; 나 } 를 확인해 보세요"],
  ["not a statement", "명령이 아니에요. 값만 쓰지 말고 hero.step() 처럼 명령을 써 보세요"],
  ["unclosed string literal", "글자를 감싸는 닫는 \" 가 빠졌어요"],
  ["'else' without 'if'", "else 앞에 짝이 되는 if 가 없어요"],
  ["unreachable statement", "이 줄은 절대 실행되지 않아요. 앞의 return 이나 break 를 확인해 보세요"],
  ["missing return statement", "return 이 빠졌어요. 값을 돌려주는 메서드는 return 으로 끝나야 해요"],
  [sym("method", "stepp()"), "stepp 라는 명령이 없어요. 철자와 대소문자를 확인해 보세요"],
  [sym("variable", "count"), "count 라는 변수가 없어요. 먼저 선언했는지, 철자가 맞는지 확인해 보세요"],
  [sym("class", "Strng"), "Strng 라는 형(클래스)을 몰라요. 철자를 확인해 보세요"],
  ["incompatible types: String cannot be converted to int", "String 값을 int 칸에 넣을 수 없어요. 형을 맞춰 주세요"],
  ["incompatible types: possible lossy conversion from double to int", "double 값을 int 에 넣으면 소수점이 잘려요. 형을 맞춰 주세요"],
  ["variable x is already defined in method run()", "x 이름을 이미 썼어요. 다른 이름을 쓰거나 int 를 빼고 값만 넣어 보세요"],
  ["variable n might not have been initialized", "n 에 값을 넣기 전에 썼어요. 먼저 값을 정해 주세요"],
  ["cannot assign a value to final variable k", "k 은 final 이라 값을 바꿀 수 없어요"],
  ["bad operand types for binary operator '&&'", "'&&' 로 계산할 수 없는 값이에요. 양쪽 값의 형을 확인해 보세요"],
  ["int cannot be dereferenced", "int 값에는 . 으로 부를 명령이 없어요"],
  ["array required, but int found", "[ ] 는 배열에만 쓸 수 있어요. int 값이에요"],
  ["array required, but List<Enemy> found", "[ ] 는 배열에만 쓸 수 있어요. List<Enemy> 값이에요"],
  ["Careful is not abstract and does not override abstract method act(Hero) in Strategy", "Careful 에 Strategy 이 약속한 act 메서드가 없어요. 채워 넣어 주세요"],
  // 안쪽 클래스는 「Solution.Careful」, 다른 패키지의 약속은 「kr.sandcorp.dungeon.Strategy」로 적힌다(#152)
  ["Solution.Careful is not abstract and does not override abstract method act(kr.sandcorp.dungeon.Hero) in Strategy", "Careful 에 Strategy 이 약속한 act 메서드가 없어요. 채워 넣어 주세요"],
  ["Careful is not abstract and does not override abstract method act(kr.sandcorp.dungeon.Hero) in kr.sandcorp.dungeon.Strategy", "Careful 에 Strategy 이 약속한 act 메서드가 없어요. 채워 넣어 주세요"],
  ["method turn in class Adventure cannot be applied to given types;\n  required: no arguments\n  found:    int\n  reason: actual and formal argument lists differ in length", "turn 에는 값을 넣지 않아요"],
  ["method turn in class Adventure cannot be applied to given types;\n  required: no arguments\n  found:    int", "turn 에 넣은 값의 개수나 형이 맞지 않아요"],
  // 실행기 원문은 클래스 이름에 패키지가 붙는다(#204 4: 이 줄이 영어 원문 자리 문구로 뭉뚱그려졌다)
  ["method turn in class kr.sandcorp.dungeon.Hero cannot be applied to given types;\n  required: kr.sandcorp.dungeon.Direction\n  found:    kr.sandcorp.dungeon.Direction,int\n  reason: actual and formal argument lists differ in length", "turn 에는 값을 하나만 넣어요"],
  ["method cast in class kr.sandcorp.dungeon.Hero cannot be applied to given types;\n  required: java.lang.String\n  found:    no arguments\n  reason: actual and formal argument lists differ in length", "cast 에는 값을 하나만 넣어요"],
  ["method put in class Foo cannot be applied to given types;\n  required: Map<String,String>,int\n  found:    int\n  reason: actual and formal argument lists differ in length", "put 에는 값을 2개 넣어요"],
  ["method turn in class kr.sandcorp.dungeon.Hero cannot be applied to given types;\n  required: kr.sandcorp.dungeon.Direction\n  found:    int\n  reason: argument mismatch; int cannot be converted to kr.sandcorp.dungeon.Direction", "turn 에 넣은 값의 개수나 형이 맞지 않아요"],
  ["method onBlocked() is already defined in class Solution", "onBlocked 이름의 메서드를 이미 만들었어요. 같은 메서드가 둘이면 하나를 지워 주세요"],
  ["method walk(int) is already defined in class Solution", "walk 이름의 메서드를 이미 만들었어요. 같은 메서드가 둘이면 하나를 지워 주세요"],
  ["statements not expected outside of methods and initializers", "명령은 메서드 { } 안에 써야 해요. run() 의 } 가 너무 일찍 닫히지 않았는지 확인해 보세요"],
  ["class, interface, annotation type, enum, record, method or field expected", "} 가 너무 많거나, 코드가 클래스 밖에 있어요"],
  ["compact source file does not have main method in the form of void main() or void main(String[] args)", "} 가 너무 많거나, 코드가 클래스 밖에 있어요"],
  ["unreported exception InterruptedException; must be caught or declared to be thrown", "InterruptedException 예외를 처리하지 않았어요. try-catch 로 감싸 보세요"],
];

for (const [raw, want] of TABLE) {
  test(`문구: ${raw.split("\n")[0]}`, () => assert.equal(friendlyMessage(raw), want));
}

// #199 3: 영어 원문이 학생 화면에 그대로 나오지 않는다
const hangul = /[가-힣]/;

test("짝으로 오는 기호 오류(')' or ',' expected)는 어느 기호가 필요한지 한국어로 말한다", () => {
  assert.equal(friendlyMessage("')' or ',' expected"), "닫는 ) 또는 쉼표(,) 가 필요한 자리예요. 괄호·쉼표를 확인해 보세요");
  assert.equal(friendlyMessage("';' or ',' expected"), "세미콜론(;) 또는 쉼표(,) 가 필요한 자리예요. 세미콜론·쉼표를 확인해 보세요");
  assert.equal(friendlyMessage("'(' or '[' expected"), "여는 ( 또는 여는 [ 가 필요한 자리예요. 괄호를 확인해 보세요");
});

test("모르는 영어 오류는 영어 원문 대신 한국어 한 줄", () => {
  const long = "some brand new compiler complaint ".repeat(10);
  for (const raw of [long, "weird", "illegal character: '\\u201c'"]) {
    const m = friendlyMessage(raw);
    assert.match(m, hangul, raw);
    assert.doesNotMatch(m, /[A-Za-z]{4,}/, m);
    assert.ok(m.length < 120, m);
  }
  assert.equal(friendlyMessage("weird"), "코드에 문제가 있어요. 괄호·쉼표·세미콜론·따옴표를 확인해 보세요");
});

test("흔한 구문 오류는 모두 쉬운 말이다", () => {
  for (const raw of [
    "orphaned case",
    "'catch' without 'try'",
    "'try' without 'catch', 'finally' or resource declarations",
    "break outside switch or loop",
    "continue outside of loop",
    "variable declaration not allowed here",
    "illegal start of statement",
    "integer number too large: 99999999999",
    "empty character literal",
    "illegal character: '\u201c'",
    "incompatible types: unexpected return value",
    "class expected",
  ]) {
    const m = friendlyMessage(raw);
    assert.match(m, hangul, raw);
    assert.doesNotMatch(m, /\b(outside|without|expected|allowed|illegal|orphaned|literal|statement|number|return value)\b/i, `${raw} → ${m}`);
  }
});

test("hero.step(4 1 4); 같은 줄은 줄 번호와 한국어로 나온다", () => {
  const full = buildSource("public void run() {\n    hero.step(4 1 4);\n}\n");
  const lay = computeLayout(full, "run");
  const line = full.split("\n").findIndex((l) => l.includes("hero.step(4 1 4)")) + 1;
  const [d] = explainDiagnostics([{ severity: "error", line, column: -1, message: "')' or ',' expected" }], full, lay.shown);
  assert.equal(d.text, "1번째 줄: 닫는 ) 또는 쉼표(,) 가 필요한 자리예요. 괄호·쉼표를 확인해 보세요");
  assert.equal(d.raw, "')' or ',' expected");
});

test("보이는 범위가 run() 안쪽일 때 줄 번호가 편집기 줄과 맞는다", () => {
  const full = buildSource("public void run() {\n    hero.step()\n    hero.step();\n}\n");
  const lay = computeLayout(full, "run");
  assert.equal(full.split("\n")[6].trim(), "hero.step()"); // 전체 7째 줄(import 둘 · 빈 줄 · 클래스 머리 · @Override · run 머리)
  assert.equal(toEditorLine(7, full, lay.shown), 1); // 편집기 1째 줄
  assert.equal(toEditorLine(8, full, lay.shown), 2);
  assert.equal(toEditorLine(1, full, lay.shown), -1); // import — 감춘 줄
  assert.equal(toEditorLine(9, full, lay.shown), -1); // run 의 닫는 중괄호
  const [d] = explainDiagnostics([{ severity: "error", line: 7, column: -1, message: "';' expected" }], full, lay.shown);
  assert.deepEqual([d.line, d.text], [1, "1번째 줄: 줄 끝에 ; 가 빠졌어요"]);
});

test("감춘 줄의 오류는 줄 번호 없이 알린다", () => {
  const full = buildSource("public void run() {\n    hero.step();\n}\n");
  const lay = computeLayout(full, "run");
  const [d] = explainDiagnostics([{ severity: "error", line: 1, column: -1, message: sym("class", "Adventure") }], full, lay.shown);
  assert.equal(d.line, -1);
  assert.match(d.text, /^편집기에 안 보이는 부분\(맨 위나 맨 아래\)에 문제가 있어요/);
});

test("file 범위는 전체 줄 그대로, 줄을 모르면 문구만", () => {
  const full = "a\nb\nc\n";
  assert.equal(toEditorLine(3, full, { start: 0, end: full.length }), 3);
  const [d] = explainDiagnostics([{ severity: "error", line: -1, column: -1, message: "public class 선언이 없다" }], full, { start: 0, end: full.length });
  assert.equal(d.text, "public class 선언이 없어요");
});

// 알 수 없는 오류도 줄 번호는 짚는다(영어 원문은 줄 문구에 쓰지 않고 raw 로만 남는다)
test("문구를 못 정한 오류도 고칠 줄을 짚는다", () => {
  const full = buildSource("public void run() {\n    hero.step();\n}\n");
  const lay = computeLayout(full, "run");
  const stepLine = full.split("\n").findIndex((l) => l.includes("hero.step();")) + 1;
  const [d] = explainDiagnostics([{ severity: "error", line: stepLine, column: -1, message: "some brand new compiler complaint" }], full, lay.shown);
  assert.equal(d.line, 1);
  assert.equal(d.text, "1번째 줄: 코드에 문제가 있어요. 괄호·쉼표·세미콜론·따옴표를 확인해 보세요");
});

test("두 번 만든 메서드: 두 줄 모두 한국어 문장과 줄 번호로 나온다", () => {
  const full = buildSource("public void onBlocked() {\n}\npublic void onBlocked() {\n}\npublic void run() {\n}\n");
  const lay = computeLayout(full, "class");
  const start = full.split("\n").findIndex((l) => l.includes("void onBlocked")) + 1;
  const ds = explainDiagnostics(
    [start, start + 2].map((line) => ({ severity: "error" as const, line, column: -1, message: "method onBlocked() is already defined in class Solution" })),
    full,
    lay.shown,
  );
  const first = toEditorLine(start, full, lay.shown);
  assert.ok(first > 0);
  assert.deepEqual(ds.map((d) => d.line), [first, first + 2]);
  for (const d of ds) assert.match(d.text, /^\d+번째 줄: onBlocked 이름의 메서드를 이미 만들었어요/);
});

// #199 1b: 잠긴 틀 안에 메서드 전체를 다시 쳐서 run() 안에 메서드가 들어간 경우를 알아본다
test("메서드 안에 메서드를 쓴 줄은 javac 가 뭐라 하든 그 까닭으로 말한다", () => {
  const nested = (header: string, raw: string) => {
    const full = buildSource(`void walk() {\n    hero.step();\n}\n\npublic void run() {\n    ${header} {\n        hero.step();\n    }\n    walk();\n}`);
    const lay = computeLayout(full, "method");
    const line = full.split("\n").findLastIndex((l) => l.includes(header)) + 1;
    const [d] = explainDiagnostics([{ severity: "error", line, column: -1, message: raw }], full, lay.shown);
    return d;
  };
  for (const [header, raw] of [["void walk()", "';' expected"], ["public void walk()", "illegal start of expression"], ["void go(int n)", "not a statement"], ["private int count()", "<identifier> expected"]]) {
    const d = nested(header, raw);
    assert.match(d.text, /^\d+번째 줄: 메서드 안에는 메서드를 만들 수 없어요 — 틀의 빈 칸에 쓰세요$/, `${header} / ${raw}`);
    assert.equal(d.raw, raw);
  }
});

test("run() 밖에 정상으로 둔 메서드 줄의 오류는 그대로 말한다", () => {
  const full = buildSource("void walk() {\n    hero.step()\n}\n\npublic void run() {\n    walk();\n}");
  const lay = computeLayout(full, "method");
  const line = full.split("\n").findIndex((l) => l.includes("hero.step()")) + 1;
  const [d] = explainDiagnostics([{ severity: "error", line, column: -1, message: "';' expected" }], full, lay.shown);
  assert.match(d.text, /줄 끝에 ; 가 빠졌어요/);
  const hdr = full.split("\n").findIndex((l) => l.includes("void walk()")) + 1;
  const [e] = explainDiagnostics([{ severity: "error", line: hdr, column: -1, message: "';' expected" }], full, lay.shown);
  assert.match(e.text, /줄 끝에 ; 가 빠졌어요/);
});

// #201 4: javac 가 같은 줄·같은 문구 진단을 두 번 내도(}가 모자란 코드) 같은 안내가 두 번 나오지 않는다
test("같은 줄·같은 문구 진단은 한 번만 안내한다", () => {
  const full = "public class A {\n    void run() {\n        int a = 1\n    }\n";
  const shown = { start: 0, end: full.length };
  const dup = { severity: "error" as const, line: 3, column: -1, message: "';' expected" };
  const out = explainDiagnostics([dup, { ...dup }, { ...dup, line: 4, message: "reached end of file while parsing" }], full, shown);
  assert.equal(out.length, 2, out.map((o) => o.text).join(" / "));
  assert.equal(out.filter((o) => o.line === 3).length, 1);
  // 줄이 다르거나 문구가 다르면 그대로 둔다
  assert.equal(explainDiagnostics([dup, { ...dup, line: 4 }], full, shown).length, 2);
});

// ---- #206: 1층 컴파일 안내 문장 — 실제 javac(브라우저와 같은 TeaVM 컴파일러) 원문 기록으로 ----
// 기록 만들기: node --experimental-strip-types scripts/record-diagnostics.ts (경우 목록 scripts/diagnostics-cases.json)
interface Recorded {
  level: string;
  body: string;
  shown: { start: number; end: number };
  source: string;
  diagnostics: Array<{ severity: "error" | "warning"; line: number; column: number; message: string }>;
}
const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), "..", "fixtures", "diagnostics");
const recorded = (name: string): Recorded => JSON.parse(readFileSync(join(FIXTURES, `${name}.json`), "utf8")) as Recorded;
const explainRecorded = (name: string, easy = false): string[] => {
  const f = recorded(name);
  return explainDiagnostics(f.diagnostics, f.source, f.shown, undefined, { easy }).map((d) => d.text);
};

test("기록한 javac 원문은 모두 오류가 하나 이상이고 줄 번호가 편집기 줄로 바뀐다", () => {
  const names = readdirSync(FIXTURES).filter((n) => n.endsWith(".json"));
  assert.ok(names.length >= 20, `기록이 모자란다: ${names.length}`);
  for (const n of names) {
    const f = recorded(n.replace(/\.json$/, ""));
    assert.ok(f.diagnostics.length > 0, `${n}: 컴파일 오류가 없다 — 오류가 나는 코드여야 한다`);
    // 클래스 끝 밖으로 번진 오류는 줄 번호 없이 알린다
    for (const t of explainDiagnostics(f.diagnostics, f.source, f.shown)) assert.match(t.text, /^(?:\d+번째 줄|편집기에 안 보이는 부분)/, `${n}: ${t.text}`);
  }
});

// 1. 값의 개수 — 명령마다 받는 개수는 학생 API 표(student-api.json)가 정본
const EXPECT_COUNT: Record<string, string> = {
  "[0]": "에는 값을 넣지 않아요",
  "[1]": "에는 값을 하나만 넣어요",
  "[0,1]": "에는 값을 하나만 넣거나 비워 둬요",
};
test("1층 명령마다 값 개수를 틀리게 넣은 호출은 몇 개를 넣는지 말한다(표에서 읽은 개수)", () => {
  const table = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "engine", "src", "main", "resources", "kr", "sandcorp", "dungeon", "student-api.json"), "utf8")) as { entries: Array<{ id: string; kind: string; owner?: string; since: number; params?: unknown[] }> };
  const firstFloor = table.entries.filter((e) => e.kind === "method" && e.owner === "hero" && e.since <= 19);
  const names = [...new Set(firstFloor.map((e) => e.id.slice("hero.".length)))];
  assert.deepEqual(names.sort(), ["rest", "step", "turn", "turnLeft", "turnRight"]);
  const files = readdirSync(FIXTURES).map((n) => n.replace(/\.json$/, ""));
  for (const name of names) {
    const counts = [...new Set(firstFloor.filter((e) => e.id === `hero.${name}`).map((e) => e.params?.length ?? 0))].sort();
    const want = `1번째 줄: ${name} ${EXPECT_COUNT[JSON.stringify(counts)]}`;
    const mine = files.filter((f) => f.startsWith(`count-${name}-`));
    assert.ok(mine.length > 0, `${name}: 개수를 틀리게 넣은 기록(count-${name}-*)이 없다`);
    for (const f of mine) {
      for (const easy of [true, false]) assert.deepEqual(explainRecorded(f, easy), [want], `${f} easy=${easy}`);
    }
  }
});

test("개수는 맞는데 형이 틀린 호출은 개수 문장이 아니다", () => {
  assert.doesNotMatch(friendlyMessage("no suitable method found for step(String)\n    method kr.sandcorp.dungeon.Hero.step() is not applicable"), /넣어요|비워/);
});

// 2. 패키지 이름이 새지 않는다
test("안내 문장에 kr.sandcorp.dungeon.·java.lang. 이 나오지 않는다(모든 기록·두 모드)", () => {
  for (const n of readdirSync(FIXTURES).map((x) => x.replace(/\.json$/, ""))) {
    for (const easy of [true, false]) for (const t of explainRecorded(n, easy)) assert.doesNotMatch(t, /kr\.sandcorp|java\.(lang|util)\./, `${n}: ${t}`);
  }
  for (const raw of [
    "incompatible types: java.lang.String cannot be converted to kr.sandcorp.dungeon.Direction",
    "array required, but java.util.List<kr.sandcorp.dungeon.Enemy> found",
    "incompatible types: possible lossy conversion from double to int",
    "kr.sandcorp.dungeon.Hero has private access in kr.sandcorp.dungeon.Hero",
  ]) assert.doesNotMatch(friendlyMessage(raw), /kr\.sandcorp|java\.(lang|util)\./, raw);
  assert.equal(friendlyMessage("incompatible types: int cannot be converted to kr.sandcorp.dungeon.Direction"), "int 값을 Direction 칸에 넣을 수 없어요. 형을 맞춰 주세요");
});

test("1층(쉬운 안내)은 형 이름 대신 「글자가 아니라 숫자를 넣어요」 꼴이다", () => {
  assert.deepEqual(explainRecorded("type-step-string", true), ["1번째 줄: 글자(따옴표 안)가 아니라 숫자를 넣어요"]);
  assert.deepEqual(explainRecorded("type-rest-string", true), ["1번째 줄: 글자(따옴표 안)가 아니라 숫자를 넣어요"]);
  assert.deepEqual(explainRecorded("type-turn-int", true), ["1번째 줄: 숫자가 아니라 Direction.LEFT 나 Direction.RIGHT 를 넣어요"]);
  assert.deepEqual(explainRecorded("type-turn-string", true), ["1번째 줄: 글자(따옴표 안)가 아니라 Direction.LEFT 나 Direction.RIGHT 를 넣어요"]);
  assert.deepEqual(explainRecorded("type-step-direction", true), ["1번째 줄: 방향이 아니라 숫자를 넣어요"]);
  assert.deepEqual(explainRecorded("type-step-double", true), ["1번째 줄: 소수점이 있는 수가 아니라 정수(1, 2, 3 …)를 넣어요"]);
  // 위 층은 형 이름을 쓰되 패키지는 뗀다
  assert.deepEqual(explainRecorded("type-step-string"), ["1번째 줄: String 값을 int 칸에 넣을 수 없어요. 형을 맞춰 주세요"]);
  assert.deepEqual(explainRecorded("type-turn-int"), ["1번째 줄: int 값을 Direction 칸에 넣을 수 없어요. 형을 맞춰 주세요"]);
});

// 3. 남는 닫는 괄호
test("남는 ) 는 「; 가 빠졌어요」가 아니라 괄호 짝을 먼저 말한다", () => {
  const want = ["1번째 줄: 닫는 ) 가 하나 더 있어요. ( 와 ) 의 짝을 맞춰 보세요"];
  assert.deepEqual(explainRecorded("paren-extra-close", true), want);
  assert.deepEqual(explainRecorded("paren-extra-close-turn"), want);
  // 괄호가 맞는 줄의 ; 오류는 그대로 말한다
  assert.deepEqual(explainRecorded("plain-missing-semicolon"), ["1번째 줄: 줄 끝에 ; 가 빠졌어요"]);
});

test("괄호 짝 판정(남는 ): 문자열 안 괄호·주석·이어지는 줄을 속지 않는다", () => {
  const at = (code: string, line: number) => parenState(code, line);
  assert.equal(at("hero.step(5));", 1), "extra");
  assert.equal(at('hero.cast(")");', 1), undefined);
  assert.equal(at("hero.step(5); // ))", 1), undefined);
  assert.equal(at("hero.step(\n    5);", 2), undefined); // 앞줄에서 연 괄호를 이 줄이 닫는다
  assert.equal(at("hero.step(\n    5));", 2), "extra");
  assert.equal(at("hero.step(5);\nhero.step(4));", 2), "extra");
  assert.equal(at("if (a) {\n    hero.step(4);\n}", 2), undefined);
});

// 4. 같은 줄의 열린 괄호
test("같은 줄에 닫히지 않은 ( 가 있으면 「앞줄을 보세요」 대신 그 괄호를 말한다", () => {
  assert.deepEqual(explainRecorded("paren-open-semicolon", true), ["1번째 줄: 여는 ( 에 짝이 되는 닫는 ) 가 빠졌어요. ( 와 ) 의 짝을 맞춰 보세요"]);
  // 괄호가 맞는 줄·앞줄 문제는 옛 문장 그대로
  const prev = explainRecorded("plain-prev-line-brace");
  assert.match(prev[0], /^3번째 줄: /);
  assert.ok(!prev.some((t) => /짝이 되는|하나 더/.test(t)), prev.join(" / "));
  assert.equal(friendlyMessage("illegal start of expression"), "여기에는 이 코드를 쓸 수 없어요. 앞줄의 ; 나 } 를 확인해 보세요");
});

test("괄호 짝 판정(안 닫힌 (): 문자열·주석·앞줄 문제를 이 줄에 씌우지 않는다", () => {
  const at = (code: string, line: number) => parenState(code, line);
  assert.equal(at("hero.turnLeft(;", 1), "missing");
  assert.equal(at('hero.cast("(");', 1), undefined);
  assert.equal(at("hero.step(5); // (", 1), undefined);
  assert.equal(at("hero.step(5;\nhero.step(4);", 2), undefined);
});

// #208 3: `hero.turn(Direction.UP)` 가 「UP 라는 변수가 없어요」로만 나와 있는 값이 무엇인지 알 수 없었다. 값 목록은 학생 API 표가 정본이다
test("Direction 에 없는 값은 있는 값을 말한다(1층은 그것만, 위 층은 지금 문장에 덧붙인다)", () => {
  for (const n of ["direction-up-turn", "direction-forward-turn"]) {
    assert.deepEqual(explainRecorded(n, true), ["1번째 줄: Direction 에는 LEFT·RIGHT 만 있어요"], n);
    const wide = explainRecorded(n);
    assert.equal(wide.length, 1, n);
    assert.match(wide[0], /라는 변수가 없어요\. 먼저 선언했는지, 철자가 맞는지 확인해 보세요 · Direction 에는 LEFT·RIGHT 만 있어요$/, wide[0]);
  }
  // 값 목록이 없는 이름은 옛 문장 그대로
  assert.equal(friendlyMessage(sym("variable", "count")), "count 라는 변수가 없어요. 먼저 선언했는지, 철자가 맞는지 확인해 보세요");
  assert.equal(friendlyMessage("cannot find symbol\n  symbol:   variable DOWN\n  location: class kr.sandcorp.dungeon.Compass"), "DOWN 라는 변수가 없어요. 먼저 선언했는지, 철자가 맞는지 확인해 보세요 · Compass 에는 NORTH·EAST·SOUTH·WEST 만 있어요");
});

// #208 4: 코드 칸에 `package …;`·`import …;` 를 치면 같은 줄에 「앞줄을 보세요」와 「명령이 아니에요」 둘이 나왔다
test("코드 칸의 package·import 줄은 「이 줄은 쓰지 않아요」 한 개로 말한다", () => {
  for (const n of ["package-line", "import-line"]) {
    for (const easy of [true, false]) assert.deepEqual(explainRecorded(n, easy), ["1번째 줄: 이 줄은 쓰지 않아요 — 지워요"], `${n} easy=${easy}`);
  }
});

// #212 3: `hero,step(4);` — javac 는 같은 줄에 「not a statement」(hero)와 「';' expected」(쉼표 자리)를 같이 낸다. 줄 끝에 ; 는 있으므로 앞의 것만 말한다
test("마침표 대신 쉼표를 친 hero,step(4); 는 「명령이 아니에요」 하나만 나오고 ; 가 빠졌다는 말은 없다(#212 3)", () => {
  const f = recorded("comma-for-dot");
  assert.deepEqual(f.diagnostics.map((d) => d.message), ["not a statement", "';' expected"], "javac 원문이 둘이다(이 시험의 전제)");
  for (const easy of [true, false]) {
    const out = explainRecorded("comma-for-dot", easy);
    assert.equal(out.length, 1, out.join(" / "));
    assert.match(out[0], /^1번째 줄: (?:명령이 아니에요|hero 뒤에는 쉼표)/);
  }
});

// #214 3: 「명령이 아니에요」만으로는 초5 가 쉼표를 못 찾았다 — hero 바로 뒤가 쉼표면 그 글자를 짚는다
test("hero 바로 뒤가 쉼표이면 쉼표 대신 점을 쓰라고 짚는다(#214 3)", () => {
  for (const easy of [true, false]) {
    const out = explainRecorded("comma-for-dot", easy);
    assert.equal(out.length, 1, out.join(" / "));
    assert.match(out[0], /^1번째 줄: hero 뒤에는 쉼표\(,\)가 아니라 점\(\.\)을 써요/, `easy=${easy}`);
  }
  // 공백이 끼어도, 한 줄 앞에 다른 명령이 있어도 같다
  const full = "public class A {\n    void run() {\n        hero.step(1);\n        hero ,turnLeft();\n    }\n}\n";
  const d = { severity: "error" as const, line: 4, column: -1, message: "not a statement" };
  const out = explainDiagnostics([d], full, { start: 0, end: full.length }).map((x) => x.text);
  assert.match(out[0], /hero 뒤에는 쉼표\(,\)가 아니라 점\(\.\)을 써요/);
  // 쉼표가 아닌 「명령이 아니에요」(값만 쓴 줄)는 옛 문장 그대로
  const plain = "public class A {\n    void run() {\n        hero;\n    }\n}\n";
  const p = explainDiagnostics([{ ...d, line: 3 }], plain, { start: 0, end: plain.length }).map((x) => x.text);
  assert.match(p[0], /^3번째 줄: 명령이 아니에요/);
});

test("줄 끝에 ; 가 정말 없으면 같은 줄의 「명령이 아니에요」와 함께여도 ; 안내를 남긴다(#212 3)", () => {
  const full = "public class A {\n    void run() {\n        hero,step(4)\n    }\n}\n";
  const shown = { start: 0, end: full.length };
  const d = (message: string) => ({ severity: "error" as const, line: 3, column: -1, message });
  const out = explainDiagnostics([d("not a statement"), d("';' expected")], full, shown).map((x) => x.text);
  assert.equal(out.length, 2, out.join(" / "));
  assert.ok(out.some((t) => t.includes("줄 끝에 ; 가 빠졌어요")));
  // 코드 칸이 줄바꿈으로 끝나 닫는 } 가 제 줄에 있어도(실제 화면) 같다
  const own = "public class A {\n    void run() {\n        hero,step(4);\n    }\n}\n";
  assert.equal(explainDiagnostics([d("not a statement"), d("';' expected")], own, { start: 0, end: own.length }).length, 1);
  // 명령이 아니라는 말 없이 ; 만 빠진 평범한 경우는 그대로 말한다
  assert.deepEqual(explainRecorded("plain-missing-semicolon").length, 1);
  assert.match(explainRecorded("plain-missing-semicolon")[0], /줄 끝에 ; 가 빠졌어요/);
});

// #214 4: 칸 앞뒤의 틀(메서드 머리·닫는 })을 겹쳐 치거나 지운 꼴. 6-20·9-20·10-20 에서 학생이 실제로 이렇게 쳤다 — 실제 javac 원문 기록으로
// 원인: Ctrl+A 는 고칠 수 있는 구간 전체(메서드 머리·닫는 } 포함)를 고르고(#194 5), Alt+↑↓ 칸은 본문만이라 둘이 다르다. 본문만 쳐서 덮으면 틀이 지워지고, 칸에 머리·} 까지 치면 겹친다.
const originalOf = (name: string): string => {
  const f = recorded(name);
  const level = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "levels", `${f.level}.json`), "utf8")) as { startCode: string };
  return buildSource(level.startCode);
};
const explainFrame = (name: string): string[] => {
  const f = recorded(name);
  return explainDiagnostics(f.diagnostics, f.source, f.shown, undefined, { original: originalOf(name) }).map((d) => d.text);
};

test("칸에 run() 머리를 또 치면 그 줄을 「이미 위에 있어요」로 짚고, 그 말이 먼저 나온다(9-20)", () => {
  const out = explainFrame("frame-header-again");
  assert.match(out[0], /^14번째 줄: 이 줄은 이미 위에 있어요/, out.join(" / "));
  assert.equal(out.length, 1, "같은 줄의 「메서드 안에는 메서드를…」는 겹친 줄 안내로 갈음한다");
  const over = explainFrame("frame-header-override-again");
  assert.match(over[0], /^14번째 줄: 이 줄은 이미 위에 있어요/, over.join(" / "));
  assert.match(over[1], /^15번째 줄: 이 줄은 이미 위에 있어요/, over.join(" / "));
});

test("메서드를 닫는 } 를 또 치면 그 줄을 「이미 아래에 있어요」로 짚는다(10-20)", () => {
  const out = explainFrame("frame-close-again");
  assert.match(out[0], /^\d+번째 줄: 이 줄은 이미 아래에 있어요/, out.join(" / "));
  const f = recorded("frame-close-again");
  const at = Number(/^(\d+)번째/.exec(out[0])![1]) + (f.source.slice(0, f.shown.start).split("\n").length - 1);
  assert.equal(f.source.split("\n")[at - 1].trim(), "}", "짚은 줄이 닫는 } 줄이다");
});

test("틀 줄을 지우고 본문만 쳐 클래스 몸에 명령이 남으면 메서드 머리·} 가 지워졌다고 말한다(6-20)", () => {
  const out = explainFrame("frame-erased-body-only");
  assert.equal(out.length, 1, out.join(" / "));
  assert.match(out[0], /^1번째 줄: 이 줄은 메서드 안에 있어야 해요 — 메서드 머리/);
  // 원본(처음 코드)을 알려 주지 않아도 이 말은 한다
  const f = recorded("frame-erased-body-only");
  assert.match(explainDiagnostics(f.diagnostics, f.source, f.shown).map((d) => d.text)[0], /메서드 안에 있어야 해요/);
});

test("균형 잡힌 새 글의 닫는 } 는 틀과 같아도 겹친 줄이 아니다", () => {
  const original = "class A {\n    void run() {\n        hero.step(1);\n    }\n}\n";
  const typed = "class A {\n    void run() {\n        if (x) {\n            hero.step(1);\n        }\n    }\n}\n";
  assert.deepEqual(duplicatedFrameLines(original, typed), []);
  const dupClose = "class A {\n    void run() {\n        hero.step(1);\n    }\n    }\n}\n";
  assert.deepEqual(duplicatedFrameLines(original, dupClose).length, 1);
  // 처음 코드와 같으면 겹친 줄이 없다
  assert.deepEqual(duplicatedFrameLines(original, original), []);
});

test("playOnce 는 단계의 처음 코드를 안내에 넘겨 겹친 틀 줄을 짚는다", async () => {
  const { playOnce } = await import("../src/app/play.ts");
  const f = recorded("frame-header-again");
  const levelJson = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "levels", `${f.level}.json`), "utf8");
  const runner = { name: "fake", compile: async () => ({ diagnostics: f.diagnostics }), run: async () => { throw new Error("실행하지 않는다"); }, dispose() {} };
  const out = await playOnce(runner as never, JSON.parse(levelJson), f.source, f.shown);
  assert.equal(out.kind, "compile-error");
  assert.match(out.kind === "compile-error" ? out.diagnostics[0].text : "", /이 줄은 이미 위에 있어요/);
});
