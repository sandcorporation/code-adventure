import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Palette } from "./theme";

/**
 * 주인공·상자·출구의 윤곽선(뒤집은 껍질): 바닥이 밝은 판에서도 이 셋이 3:1 로 또렷하게 한다(#116).
 * 대상 몸의 색은 바꾸지 않고(칠한 색 그대로) 밝은 윤곽선으로 둘러 바닥에서 떼어 놓는다.
 */

/** 윤곽선 두께(칸 단위, 세계 크기). 칸 하나가 화면에서 보통 40~80px 이라 1.5~3px 이다. */
export const OUTLINE_WIDTH = 0.035;

/**
 * 윤곽선 색: 테마의 `outline` 토큰(밝은 색). 판의 바닥은 질감·빛을 거치면 상대 휘도 0.03~0.3 의 중간 이하로 보여서
 * (test/contrast.ts 가 장소·테마마다 잰다) 밝은 줄이 가장 크게 벌어진다.
 */
export function inkFor(p: Palette): string {
  return p.outline;
}

/**
 * 껍질 꼭짓점 셰이더: 부풀리는 방향은 몸과 같이 스킨된 법선이어야 한다. `normal` 속성은 뼈대가 움직이기 전(기본 자세)의 법선이라
 * 걷기·돌기 동안 그대로 쓰면 껍질이 몸을 따라가지 못하고 옛 방향으로 부푼다(#129). MeshBasicMaterial 은 환경맵이 없으면
 * `skinnormal_vertex` 를 넣지 않으므로 같은 식을 여기서 직접 적용한다.
 */
export function outlineVertex(vertexShader: string): string {
  return vertexShader
    .replace("void main() {", "uniform float outlineWidth;\nvoid main() {")
    .replace(
      "#include <skinning_vertex>",
      `#include <skinning_vertex>
  vec3 outlineNormal = normal;
  #ifdef USE_SKINNING
    mat4 outlineSkin = skinWeight.x * boneMatX + skinWeight.y * boneMatY + skinWeight.z * boneMatZ + skinWeight.w * boneMatW;
    outlineSkin = bindMatrixInverse * outlineSkin * bindMatrix;
    outlineNormal = ( outlineSkin * vec4( normal, 0.0 ) ).xyz;
  #endif
  transformed += normalize( outlineNormal ) * outlineWidth;`,
    );
}

const hulls = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

/** 모서리마다 법선이 갈라진 도형은 껍질을 부풀리면 틈이 벌어진다: 위치가 같은 점을 합쳐 매끈한 법선을 다시 구한다. */
function smoothHull(g: THREE.BufferGeometry): THREE.BufferGeometry {
  let h = hulls.get(g);
  if (h) return h;
  // 에셋 파일의 속성은 섞어 짠(interleaved) 것일 수 있어 복사본을 새로 만든다. 법선·질감 좌표는 합치기를 막으니 뺀다.
  const c = new THREE.BufferGeometry();
  for (const name of ["position", "skinIndex", "skinWeight"]) {
    const a = g.getAttribute(name);
    if (!a) continue;
    const copy = new THREE.BufferAttribute(new (a.array.constructor as new (n: number) => Float32Array)(a.count * a.itemSize), a.itemSize);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) copy.setComponent(i, k, a.getComponent(i, k));
    c.setAttribute(name, copy);
  }
  if (g.index) c.setIndex(g.index.clone());
  h = mergeVertices(c, 1e-4);
  h.computeVertexNormals();
  hulls.set(g, h);
  return h;
}

/**
 * `root` 아래 모든 껍질 도형에 윤곽선 도형을 붙이고, 색을 바꾸는 함수를 돌려준다.
 * `worldWidth` 는 세계 크기이고, 도형 안쪽 크기로는 도형이 받은 배율로 나눠 맞춘다. 붙인 도형은 `userData.outline` 이 true 다.
 */
export function addOutline(root: THREE.Object3D, worldWidth = OUTLINE_WIDTH): { setColor(hex: string): void; color(): string } {
  root.updateMatrixWorld(true);
  const material = new THREE.MeshBasicMaterial({ side: THREE.BackSide });
  const width = { value: worldWidth };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.outlineWidth = width;
    shader.vertexShader = outlineVertex(shader.vertexShader);
  };
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && !m.userData.outline) meshes.push(m);
  });
  const scale = new THREE.Vector3();
  const sizes: number[] = [];
  for (const mesh of meshes) {
    const geometry = smoothHull(mesh.geometry);
    const skinned = (mesh as THREE.SkinnedMesh).isSkinnedMesh ? (mesh as THREE.SkinnedMesh) : null;
    const hull: THREE.Mesh = skinned ? new THREE.SkinnedMesh(geometry, material) : new THREE.Mesh(geometry, material);
    if (skinned) (hull as THREE.SkinnedMesh).bind(skinned.skeleton, skinned.bindMatrix);
    hull.userData.outline = true;
    hull.castShadow = false;
    hull.receiveShadow = false;
    hull.frustumCulled = mesh.frustumCulled;
    mesh.getWorldScale(scale);
    sizes.push((scale.x + scale.y + scale.z) / 3 || 1);
    mesh.parent?.add(hull);
    hull.position.copy(mesh.position);
    hull.quaternion.copy(mesh.quaternion);
    hull.scale.copy(mesh.scale);
  }
  // 도형마다 배율이 다를 수 있으나(한 모형 안에서는 같다) 하나의 값으로 맞춘다
  width.value = worldWidth / (sizes.length ? sizes.reduce((a, b) => a + b, 0) / sizes.length : 1);
  return {
    setColor: (hex) => material.color.set(hex),
    color: () => material.color.getHexString(),
  };
}
