package kr.sandcorp.dungeon;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 보스 탈출 별: 그 층 개념이 걸음에 실제로 쓰였나(#189). 코드 모양(낱말)에 실행 기록(걸음이 일어난 소스 줄)을 더해 본다 —
 * 쓰지 않는 while·아무것도 안 하는 메서드·풀어 쓴 코드는 그 개념 안에서 걸음이 일어나지 않으므로 속지 않는다.
 *
 * <p>JDK 만 쓴다(구문 분석기·스트림·정규식 없음). 브라우저(TeaVM)와 서버가 같은 이 클래스로 판정한다.
 *
 * <p>걸음이 어느 구조 안에서 일어났는지는 줄 번호로 본다: 한 줄의 걸음이 모두 그 구조 안에 있어야 안이다(한 줄에 구조 안팎의 걸음이
 * 섞이면 안이 아니다). 걸음이 내 메서드 안에서 일어났으면 그 메서드를 부른 줄(호출 줄)도 그 걸음의 줄이다 — 구조 안에서 부른 메서드의
 * 걸음은 그 구조 안의 걸음이지만, 구조 안에 이름만 적혀 있고 실제로는 다른 곳에서 부른 메서드의 걸음은 아니다(#193 2).
 * 호출 줄은 호출 스택을 읽을 수 있는 곳(JVM, 서버 재판정)에서만 안다. 브라우저(TeaVM)는 호출 줄이 없어(null) 구조 몸에 이름이 적힌 내 메서드의
 * 몸통을 그 구조 안으로 쳐 준다(걸음이 정말 그 구조 안인지는 서버 재판정이 가른다).
 */
public final class ConceptUse {
    /** 보스 개념 id(단계 JSON 의 {@code bossConcept}): 3층 if · 4층 while · 5층 변수 · 6층 메서드 · 7층 반환값 · 8층 배열·리스트 · 9층 이벤트 메서드 · 10층 클래스. */
    public static final List<String> IDS = List.of("if", "while", "variable", "method", "return", "array", "event", "class");

    private static final String[] NAMES = {"if", "while", "변수", "메서드", "반환값", "배열·리스트", "이벤트 메서드", "클래스"};

    /** 안내 글에 쓰는 개념 이름. 모르는 id 면 null. */
    public static String nameOf(String id) {
        int i = IDS.indexOf(id);
        return i < 0 ? null : NAMES[i];
    }

    private static final Set<String> COMMANDS = setOf("step", "turn", "turnLeft", "turnRight", "rest", "cast", "answer");
    private static final Set<String> EVENTS = setOf("onEnemySeen", "onBlocked", "onTreasure");
    private static final Set<String> LIST_TYPES = setOf("List", "ArrayList", "LinkedList", "Deque", "ArrayDeque", "Queue", "Stack", "Vector", "Collection");
    private static final Set<String> NOT_A_TYPE = setOf("return", "new", "else", "throw", "case", "do", "break", "continue", "yield", "assert",
            "goto", "package", "import", "instanceof", "extends", "implements", "throws", "static", "final", "public", "private", "protected",
            "abstract", "default", "void", "this", "super", "true", "false", "null");
    private static final Set<String> KEYWORDS = setOf("if", "else", "for", "while", "do", "switch", "case", "default", "return", "new", "class",
            "interface", "enum", "try", "catch", "finally", "throw", "throws", "this", "super", "static", "final", "public", "private", "protected",
            "abstract", "void", "int", "long", "double", "float", "boolean", "char", "byte", "short", "instanceof", "extends", "implements",
            "break", "continue", "import", "package", "synchronized", "assert", "true", "false", "null", "var");

    private static Set<String> setOf(String... a) {
        Set<String> s = new HashSet<>();
        for (String x : a) s.add(x);
        return s;
    }

    private ConceptUse() {}

    /** 호출 줄을 모르는 쪽(브라우저·낱말 시험): {@link #used(String, String, Set, Set, int)} 에 callLines = null. */
    public static boolean used(String concept, String source, Set<Integer> executedLines, int handlerTurns) {
        return used(concept, source, executedLines, null, handlerTurns);
    }

    /**
     * @param concept       {@link #IDS} 의 하나
     * @param source        학생 소스 전체(걸음의 줄 번호와 같은 글)
     * @param executedLines 걸음(hero 명령)이 일어난 소스 줄 번호들
     * @param callLines     걸음에 이른 내 메서드 호출의 소스 줄 번호들(걸음이 일어난 메서드를 부른 줄, 그 메서드를 부른 줄 …). 모르면 null
     * @param handlerTurns  엔진이 부른 이벤트 메서드 안에서 쓴 턴 수
     */
    public static boolean used(String concept, String source, Set<Integer> executedLines, Set<Integer> callLines, int handlerTurns) {
        if (!IDS.contains(concept)) throw new IllegalArgumentException("모르는 보스 개념: " + concept);
        if (concept.equals("event")) return handlerTurns > 0;
        Shape s = new Shape(source, executedLines, callLines);
        return switch (concept) {
            case "if" -> s.ranIn("if");
            case "while" -> s.ranIn("while");
            case "variable" -> s.variableUsed();
            case "method" -> s.methodRan();
            case "return" -> s.returnUsed();
            case "array" -> s.arrayUsed();
            default -> s.classRan();
        };
    }

    // ───────── 구조 ─────────

    private static final class Method {
        final String name;
        final int nameIdx;
        final int from; // 몸통 { 의 낱말 번호
        final int to; // 몸통 } 의 낱말 번호
        final boolean isVoid;
        final boolean ctor;
        boolean returnsValue;

        Method(String name, int nameIdx, int from, int to, boolean isVoid, boolean ctor) {
            this.name = name;
            this.nameIdx = nameIdx;
            this.from = from;
            this.to = to;
            this.isVoid = isVoid;
            this.ctor = ctor;
        }

        boolean isRun(List<LexConcepts.Tok> t) {
            return name.equals("run") && nameIdx + 2 < t.size() && t.get(nameIdx + 2).t.equals(")");
        }
    }

    private static final class Cls {
        final int from;
        final int to;
        boolean main;

        Cls(int from, int to) {
            this.from = from;
            this.to = to;
        }
    }

    /** if·while·do·for 한 개: 머리({@code h0..h1}, 괄호 안)와 몸(들). */
    private static final class Construct {
        final String kind; // if while do for foreach
        final int h0;
        final int h1;
        final List<int[]> bodies = new ArrayList<>();

        Construct(String kind, int h0, int h1) {
            this.kind = kind;
            this.h0 = h0;
            this.h1 = h1;
        }
    }

    private static final class Shape {
        final List<LexConcepts.Tok> t;
        final int n;
        final Set<Integer> executed;
        /** 걸음에 이른 내 메서드 호출 줄. 모르면 null(→ 구조 몸에 이름이 적힌 메서드 몸통을 그 구조 안으로 친다). */
        final Set<Integer> calls;
        final int[] match;
        final int[] parenDepth;
        final List<Method> methods = new ArrayList<>();
        final List<Cls> classes = new ArrayList<>();
        final List<Construct> constructs = new ArrayList<>();
        final Set<String> methodNames = new HashSet<>();
        /** 걸음을 일으킬 수 있는 내 메서드 이름: 몸에 hero 명령이 있거나, 그런 메서드를 부른다. */
        final Set<String> steppers = new HashSet<>();
        /** 줄 번호 → 그 줄에서 일어나는 hero 명령 낱말 번호들 */
        final Map<Integer, List<Integer>> commandsByLine = new HashMap<>();
        final List<Integer> commands = new ArrayList<>();
        final Map<Integer, Integer> firstTokenByLine = new HashMap<>();
        /** 줄 번호 → 그 줄에서 걸음을 일으킬 수 있는 내 메서드 호출(이름 낱말 번호들). 머리({@code while (x())})의 호출도 든다. */
        final Map<Integer, List<Integer>> callsByLine = new HashMap<>();
        private List<int[]> sinks;

        Shape(String source, Set<Integer> executed, Set<Integer> calls) {
            this.t = LexConcepts.lex(source);
            this.n = t.size();
            this.executed = executed;
            this.calls = calls;
            this.match = new int[n];
            this.parenDepth = new int[n];
            pairBrackets();
            for (int i = 0; i < n; i++) firstTokenByLine.putIfAbsent(t.get(i).l0, i);
            scanBody(0, n - 1, false);
            scanConstructs();
            scanCommands();
            for (Method m : methods) {
                methodNames.add(m.name);
                if (hasCommandIn(m.from, m.to)) steppers.add(m.name);
            }
            scanCalls();
            for (Method m : methods) {
                for (int i = m.from + 1; i < m.to; i++) {
                    if (is(i, "return") && i + 1 < n && !is(i + 1, ";")) m.returnsValue = true;
                }
            }
            for (Cls c : classes) {
                for (int i = c.from; i > 0 && !is(i, ";"); i--) {
                    if (is(i, "extends") && i + 1 < n && is(i + 1, "Adventure")) c.main = true;
                    if (is(i, "class") || is(i, "interface")) break;
                }
            }
        }

        // ── 낱말 읽기 ──

        boolean is(int i, String s) {
            return i >= 0 && i < n && !t.get(i).lit && t.get(i).t.equals(s);
        }

        boolean isWord(int i) {
            return i >= 0 && i < n && t.get(i).word;
        }

        boolean isName(int i) {
            return isWord(i) && !KEYWORDS.contains(t.get(i).t);
        }

        void pairBrackets() {
            int[] stack = new int[n + 1];
            int sp = 0;
            int depth = 0;
            for (int i = 0; i < n; i++) {
                match[i] = -1;
                parenDepth[i] = depth;
                if (t.get(i).lit) continue;
                String x = t.get(i).t;
                if (x.equals("(") || x.equals("[") || x.equals("{")) {
                    stack[sp++] = i;
                    if (x.equals("(")) depth++;
                } else if (x.equals(")") || x.equals("]") || x.equals("}")) {
                    if (sp > 0) {
                        int o = stack[--sp];
                        match[o] = i;
                        match[i] = o;
                    }
                    if (x.equals(")") && depth > 0) depth--;
                    parenDepth[i] = depth;
                }
            }
        }

        /** 낱말 i 에서 시작하는 문장의 마지막 낱말 번호. */
        int stmtEnd(int i) {
            if (i >= n) return n - 1;
            if (is(i, "{")) return match[i] < 0 ? n - 1 : match[i];
            if (is(i, "if") && is(i + 1, "(") && match[i + 1] > 0) {
                int e = stmtEnd(match[i + 1] + 1);
                if (is(e + 1, "else")) return stmtEnd(e + 2);
                return e;
            }
            if ((is(i, "while") || is(i, "for")) && is(i + 1, "(") && match[i + 1] > 0) return stmtEnd(match[i + 1] + 1);
            if (is(i, "do")) {
                int e = stmtEnd(i + 1);
                if (is(e + 1, "while") && is(e + 2, "(") && match[e + 2] > 0) return match[e + 2] + 1 < n ? match[e + 2] + 1 : n - 1;
                return e;
            }
            if (is(i, "switch") && is(i + 1, "(") && match[i + 1] > 0 && is(match[i + 1] + 1, "{") && match[match[i + 1] + 1] > 0) {
                return match[match[i + 1] + 1];
            }
            if (is(i, "try")) {
                int j = i + 1;
                if (is(j, "(") && match[j] > 0) j = match[j] + 1;
                if (!is(j, "{") || match[j] < 0) return n - 1;
                int e = match[j];
                while (is(e + 1, "catch") || is(e + 1, "finally")) {
                    int k = e + 2;
                    if (is(k, "(") && match[k] > 0) k = match[k] + 1;
                    if (!is(k, "{") || match[k] < 0) return n - 1;
                    e = match[k];
                }
                return e;
            }
            int j = i;
            while (j < n) {
                if (is(j, ";")) return j;
                if ((is(j, "(") || is(j, "[") || is(j, "{")) && match[j] > 0) j = match[j];
                j++;
            }
            return n - 1;
        }

        /** 클래스·메서드 선언을 찾는다. {@code inClass} 는 from..to 가 클래스 몸통이라는 뜻. */
        void scanBody(int from, int to, boolean inClass) {
            int i = from;
            while (i <= to && i < n) {
                if ((is(i, "class") || is(i, "interface") || is(i, "enum") || is(i, "record")) && isName(i + 1)) {
                    int j = i + 2;
                    while (j < n && !is(j, "{") && !is(j, ";") && !is(j, "=")) {
                        if (is(j, "(") && match[j] > 0) j = match[j];
                        j++;
                    }
                    if (is(j, "{") && match[j] > 0) {
                        Cls c = new Cls(j, match[j]);
                        classes.add(c);
                        scanBody(j + 1, match[j] - 1, true);
                        i = match[j] + 1;
                        continue;
                    }
                }
                if (inClass && is(i, "(") && isName(i - 1) && match[i] > 0 && !is(i - 2, ".") && !is(i - 2, "new") && !is(i - 2, "@")) {
                    int close = match[i];
                    int j = close + 1;
                    if (is(j, "throws")) {
                        while (j < n && !is(j, "{") && !is(j, ";")) j++;
                    }
                    if (is(j, "{") && match[j] > 0 && !assignsBefore(i - 1)) {
                        boolean isVoid = is(i - 2, "void");
                        boolean typed = i >= 2 && (isWord(i - 2) && !NOT_A_TYPE.contains(t.get(i - 2).t) || is(i - 2, ">") || is(i - 2, "]") || isVoid);
                        methods.add(new Method(t.get(i - 1).t, i - 1, j, match[j], isVoid, !typed));
                        i = match[j] + 1;
                        continue;
                    }
                }
                if (inClass && is(i, "{") && match[i] > 0) { // 초기화 블록·배열 초기값·익명 클래스
                    i = match[i] + 1;
                    continue;
                }
                i++;
            }
        }

        /** 문장 처음부터 낱말 i 앞까지 대입 {@code =} 이 있나(필드 초기값 안의 호출이 메서드 선언으로 읽히지 않게). */
        boolean assignsBefore(int idx) {
            for (int k = idx - 1; k >= 0; k--) {
                if (is(k, ";") || is(k, "{") || is(k, "}")) return false;
                if (is(k, "=")) return true;
            }
            return false;
        }

        void scanConstructs() {
            Set<Integer> doTails = new HashSet<>();
            for (int i = 0; i < n; i++) {
                if (t.get(i).lit) continue;
                if (is(i, "if") && is(i + 1, "(") && match[i + 1] > 0) {
                    Construct c = new Construct("if", i + 2, match[i + 1] - 1);
                    int e = stmtEnd(match[i + 1] + 1);
                    c.bodies.add(new int[] {match[i + 1] + 1, e});
                    if (is(e + 1, "else")) c.bodies.add(new int[] {e + 2, stmtEnd(e + 2)});
                    constructs.add(c);
                } else if (is(i, "while") && is(i + 1, "(") && match[i + 1] > 0 && !doTails.contains(i)) {
                    Construct c = new Construct("while", i + 2, match[i + 1] - 1);
                    c.bodies.add(new int[] {match[i + 1] + 1, stmtEnd(match[i + 1] + 1)});
                    constructs.add(c);
                } else if (is(i, "do")) {
                    int e = stmtEnd(i + 1);
                    int w = e + 1;
                    Construct c = is(w, "while") && is(w + 1, "(") && match[w + 1] > 0 ? new Construct("do", w + 2, match[w + 1] - 1) : new Construct("do", i, i);
                    if (is(w, "while")) doTails.add(w);
                    c.bodies.add(new int[] {i + 1, e});
                    constructs.add(c);
                } else if (is(i, "for") && is(i + 1, "(") && match[i + 1] > 0) {
                    boolean each = false;
                    boolean semi = false;
                    for (int k = i + 2; k < match[i + 1]; k++) {
                        if ((is(k, "(") || is(k, "[") || is(k, "{")) && match[k] > 0) k = match[k];
                        else if (is(k, ":")) each = true;
                        else if (is(k, ";")) semi = true;
                    }
                    Construct c = new Construct(each && !semi ? "foreach" : "for", i + 2, match[i + 1] - 1);
                    c.bodies.add(new int[] {match[i + 1] + 1, stmtEnd(match[i + 1] + 1)});
                    constructs.add(c);
                }
            }
        }

        void scanCommands() {
            for (int i = 1; i + 2 < n; i++) {
                if (is(i - 1, ".") && isWord(i) && COMMANDS.contains(t.get(i).t) && is(i + 1, "(") && match[i + 1] > 0) {
                    commands.add(i);
                    commandsByLine.computeIfAbsent(t.get(i).l0, k -> new ArrayList<>()).add(i);
                }
            }
        }

        boolean hasCommandIn(int from, int to) {
            for (int c : commands) if (c > from && c < to) return true;
            return false;
        }

        /** 낱말 i 가 내 메서드(선언은 말고) 호출인가. */
        boolean isCallToMine(int i) {
            return isName(i) && is(i + 1, "(") && methodNames.contains(t.get(i).t) && !isDeclSite(i) && match[i + 1] > 0;
        }

        /** 걸음을 일으킬 수 있는 메서드 이름을 끝까지 모으고, 줄마다 그런 호출을 적어 둔다. */
        void scanCalls() {
            boolean changed = true;
            while (changed) {
                changed = false;
                for (Method m : methods) {
                    if (steppers.contains(m.name)) continue;
                    for (int i = m.from + 1; i < m.to; i++) {
                        if (isCallToMine(i) && steppers.contains(t.get(i).t)) {
                            steppers.add(m.name);
                            changed = true;
                            break;
                        }
                    }
                }
            }
            for (int i = 0; i < n; i++) {
                if (isCallToMine(i) && steppers.contains(t.get(i).t)) callsByLine.computeIfAbsent(t.get(i).l0, k -> new ArrayList<>()).add(i);
            }
        }

        // ── 걸음이 어느 범위 안에서 일어났나 ──

        static boolean in(int idx, List<int[]> ranges) {
            for (int[] r : ranges) if (idx >= r[0] && idx <= r[1]) return true;
            return false;
        }

        /** 이 줄의 걸음이 모두 ranges 안이면(걸음이 없는 줄은 줄의 첫 낱말이 안이면) 참. */
        boolean owned(int line, List<int[]> ranges) {
            List<Integer> cs = commandsByLine.get(line);
            if (cs != null) {
                for (int c : cs) if (!in(c, ranges)) return false;
                return true;
            }
            Integer f = firstTokenByLine.get(line);
            return f != null && in(f, ranges);
        }

        /**
         * 호출 줄 쪽의 같은 판정: 그 줄의 걸음을 일으킬 수 있는 내 메서드 호출이 모두 ranges 안이면(없으면 줄의 첫 낱말이 안이면) 참.
         * 걸음이 없는 호출 줄이라 hero 명령은 보지 않는다(같은 줄의 안 도는 명령이 딸려 오지 않게).
         */
        boolean ownedCall(int line, List<int[]> ranges) {
            List<Integer> cs = callsByLine.get(line);
            if (cs != null) {
                for (int c : cs) if (!in(c, ranges)) return false;
                return true;
            }
            Integer f = firstTokenByLine.get(line);
            return f != null && in(f, ranges);
        }

        /** 걸음이 ranges 안에서 일어났나: 걸음이 일어난 줄, 또는 그 걸음에 이른 호출 줄이 안이다. */
        boolean ranOn(List<int[]> ranges) {
            for (int line : executed) if (owned(line, ranges)) return true;
            if (calls != null) for (int line : calls) if (ownedCall(line, ranges)) return true;
            return false;
        }

        /** 호출 줄을 알면 bodies 그대로(걸음에 이른 호출 줄이 이미 실행 기록이다), 모르면 {@link #reach}. */
        List<int[]> within(List<int[]> bodies) {
            return calls != null ? bodies : reach(bodies);
        }

        /** bodies 와, 그 안에서 부른 내 메서드의 몸통(되풀이해서). 호출 줄을 모를 때만 쓴다. */
        List<int[]> reach(List<int[]> bodies) {
            List<int[]> out = new ArrayList<>(bodies);
            Set<Integer> seen = new HashSet<>();
            for (int k = 0; k < out.size(); k++) {
                int[] r = out.get(k);
                for (int i = r[0]; i <= r[1] && i < n; i++) {
                    if (!isName(i) || !is(i + 1, "(") || !methodNames.contains(t.get(i).t)) continue;
                    if (is(i - 1, ".") && !(is(i - 2, "this") && !is(i - 3, "."))) continue;
                    for (int m = 0; m < methods.size(); m++) {
                        Method md = methods.get(m);
                        if (md.name.equals(t.get(i).t) && seen.add(m)) out.add(new int[] {md.from, md.to});
                    }
                }
            }
            return out;
        }

        boolean ranIn(String family) {
            for (Construct c : constructs) {
                boolean match = family.equals("if") ? c.kind.equals("if") : c.kind.equals("while") || c.kind.equals("do");
                if (match && ranOn(within(c.bodies))) return true;
            }
            return false;
        }

        boolean methodRan() {
            for (Method m : methods) {
                if (m.ctor || m.isRun(t) || EVENTS.contains(m.name)) continue;
                if (ranOn(List.of(new int[] {m.from, m.to}))) return true;
            }
            return false;
        }

        boolean classRan() {
            for (Cls c : classes) {
                if (c.main) continue;
                if (ranOn(List.of(new int[] {c.from, c.to}))) return true;
            }
            return false;
        }

        // ── 값이 걸음·갈림에 쓰였나 ──

        boolean isDeclSite(int i) {
            for (Method m : methods) if (m.nameIdx == i) return true;
            return false;
        }

        /** 걸음에 값을 대는 자리: 실행된 걸음의 인자, 실행된 내 메서드 호출의 인자, 몸에서 걸음이 일어난 if·반복문의 머리. */
        List<int[]> sinks() {
            if (sinks != null) return sinks;
            List<int[]> out = new ArrayList<>();
            for (int c : commands) {
                if (executed.contains(t.get(c).l0) && match[c + 1] > c + 2) out.add(new int[] {c + 2, match[c + 1] - 1});
            }
            for (int i = 0; i < n; i++) {
                if (!isCallToMine(i)) continue;
                if (calls != null && !calls.contains(t.get(i).l0)) continue; // 이 호출은 걸음으로 이어지지 않았다
                for (Method m : methods) {
                    if (m.name.equals(t.get(i).t) && ranOn(within(List.of(new int[] {m.from, m.to})))) {
                        if (match[i + 1] > i + 2) out.add(new int[] {i + 2, match[i + 1] - 1});
                        break;
                    }
                }
            }
            for (Construct c : constructs) {
                if (c.h1 >= c.h0 && ranOn(within(c.bodies))) out.add(new int[] {c.h0, c.h1});
            }
            sinks = out;
            return out;
        }

        boolean inSinks(int idx) {
            return in(idx, sinks());
        }

        boolean nameInSinks(String name, int exceptIdx) {
            for (int[] r : sinks()) {
                for (int i = r[0]; i <= r[1]; i++) if (i != exceptIdx && isName(i) && t.get(i).t.equals(name)) return true;
            }
            return false;
        }

        /** 지역·필드 변수 선언 {@code 자료형 이름 =|;} 의 이름 낱말 번호들. for 머리 안의 선언은 뺀다. */
        List<Integer> declarations() {
            List<Integer> out = new ArrayList<>();
            for (int i = 1; i + 1 < n; i++) {
                if (!isName(i) || parenDepth[i] > 0) continue;
                boolean init = is(i + 1, "=") && !is(i + 2, "=");
                if (!init && !is(i + 1, ";")) continue;
                boolean typeBefore = isWord(i - 1) && !NOT_A_TYPE.contains(t.get(i - 1).t) || is(i - 1, ">") || is(i - 1, "]");
                if (typeBefore) out.add(i);
            }
            return out;
        }

        boolean variableUsed() {
            for (int d : declarations()) if (nameInSinks(t.get(d).t, d)) return true;
            return false;
        }

        boolean arrayUsed() {
            for (Construct c : constructs) {
                if (c.kind.equals("foreach") && ranOn(within(c.bodies))) return true;
            }
            for (int[] r : sinks()) {
                for (int i = r[0]; i <= r[1]; i++) if (is(i, "[")) return true;
            }
            for (int d : declarations()) {
                if (collectionTyped(d) && nameInSinks(t.get(d).t, d)) return true;
            }
            return false;
        }

        boolean collectionTyped(int declIdx) {
            int p = declIdx - 1;
            if (is(p, "]")) return true;
            if (is(p, ">")) {
                int depth = 0;
                for (int k = p; k >= 0; k--) {
                    if (is(k, ">")) depth++;
                    else if (is(k, "<")) {
                        depth--;
                        if (depth == 0) return isWord(k - 1) && LIST_TYPES.contains(t.get(k - 1).t);
                    } else if (is(k, ";") || is(k, "{") || is(k, "}")) return false;
                }
                return false;
            }
            return isWord(p) && LIST_TYPES.contains(t.get(p).t);
        }

        boolean returnUsed() {
            for (Method m : methods) {
                if (m.isVoid || m.ctor || !m.returnsValue) continue;
                boolean hasCommands = false;
                for (int c : commands) if (c > m.from && c < m.to) hasCommands = true;
                if (hasCommands && !ranOn(List.of(new int[] {m.from, m.to}))) continue; // 한 번도 안 불렸다
                for (int i = 0; i < n; i++) {
                    if (!isName(i) || !t.get(i).t.equals(m.name) || !is(i + 1, "(") || isDeclSite(i)) continue;
                    if (inSinks(i)) return true;
                    String v = assignTarget(i);
                    if (v != null && nameInSinks(v, -1)) return true;
                }
            }
            return false;
        }

        /** 낱말 i 가 든 문장이 {@code 변수 = …} 꼴이면 그 변수 이름, 아니면 null. */
        String assignTarget(int i) {
            int k = i - 1;
            int start = 0;
            while (k >= 0) {
                if (is(k, ";") || is(k, "{") || is(k, "}")) {
                    start = k + 1;
                    break;
                }
                if ((is(k, ")") || is(k, "]")) && match[k] >= 0) k = match[k];
                k--;
            }
            for (int e = start; e < i; e++) {
                if (!is(e, "=") || is(e + 1, "=") || is(e - 1, "=") || is(e - 1, "!") || is(e - 1, "<") || is(e - 1, ">")) continue;
                int v = e - 1;
                if (is(v, "+") || is(v, "-") || is(v, "*") || is(v, "/") || is(v, "%") || is(v, "&") || is(v, "|") || is(v, "^")) v--;
                return isName(v) ? t.get(v).t : null;
            }
            return null;
        }
    }
}
