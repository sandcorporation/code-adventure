package kr.sandcorp.dungeon.backend.progress;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;
import java.util.stream.Stream;
import kr.sandcorp.dungeon.Json;
import kr.sandcorp.dungeon.backend.account.Role;
import kr.sandcorp.dungeon.backend.progress.ProgressRepository.Stars;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

/**
 * 서버의 열림 판정을 화면(`web/test/rules.test.ts`)과 같은 표 `levels/unlock-cases.json` 으로 시험한다.
 * 표의 진도·단계 목록에서 열린 단계·숨은 던전·배지·제출이 거절되는 단계가 화면 쪽 시험과 같아야 한다.
 */
class UnlockRulesTest {
    record Case(String name, Role role, List<String> ids, Map<String, Stars> progress, List<Integer> open, List<String> hidden, List<Integer> badges, List<String> locked, List<String> probe) {
        @Override
        public String toString() {
            return name;
        }
    }

    @SuppressWarnings("unchecked")
    static Stream<Case> cases() throws Exception {
        Map<String, Object> table = (Map<String, Object>) Json.parse(Files.readString(Path.of(System.getProperty("levels.dir"), "unlock-cases.json")));
        List<String> probe = strings((List<Object>) table.get("probe"));
        List<Case> out = new ArrayList<>();
        for (Object o : (List<Object>) table.get("cases")) {
            Map<String, Object> c = (Map<String, Object>) o;
            List<Object> levelRanges = (List<Object>) (c.containsKey("levels") ? c.get("levels") : table.get("levels"));
            List<String> ids = expand(levelRanges).stream().map(UnlockRulesTest::id).toList();
            Map<String, Stars> progress = new LinkedHashMap<>();
            for (Object g : (List<Object>) c.getOrDefault("progress", List.of())) {
                Map<String, Object> group = (Map<String, Object>) g;
                List<String> kinds = strings((List<Object>) group.get("stars"));
                for (int n : expand(List.of(group.get("levels")))) {
                    progress.put(id(n), new Stars(kinds.contains("escape"), kinds.contains("treasure"), kinds.contains("code")));
                }
            }
            out.add(new Case((String) c.get("name"), Role.valueOf((String) c.getOrDefault("role", "STUDENT")), ids, progress, expand((List<Object>) c.get("open")),
                    strings((List<Object>) c.get("hidden")), expand0((List<Object>) c.get("badges")), strings((List<Object>) c.get("locked")), probe));
        }
        return out.stream();
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("cases")
    void serverAgreesWithTheScreenOnTheSameProgress(Case c) {
        UnlockRules rules = new UnlockRules(c.ids());

        List<Integer> open = rules.chapterNumbers().stream().filter(n -> rules.isOpen(c.progress(), n)).toList();
        assertEquals(c.open(), open, "열린 단계");

        List<Integer> badges = new ArrayList<>();
        for (int ch = 1; ch <= UnlockRules.CHAPTER_COUNT; ch++) if (rules.chapterComplete(c.progress(), ch)) badges.add(ch);
        assertEquals(c.badges(), badges, "완주 배지");
        assertEquals(c.hidden(), badges.stream().map(ch -> id(900 + ch)).filter(c.ids()::contains).toList(), "열린 숨은 던전");

        TreeSet<String> probed = new TreeSet<>(c.ids());
        probed.addAll(c.probe());
        List<String> locked = probed.stream().filter(id -> !rules.canSubmit(c.progress(), id, c.role())).toList();
        assertEquals(new TreeSet<>(c.locked()).stream().toList(), locked, "제출이 거절되는 단계");
    }

    private static String id(int n) {
        return "level-%03d".formatted(n);
    }

    private static List<String> strings(List<Object> xs) {
        return xs.stream().map(String.class::cast).toList();
    }

    /** [[from, to], …] → 번호 목록 */
    @SuppressWarnings("unchecked")
    private static List<Integer> expand(List<Object> ranges) {
        List<Integer> out = new ArrayList<>();
        for (Object r : ranges) {
            List<Object> pair = (List<Object>) r;
            for (long n = (Long) pair.get(0); n <= (Long) pair.get(1); n++) out.add((int) n);
        }
        return out;
    }

    private static List<Integer> expand0(List<Object> xs) {
        return xs.stream().map(x -> ((Long) x).intValue()).toList();
    }
}
