import sys, json
sys.path.insert(0, 'PYLIB'); sys.path.insert(0, '/tmp/code-adventure-maps')
import matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib import font_manager as fm
fm.fontManager.addfont('/home/sandring/.local/share/fonts/NotoSansKR.ttf')
plt.rcParams['font.family'] = 'Noto Sans KR'
rows = json.load(open('current_scores.json'))
cm = plt.get_cmap('viridis')
fig, axes = plt.subplots(1, 2, figsize=(17, 6.2), gridspec_kw={'width_ratios': [2.2, 1]})
ax = axes[0]
for ch in range(1, 11):
    r = [x for x in rows if x['ch'] == ch]
    ax.plot([x['pos'] for x in r], [x['score'] for x in r], color=cm((ch - 1) / 9), lw=1.6, marker='o', ms=3, label=f'{ch}층 (평균 {sum(x["score"] for x in r)/20:.0f})')
ax.set_xlabel('층 안 단계 (20 = 보스방)'); ax.set_ylabel('난이도 점수 (0–100)')
ax.set_title('지금 200단계의 난이도 점수 — 층마다 선 하나'); ax.set_xticks(range(1, 21)); ax.grid(alpha=.25)
ax.legend(ncol=2, fontsize=9, loc='upper left')
ax2 = axes[1]
means = [sum(x['score'] for x in rows if x['ch'] == c) / 20 for c in range(1, 11)]
ax2.bar(range(1, 11), means, color=[cm((c - 1) / 9) for c in range(1, 11)])
for c, m in enumerate(means, 1):
    ax2.text(c, m + 0.8, f'{m:.0f}', ha='center', fontsize=9)
    if c > 1 and m <= means[c - 2]:
        ax2.text(c, 3, '↓', ha='center', color='white', fontsize=14, fontweight='bold')
ax2.set_xticks(range(1, 11)); ax2.set_xlabel('층'); ax2.set_ylabel('층 평균'); ax2.set_title('층 평균 (내려갈수록 올라야 한다)'); ax2.grid(alpha=.25, axis='y')
fig.text(0.01, 0.01, '점수 = 100 × (0.45·턴 + 0.30·갈림 + 0.25·개념), 각 항 0–1 로 눌러 담음 — 모범 풀이 턴 수·정답 길 곁가지 수·모범 풀이가 쓰는 개념 수', fontsize=8.5, color='#444')
fig.tight_layout(rect=(0, 0.03, 1, 1))
fig.savefig('current-200-difficulty.png', dpi=130)
