// 측정용 판: 방·갈림·막다른 길이 섞인 cols×rows 판(열린 칸 절반쯤)과, 시작→출구 걸음이 정확히 turns 인 Trace 를 만든다.
// 몬스터 4·문 2·함정 1 이 있다. 단계 파일(levels/)에는 넣지 않고 측정기가 개발 서버 응답을 바꿔 끼운다.

/** @returns {{ level: object, trace: object, map: string[] }} */
export function makeBoard(cols, rows, turns, seed = 7) {
  const W = cols, H = rows, T = turns;
  let s = seed;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const gw = (W - 1) / 2, gh = (H - 1) / 2;
  const g = Array.from({ length: H }, () => Array(W).fill("#"));
  const key = (x, y) => y * W + x;
  // 미로(DFS 트리)
  const parent = new Map(), order = [];
  const seen = new Set([key(0, 0)]);
  const stack = [[0, 0]];
  g[1][1] = ".";
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [cx + dx, cy + dy]).filter(([x, y]) => x >= 0 && y >= 0 && x < gw && y < gh && !seen.has(key(x, y)));
    if (!nb.length) { stack.pop(); continue; }
    const [nx, ny] = nb[Math.floor(rnd() * nb.length)];
    seen.add(key(nx, ny));
    g[ny * 2 + 1][nx * 2 + 1] = ".";
    g[cy + ny + 1][cx + nx + 1] = ".";
    parent.set(key(nx, ny), [cx, cy]);
    stack.push([nx, ny]);
  }
  // 방: 3×3 몇 개를 판다(미로 칸 사이 벽을 터서)
  const rooms = Math.max(2, Math.round((gw * gh) / 14));
  for (let i = 0; i < rooms; i++) {
    const rx = 1 + Math.floor(rnd() * (W - 5)), ry = 1 + Math.floor(rnd() * (H - 5));
    for (let y = ry; y < ry + 3; y++) for (let x = rx; x < rx + 3; x++) g[y][x] = ".";
  }
  // 열린 칸 비율을 절반쯤으로 맞춘다(모자라면 벽 몇 개를 더 튼다)
  const openCount = () => g.flat().filter((c) => c === ".").length;
  while (openCount() < W * H * 0.5) {
    const x = 1 + Math.floor(rnd() * (W - 2)), y = 1 + Math.floor(rnd() * (H - 2));
    if (g[y][x] === "#" && ((x % 2 === 0) !== (y % 2 === 0))) g[y][x] = ".";
  }
  // 그리드 길: 격자 BFS 로 시작(1,1)에서 걸음 수가 정확히 T 인 칸을 출구로 고른다(열린 칸 전체에서).
  const dist = new Map([[key(1, 1), 0]]), prev = new Map();
  const q = [[1, 1]];
  while (q.length) {
    const [x, y] = q.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (g[ny]?.[nx] === "." && !dist.has(key(nx, ny))) { dist.set(key(nx, ny), dist.get(key(x, y)) + 1); prev.set(key(nx, ny), [x, y]); q.push([nx, ny]); }
    }
  }
  let best = null;
  for (const [k, d] of dist) if (d === T) { best = k; break; }
  if (best === null) { // 못 찾으면 가장 가까운 거리
    let bd = -1; for (const [k, d] of dist) if (d > bd) { bd = d; best = k; }
  }
  const path = [[best % W, Math.floor(best / W)]];
  while (prev.has(key(...path[0]))) path.unshift(prev.get(key(...path[0])));
  const [ex, ey] = path[path.length - 1];
  g[1][1] = "S"; g[ey][ex] = "E";
  const map = g.map((r) => r.join(""));
  const dirOf = (a, b) => (b[0] > a[0] ? "E" : b[0] < a[0] ? "W" : b[1] > a[1] ? "S" : "N");
  // 개체: 길 밖 열린 칸에 몬스터 4, 길 위에 문 2, 길 위 함정 1
  const onPath = new Set(path.map((p) => key(...p)));
  const free = []; g.forEach((r, y) => r.forEach((c, x) => { if (c === "." && !onPath.has(key(x, y))) free.push([x, y]); }));
  const monsters = []; for (let i = 0; i < 4 && free.length; i++) { const [x, y] = free.splice(Math.floor(rnd() * free.length), 1)[0]; monsters.push({ id: `m${i + 1}`, ...(i % 2 ? { kind: "bat" } : {}), path: [[x, y]], x, y }); }
  const L = path.length - 1;
  const doorAt = [Math.floor(L / 3), Math.floor((2 * L) / 3)];
  const doors = doorAt.map((k, i) => ({ id: `d${i + 1}`, x: path[k][0], y: path[k][1], open: 2, closed: 3, phase: 0 }));
  const trapK = Math.floor(L / 2);
  const traps = [{ id: "t1", x: path[trapK][0], y: path[trapK][1], on: 1, off: 2, phase: 0 }];
  const level = {
    schema: 1, id: "level-100", title: "측정", map, heroDir: dirOf(path[0], path[1]), turnLimit: T + 20,
    monsters: monsters.map(({ x, y, ...m }) => m), doors, traps, api: ["hero.step"],
  };
  const tturns = [];
  let prevDir = level.heroDir;
  const pad = Math.max(0, T - L);
  const RING = ["E", "S", "W", "N"];
  for (let i = 0; i < pad; i++) { // 모자란 턴은 제자리 돌기로 채운다(시작 칸)
    const to = RING[(RING.indexOf(prevDir) + 1) % 4];
    tturns.push({ n: i + 1, line: 6, action: "turn", hero: { x: path[0][0], y: path[0][1], dir: to }, changes: [{ type: "turn", fromDir: prevDir, toDir: to }] });
    prevDir = to;
  }
  for (let n = 1; n < path.length; n++) {
    const a = path[n - 1], b = path[n], dir = dirOf(a, b);
    const changes = [{ type: "move", from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } }];
    if (dir !== prevDir) changes.unshift({ type: "turn", fromDir: prevDir, toDir: dir });
    prevDir = dir;
    doors.forEach((d) => { if (path[n][0] === d.x && path[n][1] === d.y) changes.push({ type: "door", id: d.id, state: "open", to: { x: d.x, y: d.y } }); });
    tturns.push({ n: n + pad, line: 6, action: "step", hero: { x: b[0], y: b[1], dir }, changes });
  }
  const trace = {
    schema: 1, level: "level-100",
    initial: { monsters: monsters.map((m) => ({ id: m.id, x: m.x, y: m.y })), doors: doors.map((d) => ({ id: d.id, x: d.x, y: d.y, state: "closed" })), traps: traps.map((t) => ({ id: t.id, x: t.x, y: t.y, state: "on" })) },
    turns: tturns, end: { reason: "escaped", turns: tturns.length, message: null }, stars: { escape: "earned", treasure: "pending", code: "pending" }, missed: {},
  };

  return { level, trace, map };
}

/**
 * 장식 막힘 칸 `P` 를 n 개 심은 지도(엔진에는 벽이라 길·Trace 는 그대로). 길 한 칸과만 맞닿은 안쪽 벽 칸을 고르게 건너뛰며 고른다.
 * @param {string[]} map @param {number} n
 */
export function withDecor(map, n) {
  const open = (x, y) => map[y]?.[x] !== undefined && map[y][x] !== "#" && map[y][x] !== "P";
  const cand = [];
  for (let y = 1; y < map.length - 1; y++) for (let x = 1; x < map[0].length - 1; x++) {
    if (map[y][x] !== "#") continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => open(x + dx, y + dy)).length === 1) cand.push([x, y]);
  }
  const rows = map.map((r) => r.split(""));
  const step = Math.max(1, Math.floor(cand.length / Math.max(1, n)));
  for (let i = 0, k = 0; i < cand.length && k < n; i += step, k++) rows[cand[i][1]][cand[i][0]] = "P";
  return rows.map((r) => r.join(""));
}
