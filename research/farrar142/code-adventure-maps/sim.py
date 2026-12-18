"""엔진 규칙(World.java·Simulation.java)을 파이썬으로 옮긴 최소 턴 탐색. 같은 규칙으로 턴마다 상태 집합을 넓혀
(보물을 밟고) 출구에 닿는 가장 이른 턴을 찾는다. 코드 별·학생 코드와 무관한 "지도가 허락하는 최소 턴"이다."""
DIRS = "NESW"
VEC = {"N": (0, -1), "E": (1, 0), "S": (0, 1), "W": (-1, 0)}


def mon_at(m, t):
    p = m["path"]
    n = len(p)
    if n == 1:
        return tuple(p[0])
    if m.get("mode") == "loop":
        return tuple(p[t % n])
    per = 2 * (n - 1)
    k = t % per
    return tuple(p[k if k < n else per - k])


def cyc_on(c, t, on_key, off_key):
    per = c[on_key] + c[off_key]
    return (t + c.get("phase", 0)) % per < c[on_key]


def find(rows, ch):
    for y, r in enumerate(rows):
        x = r.find(ch)
        if x >= 0:
            return (x, y)
    return None


def optimal(lv, limit=None, need_treasure=True):
    """lv: {map, heroDir, monsters, doors, traps, turnLimit}. 돌려주는 값: (최소 턴, 행동 목록) 또는 (None, None)."""
    rows = lv["map"]
    S, E, T = find(rows, "S"), find(rows, "E"), find(rows, "T")
    d0 = lv.get("heroDir", "E")
    mons = lv.get("monsters", [])
    doors = [(tuple([d["x"], d["y"]]), d) for d in lv.get("doors", [])]
    traps = [(tuple([d["x"], d["y"]]), d) for d in lv.get("traps", [])]
    limit = limit or lv.get("turnLimit", 100)

    def wall(p):
        x, y = p
        return y < 0 or y >= len(rows) or x < 0 or x >= len(rows[y]) or rows[y][x] == "#"

    def closed(p, t):
        return any(q == p and not cyc_on(d, t, "open", "closed") for q, d in doors)

    start = (S[0], S[1], d0, T is None or not need_treasure)
    layer = {start: None}
    history = [layer]
    for t in range(limit):
        nxt = {}
        mt0 = [mon_at(m, t) for m in mons]
        mt1 = [mon_at(m, t + 1) for m in mons]
        for st in layer:
            x, y, d, got = st
            for act in ("step", "L", "R", "rest"):
                nx, ny, nd = x, y, d
                if act == "step":
                    tx, ty = x + VEC[d][0], y + VEC[d][1]
                    if not (wall((tx, ty)) or closed((tx, ty), t)):
                        nx, ny = tx, ty
                elif act == "L":
                    nd = DIRS[(DIRS.index(d) - 1) % 4]
                elif act == "R":
                    nd = DIRS[(DIRS.index(d) + 1) % 4]
                pos = (nx, ny)
                bad = False
                for a, b in zip(mt0, mt1):
                    if b == pos or (a == pos and b == (x, y) and pos != (x, y)):
                        bad = True
                for q, dd in doors:
                    if q == pos and not cyc_on(dd, t + 1, "open", "closed"):
                        bad = True
                for q, dd in traps:
                    if q == pos and cyc_on(dd, t + 1, "on", "off"):
                        bad = True
                if bad:
                    continue
                g = got or pos == T
                if pos == E:
                    if g:
                        acts = [act]
                        s = st
                        k = t
                        while k >= 0:
                            prev = history[k][s]
                            if prev is None:
                                break
                            s, a = prev
                            acts.append(a)
                            k -= 1
                        return t + 1, acts[::-1]
                    # 출구에 닿으면 끝난다: 보물 없이는 탈출 별만이므로 이 길은 막는다
                    continue
                ns = (nx, ny, nd, g)
                if ns not in nxt:
                    nxt[ns] = (st, act)
        if not nxt:
            return None, None
        history.append(nxt)
        layer = nxt
    return None, None
