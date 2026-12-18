package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;

/** 저장소 전체에 걸린 규칙. 모듈 시험이 아니라서 루트 프로젝트에 둔다. */
class RepoRulesTest {
    private static final Path ROOT = Path.of(System.getProperty("repo.root"));
    private static final Set<String> SKIP_DIRS = Set.of(".git", ".gradle", ".cache", "build", "node_modules", "dist", "vendor");
    // 제품 이름(가제)의 꼴들. 저장소 주소 sandcorporation/code-adventure 는 이름이 아니라 주소라서 먼저 걷어낸다.
    private static final Pattern REPO_SLUG = Pattern.compile("sandcorporation/code-adventure");
    private static final Pattern PRODUCT_NAME = Pattern.compile("code[\\s_-]*adventure|코드\\s*어드벤처", Pattern.CASE_INSENSITIVE);

    @Test
    void productNameAppearsOnlyInBrandJson() throws IOException {
        Path brand = ROOT.resolve("brand.json");
        assertTrue(Files.exists(brand), "brand.json 이 없다");
        String name = BrandName.read(Files.readString(brand));
        assertTrue(PRODUCT_NAME.matcher(name).find(), "brand.json 의 name 이 시험의 이름 꼴과 다르다: " + name);

        List<String> hits = new ArrayList<>();
        for (Path file : textFiles()) {
            if (file.equals(brand)) continue;
            String text = REPO_SLUG.matcher(Files.readString(file, StandardCharsets.UTF_8)).replaceAll("");
            if (PRODUCT_NAME.matcher(text).find()) hits.add(ROOT.relativize(file).toString());
        }
        assertTrue(hits.isEmpty(), "제품 이름이 brand.json 밖에 있다: " + hits);
    }

    private static List<Path> textFiles() throws IOException {
        List<Path> out = new ArrayList<>();
        try (Stream<Path> walk = Files.walk(ROOT)) {
            walk.filter(Files::isRegularFile)
                    .filter(p -> ROOT.relativize(p).getNameCount() > 0)
                    .filter(p -> {
                        for (Path part : ROOT.relativize(p)) if (SKIP_DIRS.contains(part.toString())) return false;
                        return true;
                    })
                    .filter(RepoRulesTest::isText)
                    .forEach(out::add);
        }
        return out;
    }

    private static boolean isText(Path p) {
        String n = p.getFileName().toString();
        if (n.equals("gradle-wrapper.jar") || n.equals("package-lock.json")) return false;
        return !n.matches(".*\\.(png|jpg|jpeg|gif|webp|glb|gltf|bin|wasm|jar|ico|woff2?)$");
    }

    /** brand.json 의 "name" 값만 꺼내는 최소 읽기(엔진 Json 을 쓰지 않아 모듈 경계를 지킨다). */
    private static final class BrandName {
        static String read(String json) {
            var m = Pattern.compile("\"name\"\\s*:\\s*\"([^\"]*)\"").matcher(json);
            assertTrue(m.find(), "brand.json 에 name 이 없다");
            return m.group(1);
        }
    }
}
