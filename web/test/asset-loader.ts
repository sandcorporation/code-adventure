import { readFile } from "node:fs/promises";
import { loadAssets } from "../src/assets.ts";
import { regionAssetIds } from "../src/regions.ts";

const ASSETS = new URL("../public/assets/", import.meta.url);

/** glb 에서 이미지(질감)만 뺀다 — node 에는 이미지 디코더가 없고, 방향 시험에는 질감이 필요 없다. */
function withoutTextures(glb: Buffer): Buffer {
  const jsonLen = glb.readUInt32LE(12);
  const json = JSON.parse(glb.subarray(20, 20 + jsonLen).toString("utf8"));
  const bin = glb.subarray(20 + jsonLen + 8);
  delete json.images;
  delete json.textures;
  delete json.samplers;
  for (const m of json.materials ?? []) {
    delete m.pbrMetallicRoughness?.baseColorTexture;
    delete m.normalTexture;
    delete m.emissiveTexture;
  }
  const js = Buffer.from(JSON.stringify(json).padEnd(Math.ceil(JSON.stringify(json).length / 4) * 4, " "));
  const out = Buffer.alloc(12 + 8 + js.length + 8 + bin.length);
  out.writeUInt32LE(0x46546c67, 0);
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(js.length, 12);
  out.writeUInt32LE(0x4e4f534a, 16);
  js.copy(out, 20);
  out.writeUInt32LE(bin.length, 20 + js.length);
  out.writeUInt32LE(0x004e4942, 24 + js.length);
  bin.copy(out, 28 + js.length);
  return out;
}

export async function loadTestAssets(): Promise<void> {
  // three 의 FileLoader 가 받는 진행률 이벤트(브라우저에만 있다)
  (globalThis as { ProgressEvent?: unknown }).ProgressEvent ??= class extends Event {
    constructor(type: string, init?: object) {
      super(type);
      Object.assign(this, init);
    }
  };
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const file = new URL(url.pathname.replace(/^\/assets\//, ""), ASSETS);
    const bytes = await readFile(file);
    return new Response(url.pathname.endsWith(".glb") ? withoutTextures(bytes) : bytes);
  }) as typeof fetch;
  await loadAssets("http://test/assets/", regionAssetIds());
  globalThis.fetch = realFetch;
}
