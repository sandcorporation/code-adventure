// 효과음 설정: 첫 키 입력 전 무음 · 학생 설정과 반 설정 중 하나라도 끄면 꺼짐 · 끄기가 저장되어 다시 열어도 꺼져 있음.
import assert from "node:assert/strict";
import { test } from "node:test";
import { browserStore, SOUND_IDS, SoundService, soundKey, unlockOnKey, type KeyValue, type SoundBackend, type SoundId } from "../src/sound.ts";

function fake(): { backend: SoundBackend; played: SoundId[]; unlocks: number[] } {
  const played: SoundId[] = [];
  const unlocks: number[] = [];
  return { backend: { unlock: () => void unlocks.push(1), play: (id) => void played.push(id) }, played, unlocks };
}

function memory(): KeyValue & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

test("첫 키 입력 전에는 소리를 내지 않는다", () => {
  const f = fake();
  const sound = new SoundService(f.backend, memory());
  sound.play("sfx-step");
  assert.deepEqual(f.played, []);
  assert.equal(sound.unlocked(), false);
  sound.keyPressed();
  assert.equal(sound.unlocked(), true);
  assert.deepEqual(f.unlocks, [1]);
  sound.play("sfx-step");
  assert.deepEqual(f.played, ["sfx-step"]);
});

test("문서의 keydown 이 소리를 연다(키가 아닌 클릭은 열지 않는다)", () => {
  const f = fake();
  const sound = new SoundService(f.backend, memory());
  const listeners = new Map<string, () => void>();
  const target = { addEventListener: (t: string, fn: () => void) => void listeners.set(t, fn), removeEventListener: (t: string) => void listeners.delete(t) };
  const off = unlockOnKey(target, sound);
  assert.deepEqual([...listeners.keys()], ["keydown"]);
  sound.play("sfx-pickup");
  assert.deepEqual(f.played, []);
  listeners.get("keydown")!();
  sound.play("sfx-pickup");
  assert.deepEqual(f.played, ["sfx-pickup"]);
  off();
  assert.equal(listeners.size, 0);
});

test("학생이 소리를 끄면 저장되어 다시 열어도(새 서비스) 꺼져 있다", () => {
  const store = memory();
  const a = fake();
  const first = new SoundService(a.backend, store);
  first.keyPressed();
  first.setStudentOn(false);
  first.play("sfx-step");
  assert.deepEqual(a.played, []);
  assert.equal(store.data.get(soundKey("guest")), "off");

  const b = fake();
  const reopened = new SoundService(b.backend, store);
  assert.equal(reopened.studentOn(), false);
  reopened.keyPressed();
  reopened.play("sfx-step");
  assert.deepEqual(b.played, []);

  reopened.setStudentOn(true);
  reopened.play("sfx-step");
  assert.deepEqual(b.played, ["sfx-step"]);
  assert.equal(new SoundService(fake().backend, store).studentOn(), true);
});

test("학생 설정과 반 설정 중 하나라도 끄면 꺼짐", () => {
  const rows: [boolean, boolean, boolean][] = [
    [true, true, true],
    [false, true, false],
    [true, false, false],
    [false, false, false],
  ];
  for (const [student, cls, expected] of rows) {
    const f = fake();
    const sound = new SoundService(f.backend, memory());
    sound.keyPressed();
    sound.setStudentOn(student);
    sound.setClassOn(cls);
    assert.equal(sound.enabled(), expected);
    sound.play("sfx-star");
    assert.deepEqual(f.played, expected ? ["sfx-star"] : [], `학생 ${student} · 반 ${cls}`);
  }
});

test("끄기는 계정마다 따로 저장된다(같은 PC 를 여럿이 쓴다)", () => {
  const store = memory();
  const sound = new SoundService(fake().backend, store);
  sound.setOwner("7");
  sound.setStudentOn(false);
  sound.setOwner("8");
  assert.equal(sound.studentOn(), true);
  sound.setOwner("7");
  assert.equal(sound.studentOn(), false);
  sound.setOwner(null);
  assert.equal(sound.studentOn(), true);
});

test("바뀌면 듣는 쪽에 알린다", () => {
  const sound = new SoundService(fake().backend, memory());
  let n = 0;
  const off = sound.onChange(() => n++);
  sound.setStudentOn(false);
  sound.setClassOn(false);
  off();
  sound.setStudentOn(true);
  assert.equal(n, 2);
});

test("저장소가 막혀도 이 화면에서는 바뀐 대로 간다", () => {
  const prev = (globalThis as { localStorage?: unknown }).localStorage;
  Object.defineProperty(globalThis, "localStorage", { configurable: true, get() { throw new Error("blocked"); } });
  try {
    const store = browserStore();
    store.setItem("k", "v");
    assert.equal(store.getItem("k"), "v");
  } finally {
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: prev });
  }
});

test("소리 ID 아홉 개가 중복 없이 있다", () => {
  assert.equal(new Set(SOUND_IDS).size, SOUND_IDS.length);
  assert.equal(SOUND_IDS.length, 9);
});
