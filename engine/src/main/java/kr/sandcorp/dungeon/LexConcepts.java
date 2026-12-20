package kr.sandcorp.dungeon;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;

/**
 * 구문 분석기(JavaParser) 없이 낱말 단위로 학생 소스의 개념과 코드 줄 수를 읽는다. 브라우저(TeaVM)에는 JavaParser 가 없어
 * 브라우저 {@code Concepts} 가 이 클래스를 부른다. JVM 의 {@code Concepts}(JavaParser)와 같은 답을 내야 하고,
 * {@code ConceptsParityTest} 가 모든 단계 답안과 까다로운 조각으로 두 답을 맞춰 본다.
 *
 * <p>JDK 만 쓴다(스트림·정규식 없음). 이미 javac 를 통과한 소스를 읽는다고 믿고 문법 오류는 따지지 않는다.
 */
public final class LexConcepts {
    public final Set<String> used = new TreeSet<>();
    public final int lines;

    private LexConcepts(int lines) {
        this.lines = lines;
    }

    /** 낱말 하나. {@link ConceptUse} 도 이 낱말 읽기를 같이 쓴다. */
    static final class Tok {
        final String t;
        final int l0;
        final int l1;
        final boolean lit; // 문자열·문자·숫자 — 낱말이 아니라 값
        final boolean word; // 식별자 또는 예약어

        Tok(String t, int l0, int l1, boolean lit, boolean word) {
            this.t = t;
            this.l0 = l0;
            this.l1 = l1;
            this.lit = lit;
            this.word = word;
        }
    }

    private static final class Ctx {
        final boolean cls;
        final int paren; // 이 중괄호를 열 때의 소괄호 깊이
        boolean runBody;

        Ctx(boolean cls, int paren) {
            this.cls = cls;
            this.paren = paren;
        }
    }

    private static final class Paren {
        final boolean header; // if·while·for 머리 — 닫으면 다음이 문장 시작
        final boolean isNew; // new Type( ... ) — 뒤에 { 가 오면 익명 클래스

        Paren(boolean header, boolean isNew) {
            this.header = header;
            this.isNew = isNew;
        }
    }

    private static final Set<String> KEYWORDS = setOf(
            "abstract", "assert", "boolean", "break", "byte", "case", "catch", "char", "class", "const", "continue",
            "default", "do", "double", "else", "enum", "extends", "final", "finally", "float", "for", "goto", "if",
            "implements", "import", "instanceof", "int", "interface", "long", "native", "new", "package", "private",
            "protected", "public", "return", "short", "static", "strictfp", "super", "switch", "synchronized", "this",
            "throw", "throws", "transient", "try", "void", "volatile", "while", "true", "false", "null");
    private static final Set<String> PRIMITIVES = setOf("boolean", "byte", "char", "double", "float", "int", "long", "short");

    private static Set<String> setOf(String... a) {
        Set<String> s = new HashSet<>();
        for (String x : a) s.add(x);
        return s;
    }

    public static LexConcepts analyze(String src) {
        List<Tok> toks = lex(src);
        return new Analyzer(toks).run();
    }

    // ───────── 낱말 나누기 ─────────

    /**
     * 낱말 나누기. javac 가 보는 대로 읽는다: 글 어디서든(주석·글 안 포함) {@code \\uXXXX} 를 먼저 푼다(JLS §3.3).
     * 안 그러면 {@code /*\\u002a/ hero.turnLeft(); /**&#47;} 처럼 풀리고 나서야 주석이 닫히는 줄을 주석으로만 읽어 판정이 속는다.
     * 줄 번호는 javac 처럼 원문 기준이다: 풀려서 생긴 줄바꿈은 줄을 세지 않는다(그래도 {@code //} 주석은 거기서 끝난다).
     */
    static List<Tok> lex(String raw) {
        boolean[] fake = null;
        String s = raw;
        if (raw.indexOf("\\u") >= 0) {
            fake = new boolean[raw.length()];
            s = unescapeUnicode(raw, fake);
        }
        List<Tok> out = new ArrayList<>();
        int n = s.length();
        int line = 1;
        int i = 0;
        while (i < n) {
            char c = s.charAt(i);
            if (c == '\n') {
                line += nl(fake, i);
                i++;
            } else if (c == '\r') {
                line += nl(fake, i);
                i += (i + 1 < n && s.charAt(i + 1) == '\n') ? 2 : 1;
            } else if (c == ' ' || c == '\t' || c == '\f' || Character.isWhitespace(c)) {
                i++;
            } else if (c == '/' && i + 1 < n && s.charAt(i + 1) == '/') {
                while (i < n && s.charAt(i) != '\n' && s.charAt(i) != '\r') i++;
            } else if (c == '/' && i + 1 < n && s.charAt(i + 1) == '*') {
                i += 2;
                while (i < n && !(s.charAt(i) == '*' && i + 1 < n && s.charAt(i + 1) == '/')) {
                    char d = s.charAt(i);
                    if (d == '\n') line += nl(fake, i);
                    else if (d == '\r') {
                        line += nl(fake, i);
                        if (i + 1 < n && s.charAt(i + 1) == '\n') i++;
                    }
                    i++;
                }
                i += 2;
            } else if (c == '"') {
                int l0 = line;
                if (s.startsWith("\"\"\"", i)) { // 텍스트 블록: 여러 줄
                    i += 3;
                    while (i < n && !s.startsWith("\"\"\"", i)) {
                        char d = s.charAt(i);
                        if (d == '\\') {
                            i++;
                            if (i < n && s.charAt(i) == '\r') {
                                line += nl(fake, i);
                                if (i + 1 < n && s.charAt(i + 1) == '\n') i++;
                            } else if (i < n && s.charAt(i) == '\n') line += nl(fake, i);
                        } else if (d == '\n') line += nl(fake, i);
                        else if (d == '\r') {
                            line += nl(fake, i);
                            if (i + 1 < n && s.charAt(i + 1) == '\n') i++;
                        }
                        i++;
                    }
                    i += 3;
                } else {
                    i++;
                    while (i < n && s.charAt(i) != '"' && s.charAt(i) != '\n' && s.charAt(i) != '\r') {
                        if (s.charAt(i) == '\\') i++;
                        i++;
                    }
                    i++;
                }
                out.add(new Tok("\"", l0, line, true, false));
            } else if (c == '\'') {
                i++;
                while (i < n && s.charAt(i) != '\'' && s.charAt(i) != '\n') {
                    if (s.charAt(i) == '\\') i++;
                    i++;
                }
                i++;
                out.add(new Tok("'", line, line, true, false));
            } else if (Character.isDigit(c) || (c == '.' && i + 1 < n && Character.isDigit(s.charAt(i + 1)))) {
                int j = i;
                boolean hex = c == '0' && i + 1 < n && (s.charAt(i + 1) == 'x' || s.charAt(i + 1) == 'X');
                while (j < n) {
                    char d = s.charAt(j);
                    if (Character.isLetterOrDigit(d) || d == '_' || d == '.') {
                        j++;
                    } else if ((d == '+' || d == '-') && !hex && (s.charAt(j - 1) == 'e' || s.charAt(j - 1) == 'E')) {
                        j++;
                    } else break;
                }
                out.add(new Tok("0", line, line, true, false));
                i = j;
            } else if (Character.isLetter(c) || c == '_' || c == '$') {
                int j = i + 1;
                while (j < n && (Character.isLetterOrDigit(s.charAt(j)) || s.charAt(j) == '_' || s.charAt(j) == '$')) j++;
                out.add(new Tok(s.substring(i, j), line, line, false, true));
                i = j;
            } else {
                String op;
                if (c == '-' && i + 1 < n && s.charAt(i + 1) == '-') op = "--";
                else if (c == '-' && i + 1 < n && s.charAt(i + 1) == '>') op = "->";
                else if (c == ':' && i + 1 < n && s.charAt(i + 1) == ':') op = "::";
                else if (c == '.' && s.startsWith("...", i)) op = "...";
                else op = String.valueOf(c);
                out.add(new Tok(op, line, line, false, false));
                i += op.length();
            }
        }
        return out;
    }

    private static int nl(boolean[] fake, int i) {
        return fake != null && fake[i] ? 0 : 1;
    }

    /** JLS §3.3: {@code \\} 앞의 {@code \\} 가 짝수 개일 때만 {@code \\u+XXXX} 가 글자 하나가 된다. 풀려서 줄바꿈이 된 자리는 fake 에 표시한다. */
    private static String unescapeUnicode(String s, boolean[] fake) {
        StringBuilder b = new StringBuilder(s.length());
        int n = s.length();
        int backslashes = 0;
        int i = 0;
        while (i < n) {
            char c = s.charAt(i);
            if (c == '\\' && backslashes % 2 == 0 && i + 1 < n && s.charAt(i + 1) == 'u') {
                int j = i + 1;
                while (j < n && s.charAt(j) == 'u') j++;
                int v = j + 4 <= n ? hex4(s, j) : -1;
                if (v >= 0) {
                    char u = (char) v;
                    if (u == '\n' || u == '\r') fake[b.length()] = true;
                    b.append(u);
                    backslashes = 0; // 풀려 나온 \ 는 다음 이스케이프의 시작에 세지 않는다(JLS §3.3)
                    i = j + 4;
                    continue;
                }
            }
            backslashes = c == '\\' ? backslashes + 1 : 0;
            b.append(c);
            i++;
        }
        return b.toString();
    }

    private static int hex4(String s, int from) {
        int v = 0;
        for (int k = from; k < from + 4; k++) {
            int d = Character.digit(s.charAt(k), 16);
            if (d < 0) return -1;
            v = v * 16 + d;
        }
        return v;
    }

    // ───────── 읽기 ─────────

    private static final class Analyzer {
        final List<Tok> t;
        final int n;
        final Set<String> used = new TreeSet<>();
        int classCount = 0;

        Analyzer(List<Tok> t) {
            this.t = t;
            this.n = t.size();
        }

        String at(int i) {
            return i >= 0 && i < n ? t.get(i).t : "";
        }

        boolean isName(int i) {
            return i >= 0 && i < n && t.get(i).word && !KEYWORDS.contains(t.get(i).t);
        }

        boolean isPrimitive(int i) {
            return i >= 0 && i < n && t.get(i).word && PRIMITIVES.contains(t.get(i).t);
        }

        LexConcepts run() {
            List<Ctx> ctx = new ArrayList<>();
            List<Paren> parens = new ArrayList<>();
            List<Integer> doDepth = new ArrayList<>();
            boolean stmtStart = true;
            boolean classHeader = false;
            boolean classBraceNext = false;
            int caseOpen = -1;
            boolean runFound = false;
            int runOpen = -1;
            int runStart = -1;
            int runEnd = -1;
            int newParenIdx = -1;

            for (int i = 0; i < n; i++) {
                Tok k = t.get(i);
                String s = k.t;
                boolean nextStart = false;
                if (k.lit) {
                    stmtStart = false;
                    continue;
                }
                Ctx top = ctx.isEmpty() ? null : ctx.get(ctx.size() - 1);
                boolean inBlock = top != null && !top.cls;
                if (k.word) {
                    switch (s) {
                        case "for" -> {
                            used.add(forIsEach(i) ? "foreach" : "for");
                        }
                        case "while" -> {
                            if (!doDepth.isEmpty() && doDepth.get(doDepth.size() - 1) == ctx.size()) {
                                doDepth.remove(doDepth.size() - 1); // do { } while (...) 의 while
                            } else used.add("while");
                        }
                        case "do" -> {
                            used.add("do");
                            doDepth.add(ctx.size());
                            nextStart = true;
                        }
                        case "if" -> used.add("if");
                        case "else" -> {
                            used.add("else");
                            nextStart = true;
                        }
                        case "switch" -> {
                            if (stmtStart) used.add("switch"); // 식 switch 는 SwitchExpr 이라 세지 않는다
                        }
                        case "return" -> {
                            if (!at(i + 1).equals(";")) used.add("return");
                        }
                        case "case" -> caseOpen = parens.size();
                        case "default" -> {
                            if (at(i + 1).equals(":") || at(i + 1).equals("->")) caseOpen = parens.size();
                        }
                        case "new" -> {
                            int j = i + 1;
                            int depth = 0;
                            while (j < n) {
                                Tok x = t.get(j);
                                String xs = x.t;
                                if (xs.equals("<")) depth++;
                                else if (xs.equals(">")) depth--;
                                else if (x.word || xs.equals(".") || xs.equals(",") || xs.equals("?") || xs.equals("&") || xs.equals("@")) {
                                    // 형 이름·제네릭 인자
                                } else break;
                                j++;
                            }
                            if (at(j).equals("[")) used.add("array");
                            else if (at(j).equals("(")) newParenIdx = j;
                        }
                        case "class" -> {
                            if (!at(i - 1).equals(".")) {
                                classCount++;
                                classHeader = true;
                            }
                        }
                        case "interface" -> {
                            classHeader = true;
                            if (!at(i - 1).equals("@")) classCount++;
                        }
                        case "enum" -> classHeader = true;
                        case "record" -> {
                            if (isName(i + 1) && (at(i + 2).equals("(") || at(i + 2).equals("<"))) classHeader = true;
                        }
                        default -> {}
                    }
                    // 지역 변수 선언
                    if (stmtStart && inBlock && startsDeclaration(i)) used.add("variable");
                    // 메서드 선언
                    if (top != null && top.cls && !classHeader && parens.size() == top.paren && isName(i) && at(i + 1).equals("(")
                            && isTypeEnd(i - 1)) {
                        if (!s.equals("run")) used.add("method");
                        if (s.equals("run") && !runFound && at(i + 2).equals(")")) {
                            runFound = true;
                            int j = i + 3;
                            while (j < n && !at(j).equals("{") && !at(j).equals(";")) j++;
                            if (at(j).equals("{")) runOpen = j;
                        }
                    }
                    stmtStart = nextStart;
                    continue;
                }
                switch (s) {
                    case "(" -> {
                        String prev = at(i - 1);
                        boolean header = (prev.equals("if") || prev.equals("while") || prev.equals("for")) && i > 0;
                        parens.add(new Paren(header, i == newParenIdx));
                        stmtStart = prev.equals("for") || prev.equals("try");
                        continue;
                    }
                    case ")" -> {
                        Paren p = parens.isEmpty() ? new Paren(false, false) : parens.remove(parens.size() - 1);
                        if (caseOpen > parens.size()) caseOpen = -1;
                        if (p.isNew && at(i + 1).equals("{")) classBraceNext = true;
                        stmtStart = p.header;
                        continue;
                    }
                    case "{" -> {
                        boolean cls = classHeader || classBraceNext;
                        if (at(i - 1).equals("=")) used.add("array"); // int[] a = {…} — 배열 초기화
                        classHeader = false;
                        classBraceNext = false;
                        Ctx c = new Ctx(cls, parens.size());
                        if (i == runOpen) {
                            c.runBody = true;
                            runStart = i;
                        }
                        ctx.add(c);
                        caseOpen = -1;
                        stmtStart = true;
                        continue;
                    }
                    case "}" -> {
                        if (!ctx.isEmpty()) {
                            Ctx c = ctx.remove(ctx.size() - 1);
                            if (c.runBody) runEnd = i;
                        }
                        stmtStart = true;
                        continue;
                    }
                    case ";" -> {
                        caseOpen = -1;
                        classHeader = false;
                        stmtStart = true;
                        continue;
                    }
                    case ":" -> {
                        if (caseOpen == parens.size()) caseOpen = -1;
                        stmtStart = true;
                        continue;
                    }
                    case "->" -> {
                        if (caseOpen == parens.size()) caseOpen = -1; // switch 규칙의 화살표
                        else used.add("lambda");
                        stmtStart = false;
                        continue;
                    }
                    default -> {}
                }
                stmtStart = false;
            }
            if (classCount > 1) used.add("class");

            int lines;
            if (runFound && runOpen >= 0 && runStart >= 0 && runEnd > runStart) lines = countLines(runStart + 1, runEnd);
            else lines = countLines(0, n);
            LexConcepts r = new LexConcepts(lines);
            r.used.addAll(used);
            return r;
        }

        int countLines(int from, int to) {
            // 줄 수 = 줄마다 max(1, 그 줄에서 끝나는 문장 수). for ( … ) 안의 ';' 는 문장 끝이 아니다.
            Map<Integer, Integer> perLine = new HashMap<>();
            java.util.ArrayDeque<Boolean> parens = new java.util.ArrayDeque<>();
            for (int k = from; k < to; k++) {
                Tok x = t.get(k);
                for (int l = x.l0; l <= x.l1; l++) perLine.putIfAbsent(l, 0);
                if (x.lit) continue;
                if (x.t.equals("(")) parens.push(k > 0 && t.get(k - 1).t.equals("for"));
                else if (x.t.equals(")")) {
                    if (!parens.isEmpty()) parens.pop();
                } else if (x.t.equals(";") && !parens.contains(true)) perLine.merge(x.l1, 1, Integer::sum);
            }
            int total = 0;
            for (int v : perLine.values()) total += Math.max(1, v);
            return total;
        }

        /** 메서드 이름 바로 앞 낱말이 반환형의 끝인가. */
        boolean isTypeEnd(int p) {
            if (p < 0 || p >= n) return false;
            String s = at(p);
            if (s.equals(">") || s.equals("]")) return true;
            if (s.equals("void") || isPrimitive(p)) return true;
            return isName(p);
        }

        /** for ( … ) 머리가 for-each 인가: 깊이 1 에서 ; 보다 ? 짝 없는 : 가 먼저 나오면 for-each. */
        boolean forIsEach(int i) {
            if (!at(i + 1).equals("(")) return false;
            int depth = 0;
            int q = 0;
            for (int j = i + 1; j < n; j++) {
                String s = at(j);
                if (t.get(j).lit) continue;
                if (s.equals("(") || s.equals("[") || s.equals("{")) depth++;
                else if (s.equals(")") || s.equals("]") || s.equals("}")) {
                    depth--;
                    if (depth == 0) return false;
                } else if (depth == 1) {
                    if (s.equals(";")) return false;
                    if (s.equals("?") && !at(j - 1).equals("<") && !at(j - 1).equals(",")) q++;
                    else if (s.equals(":")) {
                        if (q > 0) q--;
                        else return true;
                    }
                }
            }
            return false;
        }

        /** i 에서 [final|@주석]* 형 이름 [= ; , [ :] 꼴이면 지역 변수 선언. */
        boolean startsDeclaration(int i) {
            int j = i;
            while (true) {
                if (at(j).equals("final")) j++;
                else if (at(j).equals("@") && isName(j + 1)) {
                    j += 2;
                    while (at(j).equals(".") && isName(j + 1)) j += 2;
                    if (at(j).equals("(")) j = skipBalanced(j, "(", ")");
                } else break;
            }
            if (isPrimitive(j)) {
                j++;
            } else if (isName(j) && !at(j).equals("yield")) {
                j++;
                while (true) {
                    if (at(j).equals("<")) {
                        j = skipGenerics(j);
                        if (j < 0) return false;
                    }
                    if (at(j).equals(".") && isName(j + 1)) j += 2;
                    else break;
                }
            } else return false;
            while (at(j).equals("[") && at(j + 1).equals("]")) j += 2;
            if (!isName(j)) return false;
            String nx = at(j + 1);
            return nx.equals("=") || nx.equals(";") || nx.equals(",") || nx.equals("[") || nx.equals(":");
        }

        int skipBalanced(int j, String open, String close) {
            int depth = 0;
            for (; j < n; j++) {
                String s = at(j);
                if (t.get(j).lit) continue;
                if (s.equals(open)) depth++;
                else if (s.equals(close)) {
                    depth--;
                    if (depth == 0) return j + 1;
                }
            }
            return n;
        }

        /** < … > 짝 건너뛰기. 제네릭 인자에 올 수 없는 낱말이 나오면 -1. */
        int skipGenerics(int j) {
            int depth = 0;
            for (; j < n; j++) {
                Tok x = t.get(j);
                String s = x.t;
                if (s.equals("<")) depth++;
                else if (s.equals(">")) {
                    depth--;
                    if (depth == 0) return j + 1;
                } else if (x.lit) return -1;
                else if (x.word || s.equals(",") || s.equals("?") || s.equals(".") || s.equals("&") || s.equals("[") || s.equals("]")
                        || s.equals("@")) {
                    // 형 이름
                } else return -1;
            }
            return -1;
        }
    }
}
