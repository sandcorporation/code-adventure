import * as THREE from "three";
import { assetInfo, createModel, WALL_HEIGHT, type Action, type AssetId, type Model, type Role } from "./assets";
import { fitCamera } from "./camera-fit";
import { placeAt, type Player } from "./player";
import { placeProps, type PropSpec } from "./props";
import { regionOf, regionPalette, type Region } from "./regions";
import { onThemeChange, palette, type Palette } from "./theme";
import type { LevelData } from "./trace";
import { World } from "./world";

const CAMERA_FIT = { fov: 36 };

interface Mover { model: Model; kind: "hero" | "monster"; id: string; facing: number }
interface Fixture { model: Model; kind: "door" | "trap"; id: string }

/** 시험이 읽는 개체 한 줄. */
export interface EntityInfo {
  id: string;
  kind: "hero" | "monster" | "door" | "trap" | "treasure";
  asset: AssetId;
  source: Model["source"];
  x: number;
  z: number;
  action?: Action;
  /** 문: open/closed · 함정: on/off · 보물: present/taken */
  state?: string;
  amount?: number;
}

/** 지도·모험가·몬스터·문·함정을 그리는 3D 장면. 칸 (x, y) 는 장면의 (x, z) 다. */
export class Stage {
  private readonly renderer = new THREE.WebGLRenderer({ antialias: true });
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(CAMERA_FIT.fov, 1, 0.1, 200);
  private readonly models: Model[] = [];
  private readonly walls: Model[] = [];
  private readonly propModels: { model: Model; x: number; y: number }[] = [];
  private readonly hero: Mover;
  private readonly monsters: Mover[] = [];
  private readonly fixtures: Fixture[] = [];
  /** 보물 칸의 상자와, 주인공이 그 칸에 처음 닿는 턴(닿지 않으면 null). */
  private treasure: { model: Model; cell: { x: number; y: number }; pickTurn: number | null } | null = null;
  private world: World;
  private readonly tracked: Record<string, Model> = {};
  private lastTime = performance.now();
  private readonly region: Region;
  private readonly offTheme: () => void;
  private readonly resizer: ResizeObserver;

  constructor(private readonly host: HTMLElement, private readonly level: LevelData, private player: Player) {
    this.world = new World(player.trace);
    this.region = regionOf(level.id);
    // 그림자는 어디서도 쓰지 않는다(벽이 그림자를 드리우지 않는다).
    this.renderer.shadowMap.enabled = false;
    this.renderer.setPixelRatio(window.devicePixelRatio);
    host.prepend(this.renderer.domElement);
    this.renderer.domElement.dataset.role = "stage";

    const { light, fog } = this.region;
    this.scene.add(new THREE.AmbientLight(light.ambient.color, light.ambient.intensity));
    const sun = new THREE.DirectionalLight(light.sun.color, light.sun.intensity);
    sun.position.set(...light.sun.position);
    sun.castShadow = false;
    this.scene.add(sun);
    if (fog) this.scene.fog = new THREE.Fog(fog.color, fog.near, fog.far);

    const doorCells = new Map([...this.world.doorCells].map(([id, c]) => [`${c.x},${c.y}`, id]));
    const trapCells = new Map([...this.world.trapCells].map(([id, c]) => [`${c.x},${c.y}`, id]));
    level.map.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        // 벽 칸 밑의 바닥은 `base` 색(장소가 정하지 않으면 길 바닥과 같다)이다 — 길이 벽 밑 바닥보다 밝게 읽히게.
        const under = ch === "#";
        const token = under ? "base" : (x + y) % 2 === 1 ? "floor2" : "floor";
        const floor = this.place(this.region.models.floor, "floor", x, y, token);
        if (!under) this.tracked[(x + y) % 2 === 1 ? "floorAlt" : "floor"] ??= floor;
        if (ch === "#") {
          const w = this.place(this.region.models.wall, "wall", x, y);
          this.walls.push(w);
          this.tracked.wall ??= w;
        }
        if (ch === "E") this.tracked.exit = this.place("exit-stairs", "exit", x, y);
        if (ch === "T") this.treasure = { model: this.place("chest", "treasure", x, y), cell: { x, y }, pickTurn: null };
        const door = doorCells.get(`${x},${y}`);
        if (door) this.addDoor(door, x, y);
        const trap = trapCells.get(`${x},${y}`);
        if (trap) this.addTrap(trap, x, y);
      });
    });

    this.placeProps();

    const kinds = new Map((level.monsters ?? []).map((m) => [m.id, m.kind]));
    for (const m of this.world.snap(0).monsters.keys()) {
      const asset: AssetId = kinds.get(m) === "bat" ? "monster-bat" : "monster-skeleton";
      const mover: Mover = { model: createModel(asset), kind: "monster", id: m, facing: 180 };
      this.monsters.push(mover);
      this.models.push(mover.model);
      this.scene.add(mover.model.object);
    }
    this.hero = { model: createModel("hero"), kind: "hero", id: "hero", facing: 0 };
    this.models.push(this.hero.model);
    this.scene.add(this.hero.model.object);
    this.tracked.hero = this.hero.model;

    this.findPickTurn();
    this.offTheme = onThemeChange((p) => this.paint(p));
    this.paint(palette());
    this.resizer = new ResizeObserver(() => this.resize());
    this.resizer.observe(host);
    this.resize();
  }

  /**
   * 같은 단계의 다른 Trace 를 재생한다(실행할 때마다). 몬스터·문·함정의 처음 모습은 단계 데이터가 정하므로
   * 장면의 개체는 그대로 두고 재생 상태기계와 세계만 바꾼다.
   */
  setPlayer(player: Player): void {
    this.player = player;
    this.world = new World(player.trace);
    this.findPickTurn();
  }

  /** 주인공이 보물 칸에 처음 닿는 턴을 Trace 에서 찾는다. */
  private findPickTurn(): void {
    const t = this.treasure;
    if (!t) return;
    t.pickTurn = null;
    for (let n = 1; n <= this.player.total; n++) {
      const p = this.player.poseAt(n);
      if (p.x === t.cell.x && p.y === t.cell.y) {
        t.pickTurn = n;
        break;
      }
    }
  }

  /** 상자가 아직 놓여 있나: 줍는 걸음의 절반을 넘기면 감춘다(되감으면 다시 보인다). */
  private treasureVisible(progress: number): boolean {
    const t = this.treasure;
    return !t || t.pickTurn === null || progress < t.pickTurn - 0.5;
  }

  /** 화면을 떠날 때: 그림판·구독을 정리한다. */
  dispose(): void {
    this.offTheme();
    this.resizer.disconnect();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  private place(id: AssetId, role: Role, x: number, y: number, floorToken?: "floor" | "floor2" | "base"): Model {
    const model = createModel(id, role);
    if (floorToken && floorToken !== "floor") {
      const paint = model.paint;
      model.paint = (p) => paint({ ...p, floor: p[floorToken] ?? p.floor });
    }
    model.object.position.x = x;
    model.object.position.z = y;
    this.models.push(model);
    this.scene.add(model.object);
    return model;
  }

  /** 장소의 소품을 벽 칸 위에 놓는다(걸을 수 있는 칸에는 두지 않는다). 규칙 엔진은 소품을 모른다. */
  private placeProps(): void {
    const specs: PropSpec[] = this.region.props.map((id) => {
      const i = assetInfo(id);
      return { id, tall: (i?.height ?? 0.4) > WALL_HEIGHT, triangles: i?.triangles ?? 12 };
    });
    for (const p of placeProps(this.level.map, this.level.id, specs)) {
      const model = createModel(p.id, "prop");
      model.object.position.set(p.x + p.dx, 0, p.y + p.dz);
      model.object.rotation.y = p.yaw;
      model.object.scale.multiplyScalar(p.scale);
      this.propModels.push({ model, x: p.x, y: p.y });
      this.models.push(model);
      this.scene.add(model.object);
    }
  }

  private open(x: number, y: number): boolean {
    const ch = this.level.map[y]?.[x];
    return ch !== undefined && ch !== "#";
  }

  private addDoor(id: string, x: number, y: number): void {
    const model = this.place("doorway", "door", x, y);
    // 틀은 통로를 가로지른다: 통로가 가로(x)면 그대로, 세로면 돌린다.
    if (!this.open(x - 1, y) && !this.open(x + 1, y)) model.object.rotation.y = Math.PI / 2;
    this.fixtures.push({ model, kind: "door", id });
    this.walls.push(model);
  }

  private addTrap(id: string, x: number, y: number): void {
    this.fixtures.push({ model: this.place("spikes", "trap", x, y), kind: "trap", id });
  }

  private paint(theme: Palette): void {
    const p = regionPalette(this.region, theme);
    this.scene.background = new THREE.Color(p["scene-bg"]);
    this.models.forEach((m) => m.paint(p));
  }

  private resize(): void {
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // 판이 화면 비율에 맞게 통째로 보이게 카메라를 다시 물린다
    fitCamera(this.camera, this.level.map[0].length, this.level.map.length);
  }

  render(): void {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.lastTime) / 1000);
    this.lastTime = now;
    const f = this.player.frame();
    const total = this.player.total;
    const b = Math.min(f.a + 1, total);
    const from = this.world.snap(f.a);
    const to = this.world.snap(b);
    const finished = f.a >= total;
    const crashed = finished ? this.world.collision() : null;

    // 모험가
    const hero = this.hero.model;
    placeAt(hero.object, f.x, f.y, f.angle);
    const pa = this.player.poseAt(f.a);
    const pb = this.player.poseAt(b);
    const heroWalks = f.t > 0 && (pa.x !== pb.x || pa.y !== pb.y);
    hero.play(crashed ? "hit" : heroWalks ? "walk" : "idle");

    // 몬스터
    for (const m of this.monsters) {
      const a = from.monsters.get(m.id);
      const c = to.monsters.get(m.id);
      if (!a || !c) continue;
      const x = a.x + (c.x - a.x) * f.t;
      const y = a.y + (c.y - a.y) * f.t;
      const moving = f.t > 0 && (a.x !== c.x || a.y !== c.y);
      if (a.x !== c.x || a.y !== c.y) m.facing = (Math.atan2(c.y - a.y, c.x - a.x) * 180) / Math.PI;
      placeAt(m.model.object, x, y, m.facing);
      m.model.play(crashed === m.id ? "attack" : moving ? "walk" : "idle");
    }

    // 보물
    if (this.treasure) this.treasure.model.object.visible = this.treasureVisible(f.a + f.t);

    // 문·함정: 턴의 절반을 넘으면 다음 상태를 보인다
    const snap = f.t >= 0.5 ? to : from;
    for (const fx of this.fixtures) {
      fx.model.setOn(fx.kind === "door" ? snap.doors.get(fx.id) === "open" : snap.traps.get(fx.id) === "on");
    }

    this.models.forEach((m) => m.update(dt));
    this.renderer.render(this.scene, this.camera);
  }

  /** 시험이 벽 설정(반투명·그림자 없음)을 읽는 용. */
  wallInfo(): { opacity: number; transparent: boolean; depthWrite: boolean; castShadow: boolean }[] {
    const out: ReturnType<Stage["wallInfo"]> = [];
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      const m = mesh.material as THREE.MeshStandardMaterial | undefined;
      if (mesh.isMesh && m?.transparent) {
        out.push({ opacity: m.opacity, transparent: m.transparent, depthWrite: m.depthWrite, castShadow: mesh.castShadow });
      }
    });
    return out;
  }

  /** 눈(기본은 카메라)에서 칸 (x, y) 의 물건까지 가는 길을 가로막는 벽 칸과 그 불투명도. */
  occluders(cell: { x: number; y: number }, eye?: { x: number; y: number; z: number }): { x: number; z: number; opacity: number; depthWrite: boolean }[] {
    const target = new THREE.Vector3(cell.x, 0.4, cell.y);
    const from = eye ? new THREE.Vector3(eye.x, eye.y, eye.z) : this.camera.position.clone();
    const dir = target.clone().sub(from);
    const dist = dir.length();
    const ray = new THREE.Raycaster(from, dir.normalize(), 0, dist);
    this.scene.updateMatrixWorld(true);
    const seen = new Map<string, { x: number; z: number; opacity: number; depthWrite: boolean }>();
    for (const hit of ray.intersectObjects(this.walls.map((w) => w.object), true)) {
      const mat = (hit.object as THREE.Mesh).material as THREE.MeshStandardMaterial;
      if (!mat.transparent) continue;
      let root: THREE.Object3D = hit.object;
      while (root.parent && root.parent !== this.scene) root = root.parent;
      const key = `${root.position.x},${root.position.z}`;
      seen.set(key, { x: root.position.x, z: root.position.z, opacity: mat.opacity, depthWrite: mat.depthWrite });
    }
    return [...seen.values()];
  }

  /** 시험이 읽는 3D 색: 장면 배경과 바닥·벽·출구·주인공에 칠한 색(`rrggbb`). */
  colors(): Record<string, string> {
    const out: Record<string, string> = { background: (this.scene.background as THREE.Color).getHexString() };
    for (const [k, m] of Object.entries(this.tracked)) out[k] = m.color();
    return out;
  }

  /** 시험이 읽는 소품 한 줄씩(칸·모형·높이). */
  props(): { id: AssetId; x: number; y: number; height: number }[] {
    return this.propModels.map(({ model, x, y }) => {
      model.object.updateMatrixWorld(true);
      return { id: model.id, x, y, height: new THREE.Box3().setFromObject(model.object).getSize(new THREE.Vector3()).y };
    });
  }

  /** 마지막으로 그린 한 장면의 삼각형·그리기 호출 수(renderer.info). 성능 예산을 잴 때 읽는다. */
  stats(): { triangles: number; calls: number } {
    return { triangles: this.renderer.info.render.triangles, calls: this.renderer.info.render.calls };
  }

  /** 시험이 읽는 개체 상태. */
  entities(): EntityInfo[] {
    const out: EntityInfo[] = [];
    const add = (kind: EntityInfo["kind"], id: string, model: Model, extra: Partial<EntityInfo> = {}) =>
      out.push({ id, kind, asset: model.id, source: model.source, x: model.object.position.x, z: model.object.position.z, ...extra });
    add("hero", "hero", this.hero.model, { action: this.hero.model.action });
    for (const m of this.monsters) add("monster", m.id, m.model, { action: m.model.action });
    if (this.treasure) add("treasure", "treasure", this.treasure.model, { state: this.treasure.model.object.visible ? "present" : "taken" });
    for (const fx of this.fixtures) {
      const target = fx.model.amount;
      const state = fx.kind === "door" ? (target > 0.5 ? "open" : "closed") : target > 0.5 ? "on" : "off";
      add(fx.kind, fx.id, fx.model, { state, amount: target });
    }
    return out;
  }
}
