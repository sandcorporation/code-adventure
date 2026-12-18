package kr.sandcorp.dungeon;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashSet;
import java.util.Set;

/** docs/student-api.md 의 표를 API 표 JSON 에서 만든다. {@code ./gradlew :engine:apiDocs} 로 문서를 다시 쓴다. */
public final class ApiDocs {
    public static final String BEGIN = "<!-- api-table:begin (student-api.json 에서 생성. 손으로 고치지 않는다) -->";
    public static final String END = "<!-- api-table:end -->";

    private ApiDocs() {}

    /** 챕터마다 표 하나: 종류 · id · 모양 · 처음 열리는 단계 · 설명. */
    public static String render(ApiTable table) {
        StringBuilder b = new StringBuilder();
        Set<Integer> chapters = new LinkedHashSet<>();
        for (ApiTable.Entry e : table.entries) chapters.add(e.chapter());
        chapters.stream().sorted().forEach(ch -> {
            b.append(ch == 0 ? "### 열리지 않음\n\n" : "### 챕터 " + ch + " (" + ((ch - 1) * 20 + 1) + "단계부터)\n\n");
            b.append("| 종류 | id | 모양 | 단계 | 설명 |\n|---|---|---|---|---|\n");
            for (ApiTable.Entry e : table.entries) {
                if (e.chapter() != ch) continue;
                b.append("| ").append(e.kind()).append(" | `").append(e.id()).append("` | `")
                        .append(e.owner() != null && e.isMember() ? e.owner() + "." : "").append(e.label())
                        .append("` | ").append(e.since() == null ? "—" : e.since().toString()).append(" | ")
                        .append(e.detail().replace("|", "\\|")).append(e.free() ? " (형이 열리면 같이)" : "").append(" |\n");
            }
            b.append('\n');
        });
        return b.toString();
    }

    /** 문서 글에서 표 자리(BEGIN~END 사이)를 새 표로 바꾼다. */
    public static String apply(String doc, ApiTable table) {
        int from = doc.indexOf(BEGIN);
        int to = doc.indexOf(END);
        if (from < 0 || to < from) throw new IllegalArgumentException("문서에 표 자리 표시(" + BEGIN + " … " + END + ")가 없다");
        return doc.substring(0, from + BEGIN.length()) + "\n\n" + render(table) + doc.substring(to);
    }

    public static void main(String[] args) throws IOException {
        Path doc = Path.of(args[0]);
        Files.writeString(doc, apply(Files.readString(doc), ApiTable.load()));
    }
}
