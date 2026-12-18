import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import * as THREE from "three";
import { createModel, loadAssets, type AssetId } from "../src/assets.ts";
import { ANGLE, Player, placeAt } from "../src/player.ts";
import type { Dir, Pose, Trace } from "../src/trace.ts";

// 월드 좌표: 칸 x → X, 칸 y(아래쪽 +) → Z. 그래서 trace 의 방향 단위 벡터는 이렇다(docs/trace-format.md).
const WORLD_DIR: Record<Dir, [number, number]> = { E: [1, 0], S: [0, 1], W: [-1, 0], N: [0, -1] };
const DIRS = Object.keys(WORLD_DIR) as Dir[];

const ASSETS = new URL("../public/assets/", import.meta.url);

/** glb 에서 이미지(질감)만 뺀다 — node 에는 이미지 디코더가 없고, 방향 시험에는 질감이 필요 없다. */
function withoutTextures(glb: Buffer): Buffer {
  const jsonLen = glb.readUInt32LE(12);
  const json = JSON.parse(glb.subarray(20, 20 + jsonLen).toString("utf8"));
  const bin = glb.subarray(20 + jsonLen + 8);
  delete json.images;
  delete json.textures;
  delete json.samplers;
  for (const m of json.materials ?? []) {
    delete m.pbrMetallicRoughness?.baseColorTexture;
    delete m.normalTexture;
    delete m.emissiveTexture;
  }
  const js = Buffer.from(JSON.stringify(json).padEnd(Math.ceil(JSON.stringify(json).length / 4) * 4, " "));
  const out = Buffer.alloc(12 + 8 + js.length + 8 + bin.length);
  out.writeUInt32LE(0x46546c67, 0);
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(js.length, 12);
  out.writeUInt32LE(0x4e4f534a, 16);
  js.copy(out, 20);
  out.writeUInt32LE(bin.length, 20 + js.length);
  out.writeUInt32LE(0x004e4942, 24 + js.length);
  bin.copy(out, 28 + js.length);
  return out;
}

test.before(async () => {
  // three 의 FileLoader 가 받는 진행률 이벤트(브라우저에만 있다)
  (globalThis as { ProgressEvent?: unknown }).ProgressEvent ??= class extends Event {
    constructor(type: string, init?: object) {
      super(type);
      Object.assign(this, init);
    }
  };
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const file = new URL(url.pathname.replace(/^\/assets\//, ""), ASSETS);
    const bytes = await readFile(file);
    return new Response(url.pathname.endsWith(".glb") ? withoutTextures(bytes) : bytes);
  }) as typeof fetch;
  await loadAssets("http://test/assets/");
  globalThis.fetch = realFetch;
});

/** 모형이 실제로 바라보는 쪽(월드). glb 안의 발끝·몸 뼈대 위치에서 읽는다 — 「정면은 +X 라는 약속」을 믿지 않는다. */
function modelFront(id: AssetId): THREE.Vector3 {
  const m = createModel(id);
  assert.equal(m.source, "glb", `${id}: 에셋 파일을 읽지 못했다`);
  return frontOf(m.object);
}

function frontOf(root: THREE.Object3D): THREE.Vector3 {
  root.updateMatrixWorld(true);
  const at = (name: string) => {
    const o = root.getObjectByName(name);
    assert.ok(o, `${name} 없음`);
    return o.getWorldPosition(new THREE.Vector3());
  };
  const names = root.getObjectByName("toesr") ? (["toesr", "footr"] as const) : (["head", "body"] as const);
  const v = at(names[0]).sub(at(names[1]));
  v.y = 0;
  return v.normalize();
}

for (const id of ["hero", "monster-skeleton", "monster-bat"] as const) {
  for (const dir of DIRS) {
    test(`${id} 는 ${dir} 방향 자세에서 ${dir} 쪽을 본다`, () => {
      const m = createModel(id);
      assert.equal(m.source, "glb");
      placeAt(m.object, 3, 2, ANGLE[dir]);
      const front = frontOf(m.object);
      const [wx, wz] = WORLD_DIR[dir];
      assert.ok(Math.abs(front.x - wx) < 1e-3 && Math.abs(front.z - wz) < 1e-3, `정면 (${front.x.toFixed(3)}, ${front.z.toFixed(3)}) ≠ ${dir} (${wx}, ${wz})`);
    });
  }
}

test("회전 없이 놓인 모형은 +X 를 본다(에셋 파이프라인 약속)", () => {
  for (const id of ["hero", "monster-skeleton", "monster-bat"] as const) {
    const f = modelFront(id);
    assert.ok(f.x > 0.99, `${id} 정면 ${f.toArray().map((n) => n.toFixed(2))}`);
  }
});

const pose = (dir: Dir, x = 0, y = 0): Pose => ({ x, y, dir });
function playerOf(dirs: Dir[]): Player {
  const turns = dirs.slice(1).map((dir) => ({ hero: pose(dir) }));
  return new Player({ turns, end: { reason: "" } } as unknown as Trace, pose(dirs[0]));
}

test("회전 보간: N(270)→E(0) 는 +90 쪽(오른쪽)으로 짧게 돈다", () => {
  const p = playerOf(["N", "E"]);
  p.goTo(0);
  assert.equal(p.frame().angle, 270);
  p.tick(0); // 위치는 소수 위치를 직접 못 주므로 재생으로 반 턴 보낸다
  p.setSpeed(1);
  p.play();
  p.tick(0.5);
  assert.equal(p.frame().angle, 315);
});

test("회전 보간: 네 방향 모든 쌍에서 가운데 각이 짧은 쪽이다", () => {
  for (const a of DIRS) {
    for (const b of DIRS) {
      if (a === b) continue;
      const p = playerOf([a, b]);
      p.setSpeed(1);
      p.play();
      p.tick(0.5);
      let da = ANGLE[b] - ANGLE[a];
      da = ((da % 360) + 540) % 360 - 180; // −180..180
      if (Math.abs(da) === 180) continue; // 정반대는 어느 쪽이든 같은 거리
      const mid = p.frame().angle - ANGLE[a];
      assert.ok(Math.abs(mid - da / 2) < 1e-9, `${a}→${b}: 중간 ${mid}, 기대 ${da / 2}`);
    }
  }
});
