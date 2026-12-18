package kr.sandcorp.dungeon;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * 단계에 적힌 움직이는 것들(몬스터·문·함정). 모두 「지나간 턴 수 t」의 함수라서 상태를 따로 들지 않는다.
 * t = 0 은 모험가가 아직 한 번도 행동하지 않은 처음 모습이다.
 */
public final class World {
    public record Monster(String id, List<Pos> path, boolean loop, String kind) {
        public Pos at(int t) {
            int n = path.size();
            if (n == 1) return path.get(0);
            if (loop) return path.get(t % n);
            int period = 2 * (n - 1);
            int k = t % period;
            return path.get(k < n ? k : period - k);
        }
    }

    /** 주기마다 phase 턴만큼 앞서 시작해 `on` 턴 동안 켜지고(열리고) `off` 턴 동안 꺼진다(닫힌다). */
    public record Cycle(String id, Pos pos, int on, int off, int phase) {
        public boolean isOn(int t) {
            int period = on + off;
            return Math.floorMod(t + phase, period) < on;
        }
    }

    public static final World EMPTY = new World(List.of(), List.of(), List.of());

    public final List<Monster> monsters;
    /** on = 열림 */
    public final List<Cycle> doors;
    /** on = 켜짐(밟으면 실패) */
    public final List<Cycle> traps;

    private World(List<Monster> monsters, List<Cycle> doors, List<Cycle> traps) {
        this.monsters = monsters;
        this.doors = doors;
        this.traps = traps;
    }

    /** t 턴이 지난 시점에 pos 에 닫힌 문이 있나. */
    public boolean isClosedDoor(Pos p, int t) {
        for (Cycle d : doors) if (d.pos().equals(p) && !d.isOn(t)) return true;
        return false;
    }

    @SuppressWarnings("unchecked")
    static World parse(String levelId, Map<String, Object> m, java.util.function.Predicate<Pos> walls) {
        List<Monster> monsters = new ArrayList<>();
        List<Cycle> doors = new ArrayList<>();
        List<Cycle> traps = new ArrayList<>();
        if (m.get("monsters") instanceof List<?> list) {
            int k = 0;
            for (Object o : list) {
                Map<String, Object> e = (Map<String, Object>) o;
                String id = id(e, "m", ++k);
                List<Pos> path = new ArrayList<>();
                if (!(e.get("path") instanceof List<?> cells) || cells.isEmpty())
                    throw new IllegalArgumentException(levelId + ": 몬스터 " + id + " 에 path 가 없다");
                for (Object c : cells) path.add(pos(levelId, id, c, walls));
                boolean loop = "loop".equals(e.get("mode"));
                if (e.get("mode") != null && !loop && !"pingpong".equals(e.get("mode")))
                    throw new IllegalArgumentException(levelId + ": 몬스터 " + id + " mode 는 loop 또는 pingpong");
                for (int i = 1; i < path.size(); i++) adjacent(levelId, id, path.get(i - 1), path.get(i));
                if (loop && path.size() > 2) adjacent(levelId, id, path.get(path.size() - 1), path.get(0));
                monsters.add(new Monster(id, List.copyOf(path), loop,
                        e.get("kind") instanceof String kd && !kd.isEmpty() ? kd : "monster"));
            }
        }
        cycles(levelId, m, "doors", "d", "open", "closed", walls, doors);
        cycles(levelId, m, "traps", "t", "on", "off", walls, traps);
        if (monsters.isEmpty() && doors.isEmpty() && traps.isEmpty()) return EMPTY;
        return new World(List.copyOf(monsters), List.copyOf(doors), List.copyOf(traps));
    }

    @SuppressWarnings("unchecked")
    private static void cycles(String levelId, Map<String, Object> m, String key, String prefix, String onKey,
                               String offKey, java.util.function.Predicate<Pos> walls, List<Cycle> out) {
        if (!(m.get(key) instanceof List<?> list)) return;
        int k = 0;
        for (Object o : list) {
            Map<String, Object> e = (Map<String, Object>) o;
            String id = id(e, prefix, ++k);
            Pos p = pos(levelId, id, java.util.Arrays.asList(e.get("x"), e.get("y")), walls);
            int on = whole(levelId, id, e, onKey, 1);
            int off = whole(levelId, id, e, offKey, 1);
            int phase = e.get("phase") instanceof Long n ? n.intValue() : 0;
            out.add(new Cycle(id, p, on, off, phase));
        }
    }

    private static int whole(String levelId, String id, Map<String, Object> e, String key, int min) {
        if (!(e.get(key) instanceof Long n) || n < min)
            throw new IllegalArgumentException(levelId + ": " + id + " 의 " + key + " 는 " + min + " 이상의 정수");
        return n.intValue();
    }

    private static String id(Map<String, Object> e, String prefix, int k) {
        return e.get("id") instanceof String s && !s.isEmpty() ? s : prefix + k;
    }

    private static Pos pos(String levelId, String id, Object cell, java.util.function.Predicate<Pos> walls) {
        if (!(cell instanceof List<?> xy) || xy.size() != 2 || !(xy.get(0) instanceof Long x) || !(xy.get(1) instanceof Long y))
            throw new IllegalArgumentException(levelId + ": " + id + " 의 칸은 [x, y] 형식");
        Pos p = new Pos(x.intValue(), y.intValue());
        if (walls.test(p)) throw new IllegalArgumentException(levelId + ": " + id + " 가 벽이나 지도 밖 " + x + "," + y + " 에 있다");
        return p;
    }

    private static void adjacent(String levelId, String id, Pos a, Pos b) {
        if (Math.abs(a.x() - b.x()) + Math.abs(a.y() - b.y()) != 1)
            throw new IllegalArgumentException(levelId + ": 몬스터 " + id + " 순찰 길이 이어지지 않는다: " + a + " → " + b);
    }
}
