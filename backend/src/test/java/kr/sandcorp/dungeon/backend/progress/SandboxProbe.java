package kr.sandcorp.dungeon.backend.progress;

import java.net.URL;
import java.net.URLClassLoader;
import java.nio.file.Path;

/**
 * 판정 JVM 의 JudgeCli 와 같은 자리: 폴더에서 학생 클래스를 읽어 {@code Runnable} 로 돌린다.
 * 이 클래스(시험 클래스 경로)만 정책에서 모든 권한을 받고, 학생 클래스는 아무 권한이 없다.
 */
public final class SandboxProbe {
    private SandboxProbe() {}

    public static void main(String[] args) throws Exception {
        URLClassLoader cl = new URLClassLoader(new URL[] {Path.of(args[0]).toUri().toURL()}, SandboxProbe.class.getClassLoader());
        ((Runnable) cl.loadClass(args[1]).getDeclaredConstructor().newInstance()).run();
    }
}
