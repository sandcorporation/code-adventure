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
    /** 보물 칸(없으면 null). 있으면 보물 별을 판정한다. */
    public final Pos treasure;
    /** 실행 시간 한도(ms). 넘으면 timeout. */
    public final long timeLimitMs;
    /** 코드 별 조건: 줄 수 한도(없으면 -1)와 써야 할 개념(없으면 빈 목록). 둘 다 없으면 코드 별은 자리만. */
    public final int maxLines;
    public final List<String> usesConcepts;
    /** 시야(칸). 이 거리(가로+세로) 안의 몬스터가 보인다. 기본 3. */
    public final int sight;
    /** 열린 API·문법 id 목록(docs/student-api.md). 모범 답안은 이 안의 것만 쓴다. */
    public final List<String> api;
    /** 세계 변형(길이·보물 위치를 바꾼 판). 각각 기본 판에 칸을 덮어쓴 완전한 단계다. 없으면 빈 목록. 변형 자신은 변형을 갖지 않는다. */
    public final List<Level> variants;
    /** 변형 판의 이름(결과에 「놓친 판」으로 보인다). 기본 판은 null. */
    public final String variantName;
    /** 5층 연금술사가 외친 수(`hero.getShout()`). 외치는 이가 없으면 null. 변형 판마다 다른 수를 적는다 — 실행마다 같은 고정값이다(난수 없음). */
    public final Integer shout;
    /** 7층 대장장이의 물음과 맞는 답(`hero.ask()`·`hero.answer(v)`). 없으면 null. 있으면 맞는 답을 하기 전까지 출구가 닫혀 있다. */
    public final Ask ask;

    /** 물음 {@code question} 에 맞는 답은 {@code answer}. 변형 판마다 다른 값을 적는다. */
    public record Ask(int question, int answer) {}

    private Level(String id, String title, boolean[][] wall, Pos start, Dir startDir, Pos exit, int turnLimit,
            World world, Pos treasure, long timeLimitMs, int maxLines, List<String> usesConcepts, int sight,
            List<String> api, List<Level> variants, String variantName, Integer shout, Ask ask) {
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
        this.treasure = treasure;
        this.timeLimitMs = timeLimitMs;
        this.maxLines = maxLines;
        this.usesConcepts = usesConcepts;
        this.sight = sight;
        this.api = api;
        this.variants = variants;
        this.variantName = variantName;
        this.shout = shout;
        this.ask = ask;
    }

    public boolean hasCodeStar() {
        return maxLines >= 0 || !usesConcepts.isEmpty();
    }

    /** 지도 밖은 벽이다. */
    public boolean isWall(Pos p) {
        if (p.x() < 0 || p.y() < 0 || p.y() >= height || p.x() >= width) return true;
        return wall[p.y()][p.x()];
    }

    /** 변형 칸이 기본 판 위에 덮어쓸 수 있는 칸. 그 밖의 칸(별 조건·api·시작 코드 …)은 단계 하나에 하나뿐이다. */
    private static final List<String> VARIANT_KEYS = List.of("map", "heroDir", "turnLimit", "monsters", "doors", "traps", "shout", "ask");

    @SuppressWarnings("unchecked")
    public static Level parse(String json) {
        Object root = Json.parse(json);
        if (!(root instanceof Map)) throw new IllegalArgumentException("단계 데이터는 JSON 객체여야 한다");
        return parse((Map<String, Object>) root, true);
    }

    @SuppressWarnings("unchecked")
    private static Level parse(Map<String, Object> m, boolean withVariants) {
        String id = str(m, "id");
        String title = m.get("title") instanceof String t ? t : id;
        Object rawMap = m.get("map");
        if (!(rawMap instanceof List<?> rows) || rows.isEmpty()) throw new IllegalArgumentException(id + ": map 이 없다");
        int w = ((String) rows.get(0)).length();
        boolean[][] wall = new boolean[rows.size()][w];
        Pos start = null;
        Pos exit = null;
        Pos treasure = null;
        for (int y = 0; y < rows.size(); y++) {
            String row = (String) rows.get(y);
            if (row.length() != w) throw new IllegalArgumentException(id + ": map " + (y + 1) + "번째 줄 길이가 다르다");
            for (int x = 0; x < w; x++) {
                char c = row.charAt(x);
                switch (c) {
                    case '#' -> wall[y][x] = true;
                    case '.' -> { }
                    case 'S' -> start = unique(id, start, new Pos(x, y), "S");
                    case 'T' -> treasure = unique(id, treasure, new Pos(x, y), "T");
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
        long timeMs = m.get("timeLimitMs") instanceof Long n ? n : 2000L;
        int maxLines = -1;
        List<String> uses = List.of();
        if (m.get("stars") instanceof Map<?, ?> stars && stars.get("code") instanceof Map<?, ?> code) {
            if (code.get("maxLines") instanceof Long n) maxLines = n.intValue();
            if (code.get("uses") instanceof List<?> l) uses = l.stream().map(String::valueOf).toList();
        }
        int sight = m.get("sight") instanceof Long n ? n.intValue() : 3;
        List<String> api = m.get("api") instanceof List<?> l ? l.stream().map(String::valueOf).toList() : List.of();
        Integer shout = null;
        if (m.containsKey("shout")) {
            if (!(m.get("shout") instanceof Long n) || n < 0) throw new IllegalArgumentException(id + ": shout 은 0 이상의 정수");
            shout = n.intValue();
        }
        Ask ask = null;
        if (m.containsKey("ask")) {
            if (!(m.get("ask") instanceof Map<?, ?> a) || !(a.get("question") instanceof Long q) || !(a.get("answer") instanceof Long r)
                    || a.size() != 2)
                throw new IllegalArgumentException(id + ": ask 는 {\"question\": 정수, \"answer\": 정수}");
            ask = new Ask(q.intValue(), r.intValue());
        }
        List<Level> variants = List.of();
        if (withVariants && m.get("variants") instanceof List<?> raw && !raw.isEmpty()) {
            if (treasure == null) throw new IllegalArgumentException(id + ": variants 가 있으면 기본 판 map 에 보물 T 가 있어야 한다");
            List<Level> built = new java.util.ArrayList<>();
            java.util.Set<String> names = new java.util.HashSet<>();
            for (Object o : raw) {
                if (!(o instanceof Map<?, ?> vm)) throw new IllegalArgumentException(id + ": variants 항목은 JSON 객체여야 한다");
                String name = str((Map<String, Object>) vm, "name");
                if (!names.add(name)) throw new IllegalArgumentException(id + ": 변형 이름 '" + name + "' 이 겹친다");
                Map<String, Object> merged = new java.util.LinkedHashMap<>(m);
                merged.remove("variants");
                for (Map.Entry<?, ?> e : vm.entrySet()) {
                    String key = String.valueOf(e.getKey());
                    if (key.equals("name")) continue;
                    if (!VARIANT_KEYS.contains(key)) throw new IllegalArgumentException(id + ": 변형 '" + name + "' 에 덮어쓸 수 없는 칸 " + key);
                    merged.put(key, e.getValue());
                }
                Level v = parse(merged, false).named(name);
                if (v.treasure == null) throw new IllegalArgumentException(id + ": 변형 '" + name + "' map 에 보물 T 가 없다");
                built.add(v);
            }
            variants = java.util.Collections.unmodifiableList(built);
        }
        return new Level(id, title, wall, start, dir, exit, limit, world, treasure, timeMs, maxLines, uses, sight, api, variants, null, shout, ask);
    }

    private Level named(String name) {
        return new Level(id, title, wall, start, startDir, exit, turnLimit, world, treasure, timeLimitMs, maxLines, usesConcepts, sight,
                api, List.of(), name, shout, ask);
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
