package kr.sandcorp.dungeon;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * 시작 코드(run 메서드만·멤버만)에 씌우는 숨은 머리(import·클래스 머리) 규칙의 JVM 쪽. 정본은 student-source.json 한 곳이고
 * 브라우저 편집기(`web/src/layout.ts` buildSource)도 같은 JSON 을 읽는다.
 */
public final class StudentSource {
    private static final String RESOURCE = "/kr/sandcorp/dungeon/student-source.json";
    private static final Pattern CLASS_HEADER = Pattern.compile("\\bclass\\s+\\w+[^{]*\\{");
    private static final Pattern RUN_HEADER = Pattern.compile("(?m)^public\\s+void\\s+run\\s*\\(");
    private static StudentSource cached;

    private final List<String> imports;
    private final String className;
    private final String superclass;

    private StudentSource(List<String> imports, String className, String superclass) {
        this.imports = imports;
        this.className = className;
        this.superclass = superclass;
    }

    public static synchronized StudentSource load() {
        if (cached == null) {
            try (InputStream in = StudentSource.class.getResourceAsStream(RESOURCE)) {
                if (in == null) throw new IllegalStateException(RESOURCE + " 가 없다");
                cached = parse(new String(in.readAllBytes(), StandardCharsets.UTF_8));
            } catch (IOException e) {
                throw new IllegalStateException(RESOURCE + " 를 못 읽었다", e);
            }
        }
        return cached;
    }

    @SuppressWarnings("unchecked")
    static StudentSource parse(String json) {
        Map<String, Object> m = (Map<String, Object>) Json.parse(json);
        List<String> imports = ((List<Object>) m.get("imports")).stream().map(String.class::cast).toList();
        return new StudentSource(imports, (String) m.get("className"), (String) m.get("superclass"));
    }

    /** `import a.b.*;\n` 줄들(맨 뒤 빈 줄 없음). */
    public String header() {
        StringBuilder b = new StringBuilder();
        for (String i : imports) b.append("import ").append(i).append(";\n");
        return b.toString();
    }

    public List<String> imports() {
        return imports;
    }

    /**
     * startCode 로 학생 파일 전체 글을 만든다. 클래스·파일이면 그대로, 멤버뿐이면 틀을 씌운다.
     * `@Override` 는 `run()` 메서드 앞에만 붙이고(보조 메서드에 붙이면 컴파일이 안 된다), 이미 붙어 있으면 하나 더 붙이지 않는다.
     */
    public String wrap(String startCode) {
        if (CLASS_HEADER.matcher(startCode).find()) return startCode;
        startCode = withRunOverride(startCode);
        StringBuilder body = new StringBuilder();
        for (String line : startCode.split("\n", -1)) {
            if (body.length() > 0) body.append('\n');
            if (!line.isEmpty()) body.append("    ");
            body.append(line);
        }
        return header() + "\npublic class " + className + " extends " + superclass + " {\n" + body + "\n}\n";
    }

    private static String withRunOverride(String code) {
        java.util.regex.Matcher m = RUN_HEADER.matcher(code);
        if (!m.find()) return code;
        if (code.substring(0, m.start()).stripTrailing().endsWith("@Override")) return code;
        return code.substring(0, m.start()) + "@Override\n" + code.substring(m.start());
    }
}
