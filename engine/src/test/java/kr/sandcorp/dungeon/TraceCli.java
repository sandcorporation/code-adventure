package kr.sandcorp.dungeon;

import java.net.URL;
import java.net.URLClassLoader;
import java.nio.file.Files;
import java.nio.file.Path;

/**
 * JVM 직접 실행기(web 의 실행기 계약 시험이 부른다): 컴파일된 학생 클래스를 올려 돌리고 Trace JSON 을 한 줄로 찍는다.
 * 사용: TraceCli &lt;level.json&gt; &lt;학생 클래스가 든 폴더&gt; &lt;클래스 이름&gt;
 */
public final class TraceCli {
    private TraceCli() {}

    public static void main(String[] args) throws Exception {
        Level level = Level.parse(Files.readString(Path.of(args[0])));
        try (URLClassLoader cl = new URLClassLoader(new URL[] {Path.of(args[1]).toUri().toURL()}, TraceCli.class.getClassLoader())) {
            Adventure student = (Adventure) cl.loadClass(args[2]).getDeclaredConstructor().newInstance();
            System.out.println(Simulation.run(level, student, args.length > 3 ? Files.readString(Path.of(args[3])) : null).toJson());
        }
    }
}
