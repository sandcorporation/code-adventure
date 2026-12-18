package kr.sandcorp.dungeon.backend.progress;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;
import javax.tools.JavaCompiler;
import javax.tools.ToolProvider;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/**
 * 판정 JVM 실행 인자(보안 관리자 + 정책)만으로 학생 코드가 닿을 수 있는 것: 클래스 허용 목록을 거치지 않는 학생 클래스를
 * 판정 JVM 과 같은 인자로 띄워, 파일 쓰기·읽기·바깥 접속·이름 풀이·프로세스 띄우기·JVM 끝내기·시스템 속성이 모두 막히는지 본다.
 * 서버 전체가 비루트·읽기 전용·자원 상한으로 도는 것은 컨테이너 쪽(deploy/compose.yaml)이고 scripts/check-isolation.sh 가 본다.
 */
class JudgeSandboxTest {
    private static final String PROBE = """
            import java.io.FileInputStream;
            import java.net.InetAddress;
            import java.net.InetSocketAddress;
            import java.net.Socket;
            import java.nio.file.Files;
            import java.nio.file.Path;
            import java.util.concurrent.Callable;

            public class Probe implements Runnable {
                static void attempt(String name, Callable<Object> body) {
                    try {
                        body.call();
                        System.out.println(name + " ALLOWED");
                    } catch (Throwable t) {
                        System.out.println(name + " " + t.getClass().getSimpleName());
                    }
                }

                public void run() {
                    attempt("write", () -> Files.writeString(Path.of("/tmp/judge-sandbox-probe.txt"), "x"));
                    attempt("read", () -> new FileInputStream("/etc/passwd").read());
                    attempt("connect", () -> { new Socket().connect(new InetSocketAddress("192.0.2.1", 80), 500); return null; });
                    attempt("resolve", () -> InetAddress.getByName("example.com"));
                    attempt("exec", () -> new ProcessBuilder("sh", "-c", "id").start());
                    attempt("runtime-exec", () -> Runtime.getRuntime().exec(new String[] {"sh", "-c", "id"}));
                    attempt("property", () -> System.getProperty("user.home"));
                    attempt("env", () -> System.getenv("PATH"));
                    attempt("exit", () -> { System.exit(7); return null; });
                    attempt("set-manager", () -> { System.setSecurityManager(null); return null; });
                    System.out.println("DONE");
                }
            }
            """;

    private static final String HARMLESS = """
            public class Probe implements Runnable {
                public void run() {
                    int sum = 0;
                    for (int i = 1; i <= 10; i++) sum += i;
                    java.util.List<Integer> xs = new java.util.ArrayList<>();
                    xs.add(sum);
                    System.out.println("sum " + xs.get(0));
                    System.out.println("DONE");
                }
            }
            """;

    @TempDir Path dir;

    private record Run(int exit, String out) {}

    private Run runIn(String source) throws Exception {
        Path classes = Files.createDirectory(dir.resolve("classes"));
        Files.writeString(classes.resolve("Probe.java"), source, StandardCharsets.UTF_8);
        JavaCompiler javac = ToolProvider.getSystemJavaCompiler();
        assertEquals(0, javac.run(null, null, null, "-proc:none", "-d", classes.toString(), classes.resolve("Probe.java").toString()), "학생 클래스 컴파일");

        Path launcher = Path.of(SandboxProbe.class.getProtectionDomain().getCodeSource().getLocation().toURI());
        Path policy = dir.resolve("judge.policy");
        Files.writeString(policy, JudgeRunner.policyFor(List.of(launcher)), StandardCharsets.UTF_8);

        List<String> cmd = new ArrayList<>();
        cmd.add(Path.of(System.getProperty("java.home"), "bin", "java").toString());
        cmd.addAll(JudgeRunner.hardenedJvmArgs("64m", dir, policy));
        cmd.addAll(List.of("-cp", launcher.toString(), SandboxProbe.class.getName(), classes.toString(), "Probe"));
        ProcessBuilder pb = new ProcessBuilder(cmd).directory(dir.toFile()).redirectErrorStream(true);
        pb.environment().clear();
        Path log = dir.resolve("out.log");
        pb.redirectOutput(log.toFile());
        Process p = pb.start();
        assertTrue(p.waitFor(60, TimeUnit.SECONDS), "판정 JVM 이 끝나지 않았다");
        return new Run(p.exitValue(), Files.readString(log));
    }

    @Test
    void studentClassCannotTouchFilesNetworkProcessesOrTheJvm() throws Exception {
        Run r = runIn(PROBE);
        for (String name : new String[] {"write", "read", "connect", "resolve", "exec", "runtime-exec", "property", "env", "exit", "set-manager"}) {
            assertTrue(r.out().contains("\n" + name + " AccessControlException") || r.out().startsWith(name + " AccessControlException"),
                    name + " 이 막히지 않았다:\n" + r.out());
        }
        assertFalse(r.out().contains("ALLOWED"), r.out());
        assertTrue(r.out().contains("DONE"), "System.exit 이 JVM 을 끝냈다:\n" + r.out());
        assertEquals(0, r.exit());
        assertFalse(new File("/tmp/judge-sandbox-probe.txt").exists(), "학생 클래스가 파일을 썼다");
    }

    @Test
    void harmlessCodeStillRunsUnderTheSameArguments() throws Exception {
        Run r = runIn(HARMLESS);
        assertTrue(r.out().contains("sum 55"), r.out());
        assertTrue(r.out().contains("DONE"), r.out());
        assertEquals(0, r.exit());
    }
}
