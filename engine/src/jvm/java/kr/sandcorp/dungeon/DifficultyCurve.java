package kr.sandcorp.dungeon;

import java.util.ArrayList;
import java.util.List;

/**
 * 난이도 점수와 곡선 규칙. 오르는 것은 점수(모범 풀이 턴·갈림·개념 수)이고, 판 크기·방 수는 줄어도 된다.
 * 단계 번호 n 의 층은 (n−1)/20+1, 층 안 자리는 (n−1)%20+1 이다. 20 번째 자리는 보스방.
 */
public final class DifficultyCurve {
    public static final int LEVELS_PER_FLOOR = 20;

    private static final double W_TURNS = 0.45;
    private static final double W_FORKS = 0.30;
    private static final double W_CONCEPTS = 0.25;
    private static final int TURNS_CAP = 120;
    private static final int FORKS_CAP = 10;
    private static final int CONCEPTS_CAP = 9;

    private DifficultyCurve() {}

    /** 0–100. 각 항은 상한에서 자른다. */
    public static double score(int turns, int forks, int concepts) {
        double t = Math.min(1.0, Math.log1p(turns) / Math.log1p(TURNS_CAP));
        double f = Math.min(1.0, (double) forks / FORKS_CAP);
        double c = Math.min(1.0, (double) concepts / CONCEPTS_CAP);
        return 100 * (W_TURNS * t + W_FORKS * f + W_CONCEPTS * c);
    }

    public static int floorOf(int number) {
        return (number - 1) / LEVELS_PER_FLOOR + 1;
    }

    public static int slotOf(int number) {
        return (number - 1) % LEVELS_PER_FLOOR + 1;
    }

    /**
     * 한 단계의 점수.
     *
     * @param number     단계 번호(1부터)
     * @param score      난이도 점수
     * @param newConcept 처음 나오는 개념을 쓰는 단계면 true — 판정에서 뺀다
     */
    public record Entry(int number, double score, boolean newConcept) {}

    /**
     * 어긋난 곳을 사람이 읽는 줄로 돌려준다(빈 목록 = 통과). 항목은 단계 번호 순이어야 하고 층마다 20개씩 온전해야 한다.
     * <ul>
     * <li>층 안 1→19: 앞선 최댓값보다 {@code wiggle} 넘게 떨어지지 않고, 4구간(1–5·6–10·11–15·16–19) 평균이 오른다.</li>
     * <li>20(보스방): 같은 층 1→19 의 최대보다 높다.</li>
     * <li>층 평균(20개 전부의 평균)은 층마다 오른다.</li>
     * </ul>
     * 새 개념이 처음 나오는 단계({@link Entry#newConcept})는 앞 두 규칙에서 뺀다(구간 평균·최댓값·판정 모두).
     */
    public static List<String> check(List<Entry> entries, double wiggle) {
        if (entries.isEmpty() || entries.size() % LEVELS_PER_FLOOR != 0) {
            throw new IllegalArgumentException("단계 수가 층(20)의 배수가 아니다: " + entries.size());
        }
        List<String> bad = new ArrayList<>();
        int floors = entries.size() / LEVELS_PER_FLOOR;
        double[] mean = new double[floors];
        for (int f = 0; f < floors; f++) {
            List<Entry> floor = entries.subList(f * LEVELS_PER_FLOOR, (f + 1) * LEVELS_PER_FLOOR);
            double sum = 0;
            for (Entry e : floor) sum += e.score();
            mean[f] = sum / LEVELS_PER_FLOOR;

            double runMax = Double.NEGATIVE_INFINITY;
            for (int i = 0; i < LEVELS_PER_FLOOR - 1; i++) {
                Entry e = floor.get(i);
                if (e.newConcept()) continue;
                if (e.score() < runMax - wiggle) {
                    bad.add(String.format("%d층 %d단계(#%d) %.0f 점이 앞선 최댓값 %.0f 에서 %.0f 넘게 떨어졌다",
                            f + 1, i + 1, e.number(), e.score(), runMax, wiggle));
                }
                runMax = Math.max(runMax, e.score());
            }
            Entry boss = floor.get(LEVELS_PER_FLOOR - 1);
            if (!boss.newConcept() && !(boss.score() > runMax)) {
                bad.add(String.format("%d층 보스방(#%d) %.0f 점이 층 최대 %.0f 보다 높지 않다", f + 1, boss.number(), boss.score(), runMax));
            }
            double[] q = new double[4];
            int[][] span = {{0, 5}, {5, 10}, {10, 15}, {15, 19}};
            boolean complete = true;
            for (int k = 0; k < 4; k++) {
                double s = 0;
                int n = 0;
                for (int i = span[k][0]; i < span[k][1]; i++) {
                    if (floor.get(i).newConcept()) continue;
                    s += floor.get(i).score();
                    n++;
                }
                if (n == 0) complete = false;
                q[k] = n == 0 ? 0 : s / n;
            }
            if (complete) {
                for (int k = 0; k < 3; k++) {
                    if (!(q[k] < q[k + 1])) {
                        bad.add(String.format("%d층 구간 평균이 오르지 않는다 [%.0f, %.0f, %.0f, %.0f]", f + 1, q[0], q[1], q[2], q[3]));
                        break;
                    }
                }
            }
        }
        for (int f = 0; f + 1 < floors; f++) {
            if (!(mean[f] < mean[f + 1])) {
                bad.add(String.format("층 평균 %d층 %.1f 이 %d층 %.1f 이상이다", f + 1, mean[f], f + 2, mean[f + 1]));
            }
        }
        return bad;
    }
}
