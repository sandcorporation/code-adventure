import * as THREE from "three";
import { createModel, type AssetId, type Model } from "./assets";
import type { Player } from "./player";
import { onThemeChange, palette, type Palette } from "./theme";
import type { LevelData } from "./trace";

/** 지도·모험가를 그리는 3D 장면. 칸 (x, y) 는 장면의 (x, z) 다. */
export class Stage {
  private readonly renderer = new THREE.WebGLRenderer({ antialias: true });
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200);
  private readonly models: Model[] = [];
  private readonly hero: Model;

  constructor(private readonly host: HTMLElement, private readonly level: LevelData, private readonly player: Player) {
    // 그림자는 어디서도 쓰지 않는다(벽이 그림자를 드리우지 않는다).
    this.renderer.shadowMap.enabled = false;
    this.renderer.setPixelRatio(window.devicePixelRatio);
    host.prepend(this.renderer.domElement);
    this.renderer.domElement.dataset.role = "stage";

    this.scene.add(new THREE.AmbientLight(undefined, 2.2));
    const sun = new THREE.DirectionalLight(undefined, 1.4);
    sun.position.set(4, 10, 6);
    sun.castShadow = false;
    this.scene.add(sun);

    level.map.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        this.place(((x + y) % 2 ? "floor-alt" : "floor") as AssetId, x, y);
        if (ch === "#") this.place("wall", x, y);
        if (ch === "E") this.place("exit", x, y);
      });
    });
    this.hero = createModel("hero");
    this.models.push(this.hero);
    this.scene.add(this.hero.object);

    onThemeChange((p) => this.paint(p));
    this.paint(palette());
    this.fitCamera();
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
  }

  private place(id: AssetId, x: number, y: number): void {
    const model = createModel(id);
    model.object.position.x = x;
    model.object.position.z = y;
    this.models.push(model);
    this.scene.add(model.object);
  }

  private paint(p: Palette): void {
    this.scene.background = new THREE.Color(p["scene-bg"]);
    this.models.forEach((m) => m.paint(p));
  }

  private fitCamera(): void {
    const rows = this.level.map.length;
    const cols = this.level.map[0].length;
    const cx = (cols - 1) / 2;
    const cz = (rows - 1) / 2;
    const span = Math.max(cols, rows * 1.6);
    this.camera.position.set(cx, span * 0.9, cz + span * 0.85);
    this.camera.lookAt(cx, 0, cz);
  }

  private resize(): void {
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render(): void {
    const f = this.player.frame();
    this.hero.object.position.set(f.x, 0, f.y);
    this.hero.object.rotation.y = -THREE.MathUtils.degToRad(f.angle);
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
}
