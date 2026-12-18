// 화면 주소. 서버 설정 없이 쓰려고 해시를 쓴다: #/ · #/map/2 · #/level/level-007 · #/login
export type Route =
  | { name: "start" }
  | { name: "map"; chapter?: number }
  | { name: "level"; id: string }
  | { name: "login" };

export function routeHref(r: Route): string {
  if (r.name === "map") return r.chapter ? `#/map/${r.chapter}` : "#/map";
  if (r.name === "level") return `#/level/${encodeURIComponent(r.id)}`;
  if (r.name === "login") return "#/login";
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
  if (parts[0] === "level" && parts[1]) return { name: "level", id: decodeURIComponent(parts[1]) };
  if (parts.length === 0) {
    const id = new URLSearchParams(search).get("level");
    if (id) return { name: "level", id };
  }
  return { name: "start" };
}
