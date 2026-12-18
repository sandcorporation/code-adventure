package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.Arrays;
import org.junit.jupiter.api.Test;

/** 측정기가 작은 손 지도에서 각 수치를 제대로 내는지. */
class MapStatsTest {
    private static MapStats stats(String... rows) {
        String map = String.join(",", Arrays.stream(rows).map(r -> "\"" + r + "\"").toList());
        return MapStats.of(Level.parse("{\"schema\":1,\"id\":\"hand\",\"title\":\"손 지도\",\"map\":[" + map + "]}"));
    }

    @Test
    void corridorHasNoRoomsForksOrDeadEnds() {
        MapStats m = stats(
                "#######",
                "#S...E#",
                "#######");
        assertEquals(7, m.width());
        assertEquals(3, m.height());
        assertEquals(21, m.area());
        assertEquals(5, m.open());
        assertEquals(0, m.rooms());
        assertEquals(0, m.forks());
        assertEquals(0, m.deadEnds());
        assertEquals(4, m.path());
    }

    @Test
    void threeByThreeOpenBlockIsOneRoomAndFoldsIntoOneJoint() {
        MapStats m = stats(
                "#####",
                "#S..#",
                "#...#",
                "#..E#",
                "#####");
        assertEquals(9, m.open());
        assertEquals(1, m.rooms());
        assertEquals(0, m.forks());
        assertEquals(0, m.deadEnds());
        assertEquals(4, m.path());
    }

    @Test
    void crossingCountsTwoForksAndTwoDeadEnds() {
        MapStats m = stats(
                "#######",
                "###.###",
                "#S...E#",
                "###.###",
                "#######");
        assertEquals(7, m.open());
        assertEquals(0, m.rooms());
        assertEquals(2, m.forks());
        assertEquals(2, m.deadEnds());
        assertEquals(4, m.path());
    }

    @Test
    void treasurePathGoesThroughTheTreasure() {
        MapStats m = stats(
                "#######",
                "###T###",
                "#S...E#",
                "#######");
        assertEquals(1, m.forks());
        assertEquals(1, m.deadEnds());
        assertEquals(6, m.path());
    }

    @Test
    void twoWideCorridorIsNotAFork() {
        MapStats m = stats(
                "########",
                "#S.....#",
                "#.....E#",
                "########");
        assertEquals(0, m.rooms());
        assertEquals(0, m.forks());
        assertEquals(0, m.deadEnds());
    }

    @Test
    void wallsAreWhatTheEngineReadsAsWalls() {
        // 지도 밖·'#' 만 벽이다. 판 크기에는 벽 둘레가 들어간다.
        MapStats m = stats(
                "####",
                "#SE#",
                "####");
        assertEquals(12, m.area());
        assertEquals(2, m.open());
        assertEquals(1, m.path());
    }
}
