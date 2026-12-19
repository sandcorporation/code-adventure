package kr.sandcorp.dungeon.backend.security;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermissions;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.Base64;
import java.util.Optional;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import kr.sandcorp.dungeon.backend.account.AccountRow;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

/**
 * 강사·관리자 로그인 제한의 「기기 쿠키」(OWASP device cookie). 그 계정으로 로그인에 성공한 브라우저가 서명 쿠키를 받고,
 * 제한 창은 계정 × 기기로 건다(쿠키가 없거나 맞지 않거나 철회된 시도는 원격 주소별 「처음 보는 기기」 칸, {@link ClientAddress}). 쿠키 = {@code <기기 번호>.<서명>}, 서명은 HMAC-SHA256(키, 계정 번호 · 기기 번호 · 비밀번호 해시) —
 * 비밀번호를 바꾸면 해시가 달라져 그 계정의 쿠키가 모두 저절로 무효가 된다. 다른 계정의 쿠키·지어낸 쿠키는 「처음 보는 기기」와 같다.
 * 서명 키는 처음 뜰 때 {@code <data-dir>/device-cookie.key} 로 만들어 데이터 볼륨에 둔다(저장소·이미지에 없다, 설치본마다 다르다).
 */
@Component
public class DeviceCookies {
    public static final String NAME = "device";
    private static final String PATH = "/api/auth/login";

    private final SecretKeySpec key;
    private final Duration maxAge;
    private final boolean secure;
    private final SecureRandom random = new SecureRandom();

    DeviceCookies(
            @Value("${dungeon.data-dir}") String dataDir,
            @Value("${dungeon.security.login.device-cookie-max-age}") Duration maxAge,
            @Value("${server.servlet.session.cookie.secure:false}") boolean secure)
            throws IOException {
        this.key = new SecretKeySpec(loadOrCreateKey(Path.of(dataDir).toAbsolutePath().resolve("device-cookie.key")), "HmacSHA256");
        this.maxAge = maxAge;
        this.secure = secure;
    }

    private byte[] loadOrCreateKey(Path file) throws IOException {
        Files.createDirectories(file.getParent());
        if (Files.isRegularFile(file) && Files.size(file) >= 32) return Files.readAllBytes(file);
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        Path temp = file.resolveSibling(file.getFileName() + "." + Long.toHexString(random.nextLong()) + ".tmp");
        try {
            Files.write(temp, bytes);
            try {
                Files.setPosixFilePermissions(temp, PosixFilePermissions.fromString("rw-------"));
            } catch (UnsupportedOperationException ignored) {
                // POSIX 가 아닌 파일 시스템(개발 PC)
            }
            Files.move(temp, file, java.nio.file.StandardCopyOption.REPLACE_EXISTING);
        } finally {
            Files.deleteIfExists(temp);
        }
        return bytes;
    }

    /** 요청의 쿠키가 이 계정의 것이고 비밀번호가 그대로면 그 기기 번호. 아니면 비어 있다(= 처음 보는 기기). */
    public Optional<String> verify(HttpServletRequest request, AccountRow account) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) return Optional.empty();
        for (Cookie c : cookies) {
            if (!NAME.equals(c.getName()) || c.getValue() == null) continue;
            int dot = c.getValue().indexOf('.');
            if (dot <= 0 || dot > 40) continue;
            String id = c.getValue().substring(0, dot);
            if (!id.matches("[A-Za-z0-9_-]+")) continue;
            byte[] given = c.getValue().substring(dot + 1).getBytes(StandardCharsets.US_ASCII);
            byte[] want = sign(account, id).getBytes(StandardCharsets.US_ASCII);
            if (MessageDigest.isEqual(given, want)) return Optional.of(id);
        }
        return Optional.empty();
    }

    /** 로그인에 성공한 브라우저에 줄 쿠키. {@code deviceId} 가 비어 있으면 새 기기 번호를 만든다. */
    public ResponseCookie issue(AccountRow account, String deviceId) {
        String id = deviceId == null || deviceId.isEmpty() ? newId() : deviceId;
        return ResponseCookie.from(NAME, id + "." + sign(account, id))
                .httpOnly(true)
                .secure(secure)
                .sameSite("Strict")
                .path(PATH)
                .maxAge(maxAge)
                .build();
    }

    /** 철회한 쿠키를 브라우저에서 지우는 머리글. */
    public ResponseCookie clear() {
        return ResponseCookie.from(NAME, "").httpOnly(true).secure(secure).sameSite("Strict").path(PATH).maxAge(0).build();
    }

    private String newId() {
        byte[] bytes = new byte[16];
        random.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private String sign(AccountRow account, String deviceId) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(key);
            mac.update(("dev1|" + account.id() + "|" + deviceId + "|").getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(mac.doFinal(account.passwordHash().getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }
}
