package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

/** 열리지 않은 API·문법을 쓴 소스가 걸리는지, 열린 것만 쓰면 안 걸리는지, 표 자체가 앞뒤가 맞는지. */
class ApiCheckTest {
    private static final List<String> CH1 = List.of("hero.step", "hero.turn", "hero.turnLeft", "hero.turnRight", "Direction");

    private static String body(String code) {
        return "import kr.sandcorp.dungeon.*;\npublic class S extends Adventure {\n    @Override\n    public void run() {\n"
                + code + "\n    }\n}\n";
    }

    private static Set<String> ids(String code, List<String> api) {
        Set<String> out = new HashSet<>();
        ApiCheck.check(body(code), api).forEach(v -> out.add(v.id()));
        return out;
    }

    @Test
    void chapterOneSourceWithArgumentsPasses() {
        assertEquals(Set.of(), ids("hero.step(3); hero.turn(Direction.RIGHT); hero.step(); hero.turnLeft();", CH1));
    }

    @Test
    void forNotOpenFailsAndOpenPasses() {
        String code = "for (int i = 0; i < 3; i++) { hero.step(); }";
        assertEquals(Set.of("for"), ids(code, CH1));
        assertEquals(Set.of(), ids(code, List.of("hero.step", "for")));
    }

    @Test
    void forHeaderPartsDoNotNeedVariableOrCompareButTheBodyDoes() {
        List<String> ch2 = List.of("hero.step", "for");
        assertEquals(Set.of(), ids("for (int i = 0; i < 3; i++) { hero.step(); }", ch2));
        assertEquals(Set.of("variable", "operator"), ids("for (int i = 0; i < 3; i++) { int n = 1 + i; hero.step(n); }", ch2));
    }

    @Test
    void methodMembersAndConstantsAreGated() {
        assertEquals(Set.of("hero.isBlocked"), ids("if (hero.isBlocked()) { }", List.of("if")).stream().filter(x -> x.startsWith("hero")).collect(java.util.stream.Collectors.toSet()));
        assertEquals(Set.of("hero.fly"), ids("hero.fly();", CH1));
        assertEquals(Set.of("Direction.UP"), ids("hero.turn(Direction.UP);", CH1));
        assertEquals(Set.of("Compass", "Compass.NORTH"), ids("hero.step(1); Object o = Compass.NORTH;", CH1).stream().filter(x -> x.startsWith("Compass")).collect(java.util.stream.Collectors.toSet()));
    }

    @Test
    void unknownJdkNamesAreRefused() {
        Set<String> got = ids("System.out.println(1);", CH1);
        assertTrue(got.contains("System"), got.toString());
    }

    @Test
    void argumentsAndParamsAreChapterSixOnly() {
        String src = "import kr.sandcorp.dungeon.*;\npublic class S extends Adventure {\n    void walk(int n) { hero.step(n); }\n    @Override\n    public void run() { walk(2); }\n}\n";
        Set<String> got = new HashSet<>();
        ApiCheck.check(src, List.of("hero.step", "method", "variable")).forEach(v -> got.add(v.id()));
        assertEquals(Set.of("params"), got);
    }

    @Test
    void eventHandlerAndEnemyTypeNeedToBeOpen() {
        String src = "import kr.sandcorp.dungeon.*;\npublic class S extends Adventure {\n    @Override\n    public void onEnemySeen(Enemy e) { hero.turn(Direction.LEFT); }\n    @Override\n    public void run() { hero.step(); }\n}\n";
        Set<String> closed = new HashSet<>();
        ApiCheck.check(src, CH1).forEach(v -> closed.add(v.id()));
        assertEquals(Set.of("onEnemySeen", "Enemy"), closed);
        assertTrue(ApiCheck.check(src, List.of("hero.step", "hero.turn", "Direction", "onEnemySeen", "Enemy")).isEmpty());
    }

    @Test
    void violationsCarryLineAndReason() {
        ApiCheck.Violation v = ApiCheck.check(body("hero.step();\nwhile (true) { }"), CH1).get(0);
        assertEquals("while", v.id());
        assertEquals(6, v.line());
        assertTrue(v.message().contains("61단계부터"), v.message());
    }

    @Test
    void tableIsConsistent() {
        ApiTable t = ApiTable.load();
        for (ApiTable.Entry e : t.entries) {
            // 같은 id 의 줄은 같은 단계에 열린다
            for (ApiTable.Entry o : t.byId(e.id())) assertEquals(e.since(), o.since(), e.id());
            // 설명 줄에 매개변수 이름과 뜻이 있다
            for (ApiTable.Param p : e.params()) {
                assertTrue(e.label().contains(p.name()), e.id() + ": 모양에 매개변수 " + p.name() + " 가 없다");
                assertTrue(e.detail().contains(p.name()), e.id() + ": 설명에 매개변수 " + p.name() + " 가 없다: " + e.detail());
                assertFalse(p.meaning().isBlank());
            }
            // 모양에 매개변수가 있으면 params 에도 있다
            if (e.label().contains("(") && !e.label().endsWith("()")) assertFalse(e.params().isEmpty(), e.id());
            // 고르면 들어가는 글에는 커서 자리가 하나
            if (e.snippet() != null) assertTrue(e.snippet().chars().filter(c -> c == '▮').count() <= 1, e.id() + " snippet");
            if (e.free()) assertTrue(t.type(e.owner()) != null, e.id() + ": free 줄의 owner 는 형이어야 한다");
            if (e.isMember()) assertTrue(t.type(e.owner()) != null || e.owner().equals("hero"), e.id());
            if (e.since() != null && e.owner() != null && t.type(e.owner()) != null)
                assertTrue(e.since() >= t.type(e.owner()).since(), e.id() + ": 형보다 먼저 열린다");
        }
        // 문법 id 는 검사기가 아는 것만(오탈자 방지): 검사기가 실제로 부르는 id 는 표에 있다
        for (String id : List.of("for", "foreach", "while", "do", "if", "else", "switch", "break", "continue", "nested",
                "variable", "operator", "compare", "logic", "method", "params", "return", "array", "field", "class",
                "extends", "interface", "string", "try", "throw")) {
            assertTrue(t.has(id), id);
        }
    }

    @Test
    void lambdaIsNotInTheCurriculumSoNoLevelOpensIt() throws Exception {
        ApiTable t = ApiTable.load();
        assertFalse(t.has("lambda"));
        String code = "Runnable r = () -> hero.step(); r.run();";
        assertTrue(ids(code, List.of("hero.step", "variable", "class", "extends", "interface", "string")).contains("lambda"));
        try (var files = java.nio.file.Files.list(java.nio.file.Path.of(System.getProperty("levels.dir")))) {
            for (var f : files.filter(x -> x.toString().endsWith(".json")).toList()) {
                if (f.getFileName().toString().equals("level.schema.json") || f.getFileName().toString().equals("unlock-cases.json") || f.getFileName().toString().equals("map-grammar.json")) continue;
                assertFalse(java.nio.file.Files.readString(f).contains("\"lambda\""), f.getFileName() + " 이 람다를 연다");
            }
        }
    }

    @Test
    void curriculumFirstLevels() {
        ApiTable t = ApiTable.load();
        assertEquals(1, t.byId("hero.step").get(0).since());
        assertEquals(2, t.byId("hero.step").size());
        assertEquals(21, t.byId("for").get(0).since());
        assertEquals(41, t.byId("if").get(0).since());
        assertEquals(61, t.byId("while").get(0).since());
        assertEquals(81, t.byId("variable").get(0).since());
        assertEquals(101, t.byId("params").get(0).since());
        assertEquals(121, t.byId("return").get(0).since());
        assertEquals(141, t.byId("array").get(0).since());
        assertEquals(161, t.byId("onEnemySeen").get(0).since());
        assertEquals(181, t.byId("class").get(0).since());
    }

    @Test
    void keyOrderOpensAt141AndSpellsAt181() {
        ApiTable t = ApiTable.load();
        assertEquals(141, t.byId("hero.getKeyOrder").get(0).since());
        for (String id : List.of("hero.getSpell", "hero.getSpellBook", "hero.cast")) assertEquals(181, t.byId(id).get(0).since(), id);

        String keys = "int[] order = hero.getKeyOrder(); hero.step(order[0]);";
        List<String> before = List.of("hero.step", "variable", "array");
        assertTrue(ids(keys, before).contains("hero.getKeyOrder"), "141단계 앞에서는 열쇠 순서 배열이 막힌다");
        assertEquals(Set.of(), ids(keys, List.of("hero.step", "variable", "array", "hero.getKeyOrder")));

        String spells = "String s = hero.getSpell(); Map<String, String> book = hero.getSpellBook(); hero.cast(book.get(s));";
        List<String> open181 = List.of("variable", "string", "String", "Map", "hero.getSpell", "hero.getSpellBook", "hero.cast");
        assertEquals(Set.of(), ids(spells, open181));
        for (String id : List.of("hero.getSpell", "hero.getSpellBook", "hero.cast")) {
            List<String> without = open181.stream().filter(x -> !x.equals(id)).toList();
            assertTrue(ids(spells, without).contains(id), "열리기 전에는 " + id + " 가 막힌다");
        }
    }
}
