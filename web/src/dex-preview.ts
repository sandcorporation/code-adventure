import * as THREE from "three";
import { createModel, FIXED_ASSET_IDS, type AssetId, type Model } from "./assets.ts";
import { onThemeChange, palette } from "./theme.ts";

/** 도감 카드의 작은 3D 미리보기: 고른 카드의 모형이 제자리에서 천천히 돈다. 3D 를 못 쓰면 만들지 않는다(null). */
export class DexPreview {
  readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(28, 4 / 5, 0.1, 20);
  private model: Model | null = null;
  private frame = 0;
  private last = 0;
  private readonly offTheme: () => void;

  private constructor(canvas: HTMLCanvasElement, renderer: THREE.WebGLRenderer) {
    this.canvas = canvas;
    this.renderer = renderer;
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setSize(240, 300, false);
    this.camera.position.set(2.1, 1.0, 1.4);
    this.camera.lookAt(0, 0.45, 0);
    this.scene.add(new THREE.AmbientLight(undefined, 2.2));
    const sun = new THREE.DirectionalLight(undefined, 1.6);
    sun.position.set(3, 4, 2);
    this.scene.add(sun);
    this.offTheme = onThemeChange((p) => this.model?.paint(p));
    const tick = (now: number) => {
      const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
      this.last = now;
      if (this.model) {
        this.model.update(dt);
        this.model.object.rotation.y += dt * 0.8;
      }
      this.renderer.render(this.scene, this.camera);
      this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }

  static create(): DexPreview | null {
    try {
      const canvas = document.createElement("canvas");
      return new DexPreview(canvas, new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }));
    } catch {
      return null;
    }
  }

  /** 이 모형을 세운다. 못 만난 카드는 `null`(빈 무대). */
  show(asset: AssetId | null): void {
    if (this.model) this.scene.remove(this.model.object);
    this.model = null;
    if (!asset) return;
    // 고정 모형(몬스터·상자)은 자리를 알고, 그 밖(보스 장식 등)은 소품으로 세운다
    this.model = createModel(asset, FIXED_ASSET_IDS.includes(asset) ? undefined : "prop");
    this.model.paint(palette());
    this.model.object.traverse((o) => {
      if (o.userData.outline) o.visible = false;
    });
    this.model.play("idle");
    this.scene.add(this.model.object);
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.offTheme();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
