// 장소 팔레트의 대비를 재는 계산. three.js 가 화면에 그리는 순서를 그대로 따른다:
// 질감 평균색 × 칠한 색(선형) × 빛 → sRGB 로 바꿈 → 안개는 바꾼 값 위에서 섞음 → 벽은 반투명이라 바닥 위에 절반 섞임.
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { inkFor } from "../src/outline.ts";

export type Rgb = [number, number, number];

const MODELS = new URL("../public/assets/models/", import.meta.url);

export const toLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const toSrgb = (c: number): number => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

export function hexRgb(hex: string): Rgb {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`색 값이 아니다: ${hex}`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255) as Rgb;
}

// ── glb 질감 평균색 ───────────────────────────────────────────

function readGlb(file: string): { json: any; bin: Buffer } {
  const b = readFileSync(new URL(file, MODELS));
  const jl = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + jl).toString("utf8"));
  const bl = b.readUInt32LE(20 + jl);
  return { json, bin: b.subarray(28 + jl, 28 + jl + bl) };
}

/** PNG(8비트 RGB·RGBA, 비인터레이스)를 픽셀 배열로 푼다. */
export function decodePng(buf: Buffer): { w: number; h: number; bpp: number; data: Buffer } {
  let p = 8;
  let w = 0;
  let h = 0;
  let colorType = 0;
  const idat: Buffer[] = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p);
    const type = buf.toString("ascii", p + 4, p + 8);
    const d = buf.subarray(p + 8, p + 8 + len);
    if (type === "IHDR") {
      w = d.readUInt32BE(0);
      h = d.readUInt32BE(4);
      colorType = d[9];
    }
    if (type === "IDAT") idat.push(d);
    p += 12 + len;
  }
  if (colorType !== 2 && colorType !== 6) throw new Error(`지원하지 않는 PNG 색 종류 ${colorType}`);
  const bpp = colorType === 6 ? 4 : 3;
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * bpp;
  const out = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const v = raw[y * (stride + 1) + 1 + x];
      const a = x >= bpp ? out[y * stride + x - bpp] : 0;
      const b = y ? out[(y - 1) * stride + x] : 0;
      const c = x >= bpp && y ? out[(y - 1) * stride + x - bpp] : 0;
      let r = v;
      if (filter === 1) r = v + a;
      else if (filter === 2) r = v + b;
      else if (filter === 3) r = v + ((a + b) >> 1);
      else if (filter === 4) {
        const pp = a + b - c;
        const pa = Math.abs(pp - a);
        const pb = Math.abs(pp - b);
        const pc = Math.abs(pp - c);
        r = v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
      }
      out[y * stride + x] = r & 255;
    }
  }
  return { w, h, bpp, data: out };
}

export interface Texture { mean: Rgb; factor: Rgb }

/** 카메라가 판을 내려다보는 방향(src/camera-fit.ts 의 VIEW 와 같다). 이쪽을 향한 면이 화면에 많이 보인다. */
const VIEW: Rgb = (() => {
  const n = Math.hypot(0.9, 0.85);
  return [0, 0.9 / n, 0.85 / n];
})();

function accessor(json: any, bin: Buffer, index: number): { count: number; at: (i: number, k: number) => number } {
  const acc = json.accessors[index];
  const view = json.bufferViews[acc.bufferView];
  const base = (view.byteOffset ?? 0) + (acc.byteOffset ?? 0);
  const comps = { SCALAR: 1, VEC2: 2, VEC3: 3 }[acc.type as "SCALAR" | "VEC2" | "VEC3"];
  const size = acc.componentType === 5126 ? 4 : acc.componentType === 5125 ? 4 : 2;
  const stride = view.byteStride ?? comps * size;
  const read = (o: number) => (acc.componentType === 5126 ? bin.readFloatLE(o) : acc.componentType === 5125 ? bin.readUInt32LE(o) : bin.readUInt16LE(o));
  return { count: acc.count, at: (i, k) => read(base + i * stride + k * size) };
}

/**
 * 모형이 화면에 보이는 색의 선형 평균: 삼각형마다 질감 한 점(삼각형 가운데 UV)의 색을
 * 삼각형 넓이 × 카메라 쪽을 향한 정도로 가중해 평균한다. factor 는 재질의 기본 색 배율.
 */
export function textureOf(id: string): Texture {
  const { json, bin } = readGlb(`${id}.glb`);
  const bv = json.bufferViews[json.images[0].bufferView];
  const img = decodePng(bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength));
  const sum: Rgb = [0, 0, 0];
  let weight = 0;
  for (const mesh of json.meshes) {
    for (const prim of mesh.primitives) {
      const pos = accessor(json, bin, prim.attributes.POSITION);
      const uv = accessor(json, bin, prim.attributes.TEXCOORD_0);
      const idx = prim.indices !== undefined ? accessor(json, bin, prim.indices) : { count: pos.count, at: (i: number) => i };
      for (let t = 0; t + 2 < idx.count; t += 3) {
        const v = [0, 1, 2].map((j) => idx.at(t + j, 0));
        const p = v.map((i) => [pos.at(i, 0), pos.at(i, 1), pos.at(i, 2)]);
        const e1 = [0, 1, 2].map((k) => p[1][k] - p[0][k]);
        const e2 = [0, 1, 2].map((k) => p[2][k] - p[0][k]);
        const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        const area = Math.hypot(...cr) / 2;
        if (area === 0) continue;
        const facing = Math.max(0, (cr[0] * VIEW[0] + cr[1] * VIEW[1] + cr[2] * VIEW[2]) / (2 * area));
        const w = area * facing;
        if (w === 0) continue;
        const u = (uv.at(v[0], 0) + uv.at(v[1], 0) + uv.at(v[2], 0)) / 3;
        const vv = (uv.at(v[0], 1) + uv.at(v[1], 1) + uv.at(v[2], 1)) / 3;
        const x = Math.min(img.w - 1, Math.max(0, Math.floor(u * img.w)));
        const y = Math.min(img.h - 1, Math.max(0, Math.floor(vv * img.h)));
        const o = (y * img.w + x) * img.bpp;
        for (let k = 0; k < 3; k++) sum[k] += toLinear(img.data[o + k] / 255) * w;
        weight += w;
      }
    }
  }
  const factor = (json.materials[0].pbrMetallicRoughness.baseColorFactor ?? [1, 1, 1]).slice(0, 3) as Rgb;
  return { mean: sum.map((v) => v / weight) as Rgb, factor };
}

// ── 빛·안개 ───────────────────────────────────────────────────

export interface Light {
  ambient: { color: string; intensity: number };
  sun: { color: string; intensity: number; position: [number, number, number] };
}
export interface Fog { color: string; near: number; far: number }

const lin = (hex: string): Rgb => hexRgb(hex).map(toLinear) as Rgb;

/** 위를 보는 면이 받는 빛(선형 RGB). three 의 램버트: 알베도 × (주변광 + 해 × cos) / π. */
export function topIrradiance(light: Light): Rgb {
  const [x, y, z] = light.sun.position;
  const cos = y / Math.hypot(x, y, z);
  const a = lin(light.ambient.color);
  const s = lin(light.sun.color);
  return [0, 1, 2].map((k) => (a[k] * light.ambient.intensity + s[k] * light.sun.intensity * cos) / Math.PI) as Rgb;
}

/** 색 하나가 화면에 나오는 값(sRGB 0..1): 질감 × 칠한 색 × 빛 → 부호화 → 안개. */
export function shown(albedo: Rgb, light: Light, fogAmount: number, fog: Fog | undefined): Rgb {
  const e = topIrradiance(light);
  const out = albedo.map((a, k) => toSrgb(Math.min(1, a * e[k]))) as Rgb;
  if (!fog) return out;
  const f = hexRgb(fog.color);
  return out.map((v, k) => v * (1 - fogAmount) + f[k] * fogAmount) as Rgb;
}

export const mix = (a: Rgb, b: Rgb, t: number): Rgb => a.map((v, k) => v * (1 - t) + b[k] * t) as Rgb;

export function luminance(c: Rgb): number {
  const [r, g, b] = c.map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** 두 색의 대비(WCAG 식): 밝은 쪽 + 0.05 를 어두운 쪽 + 0.05 로 나눈 값. */
export function ratio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
}

/** 안개가 거리 d 에서 섞는 양(three.Fog 의 선형 안개). */
export function fogAt(fog: Fog | undefined, d: number): number {
  return fog ? Math.min(1, Math.max(0, (d - fog.near) / (fog.far - fog.near))) : 0;
}

/** CIE Lab(D65) 값. */
function lab(c: Rgb): Rgb {
  const [r, g, b] = c.map(toLinear);
  const xyz = [(0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, 0.2126 * r + 0.7152 * g + 0.0722 * b, (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883];
  const f = xyz.map((t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116));
  return [116 * f[1] - 16, 500 * (f[0] - f[1]), 200 * (f[1] - f[2])];
}

/** 두 색의 색차(CIE76 ΔE): 밝기뿐 아니라 색조·채도 차도 잰다. */
export function deltaE(a: Rgb, b: Rgb): number {
  const [p, q] = [lab(a), lab(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

// ── 장소 하나·테마 하나의 대비 ─────────────────────────────────

export interface Thresholds {
  /** 주인공·상자·출구가 바닥과 이만큼의 밝기 비(WCAG 식)는 벌어져야 한다(명세 #77: 3:1). 윤곽선이 있으면 윤곽선과 바닥의 비도 센다 */
  objectRatio: number;
  /** 보조: 상자는 색(ΔE)도 이만큼 달라야 한다 */
  chestDeltaE: number;
  /** 길이 벽 칸보다 이만큼 밝아야 한다(밝기 비, 명세 #77: 2:1). 길 가장자리 선(src/road-edge.ts)이 있으면 선과 벽 칸의 비도 센다 */
  pathOverWall: number;
  /** 선이 없어도 바닥 자체는 벽 칸보다 이만큼 밝아야 한다 — 선이 팔레트가 거꾸로 된 것을 덮지 못하게 */
  floorOverWall: number;
}

/** 한도. 장소가 늘어도 같은 값으로 잰다. */
export const LIMITS: Thresholds = { objectRatio: 3, chestDeltaE: 20, pathOverWall: 2, floorOverWall: 1.2 };

export interface Measure {
  heroFloor: number;
  exitFloor: number;
  chestFloor: number;
  chestDeltaE: number;
  pathOverWall: number;
  /** 길 바닥만(선 없이)의 벽 칸 대비 */
  floorOverWall: number;
  /** 윤곽선만의 바닥 대비(윤곽선이 없으면 0) */
  outlineFloor: number;
}

export interface ModelColors { floor: Texture; base: Texture; wall: Texture; chest: Texture; exit: Texture; hero: Texture }

/** 장소가 쓰는 바닥·벽 모형과 고정 모형(상자·출구·주인공)의 질감 색. */
export function loadModelColors(region: { models: { floor: string; wall: string; base?: string } }): ModelColors {
  return { floor: textureOf(region.models.floor), base: textureOf(region.models.base ?? region.models.floor), wall: textureOf(region.models.wall), chest: textureOf("chest"), exit: textureOf("exit-stairs"), hero: textureOf("hero") };
}

/**
 * 한 장소를 한 테마에서 본 대비. 물건은 길 칸(밝은·어두운 두 바닥색) 위에서 재고, 가장 나쁜 값을 돌려준다.
 * 벽 칸은 반투명 벽이 밑 바닥(`base` 칠, 없으면 길 바닥 `floor` 칠) 위에 절반 섞인 모습이다. `fogDistance` 는 화면에서 가장 먼 물건의 거리.
 * `outline` 이 true 면 주인공·상자·출구에 윤곽선(src/outline.ts)이 둘러져 있다고 보고, 몸과 윤곽선 가운데 바닥과 더 벌어진 쪽을 센다.
 */
export function measure(
  region: { light: Light; fog: Fog | null },
  p: Record<string, string>,
  tex: ModelColors,
  wallOpacity: number,
  fogDistance: number,
  outline = true,
  roadEdge = true,
): Measure {
  const fog = region.fog ?? undefined;
  const amount = fogAt(fog, fogDistance);
  const paint = (t: Texture, tint: string | null): Rgb => t.mean.map((m, k) => m * (tint ? lin(tint)[k] : t.factor[k])) as Rgb;
  const show = (t: Texture, tint: string | null) => shown(paint(t, tint), region.light, amount, fog);
  const hero = show(tex.hero, p.hero);
  const exit = show(tex.exit, p.acc);
  const chest = show(tex.chest, null);
  const wall = show(tex.wall, p.wall);
  // 윤곽선은 빛을 받지 않는 한 색이라 안개만 섞인다
  const ink = mix(hexRgb(inkFor(p)), fog ? hexRgb(fog.color) : hexRgb(inkFor(p)), amount);
  const out: Measure = { heroFloor: Infinity, exitFloor: Infinity, chestFloor: Infinity, chestDeltaE: Infinity, pathOverWall: Infinity, floorOverWall: Infinity, outlineFloor: outline ? Infinity : 0 };
  for (const token of ["floor", "floor2"]) {
    const floor = show(tex.floor, p[token]);
    const wallCell = mix(show(tex.base, p.base ?? p[token]), wall, wallOpacity);
    const edge = outline ? ratio(ink, floor) : 0;
    if (outline) out.outlineFloor = Math.min(out.outlineFloor, edge);
    out.heroFloor = Math.min(out.heroFloor, Math.max(ratio(hero, floor), edge));
    out.exitFloor = Math.min(out.exitFloor, Math.max(ratio(exit, floor), edge));
    out.chestFloor = Math.min(out.chestFloor, Math.max(ratio(chest, floor), edge));
    out.chestDeltaE = Math.min(out.chestDeltaE, deltaE(chest, floor));
    // 길이 벽 칸보다 어두우면 1 아래가 되어 한도에서 걸린다
    const path = (luminance(floor) + 0.05) / (luminance(wallCell) + 0.05);
    out.floorOverWall = Math.min(out.floorOverWall, path);
    // 길 가장자리 선은 윤곽선과 같은 색이라 같은 `ink`; 선과 벽 칸의 비가 더 크면 그쪽으로 센다
    const line = roadEdge ? (luminance(ink) + 0.05) / (luminance(wallCell) + 0.05) : 0;
    out.pathOverWall = Math.min(out.pathOverWall, Math.max(path, line));
  }
  return out;
}

/** 한도를 넘지 못한 항목 이름들. */
export function violations(m: Measure, limits: Thresholds = LIMITS): string[] {
  const out: string[] = [];
  if (m.heroFloor < limits.objectRatio) out.push(`주인공/바닥 ${m.heroFloor.toFixed(2)} < ${limits.objectRatio}`);
  if (m.exitFloor < limits.objectRatio) out.push(`출구/바닥 ${m.exitFloor.toFixed(2)} < ${limits.objectRatio}`);
  if (m.chestFloor < limits.objectRatio) out.push(`상자/바닥 ${m.chestFloor.toFixed(2)} < ${limits.objectRatio}`);
  if (m.chestDeltaE < limits.chestDeltaE) out.push(`상자-바닥 ΔE ${m.chestDeltaE.toFixed(1)} < ${limits.chestDeltaE}`);
  if (m.pathOverWall < limits.pathOverWall) out.push(`길/벽 ${m.pathOverWall.toFixed(2)} < ${limits.pathOverWall}`);
  if (m.floorOverWall < limits.floorOverWall) out.push(`길 바닥/벽 ${m.floorOverWall.toFixed(2)} < ${limits.floorOverWall}`);
  return out;
}
