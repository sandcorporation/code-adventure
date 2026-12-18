"""층마다 설계 목표(모범 풀이 턴·갈림): 층 안 1→19 는 곧게 오르고 20(보스방)은 따로. 지도 문법 표의 '난이도 칸'."""
import sys
sys.path.insert(0, '/tmp/code-adventure-maps')
from score import score

CUM = [0, 1, 3, 4, 5, 6, 7, 9, 10, 11]
OWN = [0, 1, 2, 1, 1, 1, 1, 2, 1, 1]
# 층: (턴 1단계, 턴 19단계, 턴 보스), (갈림 1단계, 갈림 19단계, 갈림 보스)
RAMP = {
    1: ((8, 28, 36), (0, 2, 3)),
    2: ((14, 38, 58), (0, 3, 4)),
    3: ((18, 30, 44), (2, 4, 6)),
    4: ((28, 44, 70), (1, 4, 6)),
    5: ((24, 40, 60), (1, 4, 6)),
    6: ((24, 44, 62), (1, 4, 6)),
    7: ((24, 62, 112), (1, 5, 8)),
    8: ((52, 78, 100), (2, 5, 8)),
    9: ((36, 62, 84), (3, 6, 9)),
    10: ((36, 56, 72), (3, 7, 10)),
}


def est_concepts(ch, pos):
    if ch == 1:
        return 0
    prev = CUM[ch - 2]
    return min(CUM[ch - 1], round(OWN[ch - 1] + prev * (0.35 + 0.55 * (pos - 1) / 19)))


def ramp(ch, pos):
    (t1, t19, tb), (f1, f19, fb) = RAMP[ch]
    if pos == 20:
        return tb, fb
    k = (pos - 1) / 18
    return t1 + (t19 - t1) * k, f1 + (f19 - f1) * k


def target(ch, pos):
    t, f = ramp(ch, pos)
    return score(t, f, est_concepts(ch, pos))


if __name__ == "__main__":
    from score import check_curve
    sc = [[target(c, p) for p in range(1, 21)] for c in range(1, 11)]
    for c, s in enumerate(sc, 1):
        print(c, round(sum(s) / 20, 1), [round(x) for x in s])
    print(check_curve(sc))
