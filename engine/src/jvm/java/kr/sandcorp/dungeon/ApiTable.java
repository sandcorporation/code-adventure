package kr.sandcorp.dungeon;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 학생 API 정본 표. 원본은 리소스 {@code kr/sandcorp/dungeon/student-api.json} 하나이고,
 * docs/student-api.md 의 표·편집기 자동완성·모범 답안 검사({@link ApiCheck})가 모두 이것에서 나온다.
 */
public final class ApiTable {
    public static final String RESOURCE = "/kr/sandcorp/dungeon/student-api.json";

    /**
     * 표의 한 줄.
     *
     * @param id 단계 데이터 {@code api} 에 적는 이름. 같은 id 의 줄(겹쳐 쓴 메서드)은 {@code since} 가 같다
     * @param kind method · type · constant · syntax · event · override
     * @param owner {@code .} 앞 이름(멤버일 때): hero · Enemy · List ... 이벤트는 Adventure
     * @param since 처음 열리는 단계 번호. null 이면 어느 단계에도 아직 열리지 않았다
     * @param free true 면 owner 형이 열려 있을 때 따로 {@code api} 에 적지 않아도 열린다
     */
    public record Entry(String id, String kind, String owner, String label, String detail, String snippet, Integer since,
            List<Param> params, String returns, boolean free, String pkg) {
        public boolean isMember() {
            return owner != null && !kind.equals("event");
        }

        /** 메서드·이벤트 이름(label 의 괄호 앞). */
        public String name() {
            int k = label.indexOf('(');
            return k < 0 ? label : label.substring(0, k);
        }

        public int chapter() {
            return since == null ? 0 : (since - 1) / 20 + 1;
        }
    }

    public record Param(String name, String type, String meaning) {}

    private static ApiTable cached;

    public final List<Entry> entries;

    private ApiTable(List<Entry> entries) {
        this.entries = entries;
    }

    public static synchronized ApiTable load() {
        if (cached == null) {
            try (InputStream in = ApiTable.class.getResourceAsStream(RESOURCE)) {
                if (in == null) throw new IllegalStateException("리소스가 없다: " + RESOURCE);
                cached = parse(new String(in.readAllBytes(), StandardCharsets.UTF_8));
            } catch (IOException e) {
                throw new IllegalStateException(e);
            }
        }
        return cached;
    }

    @SuppressWarnings("unchecked")
    public static ApiTable parse(String json) {
        Map<String, Object> root = (Map<String, Object>) Json.parse(json);
        List<Entry> out = new ArrayList<>();
        for (Object o : (List<Object>) root.get("entries")) {
            Map<String, Object> e = (Map<String, Object>) o;
            List<Param> params = new ArrayList<>();
            if (e.get("params") instanceof List<?> ps) {
                for (Object p : ps) {
                    Map<String, Object> m = (Map<String, Object>) p;
                    params.add(new Param((String) m.get("name"), (String) m.get("type"), (String) m.get("meaning")));
                }
            }
            out.add(new Entry((String) e.get("id"), (String) e.get("kind"), (String) e.get("owner"),
                    (String) e.get("label"), (String) e.get("detail"), (String) e.get("snippet"),
                    e.get("since") instanceof Long n ? n.intValue() : null, List.copyOf(params),
                    (String) e.get("returns"), Boolean.TRUE.equals(e.get("free")), (String) e.get("package")));
        }
        return new ApiTable(List.copyOf(out));
    }

    /** 같은 id 의 줄들(겹쳐 쓴 메서드는 둘 이상). */
    public List<Entry> byId(String id) {
        return entries.stream().filter(e -> e.id().equals(id)).toList();
    }

    public boolean has(String id) {
        return entries.stream().anyMatch(e -> e.id().equals(id));
    }

    public Entry type(String name) {
        return entries.stream().filter(e -> e.kind().equals("type") && e.id().equals(name)).findFirst().orElse(null);
    }

    /** id 가 {@code open}(단계의 api 목록)으로 열려 있나. free 줄은 owner 형이 열려 있으면 열린 것이다. */
    public boolean isOpen(String id, Set<String> open) {
        if (open.contains(id)) return true;
        for (Entry e : byId(id)) if (e.free() && open.contains(e.owner())) return true;
        return false;
    }
}
