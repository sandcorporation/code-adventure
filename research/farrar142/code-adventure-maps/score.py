import math
W = dict(t=0.45, f=0.30, c=0.25)
T_CAP, F_CAP, C_CAP = 120, 10, 9
WIGGLE = 6


def score(turns, fork, nconc):
    t = min(1.0, math.log1p(turns) / math.log1p(T_CAP))
    f = min(1.0, fork / F_CAP)
    c = min(1.0, nconc / C_CAP)
    return 100 * (W["t"] * t + W["f"] * f + W["c"] * c)


def check_curve(scores):
    """scores: 층마다 [1..20 단계 점수] 리스트의 리스트(10개). 어긋난 곳 목록을 돌려준다(빈 목록 = 통과)."""
    bad = []
    for c, s in enumerate(scores, 1):
        run_max = -1e9
        for i in range(19):                      # 1..19: 이전 최댓값보다 WIGGLE 넘게 떨어지면 안 된다
            if s[i] < run_max - WIGGLE:
                bad.append(f"{c}층 {i+1}단계 {s[i]:.0f} < 앞선 최댓값 {run_max:.0f} - {WIGGLE}")
            run_max = max(run_max, s[i])
        if not s[19] > max(s[:19]):
            bad.append(f"{c}층 보스방 {s[19]:.0f} 가 층 최대가 아니다")
        q = [sum(s[a:b]) / (b - a) for a, b in ((0, 5), (5, 10), (10, 15), (15, 19))]
        if not all(q[i] < q[i + 1] for i in range(3)):
            bad.append(f"{c}층 구간 평균이 오르지 않는다 {[round(x) for x in q]}")
    means = [sum(s) / 20 for s in scores]
    for i in range(9):
        if not means[i] < means[i + 1]:
            bad.append(f"층 평균 {i+1}층 {means[i]:.1f} ≥ {i+2}층 {means[i+1]:.1f}")
    return bad
