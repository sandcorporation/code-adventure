package kr.sandcorp.dungeon;

import com.github.javaparser.JavaParser;
import com.github.javaparser.ParserConfiguration;
import com.github.javaparser.ast.CompilationUnit;
import com.github.javaparser.ast.body.ClassOrInterfaceDeclaration;
import com.github.javaparser.ast.body.MethodDeclaration;
import com.github.javaparser.ast.expr.LambdaExpr;
import com.github.javaparser.ast.expr.ArrayCreationExpr;
import com.github.javaparser.ast.expr.ArrayInitializerExpr;
import com.github.javaparser.ast.expr.VariableDeclarationExpr;
import com.github.javaparser.ast.stmt.DoStmt;
import com.github.javaparser.ast.stmt.ForEachStmt;
import com.github.javaparser.ast.stmt.ForStmt;
import com.github.javaparser.ast.stmt.IfStmt;
import com.github.javaparser.ast.stmt.ReturnStmt;
import com.github.javaparser.ast.stmt.SwitchStmt;
import com.github.javaparser.ast.stmt.WhileStmt;
import com.github.javaparser.JavaToken;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.TreeSet;

/** 학생 소스의 구문 분석 결과: 쓴 개념과 코드 줄 수. 주석·문자열 속 낱말은 구문 트리에 없으므로 속지 않는다. */
public final class Concepts {
    /** 개념 이름: for foreach while do if else switch method variable array return lambda class */
    public final Set<String> used = new TreeSet<>();
    /** run() 안의 코드 줄 수(빈 줄·주석만 있는 줄 제외). run() 이 없으면 파일 전체. */
    public final int lines;

    private Concepts(int lines) {
        this.lines = lines;
    }

    /** 소스를 읽지 못하면 null. */
    public static Concepts analyze(String source) {
        ParserConfiguration cfg = new ParserConfiguration().setLanguageLevel(ParserConfiguration.LanguageLevel.JAVA_21);
        Optional<CompilationUnit> parsed = new JavaParser(cfg).parse(source).getResult();
        if (parsed.isEmpty()) return null;
        CompilationUnit cu = parsed.get();
        Optional<MethodDeclaration> run = cu.findFirst(MethodDeclaration.class,
                m -> m.getNameAsString().equals("run") && m.getParameters().isEmpty());
        Concepts c = new Concepts(countLines(run, cu));
        if (cu.findAll(ForStmt.class).size() > 0) c.used.add("for");
        if (cu.findAll(ForEachStmt.class).size() > 0) c.used.add("foreach");
        if (cu.findAll(WhileStmt.class).size() > 0) c.used.add("while");
        if (cu.findAll(DoStmt.class).size() > 0) c.used.add("do");
        for (IfStmt i : cu.findAll(IfStmt.class)) {
            c.used.add("if");
            if (i.getElseStmt().isPresent()) c.used.add("else");
        }
        if (cu.findAll(SwitchStmt.class).size() > 0) c.used.add("switch");
        if (cu.findAll(MethodDeclaration.class).stream().anyMatch(m -> !m.getNameAsString().equals("run"))) c.used.add("method");
        if (cu.findAll(VariableDeclarationExpr.class).size() > 0) c.used.add("variable");
        if (cu.findAll(ArrayCreationExpr.class).size() > 0 || cu.findAll(ArrayInitializerExpr.class).size() > 0) c.used.add("array");
        if (cu.findAll(ReturnStmt.class).stream().anyMatch(r -> r.getExpression().isPresent())) c.used.add("return");
        if (cu.findAll(LambdaExpr.class).size() > 0) c.used.add("lambda");
        if (cu.findAll(ClassOrInterfaceDeclaration.class).size() > 1) c.used.add("class");
        return c;
    }

    private static int countLines(Optional<MethodDeclaration> run, CompilationUnit cu) {
        var body = run.flatMap(MethodDeclaration::getBody);
        var range = body.isPresent() ? body.get().getTokenRange() : cu.getTokenRange();
        if (range.isEmpty()) return 0;
        List<JavaToken> code = new ArrayList<>();
        for (JavaToken t : range.get()) {
            if (!t.getCategory().isWhitespaceOrComment() && t.getRange().isPresent()) code.add(t);
        }
        // run() 본문이면 바깥 { } 두 토큰은 세지 않는다.
        int from = body.isPresent() ? 1 : 0;
        int to = body.isPresent() ? code.size() - 1 : code.size();
        Set<Integer> lines = new TreeSet<>();
        for (int k = from; k < to; k++) {
            var r = code.get(k).getRange().get();
            for (int l = r.begin.line; l <= r.end.line; l++) lines.add(l);
        }
        return lines.size();
    }
}
