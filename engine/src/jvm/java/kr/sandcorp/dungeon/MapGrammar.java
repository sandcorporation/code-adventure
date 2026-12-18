package kr.sandcorp.dungeon;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * 층별 지도 문법(levels/map-grammar.json): 층마다 판 크기·방 수·갈림 수의 범위와 고유 장치, 그 장치가 기대는 학생 API 가 열리는 단계.
 * 판 크기 상한과 턴 상한도 이 파일에 있다. 측정기({@link MapStats})가 잰 값이 범위 안인지 {@link #violations} 로 본다.
 */
public final class MapGrammar {
    public record Range(int min, int max) {
        public boolean has(int v) {
            return v >= min && v <= max;
        }

        @Override
        public String toString() {
            return min == max ? String.valueOf(min) : min + "–" + max;
        }
    }

    /** 고유 장치가 기대는 학생 API 한 줄: 표의 id 와 처음 열리는 단계(그 층 첫 사용 단계). */
    public record Api(String id, int since) {}

    /** {@code pending} 은 아직 API 표에 없는 API 를 기다리는 티켓(없으면 null). */
    public record Floor(int floor, String place, Range width, Range height, Range rooms, Range forks, String device,
            List<Api> api, String pending) {}

    public final int maxWidth;
    public final int maxHeight;
    public final int maxTurnLimit;
    public final List<Floor> floors;

    private MapGrammar(int maxWidth, int maxHeight, int maxTurnLimit, List<Floor> floors) {
        this.maxWidth = maxWidth;
        this.maxHeight = maxHeight;
        this.maxTurnLimit = maxTurnLimit;
        this.floors = floors;
    }

    @SuppressWarnings("unchecked")
    public static MapGrammar parse(String json) {
        Map<String, Object> root = (Map<String, Object>) Json.parse(json);
        List<Floor> floors = new ArrayList<>();
        for (Object o : (List<Object>) root.get("floors")) {
            Map<String, Object> f = (Map<String, Object>) o;
            List<Api> api = new ArrayList<>();
            for (Object a : (List<Object>) f.get("api")) {
                Map<String, Object> m = (Map<String, Object>) a;
                api.add(new Api((String) m.get("id"), ((Long) m.get("since")).intValue()));
            }
            floors.add(new Floor(((Long) f.get("floor")).intValue(), (String) f.get("place"), range(f.get("width")), range(f.get("height")),
                    range(f.get("rooms")), range(f.get("forks")), (String) f.get("device"), List.copyOf(api), (String) f.get("pending")));
        }
        return new MapGrammar(((Long) root.get("maxWidth")).intValue(), ((Long) root.get("maxHeight")).intValue(),
                ((Long) root.get("maxTurnLimit")).intValue(), List.copyOf(floors));
    }

    private static Range range(Object o) {
        List<?> l = (List<?>) o;
        return new Range(((Long) l.get(0)).intValue(), ((Long) l.get(1)).intValue());
    }

    public Floor floor(int floor) {
        return floors.get(floor - 1);
    }

    /**
     * 단계 하나가 어긋난 곳을 줄로 돌려준다(빈 목록 = 문법 안). 판 크기·방 수·갈림 수는 기본 판으로 재고,
     * 변형 판은 판 크기 상한만, 턴 한도는 기본 판·변형 판 모두 본다.
     *
     * @param number 단계 번호(1–200)
     */
    public List<String> violations(int number, Level level) {
        Floor f = floor(DifficultyCurve.floorOf(number));
        MapStats m = MapStats.of(level);
        List<String> bad = new ArrayList<>();
        if (!f.width().has(m.width())) bad.add("가로 " + m.width() + " 이 " + f.width() + " 밖");
        if (!f.height().has(m.height())) bad.add("세로 " + m.height() + " 이 " + f.height() + " 밖");
        if (!f.rooms().has(m.rooms())) bad.add("방 " + m.rooms() + " 이 " + f.rooms() + " 밖");
        if (!f.forks().has(m.forks())) bad.add("갈림 " + m.forks() + " 이 " + f.forks() + " 밖");
        if (level.turnLimit > maxTurnLimit) bad.add("턴 한도 " + level.turnLimit + " 이 상한 " + maxTurnLimit + " 초과");
        for (Level v : level.variants) {
            if (v.width > maxWidth || v.height > maxHeight) {
                bad.add("변형 「" + v.variantName + "」 판 " + v.width + "×" + v.height + " 이 상한 " + maxWidth + "×" + maxHeight + " 초과");
            }
            if (v.turnLimit > maxTurnLimit) bad.add("변형 「" + v.variantName + "」 턴 한도 " + v.turnLimit + " 이 상한 " + maxTurnLimit + " 초과");
        }
        return bad;
    }
}
