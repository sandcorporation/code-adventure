import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { Palette } from "./theme";

/**
 * 에셋 ID → 모형. 게임 코드는 ID 만 쓰고, 어떤 모형을 줄지는 이 파일 한 곳에서 고른다.
 * ID 는 `public/assets/manifest.json` 의 이름이다. 모형 파일이 없으면 코드 도형으로 대신 그리고
 * 콘솔에 ID 를 남긴다.
 */
export type AssetId =
  | "floor"
  | "wall"
  | "exit-stairs"
  | "hero"
  | "monster-skeleton"
  | "monster-bat"
  | "doorway"
  | "spikes"
  | "chest";

export type Action = "idle" | "walk" | "attack" | "hit";

/** 벽은 늘 반투명이다 — 벽 뒤의 물건이 보여야 한다. */
export const WALL_OPACITY = 0.5;
/** 벽(문틀 포함)의 높이, 칸 단위. 벽에 붙는 모형은 모두 이 값에서 크기를 계산한다. */
export const WALL_HEIGHT = 0.5;

export interface Model {
  readonly id: AssetId;
  /** glb = 에셋 파일, shape = 코드 도형 */
  readonly source: "glb" | "shape";
  object: THREE.Object3D;
  /** 테마가 바뀔 때 코드 도형의 색만 다시 칠한다(에셋 파일은 자기 질감을 쓴다). */
  paint(p: Palette): void;
  update(dt: number): void;
  /** 캐릭터 동작 */
  play(a: Action): void;
  readonly action: Action;
  /** 문(열림)·함정(켜짐)의 목표 상태. 0..1 로 부드럽게 따라간다. */
  setOn(on: boolean): void;
  readonly amount: number;
  /** 지금 테마에서 이 모형에 곱한(칠한) 색 `rrggbb`. 시험이 읽는다. 칠하는 색이 없으면 "". */
  color(): string;
}

type Spec = { anchor: "bottom" | "top"; scale?: [number, number, number] };
/** 에셋마다 한 번 맞추는 값(모델 정면은 파이프라인이 +x 로 이미 맞췄으니 여기서 돌리지 않는다): 바닥에 붙이는 쪽, 칸을 채우는 배율. */
const SPECS: Record<AssetId, Spec> = {
  floor: { anchor: "top" },
  wall: { anchor: "bottom", scale: [4, 1, 1] },
  "exit-stairs": { anchor: "bottom" },
  hero: { anchor: "bottom" },
  "monster-skeleton": { anchor: "bottom" },
  "monster-bat": { anchor: "bottom" },
  doorway: { anchor: "bottom" },
  spikes: { anchor: "bottom" },
  chest: { anchor: "bottom" },
};

/** 벽보다 낮아야 하는 구조물(캐릭터는 벽보다 커도 된다). */
export const LOW_ASSETS: readonly AssetId[] = ["exit-stairs", "chest", "doorway", "spikes"];
const LOW = new Set<AssetId>(LOW_ASSETS);

/** 에셋 파일의 질감 위에 곱하는 테마 토큰. 나머지 에셋은 자기 색 그대로다. */
const TINT: Partial<Record<AssetId, string>> = { floor: "floor", wall: "wall", doorway: "wall", "exit-stairs": "acc", hero: "hero" };

export const assetIds = Object.keys(SPECS) as AssetId[];

// ── 에셋 파일 읽기 ─────────────────────────────────────────────

const loaded = new Map<AssetId, GLTF>();
const warned = new Set<AssetId>();

interface Manifest { assets: Record<string, { file: string }> }

/** manifest 의 모형을 모두 받는다. 못 받은 것은 createModel 때 코드 도형으로 대신한다. */
export async function loadAssets(base = `${import.meta.env.BASE_URL}assets/`): Promise<void> {
  let manifest: Manifest;
  try {
    const res = await fetch(`${base}manifest.json`);
    if (!res.ok) throw new Error(String(res.status));
    manifest = (await res.json()) as Manifest;
  } catch {
    console.warn("에셋 목록(manifest.json)을 못 읽음 — 모두 코드 도형으로 그린다");
    return;
  }
  const loader = new GLTFLoader();
  await Promise.all(
    assetIds.map(async (id) => {
      const entry = manifest.assets[id];
      if (!entry) return;
      try {
        loaded.set(id, await loader.loadAsync(`${base}${entry.file}`));
      } catch {
        /* 없음 — createModel 이 ID 를 남긴다 */
      }
    }),
  );
}

export function createModel(id: AssetId): Model {
  const gltf = loaded.get(id);
  if (gltf) return fromGlb(id, gltf);
  if (!warned.has(id)) {
    warned.add(id);
    console.warn(`에셋 없음, 코드 도형으로 대신 그림: ${id}`);
  }
  return SHAPES[id]();
}

// ── 공통 ───────────────────────────────────────────────────────

const LERP_RATE = 7;

function base(id: AssetId, source: Model["source"], object: THREE.Object3D): Model & { _action: Action; _amount: number; _target: number } {
  const m = {
    id,
    source,
    object,
    _action: "idle" as Action,
    _amount: 0,
    _target: 0,
    paint: (_p: Palette) => {},
    color: () => "",
    update(dt: number) {
      m._amount += (m._target - m._amount) * Math.min(1, dt * LERP_RATE);
      if (Math.abs(m._target - m._amount) < 0.001) m._amount = m._target;
    },
    play(a: Action) {
      m._action = a;
    },
    setOn(on: boolean) {
      m._target = on ? 1 : 0;
    },
    get action() {
      return m._action;
    },
    get amount() {
      return m._amount;
    },
  };
  return m;
}

function mat(opts: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ flatShading: true, ...opts });
}

function wallMaterial(m: THREE.Material): void {
  m.transparent = true;
  (m as THREE.MeshStandardMaterial).opacity = WALL_OPACITY;
  m.depthWrite = false;
}

// ── 에셋 파일(glb) ─────────────────────────────────────────────

function fromGlb(id: AssetId, gltf: GLTF): Model {
  const spec = SPECS[id];
  const root = cloneSkinned(gltf.scene);
  const isWall = id === "wall" || id === "doorway";
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map((x) => x.clone()) : mesh.material.clone();
    // 문짝은 불투명, 나머지 벽(틀 포함)은 모두 반투명
    const isPanel = id === "doorway" && isUnder(mesh, "wall_doorway_door");
    if (isWall && !isPanel) [mesh.material].flat().forEach(wallMaterial);
  });

  // 칸 한가운데·바닥에 맞춘다
  const inner = new THREE.Group();
  inner.add(root);
  if (spec.scale) inner.scale.set(...spec.scale);
  const outer = new THREE.Group();
  outer.add(inner);
  outer.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(outer);
  if (isWall) {
    // 벽·문틀은 높이가 WALL_HEIGHT 가 되게 세로만 줄인다.
    inner.scale.y *= WALL_HEIGHT / (box.max.y - box.min.y);
    outer.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(outer);
  }
  if (LOW.has(id)) {
    // 출구·상자·함정은 벽보다 높이 솟지 않게, 넘으면 통째로(비율 유지) 줄인다.
    const h = box.max.y - box.min.y;
    if (h > WALL_HEIGHT) {
      inner.scale.multiplyScalar(WALL_HEIGHT / h);
      outer.updateMatrixWorld(true);
      box = new THREE.Box3().setFromObject(outer);
    }
  }
  const c = box.getCenter(new THREE.Vector3());
  inner.position.set(-c.x, spec.anchor === "top" ? -box.max.y : -box.min.y, -c.z);

  const m = base(id, "glb", outer);
  const token = TINT[id];
  if (token) {
    const mats: THREE.MeshStandardMaterial[] = [];
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && !isUnder(mesh, "wall_doorway_door")) mats.push(...([mesh.material].flat() as THREE.MeshStandardMaterial[]));
    });
    m.paint = (p) => mats.forEach((x) => x.color.set(p[token]));
    m.color = () => mats[0]?.color.getHexString() ?? "";
  }

  // 동작(idle·walk·attack·hit)
  if (gltf.animations.length) {
    const mixer = new THREE.AnimationMixer(root);
    const actions = new Map<Action, THREE.AnimationAction>();
    for (const clip of gltf.animations) {
      const a = mixer.clipAction(clip);
      if (clip.name === "attack" || clip.name === "hit") {
        a.setLoop(THREE.LoopOnce, 1);
        a.clampWhenFinished = true;
      }
      actions.set(clip.name as Action, a);
    }
    let current: THREE.AnimationAction | undefined;
    const start = (name: Action) => {
      const next = actions.get(name);
      if (!next) return;
      next.reset().play();
      if (current && current !== next) current.crossFadeTo(next, 0.15, false);
      current = next;
    };
    start("idle");
    m.play = (a) => {
      if (a === m._action) return;
      m._action = a;
      start(a);
    };
    const baseUpdate = m.update;
    m.update = (dt) => {
      baseUpdate(dt);
      mixer.update(dt);
    };
  }

  // 문짝·함정 가시: 이름으로 찾아 오르내린다(없으면 움직임 없이 그대로)
  const mover = id === "doorway" ? root.getObjectByName("wall_doorway_door") : id === "spikes" ? root.getObjectByName("spikes") : undefined;
  if (mover) {
    const rest = mover.position.clone();
    const sink = id === "doorway" ? 1.05 * WALL_HEIGHT : 0.5; // 칸 단위로 가라앉는 깊이
    const baseUpdate = m.update;
    m.update = (dt) => {
      baseUpdate(dt);
      const s = new THREE.Vector3();
      mover.parent?.getWorldScale(s);
      const k = s.y || 1;
      // 문: 열림(amount 1) = 가라앉음 · 함정: 켜짐(amount 1) = 솟음
      const down = id === "doorway" ? m._amount : 1 - m._amount;
      mover.position.y = rest.y - (down * sink) / k;
      mover.visible = !(id === "doorway" && m._amount > 0.97);
    };
  }
  return m;
}

function isUnder(o: THREE.Object3D, name: string): boolean {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p.name === name) return true;
  return false;
}

// ── 코드 도형(에셋이 빠졌을 때) ────────────────────────────────

const tint = (m: THREE.Mesh, key: keyof Palette) => ({ mesh: m, key });

/** 색을 칠할 메시 목록으로 paint 를 만든다. */
function painter(list: { mesh: THREE.Mesh; key: keyof Palette }[]): Model["paint"] {
  return (p) => list.forEach(({ mesh, key }) => (mesh.material as THREE.MeshStandardMaterial).color.set(p[key as string]));
}

/** painter 가 칠하는 첫 메시의 색(시험용). */
function firstColor(list: { mesh: THREE.Mesh }[]): () => string {
  return () => (list[0].mesh.material as THREE.MeshStandardMaterial).color.getHexString();
}

function floorTile(id: AssetId): Model {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 0.12, 1), mat());
  mesh.position.y = -0.06;
  const m = base(id, "shape", mesh);
  const parts = [tint(mesh, "floor")];
  m.paint = painter(parts);
  m.color = firstColor(parts);
  return m;
}

/** 캐릭터 도형의 동작: 걷기는 통통, 공격은 앞으로 찌르기, 맞음은 흔들림. */
function animateShape(m: ReturnType<typeof base>, body: THREE.Object3D): void {
  let time = 0;
  let sinceAction = 0;
  const baseUpdate = m.update;
  const prevPlay = m.play;
  m.play = (a) => {
    if (a !== m._action) sinceAction = 0;
    prevPlay(a);
  };
  m.update = (dt) => {
    baseUpdate(dt);
    time += dt;
    sinceAction += dt;
    body.position.set(0, 0, 0);
    body.rotation.set(0, 0, 0);
    if (m._action === "walk") body.position.y = Math.abs(Math.sin(time * 12)) * 0.06;
    else if (m._action === "attack") body.position.x = Math.sin(Math.min(1, sinceAction * 3) * Math.PI) * 0.25;
    else if (m._action === "hit") body.rotation.z = Math.min(1, sinceAction * 4) * 1.2;
    else body.position.y = Math.sin(time * 3) * 0.015;
  };
}

function heroShape(): Model {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.5, 8), mat());
  body.position.y = 0.3;
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.19, 0), mat());
  head.position.y = 0.72;
  // 앞(+x)을 알리는 코
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.08), mat());
  nose.position.set(0.22, 0.72, 0);
  g.add(body, head, nose);
  const outer = new THREE.Group();
  outer.add(g);
  const m = base("hero", "shape", outer);
  const parts = [tint(body, "hero"), tint(head, "surface"), tint(nose, "acc")];
  m.paint = painter(parts);
  m.color = firstColor(parts);
  animateShape(m, g);
  return m;
}

function skeletonShape(): Model {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.5, 6), mat());
  body.position.y = 0.3;
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.26, 0.3), mat());
  skull.position.y = 0.72;
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.08), mat());
  nose.position.set(0.18, 0.7, 0);
  g.add(body, skull, nose);
  const outer = new THREE.Group();
  outer.add(g);
  const m = base("monster-skeleton", "shape", outer);
  m.paint = painter([tint(body, "kw"), tint(skull, "surface"), tint(nose, "kw")]);
  animateShape(m, g);
  return m;
}

function batShape(): Model {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), mat());
  body.position.y = 0.4;
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.32), mat());
  wingL.position.set(0, 0.42, 0.24);
  const wingR = wingL.clone();
  wingR.material = mat();
  wingR.position.z = -0.24;
  g.add(body, wingL, wingR);
  const outer = new THREE.Group();
  outer.add(g);
  const m = base("monster-bat", "shape", outer);
  m.paint = painter([tint(body, "kw"), tint(wingL, "kw"), tint(wingR, "kw")]);
  animateShape(m, g);
  return m;
}

function wallShape(): Model {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, WALL_HEIGHT, 1), mat());
  wallMaterial(mesh.material as THREE.Material);
  mesh.position.y = WALL_HEIGHT / 2;
  mesh.castShadow = false;
  const m = base("wall", "shape", mesh);
  const parts = [tint(mesh, "wall")];
  m.paint = painter(parts);
  m.color = firstColor(parts);
  return m;
}

function exitShape(): Model {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.04, 16), mat());
  mesh.position.y = 0.03;
  const m = base("exit-stairs", "shape", mesh);
  const parts = [tint(mesh, "acc")];
  m.paint = painter(parts);
  m.color = firstColor(parts);
  return m;
}

/** 문: 얇은 틀(반투명 벽)과 문짝. 열리면 문짝이 바닥으로 가라앉는다. 통로는 x 방향이 기본이다. */
function doorShape(): Model {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.25, WALL_HEIGHT, 1), mat());
  wallMaterial(frame.material as THREE.Material);
  frame.position.y = WALL_HEIGHT / 2;
  frame.castShadow = false;
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.14, WALL_HEIGHT * 0.84, 0.7), mat());
  g.add(frame, panel);
  const m = base("doorway", "shape", g);
  const parts = [tint(frame, "wall"), tint(panel, "num")];
  m.paint = painter(parts);
  m.color = firstColor(parts);
  const baseUpdate = m.update;
  m.update = (dt) => {
    baseUpdate(dt);
    panel.position.y = WALL_HEIGHT * (0.42 - m._amount * 0.9);
    panel.visible = m._amount < 0.97;
  };
  return m;
}

/** 함정: 바닥판과 가시. 켜지면 가시가 솟는다. */
function spikesShape(): Model {
  const g = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.04, 0.9), mat());
  plate.position.y = 0.02;
  const cones: THREE.Mesh[] = [];
  for (const dx of [-0.25, 0.25]) {
    for (const dz of [-0.25, 0.25]) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.36, 5), mat());
      c.position.set(dx, 0, dz);
      cones.push(c);
      g.add(c);
    }
  }
  g.add(plate);
  const m = base("spikes", "shape", g);
  m.paint = painter([tint(plate, "wall"), ...cones.map((c) => tint(c, "star"))]);
  const baseUpdate = m.update;
  m.update = (dt) => {
    baseUpdate(dt);
    cones.forEach((c) => (c.position.y = -0.2 + m._amount * 0.38));
  };
  return m;
}

/** 보물 상자: 몸통과 뚜껑 줄. 주인공이 줍으면 장면이 감춘다. */
function chestShape(): Model {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.3, 0.38), mat());
  body.position.y = 0.15;
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.57, 0.12, 0.4), mat());
  lid.position.y = 0.36;
  g.add(body, lid);
  const m = base("chest", "shape", g);
  const parts = [tint(body, "acc"), tint(lid, "star")];
  m.paint = painter(parts);
  m.color = firstColor(parts);
  return m;
}

const SHAPES: Record<AssetId, () => Model> = {
  floor: () => floorTile("floor"),
  wall: wallShape,
  "exit-stairs": exitShape,
  hero: heroShape,
  "monster-skeleton": skeletonShape,
  "monster-bat": batShape,
  doorway: doorShape,
  spikes: spikesShape,
  chest: chestShape,
};
