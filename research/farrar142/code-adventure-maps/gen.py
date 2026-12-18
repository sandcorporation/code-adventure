"""지도 초안 생성 도구: 복도·방을 칸에 파는 작은 틀. 초안(drafts.py)이 쓴다."""
DIRV = {"N": (0, -1), "E": (1, 0), "S": (0, 1), "W": (-1, 0)}


class G:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.g = [["#"] * w for _ in range(h)]
        self.monsters, self.doors, self.traps = [], [], []
        self.heroDir = "E"

    def carve(self, x, y, cmds):
        """x,y 에서 시작해 'E5 S3 W2' 처럼 파고 지나간 칸 목록(시작 포함)을 돌려준다."""
        cells = [(x, y)]
        self.g[y][x] = "."
        for c in cmds.split():
            d, n = c[0], int(c[1:])
            for _ in range(n):
                x, y = x + DIRV[d][0], y + DIRV[d][1]
                assert 0 < x < self.w - 1 and 0 < y < self.h - 1, f"판 밖 {x},{y}"
                self.g[y][x] = "."
                cells.append((x, y))
        return cells

    def rect(self, x, y, w, h):
        for j in range(y, y + h):
            for i in range(x, x + w):
                assert 0 < i < self.w - 1 and 0 < j < self.h - 1, f"판 밖 {i},{j}"
                self.g[j][i] = "."

    def mark(self, x, y, ch):
        assert self.g[y][x] == ".", f"{ch} 가 길이 아닌 곳 {x},{y}"
        self.g[y][x] = ch

    def mon(self, a, b=None, mode="pingpong", loop_cells=None):
        if loop_cells is not None:
            path = [list(c) for c in loop_cells]
            mode = "loop"
        else:
            path = [list(c) for c in line(a, b)]
        self.monsters.append({"path": path, "mode": mode})

    def door(self, x, y, open_, closed, phase=0):
        self.doors.append({"x": x, "y": y, "open": open_, "closed": closed, "phase": phase})

    def trap(self, x, y, on, off, phase=0):
        self.traps.append({"x": x, "y": y, "on": on, "off": off, "phase": phase})

    def level(self, turn_limit=200):
        d = {"map": ["".join(r) for r in self.g], "heroDir": self.heroDir, "turnLimit": turn_limit}
        if self.monsters:
            d["monsters"] = self.monsters
        if self.doors:
            d["doors"] = self.doors
        if self.traps:
            d["traps"] = self.traps
        return d


def line(a, b):
    (x1, y1), (x2, y2) = a, b
    out = [(x1, y1)]
    while (x1, y1) != (x2, y2):
        if x1 != x2:
            x1 += 1 if x2 > x1 else -1
        else:
            y1 += 1 if y2 > y1 else -1
        out.append((x1, y1))
    return out


def ring(x1, y1, x2, y2):
    """직사각형 둘레 칸을 시계 방향으로 한 바퀴(loop 순찰용; 마지막 칸이 처음과 이웃)."""
    cells = [(x, y1) for x in range(x1, x2 + 1)] + [(x2, y) for y in range(y1 + 1, y2 + 1)] \
        + [(x, y2) for x in range(x2 - 1, x1 - 1, -1)] + [(x1, y) for y in range(y2 - 1, y1, -1)]
    return cells
