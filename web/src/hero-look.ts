import * as THREE from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { optionOf, SLOT_IDS, type Look, type SlotId } from "./look.ts";

/**
 * 주인공 모형에 고른 모양(투구·망토)을 입힌다. 모형이 원래 가진 투구·망토는 장비를 골랐을 때만 감추고,
 * 장비 모형(assets.yaml 의 gear 종류)은 주인공과 같은 뼈대 이름에 묶어 같은 동작을 따라가게 한다.
 * 색 칸은 여기서 다루지 않는다(주인공 몸 재질의 칠이라 모형을 만드는 쪽이 한다).
 */

/** 모형이 원래 가진 부품 중 칸에 해당하는 것(이름에 helmet·cape 가 든 메시). */
const OWN_PARTS: Partial<Record<SlotId, RegExp>> = { helmet: /helmet/i, cape: /cape/i };

/** 장비로 붙인 메시를 알아보는 표식(색 칠에서 뺀다). */
export const GEAR_FLAG = "gear";

export function applyLook(root: THREE.Object3D, look: Look, gear: (assetId: string) => GLTF | undefined): void {
  const bones = new Map<string, THREE.Object3D>();
  let host: THREE.Object3D | null = null;
  root.traverse((o) => {
    if ((o as THREE.Bone).isBone) bones.set(o.name, o);
    if (!host && (o as THREE.SkinnedMesh).isSkinnedMesh) host = o.parent;
  });
  for (const id of SLOT_IDS) {
    const asset = optionOf(id, look[id])?.asset;
    if (!asset) continue;
    const model = gear(asset);
    if (!model || !host) continue; // 장비를 못 받았으면 원래 부품 그대로 둔다
    if (!attach(host, bones, model)) continue;
    const own = OWN_PARTS[id];
    if (own) root.traverse((o) => { if ((o as THREE.Mesh).isMesh && !o.userData[GEAR_FLAG] && own.test(o.name)) o.visible = false; });
  }
}

/** 장비 모형의 메시를 주인공 뼈대에 묶어 `host` 에 붙인다. 뼈대 이름이 하나라도 안 맞으면 붙이지 않고 false. */
function attach(host: THREE.Object3D, bones: Map<string, THREE.Object3D>, model: GLTF): boolean {
  const copy = cloneSkinned(model.scene);
  const meshes: THREE.SkinnedMesh[] = [];
  copy.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh);
  });
  const ready = meshes.map((m) => m.skeleton.bones.map((b) => bones.get(b.name)));
  if (meshes.length === 0 || ready.some((list) => list.some((b) => !b))) return false;
  meshes.forEach((m, i) => {
    const skeleton = new THREE.Skeleton(ready[i] as THREE.Object3D[] as THREE.Bone[], m.skeleton.boneInverses);
    const bindMatrix = m.bindMatrix.clone();
    m.removeFromParent();
    m.material = Array.isArray(m.material) ? m.material.map((x) => x.clone()) : m.material.clone();
    m.castShadow = false;
    m.receiveShadow = false;
    m.frustumCulled = false;
    m.userData[GEAR_FLAG] = true;
    host.add(m);
    m.bind(skeleton, bindMatrix);
  });
  return true;
}
