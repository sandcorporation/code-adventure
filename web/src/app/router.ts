import { isSceneId, type SceneId } from "./story.ts";

// 화면 주소. 서버 설정 없이 쓰려고 해시를 쓴다: #/ · #/map/2 · #/level/level-007 · #/login · #/class/3 · #/story/intro · #/story/2 · #/story/end · #/look · #/dex
export type Route =
  | { name: "start" }
  | { name: "map"; chapter?: number }
  | { name: "level"; id: string }
  | { name: "login" }
  | { name: "class"; id?: number }
  | { name: "story"; scene: SceneId }
  | { name: "look" }
  | { name: "dex" };

export function routeHref(r: Route): string {
  if (r.name === "map") return r.chapter ? `#/map/${r.chapter}` : "#/map";
  if (r.name === "level") return `#/level/${encodeURIComponent(r.id)}`;
  if (r.name === "login") return "#/login";
  if (r.name === "look") return "#/look";
  if (r.name === "dex") return "#/dex";
  if (r.name === "story") return `#/story/${r.scene}`;
  if (r.name === "class") return r.id ? `#/class/${r.id}` : "#/class";
  return "#/";
}

export function sameRoute(a: Route, b: Route): boolean {
  return routeHref(a) === routeHref(b);
}

/** 주소 → 화면. 해시가 없으면 옛 주소 `?level=<id>` 도 읽는다. */
export function parseRoute(hash: string, search = ""): Route {
  const parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  if (parts[0] === "map") {
    const c = Number(parts[1]);
    return Number.isInteger(c) && c >= 1 ? { name: "map", chapter: c } : { name: "map" };
  }
  if (parts[0] === "login") return { name: "login" };
  if (parts[0] === "look") return { name: "look" };
  if (parts[0] === "dex") return { name: "dex" };
  if (parts[0] === "story") {
    const scene = parts[1] === "intro" || parts[1] === "end" ? parts[1] : Number(parts[1]);
    return isSceneId(scene) ? { name: "story", scene } : { name: "start" };
  }
  if (parts[0] === "class") {
    const id = Number(parts[1]);
    return Number.isInteger(id) && id >= 1 ? { name: "class", id } : { name: "class" };
  }
  if (parts[0] === "level" && parts[1]) return { name: "level", id: decodeURIComponent(parts[1]) };
  if (parts.length === 0) {
    const id = new URLSearchParams(search).get("level");
    if (id) return { name: "level", id };
  }
  return { name: "start" };
}
