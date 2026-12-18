import sys, json
sys.path.insert(0, '/tmp/code-adventure-maps')
from mapmetrics import *
from collections import deque
from sim import optimal
import importlib, drafts
from score import score

CUM = [0, 1, 3, 4, 5, 6, 7, 9, 10, 11]
OWN = [0, 1, 2, 1, 1, 1, 1, 2, 1, 1]


def est_concepts(ch, pos):
    if ch == 1:
        return 0
    prev = CUM[ch - 2]
    return min(CUM[ch - 1], round(OWN[ch - 1] + prev * (0.35 + 0.55 * (pos - 1) / 19)))


for d in drafts.D:
    lv = d['level']
    m = metrics(lv['map'])
    f = choices(lv["map"])
    opt, acts = optimal(lv, limit=300)
    d.update(m=m, fork=f, opt=opt, acts=acts)
    extra = 0
    if d['ch'] in (7, 8):          # 보물 자리가 판마다 달라 모범 풀이가 곁길·곁방을 모두 다녀온다
        op = open_cells(lv['map'])
        _, main = forks(lv['map'])
        dist = {c: 0 for c in main}
        q = deque(main)
        while q:
            c = q.popleft()
            for dx, dy in N4:
                n = (c[0] + dx, c[1] + dy)
                if n in op and n not in dist:
                    dist[n] = dist[c] + 1
                    q.append(n)
        for comp in components(op - main):
            extra += 2 * max(dist.get(c, 0) for c in comp)
    d['extra'] = extra
    d['turns'] = None if opt is None else round((opt + extra) * 1.12)
    d['nconc'] = est_concepts(d['ch'], d['pos'])
    d['score'] = None if opt is None else score(d['turns'], f, d['nconc'])
    print(f"== {d['ch']}층 {d['pos']}단계 {d['title']}  {m['w']}×{m['h']} 방{m['rooms']} 갈림{f} 막다른{m['dead']} 최소턴 {opt} 점수 {d['score'] and round(d['score'])}")
    print('\n'.join(lv['map']))

from targets import target, ramp

if __name__ == "__main__":
    print()
    for d in drafts.D:
        t = target(d['ch'], d['pos']); rt, rf = ramp(d['ch'], d['pos'])
        print(f"{d['ch']:>2}층 {d['pos']:>2} 점수 {round(d['score'] or 0):>4} 목표 {t:5.1f} 차 {round((d['score'] or 0)-t):>4} | 턴 {d['turns']} (목표 {rt:.0f}) 갈림 {d['fork']} (목표 {rf:.0f}) | {d['m']['w']}×{d['m']['h']} 방{d['m']['rooms']} {d['title']}")
