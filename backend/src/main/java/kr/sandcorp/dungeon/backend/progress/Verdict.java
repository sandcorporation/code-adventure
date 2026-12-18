package kr.sandcorp.dungeon.backend.progress;

import java.util.List;
import java.util.Map;

/** 제출 코드를 서버가 다시 돌린 결과. */
public record Verdict(
        Kind kind,
        /** judged 일 때: 끝난 이유 escaped·failed·timeout·exception */
        String end,
        String message,
        int turns,
        /** judged 일 때: escape·treasure·code → earned·missed·pending */
        Map<String, String> stars,
        /** judged 일 때: 놓친 별마다 빠진 이유 한 줄 */
        Map<String, String> missed,
        /** compile-error 일 때: 줄 번호(모르면 -1)와 컴파일러 문구 */
        List<Diagnostic> diagnostics,
        /** forbidden 일 때: 쓰면 안 되는 클래스 */
        List<String> forbidden) {

    public enum Kind {
        /** 돌려서 별을 판정했다 */
        JUDGED,
        COMPILE_ERROR,
        /** 허용 목록 밖 클래스(System·java.io·Thread·반사 …)를 쓴다 */
        FORBIDDEN,
        /** 격리 JVM 이 시간 안에 끝나지 않아 죽였다(엔진의 시간 한도 + 여유) */
        TIMEOUT,
        /** 재판정 자체가 실패했다(서버 쪽 문제) */
        FAILED
    }

    public record Diagnostic(int line, String message) {}

    public boolean earned(String star) {
        return kind == Kind.JUDGED && "earned".equals(stars.get(star));
    }

    static Verdict of(Kind kind, String message) {
        return new Verdict(kind, null, message, 0, Map.of(), Map.of(), List.of(), List.of());
    }
}
