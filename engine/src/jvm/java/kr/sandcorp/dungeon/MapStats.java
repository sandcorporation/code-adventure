package kr.sandcorp.dungeon;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * 단계 지도 한 장의 모양 수치. 엔진이 벽으로 읽는 칸({@link Level#isWall})을 벽으로 세므로,
 * 장식 막힘 칸이 단계 데이터에 들어와도 벽과 같이 센다. 측정기는 읽기만 한다(엔진 규칙은 바꾸지 않는다).
 *
 * @param width     판 가로 칸
 * @param height    판 세로 칸
 * @param open      열린 칸(벽이 아닌 칸 — 시작·출구·보물 칸 포함)
 * @param rooms     방 수: 3×3 열린 칸이 덮은 칸의 연결 덩어리 수
 * @param forks     갈림 수: 길이 갈라지는 자리의 수(폭 2칸 이상 덩어리는 한 마디로 접는다)
 * @param deadEnds  막다른 칸: 열린 이웃이 하나뿐인 칸(시작·출구 제외)
 * @param path      시작→보물→출구(보물이 없으면 시작→출구) 최단 칸 수. 이어지지 않으면 -1
 */
public record MapStats(int width, int height, int open, int rooms, int forks, int deadEnds, int path) {
    private static final int[][] N4 = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};

    public int area() {
        return width * height;
    }

    public static MapStats of(Level level) {
        int w = level.width;
        int h = level.height;
        Set<Pos> open = new HashSet<>();
        for (int y = 0; y < h; y++) {
            for (int x = 0; x < w; x++) {
                Pos p = new Pos(x, y);
                if (!level.isWall(p)) open.add(p);
            }
        }
        int rooms = components(coveredBy(open, w, h, 3)).size();
        int dead = 0;
        for (Pos c : open) {
            if (degree(open, c) == 1 && !c.equals(level.start) && !c.equals(level.exit)) dead++;
        }
        return new MapStats(w, h, open.size(), rooms, forks(open, w, h, level), dead, path(open, level));
    }

    /** k×k 열린 창이 덮는 칸. */
    private static Set<Pos> coveredBy(Set<Pos> open, int w, int h, int k) {
        Set<Pos> cover = new HashSet<>();
        for (int y = 0; y + k <= h; y++) {
            for (int x = 0; x + k <= w; x++) {
                List<Pos> block = new ArrayList<>();
                boolean all = true;
                for (int j = 0; j < k && all; j++) {
                    for (int i = 0; i < k; i++) {
                        Pos p = new Pos(x + i, y + j);
                        if (!open.contains(p)) {
                            all = false;
                            break;
                        }
                        block.add(p);
                    }
                }
                if (all) cover.addAll(block);
            }
        }
        return cover;
    }

    private static int degree(Set<Pos> open, Pos c) {
        int d = 0;
        for (int[] n : N4) if (open.contains(new Pos(c.x() + n[0], c.y() + n[1]))) d++;
        return d;
    }

    private static List<Set<Pos>> components(Set<Pos> cells) {
        Set<Pos> seen = new HashSet<>();
        List<Set<Pos>> out = new ArrayList<>();
        for (Pos c : cells) {
            if (!seen.add(c)) continue;
            Set<Pos> comp = new HashSet<>();
            Deque<Pos> q = new ArrayDeque<>();
            comp.add(c);
            q.add(c);
            while (!q.isEmpty()) {
                Pos p = q.poll();
                for (int[] n : N4) {
                    Pos m = new Pos(p.x() + n[0], p.y() + n[1]);
                    if (cells.contains(m) && seen.add(m)) {
                        comp.add(m);
                        q.add(m);
                    }
                }
            }
            out.add(comp);
        }
        return out;
    }

    /**
     * 갈림 수 = 길이 갈라지는 자리의 수. 폭 2칸 이상 덩어리(방·넓은 복도)는 한 마디로 접고,
     * 마디가 드나드는 길 수가 둘을 넘는 만큼 + 복도 칸의 열린 이웃이 셋 이상인 만큼(이웃 수 − 2)을 더한다.
     */
    private static int forks(Set<Pos> open, int w, int h, Level level) {
        Set<Pos> wide = coveredBy(open, w, h, 2);
        int total = 0;
        for (Set<Pos> comp : components(wide)) {
            Set<Pos> exits = new HashSet<>();
            for (Pos c : comp) {
                for (int[] n : N4) {
                    Pos m = new Pos(c.x() + n[0], c.y() + n[1]);
                    if (open.contains(m) && !wide.contains(m)) exits.add(m);
                }
            }
            int ends = (comp.contains(level.start) ? 1 : 0) + (comp.contains(level.exit) ? 1 : 0);
            total += Math.max(0, exits.size() + ends - 2);
        }
        for (Pos c : open) {
            if (wide.contains(c)) continue;
            int d = degree(open, c);
            if (d >= 3) total += d - 2;
        }
        return total;
    }

    private static int path(Set<Pos> open, Level level) {
        if (level.treasure != null) {
            int a = bfs(open, level.start, level.treasure);
            int b = bfs(open, level.treasure, level.exit);
            if (a >= 0 && b >= 0) return a + b;
        }
        return bfs(open, level.start, level.exit);
    }

    /** 최단 걸음 수(열린 칸 사이 상하좌우). 이어지지 않으면 -1. */
    private static int bfs(Set<Pos> open, Pos from, Pos to) {
        java.util.Map<Pos, Integer> dist = new java.util.HashMap<>();
        Deque<Pos> q = new ArrayDeque<>();
        dist.put(from, 0);
        q.add(from);
        while (!q.isEmpty()) {
            Pos c = q.poll();
            if (c.equals(to)) return dist.get(c);
            for (int[] n : N4) {
                Pos m = new Pos(c.x() + n[0], c.y() + n[1]);
                if (open.contains(m) && !dist.containsKey(m)) {
                    dist.put(m, dist.get(c) + 1);
                    q.add(m);
                }
            }
        }
        return -1;
    }
}
