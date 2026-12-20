import * as THREE from "three";
import { createModel, type Model } from "./assets.ts";
import type { Look } from "./look.ts";
import { onThemeChange, palette } from "./theme.ts";

/** 꾸미기 화면의 작은 3D 미리보기: 주인공이 제자리에서 쉬는 모습에 고른 모양을 입혀 보인다. 3D 를 못 쓰면 만들지 않는다(null). */
export class LookPreview {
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
    this.camera.position.set(2.1, 0.78, 0.9);
    this.camera.lookAt(0, 0.4, 0);
    this.scene.add(new THREE.AmbientLight(undefined, 2.2));
    const sun = new THREE.DirectionalLight(undefined, 1.6);
    sun.position.set(3, 4, 2);
    this.scene.add(sun);
    this.offTheme = onThemeChange((p) => this.model?.paint(p));
    const tick = (now: number) => {
      const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
      this.last = now;
      this.model?.update(dt);
      this.renderer.render(this.scene, this.camera);
      this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }

  static create(): LookPreview | null {
    try {
      const canvas = document.createElement("canvas");
      return new LookPreview(canvas, new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }));
    } catch {
      return null;
    }
  }

  /** 이 모양으로 주인공을 다시 만들어 세운다. */
  show(look: Look): void {
    if (this.model) this.scene.remove(this.model.object);
    this.model = createModel("hero", undefined, look);
    this.model.paint(palette());
    // 윤곽선은 칸 위의 작은 주인공을 위한 것이라 큰 미리보기에서는 끈다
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
