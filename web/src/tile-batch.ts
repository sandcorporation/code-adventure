import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Model } from "./assets";

/** 합치기 방법. */
export interface BatchOptions {
  /** 어느 쪽에서도 보이지 않는 면을 뺀다: down = 아래를 보는 면(바닥에 붙은 쪽), side = 옆을 보는 면(이웃 칸이 가리는 쪽). */
  cull?: { down?: boolean; side?: boolean };
  /** 이 칸 수로 합쳤을 때 삼각형 총수 상한. 넘으면 모양을 거칠게 줄인다(작게 보일 때 안 보이는 결만 깎는다). 없으면 줄이지 않는다. */
  triangleBudget?: number;
  /** 같은 합치기 안의 이웃 칸이 마주 닿은 쪽의 옆면을 뺀다(반투명한 벽 속에 이웃 칸의 옆면이 비쳐 격자 줄이 보이는 것을 막는다). */
  hideShared?: boolean;
}

/** 합친 메시에서 칸 하나가 차지하는 삼각형 범위. 칸 사이 삼각형 수가 같으면 나눗셈 한 번이면 칸을 찾는다. */
export interface TileBatch {
  /** 합친 메시를 담은 그룹. 장면에 넣는 것은 이것이다. */
  model: Model;
  /** 합친 메시들(모형의 메시마다 하나). */
  meshes: THREE.Mesh[];
  /** 칸마다 삼각형 수(메시 순서대로). 이웃을 뺀 칸이 없는, 홀로 선 칸 기준이다. */
  trianglesPerCell: number[];
  /** 합친 메시 전체의 삼각형 수. */
  triangleCount: number;
  /** 메시의 삼각형 번호 → 그 삼각형이 속한 칸. */
  cellOfFace(mesh: THREE.Mesh, face: number): { x: number; y: number } | null;
}

/** 이 정밀도(칸 단위 격자)로 줄여 본다: 앞쪽일수록 곱다. 모두 0.5 의 약수라 칸 가장자리(±0.5)가 격자 위에 놓여 이웃 칸과 틈이 안 난다. */
const GRIDS = [1 / 32, 1 / 16, 1 / 12, 1 / 8, 1 / 6, 1 / 4, 1 / 3, 1 / 2];

/**
 * 같은 모형이 놓이는 칸을 한 메시로 합친다(칸마다 메시를 따로 그리면 draw call 이 칸 수만큼 든다).
 * 모형의 메시마다 칸 수만큼 복제한 형상을 한 형상으로 이어, 재질은 모형 것을 그대로 쓴다 — 테마 색을 칠하는 일은 모형의
 * `paint` 가 같은 재질에 하므로 합쳐도 그대로 먹는다. `template` 은 장면에 넣지 않는 견본 모형이다.
 */
export function batchTiles(template: Model, cells: readonly { x: number; y: number }[], options: BatchOptions = {}): TileBatch {
  template.object.position.set(0, 0, 0);
  template.object.updateMatrixWorld(true);
  const group = new THREE.Group();
  const meshes: THREE.Mesh[] = [];
  const spans: { mesh: THREE.Mesh; starts: number[] }[] = [];
  const trianglesPerCell: number[] = [];

  // 칸마다 가려진 옆(동·서·남·북 4비트): 이웃 칸이 같은 합치기 안에 있는 쪽.
  const at = new Set(cells.map((c) => `${c.x},${c.y}`));
  const masks = cells.map((c) =>
    options.hideShared ? (at.has(`${c.x + 1},${c.y}`) ? 1 : 0) | (at.has(`${c.x - 1},${c.y}`) ? 2 : 0) | (at.has(`${c.x},${c.y + 1}`) ? 4 : 0) | (at.has(`${c.x},${c.y - 1}`) ? 8 : 0) : 0,
  );

  // 모형 메시 전체의 삼각형 수로 예산을 나눈다(문짝처럼 메시가 여럿인 모형도 같은 비율로 줄인다).
  const sources: THREE.Mesh[] = [];
  template.object.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) sources.push(o as THREE.Mesh);
  });
  const prepared = sources.map((src) => prepare(src, options.cull ?? {}));
  /** (메시, 가려진 옆, 격자) 마다 한 번만 만든다. */
  const shapes = new Map<string, THREE.BufferGeometry>();
  const shapeOf = (i: number, mask: number, grid: number): THREE.BufferGeometry => {
    const key = `${i}|${mask}|${grid}`;
    let g = shapes.get(key);
    if (!g) {
      const open = mask ? hideSides(prepared[i], mask) : prepared[i];
      g = grid ? simplify(open, grid) : open;
      shapes.set(key, g);
    }
    return g;
  };
  const totalAt = (grid: number) => masks.reduce((n, m) => n + prepared.reduce((k, _p, i) => k + triangles(shapeOf(i, m, grid)), 0), 0);
  const budget = options.triangleBudget;
  let grid = 0;
  if (budget !== undefined && cells.length && totalAt(0) > budget) {
    // 예산 안에 드는 가장 고운 격자를 찾는다. 어느 것도 못 들면 삼각형이 가장 적은 것을 쓴다.
    let fewest = Infinity;
    for (const g of GRIDS) {
      const total = totalAt(g);
      if (total <= budget) {
        grid = g;
        break;
      }
      if (total < fewest) {
        fewest = total;
        grid = g;
      }
    }
  }

  let all = 0;
  prepared.forEach((_base, i) => {
    if (!cells.length) return;
    const src = sources[i];
    const parts = cells.map((c, k) => shapeOf(i, masks[k], grid).clone().translate(c.x, 0, c.y));
    const starts: number[] = [];
    let n = 0;
    parts.forEach((g) => {
      starts.push(n);
      n += triangles(g);
    });
    const merged = mergeGeometries(parts);
    parts.forEach((g) => g.dispose());
    if (!merged) return;
    const mesh = new THREE.Mesh(merged, src.material);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.renderOrder = src.renderOrder;
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
    meshes.push(mesh);
    all += n;
    spans.push({ mesh, starts });
    trianglesPerCell.push(triangles(shapeOf(i, 0, grid)));
  });
  const model = Object.create(template) as Model;
  model.object = group;
  return {
    model,
    meshes,
    trianglesPerCell,
    triangleCount: all,
    cellOfFace(mesh, face) {
      const span = spans.find((s) => s.mesh === mesh);
      if (!span) return null;
      // starts 는 오름차순: face 이하인 마지막 칸
      let lo = 0;
      let hi = span.starts.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (span.starts[mid] <= face) lo = mid;
        else hi = mid - 1;
      }
      return cells[lo] ?? null;
    },
  };
}

function triangles(g: THREE.BufferGeometry): number {
  return (g.index ? g.index.count : g.attributes.position.count) / 3;
}

/** 견본 메시를 모형 좌표(칸 한가운데 원점)로 옮기고 안 보이는 면을 뺀 복사본. */
function prepare(src: THREE.Mesh, cull: NonNullable<BatchOptions["cull"]>): THREE.BufferGeometry {
  const g = src.geometry.clone();
  g.applyMatrix4(src.matrixWorld);
  const index = g.index;
  const pos = g.attributes.position;
  if (!index || (!cull.down && !cull.side)) return g;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  const keep: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    a.fromBufferAttribute(pos, index.getX(i));
    b.fromBufferAttribute(pos, index.getX(i + 1));
    c.fromBufferAttribute(pos, index.getX(i + 2));
    n.crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
    const down = n.y < -0.7;
    const side = Math.abs(n.y) <= 0.7;
    if ((cull.down && down) || (cull.side && side)) continue;
    keep.push(index.getX(i), index.getX(i + 1), index.getX(i + 2));
  }
  g.setIndex(keep);
  return g;
}

/** 이웃 칸이 가린 쪽(동 1·서 2·남 4·북 8)을 보는 옆면을 뺀 복사본. */
function hideSides(src: THREE.BufferGeometry, mask: number): THREE.BufferGeometry {
  const index = src.index;
  if (!index) return src;
  const pos = src.attributes.position;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  const keep: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    a.fromBufferAttribute(pos, index.getX(i));
    b.fromBufferAttribute(pos, index.getX(i + 1));
    c.fromBufferAttribute(pos, index.getX(i + 2));
    n.crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
    const side = n.x > 0.7 ? 1 : n.x < -0.7 ? 2 : n.z > 0.7 ? 4 : n.z < -0.7 ? 8 : 0;
    if (side & mask) continue;
    keep.push(index.getX(i), index.getX(i + 1), index.getX(i + 2));
  }
  const g = src.clone();
  g.setIndex(keep);
  return g;
}

/**
 * 꼭짓점 묶기: 위치를 `grid` 격자점에 올려 같은 점에 든 꼭짓점을 하나로 모으고, 삼각형이 찌그러져 사라지면 버린다.
 * 위치는 격자점 하나(모서리에서 이어진 면이 서로 벌어지지 않는다), 법선·질감 좌표는 (격자점, 법선 방향, 질감 좌표)마다 하나다.
 */
function simplify(src: THREE.BufferGeometry, grid: number): THREE.BufferGeometry {
  const index = src.index!;
  const pos = src.attributes.position;
  const nor = src.attributes.normal;
  const uv = src.attributes.uv;
  const snap = (v: number) => Math.round(v / grid);
  const cellKey = (i: number) => `${snap(pos.getX(i))},${snap(pos.getY(i))},${snap(pos.getZ(i))}`;

  // 2) 꼭짓점 묶음: (위치 묶음, 법선 방향, 질감 좌표)
  const ids = new Map<string, number>();
  const outPos: number[] = [];
  const outNor: number[] = [];
  const outUv: number[] = [];
  const nsum: number[] = [];
  const remap = new Int32Array(pos.count).fill(-1);
  const dir = (i: number) => `${Math.round(nor.getX(i) * 2)},${Math.round(nor.getY(i) * 2)},${Math.round(nor.getZ(i) * 2)}`;
  const vertexOf = (i: number): number => {
    if (remap[i] >= 0) return remap[i];
    const ck = cellKey(i);
    const key = `${ck}|${dir(i)}|${uv.getX(i).toFixed(3)},${uv.getY(i).toFixed(3)}`;
    let id = ids.get(key);
    if (id === undefined) {
      id = ids.size;
      ids.set(key, id);
      outPos.push(snap(pos.getX(i)) * grid, snap(pos.getY(i)) * grid, snap(pos.getZ(i)) * grid);
      nsum.push(0, 0, 0);
      outUv.push(uv.getX(i), uv.getY(i));
    }
    nsum[id * 3] += nor.getX(i);
    nsum[id * 3 + 1] += nor.getY(i);
    nsum[id * 3 + 2] += nor.getZ(i);
    remap[i] = id;
    return id;
  };
  const tris: number[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < index.count; i += 3) {
    const a = vertexOf(index.getX(i));
    const b = vertexOf(index.getX(i + 1));
    const c = vertexOf(index.getX(i + 2));
    // 위치 묶음이 둘 이상 같으면 찌그러진 삼각형이다
    const pa = cellKey(index.getX(i));
    const pb = cellKey(index.getX(i + 1));
    const pc = cellKey(index.getX(i + 2));
    if (pa === pb || pb === pc || pa === pc) continue;
    const dup = [a, b, c].sort((x, y) => x - y).join(",");
    if (seen.has(dup)) continue;
    seen.add(dup);
    tris.push(a, b, c);
  }
  for (let i = 0; i < nsum.length; i += 3) {
    const l = Math.hypot(nsum[i], nsum[i + 1], nsum[i + 2]) || 1;
    outNor.push(nsum[i] / l, nsum[i + 1] / l, nsum[i + 2] / l);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(outPos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(outNor, 3));
  out.setAttribute("uv", new THREE.Float32BufferAttribute(outUv, 2));
  out.setIndex(tris);
  return out;
}
