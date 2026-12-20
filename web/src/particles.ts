// 장면 위에 터지는 작은 점들(반짝임·먼지·부딪힘). 점 하나하나는 칸 좌표에서 시작해 퍼지고 가라앉으며 사라진다.
// 색은 테마 토큰에서 온다(별=star, 먼지=dim, 부딪힘=danger).
import * as THREE from "three";
import type { BurstKind } from "./effects.ts";

interface Recipe {
  count: number;
  /** 처음 퍼지는 속도(칸/초) */
  speed: number;
  /** 위로 솟는 속도 */
  rise: number;
  gravity: number;
  life: number;
  token: "star" | "dim" | "danger" | "outline";
}

export const RECIPES: Record<BurstKind, Recipe> = {
  sparkle: { count: 14, speed: 0.9, rise: 1.4, gravity: 1.6, life: 0.7, token: "star" },
  dust: { count: 4, speed: 0.35, rise: 0.25, gravity: 0.2, life: 0.35, token: "dim" },
  impact: { count: 9, speed: 1.1, rise: 0.9, gravity: 2.4, life: 0.5, token: "star" },
  boom: { count: 18, speed: 1.6, rise: 1.2, gravity: 2.4, life: 0.65, token: "danger" },
};

const MAX = 240;
const SIZE = 0.14;
const BASE_Y = 0.35;

interface Particle { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; r: number; g: number; b: number; gravity: number }

/** 가운데가 진하고 가장자리가 투명한 동그란 점 무늬(색 글자 없이 픽셀로 만든다). */
function dotTexture(): THREE.DataTexture {
  const n = 16;
  const data = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const d = Math.hypot(i + 0.5 - n / 2, j + 0.5 - n / 2) / (n / 2);
      const o = (j * n + i) * 4;
      data[o] = data[o + 1] = data[o + 2] = 255;
      data[o + 3] = Math.round(255 * Math.max(0, Math.min(1, (1 - d) * 3)));
    }
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

/** 테마 토큰 이름 → 색 글자(Stage 가 지금 테마의 팔레트를 준다). */
export type ColorOf = (token: Recipe["token"]) => string;

export class Particles {
  readonly points: THREE.Points;
  private readonly live: Particle[] = [];
  private readonly position = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3);
  private readonly color = new THREE.BufferAttribute(new Float32Array(MAX * 4), 4);
  private readonly material: THREE.PointsMaterial;
  private readonly texture: THREE.DataTexture;
  private readonly rand: () => number;
  private readonly colorOf: ColorOf;

  constructor(colorOf: ColorOf, rand: () => number = Math.random) {
    this.colorOf = colorOf;
    this.rand = rand;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", this.position);
    geometry.setAttribute("color", this.color);
    geometry.setDrawRange(0, 0);
    this.texture = dotTexture();
    this.material = new THREE.PointsMaterial({ size: SIZE, sizeAttenuation: true, vertexColors: true, transparent: true, depthWrite: false, map: this.texture });
    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
    this.points.visible = false;
  }

  /** 지금 살아 있는 점 수(시험이 읽는다). */
  count(): number {
    return this.live.length;
  }

  /** 칸 좌표 (x, y) 에서 터뜨린다(장면의 (x, z)). */
  burst(kind: BurstKind, x: number, y: number): void {
    const r = RECIPES[kind];
    const c = new THREE.Color(this.colorOf(r.token));
    for (let i = 0; i < r.count && this.live.length < MAX; i++) {
      const a = this.rand() * Math.PI * 2;
      const s = r.speed * (0.4 + 0.6 * this.rand());
      this.live.push({ x, y: BASE_Y, z: y, vx: Math.cos(a) * s, vy: r.rise * (0.5 + 0.5 * this.rand()), vz: Math.sin(a) * s, age: 0, life: r.life * (0.6 + 0.4 * this.rand()), r: c.r, g: c.g, b: c.b, gravity: r.gravity });
    }
    this.points.visible = true;
  }

  update(dt: number): void {
    if (this.live.length === 0) return;
    let n = 0;
    for (const p of this.live) {
      p.age += dt;
      if (p.age >= p.life) continue;
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.02, p.y + p.vy * dt);
      p.z += p.vz * dt;
      this.live[n++] = p;
    }
    this.live.length = n;
    for (let i = 0; i < n; i++) {
      const p = this.live[i];
      this.position.setXYZ(i, p.x, p.y, p.z);
      this.color.setXYZW(i, p.r, p.g, p.b, 1 - p.age / p.life);
    }
    this.position.needsUpdate = true;
    this.color.needsUpdate = true;
    this.points.geometry.setDrawRange(0, n);
    this.points.visible = n > 0;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
  }
}
