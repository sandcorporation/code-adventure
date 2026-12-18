// 코드 도형 생성기: 팩에 없는 것(박쥐 등)과 「생성기만 갈아 끼우기」용. 모형은 처음부터 +X 를 본다.
import { Document } from '@gltf-transform/core';

const quat = (axis, a) => {
  const s = Math.sin(a / 2);
  return axis === 'x' ? [s, 0, 0, Math.cos(a / 2)] : axis === 'y' ? [0, s, 0, Math.cos(a / 2)] : [0, 0, s, Math.cos(a / 2)];
};

function boxData(sx, sy, sz) {
  const x = sx / 2, y = sy / 2, z = sz / 2;
  const faces = [
    [[1, 0, 0], [[x, -y, -z], [x, y, -z], [x, y, z], [x, -y, z]]],
    [[-1, 0, 0], [[-x, -y, z], [-x, y, z], [-x, y, -z], [-x, -y, -z]]],
    [[0, 1, 0], [[-x, y, -z], [-x, y, z], [x, y, z], [x, y, -z]]],
    [[0, -1, 0], [[-x, -y, z], [-x, -y, -z], [x, -y, -z], [x, -y, z]]],
    [[0, 0, 1], [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]]],
    [[0, 0, -1], [[x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z]]],
  ];
  const pos = [], nor = [], idx = [];
  faces.forEach(([n, vs], f) => {
    vs.forEach((v) => { pos.push(...v); nor.push(...n); });
    idx.push(f * 4, f * 4 + 1, f * 4 + 2, f * 4, f * 4 + 2, f * 4 + 3);
  });
  return { pos, nor, idx };
}

// 양면 삼각형 판(날개). 앞뒤 면을 둘 다 넣는다.
function planeData(points) {
  const [a, b, c] = points;
  const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]);
  const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
  const l = Math.hypot(...n) || 1;
  const nn = n.map((v) => v / l);
  return { pos: [...a, ...b, ...c, ...a, ...c, ...b], nor: [...nn, ...nn, ...nn, ...nn.map((v) => -v), ...nn.map((v) => -v), ...nn.map((v) => -v)], idx: [0, 1, 2, 3, 4, 5] };
}

class Builder {
  constructor() {
    this.doc = new Document();
    this.buffer = this.doc.createBuffer();
    this.scene = this.doc.createScene('scene');
    this.materials = new Map();
  }
  material(color) {
    const key = color.join(',');
    if (!this.materials.has(key)) this.materials.set(key, this.doc.createMaterial(`shape-${this.materials.size}`).setBaseColorFactor([...color, 1]).setMetallicFactor(0).setRoughnessFactor(0.9).setDoubleSided(true));
    return this.materials.get(key);
  }
  mesh(name, data, color) {
    const acc = (type, arr, Arr) => this.doc.createAccessor().setType(type).setArray(new Arr(arr)).setBuffer(this.buffer);
    const prim = this.doc.createPrimitive()
      .setAttribute('POSITION', acc('VEC3', data.pos, Float32Array))
      .setAttribute('NORMAL', acc('VEC3', data.nor, Float32Array))
      .setIndices(acc('SCALAR', data.idx, Uint16Array))
      .setMaterial(this.material(color));
    return this.doc.createMesh(name).addPrimitive(prim);
  }
  node(name, parent, { t, r, mesh } = {}) {
    const n = this.doc.createNode(name);
    if (t) n.setTranslation(t);
    if (r) n.setRotation(r);
    if (mesh) n.setMesh(mesh);
    (parent ? parent.addChild(n) : this.scene.addChild(n));
    return n;
  }
  /** tracks: [{node, path: 'rotation'|'translation', times, values}] */
  anim(name, tracks) {
    const a = this.doc.createAnimation(name);
    const acc = (type, arr) => this.doc.createAccessor().setType(type).setArray(new Float32Array(arr)).setBuffer(this.buffer);
    for (const t of tracks) {
      const s = this.doc.createAnimationSampler().setInput(acc('SCALAR', t.times)).setOutput(acc(t.path === 'rotation' ? 'VEC4' : 'VEC3', t.values.flat())).setInterpolation('LINEAR');
      a.addSampler(s);
      a.addChannel(this.doc.createAnimationChannel().setTargetNode(t.node).setTargetPath(t.path).setSampler(s));
    }
    return a;
  }
}

const swing = (node, axis, amp, times) => ({ node, path: 'rotation', times, values: times.map((_, i) => quat(axis, [0, amp, 0, -amp, 0][i % 5])) });
const still = (node, times, rest) => ({ node, path: 'rotation', times, values: times.map(() => rest) });
const lunge = (node, base, dx) => ({ node, path: 'translation', times: [0, 0.2, 0.5], values: [base, [base[0] + dx, base[1], base[2]], base] });

const PRESETS = {
  bat(b) {
    const body = b.node('body', null, { t: [0, 0.4, 0], mesh: b.mesh('bat-body', boxData(0.22, 0.26, 0.2), [0.25, 0.22, 0.3]) });
    b.node('head', body, { t: [0.16, 0.1, 0], mesh: b.mesh('bat-head', boxData(0.16, 0.16, 0.16), [0.3, 0.26, 0.34]) });
    for (const side of [-1, 1]) {
      b.node(`ear${side}`, body, { t: [0.18, 0.24, 0.05 * side], mesh: b.mesh('bat-ear', planeData([[0, 0, 0], [0.04, 0.12, 0.02 * side], [-0.04, 0.12, 0.02 * side]]), [0.2, 0.18, 0.24]) });
    }
    const wings = [-1, 1].map((side) => b.node(`wing${side}`, body, { t: [0, 0.05, 0.1 * side], mesh: b.mesh('bat-wing', planeData(side > 0 ? [[0.12, 0, 0], [-0.14, 0, 0], [-0.05, 0, 0.5]] : [[-0.14, 0, 0], [0.12, 0, 0], [-0.05, 0, -0.5]]), [0.18, 0.15, 0.22]) }));
    const t = [0, 0.15, 0.3, 0.45, 0.6];
    const flap = (amp, ts) => wings.map((w, i) => ({ node: w, path: 'rotation', times: ts, values: ts.map((_, k) => quat('x', (i === 0 ? -1 : 1) * [0, amp, 0, -amp, 0][k % 5])) }));
    b.anim('idle', flap(0.35, t.map((v) => v * 2)));
    b.anim('walk', flap(0.6, t));
    b.anim('attack', [...flap(0.7, [0, 0.1, 0.2, 0.3, 0.5]), lunge(body, [0, 0.4, 0], 0.25)]);
    b.anim('hit', [still(body, [0, 0.1, 0.2, 0.3], quat('z', 0.4)), ...flap(0.2, [0, 0.1, 0.2, 0.3, 0.4])]);
  },
  humanoid(b, color = [0.7, 0.7, 0.65]) {
    const root = b.node('body', null, { t: [0, 0.5, 0], mesh: b.mesh('torso', boxData(0.3, 0.5, 0.45), color) });
    b.node('head', root, { t: [0, 0.42, 0], mesh: b.mesh('head', boxData(0.3, 0.3, 0.3), color) });
    const limb = (name, t, size) => b.node(name, root, { t, mesh: b.mesh(name, boxData(...size), color) });
    const arms = [limb('armL', [0, 0.1, -0.3], [0.14, 0.45, 0.14]), limb('armR', [0, 0.1, 0.3], [0.14, 0.45, 0.14])];
    const legs = [limb('legL', [0, -0.45, -0.12], [0.16, 0.45, 0.16]), limb('legR', [0, -0.45, 0.12], [0.16, 0.45, 0.16])];
    const t = [0, 0.25, 0.5, 0.75, 1];
    const walk = [...arms, ...legs].map((n, i) => swing(n, 'z', i % 3 === 0 ? 0.6 : -0.6, t));
    b.anim('idle', [lunge(root, [0, 0.5, 0], 0), ...arms.map((n) => still(n, [0, 1], quat('z', 0)))]);
    b.anim('walk', walk);
    b.anim('attack', [swing(arms[1], 'z', 1.2, [0, 0.1, 0.2, 0.3, 0.4]), lunge(root, [0, 0.5, 0], 0.2)]);
    b.anim('hit', [still(root, [0, 0.1, 0.2, 0.3], quat('z', -0.3))]);
  },
  block(b, color = [0.55, 0.5, 0.5]) {
    b.node('block', null, { t: [0, 0.25, 0], mesh: b.mesh('block', boxData(1, 0.5, 1), color) });
  },
};

export const shape = {
  facing: '+X',
  async generate(entry) {
    const g = entry.generator;
    const preset = PRESETS[g.preset];
    if (!preset) throw new Error(`${entry.id}: 모르는 도형 preset ${g.preset}`);
    const b = new Builder();
    preset(b, g.color);
    return b.doc;
  },
};
