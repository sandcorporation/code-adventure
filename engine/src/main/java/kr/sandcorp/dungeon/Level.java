package kr.sandcorp.dungeon;

import java.util.List;
import java.util.Map;

/** 단계 데이터(levels/level-NNN.json)를 읽은 결과. 형식은 docs/level-format.md. */
public final class Level {
    public final String id;
    public final String title;
    public final int width;
    public final int height;
    private final boolean[][] wall; // [y][x] 벽 `#` 과 장식 막힘 칸 `P` 둘 다 true — 엔진에는 둘이 같다
    private final boolean[][] decor; // [y][x] 장식 막힘 칸 `P`(책상·통·기둥). 화면이 소품을 놓는 자리일 뿐 규칙은 벽과 같다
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

    /** 열쇠 칸. 번호는 목록 순서(0부터). 있으면 열쇠를 {@link #keyOrder} 순서대로 다 주워야 출구가 열린다. 없으면 빈 목록. */
    public final List<Pos> keys;
    /** 열쇠를 주워야 하는 순서(열쇠 번호의 순열). 열쇠가 없으면 빈 목록, 적지 않으면 0, 1, 2 … 순서. 학생은 {@code hero.getKeyOrder()} 로 받는다. */
    public final List<Integer> keyOrder;
    /** 공방 문: 이름이 붙은 닫힌 문. 주문이 맞게 {@code hero.cast(주문)} 하면 열린다. 없으면 빈 목록. */
    public final List<Gate> gates;
    /** 뮤텍스가 외친 주문 이름({@code hero.getSpell()}). 공방 문이 없으면 빈 글. */
    public final String spell;
    /** 주문 이름 → 그 주문이 여는 공방 문 이름({@code hero.getSpellBook()}). 공방 문이 없으면 빈 Map. */
    public final Map<String, String> spellBook;
    /**
     * 층 보스방(3–10층의 20번째 단계)인가. 보스방은 기본 판만 외운 풀이가 이기지 못한다: 변형 판 전부에서 출구에 닿아야 탈출 별을 받는다
     * (일반 단계는 변형 판에서 보물만 본다). 변형 판 자신은 늘 false.
     */
    public final boolean boss;
    /**
     * 보스방의 층 개념({@link ConceptUse#IDS} 의 하나): 모든 판에서 출구에 닿아도 이 개념이 걸음에 쓰이지 않았으면 탈출 별이 없다.
     * 보스방이 아니면 null.
     */
    public final String bossConcept;

    /** 이름이 붙은 공방 문의 칸. 열리기 전에는 벽처럼 막는다. */
    public record Gate(String name, Pos pos) {}

    private Level(String id, String title, boolean[][] wall, boolean[][] decor, Pos start, Dir startDir, Pos exit, int turnLimit,
            World world, Pos treasure, long timeLimitMs, int maxLines, List<String> usesConcepts, int sight,
            List<String> api, List<Level> variants, String variantName, Integer shout, Ask ask, List<Pos> keys,
            List<Integer> keyOrder, List<Gate> gates, String spell, Map<String, String> spellBook, boolean boss, String bossConcept) {
        this.id = id;
        this.title = title;
        this.height = wall.length;
        this.width = wall[0].length;
        this.wall = wall;
        this.decor = decor;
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
        this.keys = keys;
        this.keyOrder = keyOrder;
        this.gates = gates;
        this.spell = spell;
        this.spellBook = spellBook;
        this.boss = boss;
        this.bossConcept = bossConcept;
    }

    public boolean hasCodeStar() {
        return maxLines >= 0 || !usesConcepts.isEmpty();
    }

    /** 지도 밖은 벽이다. */
    public boolean isWall(Pos p) {
        if (p.x() < 0 || p.y() < 0 || p.y() >= height || p.x() >= width) return true;
        return wall[p.y()][p.x()];
    }

    /** 장식 막힘 칸(`P`)인가. 걷기·감지에서는 {@link #isWall} 이 이미 벽으로 보니 규칙은 이 값을 읽지 않는다 — 화면이 소품을 놓는 데만 쓴다. */
    public boolean isDecor(Pos p) {
        if (p.x() < 0 || p.y() < 0 || p.y() >= height || p.x() >= width) return false;
        return decor[p.y()][p.x()];
    }

    /** 변형 칸이 기본 판 위에 덮어쓸 수 있는 칸. 그 밖의 칸(별 조건·api·시작 코드 …)은 단계 하나에 하나뿐이다. */
    private static final List<String> VARIANT_KEYS = List.of("map", "heroDir", "turnLimit", "monsters", "doors", "traps", "shout", "ask",
            "keys", "keyOrder", "gates", "spell", "spellBook");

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
        boolean[][] decor = new boolean[rows.size()][w];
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
                    case 'P' -> {
                        wall[y][x] = true;
                        decor[y][x] = true;
                    }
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
        List<Pos> keys = parseKeys(id, m, wall, start, exit, treasure);
        List<Integer> keyOrder = parseKeyOrder(id, m, keys.size());
        List<Gate> gates = parseGates(id, m, wall, start, exit, treasure, keys);
        String spell = m.get("spell") instanceof String sp ? sp : "";
        Map<String, String> spellBook = parseSpellBook(id, m, gates, spell);
        boolean boss = false;
        if (m.containsKey("boss")) {
            if (!Boolean.TRUE.equals(m.get("boss"))) throw new IllegalArgumentException(id + ": boss 는 true 만 적는다(보스방이 아니면 칸을 두지 않는다)");
            if (!withVariants) throw new IllegalArgumentException(id + ": boss 는 단계 JSON 맨 위에만 적는다(변형 판은 보스 규칙을 이어받지 않는다)");
            boss = true;
        }
        String bossConcept = null;
        if (m.containsKey("bossConcept")) {
            if (!boss) throw new IllegalArgumentException(id + ": bossConcept 는 보스방(boss)에만 적는다");
            if (!(m.get("bossConcept") instanceof String bc) || ConceptUse.nameOf(bc) == null)
                throw new IllegalArgumentException(id + ": bossConcept 는 " + ConceptUse.IDS + " 중 하나");
            bossConcept = bc;
        }
        if (boss && bossConcept == null)
            throw new IllegalArgumentException(id + ": 보스방에는 bossConcept(그 층 개념)가 있어야 한다 — 개념 없이 출구에만 닿아도 탈출 별이 나온다");
        List<Level> variants = List.of();
        if (boss && !(m.get("variants") instanceof List<?> bv && !bv.isEmpty()))
            throw new IllegalArgumentException(id + ": boss 단계에는 변형(variants)이 있어야 한다 — 변형 판이 없으면 기본 판만 외운 풀이도 이긴다");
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
                merged.remove("boss");
                merged.remove("bossConcept");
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
        return new Level(id, title, wall, decor, start, dir, exit, limit, world, treasure, timeMs, maxLines, uses, sight, api, variants, null, shout, ask,
                keys, keyOrder, gates, spell, spellBook, boss, bossConcept);
    }

    @SuppressWarnings("unchecked")
    private static List<Pos> parseKeys(String id, Map<String, Object> m, boolean[][] wall, Pos start, Pos exit, Pos treasure) {
        if (!(m.get("keys") instanceof List<?> raw) || raw.isEmpty()) return List.of();
        List<Pos> keys = new java.util.ArrayList<>();
        for (int k = 0; k < raw.size(); k++) {
            Map<String, Object> e = (Map<String, Object>) raw.get(k);
            Pos p = cell(id, "열쇠 " + k, e, wall);
            if (p.equals(start) || p.equals(exit) || p.equals(treasure) || keys.contains(p))
                throw new IllegalArgumentException(id + ": 열쇠 " + k + " 가 시작·출구·보물·다른 열쇠와 같은 칸 " + p.x() + "," + p.y());
            keys.add(p);
        }
        return java.util.Collections.unmodifiableList(keys);
    }

    private static List<Integer> parseKeyOrder(String id, Map<String, Object> m, int n) {
        List<Integer> order = new java.util.ArrayList<>();
        if (m.get("keyOrder") instanceof List<?> raw) {
            for (Object o : raw) {
                if (!(o instanceof Long v)) throw new IllegalArgumentException(id + ": keyOrder 는 정수 목록");
                order.add(v.intValue());
            }
            if (n == 0 && !order.isEmpty()) throw new IllegalArgumentException(id + ": keyOrder 가 있으면 keys 도 있어야 한다");
            if (n > 0 && !(order.size() == n && new java.util.HashSet<>(order).size() == n && order.stream().allMatch(v -> v >= 0 && v < n)))
                throw new IllegalArgumentException(id + ": keyOrder 는 열쇠 번호 0~" + (n - 1) + " 를 한 번씩 담아야 한다: " + order);
        } else {
            for (int k = 0; k < n; k++) order.add(k);
        }
        return java.util.Collections.unmodifiableList(order);
    }

    @SuppressWarnings("unchecked")
    private static List<Gate> parseGates(String id, Map<String, Object> m, boolean[][] wall, Pos start, Pos exit, Pos treasure, List<Pos> keys) {
        if (!(m.get("gates") instanceof List<?> raw) || raw.isEmpty()) return List.of();
        List<Gate> gates = new java.util.ArrayList<>();
        java.util.Set<String> names = new java.util.HashSet<>();
        for (Object o : raw) {
            Map<String, Object> e = (Map<String, Object>) o;
            String name = str(e, "name");
            Pos p = cell(id, "공방 문 " + name, e, wall);
            if (!names.add(name)) throw new IllegalArgumentException(id + ": 공방 문 이름 '" + name + "' 이 겹친다");
            if (p.equals(start) || p.equals(exit) || p.equals(treasure) || keys.contains(p) || gates.stream().anyMatch(g -> g.pos().equals(p)))
                throw new IllegalArgumentException(id + ": 공방 문 " + name + " 이 시작·출구·보물·열쇠·다른 문과 같은 칸 " + p.x() + "," + p.y());
            gates.add(new Gate(name, p));
        }
        return java.util.Collections.unmodifiableList(gates);
    }

    private static Map<String, String> parseSpellBook(String id, Map<String, Object> m, List<Gate> gates, String spell) {
        Map<String, String> book = new java.util.LinkedHashMap<>();
        if (m.get("spellBook") instanceof Map<?, ?> raw) {
            for (Map.Entry<?, ?> e : raw.entrySet()) {
                if (!(e.getValue() instanceof String gate) || gates.stream().noneMatch(g -> g.name().equals(gate)))
                    throw new IllegalArgumentException(id + ": spellBook 의 '" + e.getKey() + "' 이 여는 문 " + e.getValue() + " 이 gates 에 없다");
                book.put(String.valueOf(e.getKey()), gate);
            }
        }
        if (gates.isEmpty()) {
            if (!book.isEmpty() || !spell.isEmpty()) throw new IllegalArgumentException(id + ": spell·spellBook 이 있으면 gates 도 있어야 한다");
            return Map.of();
        }
        if (!book.containsKey(spell)) throw new IllegalArgumentException(id + ": 외친 주문 '" + spell + "' 이 spellBook 에 없다");
        return java.util.Collections.unmodifiableMap(book);
    }

    private static Pos cell(String id, String what, Map<String, Object> e, boolean[][] wall) {
        if (!(e.get("x") instanceof Long x) || !(e.get("y") instanceof Long y))
            throw new IllegalArgumentException(id + ": " + what + " 의 칸은 x·y 정수");
        if (y < 0 || y >= wall.length || x < 0 || x >= wall[0].length || wall[y.intValue()][x.intValue()])
            throw new IllegalArgumentException(id + ": " + what + " 가 벽이나 지도 밖 " + x + "," + y + " 에 있다");
        return new Pos(x.intValue(), y.intValue());
    }

    private Level named(String name) {
        return new Level(id, title, wall, decor, start, startDir, exit, turnLimit, world, treasure, timeLimitMs, maxLines, usesConcepts, sight,
                api, List.of(), name, shout, ask, keys, keyOrder, gates, spell, spellBook, false, null);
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
