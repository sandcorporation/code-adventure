"""세계 변형 만들기 도우미(손으로 지도를 그리다 틀리지 않게).

복도 하나로 이어진 단계(갈림길 없음)는 걸음 수 목록으로 지도를 그린다:

    from variants import Corridor, put
    c = Corridor("E", [3, 2, 3], "RL")            # 방향 E 로 3칸 → 오른쪽 → 2칸 → 왼쪽 → 3칸 (S 가 0번 칸, 끝이 E)
    v = c.variant("긴 복도", T=4, traps=[(2, 2, 2, 0)], doors=[(5, 3, 1, 0)], turn_limit=30)
    put(41, [v1, v2], start_code=None, solution=None)

- `T` 는 S 부터 센 칸 번호(0 = S, 음수면 끝(E)에서 거꾸로: -1 = E 바로 앞 칸).
- `traps=[(칸, on, off, phase)]` · `doors=[(칸, open, closed, phase)]` 는 복도 칸 번호로 자리를 준다.
- `c.xy(i)` 는 칸 i 의 지도 좌표(몬스터 길 등을 손으로 적을 때).
- 갈림길이 있거나 손으로 그린 지도는 `raw_variant(name, rows, **칸)` 으로 만든다.

`put` 은 levels/level-NNN.json 에 variants 를 쓴다(칸 순서·들여쓰기는 그대로). 쓰고 나서 `scripts/variants/check.sh NNN`.
"""
import json
import os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
VEC = {"N": (0, -1), "E": (1, 0), "S": (0, 1), "W": (-1, 0)}
ORDER = "NESW"


def _turn(d, t):
    i = ORDER.index(d)
    return ORDER[(i + (1 if t == "R" else -1)) % 4]


class Corridor:
    def __init__(self, direction, lens, turns):
        assert len(turns) == len(lens) - 1, "turns 는 lens 보다 하나 적다"
        self.dir = direction
        cells = [(0, 0)]
        d = direction
        for k, n in enumerate(lens):
            for _ in range(n):
                x, y = cells[-1]
                cells.append((x + VEC[d][0], y + VEC[d][1]))
            if k < len(turns):
                d = _turn(d, turns[k])
        assert len(set(cells)) == len(cells), "복도가 제 몸에 닿는다"
        self.minx = min(x for x, _ in cells) - 1
        self.miny = min(y for _, y in cells) - 1
        self.cells = cells
        self.w = max(x for x, _ in cells) - self.minx + 2
        self.h = max(y for _, y in cells) - self.miny + 2

    def xy(self, i):
        if i < 0:
            i += len(self.cells)
        x, y = self.cells[i]
        return x - self.minx, y - self.miny

    def rows(self, T=None):
        g = [["#"] * self.w for _ in range(self.h)]
        for x, y in self.cells:
            g[y - self.miny][x - self.minx] = "."
        sx, sy = self.xy(0)
        g[sy][sx] = "S"
        ex, ey = self.xy(-1)
        g[ey][ex] = "E"
        if T is not None:
            tx, ty = self.xy(T)
            assert g[ty][tx] == ".", "T 가 S·E 칸에 놓였다"
            g[ty][tx] = "T"
        return ["".join(r) for r in g]

    def variant(self, name, T=None, traps=None, doors=None, monsters=None, turn_limit=None, hero_dir="same"):
        v = {"name": name, "map": self.rows(T)}
        if hero_dir == "same":
            hero_dir = self.dir
        v["heroDir"] = hero_dir
        if turn_limit is not None:
            v["turnLimit"] = turn_limit
        if monsters is not None:
            v["monsters"] = monsters
        if doors is not None:
            v["doors"] = [
                {"id": f"d{k + 1}", "x": self.xy(i)[0], "y": self.xy(i)[1], "open": o, "closed": c, "phase": p}
                for k, (i, o, c, p) in enumerate(doors)
            ]
        if traps is not None:
            v["traps"] = [
                {"id": f"t{k + 1}", "x": self.xy(i)[0], "y": self.xy(i)[1], "on": o, "off": f, "phase": p}
                for k, (i, o, f, p) in enumerate(traps)
            ]
        return v


def raw_variant(name, rows, **extra):
    w = len(rows[0])
    assert all(len(r) == w for r in rows), f"{name}: 줄 길이가 다르다"
    for key, n in (("S", 1), ("E", 1), ("T", 1)):
        assert sum(r.count(key) for r in rows) == n, f"{name}: {key} 가 하나여야 한다"
    v = {"name": name, "map": list(rows)}
    v.update(extra)
    return v


def path(n):
    return os.path.join(ROOT, "levels", f"level-{n:03d}.json")


def load(n):
    with open(path(n), encoding="utf-8") as f:
        return json.load(f)


def put(n, variants, start_code=None, solution=None, naive=None, **fields):
    """variants 를 `map` 바로 뒤에 둔다. start_code·solution·naive 를 주면 같이 바꾼다. fields 는 단계 칸(stars 등)을 덮어쓴다."""
    d = load(n)
    out = {}
    for k, v in d.items():
        if k == "variants":
            continue
        out[k] = v
        if k == "map":
            out["variants"] = variants
    if start_code is not None:
        out["startCode"] = start_code
    out.update(fields)
    with open(path(n), "w", encoding="utf-8") as f:
        f.write(json.dumps(out, indent=2, ensure_ascii=False) + "\n")
    for kind, text in (("solution", solution), ("naive", naive)):
        if text is not None:
            p = path(n).replace(".json", f".{kind}.java")
            with open(p, "w", encoding="utf-8") as f:
                f.write(text)
