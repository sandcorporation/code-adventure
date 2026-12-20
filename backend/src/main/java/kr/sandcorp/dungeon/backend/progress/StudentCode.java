package kr.sandcorp.dungeon.backend.progress;

import kr.sandcorp.dungeon.backend.web.ApiException;
import org.springframework.http.HttpStatus;

/**
 * 학생 코드를 받는 자리(제출·서버 실행)가 같이 쓰는 입구 검사.
 * 역슬래시 + u 는 javac 가 글 어디서든 먼저 글자로 풀어 버려서(JLS §3.3) 판정기가 읽는 글과 javac 가 읽는 글이 갈린다.
 * 그 셈을 손으로 흉내 내는 길이 계속 뚫렸으므로 흉내를 그만두고, 원문에 한 번이라도 있으면 거절한다(학생이 쓸 일이 없다).
 */
public final class StudentCode {
    private StudentCode() {}

    public static final String UNICODE_ESCAPE_MESSAGE = "코드에 역슬래시와 u 를 붙여 쓴 곳이 있어요. 이 글자 모양은 쓸 수 없으니 지우고 다시 내 보세요.";

    /** 원문에 {@code \}{@code u} 가 있으면 422. */
    public static void requireNoUnicodeEscape(String code) {
        if (code.indexOf("\\u") >= 0) throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, UNICODE_ESCAPE_MESSAGE);
    }
}
