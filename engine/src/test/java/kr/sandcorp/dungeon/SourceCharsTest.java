package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;

/**
 * 입구 글자 제한(#200 5). javac 와 판정기가 소스를 다르게 읽는 길(무시 글자·결합 부호·서로게이트·역슬래시 + u)을 셈이 아니라 허용 목록으로 막는다:
 * 인쇄 가능한 ASCII · 탭 · 줄바꿈 · 한글(음절·자모)만 받고 그 밖의 글자가 원문 어디든 있으면 거절.
 */
class SourceCharsTest {
    private static final Path LEVELS = Path.of(System.getProperty("levels.dir"));
    private static final String HEAD = "public class Solution extends Adventure {\n    @Override\n    public void run() {\n";
    private static final String TAIL = "    }\n}\n";

    private static String body(String lines) {
        return HEAD + lines + TAIL;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> rules() throws IOException {
        try (var in = SourceChars.class.getResourceAsStream("/kr/sandcorp/dungeon/student-code-rules.json")) {
            return (Map<String, Object>) Json.parse(new String(in.readAllBytes(), StandardCharsets.UTF_8));
        }
    }

    /** 화면(브라우저)이 읽는 정본 JSON 과 입구의 값이 갈리지 않는다: 허용 구간·두 거절 문장. */
    @Test
    @SuppressWarnings("unchecked")
    void rulesFileMatchesTheEntranceCheck() throws IOException {
        Map<String, Object> r = rules();
        List<Object> allowed = (List<Object>) r.get("allowed");
        assertEquals(SourceChars.ALLOWED.length, allowed.size());
        for (int i = 0; i < allowed.size(); i++) {
            String[] ends = ((String) allowed.get(i)).split("-");
            assertEquals(SourceChars.ALLOWED[i][0], Integer.parseInt(ends[0], 16));
            assertEquals(SourceChars.ALLOWED[i][1], Integer.parseInt(ends[1], 16));
        }
        Map<String, Object> messages = (Map<String, Object>) r.get("messages");
        assertEquals(SourceChars.UNICODE_ESCAPE_MESSAGE, messages.get("unicodeEscape"));
        assertEquals(SourceChars.NOT_ALLOWED_MESSAGE, messages.get("notAllowed"));
    }

    /** 우회 꼴: 모두 거절한다. 무시 글자·결합 부호·서로게이트는 글자 그대로, 나머지는 역슬래시 + u. */
    @Test
    void everyBypassShapeIsRefused() {
        List<String> shapes = new ArrayList<>(List.of(
                "        void go\u00ADwhile() { }\n", // 소프트 하이픈(javac 가 빼고 읽는 무시 글자)
                "        void go\u200Bwhile() { }\n", // 영폭 공백
                "        void go\u200Dwhile() { }\n", // 영폭 연결자
                "        void go\uFEFFwhile() { }\n", // BOM
                "        void go\u2060while() { }\n", // 워드 조이너
                "        void go\u0301while() { }\n", // 결합 부호
                "        void x\uD83D\uDE00() { }\n", // 서로게이트 쌍(이모지)
                "        void x\uD83D() { }\n", // 짝 없는 서로게이트
                "        // \u202E 방향 바꿈 글자\n",
                "        String s = \"caf\u00e9\";\n", // 글 안의 비한글 글자도 원문 어디든이다
                "        // \\u005c\\\\\\u000a while (true) { hero.step(); }\n",
                "        /*\\u005c\\u002a/ hero.turnLeft(); /**/\n",
                "        /*\\u002a/ hero.turnLeft(); /**/\n"));
        for (String shape : shapes) {
            assertNotNull(SourceChars.refusal(body(shape)), shape);
            assertFalse(SourceChars.readable(body(shape)), shape);
        }
        assertEquals(SourceChars.UNICODE_ESCAPE_MESSAGE, SourceChars.refusal(body("        char c = '\\u0041';\n")));
        assertEquals(SourceChars.NOT_ALLOWED_MESSAGE, SourceChars.refusal(body("        void go\u00ADwhile() { }\n")));
    }

    /** 낱글자: 제어 글자·DEL·CR·쪽 넘김·NBSP·전각·따옴표 모양 글자는 거절, 인쇄 ASCII·탭·LF 는 통과. */
    @Test
    void singleCharacters() {
        for (char c : new char[] {0x00, 0x08, 0x0B, 0x0C, '\r', 0x1B, 0x7F, 0x80, 0xA0, 0xAD, '\u201C', '\u2018', '\u00B7', '\u2014', '\uFF21', '\u0301', '\uD800', '\uDFFF', '\uE000', '\uFFFD'}) {
            assertFalse(SourceChars.allowed(c), "허용되면 안 된다: U+" + Integer.toHexString(c));
        }
        for (char c = 0x20; c <= 0x7E; c++) assertTrue(SourceChars.allowed(c), "" + c);
        assertTrue(SourceChars.allowed('\t'));
        assertTrue(SourceChars.allowed('\n'));
        assertEquals(-1, SourceChars.firstDisallowed("int a;\n\tint b;\n"));
        assertEquals(6, SourceChars.firstDisallowed("int a;\u00AD"));
    }

    /** 한글은 통과한다: 음절 식별자·글 안·주석·자모(첫가끝·호환 자모). */
    @Test
    void hangulPasses() {
        for (String ok : List.of(
                "        int 걸음수 = 3;\n",
                "        String 이름 = \"한글 문자열\";\n",
                "        // 한글 주석이에요 ㄱㄴㄷ ㅏㅓ\n",
                "        int \u1100\u1161\u11A8 = 1;\n", // 첫가끝 자모
                "        int \uA960 = 1;\n", // 자모 확장 A
                "        int \uD7B0 = 1;\n", // 자모 확장 B
                "        void 가기() { }\n")) {
            assertNull(SourceChars.refusal(body(ok)), ok);
        }
    }

    /** 안 보이는 한글 채움 글자와 미배정 자리는 거절하고, 구간 양 끝의 배정된 한글은 통과한다(#202 6). */
    @Test
    void invisibleHangulFillersAndUnassignedAreRefused() {
        int[] refused = {0x115F, 0x1160, 0x3164, 0x3130, 0x318F, 0xA97D, 0xA97E, 0xA97F, 0xD7C7, 0xD7C8, 0xD7C9, 0xD7CA, 0xD7FC, 0xD7FD, 0xD7FE, 0xD7FF};
        for (int cp : refused) {
            assertFalse(SourceChars.allowed((char) cp), "허용되면 안 된다: U+" + Integer.toHexString(cp));
            assertNotNull(SourceChars.refusal(body("        int a" + (char) cp + " = 1;\n")), "U+" + Integer.toHexString(cp));
        }
        assertNotNull(SourceChars.refusal(body("        int \u3164 = 1;\n")));
        int[] passed = {0x1100, 0x115E, 0x1161, 0x11FF, 0x3131, 0x3163, 0x3165, 0x318E, 0xA960, 0xA97C, 0xAC00, 0xD7A3, 0xD7B0, 0xD7C6, 0xD7CB, 0xD7FB};
        for (int cp : passed) assertTrue(SourceChars.allowed((char) cp), "허용돼야 한다: U+" + Integer.toHexString(cp));
    }

    /** 입구를 비켜 Simulation 까지 온 글도 코드를 읽는 별을 못 받는다: 모범 답에 소프트 하이픈 한 글자만 더해도 탈출 별이 없다. */
    @Test
    void simulationGivesNoConceptStarForUnreadableSource() throws Exception {
        String s = Files.readString(LEVELS.resolve("level-080.solution.java"));
        Level level = Level.parse(Files.readString(LEVELS.resolve("level-080.json")));
        Trace ok = Simulation.run(level, JavaSource.factory(s), s);
        assertEquals(Trace.StarState.EARNED, ok.star(Trace.Star.ESCAPE), "모범 답은 탈출 별을 받는다(비교 기준)");
        String tainted = s.replaceFirst("public void run\\(\\) \\{\n", "public void run() {\n        // \u00AD\n");
        assertTrue(tainted.contains("\u00AD"));
        Trace t = Simulation.run(level, JavaSource.factory(tainted), tainted);
        assertEquals(Trace.End.ESCAPED, t.end);
        assertEquals(Trace.StarState.MISSED, t.star(Trace.Star.ESCAPE));
    }

    /** 학생에게 나가는 글 — 모범 답·순진한 풀이·시작 코드(변형 판 포함)·힌트 뼈대(빈칸 표시 ▮ 만 빼고) — 가 모두 허용 목록 안이다(시작 코드를 그대로 내도 거절당하지 않는다). */
    @Test
    @SuppressWarnings("unchecked")
    void everyTextShownToStudentsIsInsideTheAllowList() throws IOException {
        List<Path> files;
        try (Stream<Path> s = Files.list(LEVELS)) {
            files = s.filter(p -> p.getFileName().toString().matches("level-\\d{3}\\.(json|solution\\.java|naive\\.java)")).sorted().toList();
        }
        assertTrue(files.size() >= 3 * 8, "levels/ 파일을 못 찾았다");
        List<String> bad = new ArrayList<>();
        for (Path f : files) {
            String text = Files.readString(f);
            List<String> shown = new ArrayList<>();
            if (f.getFileName().toString().endsWith(".json")) {
                Map<String, Object> level = (Map<String, Object>) Json.parse(text);
                if (level.get("startCode") instanceof String sc) shown.add(sc);
                if (level.get("hints") instanceof Map<?, ?> h && h.get("skeleton") instanceof String sk) shown.add(sk.replace("▮", ""));
                if (level.get("variants") instanceof List<?> vs) {
                    for (Object v : vs) if (v instanceof Map<?, ?> m && m.get("startCode") instanceof String sc) shown.add(sc);
                }
            } else {
                shown.add(text);
            }
            for (String s : shown) {
                int at = SourceChars.firstDisallowed(s);
                if (at >= 0) bad.add(f.getFileName() + ": U+" + Integer.toHexString(s.charAt(at)).toUpperCase() + " …" + s.substring(Math.max(0, at - 12), Math.min(s.length(), at + 12)).replace("\n", "⏎"));
            }
        }
        assertEquals(List.of(), bad, "허용 목록 밖 글자가 학생에게 나가는 글에 있다");
    }
}
