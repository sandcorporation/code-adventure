import * as THREE from "three";
import type { Palette } from "./theme";

/**
 * 에셋 ID → 모형. 게임 코드는 ID 만 쓰고, 어떤 모형을 줄지는 이 파일 한 곳에서 고른다.
 * 지금은 모두 코드로 만든 도형이다(뒤에 3D 에셋 파일로 갈아 끼운다).
 */
export type AssetId = "floor" | "floor-alt" | "wall" | "exit" | "hero";

/** 벽은 늘 반투명이다 — 벽 뒤의 물건이 보여야 한다. */
export const WALL_OPACITY = 0.32;

export interface Model {
  object: THREE.Object3D;
  /** 테마가 바뀔 때 색만 다시 칠한다. */
  paint(p: Palette): void;
}

function mat(opts: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ flatShading: true, ...opts });
}

const BUILDERS: Record<AssetId, () => Model> = {
  floor: () => floorTile("floor"),
  "floor-alt": () => floorTile("floor2"),
  wall: () => {
    const m = mat({ transparent: true, opacity: WALL_OPACITY, depthWrite: false });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m);
    mesh.position.y = 0.5;
    mesh.castShadow = false;
    return { object: mesh, paint: (p) => m.color.set(p.wall) };
  },
  exit: () => {
    const m = mat();
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.04, 16), m);
    mesh.position.y = 0.03;
    return { object: mesh, paint: (p) => m.color.set(p.acc) };
  },
  hero: () => {
    const g = new THREE.Group();
    const bodyM = mat();
    const headM = mat();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.5, 8), bodyM);
    body.position.y = 0.3;
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.19, 0), headM);
    head.position.y = 0.72;
    // 앞(+x)을 알리는 코
    const noseM = mat();
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.08), noseM);
    nose.position.set(0.22, 0.72, 0);
    g.add(body, head, nose);
    return {
      object: g,
      paint: (p) => {
        bodyM.color.set(p.hero);
        headM.color.set(p.surface);
        noseM.color.set(p.acc);
      },
    };
  },
};

function floorTile(token: "floor" | "floor2"): Model {
  const m = mat();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 0.12, 1), m);
  mesh.position.y = -0.06;
  return { object: mesh, paint: (p) => m.color.set(p[token]) };
}

export function createModel(id: AssetId): Model {
  return BUILDERS[id]();
}
