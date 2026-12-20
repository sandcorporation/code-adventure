package kr.sandcorp.dungeon;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.net.URI;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.tools.FileObject;
import javax.tools.ForwardingJavaFileManager;
import javax.tools.JavaCompiler;
import javax.tools.JavaFileManager;
import javax.tools.JavaFileObject;
import javax.tools.SimpleJavaFileObject;
import javax.tools.StandardJavaFileManager;
import javax.tools.ToolProvider;

/** 시험용: 학생 소스를 JVM 에서 컴파일해 Adventure 로 올린다. */
final class JavaSource {
    private static final Pattern CLASS = Pattern.compile("public\\s+class\\s+(\\w+)");

    /**
     * 컴파일러·파일 관리자는 한 번만 만든다. 컴파일마다 클래스 경로(수십 개 jar)를 새로 열고 읽는 값이 컴파일 시간의 대부분이었다.
     * 소스·결과는 디스크에 쓰지 않고 메모리에서 주고받는다.
     */
    private static final JavaCompiler JAVAC = ToolProvider.getSystemJavaCompiler();
    private static final StandardJavaFileManager FILES = JAVAC.getStandardFileManager(null, null, null);

    static {
        try {
            // -classpath 옵션으로 주면 컴파일마다 경로를 다시 읽는다. 한 번만 정해 둔다.
            List<java.io.File> path = new java.util.ArrayList<>();
            for (String p : System.getProperty("java.class.path").split(java.io.File.pathSeparator)) path.add(new java.io.File(p));
            FILES.setLocation(javax.tools.StandardLocation.CLASS_PATH, path);
        } catch (IOException e) {
            throw new java.io.UncheckedIOException(e);
        }
    }

    private JavaSource() {}

    static Adventure load(String source) throws Exception {
        return factory(source).get();
    }

    private static final class Source extends SimpleJavaFileObject {
        private final String code;

        Source(String name, String code) {
            super(URI.create("string:///" + name + ".java"), Kind.SOURCE);
            this.code = code;
        }

        @Override
        public CharSequence getCharContent(boolean ignoreEncodingErrors) {
            return code;
        }
    }

    private static final class ClassBytes extends SimpleJavaFileObject {
        final ByteArrayOutputStream out = new ByteArrayOutputStream();

        ClassBytes(String className) {
            super(URI.create("mem:///" + className.replace('.', '/') + ".class"), Kind.CLASS);
        }

        @Override
        public OutputStream openOutputStream() {
            return out;
        }
    }

    private static final class MemoryLoader extends ClassLoader {
        private final Map<String, byte[]> classes;

        MemoryLoader(Map<String, byte[]> classes) {
            super(JavaSource.class.getClassLoader());
            this.classes = classes;
        }

        @Override
        protected Class<?> findClass(String name) throws ClassNotFoundException {
            byte[] b = classes.get(name);
            if (b == null) throw new ClassNotFoundException(name);
            return defineClass(name, b, 0, b.length);
        }
    }

    /** 한 번 컴파일해 두고 부를 때마다 새 인스턴스를 주는 공급자(세계 변형 판마다 새로 만든다). */
    static java.util.function.Supplier<Adventure> factory(String source) throws Exception {
        Matcher m = CLASS.matcher(source);
        if (!m.find()) throw new IllegalArgumentException("public class 선언이 없다");
        String name = m.group(1);
        MemoryLoader loader = compile(List.of(new Source(name, source)));
        return StudentFactory.of(loader, name);
    }

    /**
     * 소스 여럿을 컴파일러 한 번으로 컴파일한다(단계 200개를 재는 시험용). 단계마다 같은 이름의 클래스(Solution)가 있으므로
     * 소스마다 첫 줄 앞에 {@code package pN;} 를 붙여 나눈다(줄 번호는 그대로).
     * 하나라도 컴파일에 실패하면 어느 소스 탓인지 알 수 있게 소스별로 다시 컴파일해 그 오류를 올린다.
     */
    static List<java.util.function.Supplier<Adventure>> factories(List<String> sources) throws Exception {
        List<Source> units = new java.util.ArrayList<>();
        List<String> names = new java.util.ArrayList<>();
        for (int i = 0; i < sources.size(); i++) {
            Matcher m = CLASS.matcher(sources.get(i));
            if (!m.find()) throw new IllegalArgumentException("public class 선언이 없다");
            String pkg = "p" + i;
            units.add(new Source(pkg + "/" + m.group(1), "package " + pkg + "; " + sources.get(i)));
            names.add(pkg + "." + m.group(1));
        }
        MemoryLoader loader;
        try {
            loader = compile(units);
        } catch (IllegalStateException e) {
            for (String s : sources) factory(s);
            throw e;
        }
        List<java.util.function.Supplier<Adventure>> out = new java.util.ArrayList<>();
        for (String n : names) out.add(StudentFactory.of(loader, n));
        return out;
    }

    private static MemoryLoader compile(List<Source> units) {
        Map<String, ClassBytes> out = new HashMap<>();
        JavaFileManager fm = new ForwardingJavaFileManager<StandardJavaFileManager>(FILES) {
            @Override
            public JavaFileObject getJavaFileForOutput(Location location, String className, JavaFileObject.Kind kind, FileObject sibling) {
                ClassBytes b = new ClassBytes(className);
                out.put(className, b);
                return b;
            }
        };
        boolean ok;
        synchronized (JAVAC) {
            ok = JAVAC.getTask(null, fm, null, List.of("-g"), null, units).call();
        }
        if (!ok) throw new IllegalStateException(units.get(0).toUri() + " 컴파일 실패");
        Map<String, byte[]> bytes = new HashMap<>();
        out.forEach((k, v) -> bytes.put(k, v.out.toByteArray()));
        return new MemoryLoader(bytes);
    }
}
