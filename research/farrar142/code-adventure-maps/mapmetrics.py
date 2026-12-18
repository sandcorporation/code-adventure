"""지도 지표: 판 크기·열린 칸·방·갈림·막다른 길·최단 경로. level-NNN.json 의 map 한 장을 읽어 잰다."""
import json
import os
from collections import deque

ROOT = "/home/sandring/orca/workspaces/code-adventure/code-adventure-maps"
N4 = [(1, 0), (-1, 0), (0, 1), (0, -1)]


def open_cells(rows):
    return {(x, y) for y, r in enumerate(rows) for x, c in enumerate(r) if c != '#'}


def find(rows, ch):
    for y, r in enumerate(rows):
        x = r.find(ch)
        if x >= 0:
            return (x, y)
    return None


def components(cells):
    cells = set(cells)
    seen, out = set(), []
    for c in cells:
        if c in seen:
            continue
        q, comp = deque([c]), {c}
        seen.add(c)
        while q:
            x, y = q.popleft()
            for dx, dy in N4:
                n = (x + dx, y + dy)
                if n in cells and n not in seen:
                    seen.add(n)
                    comp.add(n)
                    q.append(n)
        out.append(comp)
    return out


def bfs(op, a, b):
    if a is None or b is None:
        return None
    d = {a: 0}
    q = deque([a])
    while q:
        c = q.popleft()
        if c == b:
            return d[c]
        for dx, dy in N4:
            n = (c[0] + dx, c[1] + dy)
            if n in op and n not in d:
                d[n] = d[c] + 1
                q.append(n)
    return None


def metrics(rows, extra=None):
    op = open_cells(rows)
    h, w = len(rows), max(len(r) for r in rows)
    # 방 = 3x3 열린 창이 덮는 칸의 연결 덩어리
    cover = set()
    for y in range(h - 2):
        for x in range(w - 2):
            blk = [(x + i, y + j) for i in range(3) for j in range(3)]
            if all(b in op for b in blk):
                cover.update(blk)
    rooms = components(cover)
    deg = {c: sum((c[0] + dx, c[1] + dy) in op for dx, dy in N4) for c in op}
    S, E, T = find(rows, 'S'), find(rows, 'E'), find(rows, 'T')
    # 갈림 = 열린 이웃 3개 이상인 칸. 방 안 칸은 세지 않는다(방은 따로 센다)
    room_cells = set().union(*rooms) if rooms else set()
    junction = [c for c in op if deg[c] >= 3 and c not in room_cells]
    junction_all = [c for c in op if deg[c] >= 3]
    dead = [c for c in op if deg[c] == 1 and c not in (S, E)]
    # 갈림길 분기수 = 이웃이 3개 이상인 칸의 (이웃 수 - 2) 합 (방 바깥)
    branch = sum(deg[c] - 2 for c in junction)
    sT = bfs(op, S, T)
    tE = bfs(op, T, E)
    sE = bfs(op, S, E)
    path = (sT + tE) if (sT is not None and tE is not None) else sE
    corr = sum(1 for c in op if deg[c] == 2) / max(1, len(op))
    return dict(w=w, h=h, area=w * h, open=len(op), rooms=len(rooms), room_cells=len(room_cells),
                junction=len(junction), junction_all=len(junction_all), branch=branch, dead=len(dead),
                path=path, sE=sE, corr=corr, openfrac=len(op) / (w * h))


def load_levels():
    out = {}
    for n in list(range(1, 201)) + list(range(901, 911)):
        f = os.path.join(ROOT, "levels", "level-%03d.json" % n)
        if os.path.exists(f):
            out[n] = json.load(open(f))
    return out


def load_measure():
    m = {}
    for i, line in enumerate(open("/tmp/code-adventure-maps/measure.tsv")):
        if i == 0:
            continue
        p = line.rstrip("\n").split("\t")
        n = int(p[0].split("-")[1])
        m[n] = dict(turns=int(p[1]), concepts=[c for c in p[4].split(",") if c], lines=int(p[5]), naive=int(p[6]))
    return m


def route(op, a, b):
    """a→b 최단 경로 칸 목록(하나)."""
    prev = {a: None}
    q = deque([a])
    while q:
        c = q.popleft()
        if c == b:
            break
        for dx, dy in N4:
            n = (c[0] + dx, c[1] + dy)
            if n in op and n not in prev:
                prev[n] = c
                q.append(n)
    if b not in prev:
        return None
    r = []
    c = b
    while c is not None:
        r.append(c)
        c = prev[c]
    return r[::-1]


def forks(rows):
    """갈림 = 정답 길(S→T→E 최단 경로) 곁가지 덩어리 수: 길을 뺀 열린 칸의 연결 덩어리 가운데 길과 맞닿은 것.
    폭 2 칸 복도가 갈림으로 부풀지 않고, 막다른 가지·되돌아오는 고리·옆방이 각각 하나로 센다."""
    op = open_cells(rows)
    S, E, T = find(rows, 'S'), find(rows, 'E'), find(rows, 'T')
    if T is not None:
        r1, r2 = route(op, S, T), route(op, T, E)
        main = set(r1 or []) | set(r2 or [])
    else:
        main = set(route(op, S, E) or [])
    rest = op - main
    comps = components(rest)
    touching = [c for c in comps if any((x + dx, y + dy) in main for x, y in c for dx, dy in N4)]
    return len(touching), main


def choices(rows):
    """갈림 수(점수용) = 길이 갈라지는 자리의 수. 폭 2칸 이상 덩어리(방·넓은 복도)는 한 마디로 접고,
    마디의 드나드는 길 수가 둘을 넘는 만큼 + 복도 칸의 열린 이웃이 셋 이상인 만큼(이웃 수 − 2)을 더한다."""
    op = open_cells(rows)
    h, w = len(rows), max(len(r) for r in rows)
    S, E = find(rows, 'S'), find(rows, 'E')
    wide = set()
    for y in range(h - 1):
        for x in range(w - 1):
            blk = [(x, y), (x + 1, y), (x, y + 1), (x + 1, y + 1)]
            if all(b in op for b in blk):
                wide.update(blk)
    total = 0
    for comp in components(wide):
        exits = set()
        for (x, y) in comp:
            for dx, dy in N4:
                n = (x + dx, y + dy)
                if n in op and n not in wide:
                    exits.add(n)
        ends = (1 if S in comp else 0) + (1 if E in comp else 0)
        total += max(0, len(exits) + ends - 2)
    for c in op - wide:
        d = sum((c[0] + dx, c[1] + dy) in op for dx, dy in N4)
        if d >= 3:
            total += d - 2
    return total
