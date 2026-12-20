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
import org.junit.jupiter.api.io.TempDir;

/** 저장소 전체에 걸린 규칙. 모듈 시험이 아니라서 루트 프로젝트에 둔다. */
class RepoRulesTest {
    private static final Path ROOT = Path.of(System.getProperty("repo.root"));
    private static final Set<String> SKIP_DIRS = Set.of(".git", ".gradle", ".cache", "build", "node_modules", "dist", "vendor");
    // 저장소 주소 sandcorporation/code-adventure 는 이름이 아니라 주소라서 먼저 걷어낸다.
    private static final Pattern REPO_SLUG = Pattern.compile("sandcorporation/code-adventure");

    /** 제품 이름은 brand.json 의 name 값 하나가 정본이다. 그 값(과 공백·-·_ 로 이은 꼴)이 brand.json 밖에 있으면 안 된다. */
    @Test
    void productNameAppearsOnlyInBrandJson() throws IOException {
        List<String> hits = namesOutsideBrandJson(ROOT);
        assertTrue(hits.isEmpty(), "제품 이름이 brand.json 밖에 있다: " + hits);
    }

    /** brand.json 만 고친 이름 바꾸기는 시험을 깨지 않고, 새 이름이 다른 곳에 새면 깬다. 시험이 이름을 따로 들고 있지 않다는 증거. */
    @Test
    void renamingOnlyBrandJsonKeepsTheRuleGreen(@TempDir Path root) throws IOException {
        Files.writeString(root.resolve("brand.json"), "{\"name\": \"Zorblax Quillnest\"}");
        Files.writeString(root.resolve("README.md"), "이름 없는 문서. sandcorporation/code-adventure 는 주소.");
        assertTrue(namesOutsideBrandJson(root).isEmpty());

        Files.writeString(root.resolve("page.html"), "<title>zorblax-quillnest</title>");
        assertTrue(namesOutsideBrandJson(root).equals(List.of("page.html")), namesOutsideBrandJson(root).toString());
    }

    private static List<String> namesOutsideBrandJson(Path root) throws IOException {
        Path brand = root.resolve("brand.json");
        assertTrue(Files.exists(brand), "brand.json 이 없다");
        String name = BrandName.read(Files.readString(brand));
        assertTrue(!name.isBlank(), "brand.json 의 name 이 비었다");
        Pattern product = namePattern(name);

        List<String> hits = new ArrayList<>();
        for (Path file : textFiles(root)) {
            if (file.equals(brand)) continue;
            String text = REPO_SLUG.matcher(Files.readString(file, StandardCharsets.UTF_8)).replaceAll("");
            if (product.matcher(text).find()) hits.add(root.relativize(file).toString());
        }
        return hits;
    }

    /** 이름의 낱말 사이를 공백·-·_ 어느 쪽으로 이어도 잡는다(대소문자 무시). */
    private static Pattern namePattern(String name) {
        String[] words = name.trim().split("[\\s_-]+");
        StringBuilder re = new StringBuilder();
        for (String w : words) {
            if (re.length() > 0) re.append("[\\s_-]*");
            re.append(Pattern.quote(w));
        }
        return Pattern.compile(re.toString(), Pattern.CASE_INSENSITIVE);
    }

    /** git 이 아는 파일(추적 + 무시되지 않은 새 파일)만 본다 — 개발 DB 같은 새 산출물은 .gitignore 에 있어 저절로 빠진다. git 저장소가 아니면(시험용 임시 폴더) 폴더를 훑는다. */
    private static List<Path> textFiles(Path root) throws IOException {
        List<Path> files = gitFiles(root);
        if (files == null) files = walkFiles(root);
        List<Path> out = new ArrayList<>();
        for (Path p : files) if (Files.isRegularFile(p) && isText(p)) out.add(p);
        return out;
    }

    private static List<Path> gitFiles(Path root) {
        if (!Files.exists(root.resolve(".git"))) return null;
        try {
            Process proc = new ProcessBuilder("git", "-C", root.toString(), "ls-files", "-z", "--cached", "--others", "--exclude-standard")
                    .redirectError(ProcessBuilder.Redirect.DISCARD).start();
            byte[] raw = proc.getInputStream().readAllBytes();
            if (proc.waitFor() != 0) return null;
            List<Path> out = new ArrayList<>();
            for (String rel : new String(raw, StandardCharsets.UTF_8).split("\0")) if (!rel.isEmpty()) out.add(root.resolve(rel));
            return out;
        } catch (IOException | InterruptedException e) {
            return null;
        }
    }

    private static List<Path> walkFiles(Path root) throws IOException {
        List<Path> out = new ArrayList<>();
        try (Stream<Path> walk = Files.walk(root)) {
            walk.filter(Files::isRegularFile)
                    .filter(p -> {
                        for (Path part : root.relativize(p)) if (SKIP_DIRS.contains(part.toString())) return false;
                        return true;
                    })
                    .forEach(out::add);
        }
        return out;
    }

    private static boolean isText(Path p) {
        String n = p.getFileName().toString();
        if (n.equals("gradle-wrapper.jar") || n.equals("package-lock.json")) return false;
        return !n.matches(".*\\.(png|jpg|jpeg|gif|webp|glb|gltf|bin|wasm|jar|ico|woff2?|ogg)$");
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
