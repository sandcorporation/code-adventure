package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

/**
 * levels/level.schema.json(정본)으로 모든 단계 파일을 검사한다. 모르는 칸은 실패.
 * 검사기는 이 스키마가 쓰는 JSON Schema 부분집합만 안다: type·enum·const·oneOf·properties·required·
 * additionalProperties·items·$ref(`#/properties/…` 꼴)·minItems·maxItems·minProperties·minimum·minLength·pattern.
 */
class LevelSchemaTest {
    private static final Path LEVELS = Path.of(System.getProperty("levels.dir"));
    private static final Pattern CLASS_HEADER = Pattern.compile("\\bclass\\s+\\w+[^{]*\\{");

    private static Map<String, Object> ROOT;

    @SuppressWarnings("unchecked")
    private static Map<String, Object> schema() throws IOException {
        ROOT = (Map<String, Object>) Json.parse(Files.readString(LEVELS.resolve("level.schema.json")));
        return ROOT;
    }

    static Stream<String> levelFiles() throws IOException {
        try (Stream<Path> files = Files.list(LEVELS)) {
            return files.map(p -> p.getFileName().toString()).filter(n -> n.matches("level-\\d{3}\\.json")).sorted().toList().stream();
        }
    }

    @ParameterizedTest(name = "{0} 은 스키마를 지킨다")
    @MethodSource("levelFiles")
    void levelMatchesSchema(String file) throws Exception {
        Object data = Json.parse(Files.readString(LEVELS.resolve(file)));
        List<String> errors = new ArrayList<>();
        validate(schema(), data, "$", errors);
        assertTrue(errors.isEmpty(), file + ": " + errors);
        assertEquals(file.replace(".json", ""), ((Map<?, ?>) data).get("id"), "파일 이름과 id 가 다르다");
    }

    @ParameterizedTest(name = "{0} 시작 코드는 보이는 범위에 맞는 모양")
    @MethodSource("levelFiles")
    void startCodeShapeMatchesVisible(String file) throws Exception {
        Map<?, ?> d = (Map<?, ?>) Json.parse(Files.readString(LEVELS.resolve(file)));
        String code = (String) d.get("startCode");
        String visible = (String) d.get("visible");
        boolean wrapped = CLASS_HEADER.matcher(code).find() || code.contains("import ");
        if (visible.equals("file")) {
            assertTrue(code.startsWith("import kr.sandcorp.dungeon.*;") && CLASS_HEADER.matcher(code).find(),
                    file + ": file 은 import 로 시작하는 파일 전체");
        } else {
            assertFalse(wrapped, file + ": " + visible + " 은 클래스 안쪽(멤버)만 담는다 — import·클래스 머리 없음");
        }
        assertTrue(code.contains("void run()"), file + ": startCode 에 run() 이 있어야 한다");
        if (visible.equals("run")) assertTrue(code.startsWith("public void run()"), file + ": run 은 run() 메서드 하나만");
    }

    /** 보스방(층의 20번 자리) 시작 코드는 run() 안에 「N층 보스방이에요.」로 여는 머리 주석을 둔다(1-20 꼴). */
    @ParameterizedTest(name = "{0} 보스방 시작 코드는 머리 주석으로 연다")
    @MethodSource("levelFiles")
    void bossStartCodeOpensWithAHeaderComment(String file) throws Exception {
        int n = Integer.parseInt(file.substring("level-".length(), "level-".length() + 3));
        if (n > 200 || n % 20 != 0) return;
        Map<?, ?> d = (Map<?, ?>) Json.parse(Files.readString(LEVELS.resolve(file)));
        String code = (String) d.get("startCode");
        String floor = (n / 20) + "층 보스방이에요.";
        if (n == 20) floor = "첫 보스방이에요.";
        assertTrue(code.contains("// " + floor), file + ": 시작 코드에 「// " + floor + "」 머리 주석이 있어야 한다");
        int run = code.indexOf("void run()");
        assertTrue(code.indexOf("// " + floor) > run, file + ": 머리 주석은 run() 안에 둔다");
    }

    /** 시작 코드의 들여쓰기: 줄마다 여는 중괄호 수(닫는 중괄호 줄은 하나 덜)만큼 네 칸씩, 탭 없이. switch 의 case 줄을 쓰는 코드는 case 몸통 들여쓰기가 자유라 건너뛴다. */
    @ParameterizedTest(name = "{0} 시작 코드는 중괄호 깊이대로 네 칸씩 들여쓴다")
    @MethodSource("levelFiles")
    void startCodeIndentationFollowsBraceDepth(String file) throws Exception {
        Map<?, ?> d = (Map<?, ?>) Json.parse(Files.readString(LEVELS.resolve(file)));
        List<String> bad = startCodeIndentationProblems((String) d.get("startCode"));
        assertTrue(bad.isEmpty(), file + ": 시작 코드 들여쓰기가 중괄호 깊이와 어긋난다 — " + bad);
    }

    static List<String> startCodeIndentationProblems(String code) {
        List<String> bad = new ArrayList<>();
        if (code.matches("(?s).*\\n\\s*(case |default:).*")) return bad;
        int depth = 0;
        String[] lines = code.split("\n", -1);
        for (int i = 0; i < lines.length; i++) {
            String l = lines[i];
            String t = l.strip();
            if (t.isEmpty()) continue;
            if (l.indexOf('\t') >= 0) bad.add((i + 1) + "줄에 탭");
            int want = 4 * (depth - (t.startsWith("}") ? 1 : 0));
            int have = l.length() - l.stripLeading().length();
            if (have != want) bad.add((i + 1) + "줄 " + have + "칸(기대 " + want + "칸)");
            depth += l.chars().filter(c -> c == '{').count() - l.chars().filter(c -> c == '}').count();
        }
        return bad;
    }

    @Test
    void startCodeIndentationCheckCatchesTheOldFourFiveShape() {
        assertTrue(startCodeIndentationProblems("public void run() {\n    while (hero.canStep()) {\n    hero.step();\n    }\n}").size() == 1);
        assertTrue(startCodeIndentationProblems("public void run() {\n    while (hero.canStep()) {\n        hero.step();\n    }\n}").isEmpty());
    }

    @Test
    void unknownFieldFailsTheSchema() throws Exception {
        String text = Files.readString(LEVELS.resolve("level-001.json")).replaceFirst("\\{", "{\"hidden\": true,");
        List<String> errors = new ArrayList<>();
        validate(schema(), Json.parse(text), "$", errors);
        assertTrue(errors.stream().anyMatch(e -> e.contains("hidden")), errors.toString());
        errors.clear();
        text = Files.readString(LEVELS.resolve("level-001.json")).replace("\"escape\": true", "\"extra\": 1, \"escape\": true");
        validate(schema(), Json.parse(text), "$", errors);
        assertFalse(errors.isEmpty(), "stars 안의 모르는 칸도 실패해야 한다");
    }

    // ---- 부분집합 검사기 ----

    @SuppressWarnings("unchecked")
    private static void validate(Map<String, Object> s, Object v, String at, List<String> err) {
        if (s.get("$ref") instanceof String ref) { // "#/properties/monsters" 꼴만 안다
            Object target = ROOT;
            for (String part : ref.substring(2).split("/")) target = ((Map<String, Object>) target).get(part);
            s = (Map<String, Object>) target;
        }
        if (s.containsKey("const") && !s.get("const").equals(v)) err.add(at + " 은 " + s.get("const") + " 이어야 한다");
        if (s.get("enum") instanceof List<?> e && !e.contains(v)) err.add(at + " 은 " + e + " 중 하나여야 한다 (" + v + ")");
        if (s.containsKey("type") && !typeOk(s.get("type"), v)) {
            err.add(at + " 형이 다르다: " + s.get("type") + " (" + (v == null ? "null" : v.getClass().getSimpleName()) + ")");
            return;
        }
        if (s.get("oneOf") instanceof List<?> alts) {
            int ok = 0;
            for (Object a : alts) {
                List<String> sub = new ArrayList<>();
                validate((Map<String, Object>) a, v, at, sub);
                if (sub.isEmpty()) ok++;
            }
            if (ok != 1) err.add(at + " 은 oneOf 에서 " + ok + "개와 맞는다");
        }
        if (v instanceof String str) {
            if (s.get("minLength") instanceof Long n && str.length() < n) err.add(at + " 이 너무 짧다");
            if (s.get("pattern") instanceof String p && !Pattern.compile(p).matcher(str).find()) err.add(at + " 이 패턴 " + p + " 와 다르다");
        }
        if (v instanceof Long n && s.get("minimum") instanceof Long min && n < min) err.add(at + " 이 " + min + " 보다 작다");
        if (v instanceof List<?> list) {
            if (s.get("minItems") instanceof Long n && list.size() < n) err.add(at + " 항목이 " + n + " 개보다 적다");
            if (s.get("maxItems") instanceof Long n && list.size() > n) err.add(at + " 항목이 " + n + " 개보다 많다");
            if (s.get("items") instanceof Map<?, ?> item) {
                for (int i = 0; i < list.size(); i++) validate((Map<String, Object>) item, list.get(i), at + "[" + i + "]", err);
            }
        }
        if (v instanceof Map<?, ?> obj) {
            Map<String, Object> props = (Map<String, Object>) s.getOrDefault("properties", Map.of());
            if (s.get("required") instanceof List<?> req) {
                for (Object r : req) if (!obj.containsKey(r)) err.add(at + " 에 필수 칸 " + r + " 이 없다");
            }
            if (s.get("minProperties") instanceof Long n && obj.size() < n) err.add(at + " 칸이 " + n + " 개보다 적다");
            for (Map.Entry<?, ?> e : obj.entrySet()) {
                String key = (String) e.getKey();
                if (props.containsKey(key)) validate((Map<String, Object>) props.get(key), e.getValue(), at + "." + key, err);
                else if (Boolean.FALSE.equals(s.get("additionalProperties"))) err.add(at + " 에 모르는 칸 " + key);
            }
        }
    }

    private static boolean typeOk(Object type, Object v) {
        if (type instanceof List<?> ts) return ts.stream().anyMatch(t -> typeOk(t, v));
        return switch ((String) type) {
            case "null" -> v == null;
            case "boolean" -> v instanceof Boolean;
            case "integer" -> v instanceof Long;
            case "string" -> v instanceof String;
            case "array" -> v instanceof List;
            case "object" -> v instanceof Map;
            default -> throw new IllegalArgumentException("검사기가 모르는 type " + type);
        };
    }
}
