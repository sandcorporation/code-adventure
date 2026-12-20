import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { addOutline, inkFor } from "./outline.ts";
import { applyLook, GEAR_FLAG } from "./hero-look.ts";
import { heroColor, type Look } from "./look.ts";
import type { Palette } from "./theme";

/**
 * 에셋 ID → 모형. 게임 코드는 ID 만 쓰고, 어떤 모형을 줄지는 이 파일 한 곳에서 고른다.
 * ID 는 `public/assets/manifest.json` 의 이름이다. 모형 파일이 없으면 코드 도형으로 대신 그리고
 * 콘솔에 ID 를 남긴다.
 */
export type AssetId = string;

/**
 * 모형이 장면에서 맡는 자리. 장소가 고르는 모형(바닥·벽·소품)은 부르는 쪽이 자리를 말하고,
 * 장면이 고정으로 쓰는 모형(주인공·몬스터·문·함정·상자·출구)은 아래 표가 말한다.
 * 그래서 assets.yaml 에 ID 를 더하고 장소 표에 적기만 하면 코드를 고치지 않고 쓴다.
 */
export type Role = "floor" | "wall" | "prop" | "door" | "trap" | "exit" | "treasure" | "key" | "hero" | "monster";

const FIXED_ROLES: Record<string, Role> = {
  hero: "hero",
  "monster-skeleton": "monster",
  "monster-bat": "monster",
  doorway: "door",
  spikes: "trap",
  chest: "treasure",
  key: "key",
  "exit-stairs": "exit",
};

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
  /** 윤곽선 색 `rrggbb`(주인공·상자·출구만). 윤곽선이 없으면 "". */
  outline(): string;
}

/** 장면이 늘 쓰는 모형의 ID(장소와 무관). 장소가 고르는 모형은 장소 표(regions.json)가 말한다. */
export const FIXED_ASSET_IDS: readonly AssetId[] = Object.keys(FIXED_ROLES);

/** 벽보다 낮아야 하는 구조물(캐릭터는 벽보다 커도 된다). 소품은 칸에서 높이 한도를 따로 받는다. */
export const LOW_ASSETS: readonly AssetId[] = ["exit-stairs", "chest", "doorway", "spikes"];
const LOW_ROLES = new Set<Role>(["exit", "treasure", "door", "trap"]);
/** 윤곽선을 두르는 자리: 바닥 위에서 늘 찾아야 하는 것들(주인공·상자·출구). */
const OUTLINED = new Set<Role>(["hero", "treasure", "exit"]);

/** 에셋 파일의 질감 위에 곱하는 테마 토큰. 나머지 자리는 자기 색 그대로다. */
const TINT: Partial<Record<Role, string>> = { floor: "floor", wall: "wall", door: "wall", exit: "acc", hero: "hero", key: "star" };

/** 열쇠 모형은 누워 있는 작은 물건(0.5 칸)이라 키워서 칸 위에 띄운다. */
const KEY_SCALE = 1.8;
const KEY_HOVER = 0.28;

/** 벽 칸을 채우려고 늘리는 배율의 한도(얇은 벽을 한 칸 두께로 만들 때 4배면 된다). */
const WALL_FILL_MAX = 4;

// ── 에셋 파일 읽기 ─────────────────────────────────────────────

const loaded = new Map<AssetId, GLTF>();
const warned = new Set<AssetId>();

interface Manifest { assets: Record<string, { file: string; size?: number[]; triangles?: number }> }

/** manifest 가 알려 주는 모형 정보(받은 뒤). 소품 배치가 높이·삼각형 수를 본다. */
const info = new Map<AssetId, { height: number; triangles: number }>();
export function assetInfo(id: AssetId): { height: number; triangles: number } | undefined {
  return info.get(id);
}

/** 같은 주소의 manifest·모형은 한 번만 받는다: 앞 호출이 받는 중이면 그 약속을 같이 기다린다. */
const manifests = new Map<string, Promise<Manifest | null>>();
const loading = new Map<string, Promise<void>>();
const settled = new Set<string>();
const loader = new GLTFLoader();

function fetchManifest(base: string): Promise<Manifest | null> {
  let p = manifests.get(base);
  if (!p) {
    p = (async () => {
      try {
        const res = await fetch(`${base}manifest.json`);
        if (!res.ok) throw new Error(String(res.status));
        return (await res.json()) as Manifest;
      } catch {
        console.warn("에셋 목록(manifest.json)을 못 읽음 — 모두 코드 도형으로 그린다");
        return null;
      }
    })();
    manifests.set(base, p);
  }
  return p;
}

/** 고정 모형과 `ids` 를 받는다. 못 받은 것은 createModel 때 코드 도형으로 대신한다. 이미 받았거나 받는 중인 것은 다시 받지 않는다. */
export async function loadAssets(base = `${import.meta.env.BASE_URL}assets/`, ids: readonly AssetId[] = FIXED_ASSET_IDS): Promise<void> {
  const manifest = await fetchManifest(base);
  if (!manifest) {
    // 목록을 못 받으면 받을 것이 없다: 「끝났다」로 매듭지어야 화면이 빈 채로 기다리지 않고 코드 도형으로 이어 간다(#127).
    for (const id of new Set([...FIXED_ASSET_IDS, ...ids])) settled.add(`${base}${id}`);
    return;
  }
  await Promise.all(
    [...new Set([...FIXED_ASSET_IDS, ...ids])].map((id) => {
      const key = `${base}${id}`;
      let p = loading.get(key);
      if (!p) {
        p = (async () => {
          try {
            const entry = manifest.assets[id];
            if (!entry) return;
            info.set(id, { height: entry.size?.[1] ?? 0, triangles: entry.triangles ?? 0 });
            loaded.set(id, await loader.loadAsync(`${base}${entry.file}`));
          } catch {
            /* 없음 — createModel 이 ID 를 남긴다 */
          } finally {
            settled.add(key);
          }
        })();
        loading.set(key, p);
      }
      return p;
    }),
  );
}

/** `ids` 가 모두 받아졌거나(또는 받을 수 없다고 판명) 끝난 상태인가. 끝나지 않았으면 loadAssets 를 기다려야 한다. */
export function assetsReady(ids: readonly AssetId[], base = `${import.meta.env.BASE_URL}assets/`): boolean {
  return [...new Set([...FIXED_ASSET_IDS, ...ids])].every((id) => loaded.has(id) || settled.has(`${base}${id}`));
}

/** 기본 장소(`dungeon`)가 쓰는 처음의 바닥·벽: 자리를 말하지 않아도 이 자리로 부른다. */
const DEFAULT_REGION_ROLES: Record<string, Role> = { floor: "floor", wall: "wall" };

/** `look` 은 주인공 모형에만 듣는다: 고른 투구·망토·색. 없으면 모형 그대로. */
export function createModel(id: AssetId, role: Role | undefined = FIXED_ROLES[id] ?? DEFAULT_REGION_ROLES[id], look?: Look): Model {
  if (!role) throw new Error(`자리를 모르는 모형: ${id}`);
  const gltf = loaded.get(id);
  if (gltf) return fromGlb(id, role, gltf, role === "hero" ? look : undefined);
  if (!warned.has(id)) {
    warned.add(id);
    console.warn(`에셋 없음, 코드 도형으로 대신 그림: ${id}`);
  }
  return SHAPES[id]?.() ?? roleShape(id, role);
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
    outline: () => "",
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

function fromGlb(id: AssetId, role: Role, gltf: GLTF, look?: Look): Model {
  const root = cloneSkinned(gltf.scene);
  const isWall = role === "wall" || role === "door";
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map((x) => x.clone()) : mesh.material.clone();
    // 문짝은 불투명, 나머지 벽(틀 포함)은 모두 반투명
    const isPanel = role === "door" && isUnder(mesh, "wall_doorway_door");
    if (isWall && !isPanel) [mesh.material].flat().forEach(wallMaterial);
  });

  // 칸 한가운데·바닥에 맞춘다
  const inner = new THREE.Group();
  inner.add(root);
  const outer = new THREE.Group();
  outer.add(inner);
  outer.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(outer);
  if (role === "wall") {
    // 벽 칸은 한 칸을 가득 채운다: 얇은 벽은 두께를 늘리고, 덩어리(바위·덤불)는 그대로 둔다.
    const size = box.getSize(new THREE.Vector3());
    inner.scale.set(Math.min(WALL_FILL_MAX, 1 / size.x), 1, Math.min(WALL_FILL_MAX, 1 / size.z));
    outer.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(outer);
  }
  if (isWall) {
    // 벽·문틀은 높이가 WALL_HEIGHT 가 되게 세로만 줄인다.
    inner.scale.y *= WALL_HEIGHT / (box.max.y - box.min.y);
    outer.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(outer);
  }
  if (LOW_ROLES.has(role)) {
    // 출구·상자·함정은 벽보다 높이 솟지 않게, 넘으면 통째로(비율 유지) 줄인다.
    const h = box.max.y - box.min.y;
    if (h > WALL_HEIGHT) {
      inner.scale.multiplyScalar(WALL_HEIGHT / h);
      outer.updateMatrixWorld(true);
      box = new THREE.Box3().setFromObject(outer);
    }
  }
  if (role === "key") {
    inner.scale.multiplyScalar(KEY_SCALE);
    outer.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(outer);
  }
  const c = box.getCenter(new THREE.Vector3());
  inner.position.set(-c.x, role === "floor" ? -box.max.y : -box.min.y, -c.z);

  const m = base(id, "glb", outer);
  if (role === "key") spinKey(m, outer);
  if (look) applyLook(root, look, (asset) => loaded.get(asset));
  const color = look ? heroColor(look) : null;
  const token = TINT[role];
  if (token) {
    const mats: THREE.MeshStandardMaterial[] = [];
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && !mesh.userData[GEAR_FLAG] && !isUnder(mesh, "wall_doorway_door")) mats.push(...([mesh.material].flat() as THREE.MeshStandardMaterial[]));
    });
    // 색 칸에서 고른 색이 있으면 테마의 주인공 색 대신 그것을 몸에 칠한다(장비는 자기 색 그대로)
    m.paint = (p) => mats.forEach((x) => x.color.set(color ?? p[token]));
    m.color = () => mats[0]?.color.getHexString() ?? "";
  }

  // 윤곽선: 바닥이 밝은 판에서도 또렷하게(#116). 색은 칠할 때 바닥에 맞춰 고른다
  if (OUTLINED.has(role)) {
    const line = addOutline(outer);
    const paint = m.paint;
    m.paint = (p) => {
      paint(p);
      line.setColor(inkFor(p));
    };
    m.outline = line.color;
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
  const mover = role === "door" ? root.getObjectByName("wall_doorway_door") : role === "trap" ? root.getObjectByName("spikes") : undefined;
  if (mover) {
    const rest = mover.position.clone();
    const sink = role === "door" ? 1.05 * WALL_HEIGHT : 0.5; // 칸 단위로 가라앉는 깊이
    const baseUpdate = m.update;
    m.update = (dt) => {
      baseUpdate(dt);
      const s = new THREE.Vector3();
      mover.parent?.getWorldScale(s);
      const k = s.y || 1;
      // 문: 열림(amount 1) = 가라앉음 · 함정: 켜짐(amount 1) = 솟음
      const down = role === "door" ? m._amount : 1 - m._amount;
      mover.position.y = rest.y - (down * sink) / k;
      mover.visible = !(role === "door" && m._amount > 0.97);
    };
  }
  return m;
}

/** 열쇠: 칸 위에 떠서 천천히 돌며 오르내린다(움직임 줄이기 설정이면 가만히 뜬다). */
function spinKey(m: ReturnType<typeof base>, outer: THREE.Object3D): void {
  let time = 0;
  const still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  outer.position.y = KEY_HOVER;
  const baseUpdate = m.update;
  m.update = (dt) => {
    baseUpdate(dt);
    if (still) return;
    time += dt;
    outer.rotation.y = time * 1.6;
    outer.position.y = KEY_HOVER + Math.sin(time * 2.4) * 0.04;
  };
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

function wallShape(id: AssetId): Model {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, WALL_HEIGHT, 1), mat());
  wallMaterial(mesh.material as THREE.Material);
  mesh.position.y = WALL_HEIGHT / 2;
  mesh.castShadow = false;
  const m = base(id, "shape", mesh);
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

/** 열쇠: 고리와 자루. 에셋 파일이 빠졌을 때만 보인다. */
function keyShape(): Model {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.035, 6, 10), mat());
  ring.position.set(-0.2, 0, 0);
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.05), mat());
  const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.12), mat());
  tooth.position.set(0.15, 0, 0.06);
  g.add(ring, shaft, tooth);
  g.position.y = KEY_HOVER;
  const holder = new THREE.Group();
  holder.add(g);
  const m = base("key", "shape", holder);
  const parts = [tint(ring, "star"), tint(shaft, "star"), tint(tooth, "star")];
  m.paint = painter(parts);
  m.color = firstColor(parts);
  spinKey(m, g);
  return m;
}

/** 소품: 작은 상자. 에셋 파일이 빠졌을 때만 보인다. */
function propShape(id: AssetId): Model {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), mat());
  mesh.position.y = 0.2;
  const m = base(id, "shape", mesh);
  const parts = [tint(mesh, "acc")];
  m.paint = painter(parts);
  m.color = firstColor(parts);
  return m;
}

/** 에셋 파일이 없을 때 자리별로 대신 그리는 도형. */
function roleShape(id: AssetId, role: Role): Model {
  if (role === "floor") return floorTile(id);
  if (role === "wall") return wallShape(id);
  return propShape(id);
}

const SHAPES: Partial<Record<AssetId, () => Model>> = {
  floor: () => floorTile("floor"),
  wall: () => wallShape("wall"),
  "exit-stairs": exitShape,
  hero: heroShape,
  "monster-skeleton": skeletonShape,
  "monster-bat": batShape,
  doorway: doorShape,
  spikes: spikesShape,
  chest: chestShape,
  key: keyShape,
};
