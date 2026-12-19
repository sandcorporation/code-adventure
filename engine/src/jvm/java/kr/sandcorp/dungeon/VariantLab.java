package kr.sandcorp.dungeon;

import java.net.URL;
import java.net.URLClassLoader;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.tools.JavaCompiler;
import javax.tools.ToolProvider;

/**
 * 세계 변형 후보를 만들고 규칙(모범 답안은 모든 판 3별 · 순진한 풀이는 보물 별 MISSED)으로 거르는 도구(챕터 3–10 단계 채우기용).
 * 실행: {@code ./gradlew -q :engine:variants --args='<단계 | 시작-끝> [check|apply] [--max N] [-v]'}.
 *
 * <ul>
 *   <li>기본(후보 찾기): 지도를 한 줄(칸 열·행) 늘이거나 줄이거나 보물 자리를 옮긴 후보를 만들어 규칙을 통과하는 것만 남긴다.
 *       종류별로 골고루 2–3개 골라 이름 붙여 보여 준다. {@code apply} 를 붙이면 {@code levels/level-NNN.json} 에 variants 로 넣는다(이미 있으면 건너뜀).</li>
 *   <li>{@code check}: 단계 파일에 이미 있는 변형을 하나씩 따로 본다(모범 답안: 그 판을 기본으로 삼아도 3별 · 순진한 풀이: 그 판에서 보물 놓침).</li>
 * </ul>
 * 후보 변형이 못 푸는 단계(모범 답안이 걸음 수를 박았거나 몬스터·문 시각에 묶여 판이 안 늘어나는 경우)는 「통과 후보 없음」으로 나온다 — 손으로 쓴다.
 */
public final class VariantLab {
    private static final Pattern CLASS = Pattern.compile("public\\s+class\\s+(\\w+)");
    private static final Path LEVELS = Path.of(System.getProperty("levels.dir", "levels"));

    private VariantLab() {}

    /** 후보 하나: 종류, 덮어쓸 칸(map·monsters·doors·traps). */
    private record Cand(String kind, Map<String, Object> over) {}

    private record Student(String source, Supplier<Adventure> factory) {}

    public static void main(String[] args) throws Exception {
        if (args.length < 1) {
            System.out.println("사용: variants <단계 | 시작-끝> [check|apply] [--max N] [-v]");
            System.exit(2);
        }
        String range = args[0];
        boolean check = false, apply = false, verbose = false, replay = false, force = false;
        int max = 3;
        for (int i = 1; i < args.length; i++) {
            switch (args[i]) {
                case "check" -> check = true;
                case "apply" -> apply = true;
                case "-v" -> verbose = true;
                case "replay" -> replay = true;
                case "force" -> force = true;
                case "--max" -> max = Integer.parseInt(args[++i]);
                default -> throw new IllegalArgumentException("모르는 인자 " + args[i]);
            }
        }
        int from, to;
        if (range.contains("-")) {
            from = Integer.parseInt(range.split("-")[0]);
            to = Integer.parseInt(range.split("-")[1]);
        } else {
            from = to = Integer.parseInt(range);
        }
        int none = 0;
        for (int n = from; n <= to; n++) {
            String id = String.format("level-%03d", n);
            Path file = LEVELS.resolve(id + ".json");
            String text = Files.readString(file);
            @SuppressWarnings("unchecked")
            Map<String, Object> base = (Map<String, Object>) Json.parse(text);
            Path dir = Files.createTempDirectory("variants");
            Student sol = compile(dir.resolve("sol"), LEVELS.resolve(id + ".solution.java"));
            Student naive = compile(dir.resolve("naive"), LEVELS.resolve(id + ".naive.java"));
            if (!check && (replay || !(base.get("variants") instanceof List<?> l0 && !l0.isEmpty()))) {
                Trace nb = Simulation.run(level(base, null), naive.factory(), naive.source());
                if (force || nb.star(Trace.Star.TREASURE) != Trace.StarState.EARNED) {
                    System.out.println(id + ": 순진한 풀이가 기본 판에서 보물을 " + (force ? "행동 그대로 옮긴 풀이로 바꾼다 (" : "못 줍는다(") + nb.end.json + ")" + (replay ? " — 모범 답안 행동을 그대로 옮긴 풀이로 바꾼다" : ""));
                    if (replay) {
                        Path nf = LEVELS.resolve(id + ".naive.java");
                        Files.writeString(nf, replaySource(level(base, null), sol));
                        naive = compile(dir.resolve("naive2"), nf);
                    }
                }
            }
            if (check) {
                checkExisting(id, base, sol, naive);
                continue;
            }
            if (base.get("variants") instanceof List<?> l && !l.isEmpty()) {
                System.out.println(id + ": 이미 변형 " + l.size() + "개 — 건너뜀");
                continue;
            }
            List<Cand> passing = search(base, sol, naive, verbose);
            List<Map<String, Object>> chosen = choose(passing, max);
            if (chosen.isEmpty()) {
                none++;
                System.out.println(id + " " + base.get("title") + ": 통과 후보 없음 (모범 답안이 늘어난·줄어든 판을 못 푼다)");
                continue;
            }
            StringBuilder names = new StringBuilder();
            for (Map<String, Object> c : chosen) names.append(names.length() > 0 ? ", " : "").append(c.get("name"));
            System.out.println(id + " " + base.get("title") + ": 통과 후보 " + passing.size() + " → " + chosen.size() + "개 [" + names + "]");
            if (!verify(base, chosen, sol, naive)) {
                System.out.println("  ! 합친 판정 실패 — 적지 않음");
                continue;
            }
            if (apply) insert(file, text, chosen);
        }
        if (none > 0) System.out.println("통과 후보 없는 단계 " + none + "개");
        System.exit(0);
    }

    // ---- 컴파일 --------------------------------------------------------

    private static Student compile(Path dir, Path src) throws Exception {
        Files.createDirectories(dir);
        String source = Files.readString(src);
        Matcher m = CLASS.matcher(source);
        if (!m.find()) throw new IllegalStateException(src + ": public class 가 없다");
        String name = m.group(1);
        Path file = dir.resolve(name + ".java");
        Files.writeString(file, source);
        JavaCompiler javac = ToolProvider.getSystemJavaCompiler();
        int rc = javac.run(null, null, null, "-g", "-classpath", System.getProperty("java.class.path"), "-d", dir.toString(), file.toString());
        if (rc != 0) throw new IllegalStateException(src + ": 컴파일 실패");
        URLClassLoader cl = new URLClassLoader(new URL[] {dir.toUri().toURL()}, VariantLab.class.getClassLoader());
        return new Student(source, StudentFactory.of(cl, name));
    }

    // ---- 판정 ----------------------------------------------------------

    @SuppressWarnings("unchecked")
    private static Level level(Map<String, Object> base, List<Map<String, Object>> variants) {
        Map<String, Object> m = new LinkedHashMap<>(base);
        m.remove("variants");
        if (variants != null && !variants.isEmpty()) m.put("variants", variants);
        return Level.parse(write(m));
    }

    /** 변형을 기본 판으로 삼은 단계(별 조건·api 는 그대로). */
    private static Level asBase(Map<String, Object> base, Map<String, Object> variant) {
        Map<String, Object> m = new LinkedHashMap<>(base);
        m.remove("variants");
        for (Map.Entry<String, Object> e : variant.entrySet()) if (!e.getKey().equals("name")) m.put(e.getKey(), e.getValue());
        return Level.parse(write(m));
    }

    /** 이 변형 하나가 규칙을 지키는지: 빈 문자열이면 통과, 아니면 까닭. */
    private static String judgeOne(Map<String, Object> base, Map<String, Object> variant, Student sol, Student naive) {
        Level own;
        try {
            own = asBase(base, variant);
        } catch (RuntimeException e) {
            return "판 오류: " + e.getMessage();
        }
        Trace s = Simulation.run(own, sol.factory(), sol.source());
        if (s.earnedStars() != 3 && s.end == Trace.End.TIMEOUT && !variant.containsKey("turnLimit")) {
            // 판이 길어져 한도를 넘었다: 모범 답안이 이 판에서 쓰는 턴만큼 한도를 늘린다(기본 판 여유는 그대로).
            Map<String, Object> big = new LinkedHashMap<>(variant);
            big.put("turnLimit", 2000L);
            Trace sb = Simulation.run(asBase(base, big), sol.factory(), sol.source());
            if (sb.earnedStars() == 3) {
                long baseLimit = base.get("turnLimit") instanceof Long l ? l : 100L;
                int baseTurns = Simulation.run(level(base, null), sol.factory(), sol.source()).turns.size();
                variant.put("turnLimit", baseLimit + Math.max(0, sb.turns.size() - baseTurns));
                own = asBase(base, variant);
                s = Simulation.run(own, sol.factory(), sol.source());
            }
        }
        if (s.earnedStars() != 3) return "모범 답안이 이 판에서 3별 아님(" + s.end.json + ", 별 " + s.earnedStars() + ", 턴 " + s.turns.size() + "/" + own.turnLimit + ")";
        Trace n = Simulation.run(level(base, List.of(variant)), naive.factory(), naive.source());
        if (n.star(Trace.Star.TREASURE) != Trace.StarState.MISSED || n.missedWorlds.isEmpty()) return "순진한 풀이가 이 판에서도 보물을 줍는다";
        return "";
    }

    private static boolean verify(Map<String, Object> base, List<Map<String, Object>> chosen, Student sol, Student naive) {
        Trace s = Simulation.run(level(base, chosen), sol.factory(), sol.source());
        Trace n = Simulation.run(level(base, chosen), naive.factory(), naive.source());
        boolean ok = s.earnedStars() == 3 && s.missedWorlds.isEmpty() && n.star(Trace.Star.TREASURE) == Trace.StarState.MISSED && !n.missedWorlds.isEmpty();
        if (!ok) System.out.println("  모범 별 " + s.earnedStars() + " 놓친판 " + s.missedWorlds + " / 순진 보물 " + n.star(Trace.Star.TREASURE) + " 놓친판 " + n.missedWorlds);
        return ok;
    }

    @SuppressWarnings("unchecked")
    private static void checkExisting(String id, Map<String, Object> base, Student sol, Student naive) {
        List<Map<String, Object>> vs = base.get("variants") instanceof List<?> l ? (List<Map<String, Object>>) l : List.of();
        if (vs.isEmpty()) {
            System.out.println(id + ": 변형 없음");
            return;
        }
        boolean allOk = true;
        for (Map<String, Object> v : vs) {
            String why = judgeOne(base, v, sol, naive);
            if (!why.isEmpty()) {
                allOk = false;
                System.out.println(id + " [" + v.get("name") + "] " + why);
            }
        }
        if (!verify(base, vs, sol, naive)) allOk = false;
        if (allOk) System.out.println(id + ": 변형 " + vs.size() + "개 모두 통과");
    }

    /** 모범 답안이 기본 판에서 한 행동을 그대로 옮긴 순진한 풀이(걸음 수·쉬는 턴을 박은 것). */
    private static String replaySource(Level level, Student sol) {
        Trace t = Simulation.run(level, sol.factory(), sol.source());
        StringBuilder b = new StringBuilder(StudentSource.load().header() + "\npublic class Naive extends Adventure {\n    @Override\n    public void run() {\n");
        // 줄 수로 코드 별을 받지 않게: 묶어 쓴 줄 수가 한도 이하면 행동마다 한 줄로 풀어 쓴다.
        for (boolean packed : new boolean[] {true, false}) {
            StringBuilder body = new StringBuilder();
            int lines = 0;
            int i = 0;
            while (i < t.turns.size()) {
                String a = t.turns.get(i).action();
                int j = i;
                while (j < t.turns.size() && t.turns.get(j).action().equals(a)) j++;
                int cnt = j - i;
                if (packed && (a.equals("step") || a.equals("rest"))) {
                    body.append("        hero.").append(a).append("(").append(cnt).append(");\n");
                    lines++;
                } else {
                    for (int k = 0; k < cnt; k++) {
                        body.append("        hero.").append(a).append("();\n");
                        lines++;
                    }
                }
                i = j;
            }
            if (!packed || level.maxLines < 0 || lines > level.maxLines) return b.append(body).append("    }\n}\n").toString();
        }
        throw new IllegalStateException("unreachable");
    }

    // ---- 후보 만들기 ---------------------------------------------------

    @SuppressWarnings("unchecked")
    private static List<String> rows(Map<String, Object> m) {
        List<String> r = new ArrayList<>();
        for (Object o : (List<Object>) m.get("map")) r.add((String) o);
        return r;
    }

    private static List<Cand> search(Map<String, Object> base, Student sol, Student naive, boolean verbose) {
        List<Cand> all = new ArrayList<>();
        List<String> map = rows(base);
        int h = map.size(), w = map.get(0).length();
        for (int axis = 0; axis < 2; axis++) {
            int len = axis == 0 ? w : h;
            for (int k = 1; k < len - 1; k++) {
                for (int n : new int[] {1, 2, 3, 5}) {
                    Cand c = stretch(base, axis, k, n);
                    if (c != null) all.add(c);
                }
                Cand c = shrink(base, axis, k);
                if (c != null) all.add(c);
            }
        }
        for (int y = 0; y < h; y++) {
            for (int x = 0; x < w; x++) {
                if (map.get(y).charAt(x) != '.') continue;
                Cand c = moveTreasure(base, x, y);
                if (c != null) all.add(c);
            }
        }
        for (Cand c : timing(base)) all.add(c);
        // 짝: 통과한 홑 후보 둘의 합(가로 늘림+세로 늘림 …)은 선택이 모자랄 때만 쓰려고 뒤에 둔다.
        List<Cand> passing = new ArrayList<>();
        List<Cand> solOk = new ArrayList<>();
        java.util.Set<String> seen = new java.util.HashSet<>();
        
        for (Cand c : all) {
            if (!seen.add(write(c.over()))) continue;
            Map<String, Object> v = withName(c.over(), "후보");
            String why = judgeOne(base, v, sol, naive);
            if (why.isEmpty()) {
                if (v.containsKey("turnLimit")) c.over().put("turnLimit", v.get("turnLimit"));
                passing.add(c);
            }
            else {
                if (why.startsWith("순진한")) solOk.add(c);
                if (verbose) System.out.println("  - " + c.kind() + ": " + why);
            }
        }
        // 합침: 모범 답안은 풀지만 순진한 풀이도 푸는 후보끼리 — 보물을 옮긴 판 + 함정·문·몬스터 시각이 다른 판.
        for (Cand a : solOk) {
            if (!a.kind().equals("보물 옮김")) continue;
            for (Cand b : solOk) {
                if (!(b.kind().equals("함정 시각") || b.kind().equals("문 시각") || b.kind().equals("몬스터 반대"))) continue;
                Map<String, Object> over = new LinkedHashMap<>(b.over());
                over.put("map", a.over().get("map"));
                Cand c = new Cand("보물 옮김+" + b.kind(), over);
                Map<String, Object> v = withName(c.over(), "후보");
                String why = judgeOne(base, v, sol, naive);
                if (why.isEmpty()) passing.add(c);
                else if (verbose) System.out.println("  - " + c.kind() + ": " + why);
            }
        }
        // 합침 2: 늘이거나 줄이거나 시각을 바꾼 판에서 모범 답안이 걷는 길 위로 보물을 옮긴다(모범 답안은 늘 줍고, 순진한 풀이는 닿지 못하는 곳).
        if (passing.size() < 3) {
            for (Cand a : solOk) {
                if (a.kind().equals("보물 옮김")) continue;
                Level own;
                try {
                    own = asBase(base, withName(a.over(), "후보"));
                } catch (RuntimeException e) {
                    continue;
                }
                Trace st = Simulation.run(own, sol.factory(), sol.source());
                if (st.earnedStars() != 3) continue;
                java.util.Set<String> cells = new java.util.LinkedHashSet<>();
                for (Trace.Turn t : st.turns) cells.add(t.heroPos().x() + "," + t.heroPos().y());
                List<String> m0 = rows(a.over());
                for (String cell : cells) {
                    int x = Integer.parseInt(cell.split(",")[0]), y = Integer.parseInt(cell.split(",")[1]);
                    if (m0.get(y).charAt(x) != '.') continue;
                    List<String> m = new ArrayList<>(m0);
                    for (int yy = 0; yy < m.size(); yy++) m.set(yy, m.get(yy).replace('T', '.'));
                    m.set(y, m.get(y).substring(0, x) + "T" + m.get(y).substring(x + 1));
                    Map<String, Object> over = new LinkedHashMap<>(a.over());
                    over.put("map", new ArrayList<Object>(m));
                    Cand c = new Cand(a.kind() + "+보물", over);
                    Map<String, Object> v = withName(c.over(), "후보");
                    String why = judgeOne(base, v, sol, naive);
                    if (why.isEmpty()) {
                        if (v.containsKey("turnLimit")) c.over().put("turnLimit", v.get("turnLimit"));
                        passing.add(c);
                    } else if (verbose) System.out.println("  - " + c.kind() + ": " + why);
                }
            }
        }
        return passing;
    }

    /** 함정·문의 시각(phase)을 바꾸거나 몬스터가 순찰 길의 반대 끝에서 시작하는 후보. */
    @SuppressWarnings("unchecked")
    private static List<Cand> timing(Map<String, Object> base) {
        List<Cand> out = new ArrayList<>();
        for (String key : new String[] {"traps", "doors"}) {
            if (!(base.get(key) instanceof List<?> list) || list.isEmpty()) continue;
            for (int i = 0; i < list.size(); i++) {
                Map<String, Object> e0 = (Map<String, Object>) list.get(i);
                long period = key.equals("traps") ? (Long) e0.get("on") + (Long) e0.get("off") : (Long) e0.get("open") + (Long) e0.get("closed");
                for (long d = 1; d < period; d++) {
                    List<Object> nl = new ArrayList<>();
                    for (int j = 0; j < list.size(); j++) {
                        Map<String, Object> e = new LinkedHashMap<>((Map<String, Object>) list.get(j));
                        if (j == i) e.put("phase", (((e.get("phase") instanceof Long p ? p : 0L) + d) % period));
                        nl.add(e);
                    }
                    Map<String, Object> over = new LinkedHashMap<>();
                    over.put("map", new ArrayList<Object>(base.get("map") instanceof List<?> ml ? ml : List.of()));
                    over.put(key, nl);
                    out.add(new Cand(key.equals("traps") ? "함정 시각" : "문 시각", over));
                }
            }
        }
        if (base.get("monsters") instanceof List<?> list && !list.isEmpty()) {
            for (int i = 0; i < list.size(); i++) {
                List<Object> nl = new ArrayList<>();
                for (int j = 0; j < list.size(); j++) {
                    Map<String, Object> e = new LinkedHashMap<>((Map<String, Object>) list.get(j));
                    if (j == i) {
                        List<Object> path = new ArrayList<>((List<Object>) e.get("path"));
                        java.util.Collections.reverse(path);
                        e.put("path", path);
                    }
                    nl.add(e);
                }
                Map<String, Object> over = new LinkedHashMap<>();
                over.put("map", new ArrayList<Object>(base.get("map") instanceof List<?> ml ? ml : List.of()));
                over.put("monsters", nl);
                out.add(new Cand("몬스터 반대", over));
            }
        }
        return out;
    }

    private static Map<String, Object> withName(Map<String, Object> over, String name) {
        Map<String, Object> v = new LinkedHashMap<>();
        v.put("name", name);
        v.putAll(over);
        return v;
    }

    private static String norm(String line) {
        return line.replaceAll("[SETP]", "."); // P(장식 막힘 칸)도 표지다 — 이 줄은 늘리거나 지우지 않는다
    }

    private static String lineAt(List<String> map, int axis, int k) {
        if (axis == 1) return map.get(k);
        StringBuilder sb = new StringBuilder();
        for (String r : map) sb.append(r.charAt(k));
        return sb.toString();
    }

    /** 이 줄에서 이웃한 칸이 둘 다 바닥이면(줄 방향으로 길이 이어짐) 늘리면 길이 넓어진다. axis 0 = 열(세로로 이어짐), 1 = 행(가로로 이어짐). */
    private static boolean runsAlong(String line) {
        for (int i = 0; i + 1 < line.length(); i++) if (line.charAt(i) != '#' && line.charAt(i) != 'P' && line.charAt(i + 1) != '#' && line.charAt(i + 1) != 'P') return true;
        return false;
    }

    @SuppressWarnings("unchecked")
    private static Cand stretch(Map<String, Object> base, int axis, int k, int n) {
        List<String> map = rows(base);
        String line = lineAt(map, axis, k);
        if (line.chars().allMatch(c -> c == '#')) return null;
        if (line.indexOf('P') >= 0) return null; // 장식 칸이 있는 줄은 복제하지 않는다
        if (runsAlong(line)) return null;
        List<String> out = insertLines(map, axis, k, n);
        Map<String, Object> over = new LinkedHashMap<>();
        over.put("map", new ArrayList<Object>(out));
        if (!shiftEntities(base, over, axis, k, n, true)) return null;
        return new Cand(axis == 0 ? (n <= 2 ? "가로 늘림" : "가로 많이 늘림") : (n <= 2 ? "세로 늘림" : "세로 많이 늘림"), over);
    }

    private static Cand shrink(Map<String, Object> base, int axis, int k) {
        List<String> map = rows(base);
        String line = lineAt(map, axis, k);
        if (line.chars().allMatch(c -> c == '#')) return null;
        if (!line.equals(norm(line))) return null; // 표지(S·E·T)가 있는 줄은 지우지 않는다
        int len = axis == 0 ? map.get(0).length() : map.size();
        boolean twin = (k > 0 && norm(lineAt(map, axis, k - 1)).equals(line)) || (k + 1 < len && norm(lineAt(map, axis, k + 1)).equals(line));
        if (!twin) return null;
        if (runsAlong(line)) return null;
        List<String> out = removeLine(map, axis, k);
        Map<String, Object> over = new LinkedHashMap<>();
        over.put("map", new ArrayList<Object>(out));
        if (!shiftEntities(base, over, axis, k, 1, false)) return null;
        return new Cand(axis == 0 ? "가로 줄임" : "세로 줄임", over);
    }

    private static Cand moveTreasure(Map<String, Object> base, int tx, int ty) {
        List<String> map = new ArrayList<>(rows(base));
        for (int y = 0; y < map.size(); y++) {
            String r = map.get(y);
            int i = r.indexOf('T');
            if (i >= 0) map.set(y, r.substring(0, i) + "." + r.substring(i + 1));
        }
        String r = map.get(ty);
        map.set(ty, r.substring(0, tx) + "T" + r.substring(tx + 1));
        Map<String, Object> over = new LinkedHashMap<>();
        over.put("map", new ArrayList<Object>(map));
        return new Cand("보물 옮김", over);
    }

    private static List<String> insertLines(List<String> map, int axis, int k, int n) {
        List<String> out = new ArrayList<>();
        if (axis == 1) {
            for (int y = 0; y < map.size(); y++) {
                if (y == k) for (int i = 0; i < n; i++) out.add(norm(map.get(k)));
                out.add(map.get(y));
            }
        } else {
            for (String r : map) {
                StringBuilder sb = new StringBuilder(r.substring(0, k));
                for (int i = 0; i < n; i++) sb.append(norm(r.substring(k, k + 1)));
                sb.append(r.substring(k));
                out.add(sb.toString());
            }
        }
        return out;
    }

    private static List<String> removeLine(List<String> map, int axis, int k) {
        List<String> out = new ArrayList<>();
        if (axis == 1) {
            for (int y = 0; y < map.size(); y++) if (y != k) out.add(map.get(y));
        } else {
            for (String r : map) out.add(r.substring(0, k) + r.substring(k + 1));
        }
        return out;
    }

    /** 문·함정·몬스터 좌표를 늘린/줄인 판에 맞춰 over 에 넣는다. 맞출 수 없으면 false. */
    @SuppressWarnings("unchecked")
    private static boolean shiftEntities(Map<String, Object> base, Map<String, Object> over, int axis, int k, int n, boolean insert) {
        for (String key : new String[] {"doors", "traps"}) {
            if (!(base.get(key) instanceof List<?> list) || list.isEmpty()) continue;
            List<Object> outList = new ArrayList<>();
            for (Object o : list) {
                Map<String, Object> e = new LinkedHashMap<>((Map<String, Object>) o);
                String c = axis == 0 ? "x" : "y";
                long v = (Long) e.get(c);
                if (insert) {
                    if (v >= k) e.put(c, v + n);
                } else {
                    if (v == k) return false;
                    if (v > k) e.put(c, v - 1);
                }
                outList.add(e);
            }
            over.put(key, outList);
        }
        if (base.get("monsters") instanceof List<?> list && !list.isEmpty()) {
            List<Object> outList = new ArrayList<>();
            for (Object o : list) {
                Map<String, Object> e = new LinkedHashMap<>((Map<String, Object>) o);
                List<List<Long>> path = new ArrayList<>();
                for (Object p : (List<Object>) e.get("path")) path.add(new ArrayList<>((List<Long>) p));
                List<Object> np = new ArrayList<>();
                int a = axis;
                for (int i = 0; i < path.size(); i++) {
                    long v = path.get(i).get(a);
                    if (!insert) {
                        if (v == k) return false;
                        List<Long> c = new ArrayList<>(path.get(i));
                        if (v > k) c.set(a, v - 1);
                        np.add(c);
                        continue;
                    }
                    List<Long> shifted = new ArrayList<>(path.get(i));
                    if (v >= k) shifted.set(a, v + n);
                    if (v == k) {
                        boolean prevLeft = i > 0 && path.get(i - 1).get(a) == k - 1;
                        boolean nextLeft = i + 1 < path.size() && path.get(i + 1).get(a) == k - 1;
                        if (!prevLeft && !nextLeft && path.size() > 1 && "loop".equals(e.get("mode"))) return false;
                        List<Object> fill = new ArrayList<>();
                        for (int j = 0; j < n; j++) {
                            List<Long> c = new ArrayList<>(path.get(i));
                            c.set(a, k + (long) j);
                            fill.add(c);
                        }
                        if (nextLeft && !prevLeft) {
                            np.add(shifted);
                            java.util.Collections.reverse(fill);
                            np.addAll(fill);
                        } else if (prevLeft) {
                            np.addAll(fill);
                            np.add(shifted);
                        } else {
                            np.add(shifted);
                        }
                    } else {
                        np.add(shifted);
                    }
                }
                e.put("path", np);
                outList.add(e);
            }
            over.put("monsters", outList);
        }
        return true;
    }

    // ---- 고르기 --------------------------------------------------------

    private static List<Map<String, Object>> choose(List<Cand> passing, int max) {
        List<Cand> picked = new ArrayList<>();
        // 종류를 번갈아: 늘림 → 보물 옮김 → 줄임 … 같은 종류는 가운데쯤 있는 것을 먼저.
        String[][] rounds = {{"가로 늘림", "세로 늘림", "가로 늘림+보물", "세로 늘림+보물", "가로 많이 늘림+보물", "세로 많이 늘림+보물"}, {"보물 옮김", "보물 옮김+함정 시각", "보물 옮김+문 시각", "보물 옮김+몬스터 반대"}, {"함정 시각", "문 시각", "몬스터 반대"}, {"가로 줄임", "세로 줄임"}, {"가로 많이 늘림", "세로 많이 늘림"}};
        boolean progress = true;
        java.util.Set<Cand> used = new java.util.HashSet<>();
        while (picked.size() < max && progress) {
            progress = false;
            for (String[] kinds : rounds) {
                if (picked.size() >= max) break;
                List<Cand> pool = new ArrayList<>();
                for (Cand c : passing) if (!used.contains(c) && java.util.Arrays.asList(kinds).contains(c.kind())) pool.add(c);
                if (pool.isEmpty()) continue;
                Cand c = pool.get(pool.size() / 2);
                used.add(c);
                picked.add(c);
                progress = true;
            }
        }
        List<Map<String, Object>> out = new ArrayList<>();
        java.util.Set<String> names = new java.util.HashSet<>();
        for (Cand c : picked) {
            String name = c.kind() + "한 판";
            String k0 = c.kind().endsWith("+보물") ? c.kind().substring(0, c.kind().length() - 3) : c.kind();
            boolean moved = c.kind().endsWith("+보물");
            name = switch (k0) {
                case "가로 늘림" -> "가로로 늘린 판";
                case "가로 많이 늘림" -> "가로로 많이 늘린 판";
                case "세로 늘림" -> "세로로 늘린 판";
                case "세로 많이 늘림" -> "세로로 많이 늘린 판";
                case "가로 줄임" -> "가로로 줄인 판";
                case "세로 줄임" -> "세로로 줄인 판";
                case "보물 옮김+함정 시각", "보물 옮김+문 시각", "보물 옮김+몬스터 반대" -> "보물이 옮겨지고 시각이 다른 판";
                case "함정 시각" -> "함정 시각이 다른 판";
                case "문 시각" -> "문 시각이 다른 판";
                case "몬스터 반대" -> "몬스터가 반대쪽에서 시작하는 판";
                default -> "보물이 옮겨진 판";
            };
            if (c.kind().contains("늘림") || c.kind().contains("줄임")) {
                @SuppressWarnings("unchecked")
                List<Object> mp = (List<Object>) c.over().get("map");
                name += " (" + ((String) mp.get(0)).length() + "×" + mp.size() + (moved ? ", 보물 자리 바뀜" : "") + ")";
            }
            String base = name;
            for (int i = 2; !names.add(name); i++) name = base + " " + i;
            out.add(withName(c.over(), name));
        }
        return out;
    }

    // ---- 파일에 넣기 ---------------------------------------------------

    private static void insert(Path file, String text, List<Map<String, Object>> chosen) throws Exception {
        String[] lines = text.split("\n", -1);
        int start = -1, end = -1;
        for (int i = 0; i < lines.length; i++) {
            if (start < 0 && lines[i].startsWith("  \"map\": [")) start = i;
            else if (start >= 0 && lines[i].matches("  \\],?")) {
                end = i;
                break;
            }
        }
        if (end < 0) throw new IllegalStateException(file + ": map 블록을 못 찾았다");
        StringBuilder sb = new StringBuilder("  \"variants\": [\n");
        for (int i = 0; i < chosen.size(); i++) {
            Map<String, Object> v = chosen.get(i);
            sb.append("    {\n      \"name\": ").append(Json.quote((String) v.get("name"))).append(",\n");
            sb.append("      \"map\": [\n");
            @SuppressWarnings("unchecked")
            List<Object> mp = (List<Object>) v.get("map");
            for (int j = 0; j < mp.size(); j++) sb.append("        ").append(Json.quote((String) mp.get(j))).append(j + 1 < mp.size() ? ",\n" : "\n");
            sb.append("      ]");
            for (String key : new String[] {"turnLimit", "monsters", "doors", "traps"}) {
                if (!v.containsKey(key)) continue;
                sb.append(",\n      \"").append(key).append("\": ").append(write(v.get(key)));
            }
            sb.append("\n    }").append(i + 1 < chosen.size() ? ",\n" : "\n");
        }
        sb.append("  ],");
        List<String> out = new ArrayList<>(java.util.Arrays.asList(lines));
        if (!out.get(end).endsWith(",")) out.set(end, out.get(end) + ",");
        out.add(end + 1, sb.toString());
        Files.writeString(file, String.join("\n", out));
    }

    // ---- JSON 쓰기 -----------------------------------------------------

    private static String write(Object o) {
        if (o == null) return "null";
        if (o instanceof String s) return Json.quote(s);
        if (o instanceof Map<?, ?> m) {
            StringBuilder sb = new StringBuilder("{");
            boolean first = true;
            for (Map.Entry<?, ?> e : m.entrySet()) {
                if (!first) sb.append(",");
                first = false;
                sb.append(Json.quote(String.valueOf(e.getKey()))).append(":").append(write(e.getValue()));
            }
            return sb.append("}").toString();
        }
        if (o instanceof List<?> l) {
            StringBuilder sb = new StringBuilder("[");
            for (int i = 0; i < l.size(); i++) sb.append(i > 0 ? "," : "").append(write(l.get(i)));
            return sb.append("]").toString();
        }
        return String.valueOf(o);
    }
}
