import json, statistics as st, sys
sys.path.insert(0, "/tmp/code-adventure-maps")
from mapmetrics import *

lv = load_levels()
ms = load_measure()
rows = []
for n, d in lv.items():
    if n > 200:
        continue
    m = metrics(d["map"])
    m.update(n=n, ch=(n - 1) // 20 + 1, pos=(n - 1) % 20 + 1, turns=ms[n]["turns"], nconc=len(ms[n]["concepts"]),
             concepts=ms[n]["concepts"], lines=ms[n]["lines"], limit=d.get("turnLimit", 100),
             mon=len(d.get("monsters", [])), door=len(d.get("doors", [])), trap=len(d.get("traps", [])),
             nvar=len(d.get("variants", [])), title=d["title"])
    rows.append(m)
json.dump(rows, open("/tmp/code-adventure-maps/current.json", "w"), ensure_ascii=False)


def avg(xs):
    return sum(xs) / len(xs)


print("층 | 크기(평균 w×h) | 면적 | 열린칸 | 방 | 갈림 | 막다른 | 최단경로 | 턴 | 개념 | 복도칸비율 | 몬 | 문 | 함정")
for ch in range(1, 11):
    r = [x for x in rows if x["ch"] == ch]
    print(f"{ch} | {avg([x['w'] for x in r]):.1f}×{avg([x['h'] for x in r]):.1f} | {avg([x['area'] for x in r]):.0f} | {avg([x['open'] for x in r]):.1f} | "
          f"{avg([x['rooms'] for x in r]):.2f} | {avg([x['junction'] for x in r]):.2f} | {avg([x['dead'] for x in r]):.2f} | {avg([x['path'] for x in r]):.1f} | "
          f"{avg([x['turns'] for x in r]):.1f} | {avg([x['nconc'] for x in r]):.2f} | {avg([x['corr'] for x in r]):.2f} | {avg([x['mon'] for x in r]):.2f} | {avg([x['door'] for x in r]):.2f} | {avg([x['trap'] for x in r]):.2f}")

print("\n전체: 방 0 인 단계", sum(1 for x in rows if x["rooms"] == 0), "/200; 갈림 0", sum(1 for x in rows if x["junction"] == 0),
      "; 갈림 0 이고 막다른 길 0", sum(1 for x in rows if x["junction"] == 0 and x["dead"] == 0))
print("갈림 합", sum(x["junction"] for x in rows), "방 합", sum(x["rooms"] for x in rows))
print("판크기 w 범위", min(x["w"] for x in rows), max(x["w"] for x in rows), "h", min(x["h"] for x in rows), max(x["h"] for x in rows))
print("area 범위", min(x["area"] for x in rows), max(x["area"] for x in rows))
# 모든 지도가 복도 한 줄(경로 그래프, 갈림 0)
import collections
print("openfrac 평균", avg([x["openfrac"] for x in rows]))
print("path==open-? : 열린칸 = 경로길이+1 (한 줄) 인 단계", sum(1 for x in rows if x["open"] <= (x["sE"] or 0) + 1 + 1), "/200")
# 층 안 1->20 추이: 앞5 vs 뒤5 평균
print("\n층 안 추이(1-5 / 6-10 / 11-15 / 16-19 / 20): 턴, 면적, 갈림")
for ch in range(1, 11):
    r = [x for x in rows if x["ch"] == ch]
    seg = lambda a, b, k: avg([x[k] for x in r if a <= x["pos"] <= b])
    print(ch, " 턴 ", [round(seg(a, b, 'turns'), 1) for a, b in ((1, 5), (6, 10), (11, 15), (16, 19), (20, 20))],
          " 면적 ", [round(seg(a, b, 'area')) for a, b in ((1, 5), (6, 10), (11, 15), (16, 19), (20, 20))],
          " 갈림 ", [round(seg(a, b, 'junction'), 1) for a, b in ((1, 5), (6, 10), (11, 15), (16, 19), (20, 20))])
