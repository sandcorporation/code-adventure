package kr.sandcorp.dungeon.backend.progress;

import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import kr.sandcorp.dungeon.backend.web.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/**
 * 계정별 채점 잠금. 제출(`/api/progress/.../submissions`)과 서버 실행(`/api/runner/run`)이 같은 잠금을 쓴다 —
 * 한 계정은 한 번에 한 건만 채점 자리({@code dungeon.judge.concurrency})를 쥔다. 겹치면 429.
 */
@Component
public class JudgeGate {
    private final Set<Long> busy = ConcurrentHashMap.newKeySet();

    /** 잠금을 잡는다. 쓰고 나면 {@link Permit#close()}(try-with-resources). 이미 쥐고 있으면 429. */
    public Permit enter(long accountId) {
        if (!busy.add(accountId)) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "이미 채점·실행 중이다. 끝난 뒤에 다시 한다");
        }
        return () -> busy.remove(accountId);
    }

    @FunctionalInterface
    public interface Permit extends AutoCloseable {
        @Override
        void close();
    }
}
