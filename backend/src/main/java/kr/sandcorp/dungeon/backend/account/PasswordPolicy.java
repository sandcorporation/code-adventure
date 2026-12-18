package kr.sandcorp.dungeon.backend.account;

import java.nio.charset.StandardCharsets;
import java.util.regex.Pattern;
import kr.sandcorp.dungeon.backend.web.ApiException;

/** 아이디·비밀번호 모양. 비밀번호는 BCrypt 한도(72바이트) 안이어야 한다. */
public final class PasswordPolicy {
    public static final int MIN_LENGTH = 8;
    private static final Pattern USERNAME = Pattern.compile("[A-Za-z0-9._-]{3,40}");

    private PasswordPolicy() {}

    public static void checkPassword(String password) {
        if (password == null || password.length() < MIN_LENGTH) {
            throw ApiException.badRequest("비밀번호는 " + MIN_LENGTH + "자 이상이어야 한다");
        }
        if (password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw ApiException.badRequest("비밀번호가 너무 길다(72바이트 이하)");
        }
    }

    public static void checkUsername(String username) {
        if (username == null || !USERNAME.matcher(username).matches()) {
            throw ApiException.badRequest("아이디는 영문·숫자·._- 로 3~40자여야 한다");
        }
    }
}
