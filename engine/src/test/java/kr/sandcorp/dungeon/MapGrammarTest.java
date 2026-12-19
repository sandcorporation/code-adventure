package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

/** 층별 지도 문법(levels/map-grammar.json): 파일 자체의 시험(빌드를 깬다) + 지금 1–200단계가 문법 안인지 재어 경고로 찍는 시험(빌드는 깨지 않는다). */
class MapGrammarTest {
    private static final Path LEVELS = Path.of(System.getProperty("levels.dir"));

    private static MapGrammar grammar() throws Exception {
        return MapGrammar.parse(Files.readString(LEVELS.resolve("map-grammar.json")));
    }

    private static Level level(String... map) {
        StringBuilder rows = new StringBuilder();
        for (String r : map) rows.append(rows.length() == 0 ? "" : ",").append('"').append(r).append('"');
        return Level.parse("{\"schema\":1,\"id\":\"level-001\",\"title\":\"t\",\"map\":[" + rows
                + "],\"turnLimit\":50,\"stars\":{\"escape\":true,\"treasure\":null,\"code\":null},\"startCode\":\"\",\"visible\":\"run\",\"api\":[]}");
    }

    @Test
    void grammarFileFillsFloorsOneToTenWithinTheCaps() throws Exception {
        MapGrammar g = grammar();
        assertEquals(29, g.maxWidth);
        assertEquals(17, g.maxHeight);
        assertEquals(112, g.maxTurnLimit);
        assertEquals(10, g.floors.size());
        for (int i = 0; i < 10; i++) {
            MapGrammar.Floor f = g.floors.get(i);
            String at = (i + 1) + "층 " + f.place();
            assertEquals(i + 1, f.floor(), at);
            assertFalse(f.place().isBlank() || f.device().isBlank(), at);
            for (MapGrammar.Range r : List.of(f.width(), f.height(), f.rooms(), f.forks())) {
                assertTrue(r.min() >= 0 && r.min() <= r.max(), at + " 범위 " + r);
            }
            assertTrue(f.width().min() >= 5 && f.width().max() <= g.maxWidth, at + " 가로 " + f.width() + " 이 상한 " + g.maxWidth + " 밖");
            assertTrue(f.height().min() >= 5 && f.height().max() <= g.maxHeight, at + " 세로 " + f.height() + " 이 상한 " + g.maxHeight + " 밖");
        }
    }

    @Test
    void deeperFloorsGrowInRoomsAndForksNotOnlyInBoardSize() throws Exception {
        // 층 깊이가 판 크기가 아니라 방·갈림·장치로 나는지: 10층의 방·갈림 상한은 1층보다 크다.
        MapGrammar g = grammar();
        assertTrue(g.floor(10).forks().max() > g.floor(1).forks().max());
        assertTrue(g.floor(8).rooms().max() > g.floor(1).rooms().max());
    }

    @Test
    void violationsNameEachFieldOutsideTheRange() throws Exception {
        MapGrammar g = grammar();
        // 1층(가로 11–17·세로 7–11·방 0–1·갈림 0–3): 7×5 외길은 가로·세로가 모자란다.
        Level small = level("#######", "#S...E#", "#######", "#######", "#######");
        List<String> bad = g.violations(1, small);
        assertEquals(2, bad.size(), bad.toString());
        assertTrue(bad.get(0).startsWith("가로 7") && bad.get(1).startsWith("세로 5"), bad.toString());
        // 같은 지도를 판 크기가 맞는 11×7 로 키우면 1층 문법 안이다.
        Level fine = level("###########", "#S........#", "#########E#", "###########", "###########", "###########", "###########");
        assertEquals(List.of(), g.violations(1, fine));
        // 8층(141단계)은 방이 5–12 라 방 없는 11×9 길은 방 항목만 어긋난다.
        Level noRooms = level("#############", "#S..........#", "###########E#", "#############", "#############", "#############", "#############", "#############", "#############");
        List<String> r = g.violations(141, noRooms);
        assertTrue(r.stream().anyMatch(s -> s.startsWith("방 0")), r.toString());
    }

    @Test
    void turnLimitAboveTheCapIsFlagged() throws Exception {
        MapGrammar g = grammar();
        Level over = Level.parse("{\"schema\":1,\"id\":\"level-001\",\"title\":\"t\",\"map\":[\"###########\",\"#S........#\",\"#########E#\",\"###########\",\"###########\",\"###########\",\"###########\"],"
                + "\"turnLimit\":113,\"stars\":{\"escape\":true,\"treasure\":null,\"code\":null},\"startCode\":\"\",\"visible\":\"run\",\"api\":[]}");
        assertEquals(1, g.violations(1, over).size());
        assertTrue(g.violations(1, over).get(0).startsWith("턴 한도 113"));
    }

    /** 고유 장치 API: 표의 처음 열리는 단계가 문법 파일과 같고, 그 층 안이며, 그 전 단계의 {@code api} 목록에는 없다. */
    @Test
    void uniqueDeviceApiOpensAtTheFloorsFirstUse() throws Exception {
        MapGrammar g = grammar();
        ApiTable table = ApiTable.load();
        for (MapGrammar.Floor f : g.floors) {
            if (f.pending() == null) continue;
            for (MapGrammar.Api a : f.api()) assertFalse(a.id().isBlank());
        }
        for (MapGrammar.Floor f : g.floors) {
            for (MapGrammar.Api a : f.api()) {
                assertTrue(table.has(a.id()), f.floor() + "층 고유 API " + a.id() + " 가 학생 API 표에 없다");
                assertEquals(a.since(), table.byId(a.id()).get(0).since(), a.id() + " 가 표에서 열리는 단계");
                assertEquals(DifficultyCurve.floorOf(a.since()), f.floor(), a.id() + " 의 첫 사용 단계가 " + f.floor() + "층 밖");
                for (int n = 1; n < a.since(); n++) {
                    Level l = Level.parse(Files.readString(LEVELS.resolve(String.format("level-%03d.json", n))));
                    assertFalse(l.api.contains(a.id()), String.format("level-%03d 이 아직 안 열린 %s 를 연다", n, a.id()));
                }
            }
        }
    }

    /**
     * 지금 1–200단계를 문법에 대 본다. {@link LevelMeasures#ENFORCED_FLOORS} 층까지는 1–19 번 자리가 범위 밖이면 실패하고, 나머지 층은 경고로만 찍는다.
     * 층 지도를 새로 그린 티켓이 그 상수를 하나 올린다.
     * 기준선: docs/level-map-baseline.md (./gradlew :engine:levelBaseline 으로 다시 쓴다).
     */
    @Test
    void currentLevelsGrammarWarnings() throws Exception {
        MapGrammar g = grammar();
        LevelMeasures.GrammarReport grammar = LevelMeasures.grammar(LEVELS);
        List<String> apiLines = new ArrayList<>();
        for (MapGrammar.Floor f : g.floors) {
            for (MapGrammar.Api a : f.api()) {
                Level first = Level.parse(Files.readString(LEVELS.resolve(String.format("level-%03d.json", a.since()))));
                if (!first.api.contains(a.id())) {
                    apiLines.add(f.floor() + "층 첫 사용 " + a.since() + "단계 api 목록에 " + a.id() + " 가 없다");
                }
            }
            if (f.pending() != null) apiLines.add(f.floor() + "층 고유 API 대기: " + f.pending());
        }
        String report = "지도 문법 경고: 범위 밖 단계 " + grammar.outside() + " / 200 (" + grammar.summary() + ")\n" + String.join("\n", grammar.lines())
                + "\n고유 API 경고 " + apiLines.size() + " 건\n" + String.join("\n", apiLines) + "\n";
        System.out.print(report);
        Path out = Path.of("build", "map-grammar-violations.txt");
        Files.createDirectories(out.getParent());
        Files.writeString(out, report);
        assertEquals(grammar.outside(), grammar.lines().size());
        List<String> enforced = LevelMeasures.enforcedGrammarViolations(LEVELS);
        assertEquals(List.of(), enforced, "1–" + LevelMeasures.ENFORCED_FLOORS + "층 지도가 문법 밖이다");
    }
}
