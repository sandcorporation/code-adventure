package kr.sandcorp.dungeon;

import java.util.List;
import java.util.Map;

/** 단계 데이터(levels/level-NNN.json)를 읽은 결과. 형식은 docs/level-format.md. */
public final class Level {
    public final String id;
    public final String title;
    public final int width;
    public final int height;
    private final boolean[][] wall; // [y][x]
    public final Pos start;
    public final Dir startDir;
    public final Pos exit;
    public final int turnLimit;
    public final World world;

    private Level(String id, String title, boolean[][] wall, Pos start, Dir startDir, Pos exit, int turnLimit, World world) {
        this.id = id;
        this.title = title;
        this.height = wall.length;
        this.width = wall[0].length;
        this.wall = wall;
        this.start = start;
        this.startDir = startDir;
        this.exit = exit;
        this.turnLimit = turnLimit;
        this.world = world;
    }

    /** 지도 밖은 벽이다. */
    public boolean isWall(Pos p) {
        if (p.x() < 0 || p.y() < 0 || p.y() >= height || p.x() >= width) return true;
        return wall[p.y()][p.x()];
    }

    @SuppressWarnings("unchecked")
    public static Level parse(String json) {
        Object root = Json.parse(json);
        if (!(root instanceof Map)) throw new IllegalArgumentException("단계 데이터는 JSON 객체여야 한다");
        Map<String, Object> m = (Map<String, Object>) root;
        String id = str(m, "id");
        String title = m.get("title") instanceof String t ? t : id;
        Object rawMap = m.get("map");
        if (!(rawMap instanceof List<?> rows) || rows.isEmpty()) throw new IllegalArgumentException(id + ": map 이 없다");
        int w = ((String) rows.get(0)).length();
        boolean[][] wall = new boolean[rows.size()][w];
        Pos start = null;
        Pos exit = null;
        for (int y = 0; y < rows.size(); y++) {
            String row = (String) rows.get(y);
            if (row.length() != w) throw new IllegalArgumentException(id + ": map " + (y + 1) + "번째 줄 길이가 다르다");
            for (int x = 0; x < w; x++) {
                char c = row.charAt(x);
                switch (c) {
                    case '#' -> wall[y][x] = true;
                    case '.' -> { }
                    case 'S' -> start = unique(id, start, new Pos(x, y), "S");
                    case 'E' -> exit = unique(id, exit, new Pos(x, y), "E");
                    default -> throw new IllegalArgumentException(id + ": map 에 알 수 없는 글자 '" + c + "'");
                }
            }
        }
        if (start == null) throw new IllegalArgumentException(id + ": map 에 시작점 S 가 없다");
        if (exit == null) throw new IllegalArgumentException(id + ": map 에 출구 E 가 없다");
        Dir dir = Dir.valueOf(m.get("heroDir") instanceof String d ? d : "E");
        int limit = m.get("turnLimit") instanceof Long n ? n.intValue() : 100;
        World world = World.parse(id, m, p -> p.x() < 0 || p.y() < 0 || p.y() >= wall.length || p.x() >= w || wall[p.y()][p.x()]);
        return new Level(id, title, wall, start, dir, exit, limit, world);
    }

    private static Pos unique(String id, Pos old, Pos now, String ch) {
        if (old != null) throw new IllegalArgumentException(id + ": map 에 " + ch + " 가 둘 이상이다");
        return now;
    }

    private static String str(Map<String, Object> m, String key) {
        if (!(m.get(key) instanceof String s) || s.isEmpty()) throw new IllegalArgumentException("단계 데이터에 " + key + " 가 없다");
        return s;
    }
}
