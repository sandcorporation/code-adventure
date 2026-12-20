package kr.sandcorp.dungeon;

import java.util.ArrayList;
import java.util.List;

/** 한 번 실행의 기록. 화면·되감기·결과 화면은 이것만 읽는다. 형식은 docs/trace-format.md. */
public final class Trace {
    public enum End {
        ESCAPED("escaped"), FAILED("failed"), TIMEOUT("timeout"), EXCEPTION("exception");

        public final String json;

        End(String json) {
            this.json = json;
        }
    }

    public enum Star {
        ESCAPE("escape"), TREASURE("treasure"), CODE("code");

        public final String json;

        Star(String json) {
            this.json = json;
        }
    }

    /** earned 받음, missed 놓침, pending 아직 판정 규칙이 없는 자리. */
    public enum StarState {
        EARNED, MISSED, PENDING
    }

    /** id·state 는 몬스터·문·함정 변화에만, value 는 답한 수({@code answer})에만 쓴다(없으면 null). */
    public record Change(String type, Pos from, Pos to, Dir fromDir, Dir toDir, String id, String state, Integer value) {
        public Change(String type, Pos from, Pos to, Dir fromDir, Dir toDir) {
            this(type, from, to, fromDir, toDir, null, null, null);
        }

        public Change(String type, Pos from, Pos to, Dir fromDir, Dir toDir, String id, String state) {
            this(type, from, to, fromDir, toDir, id, state, null);
        }

        String json() {
            StringBuilder b = new StringBuilder("{\"type\":").append(Json.quote(type));
            if (id != null) b.append(",\"id\":").append(Json.quote(id));
            if (state != null) b.append(",\"state\":").append(Json.quote(state));
            if (from != null) b.append(",\"from\":").append(pos(from));
            if (to != null) b.append(",\"to\":").append(pos(to));
            if (fromDir != null) b.append(",\"fromDir\":").append(Json.quote(fromDir.name()));
            if (toDir != null) b.append(",\"toDir\":").append(Json.quote(toDir.name()));
            if (value != null) b.append(",\"value\":").append(value);
            return b.append('}').toString();
        }
    }

    /** n 은 1부터. line 은 학생 코드 소스 줄 번호(모르면 -1). hero 는 이 턴이 끝난 뒤의 모습. */
    public record Turn(int n, int line, String action, Pos heroPos, Dir heroDir, List<Change> changes) {
        String json() {
            StringBuilder b = new StringBuilder();
            b.append("{\"n\":").append(n).append(",\"line\":").append(line);
            b.append(",\"action\":").append(Json.quote(action));
            b.append(",\"hero\":{\"x\":").append(heroPos.x()).append(",\"y\":").append(heroPos.y())
                    .append(",\"dir\":").append(Json.quote(heroDir.name())).append('}');
            b.append(",\"changes\":[");
            for (int k = 0; k < changes.size(); k++) {
                if (k > 0) b.append(',');
                b.append(changes.get(k).json());
            }
            return b.append("]}").toString();
        }
    }

    /** 놓친 변형 판에서 돌린 기록. 판의 지도·장치는 단계 파일의 변형 칸이 정본이다. */
    public record WorldRun(String name, Trace trace) {}

    public final String levelId;
    /** 첫 턴 전 세계의 몬스터·문·함정 모습(JSON 조각). */
    String initialJson = "{}";
    public final List<Turn> turns = new ArrayList<>();
    public End end;
    public String message;
    /** {@code exception} 으로 끝났을 때 예외가 난 학생 소스 줄(1부터). 모르면 -1(브라우저에서 학생 코드 안의 예외 등). */
    public int exceptionLine = -1;
    public final StarState[] stars = {StarState.PENDING, StarState.PENDING, StarState.PENDING};
    /** 놓친 별의 빠진 이유 한 줄. 놓치지 않은 별은 null. */
    public final String[] starReasons = new String[3];
    /** 보물을 못 주운 세계 변형 판의 이름(없으면 빈 목록). 기본 판에서 보물 별 조건을 채웠을 때만 변형 판을 돌린다(보스방은 기본 판에서 출구에 닿았을 때 돌린다 — 아래 {@link #missedEscapeWorlds}). */
    public final List<String> missedWorlds = new ArrayList<>();
    /** 보스방({@link Level#boss})에서 출구에 닿지 못한 변형 판의 이름. 있으면 탈출 별은 놓친 것이다. 보스방이 아니거나 모든 판에서 탈출했으면 비어 있다. */
    public final List<String> missedEscapeWorlds = new ArrayList<>();
    /** {@link #missedWorlds}·{@link #missedEscapeWorlds} 에 든 판마다 그 판에서 돌린 기록(두 목록에 다 든 판은 한 번, 놓친 판 이름을 먼저 늘어놓은 순서가 아니라 변형 순서). 결과 화면이 놓친 판을 다시 보여 주려고 싣는다. 별·놓친 이유는 없다. */
    public final List<WorldRun> worldRuns = new ArrayList<>();
    /** 기본 판에서 못 주운 열쇠의 번호(주워야 하는 순서대로, 없으면 빈 목록). */
    public final List<Integer> missedKeys = new ArrayList<>();

    Trace(String levelId) {
        this.levelId = levelId;
    }

    public StarState star(Star s) {
        return stars[s.ordinal()];
    }

    public int earnedStars() {
        int c = 0;
        for (StarState s : stars) if (s == StarState.EARNED) c++;
        return c;
    }

    public int missedStars() {
        int c = 0;
        for (StarState s : stars) if (s == StarState.MISSED) c++;
        return c;
    }

    private void turnsAndEndJson(StringBuilder b) {
        b.append(",\"turns\":[");
        for (int k = 0; k < turns.size(); k++) {
            if (k > 0) b.append(',');
            b.append(turns.get(k).json());
        }
        b.append("],\"end\":{\"reason\":").append(Json.quote(end.json)).append(",\"turns\":").append(turns.size());
        b.append(",\"message\":").append(message == null ? "null" : Json.quote(message));
        if (end == End.EXCEPTION && exceptionLine > 0) b.append(",\"line\":").append(exceptionLine);
        b.append('}');
    }

    public String toJson() {
        StringBuilder b = new StringBuilder("{\"schema\":1,\"level\":").append(Json.quote(levelId));
        b.append(",\"initial\":").append(initialJson);
        turnsAndEndJson(b);
        b.append(",\"stars\":{");
        for (Star s : Star.values()) {
            if (s.ordinal() > 0) b.append(',');
            b.append(Json.quote(s.json)).append(':').append(Json.quote(stars[s.ordinal()].name().toLowerCase()));
        }
        b.append("},\"missed\":{");
        boolean first = true;
        for (Star s : Star.values()) {
            if (starReasons[s.ordinal()] == null) continue;
            if (!first) b.append(',');
            first = false;
            b.append(Json.quote(s.json)).append(':').append(Json.quote(starReasons[s.ordinal()]));
        }
        b.append('}');
        if (!missedWorlds.isEmpty()) {
            b.append(",\"missedWorlds\":[");
            for (int k = 0; k < missedWorlds.size(); k++) {
                if (k > 0) b.append(',');
                b.append(Json.quote(missedWorlds.get(k)));
            }
            b.append(']');
        }
        if (!missedEscapeWorlds.isEmpty()) {
            b.append(",\"missedEscapeWorlds\":[");
            for (int k = 0; k < missedEscapeWorlds.size(); k++) {
                if (k > 0) b.append(',');
                b.append(Json.quote(missedEscapeWorlds.get(k)));
            }
            b.append(']');
        }
        if (!worldRuns.isEmpty()) {
            b.append(",\"worldRuns\":[");
            for (int k = 0; k < worldRuns.size(); k++) {
                if (k > 0) b.append(',');
                WorldRun w = worldRuns.get(k);
                b.append("{\"name\":").append(Json.quote(w.name())).append(",\"initial\":").append(w.trace().initialJson);
                w.trace().turnsAndEndJson(b);
                b.append('}');
            }
            b.append(']');
        }
        if (!missedKeys.isEmpty()) {
            b.append(",\"missedKeys\":[");
            for (int k = 0; k < missedKeys.size(); k++) {
                if (k > 0) b.append(',');
                b.append(missedKeys.get(k));
            }
            b.append(']');
        }
        return b.append('}').toString();
    }

    public String starReason(Star s) {
        return starReasons[s.ordinal()];
    }

    private static String pos(Pos p) {
        return "{\"x\":" + p.x() + ",\"y\":" + p.y() + "}";
    }
}
