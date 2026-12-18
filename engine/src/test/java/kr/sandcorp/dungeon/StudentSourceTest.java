package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import org.junit.jupiter.api.Test;

/** 숨은 머리 규칙: 정본 JSON 한 곳, 웹 buildSource 와 같은 입력·기대 글(wrap-cases.json), 학생 API 가 여는 java.util 형을 덮는다. */
class StudentSourceTest {
    private static final Path CASES = Path.of(System.getProperty("levels.dir")).getParent()
            .resolve("engine/src/test/resources/kr/sandcorp/dungeon/wrap-cases.json");

    @Test
    @SuppressWarnings("unchecked")
    void wrapMakesTheSharedCases() throws Exception {
        StudentSource src = StudentSource.load();
        for (Object o : (List<Object>) Json.parse(Files.readString(CASES))) {
            Map<String, Object> c = (Map<String, Object>) o;
            String expected = ((String) c.get("expected")).replace("${header}", src.header());
            assertEquals(expected, src.wrap((String) c.get("startCode")), (String) c.get("name"));
        }
    }

    @Test
    void headerImportsEveryPackageTheStudentApiOpens() {
        StudentSource src = StudentSource.load();
        assertTrue(src.imports().contains("kr.sandcorp.dungeon.*"), src.imports().toString());
        Set<String> packages = new TreeSet<>();
        for (ApiTable.Entry e : ApiTable.load().entries) if (e.pkg() != null && !e.pkg().equals("java.lang")) packages.add(e.pkg());
        assertTrue(!packages.isEmpty(), "학생 API 표에 package 가 있는 형이 없다");
        for (ApiTable.Entry e : ApiTable.load().entries) {
            if ("java.util".equals(e.pkg())) {
                assertTrue(ClassAllowlist.allowed("java/util/" + e.id(), Set.of()), e.id() + " 는 학생 API 표에 있지만 ClassAllowlist 가 막는다");
            }
        }
        for (String p : packages) assertTrue(src.imports().contains(p + ".*"), p + " 를 숨은 머리가 import 하지 않는다: " + src.imports());
    }
}
