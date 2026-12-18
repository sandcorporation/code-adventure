package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;

/** docs/student-api.md 의 표가 API 표 JSON 에서 만든 것과 같다(같은 원본). 다르면 `./gradlew :engine:apiDocs`. */
class ApiDocsTest {
    @Test
    void docTableComesFromTheJson() throws Exception {
        String doc = Files.readString(Path.of(System.getProperty("student.api.doc")));
        assertEquals(ApiDocs.apply(doc, ApiTable.load()), doc, "docs/student-api.md 의 표가 student-api.json 과 다르다 — ./gradlew :engine:apiDocs");
    }
}
