package kr.sandcorp.dungeon;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.InputStreamReader;
import java.io.PrintStream;
import java.net.URL;
import java.net.URLClassLoader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Base64;
import javax.tools.JavaCompiler;
import javax.tools.ToolProvider;

/**
 * 오래 사는 JVM 직접 실행기(web 의 실행기 계약 시험이 한 번만 띄운다): 단계마다 javac·java 프로세스를 새로 띄우지 않고
 * 이 JVM 안에서 컴파일(javax.tools)하고 실행한다. 계산은 TraceCli 와 같다.
 * 요청(표준 입력, 탭으로 나눈 한 줄):
 *   compile id 폴더 클래스이름 클래스경로   → 응답 `id 0` 또는 `id 1 base64(javac 표준 오류)`
 *   run id level.json 폴더 클래스이름 소스파일 → 응답 `id 0 base64(Trace JSON)` 또는 `id 1 base64(오류)`
 */
public final class TraceServer {
    private TraceServer() {}

    public static void main(String[] args) throws Exception {
        PrintStream protocol = new PrintStream(System.out, true, StandardCharsets.UTF_8);
        JavaCompiler javac = ToolProvider.getSystemJavaCompiler();
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8));
        for (String line; (line = in.readLine()) != null; ) {
            String[] a = line.split("\t", -1);
            String id = a[1];
            try {
                if (a[0].equals("compile")) {
                    ByteArrayOutputStream err = new ByteArrayOutputStream();
                    String file = Path.of(a[2], a[3] + ".java").toString();
                    int rc = javac.run(null, null, err, "-g", "-encoding", "UTF-8", "-classpath", a[4], "-d", a[2], file);
                    protocol.println(rc == 0 ? id + "\t0" : id + "\t1\t" + b64(err.toByteArray()));
                } else {
                    protocol.println(id + "\t0\t" + b64(run(a[2], a[3], a[4], a[5]).getBytes(StandardCharsets.UTF_8)));
                }
            } catch (Throwable t) {
                protocol.println(id + "\t1\t" + b64(String.valueOf(t).getBytes(StandardCharsets.UTF_8)));
            }
        }
    }

    private static String run(String levelFile, String dir, String className, String srcFile) throws Exception {
        Level level = Level.parse(Files.readString(Path.of(levelFile)));
        PrintStream real = System.out;
        ByteArrayOutputStream captured = new ByteArrayOutputStream();
        System.setOut(new PrintStream(captured, true, StandardCharsets.UTF_8));
        try (URLClassLoader cl = new URLClassLoader(new URL[] {Path.of(dir).toUri().toURL()}, TraceServer.class.getClassLoader())) {
            Adventure student = (Adventure) cl.loadClass(className).getDeclaredConstructor().newInstance();
            System.out.println(Simulation.run(level, student, Files.readString(Path.of(srcFile))).toJson());
        } finally {
            System.setOut(real);
        }
        String[] lines = captured.toString(StandardCharsets.UTF_8).trim().split("\n");
        return lines[lines.length - 1];
    }

    private static String b64(byte[] b) {
        return Base64.getEncoder().encodeToString(b);
    }
}
