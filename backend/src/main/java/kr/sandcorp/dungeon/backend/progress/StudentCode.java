package kr.sandcorp.dungeon.backend.progress;

import kr.sandcorp.dungeon.SourceChars;
import kr.sandcorp.dungeon.backend.web.ApiException;
import org.springframework.http.HttpStatus;

/**
 * 학생 코드를 받는 자리(제출·서버 실행)가 같이 쓰는 입구 검사. 규칙은 엔진 {@link SourceChars} 한 곳이고 브라우저도 같은 정본(student-code-rules.json)을 읽는다.
 * ① 역슬래시 + u 는 javac 가 글 어디서든 먼저 글자로 풀어 버려서(JLS §3.3) 판정기가 읽는 글과 javac 가 읽는 글이 갈린다.
 * ② javac 는 식별자 안 무시 글자를 빼고 읽고 결합 부호·서로게이트 글자를 식별자로 받는데 판정기는 거기서 끊는다.
 * 그 셈을 손으로 흉내 내는 길이 계속 뚫렸으므로(#193·#196·#198·#200) 흉내를 그만두고 입구에서 글자를 제한한다:
 * 인쇄 가능한 ASCII·탭·줄바꿈·한글(음절·자모)만 받고 그 밖의 글자가 원문 어디든 있으면 422.
 */
public final class StudentCode {
    private StudentCode() {}

    public static final String UNICODE_ESCAPE_MESSAGE = SourceChars.UNICODE_ESCAPE_MESSAGE;
    public static final String NOT_ALLOWED_MESSAGE = SourceChars.NOT_ALLOWED_MESSAGE;

    /** 원문에 {@code \}{@code u} 가 있거나 허용 목록 밖 글자가 있으면 422. */
    public static void requireReadable(String code) {
        String why = SourceChars.refusal(code);
        if (why != null) throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, why);
    }
}
