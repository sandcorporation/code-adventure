package kr.sandcorp.dungeon;

import com.github.javaparser.JavaParser;
import com.github.javaparser.ParserConfiguration;
import com.github.javaparser.ast.CompilationUnit;
import com.github.javaparser.ast.Node;
import com.github.javaparser.ast.body.ClassOrInterfaceDeclaration;
import com.github.javaparser.ast.body.ConstructorDeclaration;
import com.github.javaparser.ast.body.EnumDeclaration;
import com.github.javaparser.ast.body.FieldDeclaration;
import com.github.javaparser.ast.body.MethodDeclaration;
import com.github.javaparser.ast.body.Parameter;
import com.github.javaparser.ast.body.RecordDeclaration;
import com.github.javaparser.ast.body.TypeDeclaration;
import com.github.javaparser.ast.body.VariableDeclarator;
import com.github.javaparser.ast.expr.ArrayAccessExpr;
import com.github.javaparser.ast.expr.ArrayCreationExpr;
import com.github.javaparser.ast.expr.ArrayInitializerExpr;
import com.github.javaparser.ast.expr.AssignExpr;
import com.github.javaparser.ast.expr.BinaryExpr;
import com.github.javaparser.ast.expr.ConditionalExpr;
import com.github.javaparser.ast.expr.Expression;
import com.github.javaparser.ast.expr.FieldAccessExpr;
import com.github.javaparser.ast.expr.LambdaExpr;
import com.github.javaparser.ast.expr.MethodCallExpr;
import com.github.javaparser.ast.expr.MethodReferenceExpr;
import com.github.javaparser.ast.expr.NameExpr;
import com.github.javaparser.ast.expr.StringLiteralExpr;
import com.github.javaparser.ast.expr.TextBlockLiteralExpr;
import com.github.javaparser.ast.expr.ThisExpr;
import com.github.javaparser.ast.expr.UnaryExpr;
import com.github.javaparser.ast.expr.VariableDeclarationExpr;
import com.github.javaparser.ast.stmt.BreakStmt;
import com.github.javaparser.ast.stmt.ContinueStmt;
import com.github.javaparser.ast.stmt.DoStmt;
import com.github.javaparser.ast.stmt.ForEachStmt;
import com.github.javaparser.ast.stmt.ForStmt;
import com.github.javaparser.ast.stmt.IfStmt;
import com.github.javaparser.ast.stmt.ReturnStmt;
import com.github.javaparser.ast.stmt.SwitchStmt;
import com.github.javaparser.ast.stmt.ThrowStmt;
import com.github.javaparser.ast.stmt.TryStmt;
import com.github.javaparser.ast.stmt.WhileStmt;
import com.github.javaparser.ast.expr.SwitchExpr;
import com.github.javaparser.ast.ImportDeclaration;
import com.github.javaparser.ast.type.ArrayType;
import com.github.javaparser.ast.type.ClassOrInterfaceType;
import com.github.javaparser.ast.type.VarType;
import java.util.Collection;
import java.util.EnumSet;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * 학생 소스가 단계의 열린 API·문법({@code Level.api}) 안의 것만 쓰는지 구문 트리로 검사한다.
 * 기준은 {@link ApiTable}. 단계 시험이 모범 답안·순진한 풀이에 이 검사를 건다.
 *
 * <p>검사하는 것: {@code hero.} 메서드, 다른 변수에 대한 호출(이름이 표에 있으면 표의 줄 중 하나라도 열려 있어야 한다),
 * 형 이름·상수, 이벤트 핸들러, 문법(표의 syntax 줄 id), 표에 없는 대문자 이름·형(System·Math 등).
 * 못 하는 것: 변수의 형을 알아내지 않는다(이름으로만 짚는다).
 */
public final class ApiCheck {
    /** @param id 열리지 않은 항목의 표 id(표에 없으면 그 이름) @param line 소스 줄(없으면 -1) */
    public record Violation(String id, int line, String message) {}

    private static final Set<BinaryExpr.Operator> COMPARE = EnumSet.of(BinaryExpr.Operator.LESS, BinaryExpr.Operator.GREATER,
            BinaryExpr.Operator.LESS_EQUALS, BinaryExpr.Operator.GREATER_EQUALS, BinaryExpr.Operator.EQUALS,
            BinaryExpr.Operator.NOT_EQUALS);
    private static final Set<BinaryExpr.Operator> LOGIC = EnumSet.of(BinaryExpr.Operator.AND, BinaryExpr.Operator.OR);

    private final ApiTable table = ApiTable.load();
    private final Set<String> open;
    private final Map<String, Violation> found = new LinkedHashMap<>();
    private final Set<String> declared = new HashSet<>();

    private ApiCheck(Collection<String> api) {
        this.open = new HashSet<>(api);
    }

    /** 열리지 않은 것을 쓴 곳들(같은 id 는 처음 한 곳만). 없으면 빈 목록. */
    public static List<Violation> check(String source, Collection<String> api) {
        ParserConfiguration cfg = new ParserConfiguration().setLanguageLevel(ParserConfiguration.LanguageLevel.JAVA_21);
        Optional<CompilationUnit> cu = new JavaParser(cfg).parse(source).getResult();
        ApiCheck c = new ApiCheck(api);
        if (cu.isEmpty()) {
            c.found.put("parse", new Violation("parse", -1, "소스를 읽지 못했다"));
        } else {
            c.run(cu.get());
        }
        return List.copyOf(c.found.values());
    }

    private void run(CompilationUnit cu) {
        for (TypeDeclaration<?> t : cu.findAll(TypeDeclaration.class)) declared.add(t.getNameAsString());
        for (VariableDeclarator v : cu.findAll(VariableDeclarator.class)) declared.add(v.getNameAsString());
        for (Parameter p : cu.findAll(Parameter.class)) declared.add(p.getNameAsString());
        for (EnumDeclaration e : cu.findAll(EnumDeclaration.class)) e.getEntries().forEach(k -> declared.add(k.getNameAsString()));
        syntax(cu);
        imports(cu);
        types(cu);
        members(cu);
    }

    // ---- 문법 ----

    private void syntax(CompilationUnit cu) {
        ClassOrInterfaceDeclaration main = mainClass(cu);
        for (ForStmt n : cu.findAll(ForStmt.class)) need("for", n);
        for (ForEachStmt n : cu.findAll(ForEachStmt.class)) need("foreach", n);
        for (WhileStmt n : cu.findAll(WhileStmt.class)) need("while", n);
        for (DoStmt n : cu.findAll(DoStmt.class)) need("do", n);
        for (IfStmt n : cu.findAll(IfStmt.class)) {
            need("if", n);
            if (n.getElseStmt().isPresent()) need("else", n);
        }
        for (SwitchStmt n : cu.findAll(SwitchStmt.class)) need("switch", n);
        for (SwitchExpr n : cu.findAll(SwitchExpr.class)) need("switch", n);
        for (BreakStmt n : cu.findAll(BreakStmt.class)) if (!(n.getParentNode().orElse(null) instanceof com.github.javaparser.ast.stmt.SwitchEntry) && !inSwitch(n)) need("break", n);
        for (ContinueStmt n : cu.findAll(ContinueStmt.class)) need("continue", n);
        for (TryStmt n : cu.findAll(TryStmt.class)) need("try", n);
        for (ThrowStmt n : cu.findAll(ThrowStmt.class)) need("throw", n);
        for (Node loop : cu.findAll(Node.class, ApiCheck::isLoop)) if (insideLoop(loop)) need("nested", loop);
        for (VariableDeclarationExpr n : cu.findAll(VariableDeclarationExpr.class)) {
            if (!isHeaderPart(n) && !(n.getParentNode().orElse(null) instanceof ForEachStmt)) need("variable", n);
        }
        for (BinaryExpr n : cu.findAll(BinaryExpr.class)) {
            if (LOGIC.contains(n.getOperator())) need("logic", n);
            else if (COMPARE.contains(n.getOperator())) {
                if (!isHeaderPart(n)) need("compare", n);
            } else need("operator", n);
        }
        for (UnaryExpr n : cu.findAll(UnaryExpr.class)) {
            if (n.getOperator() == UnaryExpr.Operator.LOGICAL_COMPLEMENT) need("logic", n);
            else if (isHeaderPart(n)) continue;
            else if ((n.getOperator() == UnaryExpr.Operator.MINUS || n.getOperator() == UnaryExpr.Operator.PLUS)
                    && n.getExpression().isLiteralExpr()) continue; // -1 같은 수 글자
            else need("operator", n);
        }
        for (AssignExpr n : cu.findAll(AssignExpr.class)) if (!isHeaderPart(n)) need("operator", n);
        for (ConditionalExpr n : cu.findAll(ConditionalExpr.class)) need("operator", n);
        for (MethodDeclaration m : cu.findAll(MethodDeclaration.class)) {
            String name = m.getNameAsString();
            if (Events.NAMES.contains(name)) {
                need(name, m);
                continue;
            }
            if (name.equals("run") && m.getParameters().isEmpty()) continue;
            if (m.isAnnotationPresent("Override")) continue; // 표의 override 줄(Strategy.act 등)은 구현하는 형이 열려야 쓴다
            need("method", m);
            if (!m.getParameters().isEmpty()) need("params", m);
        }
        for (ConstructorDeclaration n : cu.findAll(ConstructorDeclaration.class)) {
            need("class", n);
            if (!n.getParameters().isEmpty()) need("params", n);
        }
        for (ReturnStmt n : cu.findAll(ReturnStmt.class)) if (n.getExpression().isPresent()) need("return", n);
        for (ArrayCreationExpr n : cu.findAll(ArrayCreationExpr.class)) need("array", n);
        for (ArrayInitializerExpr n : cu.findAll(ArrayInitializerExpr.class)) need("array", n);
        for (ArrayAccessExpr n : cu.findAll(ArrayAccessExpr.class)) need("array", n);
        for (ArrayType n : cu.findAll(ArrayType.class)) need("array", n);
        for (FieldDeclaration n : cu.findAll(FieldDeclaration.class)) need("field", n);
        for (TypeDeclaration<?> t : cu.findAll(TypeDeclaration.class)) {
            if (t == main) continue;
            if (t instanceof ClassOrInterfaceDeclaration c && c.isInterface()) {
                need("interface", t);
                continue;
            }
            need("class", t);
            if (t instanceof ClassOrInterfaceDeclaration c) {
                if (!c.getExtendedTypes().isEmpty()) need("extends", t);
                if (!c.getImplementedTypes().isEmpty()) need("interface", t);
            }
            if (t instanceof RecordDeclaration) continue;
        }
        if (main != null && !main.getImplementedTypes().isEmpty()) need("interface", main);
        for (StringLiteralExpr n : cu.findAll(StringLiteralExpr.class)) need("string", n);
        for (TextBlockLiteralExpr n : cu.findAll(TextBlockLiteralExpr.class)) need("string", n);
        for (LambdaExpr n : cu.findAll(LambdaExpr.class)) need("lambda", n);
        for (MethodReferenceExpr n : cu.findAll(MethodReferenceExpr.class)) need("lambda", n);
        for (VarType n : cu.findAll(VarType.class)) violation("var", n, "`var` 는 쓰지 않는다 — 형을 적는다");
    }

    private static boolean inSwitch(Node n) {
        return n.findAncestor(SwitchStmt.class).isPresent() || n.findAncestor(SwitchExpr.class).isPresent();
    }

    private static ClassOrInterfaceDeclaration mainClass(CompilationUnit cu) {
        ClassOrInterfaceDeclaration first = null;
        for (ClassOrInterfaceDeclaration c : cu.findAll(ClassOrInterfaceDeclaration.class)) {
            if (c.isInterface()) continue;
            if (first == null) first = c;
            if (c.getExtendedTypes().stream().anyMatch(t -> t.getNameAsString().equals("Adventure"))) return c;
        }
        return first;
    }

    private static boolean isLoop(Node n) {
        return n instanceof ForStmt || n instanceof ForEachStmt || n instanceof WhileStmt || n instanceof DoStmt;
    }

    private static boolean insideLoop(Node n) {
        Node p = n.getParentNode().orElse(null);
        while (p != null && !(p instanceof MethodDeclaration)) {
            if (isLoop(p)) return true;
            p = p.getParentNode().orElse(null);
        }
        return false;
    }

    /** for 머리의 초기화·조건·갱신 자리에 바로 놓인 식이다: for 를 연 것으로 쳐서 따로 세지 않는다. */
    private static boolean isHeaderPart(Node n) {
        if (!(n.getParentNode().orElse(null) instanceof ForStmt f)) return false;
        return f.getInitialization().contains(n) || f.getUpdate().contains(n) || f.getCompare().filter(c -> c == n).isPresent();
    }

    // ---- 형·가져오기 ----

    private void imports(CompilationUnit cu) {
        for (ImportDeclaration i : cu.getImports()) {
            String full = i.getNameAsString();
            if (i.isStatic()) {
                violation(full, i, "static import 는 쓰지 않는다");
            } else if (i.isAsterisk()) {
                if (!full.equals("kr.sandcorp.dungeon") && !full.equals("java.util"))
                    violation(full + ".*", i, "`" + full + ".*` 는 가져올 수 없다");
            } else {
                String simple = full.substring(full.lastIndexOf('.') + 1);
                if (!simple.equals("Adventure")) typeName(simple, i);
            }
        }
    }

    private void types(CompilationUnit cu) {
        for (ClassOrInterfaceType t : cu.findAll(ClassOrInterfaceType.class)) {
            if (t.getParentNode().orElse(null) instanceof ClassOrInterfaceType p && p.getScope().filter(s -> s == t).isPresent()) continue;
            String name = t.getNameAsString();
            if (!declared.contains(name) && !name.equals("Adventure")) typeName(name, t);
        }
    }

    private void typeName(String name, Node at) {
        if (table.type(name) != null) need(name, at);
        else violation(name, at, "`" + name + "` 는 이 게임에서 쓰는 형이 아니다");
    }

    // ---- 멤버 ----

    private void members(CompilationUnit cu) {
        for (NameExpr n : cu.findAll(NameExpr.class)) {
            String name = n.getNameAsString();
            if (!Character.isUpperCase(name.charAt(0)) || declared.contains(name)) continue;
            // enum switch 의 case 라벨(case NORTH:)은 형 이름이 아니라 상수 이름이다
            if (n.getParentNode().orElse(null) instanceof com.github.javaparser.ast.stmt.SwitchEntry se && se.getLabels().contains(n)) continue;
            typeName(name, n);
        }
        for (FieldAccessExpr f : cu.findAll(FieldAccessExpr.class)) {
            if (f.getScope() instanceof NameExpr s && table.type(s.getNameAsString()) != null && !declared.contains(s.getNameAsString())) {
                String id = s.getNameAsString() + "." + f.getNameAsString();
                if (table.has(id)) need(id, f);
                else violation(id, f, "`" + id + "` 는 표에 없다");
            }
        }
        for (MethodCallExpr c : cu.findAll(MethodCallExpr.class)) {
            Expression sc = c.getScope().orElse(null);
            if (sc == null || (sc instanceof NameExpr n && Character.isUpperCase(n.getNameAsString().charAt(0)))) continue;
            String name = c.getNameAsString();
            if (isHero(sc)) {
                String id = "hero." + name;
                if (table.has(id)) need(id, c);
                else violation(id, c, "`hero." + name + "()` 는 표에 없다");
                continue;
            }
            List<ApiTable.Entry> same = table.entries.stream().filter(e -> e.isMember() && e.kind().equals("method") && e.name().equals(name)).toList();
            if (!same.isEmpty() && same.stream().noneMatch(e -> table.isOpen(e.id(), open))) need(same.get(0).id(), c);
        }
    }

    private static boolean isHero(Expression e) {
        return (e instanceof NameExpr n && n.getNameAsString().equals("hero"))
                || (e instanceof FieldAccessExpr f && f.getScope() instanceof ThisExpr && f.getNameAsString().equals("hero"));
    }

    // ---- 기록 ----

    private void need(String id, Node at) {
        if (table.isOpen(id, open)) return;
        List<ApiTable.Entry> rows = table.byId(id);
        if (rows.isEmpty()) {
            violation(id, at, "`" + id + "` 는 표에 없다");
            return;
        }
        Integer since = rows.get(0).since();
        violation(id, at, "`" + rows.get(0).label() + "`(" + id + ") 는 이 단계에서 열리지 않았다 ("
                + (since == null ? "어느 단계에도 아직 열리지 않았다" : since + "단계부터 열린다") + ")");
    }

    private void violation(String id, Node at, String message) {
        int line = at.getRange().map(r -> r.begin.line).orElse(-1);
        found.putIfAbsent(id, new Violation(id, line, message));
    }
}
