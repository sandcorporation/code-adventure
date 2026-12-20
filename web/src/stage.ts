import * as THREE from "three";
import { assetInfo, createModel, type Action, type AssetId, type Model, type Role } from "./assets";
import type { Look } from "./look.ts";
import { fitDistance, placeCamera } from "./camera-fit";
import { glideStep, prefersReducedMotion, sameState, type CamState } from "./camera-glide";
import { stumble, stumblesAt, type BurstKind } from "./effects.ts";
import { Particles } from "./particles.ts";
import { placeAt, type Player } from "./player";
import { DECOR_CELL, placeDecor, placeProps, PROP_BASE, type PropSpec } from "./props";
import { FLOOR_TRIANGLES, isSoftwareRenderer, pixelRatioFor, WALL_TRIANGLES } from "./render-budget";
import { RenderGate } from "./render-gate";
import { regionOf, regionPalette, type Region } from "./regions";
import { roadEdges } from "./road-edge";
import { arrowSpot } from "./start-arrow";
import { onThemeChange, palette, type Palette } from "./theme";
import type { LevelData } from "./trace";
import { batchTiles, type TileBatch } from "./tile-batch";
import { World } from "./world";

const CAMERA_FIT = { fov: 36 };

/** 길 가장자리 선을 바닥 위에 띄우는 높이(바닥 윗면이 0) */
const ROAD_EDGE_Y = 0.04;
type FloorToken = "floor" | "floor2" | "base";

interface Mover { model: Model; kind: "hero" | "monster"; id: string; facing: number }
interface Fixture { model: Model; kind: "door" | "trap" | "gate" | "exit-lock"; id: string }

/** 시험이 읽는 개체 한 줄. */
export interface EntityInfo {
  id: string;
  kind: "hero" | "monster" | "door" | "trap" | "treasure" | "key" | "gate" | "exit-lock";
  asset: AssetId;
  source: Model["source"];
  x: number;
  z: number;
  action?: Action;
  /** 문: open/closed · 함정: on/off · 보물: present/taken */
  state?: string;
  amount?: number;
}

/** 이 기계의 WebGL 이 소프트웨어 렌더러인가(버리는 캔버스로 한 번 알아본다). 렌더러를 만들기 전에 알아야 해서 따로 묻는다. */
function detectSoftwareGl(): boolean {
  const gl = document.createElement("canvas").getContext("webgl2") ?? document.createElement("canvas").getContext("webgl");
  const info = gl?.getExtension("WEBGL_debug_renderer_info");
  const software = !!gl && !!info && isSoftwareRenderer(String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)));
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return software;
}

/** 소프트웨어 GL 에서는 안티에일리어싱(MSAA)이 프레임 시간의 절반을 먹는다(29×17 재생 평균 20 → 38fps). GPU 로 그리는 기계만 켠다. */
const SOFTWARE_GL = typeof document !== "undefined" && detectSoftwareGl();

/** 지도·모험가·몬스터·문·함정을 그리는 3D 장면. 칸 (x, y) 는 장면의 (x, z) 다. */
export class Stage {
  private readonly renderer = new THREE.WebGLRenderer({ antialias: !SOFTWARE_GL });
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(CAMERA_FIT.fov, 1, 0.1, 200);
  private readonly models: Model[] = [];
  /** 문틀(움직이는 벽). 칸 벽은 `wallBatch` 한 메시다. */
  private readonly walls: Model[] = [];
  private wallBatch: TileBatch | null = null;
  private readonly propModels: { model: Model; x: number; y: number }[] = [];
  /** 장식 막힘 칸(`P`) 위의 소품. */
  private readonly decorModels: { model: Model; x: number; y: number }[] = [];
  private readonly hero: Mover;
  /** 반짝임·먼지·부딪힘 점들(효과 쪽이 burst 로 터뜨린다) */
  private readonly particles = new Particles((token) => palette()[token]);
  /** 길 가장자리 선: 벽과 맞닿은 길 칸 변의 밝은 선, 메시 하나(#132). 색은 테마 outline 토큰. */
  private roadEdge?: { mesh: THREE.Mesh; material: THREE.MeshBasicMaterial };
  private startArrow?: { holder: THREE.Group; fill: THREE.MeshBasicMaterial; edge: THREE.MeshBasicMaterial };
  private readonly monsters: Mover[] = [];
  private readonly fixtures: Fixture[] = [];
  /** 열쇠 모형: 주운 턴의 절반을 넘으면 감춘다. */
  private readonly keyModels: { model: Model; id: string }[] = [];
  /** 보물 칸의 상자와, 주인공이 그 칸에 처음 닿는 턴(닿지 않으면 null). */
  private treasure: { model: Model; cell: { x: number; y: number }; pickTurn: number | null } | null = null;
  private world: World;
  private readonly tracked: Record<string, { color(): string }> = {};
  private lastTime = performance.now();
  private readonly region: Region;
  private readonly offTheme: () => void;
  private readonly resizer: ResizeObserver;
  /** 카메라의 지금 자세와 가려는 자세. 편집기를 여닫을 때만 여러 프레임에 걸쳐 옮기고, 그 밖의 크기 변화(창 늘이기)는 바로 맞춘다. */
  private cam: CamState = { dist: 20, mix: 0 };
  private camTarget: CamState = { dist: 20, mix: 0 };
  private overview = false;
  private glideOnResize = false;
  /** 오른쪽에서 비워 두는 폭(px): 결과 카드가 서는 자리. 판은 그 왼쪽 안에 통째로 들어온다. */
  private inset = 0;
  private insetBottom = 0;
  /** 움직임 줄이기에서 setOverview 뒤 다음 프레임이 새 크기로 카메라를 바로 놓아야 한다(ResizeObserver 는 그 프레임 뒤에 온다). */
  private snapNextFrame = false;
  /** 소프트웨어 GL(GPU 없이 CPU 가 그림)인가: 접은 판의 픽셀 수를 줄여야 한다. */
  private readonly software = SOFTWARE_GL;
  /** 바뀐 것이 없는 프레임은 그리지 않는다(#192). 서명으로 알 수 없는 바뀜은 `invalidate` 로 알린다. */
  private readonly gate = new RenderGate();
  private draws = 0;

  constructor(private readonly host: HTMLElement, private readonly level: LevelData, private player: Player, look?: Look) {
    this.world = new World(player.trace, { exitLocked: level.exitLocked });
    this.region = regionOf(level.id);
    // 그림자는 어디서도 쓰지 않는다(벽이 그림자를 드리우지 않는다).
    this.renderer.shadowMap.enabled = false;
    host.prepend(this.renderer.domElement);
    this.renderer.domElement.dataset.role = "stage";
    // 컨텍스트가 복구되면 캔버스가 비어 있다: 바뀐 게 없어도 다시 그린다
    this.renderer.domElement.addEventListener("webglcontextrestored", () => this.gate.invalidate());

    const { light, fog } = this.region;
    this.scene.add(new THREE.AmbientLight(light.ambient.color, light.ambient.intensity));
    const sun = new THREE.DirectionalLight(light.sun.color, light.sun.intensity);
    sun.position.set(...light.sun.position);
    sun.castShadow = false;
    this.scene.add(sun);
    if (fog) this.scene.fog = new THREE.Fog(fog.color, fog.near, fog.far);

    const doorCells = new Map([...this.world.doorCells].map(([id, c]) => [`${c.x},${c.y}`, id]));
    const trapCells = new Map([...this.world.trapCells].map(([id, c]) => [`${c.x},${c.y}`, id]));
    const gateCells = new Map([...this.world.gateCells].map(([id, c]) => [`${c.x},${c.y}`, id]));
    const keyCells = new Map([...this.world.keyCells].map(([id, c]) => [`${c.x},${c.y}`, id]));
    // 바닥·벽은 칸마다 메시를 따로 두면 draw call 이 칸 수만큼 든다: 같은 모형끼리 한 메시로 합친다.
    const floorCells: Record<FloorToken, { x: number; y: number }[]> = { floor: [], floor2: [], base: [] };
    const wallCells: { x: number; y: number }[] = [];
    level.map.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        // 벽 칸 밑의 바닥은 `base` 색(장소가 정하지 않으면 길 바닥과 같다)이다 — 길이 벽 밑 바닥보다 밝게 읽히게.
        floorCells[ch === "#" ? "base" : (x + y) % 2 === 1 ? "floor2" : "floor"].push({ x, y });
        if (ch === "#") wallCells.push({ x, y });
        if (ch === "E") {
          this.tracked.exit = this.place("exit-stairs", "exit", x, y);
          // 잠긴 출구(물음·열쇠가 있는 판): 문틀이 출구 칸을 가로막고 있다가 열린다
          if (this.world.snap(0).exit === "locked") this.addDoor("exit", x, y, "exit-lock");
        }
        if (ch === "T") this.treasure = { model: this.place("chest", "treasure", x, y), cell: { x, y }, pickTurn: null };
        const door = doorCells.get(`${x},${y}`);
        if (door) this.addDoor(door, x, y);
        const trap = trapCells.get(`${x},${y}`);
        if (trap) this.addTrap(trap, x, y);
        const gate = gateCells.get(`${x},${y}`);
        if (gate) this.addDoor(gate, x, y, "gate");
        const key = keyCells.get(`${x},${y}`);
        if (key !== undefined) {
          const model = this.place("key", "key", x, y);
          this.keyModels.push({ model, id: key });
        }
      });
    });
    const trackedAs = { floor: "floor", floor2: "floorAlt", base: "base" } as const;
    const tokens = (["floor", "floor2", "base"] as const).filter((t) => floorCells[t].length > 0);
    // 바닥 합친 메시는 색마다 하나지만 삼각형 예산은 전체로 FLOOR_TRIANGLES 의 두 배다(색이 둘이던 때와 같다).
    const floorBudget = Math.floor((2 * FLOOR_TRIANGLES) / tokens.length);
    for (const token of tokens) {
      const batch = batchTiles(this.template(token === "base" ? (this.region.models.base ?? this.region.models.floor) : this.region.models.floor, "floor", token), floorCells[token], { cull: { down: true, side: true }, triangleBudget: floorBudget });
      this.tracked[trackedAs[token]] = batch.model;
      this.scene.add(batch.model.object);
    }
    this.wallBatch = batchTiles(this.template(this.region.models.wall, "wall"), wallCells, { cull: { down: true }, triangleBudget: WALL_TRIANGLES, hideShared: true });
    this.tracked.wall = this.wallBatch.model;
    this.scene.add(this.wallBatch.model.object);

    this.addRoadEdge();
    this.placeProps();

    const kinds = new Map((level.monsters ?? []).map((m) => [m.id, m.kind]));
    for (const m of this.world.snap(0).monsters.keys()) {
      const asset: AssetId = kinds.get(m) === "bat" ? "monster-bat" : "monster-skeleton";
      const mover: Mover = { model: createModel(asset), kind: "monster", id: m, facing: 180 };
      this.monsters.push(mover);
      this.models.push(mover.model);
      this.scene.add(mover.model.object);
    }
    this.hero = { model: createModel("hero", undefined, look), kind: "hero", id: "hero", facing: 0 };
    this.models.push(this.hero.model);
    this.scene.add(this.hero.model.object);
    this.tracked.hero = this.hero.model;
    this.scene.add(this.particles.points);
    this.addStartArrow();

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
    this.world = new World(player.trace, { exitLocked: this.level.exitLocked });
    this.findPickTurn();
    this.gate.invalidate();
  }

  /** 서명으로 알 수 없는 바뀜(화면이 다시 보임 …)이 있었음을 알린다: 다음 프레임은 반드시 그린다. */
  invalidate(): void {
    this.gate.invalidate();
  }

  /** 지금까지 실제로 그린 횟수(renderer.render 호출). 유휴 시험이 읽는다. */
  drawCount(): number {
    return this.draws;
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
  /** 칸 좌표 (x, y) 에서 효과를 터뜨린다. 움직임 줄이기에서는 터뜨리지 않는다. */
  burst(kind: BurstKind, x: number, y: number): void {
    if (prefersReducedMotion()) return;
    this.particles.burst(kind, x, y);
  }

  /** 지금 살아 있는 효과 점 수(시험·측정이 읽는다). */
  particleCount(): number {
    return this.particles.count();
  }

  dispose(): void {
    this.offTheme();
    this.particles.dispose();
    this.resizer.disconnect();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  /** 장면에 넣지 않는 견본 모형(합칠 것). 칠은 테마가 바뀔 때마다 `models` 가 해 준다. */
  private template(id: AssetId, role: Role, floorToken: FloorToken = "floor"): Model {
    const model = createModel(id, role);
    if (floorToken !== "floor") {
      const paint = model.paint;
      model.paint = (p) => paint({ ...p, floor: p[floorToken] ?? p.floor });
    }
    this.models.push(model);
    return model;
  }

  private place(id: AssetId, role: Role, x: number, y: number): Model {
    const model = this.template(id, role);
    model.object.position.x = x;
    model.object.position.z = y;
    this.scene.add(model.object);
    return model;
  }

  /** 장소의 소품을 벽 칸 위에 놓는다(걸을 수 있는 칸에는 두지 않는다). 규칙 엔진은 소품을 모른다. */
  private placeProps(): void {
    const specs: PropSpec[] = this.region.props.map((id) => {
      const i = assetInfo(id);
      return { id, height: i?.height ?? 0.4, triangles: i?.triangles ?? 12 };
    });
    for (const p of placeProps(this.level.map, this.level.id, specs)) {
      const model = createModel(p.id, "prop");
      model.object.position.set(p.x + p.dx, PROP_BASE, p.y + p.dz);
      model.object.rotation.y = p.yaw;
      model.object.scale.multiplyScalar(p.scale);
      this.propModels.push({ model, x: p.x, y: p.y });
      this.models.push(model);
      this.scene.add(model.object);
    }
    // 장식 막힘 칸(`P`): 엔진에는 벽인 칸에 장소의 낮은 소품을 바닥 위에 세운다(칸 밑 바닥은 길 바닥과 같다).
    for (const d of placeDecor(this.level.map, this.level.id, this.region.decor)) {
      const model = createModel(d.id, "prop");
      model.object.position.set(d.x, 0, d.y);
      model.object.rotation.y = d.yaw;
      this.decorModels.push({ model, x: d.x, y: d.y });
      this.models.push(model);
      this.scene.add(model.object);
    }
  }

  private open(x: number, y: number): boolean {
    const ch = this.level.map[y]?.[x];
    return ch !== undefined && ch !== "#" && ch !== DECOR_CELL;
  }

  private addDoor(id: string, x: number, y: number, kind: "door" | "gate" | "exit-lock" = "door"): void {
    const model = this.place("doorway", "door", x, y);
    // 틀은 통로를 가로지른다: 통로가 가로(x)면 그대로, 세로면 돌린다.
    if (!this.open(x - 1, y) && !this.open(x + 1, y)) model.object.rotation.y = Math.PI / 2;
    this.fixtures.push({ model, kind, id });
    this.walls.push(model);
  }

  private addTrap(id: string, x: number, y: number): void {
    this.fixtures.push({ model: this.place("spikes", "trap", x, y), kind: "trap", id });
  }

  private paint(theme: Palette): void {
    this.gate.invalidate();
    const p = regionPalette(this.region, theme);
    this.scene.background = new THREE.Color(p["scene-bg"]);
    this.models.forEach((m) => m.paint(p));
    this.roadEdge?.material.color.set(p.outline);
    if (this.startArrow) {
      this.startArrow.fill.color.set(p.star);
      this.startArrow.edge.color.set(p.outline);
    }
  }

  /** 길 가장자리 선(#132): 직사각형마다 두 삼각형, 모두 한 메시라 draw call 하나가 는다. */
  private addRoadEdge(): void {
    const rects = roadEdges(this.level.map);
    if (rects.length === 0) return;
    const pos = new Float32Array(rects.length * 18);
    let o = 0;
    for (const r of rects) {
      const [x0, x1, z0, z1] = [r.x - r.w / 2, r.x + r.w / 2, r.z - r.d / 2, r.z + r.d / 2];
      for (const [x, z] of [[x0, z0], [x0, z1], [x1, z1], [x0, z0], [x1, z1], [x1, z0]]) pos.set([x, ROAD_EDGE_Y, z], (o += 3) - 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = "road-edge";
    this.scene.add(mesh);
    this.roadEdge = { mesh, material };
  }

  /** 처음 방향 표시: 출발 칸 앞 바닥에 놓은 납작한 화살표. 첫 걸음을 떼기 전(턴 0)에만 보인다. */
  private addStartArrow(): void {
    const spot = arrowSpot(this.level.map, this.player.poseAt(0));
    const tri = (len: number, half: number) => {
      const shape = new THREE.Shape();
      shape.moveTo(0, -half);
      shape.lineTo(len, 0);
      shape.lineTo(0, half);
      shape.closePath();
      return new THREE.ShapeGeometry(shape);
    };
    const fill = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const edge = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const group = new THREE.Group();
    const back = new THREE.Mesh(tri(spot.length + 0.12, 0.34), edge);
    back.position.set(-0.05, 0, 0);
    const front = new THREE.Mesh(tri(spot.length, 0.24), fill);
    front.position.set(0, 0, 0.001);
    group.add(back, front);
    // 납작하게 눕힌다: 로컬 (x, y) 평면 → 바닥(X, Z) 평면, 로컬 +x 가 앞.
    group.rotation.x = -Math.PI / 2;
    const holder = new THREE.Group();
    holder.add(group);
    holder.position.set(spot.x, 0.03, spot.z);
    holder.rotation.y = (-spot.angle * Math.PI) / 180;
    holder.name = "start-arrow";
    this.scene.add(holder);
    this.startArrow = { holder, fill, edge };
  }

  /**
   * 편집기를 접어 판이 화면 폭을 다 쓰는 동안 위에서 본다(true). 판 영역 크기가 바뀌므로 카메라는 다음 크기 변화에서
   * 새 자리로 여러 프레임에 걸쳐 옮겨 간다(움직임 줄이기 설정이면 바로).
   */
  setOverview(on: boolean): void {
    if (this.overview === on) return;
    this.overview = on;
    this.glideOnResize = true;
    this.camTarget = { ...this.camTarget, mix: on ? 1 : 0 };
    // 움직임 줄이기: 크기 변화 알림을 기다리면 그 전 프레임이 옛 거리로 중간 자세(mix 0~1 사이)를 그린다.
    this.snapNextFrame = prefersReducedMotion();
    this.gate.invalidate();
  }

  /** 칸 중심이 판 영역(캔버스) 안 어디에 그려지는지, 영역 크기에 대한 비율(0~1). 영역 밖이면 그래도 값을 준다. */
  cellScreen(cell: { x: number; y: number }): { x: number; y: number } {
    this.camera.updateMatrixWorld();
    const v = new THREE.Vector3(cell.x, 0.4, cell.y).project(this.camera);
    return { x: (v.x + 1) / 2, y: (1 - v.y) / 2 };
  }

  /** {@link cellScreen} 과 같되 카메라가 자리를 잡은 뒤의 값(움직이는 중이면 닿을 자리, 비워 둔 폭도 지금 것 그대로). */
  cellScreenAtRest(cell: { x: number; y: number }): { x: number; y: number } {
    const cam = this.camera.clone();
    placeCamera(cam, this.level.map[0].length, this.level.map.length, this.camTarget.dist, this.camTarget.mix);
    cam.updateMatrixWorld();
    const v = new THREE.Vector3(cell.x, 0.4, cell.y).project(cam);
    return { x: (v.x + 1) / 2, y: (1 - v.y) / 2 };
  }

  /** 시험이 읽는 카메라 자세. */
  cameraInfo(): { dist: number; mix: number; target: CamState; overview: boolean; position: [number, number, number] } {
    const p = this.camera.position;
    return { dist: this.cam.dist, mix: this.cam.mix, target: { ...this.camTarget }, overview: this.overview, position: [p.x, p.y, p.z] };
  }

  private applyCamera(): void {
    placeCamera(this.camera, this.level.map[0].length, this.level.map.length, this.cam.dist, this.cam.mix);
  }

  /** 오른쪽 `px` 만큼을 비우고 판을 그 왼쪽에 맞춘다(0 이면 원래대로). 카메라는 바로 옮긴다. 아래를 비우는 것은 {@link setInsets}. */
  setSideInset(px: number): void {
    this.setInsets(px, 0);
  }

  /** 오른쪽 `right`px · 아래 `bottom`px 를 비우고 판을 그 남은 자리(왼쪽 위)에 맞춘다. 둘 다 0 이면 원래대로. 카메라는 바로 옮긴다. */
  setInsets(right: number, bottom: number): void {
    const r = Math.max(0, Math.round(right));
    const b = Math.max(0, Math.round(bottom));
    if (r === this.inset && b === this.insetBottom) return;
    this.inset = r;
    this.insetBottom = b;
    this.glideOnResize = false;
    this.resize();
  }

  /** 오른쪽 `right`px · 아래 `bottom`px 를 비웠을 때 판이 통째로 들어오는 카메라 거리(작을수록 판이 크게 보인다). 아무것도 바꾸지 않는다. */
  fitDistanceFor(right: number, bottom: number): number {
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    const cam = this.camera.clone();
    cam.clearViewOffset();
    cam.aspect = Math.max(1, w - Math.min(Math.max(0, right), Math.floor(w * 0.6))) / h;
    cam.updateProjectionMatrix();
    return fitDistance(cam, this.level.map[0].length, this.level.map.length, this.overview ? 1 : 0, 1 - Math.min(Math.max(0, bottom), Math.floor(h * 0.6)) / h);
  }

  private resize(): void {
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    const inset = Math.min(this.inset, Math.floor(w * 0.6));
    const insetBottom = Math.min(this.insetBottom, Math.floor(h * 0.6));
    const ratio = pixelRatioFor(window.devicePixelRatio, w, h, this.overview, this.software);
    if (ratio !== this.renderer.getPixelRatio()) this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h);
    // 판이 (비워 둔 폭을 뺀) 화면 비율에 맞게 통째로 보이게 카메라를 다시 물린다
    this.camera.clearViewOffset();
    this.camera.aspect = (w - inset) / h;
    this.camera.updateProjectionMatrix();
    const mix = this.overview ? 1 : 0;
    this.camTarget = { dist: fitDistance(this.camera, this.level.map[0].length, this.level.map.length, mix, 1 - insetBottom / h), mix };
    // 그려지는 화면은 전체 폭이고, 판은 비운 폭의 절반만큼 왼쪽으로 민다
    this.camera.aspect = w / h;
    if (inset > 0 || insetBottom > 0) this.camera.setViewOffset(w, h, inset / 2, insetBottom / 2, w, h);
    this.camera.updateProjectionMatrix();
    if (!this.glideOnResize || prefersReducedMotion()) this.cam = { ...this.camTarget };
    this.glideOnResize = false;
    this.applyCamera();
    this.gate.invalidate();
  }

  /** 한 프레임을 맞춘다. 장면이 바뀌지 않았으면 그리지 않는다(false). */
  render(): boolean {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.lastTime) / 1000);
    this.lastTime = now;
    if (this.snapNextFrame) {
      this.snapNextFrame = false;
      this.resize(); // 지금 레이아웃 크기로 목표를 다시 잡고, 움직임 줄이기라 cam 도 바로 붙인다
    }
    const gliding = !sameState(this.cam, this.camTarget);
    if (gliding) {
      this.cam = glideStep(this.cam, this.camTarget, dt);
      this.applyCamera();
    }
    const f = this.player.frame();
    // 재생 위치·카메라·터진 점이 그대로면 그릴 것이 없다. 건너뛴 시간은 모형 시계에 쌓지 않는다(lastTime 은 위에서 갱신).
    if (!this.gate.need(now, `${f.a}:${f.t}`, gliding || this.particles.count() > 0)) return false;
    const total = this.player.total;
    const b = Math.min(f.a + 1, total);
    const from = this.world.snap(f.a);
    const to = this.world.snap(b);
    const finished = f.a >= total;
    const crashed = finished ? this.world.collision() : null;

    // 모험가
    const hero = this.hero.model;
    // 벽·문에 막히거나 부딪힌 턴: 쑥 나갔다 튕겨 돌아오며 휘청거린다(움직임 줄이기에서는 가만히)
    const stumbling = f.t > 0 && stumblesAt(this.player.trace, f.a) && !prefersReducedMotion();
    const sw = stumbling ? stumble(f.t) : { push: 0, tilt: 0 };
    const rad = (f.angle * Math.PI) / 180;
    placeAt(hero.object, f.x + Math.cos(rad) * sw.push, f.y + Math.sin(rad) * sw.push, f.angle);
    hero.object.rotation.z = sw.tilt;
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

    if (this.startArrow) this.startArrow.holder.visible = f.a === 0 && f.t === 0;

    // 보물
    if (this.treasure) this.treasure.model.object.visible = this.treasureVisible(f.a + f.t);

    // 문·함정: 턴의 절반을 넘으면 다음 상태를 보인다
    const snap = f.t >= 0.5 ? to : from;
    for (const fx of this.fixtures) fx.model.setOn(this.fixtureOn(fx, snap));
    for (const k of this.keyModels) k.model.object.visible = snap.keys.get(k.id) !== "taken";

    this.models.forEach((m) => m.update(dt));
    this.particles.update(dt);
    this.renderer.render(this.scene, this.camera);
    this.draws++;
    return true;
  }

  /** 문틀·함정이 지금 「열림·켜짐」인가. 공방 문은 열린 뒤, 잠긴 출구는 열린 뒤에 열림. */
  private fixtureOn(fx: Fixture, snap: ReturnType<World["snap"]>): boolean {
    switch (fx.kind) {
      case "door": return snap.doors.get(fx.id) === "open";
      case "gate": return snap.gates.get(fx.id) === "open";
      case "exit-lock": return snap.exit === "open";
      default: return snap.traps.get(fx.id) === "on";
    }
  }

  /** 시험·측정이 읽는, 마지막으로 그린 한 프레임의 draw call·삼각형 수. */
  renderStats(): { calls: number; triangles: number } {
    const r = this.renderer.info.render;
    return { calls: r.calls, triangles: r.triangles };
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
    const targets = [...this.walls.map((w) => w.object), ...(this.wallBatch?.meshes ?? [])];
    for (const hit of ray.intersectObjects(targets, true)) {
      const mat = (hit.object as THREE.Mesh).material as THREE.MeshStandardMaterial;
      if (!mat.transparent) continue;
      let cellX: number;
      let cellZ: number;
      const batched = this.wallBatch?.cellOfFace(hit.object as THREE.Mesh, hit.faceIndex ?? 0);
      if (this.wallBatch?.meshes.includes(hit.object as THREE.Mesh) && batched) {
        cellX = batched.x;
        cellZ = batched.y;
      } else {
        let root: THREE.Object3D = hit.object;
        while (root.parent && root.parent !== this.scene) root = root.parent;
        cellX = root.position.x;
        cellZ = root.position.z;
      }
      seen.set(`${cellX},${cellZ}`, { x: cellX, z: cellZ, opacity: mat.opacity, depthWrite: mat.depthWrite });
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

  /** 시험이 읽는 장식 막힘 칸 소품 한 줄씩(칸·모형·높이). */
  decor(): { id: AssetId; x: number; y: number; height: number }[] {
    return this.decorModels.map(({ model, x, y }) => {
      model.object.updateMatrixWorld(true);
      return { id: model.id, x, y, height: new THREE.Box3().setFromObject(model.object).getSize(new THREE.Vector3()).y };
    });
  }

  /** 마지막으로 그린 한 장면의 삼각형·그리기 호출 수(renderer.info). 성능 예산을 잴 때 읽는다. */
  stats(): { triangles: number; calls: number } {
    return { triangles: this.renderer.info.render.triangles, calls: this.renderer.info.render.calls };
  }

  /** 시험이 읽는 처음 방향 표시. */
  startMarker(): { x: number; z: number; yaw: number; visible: boolean } | null {
    const h = this.startArrow?.holder;
    return h ? { x: h.position.x, z: h.position.z, yaw: h.rotation.y, visible: h.visible } : null;
  }

  /** 시험이 읽는 개체 상태. */
  entities(): EntityInfo[] {
    const out: EntityInfo[] = [];
    const add = (kind: EntityInfo["kind"], id: string, model: Model, extra: Partial<EntityInfo> = {}) =>
      out.push({ id, kind, asset: model.id, source: model.source, x: model.object.position.x, z: model.object.position.z, ...extra });
    add("hero", "hero", this.hero.model, { action: this.hero.model.action });
    for (const m of this.monsters) add("monster", m.id, m.model, { action: m.model.action });
    if (this.treasure) add("treasure", "treasure", this.treasure.model, { state: this.treasure.model.object.visible ? "present" : "taken" });
    for (const k of this.keyModels) add("key", k.id, k.model, { state: k.model.object.visible ? "present" : "taken" });
    for (const fx of this.fixtures) {
      const target = fx.model.amount;
      const state = fx.kind === "trap" ? (target > 0.5 ? "on" : "off") : target > 0.5 ? "open" : "closed";
      add(fx.kind, fx.id, fx.model, { state, amount: target });
    }
    return out;
  }
}
